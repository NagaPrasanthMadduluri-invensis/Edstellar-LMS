"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CalendarDays, ChevronRight, MapPin, Video } from "lucide-react";

import { cn } from "@/lib/utils";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { apiClient } from "@/lib/api-client";

/**
 * The sittings this learner still has to turn up to.
 *
 * A second VIEW over `GET /api/learner/sessions` — the same call My Sessions
 * and the Training Calendar make — never a dashboard-specific endpoint. Three
 * reads of "my sessions" that can disagree about which ones are mine is the
 * thing §10.3.1.13 records for the trainer's calendar, and it applies here
 * for the same reason.
 *
 * `display_status` arrives DERIVED from the API (§10.3). Nothing here
 * recomputes "has it started?" from the browser clock, or this panel would
 * contradict the session list beside it the moment the two disagreed about
 * the time.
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
    .filter((s) => s.display_status === "upcoming" || s.display_status === "in_progress")
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(0, limit);

  return (
    // A right-column block on Home: the same frosted panel, quiet mono heading
    // and compact rows as "Due soon" beside it (2026-12-01 layout).
    <Box as="section" aria-labelledby="home-sessions" className="glass rounded-2xl p-4">
      <Box className="mb-3 flex items-center justify-between gap-2">
        <Text as="h2" id="home-sessions" className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-text-3">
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
            const virtual = s.session_type === "Virtual";
            const Icon = virtual ? Video : MapPin;
            return (
              <Box as="li" key={s.id}>
                <Link href="/my-sessions" className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/50">
                  <Box className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/80">
                    <Icon className="h-4 w-4 text-accent-blue" />
                  </Box>
                  <Box className="min-w-0 flex-1">
                    <Text as="p" className="truncate text-[12.5px] font-medium text-ink">{s.title}</Text>
                    <Text as="p" className="truncate text-[10.5px] text-text-3">
                      {formatDate(s.date, locale, t("dateTbc"))} · {s.start_time}–{s.end_time}
                    </Text>
                  </Box>
                  {s.display_status === "in_progress" && (
                    <Text as="span" className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold", "bg-accent-blue/12 text-accent-blue")}>
                      {t("now")}
                    </Text>
                  )}
                </Link>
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
  const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return String(value);
  return new Date(y, m - 1, d).toLocaleDateString(locale, {
    day: "numeric", month: "short", year: "numeric",
  });
}
