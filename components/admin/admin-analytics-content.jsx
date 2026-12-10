"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Clock, Info, Layers, Search, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { InsightPanel } from "@/components/admin/insights/insight-panel";
import { StatTile } from "@/components/admin/insights/kpi-strip";
import { fetchAnalytics } from "@/services/api/admin/admin-api";
import {
  BRAND, HAIRLINE, metricTone, WARM_FILL, WARM_SERIES, warmSeriesColor,
} from "@/lib/brand";
import { cn } from "@/lib/utils";

const GRANULARITIES = [
  // Weekly is the one axis queried at its own `date_trunc` unit — a week
  // straddles two months, so it cannot be folded from them like the rest
  // (BACKEND_STRUCTURE §10.12). Its labels lead with the day ("28 Sep") so
  // a week can never be misread as a month ("Sep 2026").
  { key: "weekly" },
  { key: "monthly" },
  { key: "quarterly" },
  { key: "half-yearly" },
  { key: "yearly" },
  { key: "multi-year" },
];

/**
 * Mode of learning → colour, assigned deliberately rather than by series
 * index.
 *
 * The NAVY family is instructor-led, the BLUE family is self-paced. That
 * matters because "Type of learning" sits beside this chart showing exactly
 * that split, and with an index-assigned ramp the two disagreed: blue meant
 * "Document" in one and "Instructor-led" in the other, so a reader comparing
 * them drew the opposite conclusion. Dark is a person teaching, blue is
 * content the learner works through alone — in both charts.
 */
const MODE_COLOR = {
  // Six modes, six slots of the warm ramp — instructor-led first so the two
  // classroom modes sit together at the deep end and the self-paced ones
  // follow. No blue and no navy anywhere on this page (§10.4).
  ILT: WARM_SERIES[0],
  VILT: WARM_SERIES[3],
  eLearning: WARM_SERIES[1],
  Video: WARM_SERIES[5],
  Document: WARM_SERIES[2],
  Assessment: WARM_SERIES[4],
};

const AXIS = { fontSize: 11, fill: BRAND.text2 };
const TOOLTIP = {
  background: BRAND.surface,
  border: `1px solid ${BRAND.line}`,
  borderRadius: 0,
  fontSize: 12,
};

function Panel({ title, subtitle, children, action, className }) {
  return (
    <Box className={cn("border border-line glass", className)}>
      <Box className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
        <Box>
          <Text as="h3" className="text-[13px] font-bold text-ink">{title}</Text>
          {subtitle && <Text as="p" className="mt-0.5 text-[11px] text-text-3">{subtitle}</Text>}
        </Box>
        {action}
      </Box>
      {children}
    </Box>
  );
}

/**
 * Shown in place of a chart when the axis is too short to read as a trend.
 *
 * Two points are a line segment. Drawing one anyway invites a conclusion the
 * data cannot support, so the page says what is missing and what would fix it
 * — which is more useful than a chart that looks broken.
 */
function NotEnoughHistory({ periods }) {
  const t = useTranslations("adminInsights.analytics");
  return (
    <Box className="flex items-start gap-2.5 border border-line glass px-4 py-3">
      <Info className="mt-0.5 size-4 shrink-0 text-accent-blue" />
      <Text as="p" className="text-[12px] leading-relaxed text-text-2">
        {t("notEnough", { periods })}
      </Text>
    </Box>
  );
}

function AnalyticsSkeleton() {
  return (
    <Box className="space-y-4">
      <Skeleton className="h-9 w-[420px] max-w-full" />
      <Skeleton className="h-[130px] w-full" />
      <Skeleton className="h-[320px] w-full" />
      <Box className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-[280px]" />
        <Skeleton className="h-[280px]" />
      </Box>
    </Box>
  );
}

export function AdminAnalyticsContent() {
  const t = useTranslations("adminInsights.analytics");
  const tc = useTranslations("adminInsights.common");
  const modeName = (n) => (t.has(`mode.${n}`) ? t(`mode.${n}`) : n);
  const [granularity, setGranularity] = useState("monthly");
  const granLabel = t(`gran.${granularity}`);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const anchored = useRef(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchAnalytics({ granularity })
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message || t("loadError")))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [granularity]);

  // The anchor link (#health-and-risk) lands before this content has grown to
  // its full height, so scroll to the section once, after the first data lands.
  useEffect(() => {
    if (loading || anchored.current) return;
    anchored.current = true;
    if (window.location.hash === "#health-and-risk") {
      document.getElementById("health-and-risk")?.scrollIntoView();
    }
  }, [loading]);

  /** Recharts wants one row per period with every series as a key. */
  const rows = useMemo(() => {
    if (!data) return [];
    const s = data.series;
    return data.periods.map((p, i) => {
      const row = {
        period: p.label,
        hours: s.hours[i] ?? 0,
        enrollments: s.enrollments[i] ?? 0,
        completions: s.completions[i] ?? 0,
        joined: s.learnersJoined[i] ?? 0,
        active: s.learnersActive[i] ?? 0,
        certificates: s.certificates[i] ?? 0,
      };
      for (const m of s.modes) row[m.name] = m.data[i] ?? 0;
      for (const ty of s.types) row[ty.name] = ty.data[i] ?? 0;
      return row;
    });
  }, [data]);

  const learners = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (!q) return data.learnerEngagement;
    return data.learnerEngagement.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        (l.department ?? "").toLowerCase().includes(q),
    );
  }, [data, query]);

  const maxLearnerHours = Math.max(1, ...(data?.learnerEngagement ?? []).map((l) => l.allTimeHours));

  return (
    <Box className="space-y-4">
      {/* The granularity switcher stays mounted while a new window loads, so
          the control the admin just clicked does not disappear under them. */}
      <Box className="flex flex-wrap items-center justify-between gap-3">
        <Text as="p" className="text-[12.5px] text-text-2">
          {t.rich("viewing", {
            label: granLabel,
            b: (chunks) => <Text as="span" className="font-bold text-ink">{chunks}</Text>,
          })}
        </Text>
        {/* Phones: two even rows of three (hairline grid) instead of 5 + 1. */}
        <Box data-testid="analytics-period" className="grid grid-cols-3 gap-px border border-line bg-line sm:flex sm:flex-wrap sm:gap-0 sm:bg-transparent">
          {GRANULARITIES.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setGranularity(g.key)}
              className={cn(
                "px-2 py-1.5 text-[12px] font-semibold transition-colors sm:border-r sm:border-line sm:px-3 sm:last:border-r-0",
                granularity === g.key
                  ? "bg-navy text-accent-soft"
                  : "bg-surface text-text-2 hover:bg-surface-2 hover:text-ink",
              )}
            >
              {t(`gran.${g.key}`)}
            </button>
          ))}
        </Box>
      </Box>

      {error && (
        <Box className="border border-line px-4 py-10 text-center">
          <Text as="p" className="text-sm text-danger">{error}</Text>
        </Box>
      )}

      {loading && !error && <AnalyticsSkeleton />}

      {!loading && !error && data && (
        <>
          {!data.sufficient && <NotEnoughHistory periods={data.periods.length} />}

          <InsightPanel
            insights={data.insights}
            title={t("insightsTitle", { label: granLabel })}
            subtitle={t("insightsSubtitle")}
          />

          <Panel
            title={t("engagement.title")}
            subtitle={t("engagement.subtitle")}
          >
            <Box className="grid gap-2.5 p-4 sm:grid-cols-3">
              {/* Same rule as the dashboard's hours tiles: neutral above
                  zero because there is no target, red at zero because that
                  is unambiguous. */}
              <StatTile
                label={t("engagement.orgAllTime")}
                value={tc("hoursUnit", { n: data.engagement.totalHours })}
                icon={Clock}
                tone={metricTone(data.engagement.totalHours, { zeroIsBad: true })}
              />
              <StatTile
                label={t("engagement.avgPerLearner")}
                value={tc("hoursUnit", { n: data.engagement.avgPerLearner })}
                icon={Users}
                tone={metricTone(data.engagement.avgPerLearner, { zeroIsBad: true })}
              />
              <StatTile
                label={t("engagement.topDepartment")}
                value={data.engagement.topDepartment?.name ?? "—"}
                hint={
                  data.engagement.topDepartment
                    ? tc("hoursUnit", { n: data.engagement.topDepartment.hours })
                    : t("engagement.noHours")
                }
                icon={Layers}
              />
            </Box>

            <Box className="grid gap-4 border-t border-line p-4 lg:grid-cols-2">
              <Box>
                <Text as="p" className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-text-3">
                  {t("engagement.overTime")}
                </Text>
                <Box className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} vertical={false} />
                      <XAxis dataKey="period" tick={AXIS} tickLine={false} axisLine={{ stroke: HAIRLINE }} />
                      <YAxis tick={AXIS} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={TOOLTIP} />
                      <Area
                        type="monotone" dataKey="hours" name={t("series.hours")}
                        stroke={BRAND.success} strokeWidth={2}
                        fill={WARM_FILL.green} dot={{ r: 3, fill: BRAND.success }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </Box>
              </Box>

              <Box>
                <Text as="p" className="mb-2 font-mono text-[10px] uppercase tracking-[0.14em] text-text-3">
                  {t("engagement.byDepartment")}
                </Text>
                <Box className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.departmentEngagement} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} vertical={false} />
                      <XAxis dataKey="department" tick={AXIS} tickLine={false} axisLine={{ stroke: HAIRLINE }} />
                      <YAxis tick={AXIS} tickLine={false} axisLine={false} unit={tc("unitHours")} />
                      <Tooltip cursor={{ fill: BRAND.surface2 }} contentStyle={TOOLTIP} />
                      <Bar dataKey="hours" name={t("series.hours")} fill={WARM_SERIES[0]} maxBarSize={44} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              </Box>
            </Box>
          </Panel>

          <Box className="grid gap-4 lg:grid-cols-2">
            <Panel title={t("learnersOverTime.title")} subtitle={t("learnersOverTime.subtitle")}>
              <Box className="h-[240px] p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={rows} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} vertical={false} />
                    <XAxis dataKey="period" tick={AXIS} tickLine={false} axisLine={{ stroke: HAIRLINE }} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip contentStyle={TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="active" name={t("series.active")} stroke={WARM_SERIES[0]} strokeWidth={2} dot={{ r: 3, fill: WARM_SERIES[0] }} />
                    <Line type="monotone" dataKey="joined" name={t("series.new")} stroke={WARM_SERIES[1]} strokeWidth={2} dot={{ r: 3, fill: WARM_SERIES[1] }} />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            </Panel>

            <Panel title={t("enrolVsComp.title")} subtitle={t("enrolVsComp.subtitle")}>
              <Box className="h-[240px] p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rows} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} vertical={false} />
                    <XAxis dataKey="period" tick={AXIS} tickLine={false} axisLine={{ stroke: HAIRLINE }} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: BRAND.surface2 }} contentStyle={TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {/* Completions take the GREEN and enrolments the ochre,
                        rather than two arbitrary slots: one of these two is
                        the outcome and the other is the input, and the pair
                        is read as a gap between them. */}
                    <Bar dataKey="enrollments" name={t("series.enrolments")} fill={WARM_SERIES[2]} maxBarSize={22} />
                    <Bar dataKey="completions" name={t("series.completions")} fill={BRAND.success} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </Panel>
          </Box>

          <Box className="grid gap-4 lg:grid-cols-2">
            <Panel title={t("hours.title")} subtitle={t("hours.subtitle")}>
              <Box className="h-[240px] p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} vertical={false} />
                    <XAxis dataKey="period" tick={AXIS} tickLine={false} axisLine={{ stroke: HAIRLINE }} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} unit={tc("unitHours")} />
                    <Tooltip cursor={{ fill: BRAND.surface2 }} contentStyle={TOOLTIP} />
                    <Bar dataKey="hours" name={t("series.hours")} fill={WARM_SERIES[0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </Panel>

            <Panel
              title={t("mode.title")}
              subtitle={(data.series.modes ?? []).map((m) => modeName(m.name)).join(" · ") || t("mode.none")}
            >
              <Box className="h-[240px] p-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} vertical={false} />
                    <XAxis dataKey="period" tick={AXIS} tickLine={false} axisLine={{ stroke: HAIRLINE }} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} unit={tc("unitHours")} />
                    <Tooltip cursor={{ fill: BRAND.surface2 }} contentStyle={TOOLTIP} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {/* Instructor-led modes first, so the stack reads dark at
                        the base and blue on top — the same order as the Type
                        chart below. */}
                    {(data.series.modes ?? [])
                      .slice()
                      .sort((a, b) => order(a.name) - order(b.name))
                      .map((m, i) => (
                        <Bar
                          key={m.name}
                          dataKey={m.name}
                          name={modeName(m.name)}
                          stackId="mode"
                          fill={MODE_COLOR[m.name] ?? warmSeriesColor(i)}
                          maxBarSize={44}
                        />
                      ))}
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </Panel>
          </Box>

          <Panel
            title={t("type.title")}
            subtitle={t("type.subtitle")}
          >
            <Box className="h-[260px] p-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} vertical={false} />
                  <XAxis dataKey="period" tick={AXIS} tickLine={false} axisLine={{ stroke: HAIRLINE }} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} unit={tc("unitHours")} />
                  <Tooltip cursor={{ fill: BRAND.surface2 }} contentStyle={TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {/* Navy is instructor-led, blue is self-paced — the same
                      rule MODE_COLOR follows in the chart above. */}
                  <Bar dataKey="Instructor-led" name={t("series.instructorLed")} stackId="type" fill={WARM_SERIES[0]} maxBarSize={56} />
                  <Bar dataKey="Self-paced" name={t("series.selfPaced")} stackId="type" fill={WARM_SERIES[1]} maxBarSize={56} />
                </BarChart>
              </ResponsiveContainer>
            </Box>
          </Panel>

          <Panel
            title={t("learners.title")}
            subtitle={t("learners.subtitle")}
          >
            <Box className="border-b border-line p-3">
              <Box className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-3" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("learners.search")}
                  className="h-8 ps-8 text-[12.5px]"
                />
              </Box>
            </Box>

            <Box className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse">
                <thead>
                  <tr>
                    {["colLearner", "colDepartment", "colJobLevel", "colThisMonth", "colAllTime", "colEngagement"].map((h, i) => (
                      <th
                        key={h}
                        className={cn(
                          "border-b border-line bg-surface-2 px-4 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-3",
                          i >= 3 ? "text-right" : "text-left",
                        )}
                      >
                        {t(`learners.${h}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {learners.map((l) => (
                    <tr key={l.id} className="hover:bg-surface-2">
                      <td className="border-b border-line px-4 py-2.5 text-[12.5px] text-ink">{l.name}</td>
                      <td className="border-b border-line px-4 py-2.5 text-[12.5px] text-text-2">
                        {l.department ?? "—"}
                      </td>
                      <td className="border-b border-line px-4 py-2.5 text-[12.5px] text-text-2">
                        {l.job_level ?? "—"}
                      </td>
                      <td className="border-b border-line px-4 py-2.5 text-right text-[12.5px] text-text-2">
                        {tc("hoursUnit", { n: l.thisMonthHours })}
                      </td>
                      <td className="border-b border-line px-4 py-2.5 text-right text-[12.5px] font-bold text-ink">
                        {tc("hoursUnit", { n: l.allTimeHours })}
                      </td>
                      <td className="border-b border-line px-4 py-2.5">
                        <Box className="ml-auto h-1.5 w-[140px] bg-surface-3">
                          <Box
                            /* The last bar on the page — warm like every
                               other one, or one row of blue would read as
                               a different kind of measurement. */
                            className="h-full bg-success"
                            style={{ width: `${Math.round((l.allTimeHours / maxLearnerHours) * 100)}%` }}
                          />
                        </Box>
                      </td>
                    </tr>
                  ))}
                  {learners.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-[12.5px] text-text-3">
                        {t("learners.noMatch", { query })}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Box>
          </Panel>
        </>
      )}
    </Box>
  );
}

/** Stack order: instructor-led at the base, self-paced above it. */
function order(mode) {
  const rank = { ILT: 0, VILT: 1, eLearning: 2, Video: 3, Document: 4, Assessment: 5 };
  return rank[mode] ?? 9;
}
