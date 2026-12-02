"use client";

import { useTranslations } from "next-intl";
import { GraduationCap } from "lucide-react";

import { Card } from "@/components/ui/card";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";

/**
 * Team Learning: each direct report's gained skills (manager view, 2026-12-01).
 * Read from the same `/api/learner/team` payload as the rest of the page, so
 * it covers exactly the people the manager already sees, nobody else. Held
 * skills only; the level is in words on each chip, never colour alone.
 */
const LEVEL_TONE = {
  advanced: "bg-success/12 text-success ring-success/25",
  intermediate: "bg-accent-tint text-accent-blue ring-accent-blue/20",
  beginner: "bg-surface-3 text-text-2 ring-line",
};
const LEVELS = ["beginner", "intermediate", "advanced"];

export function TeamSkills({ team = [] }) {
  const t = useTranslations("sessions.team.skills");
  const total = team.reduce((n, m) => n + (m.skills?.length ?? 0), 0);

  return (
    <Card className="gap-0 p-0">
      <Box className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <Text as="h3" className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
          <GraduationCap className="h-4 w-4 text-success" aria-hidden />
          {t("title")}
        </Text>
        <Text as="span" className="text-[11px] text-text-3">{t("summary", { count: total })}</Text>
      </Box>
      <Box as="ul" className="divide-y divide-line">
        {team.map((m) => (
          <Box as="li" key={m.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3">
            <Box className="w-44 shrink-0">
              <Text as="p" className="text-[12.5px] font-semibold text-ink">{m.name}</Text>
              <Text as="p" className="text-[10.5px] text-text-3">{t("held", { count: m.skills?.length ?? 0 })}</Text>
            </Box>
            <Box className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {(m.skills ?? []).length === 0 ? (
                <Text as="span" className="text-[11.5px] text-text-3">{t("none")}</Text>
              ) : (
                m.skills.map((s, i) => (
                  <Text
                    as="span"
                    key={`${s.skill}-${i}`}
                    title={s.sourceCourse ? t("from", { course: s.sourceCourse }) : undefined}
                    className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1", LEVEL_TONE[s.level] ?? LEVEL_TONE.beginner)}
                  >
                    {s.skill}
                    <Text as="span" className="text-[10px] font-normal opacity-80">
                      · {LEVELS.includes(s.level) ? t(`level.${s.level}`) : s.level}
                    </Text>
                  </Text>
                ))
              )}
            </Box>
          </Box>
        ))}
      </Box>
    </Card>
  );
}
