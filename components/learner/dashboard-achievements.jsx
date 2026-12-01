"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Sparkles, Trophy, Medal, Flame, Award, GraduationCap } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { fetchMyCompetencies } from "@/services/api/learner/learner-api";

/**
 * Home: the Achievements strip, the first thing under the greeting.
 *
 * ONE row of six figures, replacing three stacks of tiles that repeated each
 * other (the hero chips, the Achievements card with four stat tiles, and "At a
 * glance"). Every figure is read, never derived here:
 *   points + points this month and rank: the shared leaderboard standings, so
 *     Home and the Leaderboard agree; a null rank is an em dash with the reason
 *     (opted out, or the board is off, 0064);
 *   badges, streak, certificates: the dashboard payload;
 *   skills: the same rows as My Progress's "My skills" (its own small fetch).
 *
 * It is one frosted band divided by hairlines, not six boxed cards: the figures
 * are one idea (what you have earned), so they read as one object. Each cell
 * links to the page that owns its number where there is one.
 */
export function DashboardAchievements({
  points = 0, pointsThisMonth = 0, rank = null, rankOf = 0, boardOn = true,
  badges = 0, streak = 0, certificates = null,
}) {
  const t = useTranslations("dashboard.home.achievements");
  const tg = useTranslations("dashboard.glance");
  const tu = useTranslations("dashboard.units");

  const [skills, setSkills] = useState(null);
  useEffect(() => {
    let cancelled = false;
    fetchMyCompetencies()
      .then((d) => { if (!cancelled) setSkills(d.competencies ?? []); })
      .catch(() => { if (!cancelled) setSkills([]); });
    return () => { cancelled = true; };
  }, []);

  const certCount = certificates?.count ?? 0;
  const newestSkill = skills?.length
    ? [...skills].sort((a, b) => String(b.earned_at).localeCompare(String(a.earned_at)))[0]
    : null;

  const cells = [
    {
      key: "points", icon: Sparkles, tone: "text-accent-blue bg-accent-tint", href: "/leaderboard",
      value: points, label: t("points"),
      sub: pointsThisMonth > 0 ? t("thisMonth", { points: pointsThisMonth }) : tg("pointsSub"),
    },
    {
      key: "rank", icon: Trophy, tone: "text-warning bg-warning/10", href: "/leaderboard",
      value: rank == null ? "—" : `#${rank}`,
      suffix: rank != null && rankOf ? `/ ${rankOf}` : null,
      label: rank != null ? t("rank") : boardOn ? t("hidden") : t("boardOff"),
    },
    {
      key: "badges", icon: Medal, tone: "text-rust bg-rust/10", href: "/achievements",
      value: badges, label: t("badges"),
    },
    {
      key: "streak", icon: Flame, tone: "text-warning bg-warning/10", href: null,
      value: tu("days", { days: streak }), label: tg("streak"),
      sub: streak > 0 ? tg("streakOn") : tg("streakOff"),
    },
    {
      key: "certs", icon: Award, tone: "text-success bg-success/10", href: "/certifications",
      value: certCount, label: tg("certificates"),
      sub: certificates?.latest?.name ? tg("latest", { name: certificates.latest.name }) : null,
    },
    {
      key: "skills", icon: GraduationCap, tone: "text-success bg-success/10", href: "/progress",
      value: skills === null ? "…" : skills.length, label: tg("skills"),
      sub: newestSkill ? tg("latest", { name: newestSkill.skill }) : null,
    },
  ];

  return (
    <Box as="section" aria-labelledby="home-achievements" className="space-y-2">
      <Box className="flex items-center justify-between gap-2 px-0.5">
        <Text as="h2" id="home-achievements" className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-ink/70">
          {t("title")}
        </Text>
        <Link href="/achievements" className="shrink-0 text-[11.5px] font-bold text-accent-blue hover:underline">
          {tu("viewAllArrow")}
        </Link>
      </Box>
      <Box className="glass grid grid-cols-2 overflow-hidden rounded-2xl sm:grid-cols-3 xl:grid-cols-6">
        {cells.map((c, i) => {
          const body = (
            <Box className="flex h-full items-center gap-3 px-4 py-3.5">
              <Box className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full", c.tone)}>
                <c.icon className="h-4 w-4" />
              </Box>
              <Box className="min-w-0">
                <Box className="flex items-baseline gap-1">
                  <Text as="span" className="font-mono text-[20px] font-extrabold leading-none text-ink">{c.value}</Text>
                  {c.suffix && <Text as="span" className="text-[11px] text-text-3">{c.suffix}</Text>}
                </Box>
                <Text as="span" className="mt-1 block truncate text-[11.5px] font-medium text-text-2">{c.label}</Text>
                {c.sub && <Text as="span" className="block truncate text-[10.5px] text-text-3">{c.sub}</Text>}
              </Box>
            </Box>
          );
          const edge = cn(
            "min-w-0 border-line/70",
            // hairlines between cells, whatever the column count
            i % 2 === 1 && "border-s sm:border-s-0",
            i % 3 !== 0 && "sm:border-s xl:border-s-0",
            i > 0 && "xl:border-s",
            i >= 2 && "border-t sm:border-t-0",
            i >= 3 && "sm:border-t xl:border-t-0",
          );
          return c.href ? (
            <Link key={c.key} href={c.href} className={cn(edge, "transition-colors hover:bg-white/40")}>{body}</Link>
          ) : (
            <Box key={c.key} className={edge}>{body}</Box>
          );
        })}
      </Box>
    </Box>
  );
}
