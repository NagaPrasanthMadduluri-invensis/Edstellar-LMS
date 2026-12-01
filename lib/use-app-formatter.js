"use client";

import { useFormatter, useLocale } from "next-intl";

/**
 * next-intl's formatter, except that English dates stay day-first
 * ("30 Nov 2026"), which is how this app has always written them; next-intl
 * would format the bare "en" locale the US way ("Nov 30, 2026"). Every other
 * language uses its own convention. Numbers, lists and relative times are
 * next-intl's own.
 */
export function useAppFormatter() {
  const format = useFormatter();
  const locale = useLocale();
  if (locale !== "en") return format;
  return {
    ...format,
    dateTime: (value, options) =>
      new Intl.DateTimeFormat("en-GB", typeof options === "object" ? options : undefined).format(
        value instanceof Date ? value : new Date(value),
      ),
    dateTimeRange: (start, end, options) =>
      new Intl.DateTimeFormat("en-GB", typeof options === "object" ? options : undefined).formatRange(
        start instanceof Date ? start : new Date(start),
        end instanceof Date ? end : new Date(end),
      ),
  };
}
