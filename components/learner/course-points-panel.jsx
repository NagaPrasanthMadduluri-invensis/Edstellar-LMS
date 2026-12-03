"use client";

import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";

/**
 * "Points for this course" as an itemised list (learner audit, course page).
 *
 * It replaces the hero's formula line ("Course 100 · early +75 · assessments
 * +50 to +200"), which a learner had to decode. Each row is one way to earn,
 * with its condition and, for the early bonus, the date it runs out.
 *
 * Every number comes from the API's `reward` object, which is built from the
 * same constants the leaderboard pays out with (`modules/leaderboard/points.ts`
 * via `courseReward`). Nothing is typed here, so the panel cannot promise a
 * value the board does not pay. Course feedback (+15) is left out for the same
 * reason: the reward object does not carry it.
 *
 * @param {object} reward   The API reward object (completionPoints, earlyPoints,
 *                          assessmentCount, perAssessmentMin/Max, earnedPoints, maxPoints)
 * @param {{date: string, days: number}} [early] The early bonus while it can
 *                          still be won: its formatted last day and the days left
 *                          (`earlyBonus()` in lib/course-state.js, audit CD12)
 * @param {boolean} [earned] The course is complete, so a bonus still in the
 *                          reward was earned ("Finished early")
 * @param {boolean} [isSession]
 */
export function CoursePointsPanel({ reward, early = null, earned = false, isSession = false, className }) {
  const t = useTranslations("courses.points");
  if (!reward || reward.maxPoints <= 0) return null;

  const rows = [
    { key: "complete", label: isSession ? t("attend") : t("complete"), value: `+${reward.completionPoints}` },
  ];
  if (reward.earlyPoints > 0) {
    rows.push({
      key: "early",
      label: earned
        ? t("earlyEarned")
        : early
          ? t("earlyBy", { date: early.date, days: early.days })
          : t("early"),
      value: `+${reward.earlyPoints}`,
    });
  }
  if (reward.assessmentCount > 0) {
    rows.push({
      key: "assessment",
      label: t("assessment", { count: reward.assessmentCount }),
      value:
        reward.perAssessmentMin === reward.perAssessmentMax
          ? `+${reward.perAssessmentMin}`
          : t("range", { min: reward.perAssessmentMin, max: reward.perAssessmentMax }),
    });
  }

  return (
    <Box as="section" aria-labelledby="course-points" className={cn("rounded-xl border border-line bg-surface p-4", className)}>
      <Text as="h2" id="course-points" className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-ink">
        <Sparkles aria-hidden className="h-4 w-4 text-warning" />
        {t("heading")}
      </Text>
      <Box as="ul">
        {rows.map((r) => (
          <Box as="li" key={r.key} className="flex items-baseline justify-between gap-3 border-b border-line py-2 text-[12.5px] last:border-0">
            <Text as="span" className="text-text-2">{r.label}</Text>
            <Text as="span" className="shrink-0 font-semibold tabular-nums text-ink">{r.value}</Text>
          </Box>
        ))}
      </Box>
      <Box className="mt-2 flex items-baseline justify-between gap-3 border-t border-line pt-2 text-[13px]">
        <Text as="span" className="font-semibold text-ink">{t("earnedSoFar")}</Text>
        <Text as="span" className="font-bold tabular-nums text-ink">
          {t("ofUpTo", { earned: reward.earnedPoints, max: reward.maxPoints })}
        </Text>
      </Box>
    </Box>
  );
}
