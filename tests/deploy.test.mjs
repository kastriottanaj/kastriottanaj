import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const previous = '1234567890abcdef';
const source = readFileSync(new URL('../deploy/deploy.sh', import.meta.url), 'utf8');
const install = 'npm ci --no-audit --no-fund';
const build = 'npm run build';
const csp = 'npm run check:csp';
const restart = 'sudo systemctl restart kastriottanaj';
const active = 'systemctl is-active --quiet kastriottanaj';
const resetPrevious = `git reset --hard ${previous}`;

// Run the actual script with only its fixed filesystem paths redirected into
// a temporary directory. Every deployment command is intercepted; these tests
// never access a checkout, package registry, system service, or network.
//
// `crontab` is what `crontab -l` prints. Null is a user who has none yet, which
// the real command reports on stderr with exit status 1.
function deploy(t, { failures = {}, healthCode = '400', crontab = null } = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'deploy-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const bin = join(directory, 'bin');
  mkdirSync(bin);
  const envFile = join(directory, 'production.env');
  writeFileSync(envFile, 'PUBLIC_DEPLOY_TEST=production-value\n');
  const script = join(directory, 'deploy.sh');
  writeFileSync(script, source
    .replace('APP_ROOT="/var/www/kastriottanaj/current"', `APP_ROOT="${directory}"`)
    .replaceAll('/etc/kastriottanaj/env', envFile)
    .replaceAll('/etc/caddy/Caddyfile', join(directory, 'absent-Caddyfile')));

  const mock = `#!${process.execPath}
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
const command = [basename(process.argv[1]), ...process.argv.slice(2)].join(' ');
const stateFile = join(process.env.DEPLOY_TEST_DIRECTORY, 'state.json');
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {};
state[command] = (state[command] ?? 0) + 1;
writeFileSync(stateFile, JSON.stringify(state));
appendFileSync(join(process.env.DEPLOY_TEST_DIRECTORY, 'calls.jsonl'), JSON.stringify({
  command, publicValue: process.env.PUBLIC_DEPLOY_TEST,
}) + '\\n');
const failures = JSON.parse(process.env.DEPLOY_TEST_FAILURES);
if ((failures[command] ?? []).includes(state[command])) process.exit(1);
if (command === 'git rev-parse HEAD') console.log('${previous}');
if (command === 'git rev-parse --short HEAD') console.log('abcdef01');
if (command.startsWith('curl ')) process.stdout.write(process.env.DEPLOY_TEST_HEALTH_CODE);
if (command === 'crontab -l') {
  const current = JSON.parse(process.env.DEPLOY_TEST_CRONTAB)
    ?.replaceAll('__ROOT__', process.env.DEPLOY_TEST_DIRECTORY) ?? null;
  if (current === null) { console.error('no crontab for deploy'); process.exit(1); }
  process.stdout.write(current);
}
if (command === 'crontab -') {
  writeFileSync(join(process.env.DEPLOY_TEST_DIRECTORY, 'crontab.txt'), readFileSync(0));
}
`;
  // .mjs makes the mocked executables independent of the host's package type.
  writeFileSync(join(directory, 'package.json'), '{"type":"module"}');
  for (const command of ['git', 'npm', 'sudo', 'systemctl', 'curl', 'sleep', 'crontab']) {
    writeFileSync(join(bin, command), mock, { mode: 0o755 });
  }
  const result = spawnSync('bash', [script], {
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      DEPLOY_BRANCH: 'main',
      DEPLOY_TEST_DIRECTORY: directory,
      DEPLOY_TEST_FAILURES: JSON.stringify(failures),
      DEPLOY_TEST_HEALTH_CODE: healthCode,
      DEPLOY_TEST_CRONTAB: JSON.stringify(crontab),
    },
    encoding: 'utf8',
    timeout: 15_000,
  });
  assert.ifError(result.error);
  const calls = readFileSync(join(directory, 'calls.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  const written = join(directory, 'crontab.txt');
  return {
    ...result,
    calls,
    commands: calls.map(({ command }) => command),
    directory,
    /** What the script installed with `crontab -`, or null if it never did. */
    installedCrontab: existsSync(written) ? readFileSync(written, 'utf8') : null,
  };
}

test('deployment validates its production build before restarting', (t) => {
  const result = deploy(t);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.commands.indexOf(build) < result.commands.indexOf(csp));
  assert.ok(result.commands.indexOf(csp) < result.commands.indexOf(restart));
  assert.ok(!result.commands.includes(resetPrevious));
  assert.ok(result.calls.filter(({ command }) => command.startsWith('npm '))
    .every(({ publicValue }) => publicValue === 'production-value'));
});

for (const failedCommand of ['git reset --hard origin/main', install, build, csp, restart, active]) {
  test(`deployment rolls back after ${failedCommand} fails`, (t) => {
    const result = deploy(t, { failures: { [failedCommand]: [1] } });
    assert.equal(result.status, 1);
    const rollbackIndex = result.commands.indexOf(resetPrevious);
    assert.ok(rollbackIndex >= 0, result.stdout);
    assert.deepEqual(result.commands.slice(rollbackIndex), [
      resetPrevious, install, build, csp, restart, 'sleep 2', active,
    ]);
    assert.match(result.stdout, /!! rolled back\./);
    assert.ok(result.calls.slice(rollbackIndex).filter(({ command }) => command.startsWith('npm '))
      .every(({ publicValue }) => publicValue === 'production-value'));
    if ([install, build, csp].includes(failedCommand)) {
      assert.ok(!result.commands.slice(0, rollbackIndex).includes(restart));
    }
  });
}

test('an unhealthy API response triggers rollback', (t) => {
  const result = deploy(t, { healthCode: '500' });
  assert.equal(result.status, 1);
  assert.ok(result.commands.includes(resetPrevious));
  assert.match(result.stdout, /unexpected API response: HTTP 500/);
  assert.match(result.stdout, /!! rolled back\./);
});

test('failed rollback stops once and reports that manual recovery is needed', (t) => {
  const result = deploy(t, { failures: { [install]: [1, 2] } });
  assert.equal(result.status, 1);
  assert.equal(result.commands.filter((command) => command === resetPrevious).length, 1);
  assert.ok(!result.commands.includes(build));
  assert.ok(!result.commands.includes(restart));
  assert.match(result.stderr, /rollback failed — manual recovery required/);
  assert.doesNotMatch(result.stdout, /!! rolled back\./);
});

test('a failed rollback restart is not reported as successful recovery', (t) => {
  const result = deploy(t, { failures: { [restart]: [1, 2] } });
  assert.equal(result.status, 1);
  assert.equal(result.commands.filter((command) => command === resetPrevious).length, 1);
  assert.match(result.stderr, /rollback failed — manual recovery required/);
  assert.doesNotMatch(result.stdout, /!! rolled back\./);
});

test('fetch exhaustion fails without changing the checkout or restarting', (t) => {
  const result = deploy(t, { failures: { 'git fetch --prune origin': [1, 2, 3, 4, 5] } });
  assert.equal(result.status, 1);
  assert.ok(!result.commands.some((command) => command.startsWith('git reset')));
  assert.ok(!result.commands.includes(install));
  assert.ok(!result.commands.includes(restart));
});

const nightlyLine = ({ directory }) =>
  `40 3 * * * ${directory}/deploy/nightly.sh >> ${directory}/data/nightly.log 2>&1\n`;

test('a first deployment schedules the nightly job', (t) => {
  const result = deploy(t);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.installedCrontab, nightlyLine(result));
});

test('scheduling keeps other jobs and replaces an older version of its own line', (t) => {
  const result = deploy(t, {
    crontab: 'MAILTO=""\n0 1 * * * /usr/bin/something-else\n0 5 * * * /old/path/deploy/nightly.sh\n',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.installedCrontab,
    `MAILTO=""\n0 1 * * * /usr/bin/something-else\n${nightlyLine(result)}`
  );
});

test('a job that is already scheduled is left alone', (t) => {
  // The line holds the checkout's path, which is only known once the script runs.
  const line = '40 3 * * * __ROOT__/deploy/nightly.sh >> __ROOT__/data/nightly.log 2>&1\n';
  const result = deploy(t, { crontab: line });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.commands.includes('crontab -l'));
  assert.ok(!result.commands.includes('crontab -'));
});

test('an unreadable crontab is never overwritten, and does not undo the release', (t) => {
  const result = deploy(t, { crontab: '0 1 * * * /keep/me\n', failures: { 'crontab -l': [1] } });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!result.commands.includes('crontab -'));
  assert.ok(!result.commands.includes(resetPrevious));
  assert.match(result.stdout, /!! could not schedule deploy\/nightly\.sh/);
  assert.match(result.stdout, /==> Deployed abcdef01/);
});

test('a crontab that refuses the new line is reported without undoing the release', (t) => {
  const result = deploy(t, { failures: { 'crontab -': [1] } });
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!result.commands.includes(resetPrevious));
  assert.match(result.stdout, /!! could not schedule deploy\/nightly\.sh/);
});
