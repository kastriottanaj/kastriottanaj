import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const directory = mkdtempSync(join(tmpdir(), 'retention-'));
process.env.LEADS_DB_PATH = join(directory, 'test.db');
const store = await import('../src/lib/newsletter-store.mjs');
const { deleteExpired } = await import('../src/lib/retention.mjs');
const { findSubscriber, forgetSubscriber } = await import('../src/lib/mailerlite.mjs');
const { getDb } = await import('../src/lib/sqlite.mjs');

test.after(() => {
  getDb().close();
  rmSync(directory, { recursive: true, force: true });
});

const LEADS_TABLE = `CREATE TABLE leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT NOT NULL, name TEXT NOT NULL)`;

beforeEach(() => {
  store.listStats(); // creates the schema
  getDb().exec('DELETE FROM subscribers; DELETE FROM newsletter_sends; DROP TABLE IF EXISTS leads');
});

/** "yyyy-MM-dd HH:mm:ss" that many days ago, as both SQLite and MailerLite write it. */
const daysAgo = (days) =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 19).replace('T', ' ');

/** A sign-up as the site leaves it, moved `days` into the past. */
function signUp(email, days, { handedOff = true, status = 'pending' } = {}) {
  store.subscribe({ email, source: 'test' });
  if (handedOff) store.markHandedOff(email);
  getDb()
    .prepare('UPDATE subscribers SET status = ?, created_at = ?, confirm_sent_at = ? WHERE email = ?')
    .run(status, daysAgo(days), daysAgo(days), email);
  return Number(getDb().prepare('SELECT id FROM subscribers WHERE email = ?').get(email).id);
}

const remaining = () =>
  getDb().prepare('SELECT email FROM subscribers ORDER BY id').all().map((row) => row.email);

/** MailerLite with these contacts in it. `calls` records every request made. */
function mailerlite(contacts = {}, { configured = true, forget = true } = {}) {
  const calls = [];
  return {
    calls,
    mailerliteConfigured: () => configured,
    findSubscriber: async (email) => {
      calls.push(`find ${email}`);
      const contact = contacts[email];
      if (!contact) return { found: false, status: null, error: null };
      if (contact.error) return { found: false, status: null, error: contact.error };
      return {
        found: true, error: null, id: `id-${email}`, optedInAt: null, changedAt: daysAgo(40), ...contact,
      };
    },
    forgetSubscriber: async (id) => (calls.push(`forget ${id}`), forget),
  };
}

const run = (service, options = {}) => deleteExpired({ pauseMs: 0, ...options }, service);

test('a sign-up nobody confirmed is erased in MailerLite and deleted here after 30 days', async () => {
  signUp('late@example.com', 31);
  signUp('recent@example.com', 29);
  const service = mailerlite({
    'late@example.com': { status: 'unconfirmed' },
    'recent@example.com': { status: 'unconfirmed' },
  });
  const report = await run(service);
  assert.equal(report.signups, 1);
  assert.deepEqual(remaining(), ['recent@example.com']);
  assert.deepEqual(service.calls, ['find late@example.com', 'forget id-late@example.com']);
});

test('people who confirmed in MailerLite are kept, and asked about only once', async () => {
  signUp('reader@example.com', 200);
  const service = mailerlite({ 'reader@example.com': { status: 'active' } });
  assert.equal((await run(service)).signups, 0);
  assert.equal((await run(service)).signups, 0);
  assert.deepEqual(remaining(), ['reader@example.com']);
  assert.deepEqual(service.calls, ['find reader@example.com']);
});

test('opt-outs and spam complaints are kept, so nobody is mailed again by mistake', async () => {
  signUp('left@example.com', 90);
  signUp('complained@example.com', 90);
  await run(mailerlite({
    'left@example.com': { status: 'unsubscribed' },
    'complained@example.com': { status: 'junk' },
  }));
  assert.deepEqual(remaining(), ['left@example.com', 'complained@example.com']);
});

test('a bounce counts as unconfirmed only if they never opted in', async () => {
  signUp('typo@example.com', 60);
  signUp('closed-mailbox@example.com', 60);
  await run(mailerlite({
    'typo@example.com': { status: 'bounced' },
    'closed-mailbox@example.com': { status: 'bounced', optedInAt: daysAgo(59) },
  }));
  assert.deepEqual(remaining(), ['closed-mailbox@example.com']);
});

test('confirmed and unsubscribed rows are never candidates, whatever their age', async () => {
  signUp('confirmed@example.com', 900, { status: 'confirmed', handedOff: false });
  signUp('unsubscribed@example.com', 900, { status: 'unsubscribed', handedOff: false });
  const service = mailerlite();
  assert.equal((await run(service)).signups, 0);
  assert.deepEqual(remaining(), ['confirmed@example.com', 'unsubscribed@example.com']);
  assert.deepEqual(service.calls, []);
});

test('no clear answer keeps the row: a failed lookup, a failed erasure, a contact without dates', async () => {
  signUp('offline@example.com', 60);
  const lookup = await run(mailerlite({ 'offline@example.com': { error: 'network' } }));
  assert.deepEqual([lookup.signups, lookup.unanswered, lookup.strangerAccount], [0, 1, false]);

  const refused = await run(mailerlite({ 'offline@example.com': { status: 'unconfirmed' } }, { forget: false }));
  assert.deepEqual([refused.signups, refused.unanswered], [0, 1]);

  const undated = mailerlite({ 'offline@example.com': { status: 'unconfirmed', changedAt: null } });
  assert.deepEqual([(await run(undated)).signups, undated.calls.length], [0, 1]);
  assert.deepEqual(remaining(), ['offline@example.com']);
});

test('a newer sign-up through another MailerLite form is given its own 30 days', async () => {
  signUp('again@example.com', 60);
  const service = mailerlite({ 'again@example.com': { status: 'unconfirmed', changedAt: daysAgo(2) } });
  assert.equal((await run(service)).signups, 0);
  assert.deepEqual(service.calls, ['find again@example.com']);
  assert.deepEqual(remaining(), ['again@example.com']);
});

test('somebody who signs up again while MailerLite is being asked keeps the new sign-up', async () => {
  const id = signUp('racing@example.com', 60);
  assert.deepEqual(store.expiredSignups(30).map((row) => row.id), [id]);
  assert.equal(store.subscribe({ email: 'racing@example.com' }).outcome, 'resent');
  assert.equal(store.deleteExpiredSignup(id, 30), false);
  assert.deepEqual(remaining(), ['racing@example.com']);
});

test('an address deleted in MailerLite by hand is deleted here too', async () => {
  signUp('reader@example.com', 60);
  signUp('tidied@example.com', 60);
  const report = await run(mailerlite({ 'reader@example.com': { status: 'active' } }));
  assert.equal(report.signups, 1);
  assert.deepEqual(remaining(), ['reader@example.com']);

  // Later, with nobody else to ask about, somebody settled earlier vouches for
  // the account.
  signUp('tidied-later@example.com', 60);
  const later = await run(mailerlite({ 'reader@example.com': { status: 'active' } }));
  assert.deepEqual([later.signups, later.strangerAccount], [1, false]);
  assert.deepEqual(remaining(), ['reader@example.com']);
});

test('an account that recognises nobody we handed over deletes none of them', async () => {
  signUp('one@example.com', 60);
  signUp('two@example.com', 60);
  signUp('never-handed-over@example.com', 60, { handedOff: false });
  const report = await run(mailerlite());
  assert.equal(report.strangerAccount, true);
  assert.deepEqual([report.signups, report.unanswered], [1, 2]);
  assert.deepEqual(remaining(), ['one@example.com', 'two@example.com']);
});

test('without MailerLite, only sign-ups it never received are deleted', async () => {
  signUp('ours@example.com', 60, { handedOff: false });
  signUp('theirs@example.com', 60);
  const service = mailerlite({}, { configured: false });
  const report = await run(service);
  assert.deepEqual([report.signups, report.unanswered, report.strangerAccount], [1, 1, false]);
  assert.deepEqual(remaining(), ['theirs@example.com']);
  assert.deepEqual(service.calls, []);
});

test('the record of issues sent goes with the sign-up, and nobody else\'s', async () => {
  const gone = signUp('gone@example.com', 60);
  const kept = signUp('kept@example.com', 60);
  store.recordSend('issue-1', gone);
  store.recordSend('issue-1', kept);
  await run(mailerlite({ 'gone@example.com': { status: 'unconfirmed' }, 'kept@example.com': { status: 'active' } }));
  assert.deepEqual(
    getDb().prepare('SELECT subscriber_id FROM newsletter_sends').all().map((row) => row.subscriber_id),
    [kept]
  );
});

test('enquiries go 24 months after they were sent', async () => {
  getDb().exec(LEADS_TABLE);
  const add = getDb().prepare("INSERT INTO leads (created_at, name) VALUES (datetime('now', ?), ?)");
  add.run('-25 months', 'old');
  add.run('-23 months', 'recent');
  assert.equal((await run(mailerlite())).enquiries, 1);
  assert.deepEqual(getDb().prepare('SELECT name FROM leads').all().map((row) => row.name), ['recent']);
});

test('a dry run counts the same rows and changes nothing', async () => {
  getDb().exec(LEADS_TABLE);
  getDb().exec("INSERT INTO leads (created_at, name) VALUES (datetime('now', '-25 months'), 'old')");
  signUp('late@example.com', 60);
  signUp('reader@example.com', 60);
  const service = mailerlite({
    'late@example.com': { status: 'unconfirmed' },
    'reader@example.com': { status: 'active' },
  });
  const report = await run(service, { dryRun: true });
  assert.deepEqual([report.signups, report.enquiries], [1, 1]);
  assert.deepEqual(remaining(), ['late@example.com', 'reader@example.com']);
  assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM leads').get().n, 1);
  assert.ok(!service.calls.some((call) => call.startsWith('forget')));
  assert.deepEqual(store.settledAddresses(5), []);
});

test('the MailerLite client reads the dates it needs and erases with "forget"', async (t) => {
  process.env.MAILERLITE_API_KEY = 'test-key';
  t.after(() => delete process.env.MAILERLITE_API_KEY);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, { method }) => {
    requests.push(`${method} ${url}`);
    return Response.json({
      data: {
        id: '31986843064993537', status: 'unconfirmed', opted_in_at: null,
        subscribed_at: '2026-09-01 14:03:50', created_at: '2026-08-01 10:00:00',
        updated_at: '2026-10-05 09:00:00',
      },
    });
  });
  assert.deepEqual(await findSubscriber('a+b@example.com'), {
    found: true, status: 'unconfirmed', error: null,
    id: '31986843064993537', optedInAt: null, changedAt: '2026-10-05 09:00:00',
  });
  assert.equal(await forgetSubscriber('31986843064993537'), true);
  assert.deepEqual(requests, [
    'GET https://connect.mailerlite.com/api/subscribers/a%2Bb%40example.com',
    'POST https://connect.mailerlite.com/api/subscribers/31986843064993537/forget',
  ]);
});

/* ── deploy/nightly.sh, for real: its own process, database and backup ──────── */

/** A server in miniature: an env file, a database with one overdue sign-up that
 *  never reached MailerLite, and somewhere for the backup to go. */
function server(t, { backupDir = 'backups' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'nightly-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const database = join(root, 'leads.db');
  const backups = join(root, backupDir);
  const envFile = join(root, 'env');
  writeFileSync(envFile, `LEADS_DB_PATH=${database}\nBACKUP_DIR=${backups}\n`);
  writeFileSync(join(root, 'not-a-directory'), '');

  const db = new DatabaseSync(database);
  db.exec(`PRAGMA journal_mode = WAL;
    CREATE TABLE subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending', confirm_token TEXT NOT NULL, unsubscribe_token TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), confirm_sent_at TEXT, confirmed_at TEXT,
      unsubscribed_at TEXT, source TEXT, ip TEXT, user_agent TEXT);
    INSERT INTO subscribers (email, confirm_token, unsubscribe_token, confirm_sent_at)
      VALUES ('overdue@example.com', 'a', 'b', datetime('now', '-45 days'))`);
  db.close();

  return {
    nightly: (...args) => {
      // No MailerLite key may leak in from the machine running the tests.
      const { MAILERLITE_API_KEY: _key, ...env } = process.env;
      return spawnSync('bash', [fileURLToPath(new URL('../deploy/nightly.sh', import.meta.url)), ...args], {
        env: { ...env, ENV_FILE: envFile }, encoding: 'utf8', timeout: 20_000,
      });
    },
    emails: () => {
      const reader = new DatabaseSync(database);
      const emails = reader.prepare('SELECT email FROM subscribers').all().map((row) => row.email);
      reader.close();
      return emails;
    },
    backups: () => (existsSync(backups) ? readdirSync(backups) : []),
  };
}

test('nightly.sh backs up, deletes, and logs counts without addresses', (t) => {
  const { nightly, emails, backups } = server(t);

  const dry = nightly('--dry-run');
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /would delete 1 unconfirmed sign-up and 0 old enquiries/);
  assert.deepEqual([emails(), backups()], [['overdue@example.com'], []]);

  const real = nightly();
  assert.equal(real.status, 0, real.stderr);
  assert.match(real.stdout, /backed up -> .*\n.* deleted 1 unconfirmed sign-up and 0 old enquiries/);
  assert.doesNotMatch(real.stdout + real.stderr, /@example\.com/);
  assert.deepEqual(emails(), []);
  assert.equal(backups().length, 1);
});

test('nightly.sh deletes nothing on a night the backup fails', (t) => {
  const { nightly, emails } = server(t, { backupDir: 'not-a-directory/backups' });
  assert.notEqual(nightly().status, 0);
  assert.deepEqual(emails(), ['overdue@example.com']);
});
