"use client";

import { useState } from "react";
import Link from "next/link";
import { CoverImage } from "@/components/shared/course-art";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, CalendarClock, ChevronDown, Clock, ClipboardCheck, Lock, Play, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { ImportanceFlag } from "@/components/shared/course-card";
import { categoryKey } from "@/lib/course-taxonomy";
import { courseState, minutesLabel } from "@/lib/course-state";
import { lockAction } from "@/lib/due-date-extensions";
import { formatDayShort } from "@/lib/dates";
import { sessionFormatLabel } from "@/lib/session-types";
import { CourseMap, coursePathOf, lessonHref } from "@/components/learner/home-course-map";

/**
 * One course on Home, with the feel of the My Courses card (owner request
 * 2026-12-08): cover, state chip, category tag, title, due in words, progress,
 * and ONE action. Shared by "Do now" and "Continue learning" so the two
 * blocks cannot word the same course two ways.
 *
 * The action is decided from API fields only, in this order:
 *   session         -> "Live session", the course page (the trainer marks it)
 *   due-date locked -> "Ask for more time" (lib/due-date-extensions.js)
 *   assessment due  -> "Take assessment", the course page's assessments
 *   next_lesson     -> play, straight into that lesson
 *   otherwise       -> the course page
 */
export function useCourseAction() {
  const t = useTranslations("dashboard.courseMap");
  const tState = useTranslations("courses.state");
  const tLock = useTranslations("courses.lock");
  return (c) => {
    const path = coursePathOf(c.course);
    if (c.session) return { kind: "session", href: path, label: t("liveSession"), icon: Users };
    const lock = lockAction(c);
    if (lock) {
      return {
        kind: "locked",
        href: lock === "ask" ? `${path}#more-time` : path,
        label: tLock(lock === "ask" ? "askCta" : lock === "pending" ? "pendingCta" : "exhaustedCta"),
        icon: Lock,
      };
    }
    const st = courseState({ status: c.status, dueDate: c.due_date, progress: c.lessons_percentage ?? c.progress_percentage });
    if (st.assessmentDue) return { kind: "assessment", href: `${path}#assessments`, label: tState("cta.takeAssessment"), icon: ClipboardCheck };
    if (c.next_lesson?.id) {
      return {
        kind: "play",
        href: lessonHref(c.course, c.next_lesson.id),
        label: t("playNext"),
        icon: Play,
        lesson: c.next_lesson.title,
      };
    }
    return { kind: "open", href: path, label: t("openCourse"), icon: ArrowRight };
  };
}

/** The state chip, worded as My Courses words it. */
export function useStateChip() {
  const tState = useTranslations("courses.state");
  return (c) => {
    const { state, chip, days } = courseState({ status: c.status, dueDate: c.due_date, progress: c.lessons_percentage ?? c.progress_percentage });
    const label = {
      overdue: tState("overdue", { days: Math.abs(days ?? 0) }),
      failed: tState("failed"),
      "due-soon": days === 0 ? tState("dueToday") : tState("dueIn", { days }),
      "assessment-due": tState("assessmentToTake"),
      "in-progress": tState("inProgress"),
      "not-started": tState("notStarted"),
      completed: tState("completed"),
    }[state];
    return { state, chip, label, days };
  };
}

/** The category as a tag that opens My Courses filtered to it. */
export function CategoryTag({ category, onDark = false }) {
  const tc = useTranslations("courses");
  const t = useTranslations("dashboard.courseMap");
  if (!category) return null;
  const k = categoryKey(category);
  const label = k ? tc(`categories.${k}`) : category;
  return (
    <Link
      href={`/my-courses?q=${encodeURIComponent(category)}`}
      aria-label={t("filterBy", { tag: label })}
      className={cn(
        "inline-flex min-h-6 items-center rounded-full px-2 text-[10.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue",
        onDark ? "bg-white/15 text-white hover:bg-white/25" : "bg-surface-3 text-text-2 hover:bg-accent-tint hover:text-accent-blue",
      )}
    >
      #{label}
    </Link>
  );
}

export function ProgressBar({ pct, className }) {
  return (
    <Box className={cn("h-1.5 overflow-hidden rounded-full bg-surface-3", className)} aria-hidden>
      <Box className="h-full rounded-full bg-accent-blue transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </Box>
  );
}

/** The due date in words: "Due 12 Dec, in 3 days" / "Overdue since 1 Dec". */
export function useDueWords() {
  const t = useTranslations("dashboard.doNow");
  const tState = useTranslations("courses.state");
  const locale = useLocale();
  return (c) => {
    if (!c.due_date) return null;
    const { state, days } = courseState({ status: c.status, dueDate: c.due_date, progress: c.lessons_percentage ?? c.progress_percentage });
    const date = formatDayShort(c.due_date, locale) ?? "";
    if (state === "completed") return null;
    if (state === "overdue") return t("overdueSince", { date, days: Math.abs(days ?? 0) });
    if (days === 0) return t("dueToday");
    if (days != null && days > 0) return t("dueIn", { date, days });
    return tState("due", { date });
  };
}

/**
 * A course as a card-row. `tone` tints the border for Do now's urgency.
 * The chevron opens the course map in place; the map fetches only then.
 */
export function HomeCourseRow({ c, tone = null, index = 0 }) {
  const t = useTranslations("dashboard.courseMap");
  const tc = useTranslations("courses");
  const actionOf = useCourseAction();
  const chipOf = useStateChip();
  const dueOf = useDueWords();
  const tState = useTranslations("courses.state");
  const [open, setOpen] = useState(false);

  const act = actionOf(c);
  // A course with no lessons has nothing to list or count.
  const hasLessons = !c.session && Number(c.course.total_lessons ?? 0) > 0;
  const chip = chipOf(c);
  const due = dueOf(c);
  const pct = Number(c.progress_percentage ?? 0);
  const path = coursePathOf(c.course);
  const mapId = `home-map-${c.enrollment_id ?? c.course.id}`;
  const Icon = act.icon;
  const flag = c.is_mandatory ? tc(c.category === "Compliance" ? "myCourses.flag.compliance" : "myCourses.flag.required") : null;
  const strong = act.kind === "play" || act.kind === "assessment" || (act.kind === "locked" && tone === "danger");

  return (
    <Box
      as="li"
      data-testid="home-course-row"
      className={cn(
        "home-rise overflow-hidden rounded-2xl border bg-surface shadow-[0_6px_20px_-16px_rgba(30,45,64,0.45)] transition-shadow hover:shadow-[0_10px_28px_-16px_rgba(30,45,64,0.5)]",
        tone === "danger" ? "border-danger/35" : tone === "warning" ? "border-warning/35" : "border-line",
      )}
      style={{ "--i": index }}
    >
      <Box className="flex items-stretch gap-3 p-3 sm:gap-4">
        {/* Cover with the play button over it: the fastest way back in. */}
        <Link
          href={act.href}
          aria-label={act.kind === "play" ? t("playLesson", { lesson: act.lesson }) : act.label}
          className="group relative h-[72px] w-[88px] shrink-0 overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue sm:h-[84px] sm:w-[124px]"
        >
          <CoverImage
            thumbnailUrl={c.course.thumbnail_url}
            category={c.category}
            seed={c.course.public_id ?? c.course.id}
            alt=""
            fill
            sizes="124px"
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
          <Box className="absolute inset-0 bg-gradient-to-t from-navy-deep/55 to-transparent" />
          <Box
            className={cn(
              "absolute inset-0 m-auto grid size-9 place-items-center rounded-full shadow-lg transition-transform duration-200 group-hover:scale-110",
              act.kind === "locked" ? "bg-white/90 text-danger" : "bg-white text-navy",
            )}
          >
            <Icon aria-hidden className={cn("h-4 w-4 rtl:-scale-x-100", act.kind === "play" && "ms-0.5 fill-current")} />
          </Box>
        </Link>

        <Box className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Box className="flex flex-wrap items-center gap-1.5">
            {!c.session && chip.label && <Text as="span" className={cn(chip.chip, "text-[10.5px]")}>{chip.label}</Text>}
            {c.session && (
              <Text as="span" className="chip chip-idle text-[10.5px]">
                {sessionFormatLabel(c.session?.type, (k) => tc(`card.type.${k}`))}
              </Text>
            )}
            {/* The Compliance ribbon already says the word; one is enough. */}
            {!(flag && c.category === "Compliance") && <CategoryTag category={c.category} />}
            {flag && <ImportanceFlag>{flag}</ImportanceFlag>}
          </Box>
          <Link
            href={path}
            className="line-clamp-2 rounded-sm text-[14.5px] font-semibold leading-snug text-ink underline-offset-2 hover:text-accent-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
          >
            {c.course.name}
          </Link>
          <Box className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-text-2">
            {due && (
              <Text as="span" className={cn("inline-flex items-center gap-1 text-[length:inherit]", chip.state === "overdue" ? "font-semibold text-danger" : "text-text-2")}>
                <CalendarClock aria-hidden className="h-3.5 w-3.5" />
                {due}
              </Text>
            )}
            {!c.session && Number(c.remaining_minutes) > 0 && (
              <Text as="span" className="inline-flex items-center gap-1 text-[length:inherit] text-text-2">
                <Clock aria-hidden className="h-3.5 w-3.5" />
                {tState("left", { time: minutesLabel(c.remaining_minutes, tState) })}
              </Text>
            )}
            {hasLessons && (
              <Text as="span" className="text-[length:inherit] tabular-nums text-text-2">
                {t("lessons", { done: c.course.completed_lessons ?? 0, total: c.course.total_lessons ?? 0 })}
              </Text>
            )}
          </Box>
          {!c.session && (
            <Box className="flex items-center gap-2">
              <ProgressBar pct={pct} className="flex-1" />
              <Text as="span" className="w-9 shrink-0 text-end font-mono text-[11px] font-semibold tabular-nums text-ink">{pct}%</Text>
            </Box>
          )}
        </Box>

        <Box className="hidden shrink-0 flex-col items-end justify-between gap-2 sm:flex">
          <Link
            href={act.href}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue focus-visible:ring-offset-2",
              strong ? "bg-accent-blue text-white hover:brightness-110" : "border border-line bg-surface text-ink hover:bg-surface-2",
            )}
          >
            <Icon aria-hidden className={cn("h-3.5 w-3.5 rtl:-scale-x-100", act.kind === "play" && "fill-current")} />
            {act.label}
          </Link>
          {hasLessons && (
            <ExpandButton open={open} onClick={() => setOpen((v) => !v)} controls={mapId} />
          )}
        </Box>
      </Box>

      {/* Phone: the action and the expander sit under the row, full width. */}
      <Box className="flex items-center gap-2 border-t border-line px-3 py-2 sm:hidden">
        <Link
          href={act.href}
          className={cn(
            "inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-[12.5px] font-semibold",
            strong ? "bg-accent-blue text-white" : "border border-line bg-surface text-ink",
          )}
        >
          <Icon aria-hidden className={cn("h-3.5 w-3.5 rtl:-scale-x-100", act.kind === "play" && "fill-current")} />
          {act.label}
        </Link>
        {hasLessons && <ExpandButton open={open} onClick={() => setOpen((v) => !v)} controls={mapId} />}
      </Box>

      {open && hasLessons && (
        <Box className="border-t border-line bg-surface-2/60 p-2.5 sm:p-3">
          <CourseMap id={mapId} course={c.course} courseName={c.course.name} />
        </Box>
      )}
    </Box>
  );
}

export function ExpandButton({ open, onClick, controls, onDark = false }) {
  const t = useTranslations("dashboard.courseMap");
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-10 items-center gap-1 rounded-lg px-2.5 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue",
        onDark ? "text-white/85 hover:bg-white/10" : "text-text-2 hover:bg-surface-2 hover:text-ink",
      )}
    >
      {open ? t("hideLessons") : t("showLessons")}
      <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} />
    </button>
  );
}
