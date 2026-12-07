"use client";

import { apiClient } from "@/lib/api-client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Target, Zap, Trophy, Hash, BookOpen,
  GraduationCap, MessageSquare, Rocket, Crown,
  Lock, CheckCircle2, PauseCircle,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { historyLabel, signedPoints } from "@/lib/scoring";

/* ── Icon map ── */
const ICONS = {
  target:   Target,
  zap:      Zap,
  trophy:   Trophy,
  perfect:  Hash,
  books:    BookOpen,
  scholar:  GraduationCap,
  feedback: MessageSquare,
  rocket:   Rocket,
  crown:    Crown,
};

/*
 * ── Tier config ──
 * An earned badge is worth seeing from across the room, so each tier carries
 * its own colour from the Spectra palette rather than the four shades of grey
 * it used to be. These are palette hues (§10.1) re-used as an EARNED-STATE axis,
 * the same licence §10.1.1 takes for learning types — not new colours: rust for
 * bronze, slate blue for silver, the warning ochre for gold, accent-blue for
 * platinum. Each tier gets a tinted ring, a tinted icon well and a coloured
 * icon; a LOCKED badge stays grey and dimmed, so colour reads as "earned".
 */
const TIER_CFG = {
  BRONZE:   { color: "text-rust",        border: "border-rust/40",        iconBg: "bg-rust/10",        iconColor: "text-rust"        },
  SILVER:   { color: "text-navy/70",     border: "border-navy/25",        iconBg: "bg-navy/10",        iconColor: "text-navy/70"     },
  GOLD:     { color: "text-warning",     border: "border-warning/45",     iconBg: "bg-warning/15",     iconColor: "text-warning"     },
  PLATINUM: { color: "text-accent-blue", border: "border-accent-blue/40", iconBg: "bg-accent-tint",    iconColor: "text-accent-blue" },
};

/*
 * An earned badge with no tier (two of them) would otherwise stay grey — the
 * one thing this change is undoing — so it gets a colour too: the success green,
 * which reads as an achievement and is distinct from the four tier hues.
 */
const DEFAULT_EARNED = {
  color: "text-success", border: "border-success/40", iconBg: "bg-success/12", iconColor: "text-success",
};

/* ── Single badge card ── */

/**
 * A catalogue badge's name and description in the viewer's language (the
 * twelve in server/src/common/badges.ts), falling back to what the API sent
 * for anything else (a path badge is named after its path).
 */
function useBadgeText() {
  const t = useTranslations("progress");
  return {
    title: (b) => (t.has(`badgeCatalogue.${b.id}.title`) ? t(`badgeCatalogue.${b.id}.title`) : b.title),
    desc: (b) => (t.has(`badgeCatalogue.${b.id}.desc`) ? t(`badgeCatalogue.${b.id}.desc`) : b.desc),
    hint: (b) => {
      const p = b.hint_params;
      return p && t.has(`badgeHint.${p.metric}`) ? t(`badgeHint.${p.metric}`, p) : b.hint;
    },
  };
}

function BadgeCard({ badge }) {
  const t = useTranslations("progress.achievements");
  const bt = useBadgeText();
  const Icon  = ICONS[badge.icon] || Trophy;
  const tier  = badge.tier ? TIER_CFG[badge.tier] : null;
  const earned = badge.earned;
  // What paints an EARNED badge: its tier's palette, or the green fallback for a
  // tierless one. A locked badge ignores this and stays grey/dimmed.
  const skin  = tier ?? DEFAULT_EARNED;

  return (
    <Card className={cn(
      "flex flex-col items-center p-5 gap-3 relative transition-all",
      earned ? `border-2 ${skin.border}` : "border",
      !earned && "opacity-60"
    )}>
      {/* tier label */}
      {tier && (
        <Text as="span" className={cn("absolute top-3 end-3 text-[10px] font-extrabold tracking-wider", tier.color)}>
          {t(`tier.${badge.tier}`)}
        </Text>
      )}

      {/* icon */}
      <Box className={cn(
        "w-14 h-14 rounded-full flex items-center justify-center",
        earned ? skin.iconBg : "bg-muted"
      )}>
        <Icon className={cn(
          "h-7 w-7",
          earned ? skin.iconColor : "text-muted-foreground/40"
        )} />
      </Box>

      {/* title + desc */}
      <Box className="text-center">
        <Text as="h4" className="text-sm font-bold leading-snug">{bt.title(badge)}</Text>
        <Text as="p" className="text-[11px] text-muted-foreground mt-1 leading-snug">{bt.desc(badge)}</Text>
      </Box>

      {/* status */}
      {earned ? (
        <Box className="flex items-center gap-1">
          <CheckCircle2 className={cn("h-3.5 w-3.5", skin.color)} />
          <Text as="span" className={cn("text-[11px] font-bold", skin.color)}>{t("earned")}</Text>
        </Box>
      ) : (
        <Box className="flex items-center gap-1">
          <Lock className="h-3 w-3 text-muted-foreground/50" />
          <Text as="span" className="text-[11px] text-muted-foreground/50">{t("locked")}</Text>
        </Box>
      )}
    </Card>
  );
}

/* ── Skeleton ── */
function AchievementsSkeleton() {
  return (
    <Box className="space-y-5">
      <Skeleton className="h-20 rounded-xl" />
      <Box className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {[...Array(8)].map((_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)}
      </Box>
      <Skeleton className="h-48 rounded-xl" />
    </Box>
  );
}

/* ── Activity type config ── */
const ACTIVITY_CFG = {
  lesson:     { color: "text-navy"    },
  assessment: { color: "text-navy" },
};

export function AchievementsContent() {
  const t = useTranslations("progress.achievements");
  const bt = useBadgeText();
  const tc = useTranslations("progress.common");
  const { user } = useAuth();
  const [data, setData]   = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!user) return;
    apiClient("/api/learner/achievements")
      .then(setData)
      .catch((e) => setError(e.message));
  }, [user]);

  if (error) return (
    <Card className="p-8 text-center">
      <Text as="p" className="text-error text-sm">{error}</Text>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => window.location.reload()}>{tc("retry")}</Button>
    </Card>
  );
  if (!data) return <AchievementsSkeleton />;

  const { summary, badges, nextBadge, pointsHistory } = data;
  const NextIcon = nextBadge ? (ICONS[nextBadge.icon] || Zap) : Zap;

  return (
    <Box className="space-y-6">

      {/* ── Points switched off by the L&D team: totals read 0, history stays. ── */}
      {summary.pointsPaused && (
        <Box role="status" className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-4">
          <PauseCircle aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-navy" />
          <Box className="min-w-0">
            <Text as="p" className="text-sm font-semibold">{t("pausedTitle")}</Text>
            <Text as="p" className="text-xs text-text-2">{t("pausedBody")}</Text>
          </Box>
        </Box>
      )}

      {/* ── Hero stats banner ── */}
      <Box className="rounded-xl bg-navy px-4 py-5 flex flex-wrap items-center gap-4 sm:px-6">
        {/* 3 stats */}
        <Box className="flex flex-wrap items-center gap-y-3 basis-full sm:flex-1 sm:basis-auto">
          <Box className="pe-6">
            <Text as="p" className="text-3xl font-extrabold text-white leading-none">{summary.points}</Text>
            <Text as="p" className="text-[10px] font-bold tracking-widest uppercase text-white/70 mt-1">{t("totalPoints")}</Text>
          </Box>
          <Box className="w-px h-10 bg-white/20 me-6" />
          <Box className="pe-6">
            {/* No public rank when the board is off or the learner opted out (0064). */}
            <Text as="p" className="text-3xl font-extrabold text-white leading-none">
              {summary.rank == null ? "—" : `#${summary.rank}`}
            </Text>
            <Text as="p" className="text-[10px] font-bold tracking-widest uppercase text-white/70 mt-1">
              {summary.rank != null
                ? t("rankOf", { total: summary.rankOf })
                : summary.leaderboardEnabled === false
                  ? t("leaderboardOff")
                  : t("hiddenFromRanking")}
            </Text>
          </Box>
          <Box className="w-px h-10 bg-white/20 me-6" />
          <Box>
            <Text as="p" className="text-3xl font-extrabold text-white leading-none">{summary.earnedCount}</Text>
            <Text as="p" className="text-[10px] font-bold tracking-widest uppercase text-white/70 mt-1">{t("badgesEarned")}</Text>
          </Box>
        </Box>

        {/* next badge card */}
        {nextBadge && (
          <Box className="w-full bg-white/15 rounded-xl px-4 py-3 sm:w-auto sm:min-w-[180px] sm:max-w-[220px]">
            <Text as="p" className="text-[10px] font-bold tracking-widest uppercase text-white/60 mb-1.5">{t("nextBadge")}</Text>
            <Box className="flex items-center gap-2">
              <Box className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                <NextIcon className="h-4 w-4 text-paper" />
              </Box>
              <Box>
                <Text as="p" className="text-sm font-bold text-white leading-snug">{bt.title(nextBadge)}</Text>
                <Text as="p" className="text-[10px] text-white/70 leading-snug mt-0.5">{bt.hint(nextBadge)}</Text>
              </Box>
            </Box>
          </Box>
        )}
      </Box>

      {/* ── Badge Collection ── */}
      <Box>
        <Text as="h2" className="mb-4 text-[15px] font-semibold leading-snug text-ink">
          {t("collection")}
        </Text>
        <Box className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {badges.map((badge) => (
            <BadgeCard key={badge.id} badge={badge} />
          ))}
        </Box>
      </Box>

      {/* ── Points History ── */}
      <Box>
        <Text as="h2" className="mb-4 text-[15px] font-semibold leading-snug text-ink">
          {t("history")}
        </Text>
        <Card>
          {pointsHistory.length === 0 ? (
            <Box className="py-10 text-center">
              <Text as="p" className="text-sm text-muted-foreground">{t("noHistory")}</Text>
            </Box>
          ) : (
            <Box className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-start text-[11px] font-semibold text-muted-foreground py-3 px-5">{t("activity")}</th>
                    <th className="text-start text-[11px] font-semibold text-muted-foreground py-3 px-3">{t("detail")}</th>
                    <th className="text-start text-[11px] font-semibold text-muted-foreground py-3 px-3">{t("date")}</th>
                    <th className="text-end text-[11px] font-semibold text-muted-foreground py-3 px-5">{t("pointsCol")}</th>
                  </tr>
                </thead>
                <tbody>
                  {pointsHistory.map((row, i) => {
                    const cfg = ACTIVITY_CFG[row.type] || {};
                    // A manual adjustment reads "Awarded by L&D: <reason>" and may be negative.
                    const manual = historyLabel(row);
                    const pts = Number(row.points) || 0;
                    return (
                      <tr key={i} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                        <td className="py-3 px-5">
                          <Text as="p" className={cn("font-semibold text-sm", cfg.color)}>
                            {manual.kind === "plain" ? row.activity : t(`manual.${manual.kind}`, { reason: manual.reason })}
                          </Text>
                        </td>
                        <td className="py-3 px-3 text-muted-foreground max-w-[200px]">
                          <Text as="p" className="truncate text-sm">{manual.kind === "plain" ? row.detail : ""}</Text>
                        </td>
                        <td className="py-3 px-3 text-muted-foreground text-sm whitespace-nowrap">{row.date}</td>
                        <td className="py-3 px-5 text-end">
                          <Text as="span" className={cn("text-sm font-bold", pts < 0 ? "text-error" : "text-navy")}>{signedPoints(pts)}</Text>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Box>
          )}
        </Card>
      </Box>

    </Box>
  );
}
