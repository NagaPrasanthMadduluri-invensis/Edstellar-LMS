"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { GraduationCap } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Skeleton } from "@/components/ui/skeleton";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { indiaDayOf } from "@/lib/dates";

/**
 * Skills per person, for admins (2026-12-01, owner request): the Users list's
 * Skills column and the "Skills" section of a person's detail popup. Both read
 * the person's GAINED skills (from completed courses with skill tags), behind
 * `view_employees`, the Users page's own permission. Held skills only: there is
 * no list of skills a role SHOULD have, so no gaps are shown.
 */

/** Skills held per person, keyed by user id. `null` while loading; `{}` on failure. */
export function useSkillCounts() {
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    let alive = true;
    apiClient("/api/admin/skills/people")
      .then((d) => alive && setCounts(d.counts ?? {}))
      .catch(() => alive && setCounts({}));
    return () => { alive = false; };
  }, []);
  return counts;
}

/** The Users-list cell: "4" with a cap icon, or a muted dash for none. */
export function SkillCountCell({ count }) {
  const t = useTranslations("adminPeople.skills");
  if (count === undefined || count === null || count === 0) {
    return <Text as="span" className="text-sm text-text-3">—</Text>;
  }
  return (
    <Text as="span" className="inline-flex items-center gap-1 text-sm font-semibold text-ink" title={t("count", { count })}>
      <GraduationCap className="h-3.5 w-3.5 text-success" aria-hidden />
      {count}
    </Text>
  );
}

const LEVEL_TONE = {
  advanced: "bg-success/12 text-success",
  intermediate: "bg-accent-tint text-accent-blue",
  beginner: "bg-surface-3 text-text-2",
};

/** Same rule as elsewhere: a stored YYYY-MM-DD or timestamp, shown as a date. */
function day(value, locale) {
  // A timestamp (`earned_at`) counts on its India day; a bare day stays as written.
  const s = indiaDayOf(value);
  if (!s) return "";
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale || "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** The detail popup's Skills section: each skill with level, area, source course and date. */
export function PersonSkillsSection({ userId, locale = "en" }) {
  const t = useTranslations("adminPeople.skills");
  const [skills, setSkills] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!userId) return undefined;
    let alive = true;
    setSkills(null);
    setFailed(false);
    apiClient(`/api/admin/skills/people/${userId}`)
      .then((d) => alive && setSkills(d.skills ?? []))
      .catch(() => { if (alive) { setFailed(true); setSkills([]); } });
    return () => { alive = false; };
  }, [userId]);

  return (
    <Box as="section" aria-labelledby={`skills-${userId}`} className="space-y-3">
      <Text as="h3" id={`skills-${userId}`} className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-muted-foreground">
        <GraduationCap className="h-4 w-4" aria-hidden />
        {t("title")}
        {skills && skills.length > 0 && <Text as="span" className="font-mono text-xs text-text-3">({skills.length})</Text>}
      </Text>
      {skills === null ? (
        <Box className="space-y-2">
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-10 rounded-lg" />
        </Box>
      ) : failed ? (
        <Text as="p" className="text-sm text-error">{t("loadFailed")}</Text>
      ) : skills.length === 0 ? (
        <Text as="p" className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">{t("none")}</Text>
      ) : (
        <Box as="ul" className="divide-y rounded-lg border">
          {skills.map((s) => (
            <Box as="li" key={s.skill_id ?? s.skill} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
              <Box className="min-w-0 flex-1">
                <Text as="p" className="text-sm font-semibold text-ink">{s.skill}</Text>
                <Text as="p" className="text-xs text-muted-foreground">
                  {[s.domain, s.source_course ? t("from", { course: s.source_course }) : null, day(s.earned_at, locale)].filter(Boolean).join(" · ")}
                </Text>
              </Box>
              <Text as="span" className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-bold", LEVEL_TONE[s.level] ?? LEVEL_TONE.beginner)}>
                {["beginner", "intermediate", "advanced"].includes(s.level) ? t(`level.${s.level}`) : s.level}
              </Text>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}
