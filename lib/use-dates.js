"use client";

import { useMemo } from "react";
import { useLocale } from "next-intl";
import {
  formatDay, formatDayLong, formatDayShort, formatDayTime, formatRelative, formatTime, formatTimeRange, toDate,
} from "@/lib/dates";

/** The date helpers in `lib/dates.js`, bound to the active language. */
export function useDates() {
  const locale = useLocale();
  return useMemo(
    () => ({
      locale,
      toDate,
      day: (v) => formatDay(v, locale),
      dayShort: (v) => formatDayShort(v, locale),
      dayLong: (v) => formatDayLong(v, locale),
      time: (v) => formatTime(v, locale),
      timeRange: (a, b) => formatTimeRange(a, b, locale),
      dayTime: (v) => formatDayTime(v, locale),
      relative: (v) => formatRelative(v, locale),
    }),
    [locale],
  );
}
