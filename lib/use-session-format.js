"use client";

import { useLocale, useTranslations } from "next-intl";
import {
  formatDateRange, formatDayDate, formatTime, formatTimeRange, parseIso, seatsText,
} from "@/lib/sittings";

/**
 * The session screens' dates, times and seat counts in the reader's language.
 *
 * English delegates to the original helpers in `lib/sittings.js`, so its text
 * is byte-for-byte what the journeys match on. Every other language goes
 * through `Intl` with the active locale and the words in `sessions.format`.
 * A calendar day stays a plain date: it is read in UTC so a time zone never
 * moves it.
 */
export function useSessionFormat() {
  const locale = useLocale();
  const t = useTranslations("sessions.format");
  const en = locale === "en";

  const dtf = (opts, date) =>
    new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts }).format(date);
  const dayOf = (p) => new Date(Date.UTC(p.y, p.m, p.d));

  function time(value) {
    if (!value) return "";
    if (en) return formatTime(value);
    const [h, min] = String(value).split(":").map(Number);
    return dtf({ hour: "numeric", minute: "2-digit" }, new Date(Date.UTC(1970, 0, 1, h, min || 0)));
  }

  function timeRange(start, end) {
    if (!start) return "";
    if (en) return formatTimeRange(start, end);
    return end ? t("range", { start: time(start), end: time(end) }) : time(start);
  }

  function dateRange(start, end) {
    if (en) return formatDateRange(start, end);
    const a = parseIso(start);
    if (!a) return t("dateToBeSet");
    const full = { day: "numeric", month: "short", year: "numeric" };
    const b = parseIso(end);
    if (!b || (b.y === a.y && b.m === a.m && b.d === a.d)) return dtf(full, dayOf(a));
    const first = b.y === a.y ? { day: "numeric", month: "short" } : full;
    return t("range", { start: dtf(first, dayOf(a)), end: dtf(full, dayOf(b)) });
  }

  function dayDate(iso) {
    if (en) return formatDayDate(iso);
    const p = parseIso(iso);
    if (!p) return "";
    return dtf({ weekday: "short", day: "numeric", month: "short", year: "numeric" }, dayOf(p));
  }

  /** "4h", "30m" or "4h 30m" from two "HH:MM" times, "" when either is missing. */
  function duration(start, end) {
    if (!start || !end) return "";
    const [sh, sm] = String(start).split(":").map(Number);
    const [eh, em] = String(end).split(":").map(Number);
    let mins = eh * 60 + em - (sh * 60 + sm);
    if (mins < 0) mins += 24 * 60;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return [h ? t("durationHours", { count: h }) : "", m ? t("durationMinutes", { count: m }) : ""]
      .filter(Boolean).join(" ");
  }

  function seats(sitting) {
    if (en) return seatsText(sitting);
    if (!sitting || sitting.registered == null) return "";
    const vars = { registered: sitting.registered, capacity: sitting.capacity };
    if (sitting.status === "cancelled") return t("seatsCancelled", vars);
    if (sitting.is_full) {
      return sitting.waitlist > 0
        ? t("seatsFullWaiting", { ...vars, waiting: sitting.waitlist })
        : t("seatsFull", vars);
    }
    const left = sitting.available ?? Math.max(0, sitting.capacity - sitting.registered);
    return t("seatsLeft", { ...vars, left });
  }

  /** "November 2026", or just "November" with `year: false`. */
  function monthLabel(year, month, { withYear = true } = {}) {
    const d = new Date(Date.UTC(year, month, 1));
    return dtf(withYear ? { month: "long", year: "numeric" } : { month: "long" }, d);
  }

  /** Sunday-first short weekday names for the calendar header. */
  function weekdays() {
    return Array.from({ length: 7 }, (_, i) => dtf({ weekday: "short" }, new Date(Date.UTC(2023, 0, 1 + i))));
  }

  /** "12 Sep 2026" from a date or timestamp, "" when there is no usable date. */
  function shortDate(stamp) {
    const p = parseIso(String(stamp ?? "").slice(0, 10));
    if (!p) return "";
    return new Date(p.y, p.m, p.d).toLocaleDateString(en ? "en-IN" : locale, {
      day: "numeric", month: "short", year: "numeric",
    });
  }

  return { time, timeRange, dateRange, dayDate, duration, seats, monthLabel, weekdays, shortDate };
}
