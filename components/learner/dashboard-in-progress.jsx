"use client";

import Link from "next/link";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, BookOpen, ChevronRight, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { courseCoverFor } from "@/components/shared/course-card";
import { categoryKey } from "@/lib/course-taxonomy";
import { cn } from "@/lib/utils";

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
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d).toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "short" });
}

function hrefOf(c) {
  return `/my-courses/${c.course.public_id ?? c.course.id}`;
}

function Bar({ pct, className }) {
  return (
    <Box
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn("h-1.5 overflow-hidden rounded-full bg-surface-3", className)}
    >
      <Box className="h-full rounded-full bg-accent-blue transition-[width] duration-500" style={{ width: `${pct}%` }} />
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

  const lead = featured ?? courses[0] ?? null;
  const leadId = lead?.enrollment_id ?? lead?.course?.id;
  const rest = courses
    .filter((c) => (c.enrollment_id ?? c.course.id) !== leadId)
    .slice(0, MAX_ROWS - 1);

  const catLabel = (c) => {
    const k = categoryKey(c.category || "General");
    return k ? tc(`categories.${k}`) : c.category;
  };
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
        <Box className="glass overflow-hidden rounded-2xl">
          {/* Featured: the course touched last. */}
          <Box className="grid gap-0 sm:grid-cols-[minmax(0,15rem)_1fr]">
            <Link href={hrefOf(lead)} className="relative block h-36 overflow-hidden sm:h-auto sm:min-h-[11rem]" tabIndex={-1} aria-hidden>
              <Image
                src={courseCoverFor({ thumbnailUrl: lead.course.thumbnail_url, category: lead.category, contentType: lead.session ? "session" : undefined })}
                alt=""
                fill
                sizes="(max-width:640px) 100vw, 240px"
                className="object-cover transition-transform duration-500 hover:scale-105"
              />
            </Link>
            <Box className="flex min-w-0 flex-col justify-center gap-2.5 p-5">
              <Box className="flex flex-wrap items-center gap-2">
                <Text as="span" className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-text-3">
                  {catLabel(lead)}
                </Text>
                {dueOf(lead) && (
                  <Text as="span" className="text-[11px] font-medium text-text-2">· {dueOf(lead)}</Text>
                )}
                {flagOf(lead) && (
                  <Text as="span" className="rounded-full bg-danger/10 px-2 py-0.5 text-[10px] font-bold text-danger">{flagOf(lead)}</Text>
                )}
              </Box>
              <Link href={hrefOf(lead)} className="min-w-0 hover:underline">
                <Text as="h3" className="line-clamp-2 text-[19px] font-semibold leading-snug text-ink">{lead.course.name}</Text>
              </Link>
              {lead.session ? (
                <Box className="flex items-center gap-1.5 text-xs text-text-2">
                  <Users className="h-3.5 w-3.5" />
                  <Text as="span" className="text-inherit">{tc("card.type.session")}</Text>
                </Box>
              ) : (
                <Box className="space-y-1.5">
                  <Box className="flex items-center justify-between gap-2 text-xs">
                    <Text as="span" className="text-text-2">
                      {t("current.lessons", { done: lead.course.completed_lessons ?? 0, total: lead.course.total_lessons ?? 0 })}
                    </Text>
                    <Text as="span" className="font-mono font-bold text-ink">{lead.progress_percentage ?? 0}%</Text>
                  </Box>
                  <Bar pct={lead.progress_percentage ?? 0} />
                </Box>
              )}
              <Link href={hrefOf(lead)} className="mt-1 self-start">
                <Button size="sm" className="gap-1.5 bg-accent-blue text-white hover:brightness-110">
                  {(lead.progress_percentage ?? 0) > 0 ? t("continue.continue") : t("continue.start")}
                  <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
                </Button>
              </Link>
            </Box>
          </Box>

          {/* The rest of what is in progress, as slim rows. */}
          {rest.length > 0 && (
            <Box as="ul" className="divide-y divide-line/70 border-t border-line/70">
              {rest.map((c) => {
                const pct = c.progress_percentage ?? 0;
                return (
                  <Box as="li" key={c.enrollment_id ?? c.course.id}>
                    <Link href={hrefOf(c)} className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-white/40">
                      <Box className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg">
                        <Image
                          src={courseCoverFor({ thumbnailUrl: c.course.thumbnail_url, category: c.category, contentType: c.session ? "session" : undefined })}
                          alt=""
                          fill
                          sizes="44px"
                          className="object-cover"
                        />
                      </Box>
                      <Box className="min-w-0 flex-1">
                        <Box className="flex items-baseline gap-2">
                          <Text as="p" className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">{c.course.name}</Text>
                          {dueOf(c) && <Text as="span" className="shrink-0 text-[11px] text-text-3">{dueOf(c)}</Text>}
                        </Box>
                        {c.session ? (
                          <Text as="p" className="mt-0.5 text-[11px] text-text-3">{tc("card.type.session")}</Text>
                        ) : (
                          <Box className="mt-1.5 flex items-center gap-2.5">
                            <Bar pct={pct} className="flex-1" />
                            <Text as="span" className="w-9 shrink-0 text-end font-mono text-[11px] font-bold text-text-2">{pct}%</Text>
                          </Box>
                        )}
                      </Box>
                      <ChevronRight className="h-4 w-4 shrink-0 text-text-3 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100" />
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
