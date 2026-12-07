/**
 * Due-date lock and "Ask for more time": the numbers and small decisions every
 * screen shares. The limits mirror `server/src/common/due-date-extensions.ts`;
 * the server is the authority and re-checks them, these only let a form speak
 * up while the learner is still typing.
 */

export const EXTENSION_REQUEST_LIMIT = 2;
export const EXTENSION_REASON_MIN = 10;
export const EXTENSION_REASON_MAX = 500;
export const EXTENSION_NOTE_MAX = 500;
export const COURSE_LOCKED_CODE = "COURSE_LOCKED_OVERDUE";

/**
 * What a locked course offers in place of Start / Resume.
 *   null        not locked
 *   "ask"       the learner can send a request
 *   "pending"   a request is waiting for L&D
 *   "exhausted" every request is used and none is waiting
 */
export function lockAction({ locked, extension } = {}) {
  if (!locked) return null;
  if (extension?.pending) return "pending";
  if (extension?.canRequest) return "ask";
  return "exhausted";
}

/** True for the 403 the API answers when a locked course is written to. */
export function isLockedError(err) {
  return err?.status === 403 && err?.data?.code === COURSE_LOCKED_CODE;
}

/** "short" / "long" when the reason is not acceptable yet, else null. */
export function reasonError(text) {
  const n = String(text ?? "").trim().length;
  if (n < EXTENSION_REASON_MIN) return "short";
  if (n > EXTENSION_REASON_MAX) return "long";
  return null;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

/** Tomorrow as YYYY-MM-DD in the browser's calendar: the earliest new due date. */
export function tomorrowIso(today = new Date()) {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A well-formed YYYY-MM-DD that is tomorrow or later. */
export function isFutureDay(iso, today = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso ?? ""))) return false;
  return String(iso) >= tomorrowIso(today);
}
