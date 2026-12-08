"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  FileText,
  Lock,
  Package,
  Play,
  Users,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { fetchCourseDetail } from "@/services/api/learner/learner-api";

/**
 * Home's inline course map: a course's modules and lessons, opened in place
 * from "Do now" and "Continue learning" (owner request 2026-12-08).
 *
 * It reads `GET /api/learner/courses/:id`, the payload the course page reads,
 * so the map and the page cannot disagree about which lesson is done, open or
 * locked: `progress_status`, `is_locked` (sequential unlock), `pathLock` and
 * `enrollment.locked` (the due-date lock) all come from the API, and nothing
 * here recomputes a gate. It fetches only when it is shown, so a Home with
 * five courses makes no extra request until one is opened.
 *
 * A lesson's icon says what it IS (§10.3.1 lesson content types): play for
 * video, package for SCORM, document, quiz, people for a session. Done is a
 * tick beside it, locked is a padlock with the reason in words. The current
 * lesson (the first one open and not done) is highlighted with its own play.
 */
const TYPE_ICON = {
  video: { icon: Play, key: "video", filled: true },
  scorm: { icon: Package, key: "scorm" },
  session: { icon: Users, key: "session" },
  pdf: { icon: FileText, key: "document" },
  doc: { icon: FileText, key: "document" },
  document: { icon: FileText, key: "document" },
  quiz: { icon: ClipboardList, key: "quiz" },
};

export function lessonTypeOf(contentType) {
  return TYPE_ICON[(contentType || "").toLowerCase()] ?? TYPE_ICON.video;
}

export function coursePathOf(course) {
  return `/my-courses/${course?.public_id ?? course?.id}`;
}

export function lessonHref(course, lessonId) {
  return `${coursePathOf(course)}/lessons/${lessonId}`;
}

export function CourseMap({ course, courseName, className, id }) {
  const t = useTranslations("dashboard.courseMap");
  const tType = useTranslations("courses.courseDetail.lessonType");
  const tLock = useTranslations("courses.lock");
  const tState = useTranslations("courses.state");
  const tDone = useTranslations("courses.courseDetail.lesson");
  const courseId = course?.public_id ?? course?.id;

  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [openModules, setOpenModules] = useState(null);

  const load = useCallback(() => {
    setError(false);
    setData(null);
    fetchCourseDetail({ courseId })
      .then(setData)
      .catch(() => setError(true));
  }, [courseId]);

  useEffect(() => {
    load();
  }, [load]);

  const modules = data?.modules ?? [];
  const overdueLocked = Boolean(data?.enrollment?.locked);
  const pathLock = data?.pathLock ?? null;
  const allLessons = modules.flatMap((m) => m.lessons ?? []);
  const current = allLessons.find((l) => l.progress_status !== "completed" && !l.is_locked) ?? null;
  const currentId = current?.id ?? null;

  // The module holding the current lesson starts open; every other one
  // closed, so a long course reads as its module list first.
  useEffect(() => {
    if (!data || openModules) return;
    const start = modules.find((m) => (m.lessons ?? []).some((l) => l.id === currentId)) ?? modules[0];
    setOpenModules(new Set(start ? [start.id] : []));
  }, [data, modules, currentId, openModules]);

  const toggle = (mid) =>
    setOpenModules((prev) => {
      const next = new Set(prev ?? []);
      next.has(mid) ? next.delete(mid) : next.add(mid);
      return next;
    });

  const lockReason = (lesson) => {
    if (overdueLocked) return tLock("lessonLocked");
    if (pathLock) return t("lockedPath", { course: pathLock.courseName });
    if (lesson.is_locked) return t("lockedPrev");
    return null;
  };

  return (
    <Box
      id={id}
      role="region"
      aria-label={t("courseMap", { course: courseName ?? "" })}
      data-testid="course-map"
      className={cn("rounded-xl border border-line bg-surface", className)}
    >
      {error ? (
        <Box className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Text as="p" className="text-[12.5px] text-text-2">{t("failed")}</Text>
          <button
            type="button"
            onClick={load}
            className="min-h-9 rounded-lg border border-line px-3 text-[12.5px] font-semibold text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
          >
            {t("retry")}
          </button>
        </Box>
      ) : !data ? (
        <Box className="space-y-2 p-3" aria-busy="true" aria-label={t("loading")}>
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-4/5 rounded-lg" />
          <Skeleton className="h-9 w-3/5 rounded-lg" />
        </Box>
      ) : modules.length === 0 ? (
        <Text as="p" className="px-4 py-3 text-[12.5px] text-text-2">{t("noLessons")}</Text>
      ) : (
        <Box as="ol" className="divide-y divide-line">
          {modules.map((m, mi) => {
            const open = openModules?.has(m.id) ?? false;
            const panelId = `cm-${courseId}-${m.id}`;
            const done = Number(m.completed_count ?? 0);
            const total = Number(m.total_count ?? (m.lessons ?? []).length);
            const complete = total > 0 && done >= total;
            return (
              <Box as="li" key={m.id}>
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => toggle(m.id)}
                  className="flex min-h-11 w-full items-center gap-3 px-3.5 py-2.5 text-start hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-blue"
                >
                  <Text as="span" className="w-5 shrink-0 text-end font-mono text-[11px] text-text-3 tabular-nums">
                    {mi + 1}
                  </Text>
                  <Text as="span" className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">
                    {m.title}
                  </Text>
                  <Text
                    as="span"
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 font-mono text-[10.5px] tabular-nums",
                      complete ? "chip-complete" : "bg-surface-3 text-text-2",
                    )}
                  >
                    {complete ? <CheckCircle2 aria-hidden className="inline h-3 w-3" /> : null} {t("moduleProgress", { done, total })}
                  </Text>
                  <ChevronDown
                    aria-hidden
                    className={cn("h-4 w-4 shrink-0 text-text-3 transition-transform duration-200", open && "rotate-180")}
                  />
                </button>
                {open && (
                  <Box as="ul" id={panelId} className="pb-1.5">
                    {(m.lessons ?? []).map((l) => {
                      const isDone = l.progress_status === "completed";
                      const reason = lockReason(l);
                      const locked = Boolean(reason);
                      const isCurrent = !locked && l.id === currentId;
                      const type = lessonTypeOf(l.content_type);
                      const TypeIcon = type.icon;
                      const body = (
                        <>
                          <Box
                            className={cn(
                              "grid h-8 w-8 shrink-0 place-items-center rounded-lg border",
                              isCurrent
                                ? "border-accent-blue bg-accent-blue text-white"
                                : isDone
                                  ? "border-navy bg-navy text-white"
                                  : locked
                                    ? "border-line bg-surface-2 text-text-3"
                                    : "border-line bg-surface-2 text-navy",
                            )}
                          >
                            {locked ? (
                              <Lock aria-hidden className="h-3.5 w-3.5" />
                            ) : isCurrent ? (
                              <Play aria-hidden className="h-3.5 w-3.5 fill-current rtl:-scale-x-100" />
                            ) : (
                              <TypeIcon aria-hidden className={cn("h-3.5 w-3.5", type.filled && "fill-current")} />
                            )}
                          </Box>
                          <Box className="min-w-0 flex-1">
                            <Text
                              as="span"
                              className={cn(
                                "block truncate text-[13px] leading-snug",
                                isCurrent ? "font-semibold text-ink" : isDone ? "text-text-2" : locked ? "text-text-3" : "font-medium text-ink",
                              )}
                            >
                              {l.title}
                            </Text>
                            <Text as="span" className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-text-3">
                              <Text as="span" className="text-[length:inherit] text-inherit">{tType(type.key)}</Text>
                              {l.duration_minutes ? (
                                <Text as="span" className="inline-flex items-center gap-0.5 text-[length:inherit] text-inherit tabular-nums">
                                  <Clock aria-hidden className="h-3 w-3" />
                                  {tState("minutes", { m: l.duration_minutes })}
                                </Text>
                              ) : null}
                              {locked && (
                                <Text as="span" className="text-[length:inherit] text-text-2">{reason}</Text>
                              )}
                            </Text>
                          </Box>
                          {isCurrent ? (
                            <Text as="span" className="shrink-0 rounded-full bg-accent-blue/12 px-2 py-0.5 text-[10.5px] font-bold text-accent-blue">
                              {t("current")}
                            </Text>
                          ) : isDone ? (
                            <>
                              <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0 text-success" />
                              <Text as="span" className="sr-only">{tDone("completed")}</Text>
                            </>
                          ) : null}
                        </>
                      );
                      const rowClass = cn(
                        "mx-1.5 flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5",
                        isCurrent && "bg-accent-tint ring-1 ring-accent-blue/30",
                      );
                      return (
                        <Box as="li" key={l.id} data-lesson-state={locked ? "locked" : isDone ? "done" : isCurrent ? "current" : "open"}>
                          {locked ? (
                            <Box className={cn(rowClass, "cursor-not-allowed")} aria-disabled="true">
                              {body}
                            </Box>
                          ) : (
                            <Link
                              href={lessonHref(course, l.public_id ?? l.id)}
                              aria-label={t("playLesson", { lesson: l.title })}
                              className={cn(
                                rowClass,
                                "transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue",
                              )}
                            >
                              {body}
                            </Link>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      )}
    </Box>
  );
}
