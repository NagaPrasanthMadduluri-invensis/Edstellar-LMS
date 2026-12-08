"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Trophy, Clock, TrendingUp, Users, Award, PauseCircle, SlidersHorizontal, ListOrdered } from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { ScoringRulesPanel } from "@/components/admin/scoring-rules-panel";
import { AdjustPointsDialog } from "@/components/admin/adjust-points-dialog";
import { PointAdjustmentsPanel } from "@/components/admin/point-adjustments-panel";
import { apiClient } from "@/lib/api-client";
import { rankAllTime } from "@/lib/leaderboard";

const AVATAR_COLORS = [
  "bg-navy","bg-navy","bg-navy","bg-navy",
  "bg-navy","bg-navy","bg-navy","bg-navy",
  "bg-error","bg-navy","bg-navy","bg-navy",
];

const BADGE_CFG = {
  Gold:          { cls: "bg-paper-cream text-ink/70 border-border",    prefix: "🥇" },
  Silver:        { cls: "bg-paper-cream text-ink/70 border-border",       prefix: "🥈" },
  Bronze:        { cls: "bg-paper-cream text-ink/70 border-border", prefix: "🥉" },
  "On Track":    { cls: "bg-navy text-paper border-navy",        prefix: "✓" },
  "Rising Star": { cls: "bg-paper-cream text-navy border-0",              prefix: "↑" },
  "Needs Push":  { cls: "bg-error/10 text-error border-0",                prefix: "!" },
};

const PODIUM_CFG = {
  0: { icon: "🥇", ring: "ring-navy",  bg: "bg-paper-cream",  podiumH: "h-24", order: "order-2" },
  1: { icon: "🥈", ring: "ring-ring",   bg: "bg-paper-warm",   podiumH: "h-16", order: "order-1" },
  2: { icon: "🥉", ring: "ring-navy", bg: "bg-paper-cream", podiumH: "h-12", order: "order-3" },
};

function getBadge(idx, score) {
  if (idx === 0) return "Gold";
  if (idx === 1) return "Silver";
  if (idx === 2) return "Bronze";
  if (score >= 75) return "On Track";
  if (score >= 50) return "Rising Star";
  return "Needs Push";
}

// The Actions column is only there for admins who may adjust points.
const ROW_GRID = "grid min-w-[56rem] grid-cols-[48px_1fr_130px_110px_110px_160px_100px_110px] gap-0";
const ROW_GRID_ACTIONS = "grid min-w-[64rem] grid-cols-[48px_1fr_130px_110px_110px_160px_100px_110px_120px] gap-0";

const initials = (name) => name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function LoadingSkeleton() {
  return (
    <Box className="space-y-6">
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
      </Box>
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-96 rounded-xl" />
    </Box>
  );
}

export function AdminLeaderboardContent() {
  const t = useTranslations("adminInsights.leaderboard");
  const tc = useTranslations("adminInsights.common");
  const { user } = useAuth();
  const { can } = usePermissions();
  const canScore = can("manage_scoring");
  const [tab, setTab] = useState("rankings");
  const tabsId = useId();
  const tabRefs = useRef({});
  const isRtl = useLocale() === "ar";
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustTick, setAdjustTick] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // "All Departments" is the filter's internal sentinel; it is shown translated.
  const [filterDept, setFilterDept] = useState("All Departments");

  const load = useCallback(() => {
    return apiClient("/api/admin/leaderboard")
      .then(setData)
      .catch((e) => setError(e.message || t("loadError")));
  }, [t]);

  useEffect(() => {
    if (!user) return;
    load();
  }, [user, load]);

  // Saving the rules can switch points on or off: keep the banner in step
  // without waiting for a reload.
  const onScoringSaved = useCallback((next) => {
    setData((d) => (d ? { ...d, scoring: { ...(d.scoring ?? {}), paused: !next.gamificationEnabled, locked: next.locked, version: next.version } } : d));
  }, []);

  const TAB_KEYS = ["rankings", "scoring"];
  function onTabKeyDown(e) {
    const prev = isRtl ? "ArrowRight" : "ArrowLeft";
    const next = isRtl ? "ArrowLeft" : "ArrowRight";
    const i = TAB_KEYS.indexOf(tab);
    let to = null;
    if (e.key === next) to = TAB_KEYS[(i + 1) % TAB_KEYS.length];
    else if (e.key === prev) to = TAB_KEYS[(i - 1 + TAB_KEYS.length) % TAB_KEYS.length];
    else if (e.key === "Home") to = TAB_KEYS[0];
    else if (e.key === "End") to = TAB_KEYS[TAB_KEYS.length - 1];
    if (!to) return;
    e.preventDefault();
    setTab(to);
    tabRefs.current[to]?.focus();
  }

  if (error) return <Card className="p-8 text-center"><Text as="p" className="text-error text-sm">{error}</Text></Card>;
  if (!data) return <LoadingSkeleton />;

  const { stats, learners = [], recognition = {} } = data;

  const depts = ["All Departments", ...new Set(learners.map((l) => l.dept).filter(Boolean))].sort((a, b) => a === "All Departments" ? -1 : b === "All Departments" ? 1 : a.localeCompare(b));

  // Re-derive the SAME hybrid order (top 3 by points, rest by completion) within
  // the selected department, exactly as the learner board does — so admin and
  // learner show the identical ranking, filtered or not (lib/leaderboard.js).
  const inDept = filterDept === "All Departments" ? learners : learners.filter((l) => l.dept === filterDept);
  const filtered = rankAllTime(inDept).map((l, i) => ({ ...l, rank: i + 1 }));
  const top3 = filtered.slice(0, 3);
  const topScore = filtered[0]?.score || 1;

  return (
    <Box className="space-y-7">

      {data.scoring?.paused && (
        <Box role="status" className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-4">
          <PauseCircle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-navy" />
          <Box className="min-w-0">
            <Text as="p" className="text-sm font-semibold">{t("paused.title")}</Text>
            <Text as="p" className="text-xs text-text-2">{t("paused.body")}</Text>
          </Box>
        </Box>
      )}

      {/* Rankings / Scoring rules. The second tab is for admins who may edit points. */}
      {canScore && (
        <Box role="tablist" aria-label={t("tabs.label")} onKeyDown={onTabKeyDown} className="flex border-b border-line">
          {[
            { key: "rankings", icon: ListOrdered },
            { key: "scoring", icon: SlidersHorizontal },
          ].map(({ key, icon: Icon }) => (
            <Button
              key={key}
              ref={(el) => { tabRefs.current[key] = el; }}
              id={`${tabsId}-tab-${key}`}
              role="tab"
              aria-selected={tab === key}
              aria-controls={`${tabsId}-panel`}
              tabIndex={tab === key ? 0 : -1}
              variant="ghost"
              onClick={() => setTab(key)}
              className={cn(
                "-mb-px h-11 cursor-pointer gap-1.5 rounded-none border-b-2 px-4 text-sm font-medium md:h-10",
                tab === key
                  ? "border-accent-blue text-accent-blue hover:bg-transparent"
                  : "border-transparent text-text-2 hover:bg-surface-2",
              )}
            >
              <Icon aria-hidden className="h-4 w-4" />{t(`tabs.${key}`)}
            </Button>
          ))}
        </Box>
      )}

      <Box
        id={`${tabsId}-panel`}
        role={canScore ? "tabpanel" : undefined}
        aria-labelledby={canScore ? `${tabsId}-tab-${tab}` : undefined}
        className="space-y-7"
      >
      {canScore && tab === "scoring" ? (
        <ScoringRulesPanel onSaved={onScoringSaved} />
      ) : (
      <>
      {/* Filters */}
      <Box className="flex items-center gap-3 flex-wrap">
        <Select value={filterDept} onValueChange={setFilterDept}>
          <SelectTrigger className="h-10 w-[200px] bg-white text-sm">
            <SelectValue>{filterDept === "All Departments" ? t("allDepartments") : filterDept}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {depts.map((d) => <SelectItem key={d} value={d}>{d === "All Departments" ? t("allDepartments") : d}</SelectItem>)}
          </SelectContent>
        </Select>
        <Text as="p" className="text-sm text-muted-foreground">{t("ranked", { count: filtered.length })}</Text>
        {/* Opted-out learners (0064) are not ranked here either. Their records
            are in every other admin view; this only says the board is not the
            full headcount. */}
        {data.hiddenCount > 0 && (
          <Text as="p" className="text-xs text-text-3">
            · {t("hidden", { count: data.hiddenCount })}
          </Text>
        )}
      </Box>

      {/* Summary stat cards */}
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { icon: Users,     value: stats.totalLearners, label: t("stat.totalLearners"),     sub: t("stat.acrossDepartments"), iconBg: "bg-paper-cream",    iconColor: "text-navy",    circle: "bg-paper-cream"    },
          { icon: Clock,     value: tc("hoursUnit", { n: stats.avgHours }), label: t("stat.avgHours"), sub: t("stat.perLearnerMonth"), iconBg: "bg-paper-cream", iconColor: "text-navy", circle: "bg-paper-cream" },
          { icon: TrendingUp,value: `${stats.avgCompletion}%`, label: t("stat.avgCompletion"), sub: t("stat.completionRate"), iconBg: "bg-paper-cream",  iconColor: "text-ink/70",  circle: "bg-paper-cream"  },
          { icon: Award,     value: stats.topName?.split(" ")[0] || "—", label: t("stat.topPerformer"), sub: stats.topDept || "", iconBg: "bg-paper-cream",   iconColor: "text-ink/70",   circle: "bg-paper-cream"   },
        ].map((s) => (
          <Card key={s.label} className="relative overflow-hidden p-4 sm:p-5">
            {/* Phones: icon above the figure, so the label gets the card's full width
                instead of wrapping one word per line beside the icon. */}
            <Box className="relative z-10 flex flex-col items-start gap-2 sm:flex-row sm:gap-3">
              <Box className={`size-9 rounded-xl flex items-center justify-center shrink-0 sm:size-11 ${s.iconBg}`}>
                <s.icon className={`h-5 w-5 ${s.iconColor}`} />
              </Box>
              <Box className="min-w-0">
                <Text as="h2" className="text-xl font-bold leading-tight sm:text-2xl">{s.value}</Text>
                <Text as="p" className="text-sm text-muted-foreground">{s.label}</Text>
                <Text as="p" className="text-xs text-muted-foreground/70 mt-0.5">{s.sub}</Text>
              </Box>
            </Box>
            <Box className={`pointer-events-none absolute -end-5 -top-5 h-20 w-20 rounded-full opacity-60 sm:h-24 sm:w-24 ${s.circle}`} />
          </Card>
        ))}
      </Box>

      {/* Recognition — the same three cards learners see, from the same data */}
      <Box className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            key: "learnerOfMonth",
            icon: "🌟",
            label: t("rec.leaderOfMonth"),
            rec: recognition.learnerOfMonth,
            detail: (r) => t("rec.leaderDetail", { points: r.points, assessments: r.badges }),
          },
          {
            key: "quickLearner",
            icon: "⚡",
            label: t("rec.quickLearner"),
            rec: recognition.quickLearner,
            detail: (r) => t("rec.quickDetail", { count: r.coursesThisMonth }),
          },
          {
            key: "assessmentTopper",
            icon: "🎯",
            label: t("rec.assessmentTopper"),
            rec: recognition.assessmentTopper,
            // Efficiency, not raw score: fewest attempts per assessment passed.
            detail: (r) =>
              t("rec.topperDetail", { perPass: r.attemptsPerPass, passed: r.passed, attempts: r.attempts }),
          },
        ].map((card) => (
          <Card key={card.key} className="p-5">
            <Box className="flex items-start gap-3">
              <Box className="w-11 h-11 rounded-xl bg-paper-cream flex items-center justify-center shrink-0 text-lg">
                {card.icon}
              </Box>
              <Box className="min-w-0">
                <Text as="p" className="text-[11px] font-mono uppercase tracking-widest text-ink/55">
                  {card.label}
                </Text>
                {card.rec ? (
                  <>
                    <Text as="p" className="text-base font-bold text-navy leading-tight mt-0.5 truncate">
                      {card.rec.name}
                    </Text>
                    <Text as="p" className="text-xs text-ink/60 mt-0.5">
                      {card.detail(card.rec)}
                    </Text>
                  </>
                ) : (
                  <Text as="p" className="text-sm text-ink/45 mt-1">{t("rec.notEnough")}</Text>
                )}
              </Box>
            </Box>
          </Card>
        ))}
      </Box>

      {/* Podium */}
      {top3.length >= 3 && (
        <Card className="p-6">
          <Text as="h2" className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-6">{t("podium.title")}</Text>
          <Box className="flex items-end justify-center gap-6">
            {[top3[1], top3[0], top3[2]].map((l, displayIdx) => {
              const realIdx = displayIdx === 0 ? 1 : displayIdx === 1 ? 0 : 2;
              const m = PODIUM_CFG[realIdx];
              const avatarColor = AVATAR_COLORS[l.id % AVATAR_COLORS.length];
              return (
                <Box key={l.id} className={`flex flex-col items-center gap-3 ${m.order}`}>
                  <Text as="span" className="text-2xl">{m.icon}</Text>
                  <Avatar className={cn("ring-4", m.ring, realIdx === 0 ? "h-16 w-16" : "h-12 w-12")}>
                    <AvatarFallback className={`font-bold text-white ${avatarColor} ${realIdx === 0 ? "text-lg" : "text-sm"}`}>
                      {initials(l.name)}
                    </AvatarFallback>
                  </Avatar>
                  <Box className="text-center">
                    <Text as="p" className={`font-bold leading-tight ${realIdx === 0 ? "text-base" : "text-sm"}`}>{l.name}</Text>
                    <Text as="p" className="text-xs text-muted-foreground">{l.dept}</Text>
                    {l.job_role && <Text as="p" className="text-[10px] text-muted-foreground/70">{l.job_role}</Text>}
                    <Text as="p" className="text-lg font-extrabold text-navy mt-0.5">{l.score}</Text>
                    <Text as="p" className="text-[10px] text-muted-foreground uppercase tracking-wide">{t("podium.score")}</Text>
                  </Box>
                  <Box className={cn("w-20 rounded-t-lg", m.podiumH, m.bg, "border border-border")} />
                </Box>
              );
            })}
          </Box>
        </Card>
      )}

      {/* Full Rankings Table */}
      <Card className="overflow-x-auto">
        <Box className="px-6 py-4 border-b">
          <Text as="h3" className="text-base font-bold">{t("table.title")}</Text>
          <Text as="p" className="text-xs text-muted-foreground">{t("table.subtitle")}</Text>
        </Box>

        <Box className={cn(canScore ? ROW_GRID_ACTIONS : ROW_GRID, "px-5 py-2.5 border-b bg-muted/30")}>
          {["rank","learner","department","thisMonth","allTime","completion","score","badge", ...(canScore ? ["actions"] : [])].map((h) => (
            <Text key={h} as="span" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{t(`col.${h}`)}</Text>
          ))}
        </Box>

        {filtered.map((l, idx) => {
          const badge = getBadge(idx, l.score);
          const badgeCfg = BADGE_CFG[badge];
          const avatarColor = AVATAR_COLORS[l.id % AVATAR_COLORS.length];
          const completionBar = l.completionPct >= 80 ? "bg-navy" : l.completionPct >= 50 ? "bg-navy" : "bg-error";
          const scoreWidth = Math.round((l.score / topScore) * 100);
          return (
            <Box
              key={l.id}
              className={cn(
                canScore ? ROW_GRID_ACTIONS : ROW_GRID,
                "items-center px-5 py-3.5 border-b last:border-b-0 hover:bg-muted/20 transition-colors",
                idx < 3 && "bg-paper-cream"
              )}
            >
              <Box className="flex items-center justify-center">
                {idx < 3
                  ? <Text as="span" className="text-xl">{["🥇","🥈","🥉"][idx]}</Text>
                  : <Text as="span" className="text-sm font-bold text-muted-foreground">{idx + 1}</Text>}
              </Box>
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
              <Text as="span" className="text-sm font-bold text-navy">{tc("hoursUnit", { n: l.thisMonth })}</Text>
              <Text as="span" className="text-sm font-medium">{tc("hoursUnit", { n: l.allTime })}</Text>
              <Box className="flex items-center gap-2 pe-3">
                <Box className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                  <Box className={`h-full rounded-full ${completionBar}`} style={{ width: `${l.completionPct}%` }} />
                </Box>
                <Text as="span" className="text-xs font-semibold w-9 text-end">{l.completionPct}%</Text>
              </Box>
              <Box className="flex items-center gap-2">
                <Box className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                  <Box className="h-full rounded-full bg-navy" style={{ width: `${scoreWidth}%` }} />
                </Box>
                <Text as="span" className="text-xs font-bold w-8 text-end">{l.score}</Text>
              </Box>
              <Badge className={cn("text-[10px] font-semibold border w-fit whitespace-nowrap", badgeCfg.cls)}>
                {badgeCfg.prefix} {t(`badge.${badge}`)}
              </Badge>
              {canScore && (
                <Button
                  variant="outline"
                  className="h-11 w-fit gap-1.5 px-3 text-xs md:h-9"
                  aria-label={t("adjustAction", { name: l.name })}
                  onClick={() => setAdjustTarget(l)}
                >
                  <SlidersHorizontal aria-hidden className="h-3.5 w-3.5" />
                  {t("adjustShort")}
                </Button>
              )}
            </Box>
          );
        })}
      </Card>

      {canScore && (
        <>
          <PointAdjustmentsPanel refreshKey={adjustTick} onChanged={load} />
          <AdjustPointsDialog
            learner={adjustTarget ? { id: adjustTarget.id, name: adjustTarget.name } : null}
            currentTotal={typeof adjustTarget?.allTimePoints === "number" ? adjustTarget.allTimePoints : null}
            open={Boolean(adjustTarget)}
            onClose={() => setAdjustTarget(null)}
            onDone={() => { setAdjustTick((n) => n + 1); load(); }}
          />
        </>
      )}
      </>
      )}
      </Box>
    </Box>
  );
}
