/**
 * One state for a learner's course, shared by every screen that shows one.
 *
 * The learner audit (2026-12-02) found the same course told four ways: "In
 * progress" at 100% on My Courses, "Failed" on Certificates, a green tick on
 * Home. The card mapped every status it did not recognise, `failed` included,
 * to "In progress". This file is the single mapping now: My Courses cards, the
 * course page and Home's "Do now" all read it, so they cannot disagree.
 *
 * Input is the API's own derived fields (`status` from `GET
 * /learner/courses`, or the same values the course page sends); nothing here
 * recomputes completion. It only adds the one thing the browser has to: how a
 * due date compares with today.
 *
 * States, in the order a learner should act on them:
 *   overdue      not finished, due date passed            -> chip-error
 *   failed       lessons done, assessment not passed       -> chip-warning
 *   due-soon     not finished, due within DUE_SOON_DAYS    -> chip-warning
 *   assessment-due  lessons done, assessment not tried yet -> chip-progress
 *   in-progress  started                                   -> chip-progress
 *   not-started  nothing done yet                          -> chip-idle
 *   completed                                              -> chip-complete
 */

export const DUE_SOON_DAYS = 7;

const ORDER = ["overdue", "failed", "due-soon", "assessment-due", "in-progress", "not-started", "completed"];

const CHIP = {
  overdue: "chip chip-error",
  failed: "chip chip-warning",
  "due-soon": "chip chip-warning",
  "assessment-due": "chip chip-progress",
  "in-progress": "chip chip-progress",
  "not-started": "chip chip-idle",
  completed: "chip chip-complete",
};

/** Whole days from today (local) to a YYYY-MM-DD date; negative when past. */
export function daysUntil(isoDate, today = new Date()) {
  if (!isoDate) return null;
  const [y, m, d] = String(isoDate).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const due = new Date(y, m - 1, d);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due - start) / 86_400_000);
}

/**
 * The "finished early" bonus while it can still be won (audit CD12): its
 * points, its last day and the whole days left. Null once the course is
 * complete, the bonus is worth nothing, or the day has passed, so a screen
 * never promises a bonus the leaderboard would not pay.
 *
 * `earlyBy` is the API's own last day (`earlyBy` on My Courses, `early_by`
 * on the course page), the date the points ledger pays `finished_early` on.
 */
export function earlyBonus({ reward, earlyBy, complete = false } = {}, today = new Date()) {
  if (complete || !reward || !(reward.earlyPoints > 0) || !earlyBy) return null;
  const days = daysUntil(earlyBy, today);
  if (days === null || days < 0) return null;
  return { points: reward.earlyPoints, date: String(earlyBy).slice(0, 10), days };
}

/**
 * @param {object} c
 * @param {string} c.status       API status: assigned | in-progress | completed | failed
 * @param {string} [c.dueDate]    YYYY-MM-DD
 * @param {number} [c.progress]   lesson progress, 0 to 100
 * @param {Date}   [today]
 * @returns {{ state: string, chip: string, days: number|null, rank: number, assessmentDue: boolean }}
 *
 * `assessmentDue`: every lesson is done but the course's assessment has not
 * been tried, so the course is not complete yet (completion waits for the
 * pass). It is "In progress" to the server and in every count, but a card at
 * 100% saying "In progress" and "Resume" is the contradiction the audit
 * flagged (X2), so the screens say "Assessment to take" and "Take assessment".
 * An overdue or due-soon chip still wins; the action stays "Take assessment".
 */
export function courseState({ status, dueDate, progress } = {}, today = new Date()) {
  const days = daysUntil(dueDate, today);
  const assessmentDue = status === "in-progress" && Number(progress) >= 100;
  let state;
  if (status === "completed") state = "completed";
  else if (status === "failed") state = days !== null && days < 0 ? "overdue" : "failed";
  else if (days !== null && days < 0) state = "overdue";
  else if (days !== null && days <= DUE_SOON_DAYS) state = "due-soon";
  else if (assessmentDue) state = "assessment-due";
  else if (status === "assigned") state = "not-started";
  else state = "in-progress";
  return { state, chip: CHIP[state], days, rank: ORDER.indexOf(state), assessmentDue };
}

/** Sort courses so the one to act on comes first; ties go to the sooner due date. */
export function byUrgency(a, b, today = new Date()) {
  const sa = courseState(a, today);
  const sb = courseState(b, today);
  if (sa.rank !== sb.rank) return sa.rank - sb.rank;
  return String(a.dueDate || "9999").localeCompare(String(b.dueDate || "9999"));
}

/** "1h 15m", "25 min": declared minutes in words a learner reads at a glance. */
export function minutesLabel(minutes, t) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (m < 60) return t("minutes", { m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? t("hoursMinutes", { h, m: rest }) : t("hours", { h });
}
