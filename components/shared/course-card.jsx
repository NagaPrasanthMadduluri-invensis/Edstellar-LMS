"use client";

import Link from "next/link";
import { MonitorPlay, MapPin, Video, Radio, ArrowRight, Award, Sparkles, CalendarClock, Clock, ShieldCheck } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { courseArtFor, CoverImage } from "@/components/shared/course-art";
import { cn } from "@/lib/utils";
import { categoryKey } from "@/lib/course-taxonomy";
import { useTranslations } from "next-intl";

/**
 * The course card (rebuilt 2026-12-03 from the learner design audit).
 *
 * What changed, and why:
 *  - Text sits on a SOLID card body under the photo, never on frosted glass
 *    over it. The old points line measured about 1.3:1 against the photo.
 *  - A state chip leads the body, so overdue, not passed and completed read at
 *    a glance (the chip's colour carries the meaning, `lib/course-state.js`).
 *  - The due date and time left are in plain words: "Due 22 Dec · 25 min left".
 *  - One primary action whose label comes from the state (Start, Resume,
 *    Retake assessment, View certificate), plus an optional secondary.
 *
 * The title is the card's link (stretched over the card), so the action
 * buttons can be links of their own without nesting one link in another.
 */

/*
 * The type tag says what KIND of learning this is, in the learner's words
 * (owner, 2026-12-03). Every course is "E-learning", whatever its lessons
 * are made of: a video, a PDF or a SCORM package is how it was AUTHORED,
 * and a tag reading "Document" on one card and "Course" on the next only
 * raised the question of what the difference was. A session says how it
 * is delivered, because that is what a learner has to plan around.
 */
const SESSION_TYPE = {
  ilt:     { labelKey: "inPerson", Icon: MapPin },
  virtual: { labelKey: "virtual",  Icon: Video },
  webinar: { labelKey: "webinar",  Icon: Radio },
};
const ELEARNING = { labelKey: "elearning", Icon: MonitorPlay };
function typeInfo(contentType, sessionType) {
  if ((contentType || "").toLowerCase() !== "session") return ELEARNING;
  return SESSION_TYPE[(sessionType || "").toLowerCase()] || SESSION_TYPE.ilt;
}

/**
 * The Compliance / Required ribbon (§10.3.1.3): navy with a shield, never
 * red. Red on a card means overdue or not passed, and a red ribbon on every
 * mandatory course made a card that was merely required look like one in
 * trouble. Shared so Home and the catalogue draw the same ribbon.
 */
export function ImportanceFlag({ children, className }) {
  return (
    <Text
      as="span"
      className={cn(
        "inline-flex items-center gap-1 rounded-md bg-navy px-2 py-1 text-[11px] font-bold text-white",
        className,
      )}
    >
      <ShieldCheck aria-hidden className="h-3 w-3" />
      {children}
    </Text>
  );
}

/** The cover a course shows anywhere: its upload, else its category photo.
 *  Shared so Home's course rows match the cards. */
export function courseCoverFor({ thumbnailUrl, category, seed } = {}) {
  return courseArtFor({ thumbnailUrl, category, seed });
}

/**
 * @param {object}  p
 * @param {string}  p.href          The course page
 * @param {string}  p.title
 * @param {string}  [p.category]
 * @param {string|number} [p.seed]  Stable per course; picks the fallback photo
 * @param {string}  [p.contentType]   "session" for a session; anything else is E-learning
 * @param {string}  [p.sessionType]   ILT / Virtual / Webinar, for a session
 * @param {string}  [p.thumbnailUrl]
 * @param {{label: string, className: string}} [p.status]  The state chip
 * @param {string}  [p.flag]        Required / Compliance
 * @param {string}  [p.due]         "Due 22 Dec 2026", or "Was due 22 Nov 2026" when overdue
 * @param {string}  [p.timeLeft]    "25 min left"
 * @param {string}  [p.note]        One extra fact, e.g. "Scored 25%, 70% needed"
 * @param {number}  [p.progress]    0..100, omitted when it would say nothing
 * @param {string}  [p.points]      "Up to 300 pts" / "175 pts earned"
 * @param {{label: string, href: string}} [p.primary]
 * @param {{label: string, href: string}} [p.secondary]
 */
export function CourseCard({
  href,
  title,
  category,
  seed,
  contentType,
  sessionType,
  thumbnailUrl,
  status = null,
  flag = null,
  due = null,
  timeLeft = null,
  note = null,
  progress = null,
  points = null,
  primary = null,
  secondary = null,
  sizes = "(max-width:640px) 100vw, (max-width:1280px) 50vw, 25vw",
  className,
}) {
  const t = useTranslations("courses");
  const { labelKey, Icon } = typeInfo(contentType, sessionType);
  const catKey = categoryKey(category);
  const rawCategoryLabel = category ? (catKey ? t(`categories.${catKey}`) : category) : null;
  // The Compliance flag already names the category; saying it twice is noise.
  const categoryLabel = flag && flag === rawCategoryLabel ? null : rawCategoryLabel;
  const hasProgress = typeof progress === "number";

  return (
    <Box
      as="article"
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition-shadow duration-200 hover:shadow-lg",
        className,
      )}
    >
      {/* Photo: decorative, so it carries no text a learner must read. */}
      {/* 112px: the photo is decoration, so it gives height back to the
          facts below it (owner, 2026-12-03, was 144px). */}
      <Box className="relative h-28 overflow-hidden">
        <CoverImage
          thumbnailUrl={thumbnailUrl}
          category={category}
          seed={seed}
          alt=""
          fill
          sizes={sizes}
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <Box aria-hidden className="absolute inset-0 bg-gradient-to-b from-navy/35 via-transparent to-transparent" />
        <Box className="absolute inset-x-2.5 top-2.5 flex items-start justify-between gap-1.5">
          <Text
            as="span"
            className="inline-flex items-center gap-1.5 rounded-md bg-white/90 px-2 py-1 text-[11px] font-semibold text-navy"
          >
            <Icon aria-hidden className="h-3 w-3" />
            {t(`card.type.${labelKey}`)}
          </Text>
          {flag && <ImportanceFlag>{flag}</ImportanceFlag>}
        </Box>
      </Box>

      <Box className="flex flex-1 flex-col gap-2 p-4">
        <Box className="flex flex-wrap items-center gap-2">
          {status && (
            <Box as="span" className={status.className}>
              {status.label}
            </Box>
          )}
          {categoryLabel && (
            <Text as="span" className="text-[11.5px] text-text-3">{categoryLabel}</Text>
          )}
        </Box>

        <Text as="h3" className="text-[15px] font-semibold leading-snug text-ink">
          <Link
            href={href || "#"}
            className="line-clamp-2 min-h-[2.6em] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue after:absolute after:inset-0 after:content-['']"
          >
            {title}
          </Link>
        </Text>

        {(due || timeLeft) && (
          <Box className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-text-2">
            {due && (
              // Overdue is said ONCE, by the red chip above; the date stays
              // grey (owner, 2026-12-03).
              <Text as="span" className="inline-flex items-center gap-1">
                <CalendarClock aria-hidden className="h-3.5 w-3.5" />
                {due}
              </Text>
            )}
            {timeLeft && (
              <Text as="span" className="inline-flex items-center gap-1">
                <Clock aria-hidden className="h-3.5 w-3.5" />
                {timeLeft}
              </Text>
            )}
          </Box>
        )}

        {note && <Text as="p" className="text-[12.5px] text-text-2">{note}</Text>}

        {hasProgress && (
          <Box className="flex items-center gap-2.5" aria-label={t("card.progressLabel", { pct: progress })}>
            <Box className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
              <Box className="h-full rounded-full bg-accent-blue" style={{ width: `${progress}%` }} />
            </Box>
            <Text as="span" className="text-[12px] font-semibold tabular-nums text-ink">{progress}%</Text>
          </Box>
        )}

        {points && (
          <Text as="p" className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-text-2">
            <Sparkles aria-hidden className="h-3.5 w-3.5 text-warning" />
            {points}
          </Text>
        )}

        {(primary || secondary) && (
          <Box className="relative z-10 mt-auto flex gap-2 pt-2">
            {primary && (
              <Link
                href={primary.href}
                className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent-blue px-3 text-[13px] font-semibold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue focus-visible:ring-offset-2"
              >
                {primary.icon === "certificate" && <Award aria-hidden className="h-4 w-4" />}
                <Text as="span" className="truncate text-[length:inherit] text-inherit">{primary.label}</Text>
                {primary.icon !== "certificate" && <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0 rtl:-scale-x-100" />}
              </Link>
            )}
            {secondary && (
              <Link
                href={secondary.href}
                className="inline-flex min-h-10 min-w-0 flex-1 items-center justify-center rounded-lg border border-line bg-surface px-3 text-[13px] font-semibold text-ink transition hover:border-line-strong hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
              >
                <Text as="span" className="truncate text-[length:inherit] text-inherit">{secondary.label}</Text>
              </Link>
            )}
          </Box>
        )}
      </Box>
    </Box>
  );
}

export default CourseCard;
