"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CheckCircle2,
  PlayCircle,
  Lock,
  Circle,
  ListVideo,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { lessonPath } from "@/lib/course-preview";

const TYPE_LABEL_KEY = {
  session: "typeSession",
  document: "typeDoc",
  pdf: "typeDoc",
  ppt: "typeDoc",
  doc: "typeDoc",
  word: "typeDoc",
  xls: "typeDoc",
  image: "typeDoc",
  // A link lesson opens as a document (lesson-content.jsx `isDocument`);
  // the playlist called it "Video" while the header said "Document".
  link: "typeDoc",
  quiz: "typeQuiz",
};
const typeLabel = (type, t) =>
  type === "scorm" ? t("typeElearning") : t(TYPE_LABEL_KEY[type] || "typeVideo");

/**
 * The lesson playlist — every lesson in the course, grouped by module, with a
 * tick for done, a marker for the current one and a padlock for locked. A
 * locked row is not a link (the API refuses it anyway); every other row jumps
 * straight there. Collapsible, remembered per browser, so a learner who wants
 * the video full-width can fold it away.
 *
 * `status` ('completed' | 'current' | 'locked' | 'available') is decided by the
 * server (LearnerService.lesson) so the sidebar and the lock the page enforces
 * can never disagree.
 */
export function LessonPlaylist({ playlist = [], courseId, courseName = null, preview = false }) {
  const t = useTranslations("lessons.playlist");
  const [open, setOpen] = useState(true);
  useEffect(() => {
    try {
      const v = localStorage.getItem("lesson-playlist-open");
      if (v !== null) setOpen(v === "1");
    } catch {}
  }, []);
  // Bring the current lesson into view inside the list (not the page), so a
  // learner on lesson 14 of 20 sees where they are without scrolling.
  const listRef = useRef(null);
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector('[aria-current="true"]');
    if (list && row) list.scrollTop = Math.max(0, row.offsetTop - list.clientHeight / 3);
  }, [open, playlist]);
  const toggle = () => {
    setOpen((o) => {
      const next = !o;
      try {
        localStorage.setItem("lesson-playlist-open", next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  if (!playlist.length) return null;

  const doneCount = playlist.filter((l) => l.status === "completed").length;

  // Group by module, preserving the server's order.
  const groups = [];
  for (const l of playlist) {
    const key = l.module_title || t("moduleFallback");
    let g = groups[groups.length - 1];
    if (!g || g.title !== key) {
      g = { title: key, items: [] };
      groups.push(g);
    }
    g.items.push(l);
  }

  return (
    // On wide screens the panel is as tall as the window (less the top bar,
    // the lesson bar and a margin, so its foot is on screen before scrolling
    // too) and sticks beside the lesson, so it never stops short
    // halfway down a long lesson (owner, 2026-12-03). Only its list scrolls;
    // the course header stays in view. On a phone it sits above the lesson.
    <Card className="flex flex-col gap-0 overflow-hidden p-0 lg:max-h-[calc(100dvh-10.5rem)]" size="sm">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex w-full shrink-0 items-start justify-between gap-2 border-b border-line/60 px-4 py-3 text-start transition-colors hover:bg-surface-2/60"
      >
        {/* Icon and chevron sit on the title's first line, not centred on the
            whole block (title, count and bar), where they floated beside the
            second line of a long course name. */}
        <Box className="flex min-w-0 flex-1 items-start gap-2">
          <ListVideo aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-navy" />
          <Box className="min-w-0 flex-1">
            {/* The course is named, with its progress: "Course content" alone
                left a learner unsure which course they were in. */}
            <Text as="p" className="line-clamp-2 text-sm font-semibold leading-snug">{courseName || t("courseContent")}</Text>
            <Text as="p" className="mt-1 text-[11px] text-text-3">
              {t("progressCount", { done: doneCount, total: playlist.length })}
            </Text>
            <Box className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-3">
              <Box className="h-full rounded-full bg-accent-blue" style={{ width: `${Math.round((doneCount / playlist.length) * 100)}%` }} />
            </Box>
          </Box>
        </Box>
        {open ? (
          <ChevronUp aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-text-3" />
        ) : (
          <ChevronDown aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-text-3" />
        )}
      </button>

      {open && (
        <Box ref={listRef} className="relative max-h-[60dvh] min-h-0 flex-1 overflow-y-auto overscroll-contain py-1 lg:max-h-none">
          {groups.map((g, gi) => (
            <Box key={gi} className="py-1">
              <Text
                as="p"
                className="px-4 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-text-3"
              >
                {g.title}
              </Text>
              {g.items.map((l, i) => (
                <LessonRow
                  key={`${gi}-${i}`}
                  lesson={l}
                  // The lesson that unlocks this one: the one before it in
                  // course order (lessons unlock in sequence).
                  unlockAfter={l.status === "locked" ? playlist[playlist.indexOf(l) - 1]?.title ?? null : null}
                  courseId={courseId}
                  preview={preview}
                />
              ))}
            </Box>
          ))}
        </Box>
      )}
    </Card>
  );
}

function LessonRow({ lesson, unlockAfter = null, courseId, preview }) {
  const t = useTranslations("lessons.playlist");
  const { status } = lesson;
  const locked = status === "locked";
  const current = status === "current";
  const done = status === "completed";

  const icon = done ? (
    <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
  ) : current ? (
    <PlayCircle className="h-4 w-4 shrink-0 text-accent-blue" />
  ) : locked ? (
    <Lock className="h-3.5 w-3.5 shrink-0 text-text-3" />
  ) : (
    <Circle className="h-3.5 w-3.5 shrink-0 text-text-3" />
  );

  const inner = (
    <Box
      className={cn(
        "flex items-center gap-2.5 px-4 py-2 text-sm",
        current && "bg-accent-tint/70 border-s-2 border-accent-blue",
        !current && !locked && "border-s-2 border-transparent hover:bg-surface-2/60",
        locked && "border-s-2 border-transparent opacity-55",
      )}
    >
      {icon}
      <Box className="min-w-0 flex-1">
        <Text
          as="p"
          className={cn(
            "truncate text-[13px] leading-tight",
            current ? "font-semibold text-ink" : "text-ink/90",
          )}
        >
          {lesson.title}
        </Text>
        <Text as="p" className="mt-0.5 text-[10.5px] text-text-3">
          {typeLabel(lesson.content_type, t)}
          {lesson.duration_minutes ? ` · ${t("minutes", { count: lesson.duration_minutes })}` : ""}
        </Text>
        {/* A padlock alone did not say how to open it (audit LP5). */}
        {locked && (
          <Text as="p" className="mt-0.5 truncate text-[10.5px] text-text-2">
            {unlockAfter ? t("unlocksAfter", { title: unlockAfter }) : t("lockedHint")}
          </Text>
        )}
      </Box>
    </Box>
  );

  // A locked lesson is not a link — the API refuses it, so offering it would be
  // a control that 403s. The current lesson is already here, so it is inert too.
  if (locked || current) {
    return (
      <Box
        aria-current={current ? "true" : undefined}
        title={locked ? (unlockAfter ? t("unlocksAfter", { title: unlockAfter }) : t("lockedHint")) : undefined}
      >
        {inner}
      </Box>
    );
  }
  return (
    <Link href={lessonPath(courseId, lesson.id, preview)} className="block">
      {inner}
    </Link>
  );
}
