"use client";

import { useFormatter, useLocale } from "next-intl";
import { APP_TIME_ZONE, toInstant } from "@/lib/dates";

/**
 * next-intl's formatter, except that English dates stay day-first
 * ("30 Nov 2026"), which is how this app has always written them; next-intl
 * would format the bare "en" locale the US way ("Nov 30, 2026"). Every other
 * language uses its own convention. Numbers, lists and relative times are
 * next-intl's own. Dates and times are India time (APP_TIME_ZONE) unless the
 * caller names another zone (a calendar day passes `timeZone: "UTC"`).
 */
export function useAppFormatter() {
  const format = useFormatter();
  const locale = useLocale();
  if (locale !== "en") return format;
  return {
    ...format,
    dateTime: (value, options) =>
      new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIME_ZONE, ...(typeof options === "object" ? options : {}) }).format(
        toInstant(value) ?? new Date(NaN),
      ),
    dateTimeRange: (start, end, options) =>
      new Intl.DateTimeFormat("en-GB", { timeZone: APP_TIME_ZONE, ...(typeof options === "object" ? options : {}) }).formatRange(
        toInstant(start) ?? new Date(NaN),
        toInstant(end) ?? new Date(NaN),
      ),
  };
}
