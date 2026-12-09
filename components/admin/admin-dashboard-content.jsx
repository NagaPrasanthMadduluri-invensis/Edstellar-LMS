"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Award, BookMarked, CheckCircle2, ChevronRight, Clock, FileText,
  ArrowRight, Percent, Send, TrendingUp, Users, UserCheck, UserPlus, AlertTriangle,
  RotateCcw, XCircle, CalendarCheck,
} from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";

import Box from "@/components/ui/box";
import { Button } from "@/components/ui/button";
import Text from "@/components/ui/text";
import { Skeleton } from "@/components/ui/skeleton";
import { InsightPanel } from "@/components/admin/insights/insight-panel";
import { KpiStrip, StatTile } from "@/components/admin/insights/kpi-strip";
import { AdminDashboardAiInsights } from "@/components/admin/dashboard-ai-insights";
import { EngagementVsLearning } from "@/components/shared/engagement-vs-learning";
import { MoreTimeRequestsPanel } from "@/components/admin/more-time-requests";
import {
  fetchActionRequired,
  fetchAdminDashboard,
  fetchRecentActivity,
  nudgeLearner,
} from "@/services/api/admin/admin-api";
import { BRAND, HAIRLINE, metricTone, NEUTRAL_TONE } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/hooks/use-permissions";
import { APP_TIME_ZONE, toInstant } from "@/lib/dates";

const STATUS_COLOR = {
  Completed: BRAND.success,
  "In Progress": BRAND.accent,
  "Not Started": BRAND.text3,
  Failed: BRAND.danger,
};

/** Activity group → the icon and tint the feed marks a row with. */
const ACTIVITY_LOOK = {
  users: { icon: UserPlus, tone: "tile-accent" },
  content: { icon: FileText, tone: "tile-success" },
  assign: { icon: Send, tone: "tile-warning" },
  sessions: { icon: CalendarCheck, tone: "tile-accent" },
  recognition: { icon: Award, tone: "tile-rust" },
};

/** Action kind → the icon beside the row. The label already says the rest. */
const ACTION_LOOK = {
  "not-started": { icon: AlertTriangle, tone: "tile-warning" },
  stalled: { icon: RotateCcw, tone: "tile-accent" },
  failed: { icon: XCircle, tone: "chip-error" },
};

function Panel({ title, subtitle, action, children, className }) {
  return (
    <Box className={cn("border border-line glass", className)}>
      <Box className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <Box>
          <Text as="h3" className="text-[13px] font-bold text-ink">{title}</Text>
          {subtitle && (
            <Text as="p" className="mt-0.5 text-[11px] text-text-3">{subtitle}</Text>
          )}
        </Box>
        {action}
      </Box>
      {children}
    </Box>
  );
}

function DashboardSkeleton() {
  return (
    <Box className="space-y-4">
      <Skeleton className="h-[86px] w-full" />
      <Skeleton className="h-[150px] w-full" />
      <Box className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-[320px]" />
        <Skeleton className="h-[320px]" />
      </Box>
      <Skeleton className="h-[260px] w-full" />
    </Box>
  );
}

/**
 * The one period-scoped figure on this page. All four arrive together from
 * the same per-learner sum the month always came from (§10.4), so switching
 * costs no request and cannot switch which definition of an hour is in play.
 */
const HOURS_PERIODS = [
  { key: "weekly", noun: "hoursWeek" },
  { key: "monthly", noun: "hoursMonth" },
  { key: "quarterly", noun: "hoursQuarter" },
  { key: "yearly", noun: "hoursYear" },
];

export function AdminDashboardContent() {
  const t = useTranslations("adminInsights.dashboard");
  const locale = useLocale();
  const { can } = usePermissions();
  // Analytics, the AI briefing and the engagement trend are all view_reports.
  const canReports = can("view_reports");
  const [data, setData] = useState(null);
  const [hoursPeriod, setHoursPeriod] = useState("monthly");
  const [actions, setActions] = useState(null);
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState(null);
  // Per-row nudge state, keyed `${user_id}:${course_id}`: "sending" | "done" | "error".
  const [nudges, setNudges] = useState({});

  const sendNudge = async (userId, courseId) => {
    const key = `${userId}:${courseId}`;
    setNudges((n) => ({ ...n, [key]: "sending" }));
    try {
      await nudgeLearner({ userId, courseId });
      setNudges((n) => ({ ...n, [key]: "done" }));
    } catch {
      setNudges((n) => ({ ...n, [key]: "error" }));
    }
  };

  useEffect(() => {
    let alive = true;
    fetchAdminDashboard()
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message || t("loadError")));

    // The two panels below the fold load independently, so the KPI strip is
    // never waiting on the slowest query on the page. Each fails to an empty
    // array rather than taking the whole dashboard down with it.
    fetchActionRequired()
      .then((d) => alive && setActions(d.items ?? []))
      .catch(() => alive && setActions([]));
    fetchRecentActivity({ limit: 8 })
      .then((d) => alive && setActivity(d.activity ?? []))
      .catch(() => alive && setActivity([]));

    return () => { alive = false; };
  }, []);

  if (error) {
    return (
      <Box className="border border-line px-4 py-10 text-center">
        <Text as="p" className="text-sm text-danger">{error}</Text>
      </Box>
    );
  }
  if (!data) return <DashboardSkeleton />;

  const h = data.headline ?? {};
  const e = data.engagement ?? {};
  const statusData = (data.statusBreakdown ?? []).filter((s) => s.value > 0);
  const depts = data.deptCompletion ?? [];

  /* WHICH FIGURES CARRY A VERDICT, and which deliberately do not.
     A learner count and an in-progress count have no good direction —
     colouring them would spend the reader's attention on something that is
     not asking for it, and make the two that ARE asking harder to find. */
  const activePct = h.totalLearners ? Math.round((h.activeLearners / h.totalLearners) * 100) : null;
  const kpis = [
    { label: t("kpi.totalLearners"), value: h.totalLearners ?? 0, icon: Users, tone: NEUTRAL_TONE },
    {
      label: t("kpi.active"), value: h.activeLearners ?? 0, icon: UserCheck,
      hint: activePct !== null ? t("kpi.activeHint", { pct: activePct }) : undefined,
      tone: metricTone(activePct, { good: 80, warn: 60 }),
    },
    {
      label: t("kpi.completion"), value: `${h.completionRate ?? 0}%`, icon: Percent,
      tone: metricTone(h.completionRate),
    },
    { label: t("kpi.inProgress"), value: h.inProgress ?? 0, icon: TrendingUp, tone: NEUTRAL_TONE },
    {
      label: t("kpi.overdue"), value: h.overdue ?? 0, icon: Clock,
      hint: (h.overdue ?? 0) > 0 ? t("kpi.needsAttention") : t("kpi.nothingOverdue"),
      /* Zero overdue is genuinely GOOD and says so in green. A red zero is
         the false alarm §10.3.1.8 warns about, and it is the reason this
         tile was a flat rust before — it could not tell the two apart. */
      tone: metricTone(h.overdue ?? 0, { lowerIsBetter: true, warnAbove: 5 }),
    },
  ];

  return (
    <Box className="space-y-4">
      <KpiStrip items={kpis} />

      <InsightPanel
        insights={data.insights}
        subtitle={t("insightsSubtitle")}
        /* The dashboard says what is true NOW; Analytics says how it got
           there (BACKEND_STRUCTURE §10.12). A reader who has just been told
           something is wrong wants the trend behind it, and until now had to
           find it in the sidebar. */
        action={canReports ? (
          <Link href="/admin/analytics" className="shrink-0">
            <Button
              size="sm"
              className="h-8 cursor-pointer gap-1.5 bg-navy px-3.5 text-xs text-white hover:bg-navy-soft"
            >
              {t("seeFullAnalytics")}<ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        ) : undefined}
      />

      {/* AI briefing — real, model-backed org synthesis. Sits under the
          deterministic Key Insights; renders nothing when the feature is off
          for the deployment (§10.54). */}
      {canReports && <AdminDashboardAiInsights />}

      {/* Engagement hours vs learning hours across the org, over time (§10.55). */}
      {canReports && <EngagementVsLearning scope="admin" />}

      <Box className="grid gap-4 lg:grid-cols-2">
        <Panel title={t("completionStatus.title")} subtitle={t("completionStatus.subtitle")}>
          <Box className="grid items-center gap-4 p-4 sm:grid-cols-[180px_1fr]">
            <Box className="h-[180px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="status"
                    innerRadius={52}
                    outerRadius={80}
                    paddingAngle={1}
                    stroke="none"
                  >
                    {statusData.map((s) => (
                      <Cell key={s.status} fill={STATUS_COLOR[s.status] ?? BRAND.navy} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      background: BRAND.surface,
                      border: `1px solid ${BRAND.line}`,
                      borderRadius: 0,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </Box>

            <Box className="space-y-2.5">
              {(data.statusBreakdown ?? []).map((s) => {
                const total = (data.statusBreakdown ?? []).reduce((a, x) => a + x.value, 0);
                const pct = total ? Math.round((s.value / total) * 100) : 0;
                return (
                  <Box key={s.status}>
                    <Box className="flex items-baseline justify-between gap-2">
                      <Text as="span" className="text-[12.5px] text-ink">{t.has(`status.${s.status}`) ? t(`status.${s.status}`) : s.status}</Text>
                      <Text as="span" className="text-[12.5px] text-text-2">
                        <Text as="span" className="font-bold text-ink">{s.value}</Text>{" "}
                        ({pct}%)
                      </Text>
                    </Box>
                    {/* A track that is always full width with a fill inside it:
                        a bare bar would make 0% invisible rather than empty. */}
                    <Box className="mt-1 h-1.5 w-full bg-surface-3">
                      <Box
                        className="h-full"
                        style={{
                          width: `${pct}%`,
                          background: STATUS_COLOR[s.status] ?? BRAND.navy,
                        }}
                      />
                    </Box>
                  </Box>
                );
              })}
            </Box>
          </Box>
        </Panel>

        <Panel
          title={t("snapshot.title")}
          subtitle={t("snapshot.subtitle")}
          /* ONE tile here is period-scoped and the rest are all-time, so
             the control sits on the panel and its effect is named on the
             tile it moves. A selector over figures it cannot change would
             be the control that lies (§10.3.1.2). */
          action={
            <Box className="flex border border-line">
              {HOURS_PERIODS.map((p) => (
                <Button
                  key={p.key}
                  variant="ghost" size="sm"
                  onClick={() => setHoursPeriod(p.key)}
                  className={cn(
                    "h-6 cursor-pointer px-2 text-[10px] font-medium",
                    hoursPeriod === p.key ? "bg-navy text-white hover:bg-navy" : "hover:bg-surface-2",
                  )}
                >
                  {t(`period.${p.key}`)}
                </Button>
              ))}
            </Box>
          }
        >
          <Box className="grid grid-cols-2 gap-2.5 p-4">
            {/* Two of these six are scored and four are scale. Only the
                scored ones take a verdict colour. */}
            <StatTile label={t("snapshot.avgScore")} value={`${e.avgScore ?? 0}%`} hint={t("snapshot.orgAverage")} icon={Percent}
              tone={metricTone(e.avgScore)} />
            <StatTile label={t("snapshot.passRate")} value={`${e.passRate ?? 0}%`} hint={t("snapshot.ofAssessed")} icon={CheckCircle2}
              tone={metricTone(e.passRate)} />
            {/* An hours figure has no target to be judged against, so any
                positive number stays neutral — but ZERO is unambiguous and
                was rendering in the same blue as a healthy one. */}
            <StatTile label={t("snapshot.totalHours")} value={t("hoursUnit", { n: e.totalHours ?? 0 })} hint={t("snapshot.allTimeOrg")} icon={Clock}
              tone={metricTone(e.totalHours, { zeroIsBad: true })} />
            <StatTile label={t("snapshot.avgHours")} value={t("hoursUnit", { n: e.avgHoursPerLearner ?? 0 })} hint={t("snapshot.allTime")} icon={TrendingUp}
              tone={metricTone(e.avgHoursPerLearner, { zeroIsBad: true })} />
            <StatTile
              label={t(`snapshot.${HOURS_PERIODS.find((p) => p.key === hoursPeriod).noun}`)}
              value={t("hoursUnit", { n: e.hoursByPeriod?.[hoursPeriod] ?? e.hoursThisMonth ?? 0 })}
              hint={t("snapshot.orgWide")}
              icon={Clock}
              /* The tile most likely to read zero, and the one where zero
                 matters most: nobody has learned anything this period. */
              tone={metricTone(e.hoursByPeriod?.[hoursPeriod] ?? e.hoursThisMonth, { zeroIsBad: true })}
            />
            <StatTile label={t("snapshot.certificates")} value={e.certificatesIssued ?? 0} hint={t("snapshot.allTime")} icon={Award} />
          </Box>
        </Panel>
      </Box>

      <Panel
        title={t("departments.title")}
        subtitle={t("departments.subtitle")}
        action={
          <Link
            href="/admin/departments"
            className="flex items-center gap-1 text-[12px] font-semibold text-accent-blue hover:underline"
          >
            {t("departments.viewAll")} <ChevronRight className="size-3.5" />
          </Link>
        }
      >
        {/* Borders on the cells, not a `gap-px` over a coloured container: a
            short final row would otherwise leave the container's grey showing
            through where the missing cells would have been. */}
        <Box className="grid border-b border-line sm:grid-cols-2 xl:grid-cols-4">
          {depts.map((d) => {
            /* The whole point of this grid is spotting the department that
               is behind. One accent blue across all of them made that a
               reading exercise rather than a glance. */
            const tone = metricTone(d.pct);
            return (
            <Box key={d.dept} className="border-b border-r border-line px-4 py-3 last:border-r-0">
              <Text as="p" className="text-[12.5px] font-semibold text-ink">{d.dept}</Text>
              <Text as="p" className={cn("mt-1 text-2xl font-bold leading-none", tone.text)}>
                {d.pct}%
              </Text>
              <Text as="p" className="mt-1 text-[11px] text-text-3">
                {t("departments.completed", { completed: d.completed, total: d.total })}
              </Text>
              <Box className="mt-2 h-1.5 w-full bg-surface-3">
                <Box className={cn("h-full", tone.bar)} style={{ width: `${d.pct}%` }} />
              </Box>
              <Box className="mt-1.5 flex justify-between text-[10.5px] text-text-3">
                <Text as="span">{t("departments.inProgress", { n: d.in_progress })}</Text>
                <Text as="span">{t("departments.learning", { n: d.hours_learning })}</Text>
              </Box>
            </Box>
          );})}
        </Box>

        {depts.length > 0 && (
          <Box className="h-[220px] p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depts} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} vertical={false} />
                <XAxis dataKey="dept" tick={{ fontSize: 11, fill: BRAND.text2 }} tickLine={false} axisLine={{ stroke: HAIRLINE }} />
                <YAxis tick={{ fontSize: 11, fill: BRAND.text2 }} tickLine={false} axisLine={false} unit="%" />
                <Tooltip
                  cursor={{ fill: BRAND.surface2 }}
                  contentStyle={{ background: BRAND.surface, border: `1px solid ${BRAND.line}`, borderRadius: 0, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="pct" name={t("departments.completedPct")} fill={BRAND.accent} maxBarSize={38} />
                <Bar dataKey="in_progress_pct" name={t("departments.inProgressPct")} fill={BRAND.navy} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        )}
      </Panel>

      {/* More time requests (0098): renders nothing unless some are waiting. */}
      <MoreTimeRequestsPanel />

      <Box className="grid gap-4 lg:grid-cols-2">
        <Panel
          title={t("actions.title")}
          subtitle={actions ? t("actions.subtitle", { count: actions.length }) : t("loading")}
          /* The one panel on the page whose whole reason to exist is that
             somebody has to do something. The count is stated in its own
             colour so the panel announces itself from across the page —
             and goes green at zero rather than red, because "nothing needs
             attention" is the good outcome, not a missing number. */
          action={actions ? (
            <Text
              as="span"
              className={cn(
                "px-2 py-0.5 text-[11px] font-bold",
                metricTone(actions.length, { lowerIsBetter: true, warnAbove: 3 }).key === "good"
                  ? "chip-complete"
                  : metricTone(actions.length, { lowerIsBetter: true, warnAbove: 3 }).key === "warn"
                    ? "chip-warning"
                    : "chip-error",
              )}
            >
              {actions.length}
            </Text>
          ) : null}
        >
          {!actions ? (
            <Box className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
            </Box>
          ) : actions.length === 0 ? (
            <Box className="px-4 py-10 text-center">
              <CheckCircle2 className="mx-auto mb-2 size-7 text-success" />
              <Text as="p" className="text-[12.5px] text-text-2">
                {t("actions.empty")}
              </Text>
            </Box>
          ) : (
            <Box className="max-h-[420px] divide-y divide-line overflow-y-auto">
              {actions.map((a, i) => {
                const look = ACTION_LOOK[a.kind] ?? ACTION_LOOK["not-started"];
                const Icon = look.icon;
                return (
                  <Box key={`${a.user_id}-${a.course_id}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
                    <Box className={cn("flex size-7 shrink-0 items-center justify-center", look.tone)}>
                      <Icon className="size-3.5" />
                    </Box>
                    <Box className="min-w-0 flex-1">
                      <Text as="p" className="truncate text-[12.5px] font-semibold text-ink">
                        {a.name}
                      </Text>
                      <Text as="p" className="truncate text-[11px] text-text-3">
                        {a.department ? `${a.department} · ` : ""}{a.course_name}
                      </Text>
                      <Text as="p" className="truncate text-[11px] text-text-2">{a.reason}</Text>
                    </Box>
                    {/* A working Nudge button now that email transport exists
                        (§10.30): it sends the learner a reminder to finish this
                        course, by bell and inbox. "Nudged" and disabled once it
                        lands, so an admin does not prod the same person twice. */}
                    {(() => {
                      const key = `${a.user_id}:${a.course_id}`;
                      const state = nudges[key];
                      return (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={state === "sending" || state === "done"}
                          onClick={() => sendNudge(a.user_id, a.course_id)}
                          className="h-7 shrink-0 gap-1.5 px-2.5 text-[11px]"
                          title={t("actions.nudgeTitle", { name: a.name, course: a.course_name })}
                        >
                          {state === "done" ? (
                            <>
                              <CheckCircle2 className="size-3.5 text-success" />
                              {t("actions.nudged")}
                            </>
                          ) : state === "sending" ? (
                            t("actions.sending")
                          ) : state === "error" ? (
                            t("actions.retry")
                          ) : (
                            <>
                              <Send className="size-3.5" />
                              {t("actions.nudge")}
                            </>
                          )}
                        </Button>
                      );
                    })()}
                  </Box>
                );
              })}
            </Box>
          )}
        </Panel>

        <Panel title={t("activity.title")} subtitle={t("activity.subtitle")}>
          {!activity ? (
            <Box className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12" />)}
            </Box>
          ) : activity.length === 0 ? (
            <Box className="px-4 py-10 text-center">
              <Text as="p" className="text-[12.5px] text-text-3">
                {t("activity.empty")}
              </Text>
            </Box>
          ) : (
            <Box className="divide-y divide-line">
              {activity.map((a) => {
                const look = ACTIVITY_LOOK[a.group] ?? ACTIVITY_LOOK.content;
                const Icon = look.icon;
                return (
                  <Box key={a.id} className="flex items-start gap-3 px-4 py-2.5">
                    <Box className={cn("flex size-7 shrink-0 items-center justify-center", look.tone)}>
                      <Icon className="size-3.5" />
                    </Box>
                    <Box className="min-w-0 flex-1">
                      <Text as="p" className="text-[12.5px] font-semibold text-ink">{a.title}</Text>
                      {a.detail && (
                        <Text as="p" className="truncate text-[11px] text-text-2">{a.detail}</Text>
                      )}
                      <Text as="p" className="text-[11px] text-text-3">
                        {a.actor_name} · {formatWhen(a.created_at, locale)}
                      </Text>
                    </Box>
                    <Text
                      as="span"
                      className="shrink-0 font-mono text-[9.5px] uppercase tracking-[0.12em] text-text-3"
                    >
                      {t.has(`activity.group.${a.group}`) ? t(`activity.group.${a.group}`) : a.group}
                    </Text>
                  </Box>
                );
              })}
            </Box>
          )}
        </Panel>
      </Box>
    </Box>
  );
}

/** `28 Apr 2026, 09:14` — the reference's format, in the user's locale. */
function formatWhen(iso, locale) {
  if (!iso) return "—";
  const d = toInstant(iso);
  if (!d) return "—";
  return d.toLocaleString(locale, {
    timeZone: APP_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
