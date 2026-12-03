"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight, BookOpen, Clock, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { CourseArt } from "@/components/shared/course-art";
import { categoryColor, categoryTint } from "@/lib/course-taxonomy";
import { fetchCatalogue } from "@/services/api/catalogue-api";

/**
 * "Recommended courses" — the first six COURSES in the Course Catalogue.
 *
 * NOT a recommendation engine, and the subtitle says so rather than letting
 * the heading imply one: these are the courses the organization has opened
 * to everyone, in the catalogue's own order. The word "Recommended" is fine
 * over "what your organization has opened"; it would not be fine over a
 * claim that they were chosen for this learner, so the page does not make
 * one.
 *
 * Courses only. The catalogue also carries open SESSIONS, but a session
 * under a heading reading "Courses" is the heading lying about its contents,
 * and the learner already has a sessions panel higher up the page.
 *
 * Only courses the learner does NOT have yet (audit D4, owner 2026-12-03).
 * Showing their own courses as "Already yours" filled three of five cards
 * with things that were not recommendations at all. When nothing is left the
 * block renders nothing, like the other optional Home blocks (§10.3.1.34);
 * "Explore more courses" lives on the catalogue page and in Quick actions.
 *
 * Each card says WHY in one line when the course has skill tags: "Builds
 * Data analysis" (the API's own `skills`, never a guess).
 *
 * It reads `GET /api/learner/catalogue`, the same call the catalogue page
 * makes, so nothing here can offer a course that page would not.
 */
export function DashboardRecommended({ limit = 6 }) {
  const t = useTranslations("dashboard.recommended");
  const [courses, setCourses] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchCatalogue()
      .then((d) => { if (!cancelled) setCourses(d.courses ?? []); })
      // Silent: one panel of six failing must not put an error across the
      // whole dashboard. The section simply does not render.
      .catch(() => { if (!cancelled) setCourses([]); });
    return () => { cancelled = true; };
  }, []);

  const open = (courses ?? []).filter((c) => !c.is_enrolled);
  if (open.length === 0) return null;

  return (
    <Box className="space-y-3">
      <Box className="flex flex-wrap items-center justify-between gap-2">
        <Box>
          <Text as="h3" className="text-base font-semibold">{t("title")}</Text>
          <Text as="p" className="text-xs text-muted-foreground">
            {t("subtitle")}
          </Text>
        </Box>
        <Link href="/catalogue">
          <Button variant="outline" size="sm" className="cursor-pointer text-xs">
            {t("explore")} <ArrowRight className="ms-1.5 h-3.5 w-3.5 rtl:-scale-x-100" />
          </Button>
        </Link>
      </Box>

      <Box className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {open.slice(0, limit).map((c) => (
          <RecommendedCard key={c.id} course={c} />
        ))}
      </Box>
    </Box>
  );
}

function RecommendedCard({ course }) {
  const t = useTranslations("dashboard.recommended");
  const tu = useTranslations("dashboard.units");
  const tType = useTranslations("courses.card.type");
  const colour = categoryColor(course.category);
  // Every card here is a course the learner does not have yet, so it opens
  // the catalogue, the only place "Start learning" lives. A card that landed
  // somewhere with nothing to press would be the §10.3.1.2 failure.
  const href = "/catalogue";
  const skills = Array.isArray(course.skills) ? course.skills.slice(0, 2) : [];

  return (
    <Link href={href} className="block">
      <Box className="flex h-full flex-col border border-line bg-surface transition-colors hover:border-line-strong">
        <Box
          className="h-[3px] w-full"
          style={{ backgroundColor: course.category ? colour : "var(--spectra-line)" }}
        />
        <Box className="relative h-24 w-full overflow-hidden border-b border-line">
          <CourseArt
            thumbnailUrl={course.thumbnail_url}
            contentType="MIXED"
            category={course.category}
            seed={course.public_id ?? course.id}
            alt=""
            className="h-full w-full"
          />
        </Box>

        <Box className="flex flex-1 flex-col p-3">
          <Box className="flex items-center justify-between gap-2">
            <Text
              as="p"
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-text-3"
            >
              {tType("elearning")}
            </Text>
            {course.category && (
              <Text
                as="span"
                className="shrink-0 px-1.5 py-0.5 text-[10px] font-bold"
                style={{ background: categoryTint(course.category), color: colour }}
              >
                {course.category}
              </Text>
            )}
          </Box>

          <Text as="h4" className="mt-1 line-clamp-2 min-h-[2.2rem] text-[13px] font-bold text-ink">
            {course.name}
          </Text>
          {skills.length > 0 && (
            <Text as="p" className="mt-1 flex items-center gap-1 truncate text-[11.5px] font-medium text-text-2">
              <Sparkles aria-hidden className="size-3.5 shrink-0 text-warning" />
              <Text as="span" className="truncate text-[length:inherit] text-inherit">{t("builds", { skills: skills.join(", ") })}</Text>
            </Text>
          )}

          <Box className="mt-auto flex items-center gap-3 border-t border-line pt-2 text-[11px] text-text-2">
            <Text as="span" className="flex items-center gap-1">
              <BookOpen className="size-3.5 text-text-3" />
              {t("lessons", { count: course.lessons_count })}
            </Text>
            {course.duration_minutes > 0 && (
              <Text as="span" className="flex items-center gap-1">
                <Clock className="size-3.5 text-text-3" />
                {formatMinutes(course.duration_minutes, tu)}
              </Text>
            )}
            <Text as="span" className="ms-auto flex items-center gap-1 font-semibold text-accent-blue">
              {t("add")} <ArrowRight className="size-3.5 rtl:-scale-x-100" />
            </Text>
          </Box>
        </Box>
      </Box>
    </Link>
  );
}

function formatMinutes(total, tu) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return tu("minutes", { minutes: m });
  return m === 0 ? tu("hours", { hours: h }) : tu("hoursMinutes", { hours: h, minutes: m });
}
