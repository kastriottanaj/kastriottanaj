import { setTimeout as sleep } from "node:timers/promises";
import { getDb } from "./sqlite.mjs";
import {
  deleteExpiredSignup,
  expiredSignups,
  markSettled,
  settledAddresses,
} from "./newsletter-store.mjs";
import {
  findSubscriber,
  forgetSubscriber,
  mailerliteConfigured,
  mailerliteTimestamp,
} from "./mailerlite.mjs";
import { ENQUIRY_MONTHS, UNCONFIRMED_DAYS } from "./retention-periods.mjs";

/**
 * Deletes what /privacy/ says is not kept: newsletter sign-ups nobody confirmed,
 * and enquiries from the old contact form. Run nightly by deploy/nightly.sh.
 *
 * The trap is that `pending` in our table does not mean unconfirmed. People who
 * confirm through MailerLite stay `pending` here for good, so deleting by that
 * word alone would empty the backup of the real list. MailerLite is asked about
 * every candidate first, and anything short of a clear answer keeps the row.
 */

/** MailerLite allows 120 requests a minute. This stays under 100. */
const PAUSE_MS = 600;

const defaultMailerlite = { mailerliteConfigured, findSubscriber, forgetSubscriber };

/** Never opted in: still waiting, or the confirmation mail bounced. */
const neverConfirmed = (contact) =>
  contact.status === "unconfirmed" || (contact.status === "bounced" && !contact.optedInAt);

/**
 * @typedef {object} Report
 * @property {number} signups Unconfirmed sign-ups deleted.
 * @property {number} enquiries Old enquiries deleted.
 * @property {number} unanswered Sign-ups kept because MailerLite gave no clear answer.
 * @property {boolean} strangerAccount MailerLite recognised nobody we gave it.
 */

/**
 * @param {{ dryRun?: boolean, pauseMs?: number }} [options] A dry run still asks
 *   MailerLite, but changes nothing there or here.
 * @param {typeof defaultMailerlite} [mailerlite]
 * @returns {Promise<Report>}
 */
export async function deleteExpired(
  { dryRun = false, pauseMs = PAUSE_MS } = {},
  mailerlite = defaultMailerlite
) {
  const db = getDb();
  // Overwrite deleted rows instead of leaving them readable in free pages.
  db.exec("PRAGMA secure_delete = ON");

  const signups = await deleteUnconfirmed({ dryRun, pauseMs }, mailerlite);
  const enquiries = deleteOldEnquiries(dryRun);

  // The write-ahead log still holds the pages as they were. Emptying it can find
  // the site mid-write, in which case the next night gets it.
  if (!dryRun && signups.signups + enquiries > 0) db.exec("PRAGMA wal_checkpoint(TRUNCATE)");

  return { ...signups, enquiries };
}

async function deleteUnconfirmed({ dryRun, pauseMs }, mailerlite) {
  const report = { signups: 0, unanswered: 0, strangerAccount: false };
  const cutoff = mailerliteTimestamp(new Date(Date.now() - UNCONFIRMED_DAYS * 86_400_000)) ?? "";

  let requests = 0;
  const paced = async (call) => {
    if (requests++ > 0) await sleep(pauseMs);
    return call();
  };

  const remove = (row) => {
    if (dryRun || deleteExpiredSignup(row.id, UNCONFIRMED_DAYS)) report.signups += 1;
  };

  let recognised = false;
  const missing = [];

  for (const row of expiredSignups(UNCONFIRMED_DAYS)) {
    if (!mailerlite.mailerliteConfigured()) {
      // Never handed over means our own link was the only one they could click.
      if (row.handedOff) report.unanswered += 1;
      else remove(row);
      continue;
    }

    const contact = await paced(() => mailerlite.findSubscriber(row.email));
    if (contact.error) {
      report.unanswered += 1;
      continue;
    }
    if (!contact.found) {
      missing.push(row);
      continue;
    }
    recognised = true;

    if (!neverConfirmed(contact)) {
      if (!dryRun) markSettled(row.id);
      continue;
    }

    // Unconfirmed here for a month, but signed up again through another
    // MailerLite form since: that confirmation mail is still worth waiting for.
    if (contact.changedAt && contact.changedAt >= cutoff) continue;

    const id = contact.id;
    if (!id || !contact.changedAt) {
      report.unanswered += 1;
      continue;
    }

    // Theirs first. If it fails, the row stays and tomorrow's run tries again.
    if (!dryRun && !(await paced(() => mailerlite.forgetSubscriber(id)))) {
      report.unanswered += 1;
      continue;
    }
    remove(row);
  }

  // "Not found" only proves something in the account we handed people to. After
  // a switch to a new one every lookup misses, and this table is the backup that
  // move depends on. So MailerLite has to know somebody before a miss counts.
  if (!recognised && missing.some((row) => row.handedOff)) {
    let failed = false;
    for (const email of settledAddresses(3)) {
      const contact = await paced(() => mailerlite.findSubscriber(email));
      recognised ||= contact.found;
      failed ||= contact.error !== null;
      if (recognised) break;
    }
    report.strangerAccount = !recognised && !failed;
  }

  for (const row of missing) {
    if (row.handedOff && !recognised) report.unanswered += 1;
    else remove(row);
  }

  return report;
}

/** The table stays behind from the contact form, removed on 9 December 2026. A
 *  database created since then never had one. */
function deleteOldEnquiries(dryRun) {
  const db = getDb();
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'leads'").get()) {
    return 0;
  }

  const age = `-${ENQUIRY_MONTHS} months`;
  if (dryRun) {
    const row = db
      .prepare("SELECT COUNT(*) AS count FROM leads WHERE created_at < datetime('now', ?)")
      .get(age);
    return Number(row?.count ?? 0);
  }

  return Number(
    db.prepare("DELETE FROM leads WHERE created_at < datetime('now', ?)").run(age).changes
  );
}
