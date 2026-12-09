"use client";

import { AddToCalendar } from "@/components/shared/add-to-calendar";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  CalendarCheck, CalendarDays, CheckCircle2, ChevronDown, Clock, Layers, MapPin,
  MessageSquare, TrendingUp, UserCircle, Video,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseArt } from "@/components/shared/course-art";
import { SessionFeedbackDialog } from "@/components/learner/session-feedback-dialog";
import { fetchLearnerFeedbackSessions } from "@/services/api/feedback-api";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { sessionFormatLabel } from "@/lib/session-types";
import { useSessionFormat } from "@/lib/use-session-format";
import { cn } from "@/lib/utils";
import { isMyBatch, scheduleOf, sittingsOf } from "@/lib/sittings";
import { isAhead, joinOpensLabel, timingOf } from "@/lib/session-timing";
import { DateChangeChip } from "@/components/shared/session-dates";

/**
 * My Sessions — every live and in-person session this learner is booked on,
 * built to the reference: a four-tile strip, then Upcoming and Past as
 * separate card grids.
 *
 * **Sessions live here, not in My Courses.** A session is still a course
 * assignment underneath (§10.7) — that is what credits attendance, hours, the
 * leaderboard and certificates — but it never behaved like the rows beside
 * it: the learner cannot move its progress bar, the trainer marks them
 * present, so its only honest progress was "wait for the day".
 *
 * **Learning Hours is untouched.** That service reads
 * `user_lesson_completions` directly (§10.4), never this list, so which
 * module a session appears in cannot change what an hour is worth. The page
 * says so, because a learner who watched sessions leave My Courses has every
 * reason to assume their hours left too.
 *
 * TWO THINGS IN THE REFERENCE ARE DELIBERATELY NOT BUILT:
 *
 * - **"Open Sessions — Join Now".** The mock lets a learner self-enrol into
 *   open ILT/webinar sessions. There is no learner self-enrolment endpoint in
 *   this product — a roster is written by an admin — so a Register button
 *   would be a control that does nothing (§10.3.1.2). It belongs with the API
 *   that would honour it.
 * - **The mock's emoji.** Icons are lucide components here (§10.3.1.6).
 */

/** Past cards say how you attended; the three that credit the training read
 *  as attended, matching §10.7 rather than inventing a second rule. */
const ATTENDANCE = {
  present: { chip: "chip chip-complete", credited: true },
  late: { chip: "chip chip-warning", credited: true },
  partial: { chip: "chip chip-warning", credited: true },
  absent: { chip: "chip chip-error", credited: false },
  excused: { chip: "chip chip-idle", credited: false },
};

function statusOf(s) {
  return s?.display_status || s?.status || "upcoming";
}

/* Upcoming vs Past is by TIME, from the API's `timing` (lib/session-timing.js):
   a session is Past once its last date's end has passed, even before the
   trainer marks it complete. It used to stay under Upcoming, offering Join and
   Add to calendar, until somebody marked it (learner audit 2026-12-02). */

function Tile({ icon: Icon, value, label, tone = "tile-accent" }) {
  return (
    <Card className="gap-0 p-4">
      <Box className={cn("mb-2 flex size-8 items-center justify-center", tone)}>
        <Icon className="size-4" />
      </Box>
      <Text as="p" className="text-[20px] font-bold leading-none text-ink">{value}</Text>
      <Text as="p" className="mt-1 text-[11px] text-text-2">{label}</Text>
    </Card>
  );
}

function SessionCard({ session: s, mode, eligible, onGiveFeedback }) {
  const t = useTranslations("sessions.mySessions");
  const tStatus = useTranslations("sessions.status");
  const tAtt = useTranslations("sessions.attendance");
  const tFmt = useTranslations("sessions.format");
  const tDates = useTranslations("sessions.dates");
  const tFormat = useTranslations("courses.card.type");
  const { dateRange, dayDate, timeRange, duration } = useSessionFormat();
  const locale = useLocale();
  const att = ATTENDANCE[s.attendance_status] ?? null;
  const isVirtual = s.session_type !== "ILT";
  const isLink = typeof s.venue_url === "string" && s.venue_url.startsWith("http");
  const live = timingOf(s) === "live";
  const completed = statusOf(s) === "completed";
  const opensAt = joinOpensLabel(s, locale);
  /* The learner's own sitting: their batch when the session has batches, or
     the one sitting when it has none. A batched session they are not yet placed
     in has no sitting of theirs, and says so rather than naming someone else's. */
  const sittings = sittingsOf(s);
  const batched = sittings.some((x) => x.batch_id !== null);
  const mine = batched ? sittings.find((x) => isMyBatch(s, x)) ?? null : sittings[0] ?? null;
  const dur = mine ? duration(mine.start_time, mine.end_time) : "";
  const multiDay = mine && mine.end_date && mine.end_date !== mine.start_date;
  /* Since 0076 a session runs on a set of dates and the learner sits one batch
     on each. Their batch per date, in date order. */
  const schedule = scheduleOf(s);
  const multiDate = schedule.length > 1 || s.rescheduled;
  const myByDate = schedule.map((d) => ({
    d,
    sitting: sittings.find((x) => isMyBatch(s, x) && (x.session_date_id != null && d.id != null
      ? x.session_date_id === d.id : (x.dates || []).includes(d.date))) ?? null,
  }));
  /* The card's one time row. Without batches: the session's own time. With
     batches: one time only when the learner is placed on EVERY day at the
     same time; placed on none says "Batch to be confirmed" (nothing on a past
     card, where it can no longer be confirmed); anything else varies. */
  const placed = myByDate.filter((x) => x.sitting);
  const placedTimes = [...new Set(placed.filter((x) => x.sitting.start_time).map((x) => timeRange(x.sitting.start_time, x.sitting.end_time)))];
  const timeText = !batched
    ? mine?.start_time ? tFmt("eachDay", { time: timeRange(mine.start_time, mine.end_time) }) : ""
    : placed.length === 0
      ? mode === "past" ? "" : t("batchToBeConfirmed")
      : placed.length === myByDate.length && placedTimes.length === 1
        ? tFmt("eachDay", { time: placedTimes[0] })
        : t("timesVary");

  return (
    <Card className="flex h-full flex-col gap-0 overflow-hidden p-0">
      {/* A session's art IS its training course's (§10.10) — no second
          column, no separate upload. */}
      <Box className="relative h-[100px] shrink-0">
        <CourseArt
          thumbnailUrl={s.thumbnail_url}
          contentType="session"
          seed={s.public_id ?? s.id}
          alt=""
          className="h-full w-full"
        />
        <Text
          as="span"
          className={cn(
            "absolute end-2 top-2 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider text-white",
            mode === "past" ? (completed ? "bg-success" : "bg-navy") : live ? "bg-danger" : "bg-accent-blue",
          )}
        >
          {mode === "past"
            ? completed ? tStatus("completed") : t("ended")
            : live ? t("liveNow") : tStatus("scheduled")}
        </Text>
      </Box>

      <Box className="flex flex-1 flex-col p-3.5">
        <Box className="mb-2 flex flex-wrap items-center gap-1.5">
          <Text as="span" className="border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-text-2">
            {sessionFormatLabel(s.session_type, tFormat)}
          </Text>
          {/* Only once a trainer has marked it. An unmarked past session says
              nothing rather than implying absence. */}
          {mode === "past" && att && (
            <Text as="span" className={cn(att.chip, "text-[10px]")}>{tAtt(s.attendance_status)}</Text>
          )}
        </Box>

        <Text as="h3" className="mb-2 line-clamp-2 min-h-[2lh] text-[13.5px] font-bold leading-snug text-ink">
          {s.title}
        </Text>

        <Box className="flex-1 space-y-1">
          {s.trainer && <Row icon={UserCircle} text={s.trainer} />}
          {multiDate ? (
            /* Several dates read like every other card (owner, 2026-12-09):
               one date row, one time row, and each day's batch behind a
               "See all N days" link, never a second large list. */
            <Box data-testid={`my-dates-${s.id}`} className="space-y-1">
              {s.rescheduled && (
                <Box><Text as="span" className="chip chip-warning text-[10px]">{tDates("changed")}</Text></Box>
              )}
              <Row
                icon={CalendarDays}
                text={`${t("daysCount", { count: schedule.length })} · ${dateRange(schedule[0]?.date, schedule[schedule.length - 1]?.date)}`}
              />
              {timeText && <Row icon={Clock} text={timeText} />}
              <Box as="details" className="group text-[11.5px]">
                <Box
                  as="summary"
                  className="ms-5 inline-flex min-h-6 cursor-pointer list-none items-center gap-1 rounded-sm text-[11.5px] font-semibold text-accent-blue hover:underline focus-visible:outline-2 focus-visible:outline-accent-blue [&::-webkit-details-marker]:hidden"
                >
                  <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                  <Text as="span" className="text-[length:inherit] text-inherit group-open:hidden">{t("seeAllDays", { count: schedule.length })}</Text>
                  <Text as="span" className="hidden text-[length:inherit] text-inherit group-open:inline">{t("hideDays")}</Text>
                </Box>
                <Box as="ul" className="ms-5 mt-1 space-y-0.5">
                  {myByDate.map(({ d, sitting }) => (
                    <Box as="li" key={d.id ?? d.date} className="flex flex-wrap items-center gap-1.5">
                      <Text as="span" className="text-[11.5px] text-text-2">
                        {dayDate(d.date)}
                        {sitting
                          ? ` · ${sitting.name}${sitting.start_time ? ` · ${timeRange(sitting.start_time, sitting.end_time)}` : ""}`
                          : batched && mode !== "past" ? ` · ${t("batchToBeConfirmed")}` : ""}
                      </Text>
                      <DateChangeChip change={d.change} />
                    </Box>
                  ))}
                </Box>
              </Box>
            </Box>
          ) : (
            <>
              {batched && mine && <Row icon={Layers} text={mine.name} />}
              {batched && !mine ? (
                <Row icon={CalendarDays} text={mode === "past" ? dateRange(schedule[0]?.date ?? s.date, s.end_date) : t("batchToBeConfirmed")} />
              ) : (
                <Row
                  icon={CalendarDays}
                  text={`${dateRange(mine?.start_date, mine?.end_date)}${mine?.start_time ? ` · ${multiDay ? tFmt("eachDay", { time: timeRange(mine.start_time, mine.end_time) }) : timeRange(mine.start_time, mine.end_time)}` : ""}${dur && !multiDay ? ` · ${dur}` : ""}`}
                />
              )}
            </>
          )}
          <Row
            icon={isVirtual ? Video : MapPin}
            text={s.venue_url || t("venueToBeConfirmed")}
            href={isVirtual && isLink ? s.venue_url : null}
            linkLabel={t("joinRoom")}
          />
        </Box>

        {/* One action per state, and nothing that the API would refuse. */}
        <Box className="mt-3 border-t border-line pt-2.5">
          {mode === "past" ? (
            eligible && !eligible.submitted ? (
              <Button
                size="sm"
                onClick={() => onGiveFeedback(eligible)}
                className="w-full cursor-pointer gap-1.5 text-[12px] font-semibold"
              >
                <MessageSquare className="size-3.5" />
                {t("giveFeedback")}
              </Button>
            ) : (
              <Text as="p" className="text-center text-[11px] text-text-3">
                {eligible?.submitted
                  ? t("feedbackSubmitted")
                  : att && !att.credited
                    ? t("feedbackAttendedOnly")
                    : t("attendanceNotMarked")}
              </Text>
            )
          ) : isVirtual && isLink && s.joinable === false ? (
            // Join opens 10 minutes before the sitting; until then say when.
            <Text as="p" className="text-center text-[11.5px] text-text-2">
              {opensAt ? t("joinFrom", { time: opensAt }) : t("joinLater")}
            </Text>
          ) : isVirtual && isLink ? (
            <a
              href={s.venue_url}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full cursor-pointer bg-navy py-1.5 text-center text-[12.5px] font-bold text-white transition-colors hover:bg-navy-soft"
            >
              {t("join")}
            </a>
          ) : (
            <Text as="p" className="text-center text-[11px] text-text-3">
              {t("inPerson")}
            </Text>
          )}
          {mode !== "past" && (
            <Box className="mt-2">
              <AddToCalendar session={s} className="w-full text-[12px] font-semibold" />
            </Box>
          )}
        </Box>
      </Box>
    </Card>
  );
}

function Row({ icon: Icon, text, href, linkLabel }) {
  return (
    <Box className="flex items-start gap-1.5">
      <Icon className="mt-0.5 size-3.5 shrink-0 text-text-3" />
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="truncate text-[11.5px] font-semibold text-accent-blue underline-offset-2 hover:underline"
        >
          {linkLabel}
        </a>
      ) : (
        <Text as="span" className="line-clamp-1 text-[11.5px] text-text-2">{text}</Text>
      )}
    </Box>
  );
}

export function MySessionsContent() {
  const t = useTranslations("sessions.mySessions");
  const tStatus = useTranslations("sessions.status");
  const { user } = useAuth();
  const [sessions, setSessions] = useState(null);
  const [feedback, setFeedback] = useState({});
  const [rating, setRating] = useState(null);
  const [error, setError] = useState(null);

  const loadFeedback = useCallback(() => {
    fetchLearnerFeedbackSessions()
      .then((d) => {
        const byId = {};
        for (const row of d.sessions || []) byId[row.session_id] = row;
        setFeedback(byId);
      })
      // Silent: feedback is an extra here, and an error banner over the list
      // would hide the thing the learner came for.
      .catch(() => setFeedback({}));
  }, []);

  useEffect(() => {
    if (!user) return;
    apiClient("/api/learner/sessions")
      .then((d) => setSessions(d.sessions || []))
      .catch((e) => setError(e.message));
    loadFeedback();
  }, [user, loadFeedback]);

  const { upcoming, past, counts } = useMemo(() => {
    const rows = sessions ?? [];
    // The attendance rate counts sessions a trainer has closed; Past also
    // holds ended ones still waiting on that.
    const done = rows.filter((s) => statusOf(s) === "completed");
    const attended = rows.filter(
      (s) => ATTENDANCE[s.attendance_status]?.credited,
    ).length;
    return {
      upcoming: rows
        .filter(isAhead)
        .sort((a, b) => (timingOf(a) === "live" ? 0 : 1) - (timingOf(b) === "live" ? 0 : 1)),
      past: rows.filter((s) => timingOf(s) === "ended"),
      counts: {
        total: rows.length,
        upcoming: rows.filter(isAhead).length,
        attended,
        // `—`, never 0%: "nothing has finished yet" and "you attended none of
        // them" are different facts (§10.3.1.8).
        rate: done.length > 0 ? `${Math.round((attended / done.length) * 100)}%` : "—",
      },
    };
  }, [sessions]);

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
        <Box className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
        </Box>
        <Box className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-72" />)}
        </Box>
      </Box>
    );
  }

  if (sessions.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center gap-2 border-dashed border-line-strong py-16 text-center">
        <CalendarCheck className="size-8 text-text-3" />
        <Text as="p" className="text-[13px] font-semibold text-ink">
          {t("emptyTitle")}
        </Text>
        <Text as="p" className="max-w-md text-[11.5px] text-text-2">
          {t("emptyBody")}
        </Text>
      </Card>
    );
  }

  return (
    <Box className="space-y-5">
      <Box className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={CalendarCheck} value={counts.total} label={t("totalSessions")} />
        <Tile icon={Clock} value={counts.upcoming} label={tStatus("upcoming")} tone="tile-warning" />
        <Tile icon={CheckCircle2} value={counts.attended} label={t("attended")} tone="tile-success" />
        <Tile icon={TrendingUp} value={counts.rate} label={t("attendanceRate")} tone="tile-success" />
      </Box>

      <Box className="flex items-start gap-2 border border-line bg-surface-2 px-3 py-2.5">
        <Clock className="mt-0.5 size-3.5 shrink-0 text-text-3" />
        <Text as="p" className="text-[11.5px] leading-snug text-text-2">
          {t.rich("hoursNote", {
            link: (chunks) => (
              <Link href="/learning-hours" className="font-semibold text-accent-blue underline-offset-2 hover:underline">
                {chunks}
              </Link>
            ),
          })}
        </Text>
      </Box>

      {upcoming.length > 0 && (
        <Box className="space-y-3">
          <Text as="h2" className="text-[15px] font-semibold leading-snug text-ink">
            {t("upcomingHeading")}
          </Text>
          <Box className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {upcoming.map((s) => (
              <SessionCard key={s.id} session={s} mode="upcoming" />
            ))}
          </Box>
        </Box>
      )}

      {past.length > 0 && (
        <Box className="space-y-3">
          <Text as="h2" className="text-[15px] font-semibold leading-snug text-ink">
            {t("pastHeading")}
          </Text>
          <Box className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
            {past.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                mode="past"
                eligible={feedback[s.id] ?? null}
                onGiveFeedback={setRating}
              />
            ))}
          </Box>
        </Box>
      )}

      <SessionFeedbackDialog
        session={rating}
        open={!!rating}
        onOpenChange={(o) => !o && setRating(null)}
        onSaved={loadFeedback}
      />
    </Box>
  );
}
