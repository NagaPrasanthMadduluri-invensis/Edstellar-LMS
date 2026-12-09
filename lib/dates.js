/**
 * The one place the app reads and writes dates and times for people.
 *
 * Every date and time on screen is India time (Asia/Kolkata), whatever zone
 * the browser is in, and "today" is the India day. Three kinds of value:
 *
 *   - Instant: an ISO string ("2026-12-09T19:00:00Z", "...+05:30"), Postgres
 *     text ("2026-12-09 19:00:00+00"), a Date or epoch ms. Shown in India time.
 *   - Calendar day: "YYYY-MM-DD" (a due date, a session date, a `date` column).
 *     It is a day, not a moment, and is shown as written: it never shifts.
 *   - Wall clock: "HH:MM[:SS]" (a session's India start time). Printed as is.
 *
 * API
 *   APP_TIME_ZONE                      "Asia/Kolkata"
 *   isCalendarDay(v) -> boolean        v is a bare "YYYY-MM-DD" naming a real date
 *   toInstant(v) -> Date|null          instant; a calendar day becomes its India midnight
 *   indiaParts(v) -> {year, month (1-12), day, hour, minute, second, weekday (0 = Sun)}|null
 *   indiaDayOf(v) -> "YYYY-MM-DD"|null the India day of an instant; a calendar day as is
 *   todayIndia(now = new Date())       the India day now, "YYYY-MM-DD"
 *   addDaysIso(day, n) -> "YYYY-MM-DD"|null
 *   daysBetween(a, b) -> number|null   whole days from day a to day b (b later = positive)
 *   toDate(v) -> Date|null             legacy: a calendar day is LOCAL midnight (for
 *                                      comparisons only; never format that Date)
 *   formatDay / formatDayShort / formatDayLong / formatTime / formatTimeRange /
 *   formatDayTime / formatRelative (value, locale[, now]) -> string|null
 *
 * English is day-first via en-GB ("27 Nov 2026", 24-hour "14:16"); every other
 * locale passes through to Intl unchanged. Empty or invalid input yields null,
 * so callers can fall back to a dash.
 */

export const APP_TIME_ZONE = "Asia/Kolkata";
/** India has no daylight saving: UTC+05:30 all year. */
const INDIA_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

const intlLocale = (locale) => (!locale || locale === "en" ? "en-GB" : locale);

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CLOCK_RE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

/** True for a bare calendar day "YYYY-MM-DD" that names a real date. */
export function isCalendarDay(value) {
  if (typeof value !== "string") return false;
  const m = DAY_RE.exec(value.trim());
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const u = new Date(Date.UTC(y, mo - 1, d));
  return u.getUTCFullYear() === y && u.getUTCMonth() === mo - 1 && u.getUTCDate() === d;
}

/** A calendar day as a Date at UTC midnight (format it with timeZone "UTC"). */
function calendarUtc(day) {
  const m = DAY_RE.exec(String(day).trim());
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

/** A Date from an instant string (ISO or Postgres text), or null. */
function parseInstant(raw) {
  // "2026-12-09 19:00:00.123+00" -> "2026-12-09T19:00:00.123+00:00"
  let iso = raw
    .replace(" ", "T")
    .replace(/([+-]\d{2})$/, "$1:00")
    .replace(/([+-]\d{2})(\d{2})$/, "$1:$2");
  // Microseconds ("...04:30:00.123456Z") are not portable to Date.parse.
  iso = iso.replace(/(\.\d{3})\d+/, "$1");
  // No zone at all: read as UTC, like the v2 helper (never the browser's zone).
  if (/T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(iso)) iso += "Z";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * The instant a value names: a Date, epoch ms, ISO or Postgres text. A
 * calendar day becomes the start of that India day. Null for empty, invalid
 * or a bare "HH:MM" clock.
 */
export function toInstant(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number") {
    const n = new Date(value);
    return Number.isNaN(n.getTime()) ? null : n;
  }
  const raw = String(value).trim();
  if (!raw || CLOCK_RE.test(raw)) return null;
  if (isCalendarDay(raw)) return new Date(calendarUtc(raw).getTime() - INDIA_OFFSET_MS);
  if (DAY_RE.test(raw)) return null;
  return parseInstant(raw);
}

/**
 * A value's calendar parts in India time. A calendar day gives its own date
 * at 00:00. Null for invalid input.
 */
export function indiaParts(value) {
  if (isCalendarDay(value)) {
    const d = calendarUtc(value);
    return {
      year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
      hour: 0, minute: 0, second: 0, weekday: d.getUTCDay(),
    };
  }
  const t = toInstant(value);
  if (!t) return null;
  // India is a fixed +05:30, so shifting and reading UTC parts is exact and
  // does not depend on the browser's own zone.
  const d = new Date(t.getTime() + INDIA_OFFSET_MS);
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds(), weekday: d.getUTCDay(),
  };
}

const pad = (n, w = 2) => String(n).padStart(w, "0");

/** "YYYY-MM-DD": the India day of an instant; a calendar day unchanged. Null when invalid. */
export function indiaDayOf(value) {
  if (isCalendarDay(value)) return value.trim();
  const p = indiaParts(value);
  return p ? `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}` : null;
}

/** Today's India day, "YYYY-MM-DD". */
export function todayIndia(now = new Date()) {
  return indiaDayOf(now);
}

/** The calendar day `n` days after `day` (negative goes back). Null when invalid. */
export function addDaysIso(day, n) {
  const d = indiaDayOf(day);
  if (!d || !Number.isFinite(Number(n))) return null;
  return new Date(calendarUtc(d).getTime() + Math.round(Number(n)) * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from day `a` to day `b` (India days for instants). Null when either is invalid. */
export function daysBetween(a, b) {
  const x = indiaDayOf(a);
  const y = indiaDayOf(b);
  if (!x || !y) return null;
  return Math.round((calendarUtc(y).getTime() - calendarUtc(x).getTime()) / DAY_MS);
}

/**
 * Legacy: a Date from a Postgres timestamp, an ISO string, a bare calendar
 * day (read as LOCAL midnight so local comparisons keep the day) or a Date.
 * Never format the Date of a calendar day: pass the original value to the
 * formatters below.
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
  // Only a bare YYYY-MM-DD is a calendar day: "…T00:00:00Z" is a real instant (05:30 India).
  const bare = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (bare) {
    const d = new Date(Number(bare[1]), Number(bare[2]) - 1, Number(bare[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return parseInstant(raw);
}

/**
 * What a formatter formats: { date, timeZone }. A calendar day is its UTC
 * midnight read in UTC; with `clock`, a "HH:MM" wall clock is 1970-01-01 at
 * that time read in UTC (never converted); anything else is an instant read
 * in India time.
 */
function subject(value, { clock = false } = {}) {
  if (clock && typeof value === "string") {
    const m = CLOCK_RE.exec(value.trim());
    if (m) {
      const h = Number(m[1]);
      const mi = Number(m[2]);
      if (h > 23 || mi > 59) return null;
      return { date: new Date(Date.UTC(1970, 0, 1, h, mi)), timeZone: "UTC", wall: true };
    }
  }
  if (isCalendarDay(value)) return { date: calendarUtc(value), timeZone: "UTC" };
  const d = toInstant(value);
  return d ? { date: d, timeZone: APP_TIME_ZONE } : null;
}

const fmt = (locale, opts, s) =>
  new Intl.DateTimeFormat(intlLocale(locale), { ...opts, timeZone: s.timeZone }).format(s.date);

const timeOptions = (locale) =>
  !locale || locale === "en"
    ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
    : { hour: "numeric", minute: "2-digit" };

/** "27 Nov 2026". */
export function formatDay(value, locale) {
  const s = subject(value);
  return s ? fmt(locale, { day: "numeric", month: "short", year: "numeric" }, s) : null;
}

/** "27 Nov" in the current India year, "27 Nov 2025" otherwise. For tight spaces. */
export function formatDayShort(value, locale, now = new Date()) {
  const s = subject(value);
  if (!s) return null;
  const opts = { day: "numeric", month: "short" };
  if (indiaParts(value)?.year !== indiaParts(now)?.year) opts.year = "numeric";
  return fmt(locale, opts, s);
}

/** "14:16" in English, the locale's own clock elsewhere. A "HH:MM" clock is printed as is. */
export function formatTime(value, locale) {
  const s = subject(value, { clock: true });
  return s ? fmt(locale, timeOptions(locale), s) : null;
}

/** "14:16–14:24". With no usable end, just the start time. */
export function formatTimeRange(start, end, locale) {
  const a = subject(start, { clock: true });
  if (!a) return null;
  const b = subject(end, { clock: true });
  if (!b) return formatTime(start, locale);
  if (a.timeZone !== b.timeZone) return `${formatTime(start, locale)}–${formatTime(end, locale)}`;
  return new Intl.DateTimeFormat(intlLocale(locale), { ...timeOptions(locale), timeZone: a.timeZone })
    .formatRange(a.date, b.date);
}

/** "27 Nov 2026, 14:16". */
export function formatDayTime(value, locale) {
  const s = subject(value);
  return s
    ? fmt(locale, { day: "numeric", month: "short", year: "numeric", ...timeOptions(locale) }, s)
    : null;
}

/** "27 November 2026". */
export function formatDayLong(value, locale) {
  const s = subject(value);
  return s ? fmt(locale, { day: "numeric", month: "long", year: "numeric" }, s) : null;
}

/** "2 days ago". Only for recent activity feeds; falls back to formatDayShort past a week. */
export function formatRelative(value, locale, now = new Date()) {
  const d = toInstant(value);
  if (!d) return null;
  const secs = Math.round((d.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(secs);
  const rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: "auto" });
  if (abs < 60) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(secs / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(secs / 3600), "hour");
  if (abs < 7 * 86400) return rtf.format(Math.round(secs / 86400), "day");
  return formatDayShort(value, locale, now);
}
