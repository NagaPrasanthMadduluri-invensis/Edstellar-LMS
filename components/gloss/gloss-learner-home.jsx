"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle, ArrowRight, Award, BookOpen, CalendarDays, Check, CheckCircle2,
  ClipboardList, Flame, MapPin, Medal, Play, Sparkles, Trophy, Users, Video,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { toDate, formatDay } from "@/lib/dates";
import { courseState } from "@/lib/course-state";
import { useAuth } from "@/hooks/use-auth";
import { fetchDashboard } from "@/services/api/learner/learner-api";
import { CoverImage } from "@/components/shared/course-art";
import { MyProfileDialog } from "@/components/shared/my-profile-dialog";
import { DashboardCohortPeers } from "@/components/learner/dashboard-cohort-peers";
import { DashboardCommunity } from "@/components/learner/dashboard-community";
import { DashboardPendingSurveys } from "@/components/learner/dashboard-pending-surveys";
import { DashboardRecommended } from "@/components/learner/dashboard-recommended";
import { DashboardAiInsights } from "@/components/learner/dashboard-ai-insights";

/**
 * Learner Home in the Spectra Gloss finish: the /test preview (owner,
 * 2026-12-03). Same `GET /api/learner/dashboard` payload as the live Home, no
 * new figures; the guide's "Apply it by role" order:
 *
 *   FIRST TIME (nothing started yet): eyebrow + welcome, the "Start your first
 *   course" hero with the glass tiles, and a getting-started checklist whose
 *   steps tick themselves from real data, "Up next" on the first open one.
 *
 *   ESTABLISHED: greeting, the resume hero (course cover, lesson count, time
 *   left, one Continue action), "Needs your attention" (overdue, due this
 *   week, sessions this week, each linking to its list), achievements with
 *   count-up figures, then My assignments + Learning journey beside a rail of
 *   This month, Due soon, Sessions and Recent activity.
 *
 * Motion is the guide's: staggered fadeIn, countPop when a figure lands, bars
 * and rings that fill, the tick + ripple on a done step, hover lifts.
 */

/* ── helpers ─────────────────────────────────────────────────────────────── */

function greeting() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return "Good morning";
  if (h >= 12 && h < 17) return "Good afternoon";
  return "Good evening";
}

function todayIso() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

/** Whole days from today to a bare YYYY-MM-DD; negative = past. */
function daysUntil(iso) {
  const [y, m, d] = String(iso || "").slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

function relDays(days, locale) {
  try {
    return new Intl.RelativeTimeFormat(locale === "en" ? "en-GB" : locale, { numeric: "auto" }).format(days, "day");
  } catch {
    return `${days}d`;
  }
}

function dayMonth(iso, locale) {
  const date = toDate(iso);
  if (!date) return null;
  return {
    day: date.getDate(),
    month: new Intl.DateTimeFormat(locale === "en" ? "en-GB" : locale, { month: "short" }).format(date),
  };
}

const courseHref = (c) => `/my-courses/${c.course?.public_id ?? c.course?.id}`;
const coverProps = (c) => ({ thumbnailUrl: c.course?.thumbnail_url, category: c.category, seed: c.course?.id });

function minutesLabel(min) {
  if (!min) return null;
  if (min < 60) return `about ${min} min left`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `about ${h} h${m ? ` ${m} min` : ""} left`;
}

/** Overdue / in progress / done / not started, in the guide's five chips. */
function statusOf(c) {
  const days = daysUntil(c.due_date);
  if (c.status === "completed") return { tone: "sg-b-success", label: "Completed", Icon: CheckCircle2 };
  if (days != null && days < 0) return { tone: "sg-b-overdue", label: "Overdue", Icon: AlertTriangle };
  if (courseState({ status: c.status, progress: c.progress_percentage }).assessmentDue) {
    return { tone: "sg-b-progress", label: "Assessment to take", Icon: ClipboardList };
  }
  if (c.status === "in-progress") return { tone: "sg-b-progress", label: "In progress", Icon: Play };
  return { tone: "sg-b-idle", label: "Not started", Icon: null };
}

/* ── motion primitives ───────────────────────────────────────────────────── */

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Counts up to `value` once, then pops (guide: countPop). */
function CountUp({ value, suffix = "", className }) {
  const target = Number(value) || 0;
  const [shown, setShown] = useState(0);
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    if (prefersReducedMotion() || target === 0) {
      setShown(target);
      setLanded(true);
      return undefined;
    }
    let raf;
    const start = performance.now();
    const dur = 700;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else setLanded(true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return (
    <Box as="span" className={cn("sg-num", landed && "sg-pop", className)}>
      {shown.toLocaleString()}{suffix}
    </Box>
  );
}

/** Sets a width/offset after first paint, so CSS transitions play. */
function useMounted(delay = 60) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return on;
}

function Ring({ pct }) {
  const on = useMounted(250);
  const C = 2 * Math.PI * 15;
  return (
    <svg className="sg-ring" viewBox="0 0 36 36" aria-hidden>
      <circle className="bg" cx="18" cy="18" r="15" />
      <circle className="fg" cx="18" cy="18" r="15" strokeDasharray={C} strokeDashoffset={on ? C * (1 - pct / 100) : C} />
    </svg>
  );
}

function Bar({ pct, tone, label }) {
  const on = useMounted(200);
  return (
    <Box className="track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <Box className={cn("fill", tone)} style={{ width: on ? `${pct}%` : 0 }} />
    </Box>
  );
}

/* ── hero ────────────────────────────────────────────────────────────────── */

function HeroArt() {
  return (
    <Box className="sg-hero-art" aria-hidden>
      <svg className="sg-path" viewBox="0 0 300 190" preserveAspectRatio="none">
        <path d="M52 118 C 90 100, 110 92, 150 78 S 220 50, 250 42" fill="none" stroke="rgb(233 213 255 / .55)" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" />
      </svg>
      <Box className="sg-iso i1"><Box className="sg-iso-face" /><Box className="sg-iso-icon"><Users className="sg-icon" /></Box></Box>
      <Box className="sg-iso i2"><Box className="sg-iso-face" /><Box className="sg-iso-icon"><BookOpen className="sg-icon" /></Box></Box>
      <Box className="sg-iso i3">
        <Box className="sg-iso-face" />
        <Box className="sg-iso-icon"><Box className="sg-iso-check"><Check className="sg-icon" /></Box></Box>
      </Box>
      <Sparkles className="sg-spark s1" />
      <Sparkles className="sg-spark s2" />
      <Sparkles className="sg-spark s3" />
    </Box>
  );
}

function StartHero({ lead, assigned }) {
  return (
    <Box as="section" className="sg-hero sg-in" style={{ "--i": 1 }} aria-labelledby="sg-hero-t">
      <Box className="sg-rim" aria-hidden />
      <Box className="sg-sheen" aria-hidden />
      <Box className="min-w-0">
        <Text as="h2" id="sg-hero-t">Start your first course</Text>
        <Text as="p">Begin with one course, a lesson at a time. Your progress saves as you go.</Text>
        <Box className="mt-6">
          <Link href={lead ? courseHref(lead) : "/catalogue"} className="sg-btn hero-cta">
            {lead ? "Start learning" : "Browse courses"} <ArrowRight className="sg-icon sg-arrow" aria-hidden />
          </Link>
        </Box>
        <Text as="p" className="sg-hero-meta">
          {assigned > 0
            ? `${assigned} ${assigned === 1 ? "course is" : "courses are"} assigned to you. Pick up any of them from My Courses.`
            : "Nothing is assigned yet. The catalogue has courses you can join yourself."}
        </Text>
      </Box>
      <HeroArt />
    </Box>
  );
}

function ResumeHero({ lead, locale }) {
  if (!lead) {
    return (
      <Box as="section" className="sg-hero sg-in" style={{ "--i": 1 }} aria-labelledby="sg-hero-t">
        <Box className="sg-rim" aria-hidden />
        <Box className="sg-sheen" aria-hidden />
        <Box className="min-w-0">
          <Text as="p" className="sg-eyebrow">All caught up</Text>
          <Text as="h2" id="sg-hero-t">Nothing open right now</Text>
          <Text as="p">Every course assigned to you is finished. The catalogue has more when you are ready.</Text>
          <Box className="mt-6">
            <Link href="/catalogue" className="sg-btn hero-cta">
              Browse the catalogue <ArrowRight className="sg-icon sg-arrow" aria-hidden />
            </Link>
          </Box>
        </Box>
        <HeroArt />
      </Box>
    );
  }
  const pct = lead.progress_percentage ?? 0;
  const done = lead.course?.completed_lessons ?? 0;
  const total = lead.course?.total_lessons ?? 0;
  const nextLesson = total ? Math.min(done + 1, total) : null;
  const due = lead.due_date ? formatDay(lead.due_date, locale) : null;
  const left = minutesLabel(lead.remaining_minutes);
  return (
    <Box as="section" className="sg-hero sg-in" style={{ "--i": 1 }} aria-labelledby="sg-hero-t">
      <Box className="sg-rim" aria-hidden />
      <Box className="sg-sheen" aria-hidden />
      <Box className="min-w-0">
        <Text as="p" className="sg-eyebrow">{lead.status === "in-progress" ? "Continue where you left off" : "Up next for you"}</Text>
        <Text as="h2" id="sg-hero-t" className="line-clamp-2">{lead.course?.name}</Text>
        {!lead.session && (
          <Text as="p">
            {nextLesson ? `Lesson ${nextLesson} of ${total}` : "Ready when you are"}
            {left ? ` · ${left}` : ""}
          </Text>
        )}
        <Box className="sg-hero-stats">
          <Box><Box as="b" className="sg-num"><CountUp value={pct} suffix="%" /></Box>complete</Box>
          {total > 0 && <Box><Box as="b" className="sg-num">{done}/{total}</Box>lessons</Box>}
          {due && <Box><Box as="b">{due}</Box>due date</Box>}
        </Box>
        <Link href={courseHref(lead)} className="sg-btn hero-cta">
          {lead.status === "in-progress" ? "Continue learning" : "Start course"} <ArrowRight className="sg-icon sg-arrow" aria-hidden />
        </Link>
      </Box>
      <Box className="sg-resume-art" aria-hidden>
        <Box className="sg-resume-frame">
          <Box className="sg-cover">
            <CoverImage {...coverProps(lead)} alt="" fill sizes="360px" className="object-cover" unoptimized />
            <Box className="sg-play"><Play className="sg-icon" fill="currentColor" /></Box>
          </Box>
        </Box>
        <Box className="sg-resume-chip">
          <Ring pct={pct} />
          <Box>
            <Text as="span" className="block text-[12.5px] font-bold text-[#15132b]">{pct}% complete</Text>
            <Text as="span" className="block text-[11.5px] text-[#524b64]">{total ? `${done} of ${total} lessons` : "Keep going"}</Text>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

/* ── first-time checklist ────────────────────────────────────────────────── */

function Checklist({ steps, onAction }) {
  const done = steps.filter((s) => s.done).length;
  const nextIdx = steps.findIndex((s) => !s.done);
  const on = useMounted(300);
  return (
    <Box as="section" className="sg-panel sg-in" style={{ "--i": 2 }} aria-labelledby="sg-check-t">
      <Box className="sg-panel-head">
        <Text as="h2" id="sg-check-t" className="sg-section-title">Your getting-started checklist</Text>
        <Text as="span" className="sg-badge sg-b-tint" aria-live="polite">{done} of {steps.length} complete</Text>
      </Box>
      <Box className="sg-steps-progress mt-4" aria-hidden><Box as="i" style={{ width: on ? `${(done / steps.length) * 100}%` : 0 }} /></Box>
      <Box as="ol" className="sg-steps">
        {steps.map((s, i) => {
          const isNext = i === nextIdx;
          return (
            <Box as="li" key={s.key} className={cn("sg-step sg-in", s.done && "is-done", isNext && "next")} style={{ "--i": 3 + i }}>
              {s.href ? (
                <Link href={s.href} className="sg-step-link" aria-label={s.title} />
              ) : (
                <Box as="button" type="button" className="sg-step-link cursor-pointer bg-transparent" aria-label={s.title} onClick={() => onAction(s.key)} />
              )}
              <Box className="sg-step-num" aria-hidden>
                {s.done
                  ? <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  : <Text as="span" className="text-[15px] font-extrabold text-[#4c1d95]">{i + 1}</Text>}
              </Box>
              <Box className="min-w-0">
                <Text as="span" className="sg-step-title">{s.title}</Text>
                <Text as="span" className="sg-step-desc">{s.desc}</Text>
              </Box>
              {s.done
                ? <Text as="span" className="sg-badge sg-b-success"><CheckCircle2 className="sg-icon" aria-hidden />Done</Text>
                : isNext
                  ? <Text as="span" className="sg-badge sg-b-tint">Up next</Text>
                  : <Box aria-hidden />}
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/* ── established blocks ──────────────────────────────────────────────────── */

function AttentionCard({ i, tone, chip, chipTone, count, unit, href, linkLabel, empty }) {
  const quiet = !count;
  return (
    <Box className={cn("sg-attn sg-lift sg-in", quiet && "quiet")} style={{ "--i": i, "--_tone": quiet ? undefined : tone }}>
      <Text as="span" className={cn("sg-badge self-start", quiet ? "sg-b-idle" : chipTone)}>{chip}</Text>
      <Box className="mt-1 flex items-baseline gap-2">
        <Box as="span" className="big"><CountUp value={count} /></Box>
        <Text as="span" className="sg-meta">{unit}</Text>
      </Box>
      {quiet && <Text as="span" className="sg-meta">{empty}</Text>}
      <Link href={href} className="sg-link">{linkLabel} <ArrowRight className="sg-icon" aria-hidden /></Link>
    </Box>
  );
}

function StatTile({ i, Icon, label, value, suffix, sub, href }) {
  const body = (
    <>
      <Box className="sg-tile-icon" aria-hidden><Icon className="sg-icon" /></Box>
      <Box as="span" className="val">{value == null ? "—" : <CountUp value={value} suffix={suffix} />}</Box>
      <Text as="span" className="lbl">{label}</Text>
      <Text as="span" className="sg-meta">{sub}</Text>
    </>
  );
  return href ? (
    <Link href={href} className="sg-tile sg-lift sg-in" style={{ "--i": i }}>{body}</Link>
  ) : (
    <Box className="sg-tile sg-lift sg-in" style={{ "--i": i }}>{body}</Box>
  );
}

function Rail({ i, title, href, linkLabel, children }) {
  return (
    <Box as="section" className="sg-panel pad sg-in" style={{ "--i": i }}>
      <Box className="mb-4 flex items-center justify-between gap-2">
        <Text as="h2" className="sg-card-title">{title}</Text>
        {href && <Link href={href} className="sg-link">{linkLabel} <ArrowRight className="sg-icon" aria-hidden /></Link>}
      </Box>
      {children}
    </Box>
  );
}

function AssignmentRow({ c }) {
  const st = statusOf(c);
  const pct = c.progress_percentage ?? 0;
  const fillTone = st.tone === "sg-b-success" ? "ok" : st.tone === "sg-b-overdue" ? "over" : undefined;
  return (
    <Box className="sg-row">
      <Box className="sg-thumb">
        <CoverImage {...coverProps(c)} alt="" fill sizes="96px" className="object-cover" unoptimized />
      </Box>
      <Box className="min-w-0">
        <Link href={courseHref(c)} className="block after:absolute after:inset-0 after:content-['']">
          <Text as="span" className="block truncate text-[15px] font-semibold text-[#15132b]">{c.course?.name}</Text>
        </Link>
        {c.session ? (
          <Text as="span" className="sg-meta">Live session</Text>
        ) : (
          <Box className="sg-mini-prog mt-1.5 max-w-xs">
            <Bar pct={pct} tone={fillTone} label={`${c.course?.name}: ${pct}%`} />
            <Text as="span" className="sg-meta">{pct}% · {c.course?.completed_lessons ?? 0} of {c.course?.total_lessons ?? 0} lessons</Text>
          </Box>
        )}
      </Box>
      <Text as="span" className={cn("sg-badge", st.tone)}>
        {st.Icon && <st.Icon className="sg-icon" aria-hidden />}{st.label}
      </Text>
    </Box>
  );
}

function ThisMonth({ hours, goal }) {
  const on = useMounted(300);
  const pct = goal > 0 ? Math.min(100, Math.round((hours / goal) * 100)) : 0;
  return (
    <Rail i={6} title="This month" href="/progress" linkLabel="My progress">
      <Box className="flex items-baseline gap-1.5">
        <Box as="span" className="text-[30px] font-extrabold leading-none tracking-tight text-[#15132b]">
          <CountUp value={Math.round(hours * 10) / 10} />
        </Box>
        <Text as="span" className="sg-meta">of {goal} h goal</Text>
      </Box>
      <Box className="sg-hours-track mt-3" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Learning hours this month">
        <Box as="i" style={{ width: on ? `${pct}%` : 0 }} />
      </Box>
      <Text as="p" className="sg-meta mt-2">
        {pct >= 100 ? "Goal reached this month." : `${Math.max(0, Math.round((goal - hours) * 10) / 10)} h to go.`}
      </Text>
    </Rail>
  );
}

function DueSoon({ items, locale }) {
  if (!items.length) return null;
  return (
    <Rail i={7} title="Due soon" href="/my-courses" linkLabel="View all">
      <Box as="ol" className="sg-timeline">
        {items.map((d) => {
          const days = daysUntil(d.due_date);
          const dot = days == null ? "#c8bfd8" : days <= 3 ? "#b7791f" : days <= 7 ? "#8b5cf6" : "#1a5e3a";
          const dm = dayMonth(d.due_date, locale);
          return (
            <Box as="li" key={d.course_id}>
              <Box as="span" className="tdot" style={{ background: dot }} aria-hidden />
              <Link href={`/my-courses/${d.course_public_id ?? d.course_id}`} className="block hover:text-[#6d28d9]">
                <Text as="span" className="block truncate text-[13.5px] font-semibold text-[#15132b]">{d.name}</Text>
                <Text as="span" className="sg-meta">
                  {days == null ? "" : relDays(days, locale)}{dm ? ` · ${dm.day} ${dm.month}` : ""}
                  {typeof d.progress_percentage === "number" ? ` · ${d.progress_percentage}%` : ""}
                </Text>
              </Link>
            </Box>
          );
        })}
      </Box>
    </Rail>
  );
}

function Sessions({ sessions, locale }) {
  return (
    <Rail i={8} title="Upcoming sessions" href="/my-sessions" linkLabel="My sessions">
      {sessions === null ? (
        <Box className="sg-skel h-14" />
      ) : sessions.length === 0 ? (
        <Box className="flex items-center gap-3">
          <Box className="sg-date-tile grid h-12 place-items-center"><CalendarDays className="sg-icon" aria-hidden /></Box>
          <Box>
            <Text as="span" className="sg-meta block">No sessions booked.</Text>
            <Link href="/catalogue" className="sg-link">Find one <ArrowRight className="sg-icon" aria-hidden /></Link>
          </Box>
        </Box>
      ) : (
        <Box as="ul" className="space-y-3">
          {sessions.slice(0, 3).map((s) => {
            const dm = dayMonth(s.date, locale);
            const Icon = s.session_type === "ILT" ? MapPin : Video;
            return (
              <Box as="li" key={s.id}>
                <Link href="/my-sessions" className="flex items-center gap-3 rounded-xl p-1 transition-colors hover:bg-white">
                  <Box className="sg-date-tile">
                    <Box as="small">{dm?.month ?? "TBC"}</Box>
                    <Box as="b">{dm?.day ?? "–"}</Box>
                  </Box>
                  <Box className="min-w-0">
                    <Text as="span" className="block truncate text-[13.5px] font-semibold text-[#15132b]">{s.title}</Text>
                    <Text as="span" className="sg-meta inline-flex items-center gap-1">
                      <Icon className="size-3.5" aria-hidden />
                      {(s.start_time || "").slice(0, 5)}{s.end_time ? `–${String(s.end_time).slice(0, 5)}` : ""}
                    </Text>
                  </Box>
                </Link>
              </Box>
            );
          })}
        </Box>
      )}
    </Rail>
  );
}

const ACTIVITY_ICON = { lesson: Play, assessment: CheckCircle2, assignment: ClipboardList };

function Recent({ items }) {
  return (
    <Rail i={9} title="Recent activity">
      {items.length === 0 ? (
        <Text as="p" className="sg-meta">Your lessons and results will show here.</Text>
      ) : (
        <Box as="ol" className="space-y-3">
          {items.map((a, idx) => {
            const Icon = ACTIVITY_ICON[a.type] || ClipboardList;
            return (
              <Box as="li" key={idx} className="flex items-start gap-3">
                <Box className="grid size-7 shrink-0 place-items-center rounded-full bg-[#f0e7ff] text-[#6d28d9]"><Icon className="size-3.5" aria-hidden /></Box>
                <Box className="min-w-0">
                  <Text as="span" className="line-clamp-2 block text-[13px] font-medium leading-snug text-[#15132b]">{a.title}</Text>
                  <Text as="span" className="sg-meta">{a.time_label}</Text>
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Rail>
  );
}

function Journey({ journey }) {
  if (!journey?.total) return null;
  return (
    <Box as="section" className="sg-panel pad sg-in" style={{ "--i": 6 }} aria-labelledby="sg-journey-t">
      <Box className="sg-sub-h">
        <Box>
          <Text as="h2" id="sg-journey-t" className="sg-card-title">Learning journey</Text>
          <Text as="span" className="sg-meta">{journey.completed} of {journey.total} complete</Text>
        </Box>
        <Link href="/my-courses" className="sg-link">View all <ArrowRight className="sg-icon" aria-hidden /></Link>
      </Box>
      <Box as="ol" className="sg-journey">
        {journey.courses.map((c, i) => {
          const done = c.status === "completed";
          const current = c.status === "in-progress" && journey.courses.slice(0, i).every((x) => x.status === "completed");
          return (
            <Box as="li" key={c.course_id}>
              <Link href={`/my-courses/${c.course_public_id ?? c.course_id}`} className={cn(done && "done", current && "current", c.status === "assigned" && "opacity-70")}>
                <Box as="span" className="dotn">{done ? <Check className="size-3.5" aria-hidden /> : i + 1}</Box>
                <Box className="min-w-0">
                  <Text as="span" className="line-clamp-2 block text-[13px] font-semibold leading-snug text-[#15132b]">{c.name}</Text>
                  {current && <Text as="span" className="block text-[11.5px] font-bold text-[#6d28d9]">You are here</Text>}
                </Box>
              </Link>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/* ── page ────────────────────────────────────────────────────────────────── */

function HomeSkeleton() {
  return (
    <Box className="sg-stack" aria-busy="true" aria-label="Loading your home">
      <Box className="sg-skel h-16 w-2/3" />
      <Box className="sg-skel h-56" />
      <Box className="sg-grid-3"><Box className="sg-skel h-32" /><Box className="sg-skel h-32" /><Box className="sg-skel h-32" /></Box>
    </Box>
  );
}

export function GlossLearnerHome() {
  const { user } = useAuth();
  const locale = useLocale();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [sessions, setSessions] = useState(null);
  const [hello, setHello] = useState("Welcome back");
  const [profileOpen, setProfileOpen] = useState(false);
  const loaded = useRef(false);

  useEffect(() => { setHello(greeting()); }, []);

  useEffect(() => {
    if (!user || loaded.current) return;
    loaded.current = true;
    fetchDashboard().then(setData).catch((e) => setError(e.message || "Could not load your home."));
    apiClient("/api/learner/sessions")
      .then((d) => {
        const today = todayIso();
        setSessions(
          (d.sessions || [])
            .filter((s) => s.date && String(s.date).slice(0, 10) >= today && s.status !== "cancelled" && s.status !== "completed")
            .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.start_time).localeCompare(String(b.start_time))),
        );
      })
      .catch(() => setSessions([]));
  }, [user]);

  if (error) {
    return (
      <Box className="sg-panel pad sg-settle text-center">
        <Text as="p" className="mb-3 text-[14px] text-[#9d292f]">{error}</Text>
        <Box as="button" type="button" className="sg-btn secondary" onClick={() => window.location.reload()}>Try again</Box>
      </Box>
    );
  }
  if (!data) return <HomeSkeleton />;

  const {
    stats = {}, enrolled_courses = [], points = 0, rank = null, rank_of = 0, badges = 0,
    continue_learning = null, journey = { courses: [], completed: 0, total: 0 },
    upcoming_deadlines = [], recent_activity = [], overdue_items = [],
    streak = 0, certificates = null, points_this_month = 0,
  } = data;

  const firstName = user?.firstName || "there";
  const started = enrolled_courses.some((c) => c.status !== "assigned" || (c.progress_percentage ?? 0) > 0);
  const firstTime = !started && (stats.completed_courses ?? 0) === 0 && recent_activity.length === 0;

  /* ── First-time state ── */
  if (firstTime) {
    const steps = [
      {
        key: "profile", title: "Set up your profile",
        desc: "Add a photo so the people you learn with know who you are.",
        done: Boolean(user?.avatar),
      },
      {
        key: "pick", title: "Pick your first course",
        desc: "Open one assigned to you, or choose one from the catalogue.",
        done: enrolled_courses.length > 0,
        href: enrolled_courses.length ? "/my-courses" : "/catalogue",
      },
      {
        key: "lesson", title: "Finish your first lesson",
        desc: "Short lessons, saved as you go. Come back to any of them later.",
        done: false,
        href: continue_learning ? courseHref(continue_learning) : "/my-courses",
      },
      {
        key: "badge", title: "Earn your first badge",
        desc: "Complete a course or pass an assessment to unlock it.",
        done: badges > 0,
        href: "/achievements",
      },
    ];
    return (
      <Box className="sg-stack">
        <Box as="header" className="sg-in" style={{ "--i": 0 }}>
          <Text as="p" className="sg-eyebrow">Getting started</Text>
          <Text as="h2" className="sg-page-title mt-2">Welcome to your learning workspace, {firstName}</Text>
        </Box>
        <StartHero lead={continue_learning ?? enrolled_courses[0] ?? null} assigned={stats.assigned_courses ?? enrolled_courses.length} />
        <Checklist steps={steps} onAction={(k) => { if (k === "profile") setProfileOpen(true); }} />
        <MyProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
        <DashboardAiInsights variant="floating" />
      </Box>
    );
  }

  /* ── Established state ── */
  const dueThisWeek = upcoming_deadlines.filter((d) => {
    const n = daysUntil(d.due_date);
    return n != null && n >= 0 && n <= 7;
  });
  const sessionsThisWeek = (sessions ?? []).filter((s) => {
    const n = daysUntil(s.date);
    return n != null && n <= 7;
  });
  const assignments = enrolled_courses
    .filter((c) => c.status !== "completed")
    .sort((a, b) => {
      const oa = daysUntil(a.due_date) ?? 9999;
      const ob = daysUntil(b.due_date) ?? 9999;
      return oa - ob;
    })
    .slice(0, 6);
  const sub = (stats.in_progress_courses ?? 0) > 0
    ? `You have ${stats.in_progress_courses} ${stats.in_progress_courses === 1 ? "course" : "courses"} in progress.`
    : (stats.yet_to_start ?? 0) > 0
      ? `${stats.yet_to_start} ${stats.yet_to_start === 1 ? "course is" : "courses are"} waiting for you.`
      : "Here is where your learning stands today.";

  return (
    <Box className="sg-stack">
      <Box as="header" className="sg-in" style={{ "--i": 0 }}>
        <Text as="p" className="sg-eyebrow">Welcome back</Text>
        <Text as="h2" className="sg-page-title mt-2">{hello}, {firstName}</Text>
        <Text as="p" className="mt-1 text-[15px] text-[#524b64]">{sub}</Text>
      </Box>

      <ResumeHero lead={continue_learning} locale={locale} />

      <Box as="section" aria-labelledby="sg-attn-t">
        <Box className="sg-sub-h sg-in" style={{ "--i": 2 }}>
          <Text as="h2" id="sg-attn-t" className="sg-section-title">Needs your attention</Text>
        </Box>
        <Box className="sg-grid-3">
          <AttentionCard
            i={3} tone="#b7791f" chipTone="sg-b-overdue" chip="Overdue"
            count={overdue_items.length} unit={overdue_items.length === 1 ? "course" : "courses"}
            href="/my-courses" linkLabel="View overdue" empty="Nothing overdue. Nice work."
          />
          <AttentionCard
            i={4} tone="#8b5cf6" chipTone="sg-b-tint" chip="Due this week"
            count={dueThisWeek.length} unit={dueThisWeek.length === 1 ? "course" : "courses"}
            href="/my-courses" linkLabel="Open My Courses" empty="No due dates in the next 7 days."
          />
          <AttentionCard
            i={5} tone="#204e9f" chipTone="sg-b-progress" chip="Sessions this week"
            count={sessionsThisWeek.length} unit={sessionsThisWeek.length === 1 ? "session" : "sessions"}
            href="/my-sessions" linkLabel="Open the calendar" empty="No live sessions this week."
          />
        </Box>
      </Box>

      <Box as="section" aria-labelledby="sg-ach-t">
        <Box className="sg-sub-h sg-in" style={{ "--i": 5 }}>
          <Text as="h2" id="sg-ach-t" className="sg-section-title">Your achievements</Text>
          <Link href="/achievements" className="sg-link">All achievements <ArrowRight className="sg-icon" aria-hidden /></Link>
        </Box>
        <Box className="sg-tiles">
          <StatTile i={6} Icon={Sparkles} label="Points" value={points} sub={`${points_this_month.toLocaleString()} this month`} href="/leaderboard" />
          <StatTile i={7} Icon={Trophy} label="Rank" value={rank} sub={rank != null ? `of ${rank_of} learners` : "Not ranked"} href="/leaderboard" />
          <StatTile i={8} Icon={Medal} label="Badges" value={badges} sub="Earned so far" href="/achievements" />
          <StatTile i={9} Icon={Flame} label="Streak" value={streak} suffix={streak === 1 ? " day" : " days"} sub="Days in a row" />
          <StatTile i={10} Icon={Award} label="Certificates" value={certificates?.count ?? 0} sub="Ready to share" href="/certifications" />
        </Box>
      </Box>

      <Box className="sg-grid-2">
        <Box className="sg-stack min-w-0">
          <Box as="section" className="sg-panel pad sg-in" style={{ "--i": 5 }} aria-labelledby="sg-assign-t">
            <Box className="sg-sub-h">
              <Box>
                <Text as="h2" id="sg-assign-t" className="sg-card-title">My assignments</Text>
                <Text as="span" className="sg-meta">
                  {stats.in_progress_courses ?? 0} in progress · {stats.yet_to_start ?? 0} to start · {stats.completed_courses ?? 0} completed
                </Text>
              </Box>
              <Link href="/my-courses" className="sg-link">My Courses <ArrowRight className="sg-icon" aria-hidden /></Link>
            </Box>
            {assignments.length === 0 ? (
              <Box className="flex items-center gap-3 py-2">
                <CheckCircle2 className="sg-icon text-[#1a5e3a]" aria-hidden />
                <Text as="span" className="sg-meta">Everything assigned to you is complete.</Text>
              </Box>
            ) : (
              assignments.map((c) => <AssignmentRow key={c.enrollment_id ?? c.course?.id} c={c} />)
            )}
          </Box>

          <Journey journey={journey} />

          {/* The rest of the live Home, unchanged components in the preview. */}
          <Box className="sg-reuse sg-in space-y-6" style={{ "--i": 7 }}>
            <DashboardCohortPeers cohort={data.cohort_leaderboard} peers={data.learning_with_you ?? []} />
            <DashboardCommunity />
            <DashboardPendingSurveys />
            <DashboardRecommended />
          </Box>
        </Box>

        <Box as="aside" className="sg-stack min-w-0" aria-label="At a glance">
          <ThisMonth hours={stats.hours_this_month ?? 0} goal={stats.hours_goal ?? 10} />
          <DueSoon items={upcoming_deadlines} locale={locale} />
          <Sessions sessions={sessions} locale={locale} />
          <Recent items={recent_activity} />
        </Box>
      </Box>

      <DashboardAiInsights variant="floating" />
    </Box>
  );
}
