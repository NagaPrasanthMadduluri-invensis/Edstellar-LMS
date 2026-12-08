"use client";

import { useState } from "react";
import Link from "next/link";
import { CoverImage } from "@/components/shared/course-art";
import { useTranslations } from "next-intl";
import { BookOpen, CalendarClock, Clock, ListChecks } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { ImportanceFlag } from "@/components/shared/course-card";
import { cn } from "@/lib/utils";
import { minutesLabel } from "@/lib/course-state";
import { sessionFormatLabel } from "@/lib/session-types";
import { CourseMap, coursePathOf } from "@/components/learner/home-course-map";
import {
  CategoryTag,
  ExpandButton,
  HomeCourseRow,
  ProgressBar,
  useCourseAction,
  useDueWords,
  useStateChip,
} from "@/components/learner/home-course-row";

/**
 * Home: "Continue learning", the courses the learner is in the middle of.
 *
 * Redone 2026-12-08 (owner: "more UI/UX with some play buttons, and
 * interactive also the modules, lessons, tags"; medium-sized card, Course
 * card feel, kept separate from Do now):
 *
 * - The course touched last (the API's `continue_learning`) is ONE medium
 *   card: cover with a large play button into its next lesson
 *   (`next_lesson`), state chip, category tag (opens My Courses filtered),
 *   the Required/Compliance flag, lessons done, time left, due in words, a
 *   progress bar, and the course map inline (modules collapsible, the current
 *   lesson highlighted with its own play, locked lessons with a padlock and
 *   the reason). The map is open by default here, closed on the rows.
 * - Everything else in progress follows as `HomeCourseRow`s, each with its
 *   own play and a "Show lessons" expander that loads that course's map only
 *   when opened.
 *
 * A session's course has no bar and no map and says its format instead: a
 * learner cannot move that progress, the trainer marks attendance (§10.3).
 *
 * The summary line under the heading (in progress · to start · completed) is
 * the API's own counts.
 */
const MAX_ROWS = 5;

function FeaturedCourse({ c }) {
  const t = useTranslations("dashboard.home");
  const tMap = useTranslations("dashboard.courseMap");
  const tc = useTranslations("courses");
  const tState = useTranslations("courses.state");
  const actionOf = useCourseAction();
  const chipOf = useStateChip();
  const dueOf = useDueWords();
  // A course with no lessons has nothing to list or count.
  const hasLessons = !c.session && Number(c.course.total_lessons ?? 0) > 0;
  const [open, setOpen] = useState(hasLessons);

  const act = actionOf(c);
  const chip = chipOf(c);
  const due = dueOf(c);
  const pct = Number(c.progress_percentage ?? 0);
  const Icon = act.icon;
  const mapId = "home-featured-map";
  const flag = c.is_mandatory ? tc(c.category === "Compliance" ? "myCourses.flag.compliance" : "myCourses.flag.required") : null;

  return (
    <Box
      data-testid="home-featured-course"
      className="home-rise overflow-hidden rounded-[22px] border border-line bg-surface shadow-[0_14px_36px_-24px_rgba(30,45,64,0.55)]"
      style={{ "--i": 0 }}
    >
      <Box className="grid md:grid-cols-[minmax(0,42%)_1fr]">
        {/* The cover is the play button: one click back into the lesson. */}
        <Link
          href={act.href}
          aria-label={act.kind === "play" ? tMap("playLesson", { lesson: act.lesson }) : act.label}
          className="group relative block aspect-[16/9] overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-blue md:aspect-auto md:min-h-[220px]"
        >
          <CoverImage
            thumbnailUrl={c.course.thumbnail_url}
            category={c.category}
            seed={c.course.public_id ?? c.course.id}
            alt=""
            fill
            sizes="(min-width: 768px) 420px, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            priority
          />
          <Box className="absolute inset-0 bg-gradient-to-t from-navy-deep/75 via-navy-deep/15 to-transparent" />
          <Box className="absolute inset-0 m-auto grid size-16 place-items-center rounded-full bg-white/95 text-navy shadow-xl ring-8 ring-white/20 transition-transform duration-200 group-hover:scale-110">
            <Icon aria-hidden className={cn("h-6 w-6 rtl:-scale-x-100", act.kind === "play" && "ms-1 fill-current")} />
          </Box>
          {act.kind === "play" && act.lesson && (
            <Box className="absolute inset-x-0 bottom-0 p-3.5">
              <Text as="span" className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/70">
                {tMap("current")}
              </Text>
              <Text as="span" className="mt-0.5 line-clamp-1 block text-[13px] font-semibold text-white">{act.lesson}</Text>
            </Box>
          )}
        </Link>

        <Box className="flex min-w-0 flex-col gap-2.5 p-4 sm:p-5">
          <Text as="span" className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-text-3">
            {t("continue.subtitle")}
          </Text>
          <Box className="flex flex-wrap items-center gap-1.5">
            {c.session ? (
              <Text as="span" className="chip chip-idle text-[10.5px]">
                {sessionFormatLabel(c.session?.type, (k) => tc(`card.type.${k}`))}
              </Text>
            ) : (
              chip.label && <Text as="span" className={cn(chip.chip, "text-[10.5px]")}>{chip.label}</Text>
            )}
            {/* The Compliance ribbon already says the word; one is enough. */}
            {!(flag && c.category === "Compliance") && <CategoryTag category={c.category} />}
            {flag && <ImportanceFlag>{flag}</ImportanceFlag>}
          </Box>
          <Link
            href={coursePathOf(c.course)}
            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
          >
            <Text as="h3" className="line-clamp-2 text-[19px] font-semibold leading-tight text-ink hover:text-accent-blue">
              {c.course.name}
            </Text>
          </Link>
          <Box className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-text-2">
            {hasLessons && (
              <Text as="span" className="inline-flex items-center gap-1 text-[length:inherit] tabular-nums">
                <ListChecks aria-hidden className="h-3.5 w-3.5" />
                {tMap("lessons", { done: c.course.completed_lessons ?? 0, total: c.course.total_lessons ?? 0 })}
              </Text>
            )}
            {!c.session && Number(c.remaining_minutes) > 0 && (
              <Text as="span" className="inline-flex items-center gap-1 text-[length:inherit]">
                <Clock aria-hidden className="h-3.5 w-3.5" />
                {tState("left", { time: minutesLabel(c.remaining_minutes, tState) })}
              </Text>
            )}
            {due && (
              <Text as="span" className={cn("inline-flex items-center gap-1 text-[length:inherit]", chip.state === "overdue" && "font-semibold text-danger")}>
                <CalendarClock aria-hidden className="h-3.5 w-3.5" />
                {due}
              </Text>
            )}
          </Box>
          {!c.session && (
            <Box className="flex items-center gap-2.5">
              <ProgressBar pct={pct} className="h-2 flex-1" />
              <Text as="span" className="font-mono text-[13px] font-bold tabular-nums text-ink">{pct}%</Text>
            </Box>
          )}
          <Box className="mt-auto flex flex-wrap items-center gap-2 pt-1">
            <Link
              href={act.href}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-accent-blue px-4 text-[13px] font-semibold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue focus-visible:ring-offset-2"
            >
              <Icon aria-hidden className={cn("h-4 w-4 rtl:-scale-x-100", act.kind === "play" && "fill-current")} />
              {act.label}
            </Link>
            {act.kind !== "open" && act.kind !== "session" && (
              <Link
                href={coursePathOf(c.course)}
                className="inline-flex min-h-10 items-center rounded-lg border border-line px-3.5 text-[13px] font-semibold text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
              >
                {tMap("openCourse")}
              </Link>
            )}
            {hasLessons && (
              <Box className="ms-auto">
                <ExpandButton open={open} onClick={() => setOpen((v) => !v)} controls={mapId} />
              </Box>
            )}
          </Box>
        </Box>
      </Box>
      {open && hasLessons && (
        <Box className="border-t border-line bg-surface-2/60 p-2.5 sm:p-3">
          <CourseMap id={mapId} course={c.course} courseName={c.course.name} />
        </Box>
      )}
    </Box>
  );
}

export function DashboardInProgress({ courses = [], featured = null, stats = {} }) {
  const t = useTranslations("dashboard.home");
  const tu = useTranslations("dashboard.units");

  const lead = featured ?? courses[0] ?? null;
  const leadId = lead?.enrollment_id ?? lead?.course?.id;
  const rest = courses
    .filter((c) => (c.enrollment_id ?? c.course.id) !== leadId)
    .slice(0, MAX_ROWS - 1);

  return (
    <Box as="section" aria-labelledby="home-current" className="space-y-3">
      <Box className="flex items-end justify-between gap-3">
        <Box className="min-w-0">
          <Text as="h2" id="home-current" className="text-[17px] font-semibold text-ink">{t("continue.title")}</Text>
          <Text as="p" className="mt-0.5 text-xs text-text-2">
            {t("current.summary", {
              inProgress: stats.in_progress_courses ?? 0,
              toStart: stats.yet_to_start ?? 0,
              completed: stats.completed_courses ?? 0,
              total: stats.assigned_courses ?? 0,
            })}
          </Text>
        </Box>
        <Link href="/my-courses" className="shrink-0 text-xs font-bold text-accent-blue hover:underline">
          {tu("viewAllArrow")}
        </Link>
      </Box>

      {!lead ? (
        <Box className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center">
          <BookOpen className="h-7 w-7 text-text-3" />
          <Text as="p" className="text-sm text-text-2">{t("continue.empty")}</Text>
          <Link href="/catalogue">
            <Button size="sm" variant="outline" className="text-xs">{t("continue.browse")}</Button>
          </Link>
        </Box>
      ) : (
        <Box className="space-y-3">
          <FeaturedCourse c={lead} />
          {rest.length > 0 && (
            <Box as="ul" className="space-y-2.5">
              {rest.map((c, i) => (
                <HomeCourseRow key={c.enrollment_id ?? c.course.id} c={c} index={i + 1} />
              ))}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}
