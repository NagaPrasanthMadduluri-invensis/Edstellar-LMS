"use client";

import { useDates } from "@/lib/use-dates";
import { apiClient } from "@/lib/api-client";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Layers, TrendingUp, CheckCircle2, Award, AlertTriangle, Calendar,
  Clock, Flag, BookOpen, ArrowRight, CalendarDays,
  GraduationCap, Users, Brain, RefreshCcw, Shield,
  BarChart3, Target, Search, X,
  MapPin, Video, UserCircle,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { CourseArt } from "@/components/shared/course-art";
import { CourseCard as SpotlightCourseCard } from "@/components/shared/course-card";
import { CourseRewardStrip } from "@/components/learner/course-reward";
import { BRAND } from "@/lib/brand";
import { categoryColor, categoryTint } from "@/lib/course-taxonomy";
import { courseState, byUrgency, minutesLabel, earlyBonus } from "@/lib/course-state";
import { useTranslations } from "next-intl";
import { lockAction } from "@/lib/due-date-extensions";

/* ── Course card (grid, vertical) ──
   Everything on the card comes from the API row and `courseState`, the one
   state mapping shared with the course page and Home (lib/course-state.js). */
function CourseCard({ c }) {
  const t = useTranslations("courses.myCourses");
  const tLock = useTranslations("courses.lock");
  const tState = useTranslations("courses.state");
  const dates = useDates();
  const { state, chip, days, assessmentDue } = courseState({ ...c, progress: c.lessonsPct ?? c.progressPct });
  const href = `/my-courses/${c.course.public_id ?? c.course.id}`;
  const reward = c.reward;
  const isComplete = state === "completed";

  const flag = c.isMandatory
    ? c.category === "Compliance" ? t("flag.compliance") : t("flag.required")
    : null;

  const statusLabel = {
    overdue: tState("overdue", { days: Math.abs(days ?? 0) }),
    failed: tState("failed"),
    "due-soon": days === 0 ? tState("dueToday") : tState("dueIn", { days }),
    "assessment-due": tState("assessmentToTake"),
    "in-progress": tState("inProgress"),
    "not-started": tState("notStarted"),
    completed: tState("completed"),
  }[state];

  const dueDate = c.dueDate
    ? dates.day(c.dueDate)
    : null;
  // Overdue is said once, by the red chip; the date line stays plain
  // grey and in the past tense (owner, 2026-12-03).
  const due = !isComplete && dueDate
    ? tState(state === "overdue" ? "wasDue" : "due", { date: dueDate })
    : null;
  const timeLeft =
    !isComplete && state !== "failed" && c.remainingMinutes > 0
      ? tState("left", { time: minutesLabel(c.remainingMinutes, tState) })
      : null;

  const note =
    isComplete
      ? // What was achieved, not only that it was (owner, 2026-12-03):
        // "Completed 24 Nov 2026 · Scored 90%". The chip stays short.
        [
          c.completedAt ? tState("completedOn", { date: dates.day(c.completedAt) }) : null,
          c.bestScore !== null && c.bestScore !== undefined ? tState("scored", { score: Math.round(c.bestScore) }) : null,
        ].filter(Boolean).join(" · ") || null
      : assessmentDue
      ? tState("assessmentDue")
      : state === "failed" || (state === "overdue" && c.status === "failed")
      ? c.bestScore !== null
        ? tState("scoreNeeded", { score: c.bestScore, pass: c.passingScore })
        : tState("assessmentDue")
      : null;

  // The early bonus names its last day and the days left while it can still
  // be won (audit CD12): a bonus with no deadline cannot change behaviour.
  const early = earlyBonus({ reward, earlyBy: c.earlyBy, complete: isComplete || c.session });
  const points =
    reward && reward.totalPoints > 0
      ? isComplete
        ? t("pointsEarned", { points: reward.earnedPoints })
        : [
            tState("pointsUpTo", { points: reward.totalPoints }),
            early ? tState("earlyBonus", { points: early.points, date: dates.day(early.date), days: early.days }) : null,
          ].filter(Boolean).join(" · ")
      : null;

  // One action, named for the state (audit: CTA wording by state).
  let primary;
  let secondary = null;
  const lockAct = lockAction(c);
  if (lockAct) {
    // Due-date lock (0098): the one action is asking for more time.
    primary = lockAct === "ask"
      ? { label: tLock("askCta"), href: `${href}#more-time` }
      : { label: tLock(lockAct === "pending" ? "pendingCta" : "exhaustedCta"), href };
  } else if (isComplete) {
    primary = c.certificateId
      ? { label: tState("cta.certificate"), href: `/certifications?certificate=${c.certificatePublicId ?? c.certificateId}`, icon: "certificate" }
      : { label: tState("cta.review"), href };
    if (c.certificateId) secondary = { label: tState("cta.review"), href };
  } else if (c.status === "failed") {
    primary = { label: tState("cta.retake"), href: `${href}#assessments` };
  } else if (assessmentDue) {
    primary = { label: tState("cta.takeAssessment"), href: `${href}#assessments` };
  } else if (c.status === "assigned") {
    primary = { label: tState("cta.start"), href };
  } else {
    primary = { label: tState("cta.resume"), href };
  }

  return (
    <SpotlightCourseCard
      href={href}
      title={c.course.name}
      category={c.category}
      seed={c.course.public_id ?? c.course.id}
      contentType={c.contentType}
      thumbnailUrl={c.course.thumbnail_url}
      status={{ label: statusLabel, className: chip }}
      flag={flag}
      due={due}
      timeLeft={timeLeft}
      note={note}
      progress={c.session || isComplete || c.status === "assigned" ? null : c.progressPct}
      points={points}
      primary={primary}
      secondary={secondary}
    />
  );
}

/** `dueDate` is a plain YYYY-MM-DD: build it from its parts (§10.3.1.15). */
function parseDay(value) {
  const [y, m, d] = String(value).slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/* The "Learning Journey" view that used to sit here is GONE, and it was
   never a learning journey. It numbered whatever courses happened to be
   assigned to you 1..N and called the completed fraction a journey
   percentage — an arbitrary list dressed as a deliberate sequence, with no
   order anybody chose and no relation to the `journeys` an admin actually
   builds. A real one is a path with steps that unlock in turn, and that
   lives in My Learning Paths (TASTE §10.3.1.22), where the order on screen
   is the order somebody meant.

*/

/* ── Skeleton ── */
function Skeleton_() {
  return (
    <Box className="space-y-5">
      <Box className="flex gap-2">
        <Skeleton className="h-10 w-28 rounded-xl" />
        <Skeleton className="h-10 w-36 rounded-xl" />
      </Box>
      <Box className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[...Array(6)].map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
      </Box>
      <Skeleton className="h-11 w-full rounded-xl" />
      <Skeleton className="h-10 rounded-lg" />
      <Box className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {[...Array(3)].map((_, i) => (
          <Box key={i} className="glass flex flex-col overflow-hidden rounded-xl border">
            <Skeleton className="h-44 rounded-none" />
            <Box className="p-4 space-y-3">
              <Skeleton className="h-3 w-20 rounded" />
              <Skeleton className="h-4 w-4/5 rounded" />
              <Skeleton className="h-2 w-full rounded" />
              <Skeleton className="h-10 w-full rounded-md" />
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/* ── Status filter options ── */
const STATUS_TABS = [
  { key: "all",         labelKey: "all"        },
  { key: "assigned",    labelKey: "assigned"   },
  { key: "in-progress", labelKey: "inProgress" },
  { key: "completed",   labelKey: "completed"  },
  { key: "failed",      labelKey: "failed"     },
];

/* ── Main component ── */
export function MyCoursesContent() {
  const dates = useDates();
  const t = useTranslations("courses.myCourses");
  const { user } = useAuth();
  const [data, setData]           = useState(null);
  const [error, setError]         = useState(null);
  const [statusFilter, setStatus] = useState("all");
  const [search, setSearch]       = useState("");

  // `?q=` seeds the search: Home's category tags link here filtered
  // (`/my-courses?q=Compliance`). Read once on mount; typing takes over.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) setSearch(q);
  }, []);

  useEffect(() => {
    if (!user) return;
    apiClient("/api/learner/courses")
      .then(setData)
      .catch((e) => setError(e.message));
  }, [user]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.courses.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (q && !c.course.name.toLowerCase().includes(q) && !(c.category || "").toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => byUrgency(a, b));
  }, [data, statusFilter, search]);

  if (error) return (
    <Card className="p-8 text-center">
      <Text as="p" className="text-error text-sm">{error}</Text>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => window.location.reload()}>{t("retry")}</Button>
    </Card>
  );
  if (!data) return <Skeleton_ />;

  const { overview, courses } = data;
  const ov = overview;

  const counts = {
    all: courses.length,
    assigned: ov.assigned,
    "in-progress": ov.inProgress,
    completed: ov.completed,
    failed: ov.failed,
  };

  const activeFilterCount = (statusFilter !== "all" ? 1 : 0) + (search ? 1 : 0);

  const overviewCards = [
    // Neutral bubbles take the themed accent tint (bg-accent-tint / text-accent-blue
    // both resolve through --spectra-accent -> --theme-accent, so they re-colour with
    // the chosen VIBGYOR theme). "Failed" keeps its danger hue — status hues are never
    // themed (design-palette.md §10).
    { icon: Layers,        iconBg: "bg-accent-tint",  iconColor: "text-accent-blue",  circleBg: "bg-accent-tint",  value: ov.totalAssigned, label: t("overview.totalAssigned"),  sub: t("overview.yetToStart", { count: ov.assigned })              },
    { icon: TrendingUp,    iconBg: "bg-accent-tint",   iconColor: "text-accent-blue",   circleBg: "bg-accent-tint",   value: ov.inProgress,    label: t("overview.inProgress"),     sub: t("overview.currentlyActive")                          },
    { icon: CheckCircle2,  iconBg: "bg-accent-tint", iconColor: "text-accent-blue", circleBg: "bg-accent-tint", value: ov.completed,     label: t("overview.completed"),       sub: t("overview.completionRate", { pct: ov.totalAssigned > 0 ? Math.round(ov.completed / ov.totalAssigned * 100) : 0 }) },
    { icon: Award,         iconBg: "bg-accent-tint",  iconColor: "text-accent-blue",  circleBg: "bg-accent-tint",  value: ov.avgScore !== null ? `${ov.avgScore}%` : "—", label: t("overview.avgScore"), sub: t("overview.acrossAssessments") },
    { icon: AlertTriangle, iconBg: "bg-error/10",     iconColor: "text-error",     circleBg: "bg-error/10",     value: ov.failed,        label: t("overview.failed"),          sub: t("overview.needRetake")                               },
    { icon: Calendar,      iconBg: "bg-accent-tint",    iconColor: "text-accent-blue",    circleBg: "bg-accent-tint",    value: ov.nextDeadline ? (ov.nextDeadline.date ? dates.dayShort(ov.nextDeadline.date) : ov.nextDeadline.short) : "—", label: t("overview.nextDeadline"), sub: ov.nextDeadline ? ov.nextDeadline.courseName : t("overview.noDeadlines") },
  ];

  return (
    <Box className="space-y-5">

      <>
          {/* ── Overview ──
              One slim strip, not six tall tiles: the audit measured the first
              card starting below the fold at 1366x768 and on a phone. The
              figures are the same API overview; only the weight changed. */}
          <Box as="section" aria-label={t("overview.heading")} className="glass flex flex-wrap items-stretch divide-x divide-line overflow-hidden rounded-2xl rtl:divide-x-reverse">
            {overviewCards.map((c) => (
              <Box key={c.label} className="flex min-w-[9.5rem] flex-1 items-center gap-3 px-4 py-3">
                <Box className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", c.iconBg)}>
                  <c.icon aria-hidden className={cn("h-4 w-4", c.iconColor)} />
                </Box>
                <Box className="min-w-0">
                  <Text as="p" className="text-lg font-bold leading-none tabular-nums text-ink">{c.value}</Text>
                  <Text as="p" className="mt-1 truncate text-[11.5px] text-text-2" title={c.sub}>{c.label}</Text>
                </Box>
              </Box>
            ))}
          </Box>

          {/* ── Search + Filters ── */}
          <Box className="space-y-3 p-4 bg-paper-warm rounded-2xl border border-border">
            {/* Search bar */}
            <Box className="relative">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                type="text"
                placeholder={t("searchPlaceholder")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ps-9 pe-9 h-11 bg-white border-border rounded-xl text-sm placeholder:text-muted-foreground focus-visible:ring-navy"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label={t("clearSearch")}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </Box>

            {/* Filter row */}
            <Box className="flex items-center gap-3 flex-wrap">
              {/* Status filters */}
              <Box className="flex items-center gap-1.5 flex-wrap flex-1">
                <Text as="span" className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide me-1 shrink-0">
                  {t("statusLabel")}
                </Text>
                {STATUS_TABS.filter((tab) => tab.key === "all" || counts[tab.key] > 0).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatus(tab.key)}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border",
                      statusFilter === tab.key
                        ? "bg-navy text-white border-navy/20 shadow-sm"
                        : "bg-white border-border text-ink/70 hover:border-navy/20 hover:text-navy"
                    )}
                  >
                    {t(`tabs.${tab.labelKey}`)}
                    {tab.key !== "all" && counts[tab.key] !== undefined && (
                      <Text as="span" className={cn("ms-1.5 font-bold tabular-nums",
                        statusFilter === tab.key ? "opacity-80" : "text-muted-foreground"
                      )}>
                        {counts[tab.key]}
                      </Text>
                    )}
                  </button>
                ))}
              </Box>

            </Box>

            {/* Result count + clear */}
            <Box className="flex items-center justify-between">
              <Text as="p" className="text-xs text-muted-foreground">
                {t.rich("showing", {
                  shown: filtered.length,
                  total: courses.length,
                  b: (chunks) => <Text as="span" className="font-semibold text-foreground">{chunks}</Text>,
                })}
              </Text>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => { setStatus("all"); setSearch(""); }}
                  className="flex items-center gap-1 text-xs text-navy hover:text-navy font-semibold"
                >
                  <X className="h-3 w-3" />
                  {activeFilterCount > 1 ? t("clearFiltersCount", { count: activeFilterCount }) : t("clearFilters")}
                </button>
              )}
            </Box>
          </Box>

          {/* ── Course grid ── */}
          {filtered.length === 0 ? (
            <Card className="p-10 text-center border-dashed">
              <BookOpen className="h-8 w-8 mx-auto text-muted-foreground/30 mb-2" />
              <Text as="p" className="text-sm font-medium text-muted-foreground">{t("emptyTitle")}</Text>
              <Text as="p" className="text-xs text-muted-foreground/70 mt-1">{t("emptyHint")}</Text>
            </Card>
          ) : (
            <Box className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 min-[1300px]:grid-cols-4">
              {filtered.map((c) => <CourseCard key={c.enrollmentId} c={c} />)}
            </Box>
          )}
      </>
    </Box>
  );
}
