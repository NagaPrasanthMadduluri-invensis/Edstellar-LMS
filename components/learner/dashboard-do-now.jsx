"use client";

import Link from "next/link";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { lockAction } from "@/lib/due-date-extensions";
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, Clock } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { courseCoverFor } from "@/components/shared/course-card";
import { formatDayShort } from "@/lib/dates";
import { courseState, byUrgency, minutesLabel, DUE_SOON_DAYS } from "@/lib/course-state";

/**
 * "Do now": the work with a clock on it, at the top of Home (learner audit
 * 2026-12-02, Home was the fifth-worst screen).
 *
 * The old Home led with a points strip and a "Continue learning" row, and an
 * overdue compliance course appeared only as a popup that closed itself. This
 * card lists what is OVERDUE or due within DUE_SOON_DAYS, soonest first, with
 * the total time it needs and one button per course. When nothing is due it
 * says so in one line, which is a claim worth making (§10.3.1.11).
 *
 * The state comes from `lib/course-state.js`, the same mapping My Courses and
 * the course page read, so the three screens cannot disagree about a course.
 * Every figure (`due_date`, `remaining_minutes`, `status`) arrives from
 * `GET /learner/dashboard`; nothing here recomputes progress.
 */
const MAX_ROWS = 4;

function dayLabel(iso, locale) {
  return formatDayShort(iso, locale) ?? "";
}

export function DashboardDoNow({ courses = [] }) {
  const t = useTranslations("dashboard.doNow");
  const tm = useTranslations("courses.state");
  const tLock = useTranslations("courses.lock");
  const locale = useLocale();

  const rows = courses
    .filter((c) => !c.session && c.status !== "completed")
    .map((c) => ({ ...c, dueDate: c.due_date }))
    .map((c) => ({ ...c, st: courseState({ ...c, dueDate: c.dueDate ?? c.due_date, progress: c.progress_percentage }) }))
    .filter((c) => c.st.state === "overdue" || c.st.state === "due-soon")
    .sort(byUrgency);

  if (rows.length === 0) {
    return (
      <Box as="section" aria-labelledby="home-do-now" className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
        <CheckCircle2 aria-hidden className="h-5 w-5 shrink-0 text-success" />
        <Box className="min-w-0">
          <Text as="h2" id="home-do-now" className="text-[13.5px] font-semibold text-ink">{t("clearTitle")}</Text>
          <Text as="p" className="text-[12.5px] text-text-2">{t("clearBody", { days: DUE_SOON_DAYS })}</Text>
        </Box>
      </Box>
    );
  }

  const overdue = rows.filter((c) => c.st.state === "overdue").length;
  const totalMinutes = rows.reduce((sum, c) => sum + Number(c.remaining_minutes || 0), 0);
  const shown = rows.slice(0, MAX_ROWS);

  return (
    <Box
      as="section"
      aria-labelledby="home-do-now"
      className={cn(
        "rounded-2xl border bg-surface p-4 shadow-sm",
        overdue > 0 ? "border-danger/40" : "border-warning/40",
      )}
    >
      <Box className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <Box className="flex items-center gap-2.5">
          <Box className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", overdue > 0 ? "bg-danger/12 text-danger" : "bg-warning/12 text-warning")}>
            {overdue > 0 ? <AlertTriangle aria-hidden className="h-4.5 w-4.5" /> : <CalendarClock aria-hidden className="h-4.5 w-4.5" />}
          </Box>
          <Box>
            <Text as="h2" id="home-do-now" className="text-[15px] font-semibold text-ink">{t("title")}</Text>
            <Text as="p" className="text-[12.5px] text-text-2">
              {overdue > 0
                ? rows.length > overdue
                  ? `${t("summaryOverdue", { overdue })}, ${t("andSoon", { count: rows.length - overdue })}`
                  : t("summaryOverdue", { overdue })
                : t("summary", { count: rows.length })}
              {totalMinutes > 0 && <> · {t("total", { time: minutesLabel(totalMinutes, tm) })}</>}
            </Text>
          </Box>
        </Box>
        {rows.length > MAX_ROWS && (
          <Link href="/my-courses" className="text-[12px] font-semibold text-accent-blue hover:underline">
            {t("all", { count: rows.length })}
          </Link>
        )}
      </Box>

      <Box as="ul" className="divide-y divide-line">
        {shown.map((c) => {
          const href = `/my-courses/${c.course?.public_id ?? c.course?.id}`;
          const isOverdue = c.st.state === "overdue";
          const started = c.status === "in-progress";
          // Due-date lock (0098): ask for more time instead of Resume.
          const lockAct = lockAction(c);
          const ctaHref = lockAct === "ask" ? `${href}#more-time` : lockAct ? href : c.st.assessmentDue ? `${href}#assessments` : href;
          const ctaLabel = lockAct
            ? tLock(lockAct === "ask" ? "askCta" : lockAct === "pending" ? "pendingCta" : "exhaustedCta")
            : c.st.assessmentDue ? tm("cta.takeAssessment") : started ? t("resume") : t("start");
          return (
            <Box as="li" key={c.enrollment_id ?? c.course?.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 sm:flex-nowrap">
              {/* The course is the thing to act on, so it leads the row: its
                  cover, then its name as a link in the row's strongest type
                  (it read as plain text, no heavier than the meta under it). */}
              <Link href={href} tabIndex={-1} aria-hidden className="relative hidden h-11 w-11 shrink-0 overflow-hidden rounded-lg sm:block">
                <Image
                  src={courseCoverFor({ thumbnailUrl: c.course?.thumbnail_url, category: c.category, seed: c.course?.public_id ?? c.course?.id })}
                  alt=""
                  fill
                  sizes="44px"
                  className="object-cover"
                />
              </Link>
              <Box className="min-w-0 flex-1">
                <Link
                  href={href}
                  className="line-clamp-2 rounded-sm text-[15px] font-semibold leading-snug text-ink underline-offset-2 hover:text-accent-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
                >
                  {c.course?.name}
                </Link>
                <Box className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-text-2">
                  <Text as="span" className={cn("inline-flex items-center gap-1 text-[length:inherit]", isOverdue ? "font-semibold text-danger" : "text-text-2")}>
                    <CalendarClock aria-hidden className="h-3.5 w-3.5" />
                    {isOverdue
                      ? t("overdueSince", { date: dayLabel(c.due_date, locale), days: Math.abs(c.st.days) })
                      : c.st.days === 0
                        ? t("dueToday")
                        : t("dueIn", { date: dayLabel(c.due_date, locale), days: c.st.days })}
                  </Text>
                  {Number(c.remaining_minutes) > 0 && (
                    <Text as="span" className="inline-flex items-center gap-1 text-[length:inherit] text-text-2">
                      <Clock aria-hidden className="h-3.5 w-3.5" />
                      {t("left", { time: minutesLabel(c.remaining_minutes, tm) })}
                    </Text>
                  )}
                  {c.progress_percentage > 0 && (
                    <Text as="span" className="tabular-nums text-[length:inherit] text-text-2">{t("done", { pct: c.progress_percentage })}</Text>
                  )}
                </Box>
              </Box>
              <Link
                href={ctaHref}
                className={cn(
                  "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue focus-visible:ring-offset-2",
                  isOverdue ? "bg-accent-blue text-white hover:brightness-110" : "border border-line bg-surface text-ink hover:bg-surface-2",
                )}
              >
                {ctaLabel}
                <ArrowRight aria-hidden className="h-3.5 w-3.5 rtl:-scale-x-100" />
              </Link>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
