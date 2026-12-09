"use client";

import { useDates } from "@/lib/use-dates";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  PlayCircle, CheckCircle2, ArrowLeft, BookOpen, ClipboardList,
  ChevronRight, Clock, Award, RotateCcw, Lock, FileArchive, Package,
  Play, FileText, Users, Star, GraduationCap, CalendarClock,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { fetchCourseDetail, fetchCourseReviews, fetchCatalogue } from "@/services/api/learner/learner-api";
import { CourseArt } from "@/components/shared/course-art";
import { categoryKey } from "@/lib/course-taxonomy";
import { CoursePointsPanel } from "@/components/learner/course-points-panel";
import { courseState, minutesLabel, earlyBonus } from "@/lib/course-state";
import { CourseFeedbackCard } from "@/components/learner/course-feedback-card";
import { apiClient } from "@/lib/api-client";
import { lockAction } from "@/lib/due-date-extensions";
import { MoreTimeDialog } from "@/components/learner/more-time-dialog";
import {
  assessmentPath,
  backToCoursePath,
  lessonPath,
  previewEndpoints,
} from "@/lib/course-preview";


/**
 * What a lesson actually is, at a glance.
 *
 * Every row used to carry the same play glyph regardless of content, so the
 * icon column told the learner nothing they could not already see. These are
 * the content types the API returns; anything unrecognised falls back to play,
 * which is what most lessons are.
 */
const LESSON_TYPE = {
  video:   { icon: Play,           labelKey: "video",    filled: true },
  scorm:   { icon: Package,        labelKey: "scorm",    filled: false },
  session: { icon: Users,          labelKey: "session",  filled: false },
  pdf:     { icon: FileText,       labelKey: "document", filled: false },
  doc:     { icon: FileText,       labelKey: "document", filled: false },
  document:{ icon: FileText,       labelKey: "document", filled: false },
  quiz:    { icon: ClipboardList,  labelKey: "quiz",     filled: false },
};

/* State chips on the navy hero: the 12% tints go muddy on navy (§10.3), so
   these are solid enough to read there. */
const HERO_CHIP = {
  overdue: "bg-danger text-white",
  failed: "bg-warning text-white",
  "due-soon": "bg-warning text-white",
  "in-progress": "bg-accent-soft text-navy",
  "not-started": "bg-white/15 text-paper",
  completed: "bg-success text-white",
};

function lessonTypeOf(contentType) {
  return LESSON_TYPE[(contentType || "").toLowerCase()] ?? LESSON_TYPE.video;
}

function DetailSkeleton() {
  return (
    <Box className="space-y-4">
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-10 w-full rounded-xl" />
      <Skeleton className="h-52 w-full rounded-xl" />
      <Skeleton className="h-32 w-full rounded-xl" />
    </Box>
  );
}

/**
 * `preview` renders the course as an admin sees it when auditing: the admin
 * preview endpoint, links that stay under the preview route, and none of the
 * learner-personal sections (reviews, feedback, recommendations).
 */
export function CourseDetailContent({ courseId, preview = false }) {
  const t = useTranslations("courses.courseDetail");
  const tc = useTranslations("courses");
  const tState = useTranslations("courses.state");
  const tLock = useTranslations("courses.lock");
  const [moreTimeOpen, setMoreTimeOpen] = useState(false);
  const dates = useDates();
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // Reviews load on their own, after the page. A failure here leaves the
  // section absent — a broken reviews fetch must not take the course page with
  // it, the same call the feedback card makes.
  const [reviews, setReviews] = useState(null);
  // Self-enrol courses + sessions for the "Recommended" side panel. A failed
  // fetch leaves it absent, like reviews.
  const [catalogue, setCatalogue] = useState(null);

  // A "#more-time" link (My Courses card, Home, the lock notice) opens the ask
  // dialog straight away when the course can still ask.
  useEffect(() => {
    if (!data || preview || typeof window === "undefined") return;
    if (window.location.hash !== "#more-time") return;
    const e = data.enrollment;
    if (e?.locked && lockAction({ locked: true, extension: e.extension }) === "ask") setMoreTimeOpen(true);
  }, [data, preview]);

  useEffect(() => {
    if (!user) return;
    const load = preview
      ? apiClient(previewEndpoints.course(courseId))
      : fetchCourseDetail({ courseId });
    load.then(setData).catch((e) => setError(e.message));
  }, [user, user, courseId, preview]);

  useEffect(() => {
    if (!user || preview) return;
    fetchCourseReviews({ courseId }).then(setReviews).catch(() => setReviews(null));
  }, [user, courseId, preview]);

  useEffect(() => {
    if (!user || preview) return;
    fetchCatalogue().then(setCatalogue).catch(() => setCatalogue(null));
  }, [user, preview]);

  const backHref = backToCoursePath(courseId, preview);
  const backLabel = preview ? t("back.toCourse") : t("back.toMyCourses");
  const backTo = preview ? backHref : "/my-courses";

  if (error) {
    return (
      <Card className="p-8 text-center">
        <Text as="p" className="text-error text-sm">{error}</Text>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => router.push(backTo)}>
          {backLabel}
        </Button>
      </Card>
    );
  }

  if (!data) return <DetailSkeleton />;

  const { course, enrollment, modules = [], assessments = [], assessmentsUnlocked: gateUnlocked = false, pathLock = null, reward = null, skills: skillTags = [] } = data;
  // Due-date lock (0098): past its stored due date and unfinished, the course
  // is read-only until L&D gives more time. The API enforces it; this says so.
  const overdueLocked = !preview && Boolean(enrollment?.locked);
  const lockAct = overdueLocked ? lockAction({ locked: true, extension: enrollment?.extension }) : null;
  const assessmentsUnlocked = gateUnlocked && !overdueLocked;
  const totalLessons     = modules.reduce((s, m) => s + (m.total_count || 0), 0);
  const completedLessons = modules.reduce((s, m) => s + (m.completed_count || 0), 0);
  const progress         = enrollment?.progress_percentage ?? 0;
  // Lessons done (the assessment is a separate step in the shown figure).
  const isComplete       = (enrollment?.lessons_percentage ?? progress) === 100;

  // The first lesson the learner can actually open, so the hero button goes
  // somewhere real instead of the page having no primary action at all.
  const allLessons  = modules.flatMap((m) => m.lessons || []);
  const nextLesson  =
    allLessons.find((l) => l.progress_status !== "completed" && !l.is_locked) ??
    allLessons[0] ??
    null;
  const firstContentType = allLessons[0]?.content_type ?? null;

  // Total runtime, when the lessons carry durations, for the hero meta and the
  // side card's "includes" list.
  const totalMinutes = modules.reduce(
    (s, m) => s + (m.lessons || []).reduce((t, l) => t + (l.duration_minutes || 0), 0),
    0,
  );
  const durationLabel =
    totalMinutes >= 60
      ? totalMinutes % 60
        ? tc("duration.hm", { h: Math.floor(totalMinutes / 60), m: totalMinutes % 60 })
        : tc("duration.h", { h: Math.floor(totalMinutes / 60) })
      : totalMinutes > 0
        ? tc("duration.m", { m: totalMinutes })
        : "";
  const categoryName = (cat) => {
    const k = categoryKey(cat);
    return k ? tc(`categories.${k}`) : cat;
  };
  const levelName = (lv) => (tc.has(`levels.${String(lv).toLowerCase()}`) ? tc(`levels.${String(lv).toLowerCase()}`) : lv);

  // Topics are the course's free-text Tags: labels, not skills. The skills a
  // learner gains are `skillTags` (the course's Skill tags), shown above them.
  const topics = Array.isArray(course.tags)
    ? course.tags
    : typeof course.tags === "string" && course.tags.trim()
      ? course.tags.split(",").map((t) => t.trim()).filter(Boolean)
      : [];

  // Recommended — the self-enrol catalogue (courses + sessions), minus this
  // course, a few at a time. Courses first, then sessions.
  const recommended = [
    ...(catalogue?.courses ?? [])
      .filter((c) => c.id !== course.id && c.public_id !== course.public_id)
      .map((c) => ({
        key: `c-${c.id}`,
        kind: "course",
        title: c.name,
        meta: c.category ? categoryName(c.category) : t("recommended.course"),
        thumbnailUrl: c.thumbnail_url,
        contentType: null,
        href: c.is_enrolled && c.public_id ? `/my-courses/${c.public_id}` : "/catalogue",
      })),
    ...(catalogue?.sessions ?? []).map((s) => ({
      key: `s-${s.id}`,
      kind: "session",
      title: s.title,
      meta: s.session_type === "Virtual" ? t("recommended.liveVirtual") : t("recommended.liveInPerson"),
      thumbnailUrl: s.thumbnail_url,
      contentType: "session",
      href: "/catalogue",
    })),
  ].slice(0, 5);

  /* ── The hero's state, due date and action (lib/course-state.js) ──
     The same mapping the My Courses card uses, from the same API fields, so
     the card and this page cannot disagree about a course. */
  const mandatory = Boolean(Number(course.is_mandatory)) || course.category === "Compliance";
  const pendingAssessment = assessments.find((a) => !a.has_passed) ?? null;
  const failed = isComplete && assessmentsUnlocked && pendingAssessment && (pendingAssessment.attempt_count ?? 0) > 0;
  // Lessons done with an assessment still untried is not complete: the same
  // rule as the server's course-status.ts (completion waits for the pass).
  const untried = isComplete && pendingAssessment && !failed;
  const apiStatus = failed ? "failed" : isComplete && !untried ? "completed" : progress > 0 ? "in-progress" : "assigned";
  const state = courseState({ status: apiStatus, dueDate: enrollment?.due_date, progress: enrollment?.lessons_percentage ?? progress });
  const stateLabel = {
    overdue: tState("overdue", { days: Math.abs(state.days ?? 0) }),
    failed: tState("failed"),
    "due-soon": state.days === 0 ? tState("dueToday") : tState("dueIn", { days: state.days }),
    "assessment-due": tState("assessmentToTake"),
    "in-progress": tState("inProgress"),
    "not-started": tState("notStarted"),
    completed: tState("completed"),
  }[state.state];
  const dayFmt = (iso) => dates.day(iso) ?? "";
  const dueLabel = enrollment?.due_date && state.state !== "completed" ? tState("due", { date: dayFmt(enrollment.due_date) }) : null;
  const timeLeft =
    !isComplete && enrollment?.remaining_minutes > 0
      ? tState("left", { time: minutesLabel(enrollment.remaining_minutes, tState) })
      : null;

  const lessonIndex = nextLesson ? allLessons.findIndex((l) => l.id === nextLesson.id) + 1 : 0;
  let primary = null;
  let secondary = null;
  let nextLine = null;
  if (overdueLocked) {
    // Locked by its due date: the one action is asking for more time.
    const lastDeclined = enrollment?.extension?.latestStatus === "declined"
      ? enrollment.extension.requests?.[0] : null;
    nextLine = lockAct === "ask"
      ? (lastDeclined
          ? (lastDeclined.note ? tLock("lineDeclined", { note: lastDeclined.note }) : tLock("lineDeclinedNoNote")) + " " + tLock("lineAsk")
          : tLock("lineAsk"))
      : lockAct === "pending" ? tLock("linePending") : tLock("lineExhausted");
  } else if (!preview && pathLock) {
    // A learning-path step whose earlier course is unfinished. Point at the
    // course that unlocks it rather than offering a Start that would 403.
    primary = {
      label: t("hero.pathLock.goTo", { course: pathLock.courseName }),
      href: pathLock.coursePublicId ? `/my-courses/${pathLock.coursePublicId}` : "/learning-paths",
    };
    nextLine = t("hero.pathLock.line", { course: pathLock.courseName, path: pathLock.pathTitle });
  } else if (!preview && isComplete && enrollment?.certificate_public_id && !failed) {
    primary = { label: tState("cta.certificate"), href: `/certifications?certificate=${enrollment.certificate_public_id}`, icon: "certificate" };
    if (nextLesson) secondary = { label: tState("cta.review"), href: lessonPath(courseId, allLessons[0].public_id ?? allLessons[0].id, preview) };
  } else if (!preview && pendingAssessment && assessmentsUnlocked && isComplete) {
    primary = {
      label: (pendingAssessment.attempt_count ?? 0) > 0 ? tState("cta.retake") : t("hero.takeAssessment"),
      href: assessmentPath(courseId, pendingAssessment.public_id ?? pendingAssessment.id, preview),
    };
    nextLine = pendingAssessment.passing_score != null ? t("hero.passMark", { pct: pendingAssessment.passing_score }) : null;
  } else if (nextLesson) {
    const started = progress > 0;
    primary = {
      label: isComplete
        ? tState("cta.review")
        : started
          ? t("hero.resumeLesson", { title: nextLesson.title })
          : t("hero.startLesson", { title: nextLesson.title }),
      href: lessonPath(courseId, nextLesson.public_id ?? nextLesson.id, preview),
    };
    if (!isComplete) {
      nextLine = t("hero.nextLine", {
        n: lessonIndex,
        total: totalLessons,
        type: tc(`card.type.${{ scorm: "elearning" }[lessonTypeOf(nextLesson.content_type).labelKey] ?? lessonTypeOf(nextLesson.content_type).labelKey}`),
        min: nextLesson.duration_minutes || 0,
      });
    }
  }

  return (
    <Box className="space-y-5">
      {overdueLocked && (
        <MoreTimeDialog
          courseId={courseId}
          courseName={course.name}
          extension={enrollment?.extension}
          open={moreTimeOpen}
          onOpenChange={setMoreTimeOpen}
          onSent={(extension) =>
            setData((d) => ({ ...d, enrollment: { ...d.enrollment, extension: extension ?? d.enrollment.extension } }))
          }
        />
      )}
      {/* ── Back ── */}
      <Button variant="ghost" size="sm" onClick={() => router.push(backTo)} className="w-fit -ms-1 text-muted-foreground">
        <ArrowLeft className="h-4 w-4 me-1.5 rtl:-scale-x-100" />
        {backLabel}
      </Button>

      {/* ── Course hero (rebuilt 2026-12-03, learner design audit) ──
          Compact: title, facts and the due date on the left; progress, time
          left and THE action, naming the next lesson, on the right. The audit
          measured the old banner at 43% of a 1366x768 screen with the button
          cut by the fold, and 2,738px down on a phone. The description is no
          longer repeated here; "About this course" below carries it. */}
      <Box className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-deep via-navy to-navy-soft p-5 text-paper sm:p-6">
        <Box className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-center">
          <Box className="min-w-0">
            <Box className="flex flex-wrap items-center gap-2 text-[12px] text-accent-soft">
              {mandatory && (
                <Text as="span" className="rounded bg-accent-blue px-2 py-0.5 text-[11px] font-bold text-white">
                  {course.category === "Compliance" ? t("hero.compliance") : t("hero.required")}
                </Text>
              )}
              {!(mandatory && course.category === "Compliance") && (
                <Text as="span" className="text-[length:inherit] text-inherit">{categoryName(course.category || "General")}</Text>
              )}
            </Box>
            <Text as="h1" className="mt-2 max-w-3xl text-2xl font-semibold leading-tight text-paper sm:text-[28px]">
              {course.name}
            </Text>
            <Box className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-paper/85">
              <Text as="span" className="text-[length:inherit] text-inherit">{t.rich("hero.modules", { count: modules.length, b: (c) => <b className="text-paper">{c}</b> })}</Text>
              <Text as="span" className="text-[length:inherit] text-inherit">{t.rich("hero.lessons", { count: totalLessons, b: (c) => <b className="text-paper">{c}</b> })}</Text>
              {assessments.length > 0 && (
                <Text as="span" className="text-[length:inherit] text-inherit">{t.rich("hero.assessments", { count: assessments.length, b: (c) => <b className="text-paper">{c}</b> })}</Text>
              )}
              {durationLabel && <Text as="span" className="text-[length:inherit] text-inherit">{t.rich("hero.total", { duration: durationLabel, b: (c) => <b className="text-paper">{c}</b> })}</Text>}
            </Box>
            {!preview && (
              <Box className="mt-3 flex flex-wrap items-center gap-2 text-[12.5px]">
                <Text as="span" className={cn("rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold", HERO_CHIP[state.state])}>
                  {stateLabel}
                </Text>
                {dueLabel && <Text as="span" className="text-paper/85">{dueLabel}</Text>}
              </Box>
            )}
          </Box>

          {/* The action panel: on a phone it sits directly under the title. */}
          <Box className="rounded-xl bg-white/[0.07] p-4 ring-1 ring-white/10">
            {!preview && (
              <>
                <Box className="mb-1.5 flex justify-between gap-2 text-[12px] text-paper/85">
                  <Text as="span" className="text-[length:inherit] text-inherit">{t("hero.percentDone", { pct: progress })}</Text>
                  {timeLeft && <Text as="span" className="text-[length:inherit] text-inherit">{timeLeft}</Text>}
                </Box>
                <Box className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t("side.progress")}>
                  <Box className="h-full rounded-full bg-accent-soft" style={{ width: `${progress}%` }} />
                </Box>
              </>
            )}
            {lockAct === "ask" && (
              <Button
                type="button"
                onClick={() => setMoreTimeOpen(true)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-accent-blue px-4 text-[14px] font-semibold text-white hover:brightness-110"
              >
                <CalendarClock aria-hidden className="h-4 w-4 shrink-0" />
                {tLock("askCta")}
              </Button>
            )}
            {(lockAct === "pending" || lockAct === "exhausted") && (
              <Text as="p" className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 px-4 text-[14px] font-semibold text-paper" data-testid="lock-state">
                <Lock aria-hidden className="h-4 w-4 shrink-0" />
                {lockAct === "pending" ? tLock("pendingCta") : tLock("exhaustedCta")}
              </Text>
            )}
            {!overdueLocked && !preview && enrollment?.extension?.latestStatus === "approved" && enrollment?.stored_due_date && (
              <Text as="p" className="mb-2 text-center text-[12px] font-semibold text-accent-soft" data-testid="more-time-granted">
                {tLock("granted", { date: dayFmt(enrollment.stored_due_date) })}
              </Text>
            )}
            {primary && !overdueLocked && (
              <Link
                href={primary.href}
                className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-accent-blue px-4 text-[14px] font-semibold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-soft focus-visible:ring-offset-2 focus-visible:ring-offset-navy"
              >
                {primary.icon === "certificate" && <Award aria-hidden className="h-4 w-4 shrink-0" />}
                <Text as="span" className="truncate text-[length:inherit] text-inherit">{primary.label}</Text>
                {primary.icon !== "certificate" && <ChevronRight aria-hidden className="h-4 w-4 shrink-0 rtl:-scale-x-100" />}
              </Link>
            )}
            {secondary && (
              <Link
                href={secondary.href}
                className="mt-2 flex min-h-10 w-full items-center justify-center rounded-lg px-4 text-[13px] font-semibold text-paper ring-1 ring-white/25 transition hover:bg-white/10"
              >
                {secondary.label}
              </Link>
            )}
            {nextLine && (
              <Text as="p" className="mt-2 flex items-start justify-center gap-1.5 text-center text-[11.5px] text-paper/75">
                {(pathLock || overdueLocked) && <Lock aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
                {nextLine}
              </Text>
            )}
          </Box>
        </Box>
      </Box>

      {/* ── Two-column edX layout: main sections + sticky side card ── */}
      <Box className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <Box className="min-w-0 space-y-6">
          {skillTags.length > 0 && (
            <Box>
              <Text as="h2" className="mb-3 text-[15px] font-semibold leading-snug text-ink">
                {skillTags.every((s) => s.earned) ? t("skills.gained") : t("skills.willGain")}
              </Text>
              <Box className="flex flex-wrap gap-2">
                {skillTags.map((s) => (
                  <Text
                    key={s.skillId}
                    as="span"
                    title={s.earned ? (s.heldLevel ? t("skills.earnedAt", { level: levelName(s.heldLevel) }) : t("skills.earned")) : t("skills.toEarn", { level: levelName(s.level) })}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold",
                      s.earned ? "bg-success/10 text-success" : "bg-accent-tint text-accent-blue",
                    )}
                  >
                    {s.earned ? <CheckCircle2 className="h-3.5 w-3.5" /> : <GraduationCap className="h-3.5 w-3.5" />}
                    {s.name}
                    <Text as="span" className="text-[length:inherit] font-normal capitalize text-inherit opacity-75">· {levelName(s.level)}</Text>
                  </Text>
                ))}
              </Box>
            </Box>
          )}
          {topics.length > 0 && (
            <Box className="flex flex-wrap items-center gap-1.5">
              <Text as="span" className="me-1 font-mono text-[10.5px] uppercase tracking-[0.1em] text-text-3">{t("topics")}</Text>
              {topics.map((t) => (
                <Text key={t} as="span" className="rounded-full bg-surface-3 px-2.5 py-1 text-[11px] font-medium text-text-2">
                  {t}
                </Text>
              ))}
            </Box>
          )}
      {/* ── Course Content ── */}
      {modules.length > 0 && (
        <Box>
          <Text as="h2" className="mb-3 text-[15px] font-semibold leading-snug text-ink">
            {t("content.heading")}
          </Text>
          <Accordion type="multiple" defaultValue={[`m-${modules[0]?.id}`]} className="space-y-2.5">
            {modules.map((module, mIdx) => {
              const moduleComplete = module.completed_count === module.total_count && module.total_count > 0;
              return (
                <AccordionItem
                  key={module.id}
                  value={`m-${module.id}`}
                  className="border rounded-xl overflow-hidden glass shadow-sm"
                >
                  <AccordionTrigger className="hover:no-underline hover:bg-paper-warm px-0 py-0 w-full items-center [&>svg]:me-4 [&>svg]:self-center">
                    <Box className="flex items-center gap-3.5 w-full px-4 sm:px-5 py-4 text-start">
                      {/* Module number. A tile rather than a bare digit, and it
                          carries the state: filled navy once the module is
                          finished, cream while it is not. */}
                      <Box
                        className={cn(
                          "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                          moduleComplete
                            ? "bg-navy text-paper"
                            : "bg-paper-cream text-navy border border-navy/10"
                        )}
                      >
                        {moduleComplete ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <Text as="span" className="font-mono text-sm font-bold tabular-nums">
                            {mIdx + 1}
                          </Text>
                        )}
                      </Box>

                      {/* Module info. The "MODULE n" eyebrow is what tells the
                          learner where they are in the course — the title alone
                          never said which module it was. */}
                      <Box className="flex-1 min-w-0">
                        <Text
                          as="span"
                          className="block font-mono text-[10px] uppercase tracking-[0.18em] text-ink/50 mb-1"
                        >
                          {t("content.module", { n: mIdx + 1 })}
                        </Text>
                        <Text as="p" className="text-base font-bold leading-snug truncate text-ink">
                          {module.title}
                        </Text>
                        <Text as="span" className="text-xs text-ink/55">
                          {t("content.lessonsCompleted", { done: module.completed_count, total: module.total_count })}
                        </Text>

                        {/* Progress reads faster than the count alone, and only
                            matters while there is progress left to make. */}
                        {module.total_count > 0 && !moduleComplete && (
                          <Box className="mt-2 h-1 w-full max-w-[220px] rounded-full bg-paper-cream overflow-hidden">
                            <Box
                              className="h-full rounded-full bg-navy transition-all duration-500"
                              style={{ width: `${Math.round((module.completed_count / module.total_count) * 100)}%` }}
                            />
                          </Box>
                        )}
                      </Box>

                      {/* Status chip, in the design system's fill weights. */}
                      {module.total_count > 0 && (
                        <Badge
                          className={cn(
                            "text-[11px] font-semibold px-2.5 py-0.5 me-2 shrink-0 border",
                            moduleComplete
                              ? "bg-navy text-paper border-navy"
                              : module.completed_count > 0
                                ? "bg-paper-cream text-ink border-navy/25"
                                : "bg-paper-warm text-ink/60 border-border"
                          )}
                        >
                          {moduleComplete
                            ? t("content.done")
                            : `${module.completed_count}/${module.total_count}`}
                        </Badge>
                      )}
                    </Box>
                  </AccordionTrigger>

                  {/* `[&_a]:no-underline` undoes the prose default the accordion
                      primitive applies to every link inside it, which was
                      underlining each lesson title as though it were body copy. */}
                  <AccordionContent className="p-0 [&_a]:no-underline">
                    <Box className="border-t divide-y divide-border/40">
                      {module.lessons.map((lesson, lIdx) => {
                        const done    = lesson.progress_status === "completed";
                        const locked  = lesson.is_locked || Boolean(pathLock) || overdueLocked;
                        const isScorm = lesson.content_type === "scorm";
                        const type    = lessonTypeOf(lesson.content_type);
                        const TypeIcon = type.icon;

                        const row = (
                          <Box
                            className={cn(
                              "flex items-center gap-3.5 px-4 sm:px-5 py-3.5 transition-colors",
                              locked
                                ? "bg-paper-warm/60 cursor-not-allowed"
                                : "hover:bg-paper-warm cursor-pointer group"
                            )}
                          >
                            {/* Lesson number */}
                            <Text
                              as="span"
                              className="font-mono text-xs text-ink/40 w-4 shrink-0 text-end tabular-nums select-none"
                            >
                              {lIdx + 1}
                            </Text>

                            {/* One tile carrying both what the lesson is and
                                where the learner stands on it. Three separate
                                glyphs (a status ring, the index, a type icon)
                                used to compete for the same job.

                                The icon stays the content type throughout — a
                                finished video is still a video, and swapping in
                                a tick took away the one cue that said what the
                                lesson was. State is carried by the fill weight
                                instead, which is how every other status in the
                                system reads (TASTE 10.3): solid navy once done,
                                cream while it is open, flat warm when locked. */}
                            <Box
                              className={cn(
                                "w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition-colors",
                                done
                                  ? "bg-navy text-paper border border-navy"
                                  : locked
                                    ? "bg-paper-warm text-ink/30 border border-border"
                                    // Hover deepens the hairline rather than
                                    // flipping the fill to navy: a hovered
                                    // unfinished lesson would otherwise look
                                    // exactly like a finished one.
                                    : "bg-paper-cream text-navy border border-navy/10 group-hover:border-navy/45"
                              )}
                            >
                              {locked ? (
                                <Lock className="h-4 w-4" />
                              ) : (
                                <TypeIcon
                                  className={cn("h-4 w-4", type.filled && "fill-current")}
                                />
                              )}
                            </Box>

                            {/* Title. Bigger than the meta around it — it is the
                                thing the learner is actually scanning for. */}
                            <Box className="flex-1 min-w-0">
                              <Text
                                as="span"
                                className={cn(
                                  "block text-[15px] leading-snug truncate",
                                  done
                                    ? "text-ink/50 font-medium"
                                    : locked
                                      ? "text-ink/35 font-medium"
                                      : "text-ink font-semibold group-hover:text-navy transition-colors"
                                )}
                              >
                                {lesson.title}
                              </Text>
                              <Box className="flex items-center gap-2 mt-0.5">
                                <Text as="span" className="text-[11px] text-ink/45">
                                  {t(`lessonType.${type.labelKey}`)}
                                </Text>
                                {lesson.duration_minutes ? (
                                  <>
                                    <Text as="span" className="text-[11px] text-ink/25">·</Text>
                                    <Box className="flex items-center gap-1">
                                      <Clock className="h-3 w-3 text-ink/40" />
                                      <Text as="span" className="text-[11px] text-ink/45 tabular-nums">
                                        {tc("duration.min", { n: lesson.duration_minutes })}
                                      </Text>
                                    </Box>
                                  </>
                                ) : null}
                              </Box>
                            </Box>

                            {/* State, then the affordance to open it. */}
                            {done && (
                              <Text
                                as="span"
                                className="hidden sm:inline text-[11px] font-semibold text-navy shrink-0"
                              >
                                {t("lesson.completed")}
                              </Text>
                            )}
                            {isScorm && !locked && (
                              <Badge className="text-[10px] px-1.5 h-4 bg-paper-cream text-navy border-0 shrink-0">
                                SCORM
                              </Badge>
                            )}
                            {locked ? (
                              // This was `text-paper` — white on a light row, so
                              // the one cue that a lesson was locked was invisible.
                              <Lock className="h-4 w-4 text-ink/30 shrink-0" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-ink/30 group-hover:text-navy group-hover:translate-x-0.5 transition-all shrink-0 rtl:-scale-x-100" />
                            )}
                          </Box>
                        );

                        return locked ? (
                          <Box key={lesson.id}>{row}</Box>
                        ) : (
                          <Link
                            key={lesson.id}
                            href={lessonPath(courseId, lesson.public_id ?? lesson.id, preview)}
                            className="block"
                          >
                            {row}
                          </Link>
                        );
                      })}
                    </Box>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </Box>
      )}

      {/* ── Assessments ── */}
      {assessments.length > 0 && (
        <Box id="assessments" className="scroll-mt-20">
          <Box className="flex items-center gap-2 mb-3">
            <Text as="h2" className="text-base font-semibold">{t("assessments.heading")}</Text>
            {!assessmentsUnlocked && (
              <Badge variant="secondary" className="text-[10px] bg-paper-cream text-ink/70 flex items-center gap-1">
                <Lock className="h-2.5 w-2.5" />
                {overdueLocked ? tLock("assessmentsLocked") : t("assessments.unlockHint")}
              </Badge>
            )}
          </Box>

          {!assessmentsUnlocked && (
            <Card className="p-4 mb-3 bg-paper-cream border-border">
              <Box className="flex items-center gap-3">
                <Box className="w-9 h-9 rounded-xl bg-paper-cream flex items-center justify-center shrink-0">
                  <Lock className="h-4 w-4 text-ink/70" />
                </Box>
                <Box>
                  <Text as="p" className="text-sm font-semibold text-ink/70">{overdueLocked ? tLock("assessmentsLocked") : t("assessments.lockedTitle")}</Text>
                  <Text as="p" className="text-xs text-ink/70 mt-0.5">
                    {overdueLocked ? tLock("lineAsk") : t("assessments.lockedBody", { total: totalLessons, done: completedLessons })}
                  </Text>
                </Box>
              </Box>
            </Card>
          )}

          <Box className="space-y-2.5">
            {assessments.map((a) => {
              const hasPassed    = a.last_attempt?.is_passed;
              const hasAttempted = (a.attempt_count || 0) > 0;
              return (
                <Card key={a.id} className={cn("overflow-hidden", !assessmentsUnlocked && "opacity-60")}>
                  <Box className="flex items-center gap-3 p-4">
                    <Box
                      className={cn(
                        "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                        !assessmentsUnlocked ? "bg-paper-cream" : hasPassed ? "bg-paper-cream" : "bg-paper-cream"
                      )}
                    >
                      {!assessmentsUnlocked
                        ? <Lock className="h-5 w-5 text-ink/45" />
                        : hasPassed
                          ? <Award className="h-5 w-5 text-navy" />
                          : <ClipboardList className="h-5 w-5 text-navy" />
                      }
                    </Box>

                    <Box className="flex-1 min-w-0">
                      <Text as="p" className="text-sm font-semibold truncate">{a.title}</Text>
                      <Box className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <Text as="span" className="text-[11px] text-muted-foreground">
                          {t("assessments.passInfo", { pass: a.passing_score, count: a.questions_count })}
                        </Text>
                        {hasAttempted && assessmentsUnlocked && (
                          <Badge
                            variant="secondary"
                            className={cn("text-[10px]", hasPassed ? "bg-paper-cream text-navy" : "bg-error/10 text-error")}
                          >
                            {t("assessments.best", { score: a.best_score })}
                          </Badge>
                        )}
                        {assessmentsUnlocked && (
                          <Text as="span" className="text-[11px] text-muted-foreground">
                            {t("assessments.attempts", { count: a.attempt_count })}
                          </Text>
                        )}
                      </Box>
                    </Box>

                    {assessmentsUnlocked ? (
                      <Link href={assessmentPath(courseId, a.public_id ?? a.id, preview)}>
                        <Button
                          size="sm"
                          className={cn(
                            "shrink-0 text-xs",
                            hasPassed
                              ? "bg-navy hover:bg-navy-soft text-paper"
                              : "bg-navy hover:bg-navy-soft text-paper"
                          )}
                        >
                          {hasAttempted
                            ? <RotateCcw className="h-3.5 w-3.5 me-1.5" />
                            : <ClipboardList className="h-3.5 w-3.5 me-1.5" />
                          }
                          {hasAttempted ? t("assessments.retake") : t("assessments.start")}
                        </Button>
                      </Link>
                    ) : (
                      <Button size="sm" disabled className="shrink-0 text-xs opacity-50 cursor-not-allowed">
                        <Lock className="h-3.5 w-3.5 me-1.5" />
                        {t("assessments.locked")}
                      </Button>
                    )}
                  </Box>
                </Card>
              );
            })}
          </Box>
        </Box>
      )}

      {/* ── About this course ── */}
      {course.description && (
        <Box>
          <Text as="h2" className="mb-3 text-[15px] font-semibold leading-snug text-ink">
            {t("about")}
          </Text>
          <Text as="p" className="text-sm leading-relaxed text-text-2">{course.description}</Text>
        </Box>
      )}

      {/* ── Instructor — only when the payload carries one. The courses table
          has no instructor column today, so this stays hidden until a course
          actually ships one; the heading never renders empty. ── */}
      {(course.instructor_name ?? course.instructor) && (
        <Box>
          <Text as="h2" className="mb-3 text-[15px] font-semibold leading-snug text-ink">
            {t("instructor")}
          </Text>
          <Box className="flex items-start gap-3.5">
            <Box className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-tint">
              <Users className="h-5 w-5 text-accent-blue" />
            </Box>
            <Box className="min-w-0">
              <Text as="p" className="text-sm font-semibold text-ink">
                {course.instructor_name ?? course.instructor}
              </Text>
              {(course.instructor_title ?? course.instructor_role) && (
                <Text as="p" className="text-xs text-text-3">
                  {course.instructor_title ?? course.instructor_role}
                </Text>
              )}
              {(course.instructor_bio ?? course.instructor_about) && (
                <Text as="p" className="mt-1.5 text-sm leading-relaxed text-text-2">
                  {course.instructor_bio ?? course.instructor_about}
                </Text>
              )}
            </Box>
          </Box>
        </Box>
      )}

      {/* ── Learner reviews — the ratings and comments other learners left,
          derived from the course feedback they gave. Absent until at least one
          rated review exists, rather than an empty panel. ── */}
      {!preview && reviews && reviews.count > 0 && (
        <Box>
          <Text as="h2" className="mb-3 text-[15px] font-semibold leading-snug text-ink">
            {t("reviews.heading")}
          </Text>

          {/* Headline average + the 5★→1★ distribution. */}
          <Card className="mb-4 p-4 sm:p-5">
            <Box className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <Box className="shrink-0 text-center sm:w-36">
                <Text as="p" className="font-mono text-4xl font-bold leading-none text-ink tabular-nums">
                  {Number(reviews.average ?? 0).toFixed(1)}
                </Text>
                <Box className="mt-1.5 flex justify-center">
                  <Stars value={Math.round(reviews.average ?? 0)} />
                </Box>
                <Text as="p" className="mt-1 text-xs text-text-3">
                  {t("reviews.count", { count: reviews.count })}
                </Text>
              </Box>

              <Box className="min-w-0 flex-1 space-y-1.5">
                {[5, 4, 3, 2, 1].map((star) => {
                  const n = reviews.distribution?.[String(star)] ?? 0;
                  const pct = reviews.count ? Math.round((n / reviews.count) * 100) : 0;
                  return (
                    <Box key={star} className="flex items-center gap-2.5">
                      <Text as="span" className="w-6 shrink-0 text-end font-mono text-[11px] text-text-3 tabular-nums">
                        {star}★
                      </Text>
                      <Box className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-3">
                        <Box className="h-full rounded-full bg-warning" style={{ width: `${pct}%` }} />
                      </Box>
                      <Text as="span" className="w-5 shrink-0 text-end font-mono text-[11px] text-text-3 tabular-nums">
                        {n}
                      </Text>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          </Card>

          {/* One card per rated response. */}
          <Box className="divide-y divide-line">
            {reviews.reviews.map((r) => (
              <Box key={r.id} className="py-4 first:pt-0">
                <Box className="flex items-start gap-3">
                  <Box className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-tint">
                    <Text as="span" className="font-mono text-[11px] font-bold text-accent-blue">
                      {r.initials}
                    </Text>
                  </Box>
                  <Box className="min-w-0 flex-1">
                    <Box className="flex items-start justify-between gap-3">
                      <Box className="min-w-0">
                        <Text as="p" className="text-sm font-semibold text-ink">{r.name}</Text>
                        <Box className="mt-0.5">
                          <Stars value={r.rating} size="sm" />
                        </Box>
                      </Box>
                      {r.date && (
                        <Text as="span" className="shrink-0 text-xs text-text-3">
                          {dates.day(r.date)}
                        </Text>
                      )}
                    </Box>
                    {r.comment && (
                      <Text as="p" className="mt-2 text-sm leading-relaxed text-text-2">
                        {r.comment}
                      </Text>
                    )}
                  </Box>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {/* ── Feedback — the course's own feedback form; renders nothing when the
          course asks for none. ── */}
      {!preview && <CourseFeedbackCard courseId={courseId} />}
        </Box>

        {/* ── Sticky side column: the course card, then recommendations ── */}
        <Box className="space-y-5 lg:sticky lg:top-20">
          <Card className="gap-0 overflow-hidden p-0">
            <Box className="relative h-40">
              <CourseArt
                thumbnailUrl={course.thumbnail_url}
                contentType={firstContentType}
                category={course.category}
                seed={course.public_id ?? course.id}
                alt={course.name}
                scrim="light"
                sizes="340px"
                className="absolute inset-0"
              />
            </Box>
            <Box className="p-4">
              {!preview && (
                <CoursePointsPanel
                  reward={reward}
                  early={(() => {
                    const e = earlyBonus({ reward, earlyBy: enrollment?.early_by, complete: state.state === "completed" });
                    return e ? { date: dayFmt(e.date), days: e.days } : null;
                  })()}
                  earned={state.state === "completed"}
                  isSession={course.session_id != null}
                  className="mb-1 border-0 p-0"
                />
              )}
              <Box as="ul" className="mt-4 flex flex-col gap-2.5 border-t border-line pt-4">
                {durationLabel && <Include icon={Clock}>{t("side.contentDuration", { duration: durationLabel })}</Include>}
                <Include icon={Package}>
                  {t("side.modulesLessons", { modules: modules.length, lessons: totalLessons })}
                </Include>
                {assessments.length > 0 && <Include icon={ClipboardList}>{t("side.graded")}</Include>}
                <Include icon={Award}>{t("side.certificate")}</Include>
                <Include icon={Play}>{t("side.access")}</Include>
              </Box>
            </Box>
          </Card>

          {/* ── Recommended — the self-enrol catalogue (courses + sessions),
              so a learner can pick up something else from right here. Absent
              when nothing is open to join. ── */}
          {!preview && recommended.length > 0 && (
            <Card className="p-4">
              <Text as="h2" className="mb-3 text-[15px] font-semibold leading-snug text-ink">
                {t("recommended.heading")}
              </Text>
              <Box className="space-y-1">
                {recommended.map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    className="group flex items-center gap-3 rounded-lg p-1.5 transition-colors hover:bg-surface-2"
                  >
                    <Box className="relative h-11 w-14 shrink-0 overflow-hidden rounded-md">
                      <CourseArt
                        thumbnailUrl={item.thumbnailUrl}
                        contentType={item.contentType}
                        category={item.category}
                        seed={item.key}
                        alt={item.title}
                        scrim="light"
                        sizes="56px"
                        className="absolute inset-0"
                      />
                    </Box>
                    <Box className="min-w-0 flex-1">
                      <Text as="p" className="truncate text-[13px] font-semibold text-ink group-hover:text-accent-blue">
                        {item.title}
                      </Text>
                      <Text as="p" className="truncate text-[11px] text-text-3">
                        {item.meta}
                      </Text>
                    </Box>
                    <ChevronRight className="h-4 w-4 shrink-0 text-text-3 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100" />
                  </Link>
                ))}
              </Box>
              <Link
                href="/catalogue"
                className="mt-2 block text-center text-[11px] font-semibold text-accent-blue hover:underline"
              >
                {t("recommended.browse")}
              </Link>
            </Card>
          )}
        </Box>
      </Box>
    </Box>
  );
}

/** Five stars, filled in the ochre the feedback pages already use for a
 *  rating (§10.3), up to `value`. */
function Stars({ value, size = "md" }) {
  const dim = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  return (
    <Box className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(dim, n <= value ? "fill-warning text-warning" : "text-line-strong")}
        />
      ))}
    </Box>
  );
}

/** One line in the course side-card's "includes" list. */
function Include({ icon: Icon, children }) {
  return (
    <Box as="li" className="flex items-center gap-2.5 text-[12.5px] text-text-2">
      <Icon className="h-[15px] w-[15px] shrink-0 text-accent-blue" />
      <Text as="span" className="text-[length:inherit] text-inherit">{children}</Text>
    </Box>
  );
}
