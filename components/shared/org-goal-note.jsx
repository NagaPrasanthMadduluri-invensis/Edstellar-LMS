"use client";

import { useTranslations } from "next-intl";
import { Building2 } from "lucide-react";

import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { indiaParts } from "@/lib/dates";

/**
 * One line naming the organisation's learning-hours goal for the year (0099):
 * "Your organisation's goal for 2026: 120 h a year, 10 h a month". Every
 * monthly goal on the page is the yearly figure / 12, set by an admin in
 * Organization settings, so the line says where the number comes from.
 * Renders nothing until the API sends the yearly figure.
 */
export function OrgGoalNote({ yearly, monthly, year, className }) {
  const t = useTranslations("goal");
  if (yearly == null) return null;
  return (
    <Text
      as="p"
      data-testid="org-goal-note"
      className={cn("flex items-center gap-1.5 text-[11px] text-text-3", className)}
    >
      <Building2 className="size-3 shrink-0" aria-hidden />
      {t("orgYearly", { year: year ?? indiaParts(new Date()).year, yearly, monthly })}
    </Text>
  );
}
