"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { AlertTriangle, CalendarClock, CheckCircle2 } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { courseState, byUrgency, minutesLabel } from "@/lib/course-state";
import { HomeCourseRow } from "@/components/learner/home-course-row";

/**
 * "Do now": the work with a clock on it, at the top of Home (learner audit
 * 2026-12-02, Home was the fifth-worst screen).
 *
 * It lists what is OVERDUE or due within DUE_SOON_DAYS, soonest first, with
 * the total time it needs. Each course is a `HomeCourseRow` (2026-12-08,
 * owner: "bring the feel of the Course card"): cover with a play button into
 * the next lesson, state chip, category tag, due in words, progress, and a
 * "Show lessons" expander that opens the course map in place. A locked
 * overdue course offers "Ask for more time" instead of play. Kept SEPARATE
 * from Continue learning (owner's call): this block is about the clock.
 *
 * When nothing is due it is one green line, which is a claim worth making
 * (§10.3.1.11), not an empty panel.
 *
 * The state comes from `lib/course-state.js`, the same mapping My Courses and
 * the course page read, so the three screens cannot disagree about a course.
 */
const MAX_ROWS = 4;

export function DashboardDoNow({ courses = [] }) {
  const t = useTranslations("dashboard.doNow");
  const tMap = useTranslations("dashboard.courseMap");
  const tm = useTranslations("courses.state");

  const rows = courses
    .filter((c) => !c.session && c.status !== "completed")
    // `dueDate` and `progress` are the names byUrgency reads.
    .map((c) => ({ ...c, dueDate: c.due_date, progress: c.lessons_percentage ?? c.progress_percentage }))
    .map((c) => ({ ...c, st: courseState(c) }))
    .filter((c) => c.st.state === "overdue" || c.st.state === "due-soon")
    .sort(byUrgency);

  if (rows.length === 0) {
    return (
      <Box as="section" aria-labelledby="home-do-now" className="flex items-center gap-2 px-1 py-0.5">
        <CheckCircle2 aria-hidden className="h-4.5 w-4.5 shrink-0 text-success" />
        <Text as="h2" id="home-do-now" className="text-[13.5px] font-semibold text-success">{tMap("nothingDue")}</Text>
      </Box>
    );
  }

  const overdue = rows.filter((c) => c.st.state === "overdue").length;
  const totalMinutes = rows.reduce((sum, c) => sum + Number(c.remaining_minutes || 0), 0);
  const shown = rows.slice(0, MAX_ROWS);

  return (
    <Box as="section" aria-labelledby="home-do-now" className="space-y-3">
      <Box className="flex flex-wrap items-end justify-between gap-2">
        <Box className="flex items-center gap-2.5">
          <Box className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", overdue > 0 ? "bg-danger/12 text-danger" : "bg-warning/12 text-warning")}>
            {overdue > 0 ? <AlertTriangle aria-hidden className="h-4.5 w-4.5" /> : <CalendarClock aria-hidden className="h-4.5 w-4.5" />}
          </Box>
          <Box>
            <Text as="h2" id="home-do-now" className="text-[17px] font-semibold text-ink">{t("title")}</Text>
            <Text as="p" className="text-[12px] text-text-2">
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

      <Box as="ul" className="space-y-2.5">
        {shown.map((c, i) => (
          <HomeCourseRow
            key={c.enrollment_id ?? c.course?.id}
            c={c}
            index={i}
            tone={c.st.state === "overdue" ? "danger" : "warning"}
          />
        ))}
      </Box>
    </Box>
  );
}
