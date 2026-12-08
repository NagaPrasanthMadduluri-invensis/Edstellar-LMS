"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";
import {
  Clock, TrendingUp, CheckCircle2, AlertTriangle,
  Download, Plus, ArrowUpDown,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { apiClient } from "@/lib/api-client";
import { seriesColor, HAIRLINE } from "@/lib/brand";

/* Department styling: one shared shape, colour by series position. */
const DEPT_STYLE = { bar: "bg-navy", text: "text-navy", border: "border-navy/20" };
let deptOrder = [];
function deptCfg(dept) {
  if (!deptOrder.includes(dept)) deptOrder = [...deptOrder, dept];
  return { ...DEPT_STYLE, hex: seriesColor(deptOrder.indexOf(dept)) };
}

const AVATAR_COLORS = [
  "bg-navy","bg-navy","bg-navy","bg-navy",
  "bg-navy","bg-navy","bg-navy","bg-navy",
  "bg-error","bg-navy","bg-navy","bg-navy",
];

const STATUS_CFG = {
  "On Track": { cls: "bg-navy text-paper border-navy",   bar: "bg-navy" },
  "Close":    { cls: "bg-paper-cream text-ink border-navy/25",       bar: "bg-navy"   },
  "Behind":   { cls: "bg-paper-warm text-ink/60 border-border",           bar: "bg-error"     },
};

const initials = (name) => name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function LoadingSkeleton() {
  return (
    <Box className="space-y-6">
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
      </Box>
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
      </Box>
      <Box className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </Box>
      <Skeleton className="h-96 rounded-xl" />
    </Box>
  );
}

/* ── CSV export ─────────────────────────────────────────────────────────── */

const CSV_COLUMNS = [
  ["Learner", (l) => l.name],
  ["Job role", (l) => l.job_role],
  ["Department", (l) => l.dept],
  ["Location", (l) => l.location],
  ["This month (h)", (l) => l.thisMonth],
  ["Last month (h)", (l) => l.lastMonth],
  ["Goal (h)", (l) => l.goal],
  ["Progress (%)", (l) => l.progressPct],
  ["All time (h)", (l) => l.allTime],
  ["Status", (l) => l.status],
];

/**
 * One CSV cell. Quoted when it holds a comma, quote or line break; a text
 * value starting with = + - @ (or a tab/CR) is prefixed with ' so a
 * spreadsheet shows it rather than running it as a formula. Numbers are
 * written as they are, so negative hours (never expected) stay numeric.
 */
function csvCell(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * The learner table as CSV: exactly the rows on screen, in the order shown.
 * CRLF line ends (RFC 4180), which Excel and Sheets both read.
 */
export function learningHoursCsv(rows) {
  const lines = [CSV_COLUMNS.map(([label]) => csvCell(label)).join(",")];
  for (const row of rows) lines.push(CSV_COLUMNS.map(([, get]) => csvCell(get(row))).join(","));
  return lines.join("\r\n") + "\r\n";
}

export function learningHoursFilename(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `learning-hours-${y}-${m}-${d}.csv`;
}

/** Hand the CSV to the browser as a save. A BOM so Excel reads it as UTF-8. */
function saveCsv(csv, filename) {
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoked on a later tick: Safari cancels a download whose object URL is
  // released in the same frame as the click.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AdminLearningHoursContent() {
  const t = useTranslations("adminInsights.hours");
  const tc = useTranslations("adminInsights.common");
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [sortKey, setSortKey] = useState("thisMonth");
  const [sortDir, setSortDir] = useState("desc");

  useEffect(() => {
    if (!user) return;
    apiClient("/api/admin/learning-hours")
      .then(setData)
      .catch((e) => setError(e.message || t("loadError")));
  }, [user, t]);

  if (error) return <Card className="p-8 text-center"><Text as="p" className="text-error text-sm">{error}</Text></Card>;
  if (!data) return <LoadingSkeleton />;

  const { stats, departments = [], weeklyTrend = [], learners = [] } = data;

  const sorted = [...learners].sort((a, b) => {
    const dir = sortDir === "asc" ? 1 : -1;
    return (a[sortKey] > b[sortKey] ? 1 : -1) * dir;
  });

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir((d) => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("desc"); }
  };

  const deptNames = [...new Set(learners.map((l) => l.dept).filter(Boolean))].sort();
  const deptBarData = departments.map((d) => ({ name: d.dept, hours: d.totalHours, fill: deptCfg(d.dept).hex }));
  const maxDeptHours = Math.max(...departments.map((d) => d.totalHours), 1);

  const statCards = [
    { icon: Clock,         value: tc("hoursUnit", { n: stats.totalHours }), label: t("stat.totalTitle"), sub: t("stat.acrossLearners", { count: learners.length }),  subColor: "text-navy", iconBg: "bg-paper-cream",    iconColor: "text-navy",    circle: "bg-paper-cream"    },
    { icon: TrendingUp,    value: tc("hoursUnit", { n: stats.avgPerLearner }), label: t("stat.avgTitle"),    sub: t("stat.monthlyAvg"),                      subColor: "text-navy", iconBg: "bg-paper-cream", iconColor: "text-navy", circle: "bg-paper-cream" },
    { icon: CheckCircle2,  value: stats.onTrack,          label: t("stat.onTrack"),               sub: t("stat.metGoal"),                     subColor: "text-navy", iconBg: "bg-paper-cream",  iconColor: "text-ink/70",  circle: "bg-paper-cream"  },
    { icon: AlertTriangle, value: stats.behindGoal,       label: t("stat.behindGoal"),            sub: t("stat.needsAttention"),                      subColor: "text-error",     iconBg: "bg-paper-cream",    iconColor: "text-navy",    circle: "bg-paper-cream"    },
  ];

  return (
    <Box className="space-y-7">

      {/* Stat Cards */}
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((s) => (
          <Card key={s.label} className="relative overflow-hidden p-5">
            {/* Phones: icon above the figure, so the label gets the card's full width
                instead of wrapping one word per line beside the icon. */}
            <Box className="relative z-10 flex flex-col items-start gap-2 sm:flex-row sm:gap-3">
              <Box className={`size-9 rounded-xl flex items-center justify-center shrink-0 sm:size-11 ${s.iconBg}`}>
                <s.icon className={`h-5 w-5 ${s.iconColor}`} />
              </Box>
              <Box className="min-w-0">
                <Text as="h2" className="text-2xl font-bold leading-tight sm:text-3xl">{s.value}</Text>
                <Text as="p" className="text-sm text-muted-foreground">{s.label}</Text>
                <Text as="p" className={`text-xs font-medium mt-0.5 ${s.subColor}`}>{s.sub}</Text>
              </Box>
            </Box>
            <Box className={`pointer-events-none absolute -end-5 -top-5 h-20 w-20 rounded-full opacity-60 sm:h-24 sm:w-24 ${s.circle}`} />
          </Card>
        ))}
      </Box>

      {/* Department Breakdown */}
      <Box>
        <Text as="h2" className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-3">{t("departmentBreakdown")}</Text>
        <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {departments.map((d) => {
            const cfg = deptCfg(d.dept);
            const pct = Math.round((d.totalHours / (maxDeptHours * 1.2)) * 100);
            return (
              <Card key={d.dept} className={`border-l-4 ${cfg.border}`}>
                <CardContent className="p-4 space-y-2">
                  <Box className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <Text as="p" className={`min-w-0 text-sm font-bold ${cfg.text}`}>{d.dept}</Text>
                    <Text as="span" className="whitespace-nowrap text-xs text-muted-foreground">{t("learnersCount", { count: d.learners })}</Text>
                  </Box>
                  <Text as="h3" className="text-2xl font-extrabold leading-none">{tc("hoursUnit", { n: d.totalHours })}</Text>
                  <Text as="p" className="text-xs text-muted-foreground">
                    {t.rich("avgOnTrack", {
                      avg: tc("hoursUnit", { n: d.avgHours }),
                      ratio: `${d.onTrack}/${d.learners}`,
                      b: (chunks) => <Text as="span" className="font-bold text-foreground">{chunks}</Text>,
                    })}
                  </Text>
                  <Box className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                    <Box className={`h-full rounded-full ${cfg.bar}`} style={{ width: `${pct}%` }} />
                  </Box>
                </CardContent>
              </Card>
            );
          })}
        </Box>
      </Box>

      {/* Charts */}
      <Box className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <Text as="h3" className="text-sm font-bold">{t("weeklyTrend")}</Text>
          <Text as="p" className="text-xs text-muted-foreground mb-4">{t("hoursByDepartment")}</Text>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={weeklyTrend} margin={{ top: 4, right: 12, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} />
              <XAxis dataKey="week" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => tc("hoursUnit", { n: v })} />
              <Tooltip formatter={(v) => tc("hoursUnit", { n: v })} />
              <Legend iconType="plainline" iconSize={20} wrapperStyle={{ fontSize: 11 }} />
              {deptNames.map((dept) => (
                <Line key={dept} type="monotone" dataKey={dept}
                  stroke={deptCfg(dept).hex}
                  strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 5 }} connectNulls />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card className="p-5">
          <Text as="h3" className="text-sm font-bold">{t("departmentTotals")}</Text>
          <Text as="p" className="text-xs text-muted-foreground mb-4">{t("cumulative")}</Text>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={deptBarData} margin={{ top: 4, right: 12, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={HAIRLINE} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => tc("hoursUnit", { n: v })} />
              <Tooltip formatter={(v) => tc("hoursUnit", { n: v })} />
              <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
                {deptBarData.map((entry, i) => <Cell key={`cell-${i}`} fill={entry.fill} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </Box>

      {/* Individual Learner Table */}
      <Card className="overflow-hidden">
        <Box className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-6 py-4 border-b">
          <Box>
            <Text as="h3" className="text-base font-bold">{t("tableTitle")}</Text>
            <Text as="p" className="text-xs text-muted-foreground">{t("clickToSort")}</Text>
          </Box>
          <Button
            className="h-9 bg-navy hover:bg-navy-soft text-paper gap-2 px-4 text-sm"
            disabled={sorted.length === 0}
            title={sorted.length === 0 ? t("noLearnersExport") : undefined}
            onClick={() => saveCsv(learningHoursCsv(sorted), learningHoursFilename())}
          >
            <Download className="h-3.5 w-3.5" />{t("exportCsv")}
          </Button>
        </Box>

        <Box className="overflow-x-auto">
          <Box className="min-w-[800px]">
            {/* Header */}
            <Box className="grid grid-cols-[40px_1fr_130px_110px_110px_80px_160px_100px_110px] gap-0 px-5 py-2.5 border-b bg-muted/30">
              {[
                { key: null,         label: t("col.number")     },
                { key: null,         label: t("col.learner")    },
                { key: "dept",       label: t("col.department") },
                { key: "thisMonth",  label: t("col.thisMonth")  },
                { key: "lastMonth",  label: t("col.lastMonth")  },
                { key: "goal",       label: t("col.goal")       },
                { key: "progressPct",label: t("col.progress")   },
                { key: "allTime",    label: t("col.allTime")    },
                { key: "status",     label: t("col.status")     },
              ].map(({ key, label }) => (
                <Box key={label} className={cn("flex items-center gap-1", key && "cursor-pointer hover:text-foreground")} onClick={() => key && toggleSort(key)}>
                  <Text as="span" className={cn("text-[10px] font-bold uppercase tracking-widest", sortKey === key ? "text-navy" : "text-muted-foreground")}>
                    {label}
                  </Text>
                  {key && <ArrowUpDown className="h-3 w-3 text-muted-foreground/50" />}
                </Box>
              ))}
            </Box>

            {/* Rows */}
            {sorted.map((l, idx) => {
              const avatarColor = AVATAR_COLORS[l.id % AVATAR_COLORS.length];
              const statusCfg = STATUS_CFG[l.status] || STATUS_CFG["Behind"];
              const progressBar = l.progressPct >= 100 ? "bg-navy" : l.progressPct >= 60 ? "bg-navy" : "bg-error";
              const isUp = l.thisMonth >= l.lastMonth;
              return (
                <Box key={l.id} className="grid grid-cols-[40px_1fr_130px_110px_110px_80px_160px_100px_110px] gap-0 items-center px-5 py-3 border-b last:border-b-0 hover:bg-muted/20 transition-colors">
                  <Text as="span" className="text-sm font-medium text-muted-foreground">{idx + 1}</Text>
                  <Box className="flex items-center gap-2.5">
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarFallback className={`text-xs font-bold text-white ${avatarColor}`}>{initials(l.name)}</AvatarFallback>
                    </Avatar>
                    <Box className="min-w-0">
                      <Text as="span" className="text-sm font-semibold">{l.name}</Text>
                      {l.job_role && <Text as="p" className="text-[11px] text-muted-foreground leading-tight">{l.job_role}</Text>}
                    </Box>
                  </Box>
                  <Box className="min-w-0">
                    <Text as="p" className="text-sm text-muted-foreground">{l.dept}</Text>
                    {l.location && <Text as="p" className="text-[11px] text-muted-foreground/70">{l.location}</Text>}
                  </Box>
                  <Box className="flex items-center gap-1">
                    <Text as="span" className="text-sm font-bold text-navy">{tc("hoursUnit", { n: l.thisMonth })}</Text>
                    <Text as="span" className={`text-[10px] font-medium ${isUp ? "text-navy" : "text-error"}`}>{isUp ? "↑" : "↓"}</Text>
                  </Box>
                  <Text as="span" className="text-sm text-muted-foreground">{tc("hoursUnit", { n: l.lastMonth })}</Text>
                  <Text as="span" className="text-sm text-muted-foreground">{tc("hoursUnit", { n: l.goal })}</Text>
                  <Box className="flex items-center gap-2">
                    <Box className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                      <Box className={`h-full rounded-full ${progressBar}`} style={{ width: `${Math.min(l.progressPct, 100)}%` }} />
                    </Box>
                    <Text as="span" className="text-xs font-semibold w-9 text-end">{l.progressPct}%</Text>
                  </Box>
                  <Text as="span" className="text-sm font-medium">{tc("hoursUnit", { n: l.allTime })}</Text>
                  <Badge className={`text-[11px] font-semibold w-fit ${statusCfg.cls}`}>{t.has(`status.${l.status}`) ? t(`status.${l.status}`) : l.status}</Badge>
                </Box>
              );
            })}
          </Box>
        </Box>
      </Card>
    </Box>
  );
}
