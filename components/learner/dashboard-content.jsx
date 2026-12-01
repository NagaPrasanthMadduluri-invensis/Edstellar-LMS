"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CheckCircle2, ArrowRight, Play, ClipboardList, ChevronRight,
  AlertTriangle, PartyPopper,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { UserAvatar } from "@/components/shared/user-avatar";
import { fetchDashboard } from "@/services/api/learner/learner-api";
import { DashboardUpcomingSessions } from "@/components/learner/dashboard-upcoming-sessions";
import { DashboardPendingSurveys } from "@/components/learner/dashboard-pending-surveys";
import { DashboardRecommended } from "@/components/learner/dashboard-recommended";
import { DashboardCohortPeers } from "@/components/learner/dashboard-cohort-peers";
import { DashboardQuickActions } from "@/components/learner/dashboard-quick-actions";
import { DashboardAchievements } from "@/components/learner/dashboard-achievements";
import { DashboardInProgress } from "@/components/learner/dashboard-in-progress";
import { DashboardAiInsights } from "@/components/learner/dashboard-ai-insights";
import { EngagementVsLearning } from "@/components/shared/engagement-vs-learning";
import { DashboardCommunity } from "@/components/learner/dashboard-community";

/**
 * The learner's Home (2026-12-01 refactor, owner request).
 *
 * The page used to be a stack of boxed rows: a hero with chips, a row of quick
 * action pills, an Achievements card with four stat tiles, five "at a glance"
 * tiles, a coach card, then grids of photo cards. Several of those repeated
 * the same numbers. It is now:
 *
 *   1. a slimmer greeting with ONE call to action (resume the last course);
 *   2. the attention strip (overdue, a fresh badge), only when there is one;
 *   3. Achievements: one frosted strip of six figures, at the top;
 *   4. two columns: the main column leads with the courses in progress, then
 *      the path, the hours chart, the cohort, community, surveys and
 *      recommendations; a narrow right column holds the compact quick
 *      actions, due dates, the hours goal, booked sessions and recent
 *      activity. On a phone the quick actions ride under the greeting as a
 *      scrolling row, and the right column follows the main one;
 *   5. the learning coach as a floating "Your coach" button, not a page row.
 *
 * Nothing on the page is new data: every figure is the same field the old
 * layout showed, from the same `GET /learner/dashboard` and the same
 * sub-fetches, so Home still agrees with each figure's own page.
 */

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  return "evening";
}

/** A `due_date` is a bare YYYY-MM-DD; build it from its parts (§10.3.1.15). */
function dueParts(iso, locale) {
  if (!iso) return null;
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  return {
    day: d,
    month: date.toLocaleDateString(locale === "en" ? "en-GB" : locale, { month: "short" }),
    full: date.toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "short", year: "numeric" }),
  };
}

const ACTIVITY_ICON = {
  lesson: Play,
  assessment: CheckCircle2,
  assignment: ClipboardList,
};

function DashboardSkeleton() {
  return (
    <Box className="space-y-6">
      <Skeleton className="h-44 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl" />
      <Box className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
        <Box className="space-y-4"><Skeleton className="h-64 rounded-2xl" /><Skeleton className="h-48 rounded-2xl" /></Box>
        <Box className="hidden space-y-4 lg:block"><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></Box>
      </Box>
    </Box>
  );
}

/** A right-column block: a quiet mono heading, an optional link, the body. */
function RailBlock({ title, href, linkLabel, children }) {
  return (
    <Box as="section" className="glass rounded-2xl p-4">
      <Box className="mb-3 flex items-center justify-between gap-2">
        <Text as="h2" className="font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-text-3">{title}</Text>
        {href && (
          <Link href={href} className="flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-accent-blue hover:underline">
            {linkLabel} <ChevronRight className="h-3 w-3 rtl:-scale-x-100" />
          </Link>
        )}
      </Box>
      {children}
    </Box>
  );
}

export function DashboardContent() {
  const t = useTranslations("dashboard.home");
  const tu = useTranslations("dashboard.units");
  const locale = useLocale();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [greet, setGreet] = useState("morning");

  useEffect(() => { setGreet(greeting()); }, []);

  useEffect(() => {
    if (!user) return;
    fetchDashboard().then(setData).catch((e) => setError(e.message));
  }, [user]);

  if (error) return (
    <Card className="p-8 text-center">
      <Text as="p" className="text-error text-sm">{error}</Text>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => window.location.reload()}>{t("retry")}</Button>
    </Card>
  );
  if (!data) return <DashboardSkeleton />;

  const {
    stats = {}, enrolled_courses = [], points = 0,
    rank = null, rank_of = 0, badges = 0,
    continue_learning, journey = { courses: [], completed: 0, total: 0 },
    upcoming_deadlines = [], recent_activity = [],
    latest_badge = null, overdue_items = [],
    cohort_leaderboard = null, learning_with_you = [],
    streak = 0, certificates = null, points_this_month = 0,
  } = data;

  const inProgressCount = stats.in_progress_courses ?? 0;
  const yetToStart = stats.yet_to_start ?? 0;
  const inProgressCourses = enrolled_courses.filter((c) => c.status === "in-progress");

  const hoursThisMonth = stats.hours_this_month ?? 0;
  const hoursGoal = stats.hours_goal ?? 10;
  const hoursGoalPct = Math.min(Math.round((hoursThisMonth / hoursGoal) * 100), 100);

  const firstName = user?.firstName || t("defaultName");
  const nextUp = continue_learning;
  const resumeHref = nextUp ? `/my-courses/${nextUp.course.public_id ?? nextUp.course.id}` : "/catalogue";
  const resumeLabel = nextUp ? t("resume", { name: nextUp.course.name }) : t("exploreCatalogue");
  const heroSubline =
    inProgressCount > 0
      ? t("subline.inProgress", { count: inProgressCount })
      : yetToStart > 0
        ? t("subline.assigned", { count: yetToStart })
        : t("subline.default");

  return (
    <Box className="space-y-6 pb-8">

      {/* ── Greeting: one sentence and one action. The themed panel and the
          cover photo stay; the stat chips moved into Achievements. ── */}
      <Box className="home-hero-panel relative overflow-hidden rounded-2xl">
        <Box aria-hidden className="home-hero-photo hidden md:block" style={{ backgroundImage: "url('/home-hero.jpg')" }} />
        <Box className="relative z-[2] flex min-h-[176px] w-full flex-col justify-center gap-3.5 p-6 text-white md:w-[55%] md:p-8">
          <Box className="flex items-center gap-3.5">
            <UserAvatar src={user?.avatar} name={user?.name} className="size-11 shrink-0 ring-2 ring-white/30" />
            <Box className="min-w-0">
              <Text as="p" className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/60">{t("welcomeBack")}</Text>
              <Text as="h1" className="text-[26px] font-semibold leading-[1.1] text-white md:text-[28px]">
                {t(`greeting.${greet}`, { name: firstName })}
              </Text>
            </Box>
          </Box>
          <Text as="p" className="text-[13px] leading-relaxed text-white/85">{heroSubline}</Text>
          <Link href={resumeHref} className="self-start">
            <Button className="gap-2 bg-accent-blue text-white hover:brightness-110">
              <Text as="span" className="max-w-[16rem] truncate text-inherit">{resumeLabel}</Text>
              <ArrowRight className="h-4 w-4 shrink-0 rtl:-scale-x-100" />
            </Button>
          </Link>
        </Box>
      </Box>

      {/* Phone: the quick actions sit here; on a wide screen they are in the
          right-hand column. */}
      <Box className="lg:hidden">
        <DashboardQuickActions variant="chips" />
      </Box>

      {/* ── Attention: overdue work and a fresh badge, only when present. ── */}
      {(overdue_items.length > 0 || latest_badge) && (
        <Box className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {overdue_items.length > 0 && (
            <Link
              href="/my-courses"
              className="flex items-center gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 transition-colors hover:bg-danger/15"
            >
              <AlertTriangle className="h-5 w-5 shrink-0 text-danger" />
              <Box className="min-w-0 flex-1">
                <Text as="p" className="text-sm font-bold text-ink">{t("overdue.title", { count: overdue_items.length })}</Text>
                <Text as="p" className="truncate text-xs text-text-2">
                  {overdue_items.slice(0, 2).map((o) => o.name).join(", ")}
                  {overdue_items.length > 2 ? ` ${t("overdue.more", { count: overdue_items.length - 2 })}` : ""}
                </Text>
              </Box>
              <Text as="span" className="shrink-0 text-xs font-bold text-danger">{t("overdue.review")}</Text>
            </Link>
          )}
          {latest_badge && (
            <Box className="flex items-center gap-3 rounded-xl border border-warning/35 bg-warning/10 px-4 py-3">
              <PartyPopper className="h-5 w-5 shrink-0 text-warning" />
              <Box className="min-w-0 flex-1">
                <Text as="p" className="text-sm font-bold text-ink">{t("badge.earned", { label: latest_badge.label })}</Text>
                <Text as="p" className="truncate text-xs text-text-2">{latest_badge.description || t("badge.fallback")}</Text>
              </Box>
              <Link href="/achievements" className="shrink-0">
                <Button size="sm" className="bg-navy text-paper hover:bg-navy-soft">{t("badge.view")}</Button>
              </Link>
            </Box>
          )}
        </Box>
      )}

      {/* ── Achievements, at the top. ── */}
      <DashboardAchievements
        points={points}
        pointsThisMonth={points_this_month}
        rank={rank}
        rankOf={rank_of}
        boardOn={cohort_leaderboard != null}
        badges={badges}
        streak={streak}
        certificates={certificates}
      />

      {/* ── Main column + narrow right column. ── */}
      <Box className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_17.5rem] xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Box className="min-w-0 space-y-6">
          <DashboardInProgress courses={inProgressCourses} featured={continue_learning} stats={stats} />

          {/* Learning journey: the assigned curriculum, in order. */}
          {journey.total > 0 && (
            <Box as="section" aria-labelledby="home-journey" className="space-y-3">
              <Box className="flex items-end justify-between gap-2">
                <Box>
                  <Text as="h2" id="home-journey" className="text-[17px] font-semibold text-ink">{t("journey.title")}</Text>
                  <Text as="p" className="mt-0.5 text-xs text-text-2">
                    {t("journey.completeOf", { completed: journey.completed, total: journey.total })}
                  </Text>
                </Box>
                <Link href="/my-courses" className="flex shrink-0 items-center gap-0.5 text-xs font-bold text-accent-blue hover:underline">
                  {t("journey.viewFull")} <ChevronRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                </Link>
              </Box>
              <Box as="ol" className="flex gap-2 overflow-x-auto pb-1">
                {journey.courses.map((c, i) => {
                  const done = c.status === "completed";
                  const isCurrent = c.status === "in-progress" && journey.courses.slice(0, i).every((x) => x.status === "completed");
                  return (
                    <Box as="li" key={c.course_id} className="min-w-[11rem] max-w-[14rem] flex-1">
                      <Link
                        href={`/my-courses/${c.course_public_id ?? c.course_id}`}
                        className={cn(
                          "flex h-full items-start gap-2.5 rounded-xl px-3 py-2.5 transition-colors",
                          isCurrent ? "bg-accent-tint ring-1 ring-accent-blue/30" : "bg-white/50 hover:bg-white/80",
                          c.status === "assigned" && "opacity-60",
                        )}
                      >
                        <Box
                          className={cn(
                            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold",
                            done ? "bg-success text-white" : isCurrent ? "bg-accent-blue text-white" : "bg-surface-3 text-text-2",
                          )}
                        >
                          {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
                        </Box>
                        <Box className="min-w-0">
                          <Text as="p" className="line-clamp-2 text-[12.5px] font-medium leading-snug text-ink">{c.name}</Text>
                          {isCurrent && <Text as="span" className="mt-0.5 block text-[10.5px] font-bold text-accent-blue">{t("journey.current")}</Text>}
                        </Box>
                      </Link>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          )}

          {/* Engagement hours vs learning hours, over time (§10.55). */}
          <EngagementVsLearning scope="learner" />

          {/* Learning with you + the cohort podium; nothing when empty. */}
          <DashboardCohortPeers cohort={cohort_leaderboard} peers={learning_with_you} />

          <DashboardCommunity />
          <DashboardPendingSurveys />

          {/* Recommended last: the only block about something not yet theirs. */}
          <DashboardRecommended />
        </Box>

        {/* ── Right column: compact, glanceable. ── */}
        <Box as="aside" className="min-w-0 space-y-4">
          <Box className="hidden lg:block">
            <DashboardQuickActions variant="rail" />
          </Box>

          {upcoming_deadlines.length > 0 && (
            <RailBlock title={t("upcoming.subtitle")} href="/my-courses" linkLabel={t("upcoming.viewAll")}>
              <Box as="ul" className="space-y-1">
                {upcoming_deadlines.map((d) => {
                  const due = dueParts(d.due_date, locale);
                  return (
                    <Box as="li" key={d.course_id}>
                      <Link
                        href={`/my-courses/${d.course_public_id ?? d.course_id}`}
                        className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-white/50"
                        title={due ? t("upcoming.due", { date: due.full }) : undefined}
                      >
                        <Box className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-lg bg-white/80 leading-none">
                          <Text as="span" className="font-mono text-[14px] font-extrabold text-ink">{due?.day ?? "?"}</Text>
                          <Text as="span" className="mt-0.5 text-[9px] font-bold uppercase text-text-3">{due?.month ?? ""}</Text>
                        </Box>
                        <Box className="min-w-0 flex-1">
                          <Text as="p" className="truncate text-[12.5px] font-medium text-ink">{d.name}</Text>
                          {typeof d.progress_percentage === "number" && (
                            <Text as="p" className="text-[10.5px] text-text-3">{d.progress_percentage}%</Text>
                          )}
                        </Box>
                      </Link>
                    </Box>
                  );
                })}
              </Box>
            </RailBlock>
          )}

          <RailBlock title={t("hoursGoal.title")} href="/progress" linkLabel={t("hoursGoal.details")}>
            <Box className="flex items-baseline gap-1">
              <Text as="span" className="font-mono text-[26px] font-extrabold leading-none text-ink">{tu("hours", { hours: hoursThisMonth })}</Text>
              <Text as="span" className="text-xs text-text-3">{t("hoursGoal.goal", { goal: hoursGoal })}</Text>
            </Box>
            <Box
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={hoursGoalPct}
              aria-label={t("hoursGoal.title")}
              className="mt-3 h-2 overflow-hidden rounded-full bg-surface-3"
            >
              <Box
                className={cn(
                  "h-full rounded-full transition-[width] duration-500",
                  hoursGoalPct >= 100 ? "bg-success" : hoursGoalPct >= 60 ? "bg-accent-blue" : "bg-danger",
                )}
                style={{ width: `${hoursGoalPct}%` }}
              />
            </Box>
            <Text as="p" className="mt-1.5 text-[11px] text-text-3">
              {new Date().toLocaleDateString(locale, { month: "long", year: "numeric" })} · {hoursGoalPct}%
            </Text>
          </RailBlock>

          <DashboardUpcomingSessions limit={3} />

          <RailBlock title={t("recent.title")}>
            {recent_activity.length === 0 ? (
              <Text as="p" className="text-xs text-text-3">{t("recent.empty")}</Text>
            ) : (
              <Box as="ol" className="relative space-y-3 ps-1">
                {recent_activity.map((act, i) => {
                  const Icon = ACTIVITY_ICON[act.type] || ACTIVITY_ICON.assignment;
                  return (
                    <Box as="li" key={i} className="flex items-start gap-2.5">
                      <Box className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-tint">
                        <Icon className="h-3 w-3 text-accent-blue" />
                      </Box>
                      <Box className="min-w-0 flex-1">
                        <Text as="p" className="line-clamp-2 text-[12px] font-medium leading-snug text-ink">{act.title}</Text>
                        <Text as="p" className="mt-0.5 text-[10.5px] text-text-3">{act.time_label}</Text>
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}
          </RailBlock>
        </Box>
      </Box>

      {/* The learning coach: a floating "Your coach" button. Renders nothing
          when AI is off for the deployment (§10.54). */}
      <DashboardAiInsights variant="floating" />
    </Box>
  );
}
