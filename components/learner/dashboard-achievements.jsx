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
 * Home: Achievements, the first block under the greeting.
 *
 * Six small BENTO tiles (2026-12-01 restyle, ui-ux-pro-max "Bento Box Grid":
 * modular tiles, generous radius, soft shadow, a lift on hover, a staggered
 * entrance). Each tile owns one colour from the palette, painted as a soft
 * wash with the figure large and the label beside an icon blob, so the row
 * reads as a set of trophies rather than a table of numbers.
 *
 * Every figure is READ, never derived here:
 *   points + this month and rank: the shared leaderboard standings; a null
 *     rank is an em dash with the reason (opted out, or the board is off, 0064);
 *   badges, streak, certificates: the dashboard payload;
 *   skills: the same rows as My Progress's "My skills" (its own small fetch).
 * Each tile links to the page that owns its number where there is one.
 */
const TONE = {
  accent:  { wash: "from-accent-tint to-white/60",       blob: "bg-accent-blue text-white" },
  warning: { wash: "from-warning/15 to-white/60",        blob: "bg-warning text-white" },
  rust:    { wash: "from-rust/12 to-white/60",           blob: "bg-rust text-white" },
  success: { wash: "from-success/12 to-white/60",        blob: "bg-success text-white" },
  navy:    { wash: "from-navy/10 to-white/60",           blob: "bg-navy text-white" },
};

export function DashboardAchievements({
  points = 0, pointsThisMonth = 0, pointsPaused = false, rank = null, rankOf = 0, boardOn = true,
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
      key: "points", icon: Sparkles, tone: "accent", href: "/leaderboard",
      value: points, label: t("points"),
      sub: pointsPaused
        ? tg("pointsPaused")
        : pointsThisMonth > 0 ? t("thisMonth", { points: pointsThisMonth }) : tg("pointsSub"),
    },
    {
      key: "rank", icon: Trophy, tone: "warning", href: "/leaderboard",
      value: rank == null ? "—" : `#${rank}`,
      label: rank != null ? t("rank") : boardOn ? t("hidden") : t("boardOff"),
      sub: rank != null && rankOf ? tg("rankOf", { count: rankOf }) : tg("rankNone"),
    },
    {
      key: "badges", icon: Medal, tone: "rust", href: "/achievements",
      value: badges, label: t("badges"),
      sub: tg("badgesSub"),
    },
    {
      key: "streak", icon: Flame, tone: "warning", href: null,
      value: tu("days", { days: streak }), label: tg("streak"),
      sub: streak > 0 ? tg("streakOn") : tg("streakOff"),
    },
    {
      key: "certs", icon: Award, tone: "success", href: "/certifications",
      value: certCount, label: tg("certificates"),
      sub: certificates?.latest?.name ? tg("latest", { name: certificates.latest.name }) : tg("certificatesEmpty"),
    },
    {
      key: "skills", icon: GraduationCap, tone: "navy", href: "/progress",
      value: skills === null ? "…" : skills.length, label: tg("skills"),
      sub: newestSkill ? tg("latest", { name: newestSkill.skill }) : tg("skillsEmpty"),
    },
  ];

  return (
    // `data-achievements` is where a celebration lands and the gold frame
    // shows (achievement-celebration.jsx).
    <Box as="section" aria-labelledby="home-achievements" data-achievements className="space-y-2.5">
      <Box className="flex items-center justify-between gap-2 px-0.5">
        <Text as="h2" id="home-achievements" className="text-[15px] font-semibold leading-snug text-ink">
          {t("title")}
        </Text>
        <Link href="/achievements" className="shrink-0 text-[11.5px] font-bold text-accent-blue hover:underline">
          {tu("viewAllArrow")}
        </Link>
      </Box>
      <Box className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {cells.map((c, i) => {
          const tone = TONE[c.tone];
          const body = (
            <Box
              className={cn(
                "home-rise group relative flex h-full flex-col gap-3 overflow-hidden rounded-[20px] border border-white/70 bg-gradient-to-br p-4 shadow-[0_6px_20px_-12px_rgba(30,45,64,0.35)] transition-transform duration-200",
                tone.wash,
                c.href && "hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-14px_rgba(30,45,64,0.45)]",
              )}
              style={{ "--i": i }}
            >
              {/* Same order in every tile (audit D7): icon, label, value,
                  one sub-line. The label sat top-right and the value
                  bottom-left, and two tiles had no sub-line at all. */}
              <Box className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm", tone.blob)}>
                <c.icon className="h-4 w-4" aria-hidden />
              </Box>
              <Box className="min-w-0">
                <Text as="span" className="block truncate text-[11.5px] font-semibold text-text-2">{c.label}</Text>
                <Text as="span" className="mt-1 block font-mono text-[26px] font-extrabold leading-none tracking-tight text-ink">{c.value}</Text>
                <Text as="span" className="mt-1.5 block truncate text-[11px] text-text-2">{c.sub}</Text>
              </Box>
            </Box>
          );
          // `data-achievement-tile` is where that kind of achievement's
          // celebration lands and the box it leaves gold for the day.
          return c.href ? (
            <Link key={c.key} href={c.href} data-achievement-tile={c.key} className="block rounded-[20px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue">
              {body}
            </Link>
          ) : (
            <Box key={c.key} data-achievement-tile={c.key} className="rounded-[20px]">{body}</Box>
          );
        })}
      </Box>
    </Box>
  );
}
