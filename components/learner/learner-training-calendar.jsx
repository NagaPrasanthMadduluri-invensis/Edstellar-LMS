"use client";

import { AddToCalendar } from "@/components/shared/add-to-calendar";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  ChevronLeft, ChevronRight, CalendarDays, Clock,
  MapPin, Video, UserCircle, BookOpen, Users,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { sessionFormatLabel } from "@/lib/session-types";
import { useSessionFormat } from "@/lib/use-session-format";
import { SittingEntry } from "@/components/shared/sitting-entry";
import { DateChangeChip, SessionDateList } from "@/components/shared/session-dates";
import {
  calendarEntries, isMyBatch, pendingEntries, sittingsOf,
} from "@/lib/sittings";
import { useAuth } from "@/hooks/use-auth";
import { apiClient } from "@/lib/api-client";
import { SessionFeedbackDialog } from "@/components/learner/session-feedback-dialog";
import { fetchLearnerFeedbackSessions } from "@/services/api/feedback-api";
import { indiaParts } from "@/lib/dates";

const SESSION_TYPES = {
  ILT:     { dot: "bg-navy", chip: "border-s-2 border-navy/20 bg-paper-cream text-navy" },
  Virtual: { dot: "bg-navy", chip: "border-s-2 border-navy/20 bg-paper-cream text-navy" },
  Webinar: { dot: "bg-navy", chip: "border-s-2 border-navy/20 bg-paper-cream text-navy" },
};

/* `in_progress` is derived from the scheduled start time by the API
   (display_status), so a session already under way stops reading "Upcoming"
   without anything having to run on a timer. */
const STATUS_CFG = {
  upcoming:    { cls: "bg-paper-warm text-ink/60 border-border"  },
  in_progress: { cls: "bg-paper-cream text-ink border-navy/25"   },
  completed:   { cls: "bg-navy text-paper border-navy"           },
  cancelled:   { cls: "bg-error/10 text-error border-error/30"   },
};

/** The status to show. Falls back to the stored one if the API is older. */
function displayOf(session) {
  return session?.display_status || session?.status || "upcoming";
}

const ATTENDANCE_CFG = {
  present:  { cls: "bg-navy text-paper border-navy" },
  absent:   { cls: "bg-error/10 text-error border-error/30"         },
  late:     { cls: "bg-paper-cream text-ink border-navy/25"       },
  partial:  { cls: "bg-paper-cream text-ink border-navy/25"   },
  excused:  { cls: "bg-paper-warm text-ink/60 border-border"   },
};

function getDaysInMonth(year, month) { return new Date(year, month + 1, 0).getDate(); }
function getFirstWeekday(year, month) { return new Date(year, month, 1).getDay(); }

export function LearnerTrainingCalendar() {
  const t = useTranslations("sessions.calendar");
  const tDates = useTranslations("sessions.dates");
  const tFmt = useTranslations("sessions.format");
  const tStatus = useTranslations("sessions.status");
  const tAtt = useTranslations("sessions.attendance");
  const tFormat = useTranslations("courses.card.type");
  const { dateRange, timeRange, seats: seatsOf, monthLabel, weekdays } = useSessionFormat();
  const statusLabel = (st) => tStatus(STATUS_CFG[st] ? (st === "in_progress" ? "inProgress" : st) : "upcoming");
  const { user } = useAuth();
  // Today's India date as { year, month (0-11), day }, whatever the browser zone.
  const todayParts = indiaParts(new Date());
  const today = { year: todayParts.year, month: todayParts.month - 1, day: todayParts.day };

  const [viewDate, setViewDate] = useState({ year: today.year, month: today.month });
  const [sessions, setSessions]   = useState(null);
  const [selected, setSelected]   = useState(null);
  const [view,     setView]       = useState("calendar"); // "calendar" | "list"
  /* Keyed by session id: what this learner already said, and whether they
     may say anything at all. A separate read from the calendar's own,
     because eligibility depends on ATTENDANCE — which the sessions list does
     not carry — and a button offered to somebody the API will refuse is the
     screen-that-lies failure (§10.3.1.2). */
  const [feedback, setFeedback]   = useState({});
  const [rating,   setRating]     = useState(null);

  const loadFeedback = useCallback(() => {
    fetchLearnerFeedbackSessions()
      .then((d) => {
        const byId = {};
        for (const row of d.sessions || []) byId[row.session_id] = row;
        setFeedback(byId);
      })
      // Silent: feedback is an extra on this page, and an error banner over
      // the calendar would hide the thing the learner actually came for.
      .catch(() => setFeedback({}));
  }, []);

  useEffect(() => {
    if (!user) return;
    loadFeedback();
  }, [user, loadFeedback]);

  useEffect(() => {
    if (!user) return;
    apiClient("/api/learner/sessions")
      .then((d) => {
        setSessions(d.sessions || []);
      })
      .catch(() => setSessions([]));
  }, [user]);

  const { year, month } = viewDate;
  const daysInMonth   = getDaysInMonth(year, month);
  const firstWeekday  = getFirstWeekday(year, month);

  /* EVERYTHING ON THIS PAGE DESCRIBES THE MONTH IN THE HEADING. The counts
     were all-time, so a learner opening a quiet month read "7 sessions
     enrolled · 1 upcoming" above an empty grid — two numbers for one screen,
     and the one that did not belong to the heading winning. The list view is
     scoped with them rather than left alone: a calendar silently listing
     other months underneath its own title is that same disagreement one
     scroll further down. The whole record lives in My Sessions, which is
     where a learner goes to see everything at once (TASTE §10.3.1.17). */
  /* One entry per DAY of every sitting: a multi-day batch sits on each of
     its days and two batches on one day are two entries. The month's count,
     the grid and the list all read these same sitting-days. */
  const entries       = calendarEntries(sessions);
  const pending       = pendingEntries(sessions);
  const thisMonth     = entries.filter((e) => e.y === year && e.m === month);
  const monthUpcoming = thisMonth.filter((e) => displayOf(e.session) === "upcoming");

  /* The learner's own batch is emphasised; the other batches of a batched
     session stay visible but secondary, so availability can be read. */
  const toneOf = (e) =>
    e.sitting.batch_id == null ? "default" : isMyBatch(e.session, e.sitting) ? "mine" : "muted";

  /* A learner landing on an empty month should not have to find their own
     sessions by clicking Prev until something appears. Nearest month that
     has one; a tie goes FORWARD, because that is the one they can still
     turn up to. */
  const nearestMonth = (() => {
    /* `sessions` is null until the fetch lands — this runs above the
       skeleton guard, so it cannot assume an array. */
    if (thisMonth.length || !entries.length) return null;
    const here = year * 12 + month;
    let best = null;
    for (const s of entries) {
      const delta = s.y * 12 + s.m - here;
      if (
        best === null ||
        Math.abs(delta) < Math.abs(best) ||
        (Math.abs(delta) === Math.abs(best) && delta > best)
      ) best = delta;
    }
    if (best === null) return null;
    const idx = here + best;
    return { year: Math.floor(idx / 12), month: idx % 12 };
  })();

  const prevMonth = () => setViewDate(({ year: y, month: m }) =>
    m === 0 ? { year: y - 1, month: 11 } : { year: y, month: m - 1 }
  );
  const nextMonth = () => setViewDate(({ year: y, month: m }) =>
    m === 11 ? { year: y + 1, month: 0 } : { year: y, month: m + 1 }
  );
  const goToday = () => setViewDate({ year: today.year, month: today.month });

  const isToday = (day) =>
    day === today.day && month === today.month && year === today.year;

  const sessionsForDay = (day) => thisMonth.filter((e) => e.d === day);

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
            {sessions.length === 0
              ? t("noneEnrolled")
              : thisMonth.length === 0
                ? t("nothingIn", { month: monthLabel(year, month, { withYear: false }) })
                /* "0 upcoming" is said only when it is worth saying — on a
                   month that has already been and gone it is noise, not a
                   figure. */
                : monthUpcoming.length
                  ? t("monthCountUpcoming", { count: thisMonth.length, month: monthLabel(year, month, { withYear: false }), upcoming: monthUpcoming.length })
                  : t("monthCount", { count: thisMonth.length, month: monthLabel(year, month, { withYear: false }) })}
          </Text>
          {nearestMonth && (
            <Button
              variant="link" size="sm"
              className="h-auto p-0 mt-1 text-xs text-accent-blue cursor-pointer"
              onClick={() => setViewDate(nearestMonth)}
            >
              {t("jumpTo", { month: monthLabel(nearestMonth.year, nearestMonth.month) })}
            </Button>
          )}
          <Box className="flex items-center gap-4 mt-2">
            {Object.entries(SESSION_TYPES).map(([key, cfg]) => (
              <Box key={key} className="flex items-center gap-1.5">
                <Box className={`w-3 h-3 rounded-sm ${cfg.dot}`} />
                <Text as="span" className="text-xs font-medium text-muted-foreground">{sessionFormatLabel(key, tFormat)}</Text>
              </Box>
            ))}
          </Box>
        </Box>

        <Box className="flex flex-wrap items-center gap-2">
          {/* Calendar / List toggle */}
          <Box className="flex rounded-lg border overflow-hidden">
            <Button
              variant="ghost" size="sm"
              className={cn("h-9 px-3 rounded-none text-xs", view === "calendar" ? "bg-muted font-semibold" : "")}
              onClick={() => setView("calendar")}
            >
              {t("calendar")}
            </Button>
            <Button
              variant="ghost" size="sm"
              className={cn("h-9 px-3 rounded-none text-xs border-s", view === "list" ? "bg-muted font-semibold" : "")}
              onClick={() => setView("list")}
            >
              {t("list")}
            </Button>
          </Box>

          {/* Shown in BOTH views. The list is the same month laid out
              differently, so hiding the way to change months there would
              strand a learner on whatever month they switched view in. */}
          <Box className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-9 px-3 gap-1" onClick={prevMonth}>
              <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" />{t("prev")}
            </Button>
            <Button variant="outline" size="sm" className="h-9 px-4" onClick={goToday}>{t("today")}</Button>
            <Button variant="outline" size="sm" className="h-9 px-3 gap-1" onClick={nextMonth}>
              {t("next")}<ChevronRight className="h-4 w-4 rtl:-scale-x-100" />
            </Button>
          </Box>
        </Box>
      </Box>

      {sessions.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-20 gap-3">
          <CalendarDays className="h-10 w-10 text-muted-foreground/25" />
          <Text as="p" className="text-sm text-muted-foreground">{t("emptyState")}</Text>
        </Card>
      ) : view === "calendar" ? (

        /* ── Calendar grid ── */
        <Card className="overflow-x-auto">
          <Box className="grid min-w-[44rem] grid-cols-7 border-b bg-muted/30">
            {weekdays().map((d) => (
              <Box key={d} className="py-3 text-center">
                <Text as="span" className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{d}</Text>
              </Box>
            ))}
          </Box>

          <Box className="grid min-w-[44rem] grid-cols-7 divide-x divide-y">
            {cells.map((day, idx) => {
              const events    = day ? sessionsForDay(day) : [];
              const todayCell = day ? isToday(day) : false;
              return (
                <Box
                  key={idx}
                  className={cn(
                    "min-h-[110px] p-2 relative",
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
                        {day}
                        {todayCell && <Text as="span" className="ms-1 text-xs text-navy font-semibold">{t("todayMark")}</Text>}
                      </Text>
                      <Box className="space-y-1">
                        {events.map((ev) => (
                          <SittingEntry key={ev.key} entry={ev} tone={toneOf(ev)} onSelect={setSelected} />
                        ))}
                      </Box>
                    </>
                  )}
                </Box>
              );
            })}
          </Box>
        </Card>

      ) : (

        /* ── List view — the same month, laid out as rows ── */
        thisMonth.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-20 gap-3">
          <CalendarDays className="h-10 w-10 text-muted-foreground/25" />
          <Text as="p" className="text-sm text-muted-foreground">
            {t("nothingIn", { month: monthLabel(year, month) })}
          </Text>
        </Card>
        ) : (
        <Box className="space-y-3">
          {thisMonth.map((e) => {
            const s = e.session;
            const sit = e.sitting;
            const mine = toneOf(e) === "mine";
            const typeCfg   = SESSION_TYPES[s.session_type] || SESSION_TYPES.ILT;
            const statusCfg = STATUS_CFG[displayOf(s)] || STATUS_CFG.upcoming;
            const attCfg    = s.attendance_status ? ATTENDANCE_CFG[s.attendance_status] : null;
            const seats     = seatsOf(sit);
            return (
              <Card
                key={e.key}
                className={cn("p-4 hover:shadow-md transition-shadow cursor-pointer", toneOf(e) === "muted" && "opacity-75")}
                onClick={() => setSelected(e)}
              >
                <Box className="flex items-start justify-between gap-4 flex-wrap">
                  <Box className="flex-1 min-w-0 space-y-1.5">
                    <Box className="flex items-center gap-2 flex-wrap">
                      <Badge className={`text-[11px] font-medium border-0 ${typeCfg.chip.replace("border-s-2 ", "")}`}>
                        {sessionFormatLabel(s.session_type in SESSION_TYPES ? s.session_type : "ILT", tFormat)}
                      </Badge>
                      <Badge className={`text-[11px] font-medium ${statusCfg.cls}`}>{statusLabel(displayOf(s))}</Badge>
                      {attCfg && <Badge className={`text-[11px] font-medium ${attCfg.cls}`}>{tAtt(s.attendance_status)}</Badge>}
                      {mine && <Badge className="text-[11px] font-medium bg-accent-tint text-accent-blue border-accent-blue/40">{t("yourBatch")}</Badge>}
                    </Box>
                    <Text as="h3" className="text-[15px] font-bold leading-snug">{s.title}</Text>
                    {sit.batch_id != null && (
                      <Text as="p" className="text-xs font-medium text-ink">{sit.name}</Text>
                    )}
                    <Box className="flex items-center gap-4 flex-wrap text-xs text-muted-foreground">
                      <Box className="flex items-center gap-1">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {dateRange(e.date, e.date)}{e.dayCount > 1 ? ` · ${t("dayOf", { no: e.dayNo, count: e.dayCount })}` : ""}
                        <DateChangeChip change={e.change} />
                      </Box>
                      <Box className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{timeRange(sit.start_time, sit.end_time)}</Box>
                      <Box className="flex items-center gap-1"><UserCircle className="h-3.5 w-3.5" />{sit.trainer_name || s.trainer}</Box>
                      {seats && <Box className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{seats}</Box>}
                    </Box>
                    {s.course_name && (
                      <Box className="flex items-center gap-1 text-xs text-navy">
                        <BookOpen className="h-3.5 w-3.5" />{s.course_name}
                      </Box>
                    )}
                  </Box>
                  <Box className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                    {s.session_type === "Virtual"
                      ? <Video className="h-3.5 w-3.5 text-navy" />
                      : <MapPin className="h-3.5 w-3.5 text-navy" />
                    }
                    <Text as="span" className="max-w-[160px] truncate">{s.venue_url}</Text>
                  </Box>
                </Box>
              </Card>
            );
          })}
        </Box>
        )
      )}

      {pending.length > 0 && (
        <Text as="p" className="text-xs text-warning">
          {t("dateToBeSetList", {
            titles: pending.map((p) => (p.sitting.batch_id != null ? `${p.session.title} (${p.sitting.name})` : p.session.title)).join(", "),
          })}
        </Text>
      )}

      {/* ── Sitting detail dialog ── */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        {selected && (() => {
          const { session: sess, sitting } = selected;
          const typeCfg   = SESSION_TYPES[sess.session_type] || SESSION_TYPES.ILT;
          const statusCfg = STATUS_CFG[displayOf(sess)] || STATUS_CFG.upcoming;
          const attCfg    = sess.attendance_status ? ATTENDANCE_CFG[sess.attendance_status] : null;
          const mine      = toneOf(selected) === "mine";
          const multiDay  = sitting.end_date && sitting.end_date !== sitting.start_date;
          return (
            <DialogContent className="sm:max-w-sm">
              <DialogHeader>
                <DialogTitle className="leading-snug pe-6">{sess.title}</DialogTitle>
              </DialogHeader>
              <Box className="space-y-3 pt-1">
                <Box className="flex items-center gap-2 flex-wrap">
                  <Badge className={`text-xs border-0 ${typeCfg.chip.replace("border-s-2 ", "")}`}>{sessionFormatLabel(sess.session_type in SESSION_TYPES ? sess.session_type : "ILT", tFormat)}</Badge>
                  <Badge className={`text-xs ${statusCfg.cls}`}>{statusLabel(displayOf(sess))}</Badge>
                  {sitting.batch_id != null && (
                    <Badge className="text-xs bg-paper-warm text-ink border-border">{sitting.name}</Badge>
                  )}
                  {mine && <Badge className="text-xs bg-accent-tint text-accent-blue border-accent-blue/40">{t("yourBatch")}</Badge>}
                  {attCfg && <Badge className={`text-xs ${attCfg.cls}`}>{t("yourAttendance", { status: tAtt(sess.attendance_status) })}</Badge>}
                </Box>

                {sittingsOf(sess).length > 1 && !mine && (
                  <Text as="p" className="text-xs text-muted-foreground">
                    {sess.my_batch_id != null || sess.my_batch_ids?.length
                      ? t("otherBatch")
                      : t("batchPending")}
                  </Text>
                )}

                {sess.rescheduled && (
                  <Text as="p" className="text-xs font-semibold text-warning">
                    {tDates("changed")}
                  </Text>
                )}
                {(sess.schedule?.length ?? 0) > 1 || sess.rescheduled ? (
                  <Box className="space-y-1" data-testid="calendar-session-dates">
                    <Text as="p" className="font-mono text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {t("sessionDates")}
                    </Text>
                    <SessionDateList session={sess} />
                  </Box>
                ) : null}

                {[
                  { icon: CalendarDays, label: (sess.schedule?.length ?? 0) > 1 ? dateRange(selected.date, selected.date) : dateRange(sitting.start_date, sitting.end_date) },
                  { icon: Clock,        label: multiDay && !(sess.schedule?.length > 1) ? tFmt("eachDay", { time: timeRange(sitting.start_time, sitting.end_time) }) : timeRange(sitting.start_time, sitting.end_time) },
                  { icon: UserCircle,   label: t("trainerLine", { name: sitting.trainer_name || sess.trainer }) },
                  { icon: Users,        label: seatsOf(sitting) ? t("seatsLine", { seats: seatsOf(sitting) }) : "" },
                  { icon: Users,        label: sitting.registered != null ? t("capacityLine", { capacity: sitting.capacity, registered: sitting.registered, available: sitting.available ?? 0, waiting: sitting.waitlist ?? 0 }) : "" },
                  { icon: sess.session_type === "Virtual" ? Video : MapPin, label: sess.venue_url },
                ].filter((r) => r.label).map(({ icon: Icon, label }) => (
                  <Box key={label} className="flex items-start gap-2.5">
                    <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <Text as="span" className="text-sm break-all">{label}</Text>
                  </Box>
                ))}

                {sess.course_name && (
                  <Box className="flex items-start gap-2.5">
                    <BookOpen className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <Text as="span" className="text-sm">{sess.course_name}</Text>
                  </Box>
                )}

                {sess.description && (
                  <Text as="p" className="text-sm text-muted-foreground leading-relaxed border-t pt-3">
                    {sess.description}
                  </Text>
                )}

                {/* Feedback, but only where the API will actually accept it.
                    `fb` exists only for sessions this learner was marked
                    present/late/partial for AND that are completed, so the
                    button is absent rather than present-and-refused. */}
                {(() => {
                  const fb = feedback[sess.id];
                  if (!fb) return null;
                  return (
                    <Box className="border-t pt-3">
                      {fb.submitted ? (
                        <Box className="space-y-1.5">
                          <Text as="p" className="text-xs text-muted-foreground">
                            {t("ratedNote")}
                          </Text>
                          <Button
                            size="sm" variant="outline"
                            className="w-full cursor-pointer"
                            onClick={() => { setRating(fb); setSelected(null); }}
                          >
                            {t("updateFeedback")}
                          </Button>
                        </Box>
                      ) : (
                        <Box className="space-y-1.5">
                          <Text as="p" className="text-xs text-muted-foreground">
                            {t("attendedNote")}
                          </Text>
                          <Button
                            size="sm"
                            className="w-full cursor-pointer bg-navy text-paper hover:bg-navy-soft"
                            onClick={() => { setRating(fb); setSelected(null); }}
                          >
                            {t("giveFeedback")}
                          </Button>
                        </Box>
                      )}
                    </Box>
                  );
                })()}

                {sess.status !== "completed" && sess.status !== "cancelled" && (
                  <AddToCalendar session={sess} className="w-full" />
                )}

                {/* Being on the roster IS being assigned the training, so the
                    calendar entry leads to the same card My Courses shows. */}
                {sess.training_course_id && (
                  <Link href={`/my-courses/${sess.training_course_id}`} className="block pt-1">
                    <Button size="sm" className="w-full bg-navy hover:bg-navy-soft text-paper">
                      {t("openTraining")}
                    </Button>
                  </Link>
                )}
              </Box>
            </DialogContent>
          );
        })()}
      </Dialog>

      <SessionFeedbackDialog
        session={rating}
        open={!!rating}
        onOpenChange={(o) => !o && setRating(null)}
        onSaved={loadFeedback}
      />

    </Box>
  );
}
