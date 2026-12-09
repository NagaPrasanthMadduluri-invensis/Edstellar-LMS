"use client";

import { useState, useEffect } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { ChevronLeft, ChevronRight, CalendarDays, Clock, Users, MapPin, Video } from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { sessionTypeLabel } from "@/lib/session-types";
import { SittingEntry } from "@/components/shared/sitting-entry";
import {
  calendarEntries, formatLongDate, pendingEntries, sittingsOf,
} from "@/lib/sittings";
import { useSessionFormat } from "@/lib/use-session-format";
import { useAuth } from "@/hooks/use-auth";
import { apiClient } from "@/lib/api-client";
import { indiaParts } from "@/lib/dates";

/* ── Session type display config ── */
const SESSION_TYPES = {
  ILT:     { dot: "bg-navy", chip: "border-s-2 border-navy/20 bg-paper-cream text-navy" },
  Virtual: { dot: "bg-navy", chip: "border-s-2 border-navy/20 bg-paper-cream text-navy" },
  Webinar: { dot: "bg-navy", chip: "border-s-2 border-navy/20 bg-paper-cream text-navy" },
};

/* The four session states, in the design system's fill weights. `in_progress`
   is derived from the clock by the API (display_status), not stored. */
const STATUS_CFG = {
  upcoming:    { key: "upcoming",   cls: "bg-paper-warm text-ink/60 border-border"   },
  in_progress: { key: "inProgress", cls: "bg-paper-cream text-ink border-navy/25"    },
  completed:   { key: "completed",  cls: "bg-navy text-paper border-navy"            },
  cancelled:   { key: "cancelled",  cls: "bg-error/10 text-error border-error/30"    },
};

function getDaysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}
function getFirstWeekday(year, month) {
  return new Date(year, month, 1).getDay();
}

export function AdminCalendarContent() {
  const t = useTranslations("adminSessions.calendar");
  const tCal = useTranslations("sessions.calendar");
  const tFmt = useTranslations("sessions.format");
  const tStatus = useTranslations("sessions.status");
  const tTypes = useTranslations("sessions.types");
  const locale = useLocale();
  const { timeRange, monthLabel, weekdays } = useSessionFormat();
  // English keeps "March 4, 2030"; other languages use their own long date.
  const longDate = (iso) => {
    if (locale === "en") return formatLongDate(iso);
    const [y, m, d] = String(iso ?? "").slice(0, 10).split("-").map(Number);
    if (!y || !m || !d) return "";
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
  };
  const { user } = useAuth();
  // Today's India date as { year, month (0-11), day }, whatever the browser zone.
  const todayParts = indiaParts(new Date());
  const today = { year: todayParts.year, month: todayParts.month - 1, day: todayParts.day };
  const [viewDate, setViewDate] = useState({ year: today.year, month: today.month });
  const [sessions, setSessions] = useState(null);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    if (!user) return;
    apiClient("/api/admin/sessions")
      .then((d) => {
        setSessions(d.sessions || []);
      })
      .catch(() => setSessions([]));
  }, [user]);

  const { year, month } = viewDate;
  const daysInMonth  = getDaysInMonth(year, month);
  const firstWeekday = getFirstWeekday(year, month);
  /* One entry per DAY of every sitting, so a multi-day batch sits on each of
     its days and two batches on one day are two entries. The month count is
     of these sitting-days, the same thing the grid draws. */
  const entries = calendarEntries(sessions);
  const sessionsThisMonth = entries.filter((e) => e.y === year && e.m === month);
  const pending = pendingEntries(sessions);

  const prevMonth = () => setViewDate(({ year: y, month: m }) =>
    m === 0 ? { year: y - 1, month: 11 } : { year: y, month: m - 1 }
  );
  const nextMonth = () => setViewDate(({ year: y, month: m }) =>
    m === 11 ? { year: y + 1, month: 0 } : { year: y, month: m + 1 }
  );
  const goToday = () => setViewDate({ year: today.year, month: today.month });

  const isToday = (day) =>
    day === today.day && month === today.month && year === today.year;

  const sessionsForDay = (day) => sessionsThisMonth.filter((e) => e.d === day);

  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: totalCells }, (_, i) => {
    const day = i - firstWeekday + 1;
    return day >= 1 && day <= daysInMonth ? day : null;
  });

  if (!sessions) return (
    <Box className="space-y-5">
      <Skeleton className="h-10 w-64 rounded-lg" />
      <Skeleton className="h-[520px] rounded-xl" />
    </Box>
  );

  return (
    <Box className="space-y-5">

      {/* ── Header ── */}
      <Box className="flex items-start justify-between gap-4 flex-wrap">
        <Box>
          <Text as="h1" className="text-2xl font-bold">{monthLabel(year, month)}</Text>
          <Text as="p" className="text-sm text-muted-foreground mt-0.5">
            {t("summary", { count: sessionsThisMonth.length })}
          </Text>
          {/* Legend */}
          <Box className="flex items-center gap-4 mt-2">
            {Object.entries(SESSION_TYPES).map(([key, cfg]) => (
              <Box key={key} className="flex items-center gap-1.5">
                <Box className={`w-3 h-3 rounded-sm ${cfg.dot}`} />
                <Text as="span" className="text-xs font-medium text-muted-foreground">{sessionTypeLabel(key, tTypes)}</Text>
              </Box>
            ))}
          </Box>
        </Box>

        {/* Navigation */}
        <Box className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-9 px-3 gap-1.5" onClick={prevMonth}>
            <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" />{tCal("prev")}
          </Button>
          <Button variant="outline" size="sm" className="h-9 px-4" onClick={goToday}>{tCal("today")}</Button>
          <Button variant="outline" size="sm" className="h-9 px-3 gap-1.5" onClick={nextMonth}>
            {tCal("next")}<ChevronRight className="h-4 w-4 rtl:-scale-x-100" />
          </Button>
        </Box>
      </Box>

      {/* ── Calendar grid ── */}
      <Card className="overflow-x-auto">
        {/* Weekday headers */}
        <Box className="grid grid-cols-7 border-b bg-muted/30 sm:min-w-[44rem]">
          {weekdays().map((d) => (
            <Box key={d} className="py-2 text-center sm:py-3">
              <Text as="span" className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide sm:text-xs">{d}</Text>
            </Box>
          ))}
        </Box>

        {/* Day cells */}
        <Box className="grid grid-cols-7 divide-x divide-y sm:min-w-[44rem]">
          {cells.map((day, idx) => {
            const events = day ? sessionsForDay(day) : [];
            const todayCell = day ? isToday(day) : false;
            return (
              <Box
                key={idx}
                className={cn(
                  // Phones: all seven days fit (2026-12-08); an entry truncates and a tap opens it.
                  "relative min-h-[72px] min-w-0 p-1 sm:min-h-[110px] sm:p-2",
                  !day && "bg-muted/10",
                  todayCell && "ring-2 ring-navy ring-inset"
                )}
              >
                {day && (
                  <>
                    <Text
                      as="span"
                      className={cn(
                        "text-sm font-medium block mb-1",
                        todayCell ? "text-navy font-bold" : "text-muted-foreground"
                      )}
                    >
                      {day}{todayCell && <Text as="span" className="ms-1 text-xs text-navy font-semibold max-sm:sr-only">{t("todayMark")}</Text>}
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

      {pending.length > 0 && (
        <Text as="p" className="text-xs text-warning">
          {tCal("dateToBeSetList", { titles: pending.map((p) => (p.sitting.batch_id != null ? `${p.session.title} (${p.sitting.name})` : p.session.title)).join(", ") })}
        </Text>
      )}

      {/* ── Sitting detail dialog ── */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        {selected && (() => {
          const { session, sitting } = selected;
          const sess = session.display_status || session.status;
          const statusCfg = STATUS_CFG[sess] || STATUS_CFG.upcoming;
          const multi = sittingsOf(session).length > 1;
          const sameDay = !sitting.end_date || sitting.end_date === sitting.start_date;
          const dateLabel = sameDay
            ? longDate(sitting.start_date)
            : tFmt("range", { start: longDate(sitting.start_date), end: longDate(sitting.end_date) });
          const rows = [
            { icon: CalendarDays, label: dateLabel || tFmt("dateToBeSet") },
            { icon: Clock, label: sameDay ? timeRange(sitting.start_time, sitting.end_time) : tFmt("eachDay", { time: timeRange(sitting.start_time, sitting.end_time) }) },
            { icon: Users, label: t("enrolled", { registered: sitting.registered ?? session.roster_count ?? 0, capacity: sitting.capacity, trainer: sitting.trainer_name || session.trainer }) },
            { icon: Users, label: t("availableWaiting", { available: sitting.available ?? 0, waiting: sitting.waitlist ?? 0 }) },
            { icon: session.session_type === "Virtual" ? Video : MapPin, label: session.venue_url },
          ];
          return (
            <DialogContent className="sm:max-w-sm">
              <DialogHeader>
                <DialogTitle className="leading-snug">{session.title}</DialogTitle>
              </DialogHeader>
              <Box className="space-y-3 pt-1">
                <Box className="flex flex-wrap items-center gap-2">
                  <Badge className={cn("text-xs w-fit border-0", (SESSION_TYPES[session.session_type] || SESSION_TYPES.ILT).chip)}>
                    {sessionTypeLabel(session.session_type, tTypes)}
                  </Badge>
                  {/* Reads the derived status, so a session already under way no
                      longer shows as merely scheduled. */}
                  <Badge className={cn("text-xs border", statusCfg.cls)}>{tStatus(statusCfg.key)}</Badge>
                  {sitting.batch_id != null && (
                    <Badge className="text-xs border bg-paper-warm text-ink border-border">{sitting.name}</Badge>
                  )}
                </Box>
                {multi && (
                  <Text as="p" className="text-xs text-muted-foreground">
                    {t("multiBatch")}
                  </Text>
                )}
                {rows.filter((r) => r.label).map(({ icon: Icon, label }) => (
                  <Box key={label} className="flex items-start gap-2.5">
                    <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <Text as="span" className="text-sm break-all">{label}</Text>
                  </Box>
                ))}
                {session.description && (
                  <Text as="p" className="text-sm text-muted-foreground leading-relaxed border-t pt-3">{session.description}</Text>
                )}
              </Box>
            </DialogContent>
          );
        })()}
      </Dialog>
    </Box>
  );
}
