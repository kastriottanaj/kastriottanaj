/**
 * How long the database keeps personal data. The nightly job deletes by these
 * numbers (retention.mjs) and /privacy/ prints them, so the page cannot promise
 * one thing while the job does another.
 */

/** A newsletter sign-up nobody confirmed, from its last confirmation mail. */
export const UNCONFIRMED_DAYS = 30;

/** An enquiry from the old contact form, from the day it was sent. */
export const ENQUIRY_MONTHS = 24;
