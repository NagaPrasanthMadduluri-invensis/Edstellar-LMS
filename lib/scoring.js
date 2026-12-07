/**
 * Scoring Rules helpers (CONTEXT.md §8 Recognition).
 *
 * Pure logic for the admin Scoring Rules panel, the Adjust points dialog and
 * the learner history rows. The server enforces every limit again; these keep
 * the screen from offering a request that would answer 4xx.
 */

export const SCORING_POINTS_MIN = 0;
export const SCORING_POINTS_MAX = 1000;
export const ADJUST_REASON_MAX = 200;
export const ADJUST_ADD_MAX = 100000;
export const ADJUST_SET_MAX = 1000000;
export const MANUAL_ADJUSTMENT_TYPE = "manual_adjustment";

/**
 * Validate one rule's points input. Accepts a string from an `<input>` or a
 * number. Returns `{ ok: true, value }` or `{ ok: false, error }`, where
 * `error` is a message key under `adminInsights.scoring.error`.
 */
export function validatePoints(raw) {
  if (raw === "" || raw === null || raw === undefined) return { ok: false, error: "required" };
  const text = String(raw).trim();
  if (!/^-?\d+$/.test(text)) return { ok: false, error: "whole" };
  const value = Number(text);
  if (value < SCORING_POINTS_MIN) return { ok: false, error: "min" };
  if (value > SCORING_POINTS_MAX) return { ok: false, error: "max" };
  return { ok: true, value };
}

/**
 * The rules whose value or switch differs between the saved scoring object's
 * rules and the draft. Same shape as the server's `changed[]`. A rule whose
 * points are not editable (the path bonus) only counts for its switch.
 */
export function changedRules(saved, draft) {
  const before = new Map((saved ?? []).map((r) => [r.key, r]));
  const out = [];
  for (const next of draft ?? []) {
    const prev = before.get(next.key);
    if (!prev) continue;
    const pointsDiffer = next.pointsEditable !== false && prev.points !== next.points;
    const enabledDiffer = Boolean(prev.enabled) !== Boolean(next.enabled);
    if (pointsDiffer || enabledDiffer) {
      out.push({
        key: next.key,
        activity: next.activity,
        fromPoints: prev.points,
        toPoints: next.points,
        fromEnabled: Boolean(prev.enabled),
        toEnabled: Boolean(next.enabled),
      });
    }
  }
  return out;
}

/** The body of a PUT: every rule as `{ key, points, enabled }`. */
export function rulesPayload(rules) {
  return (rules ?? []).map((r) => ({
    key: r.key,
    ...(r.pointsEditable === false ? {} : { points: r.points }),
    enabled: Boolean(r.enabled),
  }));
}

/** True when every editable rule's points are valid. */
export function allPointsValid(rules) {
  return (rules ?? []).every((r) => r.pointsEditable === false || validatePoints(r.points).ok);
}

/** Whole-number difference needed to take `current` to `target`. */
export function setTotalDelta(current, target) {
  return Math.trunc(Number(target)) - Math.trunc(Number(current));
}

/**
 * The learner's total after an adjustment, for the live preview. `mode` is
 * "add" (signed amount) or "set" (new total). Returns null while the input is
 * not a whole number, and never goes below 0 (the server refuses that case,
 * the preview shows it as the raw figure so the admin sees why).
 */
export function previewTotal(mode, current, raw) {
  if (current === null || current === undefined) return null;
  const text = String(raw ?? "").trim();
  if (!/^-?\d+$/.test(text)) return null;
  const value = Number(text);
  return mode === "set" ? value : Number(current) + value;
}

/** Why an adjustment input cannot be sent, as a key under `adjust.error`, or null. */
export function adjustmentError(mode, current, rawPoints, reason) {
  // `current` is null when the screen does not know the total (the People
  // list); the server then does the same-total and below-zero checks.
  const known = current !== null && current !== undefined;
  const text = String(rawPoints ?? "").trim();
  if (!/^-?\d+$/.test(text)) return "whole";
  const value = Number(text);
  if (mode === "add") {
    if (value === 0) return "zero";
    if (Math.abs(value) > ADJUST_ADD_MAX) return "tooBig";
  } else {
    if (value < 0) return "negative";
    if (value > ADJUST_SET_MAX) return "tooBig";
    if (known && value === Number(current)) return "same";
  }
  if (known && mode === "add" && Number(current) + value < 0) return "belowZero";
  const trimmed = String(reason ?? "").trim();
  if (trimmed.length === 0) return "reasonRequired";
  if (trimmed.length > ADJUST_REASON_MAX) return "reasonLong";
  return null;
}

/**
 * How a learner's points-history row is labelled. A manual adjustment reads
 * "Awarded by L&D: <reason>" (positive) or "Adjusted by L&D: <reason>"
 * (negative); every other row keeps its own activity. Returns
 * `{ kind: "awarded" | "adjusted" | "plain", reason }` so the component picks
 * the translated wording.
 */
export function historyLabel(row) {
  if (row?.type !== MANUAL_ADJUSTMENT_TYPE) return { kind: "plain", reason: "" };
  return { kind: Number(row.points) > 0 ? "awarded" : "adjusted", reason: row.detail ?? "" };
}

/** "+50" / "-20" / "0" for a history or adjustment amount. */
export function signedPoints(n) {
  const v = Number(n) || 0;
  return v > 0 ? `+${v}` : String(v);
}
