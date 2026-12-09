#!/usr/bin/env node
//
// Delete the personal data whose time is up: newsletter sign-ups nobody
// confirmed, and enquiries from the old contact form. The periods are in
// src/lib/retention-periods.mjs and printed on /privacy/.
//
//   node scripts/delete-expired.mjs [--dry-run]
//
//   --dry-run   Ask MailerLite and count, but delete nothing anywhere.
//
// Cron runs it every night through deploy/nightly.sh, which also backs the
// database up first. That is the way to run it by hand on the server too:
//
//   /var/www/kastriottanaj/current/deploy/nightly.sh --dry-run
//
// It prints counts and never an address: the output is kept in a log file, and
// a log of who was deleted would defeat the point of deleting them.

import { existsSync } from "node:fs";
import { deleteExpired } from "../src/lib/retention.mjs";
import { databasePath } from "../src/lib/sqlite.mjs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const unknown = args.filter((arg) => arg !== "--dry-run");
if (unknown.length) {
  console.error(`Unknown option: ${unknown.join(" ")}`);
  process.exit(1);
}

const say = (message) => console.log(`${new Date().toISOString().slice(0, 19)}Z ${message}`);

// Opening a missing database would create an empty one and report a clean run.
if (!existsSync(databasePath)) {
  say(`no database at ${databasePath} yet — nothing to delete`);
  process.exit(0);
}

const report = await deleteExpired({ dryRun });

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
say(
  `${dryRun ? "would delete" : "deleted"} ` +
    `${count(report.signups, "unconfirmed sign-up", "unconfirmed sign-ups")} and ` +
    `${count(report.enquiries, "old enquiry", "old enquiries")}` +
    (report.unanswered ? `; kept ${report.unanswered} that MailerLite gave no clear answer on` : "")
);

if (report.strangerAccount) {
  say(
    "!! MailerLite knows none of the people this site handed to it, so nothing handed over was " +
      "deleted. Is MAILERLITE_API_KEY for a different account? Check: node scripts/mailerlite-check.mjs"
  );
  process.exitCode = 1;
}
