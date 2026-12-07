"use client";

import { apiClient } from "@/lib/api-client";
import { useEffect, useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Trophy, Zap, Target, Star, Info, Sparkles, EyeOff, Medal, Award, PauseCircle } from "lucide-react";
import { fetchKudosLeaderboard } from "@/services/api/learner/community-api";
import { rankAllTime } from "@/lib/leaderboard";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { BRAND } from "@/lib/brand";
import { UserAvatar } from "@/components/shared/user-avatar";

/* ── helpers ── */
function Initials({ name, color, size = "md" }) {
  const sz = size === "lg" ? "w-16 h-16 text-xl" : size === "sm" ? "w-8 h-8 text-xs" : "w-10 h-10 text-sm";
  return (
    <Box className={cn("rounded-full flex items-center justify-center font-bold text-white shrink-0", sz)} style={{ background: color }}>
      {name}
    </Box>
  );
}

/* The learner's uploaded profile picture when they have one (My Profile),
   otherwise the coloured initials the board has always shown. */
function PersonAvatar({ avatarUrl, initials, color, name, size = "md" }) {
  if (avatarUrl) {
    const sz = size === "lg" ? "h-16 w-16" : size === "sm" ? "h-8 w-8" : "h-10 w-10";
    return <UserAvatar src={avatarUrl} name={name} className={cn(sz, "shrink-0")} />;
  }
  return <Initials name={initials} color={color} size={size} />;
}

function MedalBadge({ rank }) {
  // Lucide medals in palette hues (gold = warning, silver = grey, bronze =
  // rust), never emoji (design-status-and-surfaces §10.3.1.6).
  const medal = { 1: "text-warning", 2: "text-text-3", 3: "text-rust" }[rank];
  if (medal) return <Medal aria-label={`#${rank}`} className={cn("h-5 w-5", medal)} />;
  return <Text as="span" className="text-xs font-bold text-muted-foreground w-5 text-center">{rank}</Text>;
}

function PodiumMedal({ pos }) {
  if (pos === 1) return (
    <Box className="w-7 h-7 rounded-full bg-navy border-2 border-border flex items-center justify-center text-white text-xs font-extrabold shadow-md">1</Box>
  );
  if (pos === 2) return (
    <Box className="w-7 h-7 rounded-full bg-ink/45 border-2 border-border flex items-center justify-center text-white text-xs font-extrabold shadow-md">2</Box>
  );
  return (
    <Box className="w-7 h-7 rounded-full bg-navy border-2 border-border flex items-center justify-center text-white text-xs font-extrabold shadow-md">3</Box>
  );
}

const PODIUM_CFG = {
  1: { border: "border-border", bg: "bg-paper-cream", pointsColor: "text-ink/70", ribbonColor: BRAND.navy, height: "h-36" },
  2: { border: "border-border",  bg: "bg-paper-warm",  pointsColor: "text-ink/60",  ribbonColor: BRAND.accent, height: "h-28" },
  3: { border: "border-border", bg: "bg-paper-cream",pointsColor: "text-ink/70",ribbonColor: BRAND.navy, height: "h-24" },
};

const RECOGNITION_CFG = {
  learnerOfMonth:   { icon: Star, border: "border-s-amber-400",  iconBg: "bg-paper-cream", tag: "text-ink/70" },
  quickLearner:     { icon: Zap, border: "border-s-purple-400", iconBg: "bg-paper-cream",tag: "text-navy" },
  assessmentTopper: { icon: Target, border: "border-s-red-400",    iconBg: "bg-error/10",   tag: "text-error"   },
};

/* ── Skeleton ── */
function LBSkeleton() {
  return (
    <Box className="space-y-5">
      <Skeleton className="h-20 rounded-xl" />
      <Box className="grid grid-cols-1 md:grid-cols-3 gap-4">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</Box>
      <Skeleton className="h-56 rounded-xl" />
      <Skeleton className="h-64 rounded-xl" />
    </Box>
  );
}

/**
 * What actually earns points, straight from the API.
 *
 * The rules are NOT written here. They arrive from
 * `modules/leaderboard/points.ts`, which is the same file the board pays
 * out with — so the table and the arithmetic cannot drift. A hardcoded
 * price list beside a live formula is the screen that lies (§10.3.1.2),
 * and it fails worst here: a learner who reads a value they never receive
 * stops believing the whole board.
 *
 * The reference design's rules, minus its four community actions — there
 * is no community feature, so those are absent rather than shown at zero,
 * the same call §10.3.1.21 makes for the webinar column. Every row that
 * does appear is paid by `LeaderboardRepository.pointEvents`.
 */
/* Points switched off by the L&D team: said once, plainly, wherever points
   would otherwise show as 0 with no explanation. */
function PausedNotice({ className }) {
  const t = useTranslations("progress.leaderboard.how.paused");
  return (
    <Box role="status" className={cn("flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-4", className)}>
      <PauseCircle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-navy" />
      <Box className="min-w-0">
        <Text as="p" className="text-sm font-semibold">{t("title")}</Text>
        <Text as="p" className="text-xs text-text-2">{t("body")}</Text>
      </Box>
    </Box>
  );
}

function HowPointsWork({ rules = [], notes = [], scoring = null }) {
  const t = useTranslations("progress.leaderboard.how");
  if (scoring?.paused) return <PausedNotice />;
  const allNotes = [...notes, scoring?.locked ? t("lockedNote") : t("unlockedNote")];
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <Box className="border-b border-line px-4 py-3">
        <Text as="h3" className="text-sm font-semibold">{t("title")}</Text>
        <Text as="p" className="mt-0.5 text-[11px] text-text-3">
          {t("sub")}
        </Text>
      </Box>

      <Box className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-surface-2">
            <tr>
              <th className="px-3 py-2 ps-4 text-start text-[10px] font-semibold uppercase tracking-wider text-text-3">{t("activity")}</th>
              <th className="px-3 py-2 text-start text-[10px] font-semibold uppercase tracking-wider text-text-3">{t("earnedBy")}</th>
              <th className="px-3 py-2 pe-4 text-end text-[10px] font-semibold uppercase tracking-wider text-text-3">{t("points")}</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.key} className="border-t border-line align-top">
                <td className="py-3 ps-4 pe-3 font-semibold whitespace-nowrap">{r.activity}</td>
                <td className="px-3 py-3 text-text-2">
                  {r.earnedBy}
                  {/* The surprising half of a rule belongs beside it, not in
                      a footnote nobody reaches — "you already passed this"
                      is the single most common reason a score does not move. */}
                  {r.note && (
                    <Text as="p" className="mt-1 text-[11px] text-text-3">{r.note}</Text>
                  )}
                </td>
                <td className="py-3 ps-3 pe-4 text-end whitespace-nowrap">
                  {r.points === null ? (
                    <Text as="span" className="text-[11px] font-medium text-text-2">
                      {r.pointsLabel || t("varies")}
                    </Text>
                  ) : (
                    <Text as="span" className="text-sm font-bold text-accent-blue">+{r.points}</Text>
                  )}
                </td>
              </tr>
            ))}
            {rules.length === 0 && (
              <tr><td colSpan={3} className="py-8 text-center text-xs text-text-3">
                {t("unavailable")}
              </td></tr>
            )}
          </tbody>
        </table>
      </Box>

      {allNotes.length > 0 && (
        <Box className="space-y-1.5 border-t border-line bg-surface-2 px-4 py-3">
          {allNotes.map((n) => (
            <Box key={n} className="flex items-start gap-2">
              <Info className="mt-px h-3 w-3 shrink-0 text-text-3" />
              <Text as="p" className="text-[11px] text-text-2">{n}</Text>
            </Box>
          ))}
        </Box>
      )}
    </Card>
  );
}

/* The Kudos leaderboard — most kudos received, separate from the points race.
   Filtered by department to match the Rankings tab. */
function KudosBoard({ deptFilter = "All Departments" }) {
  const t = useTranslations("progress.leaderboard.kudos");
  const tc = useTranslations("progress.common");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    fetchKudosLeaderboard().then(setData).catch((e) => setError(e.message));
  }, []);
  if (error) return <Card className="p-6 text-center"><Text as="p" className="text-sm text-error">{error}</Text></Card>;
  if (!data) return <Card className="p-6"><Skeleton className="h-40 w-full" /></Card>;
  const entries = (data.entries || [])
    .filter((e) => deptFilter === "All Departments" || e.department === deptFilter)
    // Re-number within the filtered set so ranks read 1..N, not the global rank.
    .map((e, i) => ({ ...e, rank: i + 1 }));
  if (entries.length === 0) {
    return (
      <Card className="p-10 text-center">
        <Sparkles className="mx-auto h-8 w-8 text-ink/30" />
        <Text as="p" className="mt-3 font-semibold text-ink">{t("emptyTitle")}</Text>
        <Text as="p" className="mt-1 text-sm text-ink/60">
          {t("emptyBody")}
        </Text>
      </Card>
    );
  }
  return (
    <Card className="p-0 overflow-hidden">
      <Box className="border-b border-line px-5 py-3">
        <Text as="p" className="text-sm font-bold text-ink">{t("title")}</Text>
        <Text as="p" className="text-xs text-text-2">{t("sub")}</Text>
      </Box>
      <Box>
        {entries.map((e) => (
          <Box
            key={e.userId}
            className={cn(
              "flex items-center gap-3 border-b border-line px-5 py-3 last:border-0",
              e.isYou && "bg-paper-cream",
            )}
          >
            <MedalBadge rank={e.rank} />
            <UserAvatar src={e.avatarUrl} name={e.name} className="h-8 w-8 shrink-0" />
            <Box className="min-w-0 flex-1">
              <Box className="flex items-center gap-1.5">
                <Text as="p" className={cn("text-sm font-semibold", e.isYou && "text-navy")}>{e.name}</Text>
                {e.isYou && <Badge className="text-[9px] px-1.5 py-0 bg-navy text-white border-0">{tc("you")}</Badge>}
              </Box>
              {e.department && <Text as="p" className="text-xs text-text-3">{e.department}</Text>}
            </Box>
            <Text as="span" className="inline-flex items-center gap-1 text-sm font-bold text-success">
              <Sparkles className="h-3.5 w-3.5" />{e.received}
            </Text>
          </Box>
        ))}
      </Box>
    </Card>
  );
}

const LB_TABS = [
  { key: "rankings", icon: Trophy },
  { key: "points", icon: Star },
  { key: "kudos", icon: Sparkles },
];

/*
 * Leaderboard privacy (0064). Everything here is read from the API's
 * `privacy` block; the browser decides nothing about who is visible.
 * An opted-out learner is told so, with their own points, because they are
 * absent from every list on this page. The count of colleagues who opted out
 * is shown as a number only, never as names.
 */
function PrivacyStrip({ privacy }) {
  const t = useTranslations("progress.leaderboard.privacy");
  if (!privacy) return null;
  const { you, hiddenCount } = privacy;
  if (you?.hidden) {
    return (
      <Card className="flex flex-row items-start gap-3 border-accent-blue/30 bg-accent-tint p-4">
        <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-accent-blue" />
        <Box>
          <Text as="p" className="text-sm font-semibold text-ink">
            {t("hiddenTitle")}
          </Text>
          <Text as="p" className="mt-0.5 text-[13px] text-text-2">
            {t("hiddenBody", { all: you.allTimePoints, month: you.monthPoints })}
          </Text>
        </Box>
      </Card>
    );
  }
  if (hiddenCount > 0) {
    return (
      <Text as="p" className="flex items-center gap-1.5 text-xs text-text-3">
        <EyeOff className="h-3.5 w-3.5" />
        {t("hiddenCount", { count: hiddenCount })}
      </Text>
    );
  }
  return null;
}

export function LeaderboardContent() {
  const t = useTranslations("progress.leaderboard");
  const tc = useTranslations("progress.common");
  const { user } = useAuth();
  const [data, setData]   = useState(null);
  const [error, setError] = useState(null);
  // The organization has switched the leaderboard off (0064): the API answers
  // 403, the same way the community does when it is off.
  const [disabled, setDisabled] = useState(false);
  const [tab, setTab]         = useState("rankings"); // rankings | points
  const [period, setPeriod]   = useState("alltime"); // alltime | month
  const [deptFilter, setDeptFilter] = useState("All Departments");

  useEffect(() => {
    if (!user) return;
    apiClient("/api/learner/leaderboard")
      .then(setData)
      .catch((e) => {
        if (e.status === 403) setDisabled(true);
        else setError(e.message);
      });
  }, [user]);

  // Everyone in the chosen department (or all), shared by the podium and table
  // so the two can never disagree about who the department's top learners are.
  const deptList = useMemo(() => {
    if (!data) return [];
    return deptFilter === "All Departments"
      ? data.allLearners
      : data.allLearners.filter((l) => l.dept === deptFilter);
  }, [data, deptFilter]);

  // The all-time hybrid order (§10.5) over the department — the podium reads it,
  // and the table reads it whenever the period is all-time.
  const rankedAllTime = useMemo(() => rankAllTime(deptList), [deptList]);

  const filteredRankings = useMemo(() => {
    const list =
      period === "month"
        ? [...deptList].sort((a, b) => b.monthPoints - a.monthPoints || b.badges - a.badges)
        : rankedAllTime;
    return list.map((l, i) => ({ ...l, displayRank: i + 1 }));
  }, [deptList, rankedAllTime, period]);

  // The podium is the department's all-time top 3, laid out 2 · 1 · 3 — derived
  // from the same ranking as the table, so filtering moves both together.
  const podiumEntries = useMemo(() => {
    const t = rankedAllTime.slice(0, 3);
    return [
      t[1] ? { ...t[1], podiumPos: 2 } : null,
      t[0] ? { ...t[0], podiumPos: 1 } : null,
      t[2] ? { ...t[2], podiumPos: 3 } : null,
    ].filter(Boolean);
  }, [rankedAllTime]);

  if (disabled) return (
    <Card className="p-10 text-center">
      <Trophy className="mx-auto h-8 w-8 text-ink/30" />
      <Text as="p" className="mt-3 font-semibold text-ink">{t("disabledTitle")}</Text>
      <Text as="p" className="mt-1 text-sm text-ink/60">
        {t("disabledBody")}
      </Text>
    </Card>
  );
  if (error) return (
    <Card className="p-8 text-center">
      <Text as="p" className="text-error text-sm">{error}</Text>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => window.location.reload()}>{tc("retry")}</Button>
    </Card>
  );
  if (!data) return <LBSkeleton />;

  const { recognition, departments } = data;

  return (
    <Box className="space-y-5">

      {/* ── Tabs. Rankings is the page as it was; the second answers the
             question the first one provokes. The department filter is page-level
             so it governs the podium, the table AND the Kudos board together. ── */}
      <Box className="flex flex-wrap items-center justify-between gap-2 border-b border-line">
        <Box className="flex">
        {LB_TABS.map(({ key, icon: Icon }) => (
          <Button
            key={key}
            variant="ghost" size="sm"
            onClick={() => setTab(key)}
            className={cn(
              "-mb-px h-9 cursor-pointer gap-1.5 border-b-2 px-4 text-xs font-medium",
              tab === key
                ? "border-accent-blue text-accent-blue hover:bg-transparent"
                : "border-transparent text-text-2 hover:bg-surface-2",
            )}
          >
            <Icon className="h-3.5 w-3.5" />{t(`tabs.${key}`)}
          </Button>
        ))}
        </Box>
        {tab !== "points" && departments.length > 1 && (
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label={t("filterDept")}
            className="mb-1 rounded-lg border bg-white px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-navy"
          >
            {departments.map((d) => (
              <option key={d} value={d}>{d === "All Departments" ? tc("allDepartments") : d}</option>
            ))}
          </select>
        )}
      </Box>

      {tab === "points" ? (
        <HowPointsWork rules={data.pointRules} notes={data.pointNotes} scoring={data.scoring} />
      ) : tab === "kudos" ? (
        <>
          <PrivacyStrip privacy={data.privacy} />
          <KudosBoard deptFilter={deptFilter} />
        </>
      ) : (
      <>
      <PrivacyStrip privacy={data.privacy} />
      {data.scoring?.paused && <PausedNotice />}

      {/* ── This Month's Recognition ── */}
      <Box>
        <Text as="h2" className="mb-3 text-[15px] font-semibold leading-snug text-ink">
          {t("recognition.title")}
        </Text>
        <Box className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {(["learnerOfMonth", "quickLearner", "assessmentTopper"]).map((key) => {
            const rec = recognition[key];
            const cfg = RECOGNITION_CFG[key];
            return (
              <Card key={key} className={cn("gap-0 p-4 border-s-4", cfg.border)}>
                <Box className="flex items-center gap-1.5 mb-2">
                  <cfg.icon aria-hidden className="h-4 w-4 text-ink" />
                  <Text as="p" className={cn("text-[10px] font-bold tracking-widest uppercase", cfg.tag)}>
                    {t(`recognition.${key}`)}
                  </Text>
                </Box>
                {rec ? (
                  <>
                    <Box className="flex items-center gap-1.5">
                      <Text as="h3" className="text-base font-extrabold">{rec.name}</Text>
                      {rec.isYou && <Badge className="text-[9px] px-1.5 py-0 bg-navy text-white border-0 shrink-0">{tc("you")}</Badge>}
                    </Box>
                    <Text as="p" className="text-xs text-muted-foreground mt-0.5">
                      {key === "learnerOfMonth"   && t("recognition.pointsBadges", { points: rec.points, badges: rec.badges })}
                      {key === "quickLearner"     && t("recognition.coursesCompleted", { count: rec.coursesThisMonth })}
                      {key === "assessmentTopper" && t("recognition.attempts", { attempts: rec.attemptsPerPass, passed: rec.passed })}
                      {key === "assessmentTopper" && t("recognition.avgScore", { score: rec.avgScore })}
                    </Text>
                  </>
                ) : (
                  <Text as="p" className="text-xs text-muted-foreground">{t("recognition.noData")}</Text>
                )}
              </Card>
            );
          })}
        </Box>
      </Box>

      {/* ── Podium ── */}
      <Box className="flex items-end justify-center gap-4 pt-4 pb-2">
        {podiumEntries.map((p) => {
          const cfg = PODIUM_CFG[p.podiumPos];
          return (
            <Box key={p.id} className="flex flex-col items-center gap-2 w-36">
              {/* avatar + medal */}
              <Box className="relative">
                <PersonAvatar avatarUrl={p.avatarUrl} initials={p.initials} color={p.color} name={p.name} size="lg" />
                <Box className="absolute -top-2 -end-2">
                  <PodiumMedal pos={p.podiumPos} />
                </Box>
              </Box>
              <Box className="text-center">
                <Box className="flex items-center justify-center gap-1">
                  <Text as="p" className="text-sm font-bold leading-tight">{p.name}</Text>
                  {p.isYou && <Badge className="text-[9px] px-1 py-0 bg-navy text-white border-0">{tc("you")}</Badge>}
                </Box>
                <Text as="p" className="text-xs text-muted-foreground">{p.dept}</Text>
              </Box>
              {/* points box */}
              <Box className={cn("w-full rounded-xl border-2 flex flex-col items-center py-4 px-3", cfg.border, cfg.bg, cfg.height)}>
                <Text as="h2" className={cn("text-2xl font-extrabold leading-none", cfg.pointsColor)}>{p.allTimePoints}</Text>
                <Text as="p" className="text-[10px] font-bold tracking-widest uppercase text-muted-foreground mt-1">{t("points")}</Text>
                <Text as="p" className="mt-2 inline-flex items-center gap-1 text-sm" aria-label={t("full.badgeCount", { count: p.badges })}><Award aria-hidden className="h-4 w-4 text-warning" />{p.badges}</Text>
              </Box>
            </Box>
          );
        })}
      </Box>

      {/* ── Full Rankings ── */}
      <Card className="p-5">
        <Box className="flex items-center justify-between flex-wrap gap-3 mb-4">
          <Box>
            <Text as="h3" className="text-base font-semibold">{t("full.title")}</Text>
            <Text as="p" className="text-xs text-muted-foreground">{period === "alltime" ? t("full.allTimeSub") : t("full.monthSub")}</Text>
          </Box>
          <Box className="flex items-center gap-2 flex-wrap">
            {/* Period toggle */}
            <Box className="flex rounded-lg border overflow-hidden text-xs">
              <button
                type="button"
                onClick={() => setPeriod("alltime")}
                className={cn("px-4 py-1.5 font-semibold transition-colors", period === "alltime" ? "bg-navy text-white" : "bg-white text-muted-foreground hover:bg-muted")}
              >
                {t("full.allTime")}
              </button>
              <button
                type="button"
                onClick={() => setPeriod("month")}
                className={cn("px-4 py-1.5 font-semibold transition-colors", period === "month" ? "bg-navy text-white" : "bg-white text-muted-foreground hover:bg-muted")}
              >
                {t("full.month")}
              </button>
            </Box>
          </Box>
        </Box>

        <Box className="overflow-x-auto -mx-5">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-start text-[11px] font-semibold text-muted-foreground py-2 ps-5 pe-3 w-16">{t("full.rank")}</th>
                <th className="text-start text-[11px] font-semibold text-muted-foreground py-2 px-3">{t("full.learner")}</th>
                <th className="text-start text-[11px] font-semibold text-muted-foreground py-2 px-3">{t("full.department")}</th>
                <th className="text-start text-[11px] font-semibold text-muted-foreground py-2 px-3">{t("full.badges")}</th>
                <th className="text-start text-[11px] font-semibold text-muted-foreground py-2 px-3">{t("full.completion")}</th>
                <th className="text-start text-[11px] font-semibold text-muted-foreground py-2 ps-3 pe-5">{t("full.pointsCol")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredRankings.map((l) => (
                <tr
                  key={l.id}
                  className={cn(
                    "border-b last:border-0 transition-colors",
                    l.isYou ? "bg-paper-cream" : "hover:bg-muted/20"
                  )}
                >
                  <td className="py-3 ps-5 pe-3">
                    <MedalBadge rank={l.displayRank} />
                  </td>
                  <td className="py-3 px-3">
                    <Box className="flex items-center gap-3">
                      <PersonAvatar avatarUrl={l.avatarUrl} initials={l.initials} color={l.color} name={l.name} size="sm" />
                      <Box className="flex items-center gap-1.5 flex-wrap">
                        <Text as="p" className={cn("text-sm font-semibold", l.isYou && "text-navy")}>{l.name}</Text>
                        {l.isYou && (
                          <Badge className="text-[9px] px-1.5 py-0 bg-navy text-white border-0 shrink-0">{tc("you")}</Badge>
                        )}
                      </Box>
                    </Box>
                  </td>
                  <td className="py-3 px-3 text-sm text-muted-foreground">{l.dept}</td>
                  <td className="py-3 px-3 text-sm">
                    {l.badges > 0 ? <Text as="span" className="inline-flex items-center gap-1 text-[length:inherit] text-inherit" aria-label={t("full.badgeCount", { count: l.badges })}><Award aria-hidden className="h-3.5 w-3.5 text-warning" />{l.badges}</Text> : <Text as="span" className="text-muted-foreground/40">—</Text>}
                  </td>
                  <td className="py-3 px-3 text-sm font-medium">{l.completionPct ?? 0}%</td>
                  <td className="py-3 ps-3 pe-5">
                    <Text as="p" className={cn("text-sm font-bold", l.isYou ? "text-navy" : "text-navy")}>
                      {period === "alltime" ? l.allTimePoints : l.monthPoints}
                    </Text>
                  </td>
                </tr>
              ))}
              {filteredRankings.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-muted-foreground">{t("full.none")}</td>
                </tr>
              )}
            </tbody>
          </table>
        </Box>
      </Card>

      </>
      )}
    </Box>
  );
}
