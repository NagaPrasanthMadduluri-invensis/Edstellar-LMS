"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, ChevronRight, MapPin, Video } from "lucide-react";

import { cn } from "@/lib/utils";
import { formatDay, formatTimeRange } from "@/lib/dates";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { apiClient } from "@/lib/api-client";
import { isAhead, joinLink, joinOpensLabel, timingOf } from "@/lib/session-timing";

/**
 * The sittings this learner still has to turn up to.
 *
 * A second VIEW over `GET /api/learner/sessions` — the same call My Sessions
 * and the Training Calendar make — never a dashboard-specific endpoint. Three
 * reads of "my sessions" that can disagree about which ones are mine is the
 * thing §10.3.1.13 records for the trainer's calendar, and it applies here
 * for the same reason.
 *
 * `timing` arrives DERIVED from the API (`lib/session-timing.js`). Nothing
 * here recomputes "has it started?" from the browser clock, or this panel
 * would contradict My Sessions the moment the two disagreed about the time.
 * A session that has ended leaves this list even before the trainer marks it
 * complete (learner audit 2026-12-02: ended sittings showed as "Now").
 */
export function DashboardUpcomingSessions({ limit = 3 }) {
  const t = useTranslations("dashboard.upcomingSessions");
  const locale = useLocale();
  const [sessions, setSessions] = useState(null);

  useEffect(() => {
    let cancelled = false;
    apiClient("/api/learner/sessions")
      .then((d) => { if (!cancelled) setSessions(d.sessions || []); })
      // Silent, and the panel reads as empty. The dashboard is six panels
      // wide and one of them failing must not put an error banner across
      // somebody's morning — the rule the notification bell already follows.
      .catch(() => { if (!cancelled) setSessions([]); });
    return () => { cancelled = true; };
  }, []);

  const upcoming = (sessions ?? [])
    .filter(isAhead)
    // Live first, then by date.
    .sort((a, b) =>
      (timingOf(a) === "live" ? 0 : 1) - (timingOf(b) === "live" ? 0 : 1)
      || String(a.date).localeCompare(String(b.date)))
    .slice(0, limit);

  return (
    // A right-column block on Home: the same frosted panel, quiet mono heading
    // and compact rows as "Due soon" beside it (2026-12-01 layout).
    <Box as="section" aria-labelledby="home-sessions" className="glass rounded-2xl p-4">
      <Box className="mb-3 flex items-center justify-between gap-2">
        <Text as="h2" id="home-sessions" className="text-[15px] font-semibold leading-snug text-ink">
          {t("title")}
        </Text>
        <Link href="/my-sessions" className="flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-accent-blue hover:underline">
          {t("viewAll")} <ChevronRight className="h-3 w-3 rtl:-scale-x-100" />
        </Link>
      </Box>

      {sessions === null ? (
        <Box className="space-y-2">
          {[0, 1].map((i) => (
            <Box key={i} className="h-11 animate-pulse rounded-lg bg-white/50" />
          ))}
        </Box>
      ) : upcoming.length === 0 ? (
        <Box className="flex items-center gap-3 rounded-lg px-1.5 py-1">
          <Box className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/80">
            <CalendarDays className="h-4 w-4 text-text-3" />
          </Box>
          <Box className="min-w-0">
            <Text as="p" className="text-[12.5px] text-text-2">{t("empty")}</Text>
            {/* Where a learner can DO something about it: the catalogue is the
                only place they can book themselves onto one. */}
            <Link href="/catalogue" className="text-[11.5px] font-bold text-accent-blue hover:underline">
              {t("browse")}
            </Link>
          </Box>
        </Box>
      ) : (
        <Box as="ul" className="space-y-1">
          {upcoming.map((s) => {
            const virtual = s.session_type !== "ILT";
            const Icon = virtual ? Video : MapPin;
            const live = timingOf(s) === "live";
            const url = joinLink(s);
            const opens = url && !s.joinable ? joinOpensLabel(s, locale) : null;
            return (
              <Box as="li" key={s.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/50">
                <Link href="/my-sessions" className="flex min-w-0 flex-1 items-center gap-3">
                  <Box className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/80">
                    <Icon className="h-4 w-4 text-accent-blue" />
                  </Box>
                  <Box className="min-w-0 flex-1">
                    <Text as="p" className="truncate text-[12.5px] font-medium text-ink">{s.title}</Text>
                    <Text as="p" className="truncate text-[11px] text-text-2">
                      {live && (
                        <Text as="span" className="me-1 font-bold text-[length:inherit] text-danger">{t("liveNow")} ·</Text>
                      )}
                      {formatDate(s.date, locale, t("dateTbc"))} · {formatTimeRange(s.start_time, s.end_time, locale) ?? ""}
                    </Text>
                    {opens && (
                      <Text as="p" className="truncate text-[11px] text-text-3">{t("joinFrom", { time: opens })}</Text>
                    )}
                  </Box>
                </Link>
                {url && s.joinable && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-[12px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue",
                      "bg-accent-blue text-white hover:brightness-110",
                    )}
                  >
                    {t("join")}
                  </a>
                )}
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}

/** `sessions.date` is a plain `YYYY-MM-DD`, so it is built from its own parts
 *  rather than handed to `new Date()` (§10.3.1.15). */
function formatDate(value, locale, tbc) {
  if (!value) return tbc;
  return formatDay(value, locale) ?? String(value);
}
