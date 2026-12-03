/**
 * Popup notifications (owner request, 2026-12-02).
 *
 * Every notification still lands in the bell. The IMPORTANT ones also pop up
 * at the top centre of the screen, coloured by what they mean:
 *   good   green  a course, path or session given to you, a certificate, a badge
 *   heads  amber  due soon, due today, a nudge, a rescheduled session
 *   alert  red    overdue, a cancelled session, a declined certification
 * Anything not listed here (community replies, kudos, rank) stays bell-only.
 *
 * This file is plain data plus three tiny helpers: the event bus the popup
 * layer listens on, the chime, and the per-browser mute switch.
 */

export const POPUP_TONE = {
  // Learner: good news
  course_assigned: "good",
  journey_assigned: "good",
  session_enrolled: "good",
  certificate_issued: "good",
  badge_earned: "good",
  external_cert_approved: "good",
  // Achievements, celebrated on Home (2026-12-03): elsewhere a popup + chime.
  course_completed: "good",
  skill_gained: "good",
  points_milestone: "good",
  streak_milestone: "good",
  leaderboard_best: "good",
  // Learner: heads-up
  course_due_soon: "heads",
  course_due_today: "heads",
  course_nudge: "heads",
  manager_nudge: "heads",
  session_rescheduled: "heads",
  // Learner: needs action
  course_overdue: "alert",
  session_cancelled: "alert",
  external_cert_rejected: "alert",
  // Trainer
  session_assigned_trainer: "good",
  session_trainer_set: "good",
  // Admin
  data_request_received: "heads",
  seat_request_answered: "heads",
  external_cert_submitted: "heads",
  email_delivery_failed: "alert",
  security_incident_notice: "alert",
};

/**
 * Achievements Learner Home celebrates (mirrors CELEBRATION_TYPES in
 * server/src/common/achievements.ts). On Home their popup is silent, because
 * the celebration carries its own sound.
 */
export const CELEBRATION_TYPES = new Set([
  "course_completed",
  "badge_earned",
  "certificate_issued",
  "skill_gained",
  "points_milestone",
  "streak_milestone",
  "leaderboard_best",
]);

/** Popups older than this are not shown, even if unread (the sign-in catch-up). */
export const POPUP_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** At most this many at once; the rest become one "+N more in your bell". */
export const POPUP_MAX_VISIBLE = 3;

const EVENT = "lms:popup";

/** Show a popup from anywhere: `{ id, tone, title, body, href }`. */
export function showPopup(popup) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: popup }));
}

export function onPopup(handler) {
  const listener = (e) => handler(e.detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

/** The person's sound choice, remembered in this browser only. On by default. */
const SOUND_KEY = "lms_popup_sound";
export function popupSoundOn() {
  try { return window.localStorage.getItem(SOUND_KEY) !== "off"; } catch { return true; }
}
export function setPopupSound(on) {
  try { window.localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch { /* private mode */ }
}

/**
 * A short, soft chime, synthesised (no sound file to load). Good news rises,
 * a heads-up is a single mid tone, an alert is a lower double tone. Browsers
 * refuse audio until the person has interacted with the page, so the very
 * first popup after sign-in may be silent; that refusal is swallowed here.
 */
let ctx = null;
export function playChime(tone) {
  if (typeof window === "undefined" || !popupSoundOn()) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = ctx || new AudioCtx();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const notes =
      tone === "good" ? [[660, 0], [880, 0.12]]
        : tone === "alert" ? [[440, 0], [330, 0.18]]
          : [[600, 0]];
    for (const [freq, at] of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + at;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.18, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.34);
    }
  } catch {
    /* audio blocked or unavailable: the popup still shows */
  }
}

/** Which notification ids this browser already popped, per person. */
const SEEN_MAX = 300;
export function popupSeen(userId) {
  try { return new Set(JSON.parse(window.localStorage.getItem(`lms_popped_${userId}`) || "[]")); } catch { return new Set(); }
}
export function rememberPopped(userId, ids) {
  try {
    const all = [...popupSeen(userId), ...ids].slice(-SEEN_MAX);
    window.localStorage.setItem(`lms_popped_${userId}`, JSON.stringify(all));
  } catch { /* private mode: popups may repeat once, nothing breaks */ }
}

/**
 * The celebration's sound (2026-12-03), in two parts that follow the picture:
 *   "burst"  a bright rising arpeggio with a shimmer, where the confetti starts;
 *   "land"   a warm two-note bell as the trail reaches Achievements.
 * `pan` (-1 left .. 1 right) places it where it happens on screen, so the
 * sound travels with the light. Synthesised like the chime: no file to load,
 * and it obeys the same sound switch.
 */
export function playCelebration(part, pan = 0) {
  if (typeof window === "undefined" || !popupSoundOn()) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = ctx || new AudioCtx();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const out = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    if (out.pan) out.pan.value = Math.max(-1, Math.min(1, pan));
    out.connect(ctx.destination);
    const note = (freq, at, len, peak, type = "sine") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const t0 = ctx.currentTime + at;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      osc.connect(gain).connect(out);
      osc.start(t0);
      osc.stop(t0 + len + 0.02);
    };
    if (part === "burst") {
      // C6 E6 G6 C7, then a sprinkle of high partials.
      [1047, 1319, 1568, 2093].forEach((f, i) => note(f, i * 0.075, 0.42, 0.12, "triangle"));
      for (let i = 0; i < 9; i++) note(2600 + Math.random() * 1800, 0.3 + i * 0.07, 0.25, 0.035);
    } else {
      note(784, 0, 1.1, 0.14);
      note(1175, 0.11, 1.3, 0.11);
      note(1568, 0.11, 0.9, 0.04, "triangle");
    }
  } catch {
    /* audio blocked or unavailable: the celebration still shows */
  }
}
