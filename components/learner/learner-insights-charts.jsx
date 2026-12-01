"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Award,
  BarChart3,
  BookOpen,
  GraduationCap,
  Layers,
  Target,
  Trophy,
} from "lucide-react";
import {
  Bar,
  BarChart,
  Cell,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card } from "@/components/ui/card";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { BRAND, HAIRLINE, SEQUENTIAL, STATUS_RAMP } from "@/lib/brand";
import { fetchLearnerCharts } from "@/services/api/learner/ai-insights-api";

/**
 * The learner's AI Insights CHARTS — a lot of graphs, many types, over the
 * learner's own real figures (owner request 2026-11-19). These are NOT model
 * output: every number is reused server-side from the canonical services
 * (competencies, My Courses, the leaderboard, badges — BACKEND_STRUCTURE §10.54),
 * so a chart cannot disagree with the screen that shows the same figure, and the
 * section shows whether or not the AI model is enabled.
 *
 * Each card says in one line exactly WHAT it is showing (§10.3.1.41), under a
 * header that marks the whole section as real data the AI reasons about — not AI
 * prose.
 */

const TITLE_CASE = (s) =>
  String(s || "").replace(/\b\w/g, (c) => c.toUpperCase());

const COURSE_STATUS_KEYS = {
  completed: "completed",
  "in progress": "inProgress",
  "in-progress": "inProgress",
  "not started": "notStarted",
  "not-started": "notStarted",
  failed: "failed",
};

const TOOLTIP_STYLE = { fontSize: 12, borderRadius: 8, border: `1px solid ${HAIRLINE}` };

/** A compact real-data figure tile for the strip at the top. */
function StatTile({ icon: Icon, label, value, sub, tone = "accent" }) {
  const tile =
    tone === "success"
      ? "tile-success"
      : tone === "warning"
        ? "tile-warning"
        : tone === "rust"
          ? "tile-rust"
          : "tile-accent";
  return (
    <Box className="rounded-lg border border-line bg-surface-2 p-3">
      <Box className="flex items-center gap-2">
        <Box className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${tile}`}>
          <Icon className="h-3.5 w-3.5" />
        </Box>
        <Text as="p" className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-text-3">
          {label}
        </Text>
      </Box>
      <Text as="p" className="mt-1.5 font-mono text-2xl font-extrabold leading-none text-ink">
        {value}
      </Text>
      {sub && <Text as="p" className="mt-1 text-[11px] text-text-3">{sub}</Text>}
    </Box>
  );
}

/** A chart card: heading + one-line description of what it shows, then the chart. */
function ChartCard({ icon: Icon, title, description, children, empty, isEmpty }) {
  return (
    <Card className="gap-0 p-5">
      <Box className="mb-1 flex items-center gap-2">
        <Icon className="h-4 w-4 text-accent-blue" />
        <Text as="h3" className="text-base font-semibold">{title}</Text>
      </Box>
      <Text as="p" className="mb-3 text-xs text-text-2">{description}</Text>
      {isEmpty ? (
        <Text as="p" className="py-6 text-center text-sm text-muted-foreground">{empty}</Text>
      ) : (
        children
      )}
    </Card>
  );
}

export function LearnerInsightsCharts() {
  const t = useTranslations("dashboard.charts");
  const tSkills = useTranslations("dashboard.skills.level");
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchLearnerCharts()
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, []);

  if (failed) return null;
  if (!data) return <Box className="h-72 animate-pulse rounded-xl bg-surface-2" />;

  const totals = data.totals ?? {};
  const points = data.points ?? {};
  const badges = data.badges ?? { earned: 0, total: 0, byTier: [], recent: [] };

  const skillRadar = Array.isArray(data.skillRadar) ? data.skillRadar : [];
  const skillDomains = Array.isArray(data.skillDomains) ? data.skillDomains : [];
  const competencyLevels = (Array.isArray(data.competencyLevels) ? data.competencyLevels : [])
    .map((l) => ({
      level: ["beginner", "intermediate", "advanced"].includes(String(l.level).toLowerCase())
        ? tSkills(String(l.level).toLowerCase())
        : TITLE_CASE(l.level),
      count: l.count,
    }));
  const courseStatus = (Array.isArray(data.courseStatus) ? data.courseStatus : [])
    .filter((s) => s.value > 0)
    .map((s) => {
      const k = COURSE_STATUS_KEYS[String(s.status).toLowerCase()];
      return k ? { ...s, status: t(`courseStatus.${k}`) } : s;
    });
  const categoryProgress = Array.isArray(data.categoryProgress) ? data.categoryProgress : [];

  const badgePct = badges.total ? Math.round((badges.earned / badges.total) * 100) : 0;
  const completionPct = points.completionPct ?? 0;

  return (
    <Box className="space-y-4">
      {/* What this whole section is — real data, not AI-written */}
      <Box className="ai-border overflow-hidden rounded-xl glass">
        <Box className="flex items-center gap-2.5 p-4">
          <Box className="ai-soft flex h-8 w-8 shrink-0 items-center justify-center rounded-lg">
            <BarChart3 className="h-4 w-4 text-white" />
          </Box>
          <Box>
            <Text as="h2" className="text-[15px] font-semibold text-ink">{t("heroTitle")}</Text>
            <Text as="p" className="text-xs text-text-2">
              {t("heroBody")}
            </Text>
          </Box>
        </Box>
      </Box>

      {/* KPI strip */}
      <Box className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatTile icon={BookOpen} label={t("kpi.completed")} value={totals.completed ?? 0}
          sub={t("kpi.ofAssigned", { count: totals.assigned ?? 0 })} tone="success" />
        <StatTile icon={Layers} label={t("kpi.inProgress")} value={totals.inProgress ?? 0} tone="accent" />
        <StatTile icon={GraduationCap} label={t("kpi.skillsGained")} value={totals.skills ?? 0} tone="accent" />
        <StatTile icon={Award} label={t("kpi.badges")} value={totals.badgesEarned ?? 0}
          sub={t("kpi.ofTotal", { count: badges.total ?? 0 })} tone="warning" />
        <StatTile icon={Trophy} label={t("kpi.certificates")} value={totals.certificates ?? 0} tone="success" />
        <StatTile icon={Target} label={t("kpi.points")} value={points.points ?? 0}
          sub={points.rankLabel ?? t("kpi.notRanked")} tone="rust" />
      </Box>

      <Box className="grid gap-4 lg:grid-cols-2">
        {/* Skill proficiency radar */}
        <ChartCard
          icon={Target}
          title={t("skillProficiency.title")}
          description={t("skillProficiency.description")}
          isEmpty={skillRadar.length < 3}
          empty={
            skillRadar.length > 0
              ? t("skillProficiency.emptySome", { count: skillRadar.length })
              : t("skillProficiency.emptyNone")
          }
        >
          <Box className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={skillRadar} outerRadius="72%">
                <PolarGrid stroke={BRAND.line} />
                <PolarAngleAxis dataKey="axis" tick={{ fontSize: 10, fill: BRAND.text2 }} />
                <Radar dataKey="value" stroke={BRAND.accent} fill={BRAND.accent} fillOpacity={0.3} isAnimationActive={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [`${v}%`, t("skillProficiency.tooltip")]} />
              </RadarChart>
            </ResponsiveContainer>
          </Box>
        </ChartCard>

        {/* Course status donut */}
        <ChartCard
          icon={BookOpen}
          title={t("courseStatus.title")}
          description={t("courseStatus.description")}
          isEmpty={courseStatus.length === 0}
          empty={t("courseStatus.empty")}
        >
          <Box className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={courseStatus} dataKey="value" nameKey="status" innerRadius="52%" outerRadius="80%"
                  paddingAngle={2} isAnimationActive={false}>
                  {courseStatus.map((s, i) => (
                    <Cell key={i} fill={STATUS_RAMP[i % STATUS_RAMP.length]} />
                  ))}
                </Pie>
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
              </PieChart>
            </ResponsiveContainer>
          </Box>
        </ChartCard>

        {/* Competency levels */}
        <ChartCard
          icon={GraduationCap}
          title={t("competency.title")}
          description={t("competency.description")}
          isEmpty={competencyLevels.every((l) => l.count === 0)}
          empty={t("competency.empty")}
        >
          <Box className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={competencyLevels} margin={{ top: 8, left: -16 }}>
                <XAxis dataKey="level" tick={{ fontSize: 11, fill: BRAND.text2 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: BRAND.text2 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: BRAND.surface3 }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {competencyLevels.map((_, i) => (
                    <Cell key={i} fill={SEQUENTIAL[(i + 1) % SEQUENTIAL.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </ChartCard>

        {/* Skills by domain — horizontal bars */}
        <ChartCard
          icon={Layers}
          title={t("domains.title")}
          description={t("domains.description")}
          isEmpty={skillDomains.length === 0}
          empty={t("domains.empty")}
        >
          <Box className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skillDomains} layout="vertical" margin={{ left: 8 }}>
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: BRAND.text2 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="domain" width={110} tick={{ fontSize: 11, fill: BRAND.text2 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: BRAND.surface3 }} formatter={(v) => [v, t("domains.tooltip")]} />
                <Bar dataKey="count" fill={BRAND.accent} radius={[0, 4, 4, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </Box>
        </ChartCard>
      </Box>

      {/* Progress by category — stacked */}
      <ChartCard
        icon={BarChart3}
        title={t("category.title")}
        description={t("category.description")}
        isEmpty={categoryProgress.length === 0}
        empty={t("category.empty")}
      >
        <Box className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryProgress} margin={{ top: 8, left: -16 }}>
              <XAxis dataKey="category" tick={{ fontSize: 10, fill: BRAND.text2 }} axisLine={false} tickLine={false} interval={0} angle={-12} textAnchor="end" height={48} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: BRAND.text2 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: BRAND.surface3 }} />
              <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="completed" name={t("category.completed")} stackId="s" fill={BRAND.success} isAnimationActive={false} />
              <Bar dataKey="inProgress" name={t("category.inProgress")} stackId="s" fill={BRAND.accent} isAnimationActive={false} />
              <Bar dataKey="notStarted" name={t("category.notStarted")} stackId="s" fill={BRAND.text3} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </Box>
      </ChartCard>

      <Box className="grid gap-4 lg:grid-cols-2">
        {/* Badges earned — radial gauge + recent */}
        <ChartCard
          icon={Award}
          title={t("badgesCard.title")}
          description={t("badgesCard.description")}
          isEmpty={(badges.total ?? 0) === 0}
          empty={t("badgesCard.empty")}
        >
          <Box className="grid items-center gap-3 sm:grid-cols-[150px_1fr]">
            <Box className="relative flex items-center justify-center">
              <Box className="h-[150px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadialBarChart innerRadius="70%" outerRadius="100%" startAngle={90} endAngle={-270}
                    data={[{ value: badgePct, fill: BRAND.warning }]}>
                    <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                    <RadialBar dataKey="value" cornerRadius={8} background isAnimationActive={false} />
                  </RadialBarChart>
                </ResponsiveContainer>
              </Box>
              <Box className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <Text as="p" className="font-mono text-2xl font-extrabold leading-none text-ink">
                  {badges.earned}<Text as="span" className="text-sm text-text-3">/{badges.total}</Text>
                </Text>
                <Text as="p" className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-3">{t("badgesCard.earned")}</Text>
              </Box>
            </Box>
            <Box className="space-y-1.5">
              {(badges.recent ?? []).length === 0 ? (
                <Text as="p" className="text-sm text-text-2">{t("badgesCard.none")}</Text>
              ) : (
                (badges.recent ?? []).map((b, i) => (
                  <Box key={i} className="flex items-center gap-2 rounded-md border border-line bg-surface-2 px-2 py-1.5">
                    <Award className="h-3.5 w-3.5 shrink-0 text-warning" />
                    <Text as="span" className="truncate text-[12.5px] text-ink">{b.label}</Text>
                  </Box>
                ))
              )}
            </Box>
          </Box>
        </ChartCard>

        {/* Completion rate gauge + points */}
        <ChartCard
          icon={Trophy}
          title={t("completion.title")}
          description={t("completion.description")}
          isEmpty={false}
        >
          <Box className="grid items-center gap-3 sm:grid-cols-[150px_1fr]">
            <Box className="relative flex items-center justify-center">
              <Box className="h-[150px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadialBarChart innerRadius="70%" outerRadius="100%" startAngle={90} endAngle={-270}
                    data={[{ value: completionPct, fill: BRAND.success }]}>
                    <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                    <RadialBar dataKey="value" cornerRadius={8} background isAnimationActive={false} />
                  </RadialBarChart>
                </ResponsiveContainer>
              </Box>
              <Box className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <Text as="p" className="font-mono text-2xl font-extrabold leading-none text-ink">{completionPct}%</Text>
                <Text as="p" className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-3">{t("completion.complete")}</Text>
              </Box>
            </Box>
            <Box className="space-y-2">
              <Box className="rounded-lg border border-line bg-surface-2 p-2.5">
                <Text as="p" className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-text-3">{t("completion.pointsEarned")}</Text>
                <Text as="p" className="font-mono text-xl font-extrabold text-ink">{points.points ?? 0}</Text>
              </Box>
              <Box className="rounded-lg border border-line bg-surface-2 p-2.5">
                <Text as="p" className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-text-3">{t("completion.thisMonth")}</Text>
                <Text as="p" className="font-mono text-xl font-extrabold text-ink">
                  {points.monthPoints ?? 0}
                  {points.rankLabel && (
                    <Text as="span" className="ms-2 text-xs font-medium text-text-3">{points.rankLabel}</Text>
                  )}
                </Text>
              </Box>
            </Box>
          </Box>
        </ChartCard>
      </Box>
    </Box>
  );
}
