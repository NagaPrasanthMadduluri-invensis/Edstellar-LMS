/**
 * The one place the app writes dates and times for people.
 *
 * Pure functions taking (value, locale). English is day-first via en-GB
 * ("27 Nov 2026", 24-hour "14:16"); every other locale passes through to Intl
 * unchanged, so Arabic keeps Arabic conventions. A value that is empty or not
 * a date yields null, so callers can fall back to a dash.
 */

const intlLocale = (locale) => (!locale || locale === "en" ? "en-GB" : locale);

/**
 * A Date from a Postgres timestamp ("2026-06-06 02:54:34+00"), an ISO string,
 * a bare calendar day ("2026-05-31", read as that day in the reader's own zone
 * so it never shifts) or a Date. Null for empty or invalid input.
 */
export function toDate(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number") {
    const n = new Date(value);
    return Number.isNaN(n.getTime()) ? null : n;
  }
  const raw = String(value).trim();
  if (!raw) return null;
  // A Postgres `date` serialised as UTC midnight ("2026-05-31T00:00:00.000Z") is still a bare day.
  const bare = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z)?$/.exec(raw);
  if (bare) {
    const d = new Date(Number(bare[1]), Number(bare[2]) - 1, Number(bare[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const iso = raw.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** A clock time on today's date from "HH:MM[:SS]", else the value as a date. */
function toClock(value) {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(value ?? "").trim());
  if (m) {
    const d = new Date();
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    return d;
  }
  return toDate(value);
}

const timeOptions = (locale) =>
  !locale || locale === "en"
    ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
    : { hour: "numeric", minute: "2-digit" };

/** "27 Nov 2026". */
export function formatDay(value, locale) {
  const d = toDate(value);
  if (!d) return null;
  return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "short", year: "numeric" }).format(d);
}

/** "27 Nov" for the current year, "27 Nov 2025" otherwise. For tight spaces. */
export function formatDayShort(value, locale, now = new Date()) {
  const d = toDate(value);
  if (!d) return null;
  const opts = { day: "numeric", month: "short" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return new Intl.DateTimeFormat(intlLocale(locale), opts).format(d);
}

/** "14:16" in English, the locale's own clock elsewhere. Accepts "HH:MM" too. */
export function formatTime(value, locale) {
  const d = toClock(value);
  if (!d) return null;
  return new Intl.DateTimeFormat(intlLocale(locale), timeOptions(locale)).format(d);
}

/** "14:16–14:24". With no usable end, just the start time. */
export function formatTimeRange(start, end, locale) {
  const a = toClock(start);
  if (!a) return null;
  const b = toClock(end);
  if (!b) return formatTime(a, locale);
  return new Intl.DateTimeFormat(intlLocale(locale), timeOptions(locale)).formatRange(a, b);
}

/** "27 Nov 2026, 14:16". */
export function formatDayTime(value, locale) {
  const d = toDate(value);
  if (!d) return null;
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric", month: "short", year: "numeric", ...timeOptions(locale),
  }).format(d);
}

/** "27 Nov 2026" in full words for the month: "27 November 2026". */
export function formatDayLong(value, locale) {
  const d = toDate(value);
  if (!d) return null;
  return new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", month: "long", year: "numeric" }).format(d);
}

/** "2 days ago". Only for recent activity feeds; falls back to formatDayShort past a week. */
export function formatRelative(value, locale, now = new Date()) {
  const d = toDate(value);
  if (!d) return null;
  const secs = Math.round((d.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(secs);
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  if (abs < 60) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(secs / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(secs / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(secs / 86400), "day");
  return formatDayShort(d, locale, now);
}
