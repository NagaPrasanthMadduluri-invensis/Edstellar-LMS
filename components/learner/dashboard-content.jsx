"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { courseState } from "@/lib/course-state";
import { useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CheckCircle2, Play, ClipboardList, ChevronRight,
  AlertTriangle, PartyPopper,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { toDate, formatDay } from "@/lib/dates";
import { showPopup } from "@/lib/popup-notifications";
import { useAuth } from "@/hooks/use-auth";
import { UserAvatar } from "@/components/shared/user-avatar";
import { fetchDashboard } from "@/services/api/learner/learner-api";
import { DashboardUpcomingSessions } from "@/components/learner/dashboard-upcoming-sessions";
import { DashboardPendingSurveys } from "@/components/learner/dashboard-pending-surveys";
import { DashboardRecommended } from "@/components/learner/dashboard-recommended";
import { DashboardCohortPeers } from "@/components/learner/dashboard-cohort-peers";
import { DashboardQuickActions } from "@/components/learner/dashboard-quick-actions";
import { DashboardAchievements } from "@/components/learner/dashboard-achievements";
import { AchievementCelebration } from "@/components/learner/achievement-celebration";
import { DashboardInProgress } from "@/components/learner/dashboard-in-progress";
import { DashboardDoNow } from "@/components/learner/dashboard-do-now";
import { DashboardMonth } from "@/components/learner/dashboard-month";
import { DashboardAiInsights } from "@/components/learner/dashboard-ai-insights";
import { DashboardCommunity } from "@/components/learner/dashboard-community";

/**
 * The learner's Home (2026-12-01, rebuilt twice the same day on the owner's
 * word; the second pass follows the ui-ux-pro-max skill: product "LMS",
 * style "Bento Box Grid", charts "Performance vs Target" and "Waffle").
 *
 *   1. an open greeting header (no box, no photo banner);
 *   2. the attention strip (overdue, a fresh badge), only when there is one;
 *   3. Achievements: six small bento tiles, each its own palette colour;
 *   4. two columns of bento tiles. Main: "Continue learning" as the page's one
 *      big tile (themed gradient, course cover, progress ring, Continue), the
 *      other courses in progress as small ring tiles, then the path, the
 *      hours chart, the cohort, community, surveys and recommendations.
 *      Right: quick actions as five icon tiles, This month (a bullet gauge
 *      against the goal plus the pace), Your learning (a waffle, one square
 *      per assigned course), Due soon as a timeline ("in 3 days"), booked
 *      sessions and recent activity. On a phone the quick actions ride under
 *      the greeting as chips and the right column follows the main one;
 *   5. the learning coach as a floating "Your coach" button, top-right.
 *
 * Tiles rise in on load with a short stagger (`.home-rise`, transform and
 * opacity only, off under reduced motion). Nothing on the page is new data:
 * every figure is a field the API already sends; the pace is arithmetic on
 * this month's hours, labelled "on pace", never a promise.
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
  const date = toDate(iso);
  if (!date) return null;
  return {
    day: date.getDate(),
    month: new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale, { month: "short" }).format(date),
    full: formatDay(date, locale),
  };
}

/** Whole days from today (local) to a bare YYYY-MM-DD; negative = past. */
function daysUntil(iso) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

/** "in 3 days", "tomorrow", "2 days ago", in the page's language. */
function relDays(days, locale) {
  try {
    return new Intl.RelativeTimeFormat(locale === "en" ? "en-GB" : locale, { numeric: "auto" }).format(days, "day");
  } catch {
    return `${days}d`;
  }
}

const ACTIVITY_ICON = {
  lesson: Play,
  assessment: CheckCircle2,
  assignment: ClipboardList,
};

/**
 * The overdue strip, as a popup (2026-12-02): the same title, course names and
 * "Review" link, red, shown once per browser session so it informs without
 * nagging on every visit. The server's once-only course_overdue notification
 * pops up through the bell as well.
 */
function OverduePopup({ items }) {
  const t = useTranslations("dashboard.home");
  useEffect(() => {
    let shown = false;
    try { shown = window.sessionStorage.getItem("lms_overdue_popup") === "1"; } catch { /* private mode */ }
    if (shown) return;
    try { window.sessionStorage.setItem("lms_overdue_popup", "1"); } catch { /* private mode */ }
    showPopup({
      tone: "alert",
      title: t("overdue.title", { count: items.length }),
      body: items.slice(0, 2).map((o) => o.name).join(", ")
        + (items.length > 2 ? ` ${t("overdue.more", { count: items.length - 2 })}` : ""),
      href: "/my-courses",
      cta: t("overdue.review"),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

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
    <Box as="section" className="home-rise rounded-[20px] border border-white/70 bg-white/75 p-4 shadow-[0_6px_20px_-14px_rgba(30,45,64,0.4)] backdrop-blur" style={{ "--i": 4 }}>
      <Box className="mb-3 flex items-center justify-between gap-2">
        <Text as="h2" className="text-[15px] font-semibold leading-snug text-ink">{title}</Text>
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
  const tState = useTranslations("courses.state");
  // Lessons done, assessment untried (lib/course-state.js): not done yet,
  // so it never reads as a bare "100%" (audit X2).
  const assessmentDue = (c) => courseState({ status: c.status, progress: c.progress_percentage }).assessmentDue;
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

  const firstName = user?.firstName || t("defaultName");
  const heroSubline =
    inProgressCount > 0
      ? t("subline.inProgress", { count: inProgressCount })
      : yetToStart > 0
        ? t("subline.assigned", { count: yetToStart })
        : t("subline.default");

  return (
    <Box className="space-y-6 pb-8">

      {/* ── Greeting: an open typographic header, not a box. The big resume
          tile right below is the call to action, so the greeting does not
          repeat it (bento restyle, 2026-12-01). ── */}
      <Box as="header" className="home-rise flex flex-wrap items-center gap-4" style={{ "--i": 0 }}>
        <UserAvatar src={user?.avatar} name={user?.name} className="size-14 shrink-0 ring-4 ring-white/80 shadow-md" />
        <Box className="min-w-0 flex-1">
          <Text as="p" className="font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-text-3">{t("welcomeBack")}</Text>
          <Text as="h1" className="text-[28px] font-semibold leading-[1.1] tracking-tight text-ink md:text-[32px]">
            {t(`greeting.${greet}`, { name: firstName })}
          </Text>
          <Text as="p" className="mt-1 text-[13.5px] text-text-2">{heroSubline}</Text>
        </Box>
      </Box>

      {/* Phone: the quick actions sit here; on a wide screen they are in the
          right-hand column. */}
      <Box className="lg:hidden">
        <DashboardQuickActions variant="chips" />
      </Box>

      {/* Overdue work is no longer a static strip: the SAME message comes as a
          red popup at the top centre, once per browser session (owner,
          2026-12-02). The new-badge strip stays here. */}
      {overdue_items.length > 0 && <OverduePopup items={overdue_items} />}

      {latest_badge && (
        <Box className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

      {/* ── Do now: overdue and due-this-week work, before anything else
          (learner audit 2026-12-02). ── */}
      <DashboardDoNow courses={enrolled_courses} />

      {/* ── Achievements, at the top. A new achievement is celebrated by
          flying here (achievement-celebration.jsx). ── */}
      <AchievementCelebration />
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
                          {!isCurrent && assessmentDue(c) && <Text as="span" className="mt-0.5 block text-[10.5px] font-bold text-accent-blue">{tState("assessmentToTake")}</Text>}
                        </Box>
                      </Link>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          )}

          {/* The active-time vs learning-time chart moved to My Progress
              (audit D8): Home answers "what next", not "how did I spend it". */}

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

          <DashboardMonth hours={hoursThisMonth} goal={hoursGoal} stats={stats} />

          {upcoming_deadlines.length > 0 && (
            <RailBlock title={t("upcoming.subtitle")} href="/my-courses" linkLabel={t("upcoming.viewAll")}>
              {/* A timeline: each due date a dot on one line, its urgency in
                  the dot AND in words ("in 3 days"), never colour alone. */}
              <Box as="ol" className="relative ms-1.5 space-y-3 border-s-2 border-line/80 ps-4">
                {upcoming_deadlines.map((d) => {
                  const due = dueParts(d.due_date, locale);
                  const days = daysUntil(d.due_date);
                  const dot = days == null ? "bg-line-strong" : days < 0 ? "bg-danger" : days <= 3 ? "bg-danger" : days <= 7 ? "bg-warning" : "bg-success";
                  return (
                    <Box as="li" key={d.course_id} className="relative">
                      <Box aria-hidden className={cn("absolute -start-[23px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white", dot)} />
                      <Link
                        href={`/my-courses/${d.course_public_id ?? d.course_id}`}
                        className="block rounded-lg transition-colors hover:text-accent-blue"
                        title={due ? t("upcoming.due", { date: due.full }) : undefined}
                      >
                        <Text as="p" className="truncate text-[12.5px] font-semibold text-ink">{d.name}</Text>
                        <Text as="p" className="text-[11px] text-text-2">
                          {days == null ? "" : relDays(days, locale)}
                          {due ? ` · ${due.day} ${due.month}` : ""}
                          {assessmentDue(d)
                            ? ` · ${tState("assessmentToTake")}`
                            : typeof d.progress_percentage === "number" ? ` · ${d.progress_percentage}%` : ""}
                        </Text>
                      </Link>
                    </Box>
                  );
                })}
              </Box>
            </RailBlock>
          )}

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
