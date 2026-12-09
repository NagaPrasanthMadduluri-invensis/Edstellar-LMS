"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight, Target, LayoutGrid } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { OrgGoalNote } from "@/components/shared/org-goal-note";
import { indiaParts } from "@/lib/dates";

/**
 * Two informative Home tiles (2026-12-01, ui-ux-pro-max chart guidance).
 *
 * THIS MONTH is a BULLET gauge: the bar is the hours learned this month, a
 * marker line is the goal, and the figure and target are printed beside it
 * ("Performance vs Target": label the number and the target, colour alone is
 * not enough). Under it, the PACE: this month's hours projected over the whole
 * month at the rate so far, and, when that falls short, the hours a week that
 * would still reach the goal. A projection is arithmetic on figures the page
 * already shows, not a new metric, and it says "on pace", never "you will".
 *
 * YOUR LEARNING is a WAFFLE: one square per assigned course, coloured
 * completed / in progress / not started, with each count written in the
 * legend ("Proportional": label every category, not just its colour).
 */
const MAX_SQUARES = 60;

/** Days in the India month `p` ({ year, month 1-12 }). */
function daysInMonth(p) {
  return new Date(Date.UTC(p.year, p.month, 0)).getUTCDate();
}

export function DashboardMonth({ hours = 0, goal = 10, stats = {} }) {
  const t = useTranslations("dashboard.home.month");
  const tu = useTranslations("dashboard.units");

  // Pace: hours per elapsed day, carried to the month's end.
  const now = indiaParts(new Date());
  const day = now.day;
  const total = daysInMonth(now);
  const projected = Math.round(((hours / Math.max(day, 1)) * total) * 10) / 10;
  const weeksLeft = Math.max((total - day) / 7, 1 / 7);
  const perWeek = Math.max(0, Math.round(((goal - hours) / weeksLeft) * 10) / 10);
  const reached = hours >= goal;
  // A projection from a few days is noise (one busy morning on the 1st
  // "projects" 37h). Under a week in, say what is left instead.
  const early = day < 7;
  const left = Math.max(0, Math.round((goal - hours) * 10) / 10);

  // Bullet scale: a little past the goal, so the marker never sits at the end.
  const scale = Math.max(goal * 1.25, hours, 1);
  const fillPct = Math.min((hours / scale) * 100, 100);
  const goalPct = (goal / scale) * 100;
  const tone = reached ? "bg-success" : early || projected >= goal ? "bg-accent-blue" : "bg-warning";

  // Waffle: one square per assigned course.
  const done = stats.completed_courses ?? 0;
  const going = stats.in_progress_courses ?? 0;
  const assigned = stats.assigned_courses ?? done + going + (stats.yet_to_start ?? 0);
  const waiting = Math.max(assigned - done - going, 0);
  const squares = [
    ...Array(done).fill("done"),
    ...Array(going).fill("going"),
    ...Array(waiting).fill("waiting"),
  ].slice(0, MAX_SQUARES);
  const SQUARE = { done: "bg-success", going: "bg-accent-blue", waiting: "bg-surface-3 ring-1 ring-inset ring-line" };

  return (
    <Box className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
      {/* This month */}
      <Box as="section" aria-labelledby="home-month" className="home-rise rounded-[20px] border border-white/70 bg-white/75 p-4 shadow-[0_6px_20px_-14px_rgba(30,45,64,0.4)] backdrop-blur" style={{ "--i": 2 }}>
        <Box className="mb-3 flex items-center justify-between gap-2">
          <Box className="flex items-center gap-2">
            <Box className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent-tint text-accent-blue">
              <Target className="h-3.5 w-3.5" aria-hidden />
            </Box>
            <Text as="h2" id="home-month" className="text-[13px] font-semibold text-ink">{t("title")}</Text>
          </Box>
          <Link href="/learning-hours" className="flex shrink-0 items-center gap-0.5 text-[11px] font-bold text-accent-blue hover:underline">
            {t("details")} <ChevronRight className="h-3 w-3 rtl:-scale-x-100" />
          </Link>
        </Box>
        <Box className="flex items-baseline gap-1.5">
          <Text as="span" className="font-mono text-[28px] font-extrabold leading-none text-ink">{tu("hours", { hours })}</Text>
          <Text as="span" className="text-xs text-text-2">{t("ofGoal", { goal })}</Text>
        </Box>
        <Box
          role="meter"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={hours}
          aria-label={t("title")}
          className="relative mt-3 h-3 rounded-full bg-surface-3"
        >
          <Box className={cn("h-full rounded-full transition-[width] duration-700", tone)} style={{ width: `${fillPct}%` }} />
          {/* The goal marker. */}
          <Box aria-hidden className="absolute -top-1 h-5 w-0.5 rounded bg-ink" style={{ insetInlineStart: `${goalPct}%` }} />
        </Box>
        <Text as="p" className="mt-2.5 text-[12px] leading-snug text-text-2">
          {reached
            ? t("reached")
            : early
              ? t("paceEarly", { left, perWeek })
              : projected >= goal
              ? t("paceAhead", { hours: projected })
              : t("paceBehind", { hours: projected, perWeek })}
        </Text>
        <OrgGoalNote className="mt-2" yearly={stats.yearly_hours_goal} monthly={goal} year={stats.goal_year} />
      </Box>

      {/* Your learning */}
      {assigned > 0 && (
        <Box as="section" aria-labelledby="home-mix" className="home-rise rounded-[20px] border border-white/70 bg-white/75 p-4 shadow-[0_6px_20px_-14px_rgba(30,45,64,0.4)] backdrop-blur" style={{ "--i": 3 }}>
          <Box className="mb-3 flex items-center gap-2">
            <Box className="flex h-7 w-7 items-center justify-center rounded-lg bg-success/12 text-success">
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden />
            </Box>
            <Box className="min-w-0">
              <Text as="h2" id="home-mix" className="text-[13px] font-semibold text-ink">{t("mixTitle")}</Text>
              <Text as="p" className="text-[10.5px] text-text-3">{t("mixCaption")}</Text>
            </Box>
          </Box>
          <Box aria-hidden className="flex flex-wrap gap-1.5">
            {squares.map((kind, i) => (
              <Box key={i} className={cn("h-4 w-4 rounded-[5px]", SQUARE[kind])} />
            ))}
          </Box>
          <Box as="ul" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-text-2">
            <Box as="li" className="flex items-center gap-1.5"><Box className="h-2.5 w-2.5 rounded-sm bg-success" />{t("mixDone", { count: done })}</Box>
            <Box as="li" className="flex items-center gap-1.5"><Box className="h-2.5 w-2.5 rounded-sm bg-accent-blue" />{t("mixGoing", { count: going })}</Box>
            <Box as="li" className="flex items-center gap-1.5"><Box className="h-2.5 w-2.5 rounded-sm bg-surface-3 ring-1 ring-inset ring-line" />{t("mixWaiting", { count: waiting })}</Box>
          </Box>
        </Box>
      )}
    </Box>
  );
}
