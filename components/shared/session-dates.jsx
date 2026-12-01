"use client";

import { useLocale, useTranslations } from "next-intl";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { formatSessionDates, scheduleOf } from "@/lib/sittings";
import { useSessionFormat } from "@/lib/use-session-format";

/**
 * A session's dates, the same way in all three portals (0076, BACKEND_STRUCTURE
 * 10.67). Each date in order, with a Postponed or Preponed chip and the day it
 * moved from when an admin moved it.
 */

/**
 * Postponed (ochre) or Preponed (accent); nothing for a date never moved.
 * `onDark` for a chip inside a selected navy tab: the 12% tints go muddy on
 * navy (design-status-and-surfaces §10.3), so it becomes a solid light pill.
 */
export function DateChangeChip({ change, className, onDark = false }) {
  const t = useTranslations("sessions.dates");
  const label = change === "postponed" || change === "preponed" ? t(change) : "";
  if (!label) return null;
  const tone = onDark
    ? cn("rounded-full bg-white px-2 py-0.5 font-semibold", change === "postponed" ? "text-warning" : "text-accent-blue")
    : cn("chip", change === "postponed" ? "chip-warning" : "chip-progress");
  return (
    <Text as="span" className={cn("text-[10px]", tone, className)}>
      {label}
    </Text>
  );
}

/** "5th, 6th November and 2nd December 2026", from the API's words when sent. */
export function sessionDatesText(session) {
  return session?.dates_text || formatSessionDates(scheduleOf(session).map((d) => d.date));
}

/**
 * `sessionDatesText` in the viewer's language. The API's `dates_text` and
 * `formatSessionDates` are English ordinals ("5th, 6th November"), so other
 * languages list each date in their own format instead.
 */
export function useSessionDatesText() {
  const locale = useLocale();
  const { dayDate } = useSessionFormat();
  return (session) =>
    locale === "en"
      ? sessionDatesText(session)
      : scheduleOf(session).map((d) => dayDate(d.date)).filter(Boolean).join(", ");
}

/**
 * Every date, chronologically. `compact` renders one wrapped line of chips;
 * the default is a list with "moved from" under each changed date.
 */
export function SessionDateList({ session, compact = false, className }) {
  const t = useTranslations("sessions.dates");
  const { dayDate } = useSessionFormat();
  const dates = scheduleOf(session);
  if (dates.length === 0) return null;
  if (compact) {
    return (
      <div className={cn("flex flex-wrap items-center gap-1.5", className)} data-testid="session-dates">
        {dates.map((d) => (
          <Text as="span" key={d.id ?? d.date} className="inline-flex items-center gap-1 text-xs text-ink">
            {dayDate(d.date)}
            <DateChangeChip change={d.change} />
          </Text>
        ))}
      </div>
    );
  }
  return (
    <ul className={cn("space-y-1", className)} data-testid="session-dates">
      {dates.map((d) => (
        <li key={d.id ?? d.date} className="flex flex-wrap items-center gap-2">
          <Text as="span" className="text-sm font-medium text-ink">{dayDate(d.date)}</Text>
          <DateChangeChip change={d.change} />
          {d.change && d.previous_date && (
            <Text as="span" className="text-xs text-ink/60">{t("movedFrom", { date: dayDate(d.previous_date) })}</Text>
          )}
        </li>
      ))}
    </ul>
  );
}
