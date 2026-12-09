"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CalendarDays, ChevronLeft, ChevronRight, ChevronRight as Arrow,
  Clock, MapPin, Users, Video,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { SittingEntry } from "@/components/shared/sitting-entry";
import { DateChangeChip, SessionDateList } from "@/components/shared/session-dates";
import { calendarEntries, pendingEntries, sittingsOf } from "@/lib/sittings";
import { useSessionFormat } from "@/lib/use-session-format";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { indiaParts } from "@/lib/dates";

/**
 * The trainer's Training calendar.
 *
 * **It is a second VIEW over `GET /api/trainer/sessions`, not a second
 * query.** My Sessions already reads every session assigned to this trainer
 * with its date, times, venue and attendance counts; a calendar endpoint
 * beside it would be two definitions of "my sessions" that could disagree
 * about, say, whether a cancelled sitting still counts. Same rule the KPI
 * tiles follow — reduce from the rows already on screen (§10.3.1.8).
 *
 * The API filters by `trainer_user_id` in SQL (including batch assignments),
 * so there is no "all sessions" state for this component to get wrong.
 */

/**
 * Status carries the fill weight, per §10.3 — the same four a session has
 * everywhere else. `in_progress` arrives derived from the API
 * (`display_status`); nothing here recomputes it from the clock, or the
 * calendar would disagree with the session list beside it.
 */
const STATUS = {
  upcoming:    { key: "upcoming",    dot: "bg-text-3",     chip: "chip chip-idle" },
  in_progress: { key: "inProgress", dot: "bg-accent-blue", chip: "chip chip-progress" },
  completed:   { key: "completed",   dot: "bg-success",     chip: "chip chip-complete" },
  cancelled:   { key: "cancelled",   dot: "bg-danger",      chip: "chip chip-error" },
};

function statusOf(s) {
  return s?.display_status || s?.status || "upcoming";
}

/** Monday-first, which is how a working week is read here. */
function mondayFirst(jsDay) {
  return (jsDay + 6) % 7;
}

export function TrainerTrainingCalendar() {
  const t = useTranslations("trainer.calendar");
  const tStatus = useTranslations("sessions.status");
  const { dayDate, timeRange, seats, monthLabel, weekdays } = useSessionFormat();
  /* The shared helper is Sunday-first; a working week here starts on Monday. */
  const weekdayNames = (() => {
    const w = weekdays();
    return [...w.slice(1), w[0]];
  })();
  // Today's India date as { year, month (0-11), day }, whatever the browser zone.
  const todayParts = indiaParts(new Date());
  const today = { year: todayParts.year, month: todayParts.month - 1, day: todayParts.day };
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);
  const [view, setView] = useState({
    year: today.year,
    month: today.month,
  });

  useEffect(() => {
    apiClient("/api/trainer/sessions")
      .then((d) => setSessions(d.sessions || []))
      .catch((e) => setError(e.message));
  }, []);

  /* One entry per DAY of every sitting (a batch is a sitting), so a
     multi-day batch sits on each of its days and two batches on one day are
     two entries. */
  const entries = useMemo(() => calendarEntries(sessions), [sessions]);

  const { year, month } = view;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = mondayFirst(new Date(year, month, 1).getDay());
  const monthSessions = entries.filter((e) => e.y === year && e.m === month);

  const cells = Array.from(
    { length: Math.ceil((leading + daysInMonth) / 7) * 7 },
    (_, i) => {
      const day = i - leading + 1;
      return day >= 1 && day <= daysInMonth ? day : null;
    },
  );

  const isToday = (day) =>
    day === today.day &&
    month === today.month &&
    year === today.year;

  const step = (delta) =>
    setView(({ year: y, month: m }) => {
      const next = m + delta;
      if (next < 0) return { year: y - 1, month: 11 };
      if (next > 11) return { year: y + 1, month: 0 };
      return { year: y, month: next };
    });

  if (error) {
    return (
      <Card className="p-6">
        <Text as="p" className="text-[12.5px] text-danger">{error}</Text>
      </Card>
    );
  }

  if (!sessions) {
    return (
      <Box className="space-y-4">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-[30rem] w-full" />
      </Box>
    );
  }

  if (sessions.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center gap-2 border-dashed border-line-strong py-16 text-center">
        <CalendarDays className="size-8 text-text-3" />
        <Text as="p" className="text-[13px] font-semibold text-ink">
          {t("nothingScheduled")}
        </Text>
        <Text as="p" className="max-w-sm text-[11.5px] text-text-2">
          {t("emptyBody")}
        </Text>
      </Card>
    );
  }

  /* Counted from the rows already on screen, never a second request. */
  const upcoming = (sessions || []).filter((s) => statusOf(s) === "upcoming").length;
  const pending = pendingEntries(sessions);
  const undated = pending.length;

  return (
    <Box className="space-y-4">
      {/* ── Month bar ── */}
      <Box className="flex flex-wrap items-center justify-between gap-3">
        <Box>
          <Text as="h2" className="text-[17px] font-bold text-ink">
            {monthLabel(year, month)}
          </Text>
          <Text as="p" className="mt-0.5 text-[11.5px] text-text-2">
            {[
              monthSessions.length === 0
                ? t("nothingThisMonth")
                : t("sittingDays", { count: monthSessions.length }),
              t("assignedToYou", { count: sessions.length }),
              ...(upcoming > 0 ? [t("upcomingCount", { count: upcoming })] : []),
            ].join(" · ")}
          </Text>
        </Box>

        <Box className="flex items-center">
          <button
            type="button" onClick={() => step(-1)}
            aria-label={t("previousMonth")} title={t("previousMonth")}
            className="flex size-8 cursor-pointer items-center justify-center border border-line bg-surface text-text-2 transition-colors hover:bg-accent-blue hover:text-white"
          >
            <ChevronLeft className="size-4 rtl:-scale-x-100" />
          </button>
          <button
            type="button"
            onClick={() => setView({ year: today.year, month: today.month })}
            className="h-8 cursor-pointer border-y border-line bg-surface px-3 text-[11.5px] font-semibold text-text-2 transition-colors hover:bg-accent-blue hover:text-white"
          >
            {t("today")}
          </button>
          <button
            type="button" onClick={() => step(1)}
            aria-label={t("nextMonth")} title={t("nextMonth")}
            className="flex size-8 cursor-pointer items-center justify-center border border-line bg-surface text-text-2 transition-colors hover:bg-accent-blue hover:text-white"
          >
            <ChevronRight className="size-4 rtl:-scale-x-100" />
          </button>
        </Box>
      </Box>

      {/* ── Grid ── */}
      <Card className="gap-0 overflow-x-auto p-0">
        <Box className="grid min-w-[46rem] grid-cols-7 border-b border-line bg-surface-2">
          {weekdayNames.map((d) => (
            <Text
              key={d} as="span"
              className="py-2 text-center font-mono text-[10px] uppercase tracking-wider text-text-3"
            >
              {d}
            </Text>
          ))}
        </Box>

        <Box className="grid min-w-[46rem] grid-cols-7">
          {cells.map((day, i) => {
            const events = day ? monthSessions.filter((e) => e.d === day) : [];
            return (
              <Box
                key={i}
                className={cn(
                  "min-h-[7rem] border-b border-r border-line p-1.5",
                  i % 7 === 6 && "border-r-0",
                  !day && "bg-surface-2/60",
                  day && isToday(day) && "bg-accent-tint",
                )}
              >
                {day && (
                  <>
                    <Text
                      as="span"
                      className={cn(
                        "mb-1 block font-mono text-[10.5px]",
                        isToday(day)
                          ? "font-bold text-accent-blue"
                          : "text-text-3",
                      )}
                    >
                      {day}
                      {isToday(day) && ` ${t("todayMark")}`}
                    </Text>
                    <Box className="space-y-1">
                      {events.map((ev) => (
                        <SittingEntry key={ev.key} entry={ev} onSelect={setSelected} />
                      ))}
                    </Box>
                  </>
                )}
              </Box>
            );
          })}
        </Box>
      </Card>

      {/* A session with no date cannot be placed on a grid, and silently
          leaving it off is how a trainer misses work. Named, not hidden. */}
      {undated > 0 && (
        <Text as="p" className="text-[11px] text-warning">
          {t("undated", {
            count: undated,
            titles: pending.map((p) => (p.sitting.batch_id != null ? `${p.session.title} (${p.sitting.name})` : p.session.title)).join(", "),
          })}
        </Text>
      )}

      {/* ── Legend ── */}
      <Box className="flex flex-wrap items-center gap-3">
        {Object.entries(STATUS).map(([key, cfg]) => (
          <Box key={key} className="flex items-center gap-1.5">
            <Box className={cn("size-2", cfg.dot)} />
            <Text as="span" className="text-[10.5px] text-text-2">{tStatus(cfg.key)}</Text>
          </Box>
        ))}
      </Box>

      {/* ── Sitting detail ── */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-md">
          {selected && (() => {
            const { session, sitting, date, change, dayNo, dayCount } = selected;
            const range = timeRange(sitting.start_time, sitting.end_time);
            const multi = sittingsOf(session).length > 1;
            return (
              <>
                <DialogHeader>
                  <DialogTitle className="text-[15px]">{session.title}</DialogTitle>
                </DialogHeader>

                <Box className="space-y-3">
                  <Box className="flex flex-wrap items-center gap-1.5">
                    <Text as="span" className={cn("text-[11px]", (STATUS[statusOf(session)] || STATUS.upcoming).chip)}>
                      {tStatus((STATUS[statusOf(session)] || STATUS.upcoming).key)}
                    </Text>
                    {sitting.batch_id != null && (
                      <Text as="span" className="border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-ink">
                        {sitting.name}
                      </Text>
                    )}
                    {session.course_name && (
                      <Text as="span" className="border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] text-text-2">
                        {session.course_name}
                      </Text>
                    )}
                  </Box>

                  <Box className="space-y-1.5 border border-line bg-surface-2 p-3">
                    <Box className="flex items-start gap-2">
                      <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-text-3" />
                      <Text as="span" className="flex flex-wrap items-center gap-1.5 text-[12px] text-ink">
                        {dayDate(date)}
                        {dayCount > 1 ? ` ${t("dayNumber", { no: dayNo, count: dayCount })}` : ""}
                        <DateChangeChip change={change} />
                      </Text>
                    </Box>
                    {range && <Detail icon={Clock} label={`${range} IST`} />}
                    <Detail
                      icon={session.session_type === "Virtual" ? Video : MapPin}
                      label={session.venue_url || t("noVenue")}
                    />
                    <Detail
                      icon={Users}
                      label={seats(sitting) || t("registeredFallback", { registered: session.roster_count ?? 0, capacity: session.capacity })}
                    />
                    <Detail
                      icon={Users}
                      label={t("capacityLine", {
                        capacity: sitting.capacity,
                        registered: sitting.registered ?? session.roster_count ?? 0,
                        available: sitting.available ?? 0,
                        waiting: sitting.waitlist ?? 0,
                      })}
                    />
                  </Box>
                  {dayCount > 1 && (
                    <Box className="space-y-1">
                      <Text as="p" className="text-[11px] text-text-2">{t("allDates")}</Text>
                      <SessionDateList session={session} compact />
                    </Box>
                  )}
                  {multi && (
                    <Text as="p" className="text-[11px] text-text-2">
                      {t("multiBatch")}
                    </Text>
                  )}

                  {/* The one thing the trainer might still owe on this session. */}
                  {statusOf(session) !== "cancelled" &&
                    Number(session.roster_count) > 0 &&
                    Number(session.attendance_marked_count ?? 0) === 0 && (
                      <Text as="p" className="text-[11.5px] text-warning">
                        {t("attendanceWarning")}
                      </Text>
                    )}

                  <Link
                    href={`/trainer/sessions/${session.public_id ?? session.id}`}
                    className="inline-flex cursor-pointer items-center gap-1 border border-line bg-surface px-2.5 py-1.5 text-[12px] font-semibold text-accent-blue transition-colors hover:bg-accent-blue hover:text-white"
                  >
                    {t("openSession")} <Arrow className="size-3.5 rtl:-scale-x-100" />
                  </Link>
                </Box>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </Box>
  );
}

function Detail({ icon: Icon, label }) {
  return (
    <Box className="flex items-start gap-2">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-text-3" />
      <Text as="span" className="text-[12px] text-ink">{label}</Text>
    </Box>
  );
}
