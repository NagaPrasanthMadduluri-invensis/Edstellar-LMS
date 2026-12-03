/**
 * Where a booked session stands for the learner: upcoming, live, ended or
 * cancelled (learner audit 2026-12-02; owner's Q6 answer 2026-12-03).
 *
 * The API decides it (`timing`, `joinable`, `join_opens_at` on
 * `GET /learner/sessions`, from `learnerTiming()` in the server's
 * session-status.util.ts): a session is Past once its last date's end time has
 * passed, "Live now" only while a sitting is running, and Join opens 10
 * minutes before it starts. Nothing here reads the clock to second-guess it.
 *
 * The fallback maps the older `display_status` for a payload without `timing`,
 * so a client running ahead of the API still sorts sessions sensibly.
 */
const FROM_DISPLAY = {
  upcoming: "upcoming",
  in_progress: "live",
  completed: "ended",
  cancelled: "cancelled",
};

import { formatTime } from "@/lib/dates";

export function timingOf(s) {
  if (s?.timing) return s.timing;
  return FROM_DISPLAY[s?.display_status || s?.status] || "upcoming";
}

/** True for the two states a learner can still turn up to. */
export function isAhead(s) {
  const t = timingOf(s);
  return t === "upcoming" || t === "live";
}

/** A virtual session with a real meeting link. */
export function joinLink(s) {
  const url = s?.venue_url;
  return s?.session_type !== "ILT" && typeof url === "string" && url.startsWith("http") ? url : null;
}

/** "14:50" in the reader's locale, from the API's join_opens_at. */
export function joinOpensLabel(s, locale) {
  if (!s?.join_opens_at) return null;
  return formatTime(s.join_opens_at, locale);
}
