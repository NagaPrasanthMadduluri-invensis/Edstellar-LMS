"use client";

import Link from "next/link";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, BookOpen, ChevronRight, ShieldCheck, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { courseCoverFor } from "@/components/shared/course-card";
import { categoryKey } from "@/lib/course-taxonomy";
import { cn } from "@/lib/utils";
import { formatDayShort } from "@/lib/dates";
import { courseState } from "@/lib/course-state";
import { sessionFormatLabel } from "@/lib/session-types";

/**
 * Home: the courses the learner is in the middle of.
 *
 * The one they touched last (the API's `continue_learning`) is the FEATURED
 * row: a cover, the course name large, lessons done, a progress bar and one
 * Continue button. Everything else in progress follows as slim rows, each a
 * link with its own bar and percentage. A list, not a grid of photo cards:
 * somebody returning to Home wants to see what is open and how far along each
 * is, and a row carries that in a quarter of a card's height.
 *
 * A session's course has no bar and says "Live session" instead: a learner
 * cannot move that progress, the trainer marks attendance (§10.3).
 *
 * The summary line under the heading (in progress · to start · completed) is
 * the API's own counts, the ones the old stat tiles showed.
 */
const MAX_ROWS = 5;

/** `due_date` is a bare YYYY-MM-DD; build it from its parts (§10.3.1.15). */
function fmtDue(iso, locale) {
  return formatDayShort(iso, locale);
}

function hrefOf(c) {
  return `/my-courses/${c.course.public_id ?? c.course.id}`;
}


/**
 * A progress ring: a conic-gradient track with the percentage in the middle.
 * The figure is always printed, so the ring is decoration on a number, not
 * the only carrier of it. `aria-hidden` on the ring; the % is real text.
 */
function Ring({ pct, size = "sm", onDark = false }) {
  const big = size === "lg";
  const fill = onDark ? "var(--color-accent-soft)" : "var(--color-accent-blue)";
  const track = onDark ? "rgba(255,255,255,0.16)" : "var(--color-surface-3)";
  return (
    <Box
      className={cn("relative grid shrink-0 place-items-center rounded-full", big ? "size-[72px]" : "size-11")}
      style={{ background: `conic-gradient(${fill} ${pct * 3.6}deg, ${track} 0)` }}
    >
      <Box
        className={cn(
          "grid place-items-center rounded-full",
          big ? "size-[58px] bg-navy-deep/80" : "size-[34px] bg-white",
        )}
      >
        <Text as="span" className={cn("font-mono font-extrabold", big ? "text-[15px] text-white" : "text-[10.5px] text-ink")}>
          {pct}%
        </Text>
      </Box>
    </Box>
  );
}

export function DashboardInProgress({ courses = [], featured = null, stats = {} }) {
  const t = useTranslations("dashboard.home");
  const tc = useTranslations("courses");
  const tu = useTranslations("dashboard.units");
  const locale = useLocale();
  const dueOf = (c) => {
    const d = fmtDue(c.due_date, locale);
    return d ? t("upcoming.due", { date: d }) : null;
  };

  const tState = useTranslations("courses.state");
  // Lessons done, assessment untried: say so instead of "Continue" at 100%
  // (lib/course-state.js, the rule My Courses and the course page use).
  const assessmentDueOf = (c) =>
    !c.session && courseState({ status: c.status, progress: c.progress_percentage }).assessmentDue;

  const lead = featured ?? courses[0] ?? null;
  const leadAssessmentDue = Boolean(lead) && assessmentDueOf(lead);
  const leadId = lead?.enrollment_id ?? lead?.course?.id;
  const rest = courses
    .filter((c) => (c.enrollment_id ?? c.course.id) !== leadId)
    .slice(0, MAX_ROWS - 1);

  const catLabel = (c) => {
    const k = categoryKey(c.category || "General");
    return k ? tc(`categories.${k}`) : c.category;
  };
  // "In-person session" / "Virtual session" / "Webinar", as on the cards.
  const formatOf = (c) => sessionFormatLabel(c.session?.type, (k) => tc(`card.type.${k}`));
  const flagOf = (c) =>
    c.is_mandatory ? (c.category === "Compliance" ? t("continue.compliance") : t("continue.required")) : null;

  return (
    <Box as="section" aria-labelledby="home-current" className="space-y-3">
      <Box className="flex items-end justify-between gap-3">
        <Box className="min-w-0">
          <Text as="h2" id="home-current" className="text-[17px] font-semibold text-ink">{t("continue.title")}</Text>
          <Text as="p" className="mt-0.5 text-xs text-text-2">
            {t("current.summary", {
              inProgress: stats.in_progress_courses ?? 0,
              toStart: stats.yet_to_start ?? 0,
              completed: stats.completed_courses ?? 0,
              total: stats.assigned_courses ?? 0,
            })}
          </Text>
        </Box>
        <Link href="/my-courses" className="shrink-0 text-xs font-bold text-accent-blue hover:underline">
          {tu("viewAllArrow")}
        </Link>
      </Box>

      {!lead ? (
        <Box className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line-strong px-6 py-8 text-center">
          <BookOpen className="h-7 w-7 text-text-3" />
          <Text as="p" className="text-sm text-text-2">{t("continue.empty")}</Text>
          <Link href="/catalogue">
            <Button size="sm" variant="outline" className="text-xs">{t("continue.browse")}</Button>
          </Link>
        </Box>
      ) : (
        <Box className="space-y-3">
          {/* Featured: the course touched last, as the page's one big tile.
              Themed gradient with the course cover melting in from the end
              side, and a progress RING (a single KPI against its target:
              the figure and "x of y lessons" sit beside it, so colour is
              never the only signal). */}
          <Box className="home-rise home-hero-panel relative overflow-hidden rounded-[24px] text-white shadow-[0_18px_40px_-22px_rgba(30,45,64,0.7)]" style={{ "--i": 0 }}>
            <Box
              aria-hidden
              className="home-hero-photo hidden opacity-90 md:block"
              style={{ backgroundImage: `url('${courseCoverFor({ thumbnailUrl: lead.course.thumbnail_url, category: lead.category, contentType: lead.session ? "session" : undefined })}')` }}
            />
            <Box className="relative z-[2] flex min-h-[200px] flex-col justify-center gap-3 p-6 md:w-[62%] md:p-7">
              <Box className="flex flex-wrap items-center gap-2">
                <Text as="span" className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/65">
                  {t("continue.subtitle")}
                </Text>
                <Text as="span" className="rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-semibold text-white">{catLabel(lead)}</Text>
                {dueOf(lead) && (
                  <Text as="span" className="rounded-full bg-white/15 px-2 py-0.5 text-[10.5px] font-semibold text-white">{dueOf(lead)}</Text>
                )}
                {flagOf(lead) && (
                  // Importance is a shield, not red (§10.3.1.3): red means overdue.
                  // White on this dark tile, where a navy pill would vanish.
                  <Text as="span" className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold text-navy">
                    <ShieldCheck aria-hidden className="h-3 w-3" />
                    {flagOf(lead)}
                  </Text>
                )}
              </Box>
              <Box className="flex items-center gap-4">
                {!lead.session && <Ring pct={lead.progress_percentage ?? 0} size="lg" onDark />}
                <Box className="min-w-0">
                  <Link href={hrefOf(lead)} className="hover:underline">
                    <Text as="h3" className="line-clamp-2 text-[22px] font-semibold leading-tight text-white">{lead.course.name}</Text>
                  </Link>
                  {lead.session ? (
                    <Box className="mt-1 flex items-center gap-1.5 text-xs text-white/80">
                      <Users className="h-3.5 w-3.5" />
                      <Text as="span" className="text-inherit">{formatOf(lead)}</Text>
                    </Box>
                  ) : (
                    <Text as="p" className="mt-1 text-[12.5px] text-white/80">
                      {t("current.lessons", { done: lead.course.completed_lessons ?? 0, total: lead.course.total_lessons ?? 0 })}
                    </Text>
                  )}
                </Box>
              </Box>
              <Link href={leadAssessmentDue ? `${hrefOf(lead)}#assessments` : hrefOf(lead)} className="self-start">
                <Button className="gap-1.5 bg-white text-navy hover:bg-white/90">
                  {leadAssessmentDue
                    ? tState("cta.takeAssessment")
                    : (lead.progress_percentage ?? 0) > 0 ? t("continue.continue") : t("continue.start")}
                  <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
                </Button>
              </Link>
            </Box>
          </Box>

          {/* The rest of what is in progress, as small bento tiles. */}
          {rest.length > 0 && (
            <Box as="ul" className="grid gap-3 sm:grid-cols-2">
              {rest.map((c, i) => {
                const pct = c.progress_percentage ?? 0;
                return (
                  <Box as="li" key={c.enrollment_id ?? c.course.id} className="home-rise" style={{ "--i": i + 1 }}>
                    <Link
                      href={hrefOf(c)}
                      className="group flex h-full items-center gap-3.5 rounded-[20px] border border-white/70 bg-white/70 p-3.5 shadow-[0_6px_20px_-14px_rgba(30,45,64,0.4)] backdrop-blur transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
                    >
                      <Box className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl">
                        <Image
                          src={courseCoverFor({ thumbnailUrl: c.course.thumbnail_url, category: c.category, contentType: c.session ? "session" : undefined })}
                          alt=""
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </Box>
                      <Box className="min-w-0 flex-1">
                        <Text as="p" className="truncate text-[13.5px] font-semibold text-ink">{c.course.name}</Text>
                        <Text as="p" className="mt-0.5 truncate text-[11px] text-text-3">
                          {c.session
                            ? formatOf(c)
                            : assessmentDueOf(c) ? tState("assessmentToTake") : dueOf(c) ?? catLabel(c)}
                        </Text>
                      </Box>
                      {c.session ? (
                        <ChevronRight className="h-4 w-4 shrink-0 text-text-3 rtl:-scale-x-100" />
                      ) : (
                        <Ring pct={pct} />
                      )}
                    </Link>
                  </Box>
                );
              })}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}
