"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  AlertTriangle, ArrowRight, Award, CalendarClock, CalendarDays, Check, CheckCircle2,
  ClipboardList, Clock, Flame, GraduationCap, History, MapPin, Medal, Play, Route,
  Sparkles, Trophy, Video,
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
import { Checklist, CountUp } from "@/components/gloss/gloss-parts";
import {
  AccentTile, BigNumber, Donut, GradientBar, PageHero, Ring, Section,
} from "@/components/gloss/gloss-pro-parts";
import "@/components/gloss/gloss-pro-home.css";

/**
 * Learner Home in the Spectra Gloss Pro finish: the /test preview (owner,
 * 2026-12-04, "Gloss, turned up"). Same `GET /api/learner/dashboard` and
 * `GET /api/learner/sessions` payloads as before, no new figures; only the
 * presentation changed. Each group has its own accent (attention amber,
 * achievements gold, learning violet, journey blue, sessions green) and one
 * dominant card; charts are the shared Pro parts (Ring, Donut, GradientBar).
 *
 *   FIRST TIME (nothing started yet): spectrum hero with a progress ring and
 *   the getting-started checklist, whose steps tick themselves from real data.
 *
 *   ESTABLISHED: greeting hero carrying the resume course, "Needs your
 *   attention", achievements, My assignments (feature card + course mix +
 *   this month), Learning journey, then sessions, due soon and recent activity.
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
  if (c.status === "completed") return { tone: "sg-b-success", label: "Completed", Icon: CheckCircle2, accent: "green" };
  if (days != null && days < 0) return { tone: "sg-b-overdue", label: "Overdue", Icon: AlertTriangle, accent: "orange" };
  if (courseState({ status: c.status, progress: c.lessons_percentage ?? c.progress_percentage }).assessmentDue) {
    return { tone: "sg-b-progress", label: "Assessment to take", Icon: ClipboardList, accent: "blue" };
  }
  if (c.status === "in-progress") return { tone: "sg-b-progress", label: "In progress", Icon: Play, accent: "violet" };
  return { tone: "sg-b-idle", label: "Not started", Icon: null, accent: "indigo" };
}

/* ── group heading ───────────────────────────────────────────────────────── */

function GroupHead({ id, title, description, accent, icon, action, delay = 0 }) {
  return (
    <Box className={cn("sgp-h-head sgp-in", `sgp-a-${accent}`)} style={{ "--i": delay }}>
      <AccentTile icon={icon} accent={accent} size="sm" />
      <Box className="min-w-0 grow">
        <Text as="h2" id={id} className="sg-section-title">{title}</Text>
        {description ? <Text as="p" className="sgp-meta mt-0.5">{description}</Text> : null}
      </Box>
      {action ? <Link href={action.href} className="sg-link">{action.label} <ArrowRight className="sg-icon" aria-hidden /></Link> : null}
    </Box>
  );
}

/* ── hero ────────────────────────────────────────────────────────────────── */

function ResumeAside({ lead }) {
  const pct = lead.progress_percentage ?? 0;
  const done = lead.course?.completed_lessons ?? 0;
  const total = lead.course?.total_lessons ?? 0;
  return (
    <Box className="sgp-h-aside" aria-hidden>
      <Box className="sgp-h-frame">
        <Box className="sgp-h-cover-hero">
          <CoverImage {...coverProps(lead)} alt="" fill priority sizes="(min-width: 1024px) 420px, 0px" className="object-cover" unoptimized />
          {/* Same destination as "Continue learning"; the text button is the accessible one, so this is a pointer shortcut only. */}
          <Link href={courseHref(lead)} className="sgp-h-play" tabIndex={-1} aria-hidden><Play className="sg-icon" fill="currentColor" /></Link>
        </Box>
      </Box>
      <Box className="sgp-h-chip sgp-a-violet">
        <Ring value={pct} size={54} stroke={6} accent="violet" label={`${pct}% complete`} />
        <Box>
          <Box as="span" className="sgp-h-chip-t">{pct}% complete</Box>
          <Box as="span" className="sgp-h-chip-s">{total ? `${done} of ${total} lessons` : "Keep going"}</Box>
        </Box>
      </Box>
    </Box>
  );
}

function ResumeHero({ lead, locale, hello, firstName, sub }) {
  if (!lead) {
    return (
      <PageHero
        eyebrow="All caught up"
        title={`${hello},`}
        emphasis={firstName}
        summary="Every course assigned to you is finished. The catalogue has more when you are ready."
        actions={(
          <Link href="/catalogue" className="sg-btn hero-cta">
            Browse the catalogue <ArrowRight className="sg-icon sg-arrow" aria-hidden />
          </Link>
        )}
      />
    );
  }
  const pct = lead.progress_percentage ?? 0;
  const done = lead.course?.completed_lessons ?? 0;
  const total = lead.course?.total_lessons ?? 0;
  const nextLesson = total ? Math.min(done + 1, total) : null;
  const due = lead.due_date ? formatDay(lead.due_date, locale) : null;
  const left = minutesLabel(lead.remaining_minutes);
  const stats = [{ value: <CountUp value={pct} suffix="%" />, label: "complete" }];
  if (total > 0) stats.push({ value: `${done}/${total}`, label: "lessons" });
  if (due) stats.push({ value: due, label: "due date" });
  return (
    <PageHero
      eyebrow="Welcome back"
      title={`${hello},`}
      emphasis={firstName}
      summary={sub}
      stats={stats}
      aside={<ResumeAside lead={lead} />}
      actions={(
        <Link href={courseHref(lead)} className="sg-btn hero-cta">
          {lead.status === "in-progress" ? "Continue learning" : "Start course"} <ArrowRight className="sg-icon sg-arrow" aria-hidden />
        </Link>
      )}
    >
      <Box className="sgp-h-resume">
        <Text as="p" className="sgp-eyebrow">{lead.status === "in-progress" ? "Continue where you left off" : "Up next for you"}</Text>
        <Text as="h3" className="sgp-h-resume-name line-clamp-2">{lead.course?.name}</Text>
        {!lead.session && (
          <Text as="p" className="sgp-h-resume-meta">
            {nextLesson ? `Lesson ${nextLesson} of ${total}` : "Ready when you are"}
            {left ? ` · ${left}` : ""}
          </Text>
        )}
      </Box>
    </PageHero>
  );
}

/* ── attention ───────────────────────────────────────────────────────────── */

function AttentionCard({ i, accent, span, chipTone, chip, count, unit, href, linkLabel, empty }) {
  const quiet = !count;
  return (
    <Box className={cn("sgp-card edge sgp-lift sgp-in sgp-h-attn", `sgp-a-${accent}`, span, quiet && "quiet")} style={{ "--i": i }}>
      <Text as="span" className={cn("sg-badge self-start", quiet ? "sg-b-idle" : chipTone)}>{chip}</Text>
      <Box className="sgp-h-figure">
        <BigNumber value={count} />
        <Text as="span" className="sgp-meta">{unit}</Text>
      </Box>
      {quiet ? <Text as="span" className="sgp-meta">{empty}</Text> : null}
      <Link href={href} className="sg-link after:absolute after:inset-0 after:content-['']">{linkLabel} <ArrowRight className="sg-icon" aria-hidden /></Link>
    </Box>
  );
}

/* ── achievements ────────────────────────────────────────────────────────── */

function StatTile({ i, Icon, accent, label, value, suffix, sub, href, feature, pips }) {
  const body = (
    <>
      <AccentTile icon={Icon} accent={accent} size="md" />
      <Box as="span" className="sgp-h-stat-lbl">{label}</Box>
      {value == null ? <Box as="span" className="sgp-big">—</Box> : <BigNumber value={value} suffix={suffix} />}
      {pips != null ? (
        <Box as="span" className="sgp-h-pips" aria-hidden>
          {Array.from({ length: 7 }, (_, n) => <Box as="i" key={n} className={n < Math.min(pips, 7) ? "on" : undefined} />)}
        </Box>
      ) : null}
      <Text as="span" className="sgp-meta">{sub}</Text>
    </>
  );
  const cls = cn("sgp-card sgp-lift sgp-in sgp-h-stat", `sgp-a-${accent}`, feature && "feature");
  return href ? (
    <Link href={href} className={cls} style={{ "--i": i }}>{body}</Link>
  ) : (
    <Box className={cls} style={{ "--i": i }}>{body}</Box>
  );
}

/* ── assignments ─────────────────────────────────────────────────────────── */

function CourseCard({ c, feature, locale }) {
  const st = statusOf(c);
  const pct = c.progress_percentage ?? 0;
  const done = c.course?.completed_lessons ?? 0;
  const total = c.course?.total_lessons ?? 0;
  const days = daysUntil(c.due_date);
  return (
    <Box className={cn("sgp-h-course sgp-card sgp-lift sgp-in", `sgp-a-${st.accent}`, feature && "feature")}>
      <Box className="sgp-h-cover">
        <CoverImage {...coverProps(c)} alt="" fill sizes={feature ? "420px" : "260px"} className="object-cover" unoptimized />
      </Box>
      <Box className="sgp-h-course-body">
        <Text as="span" className={cn("sg-badge self-start", st.tone)}>
          {st.Icon && <st.Icon className="sg-icon" aria-hidden />}{st.label}
        </Text>
        <Link href={courseHref(c)} className="sgp-h-course-name after:absolute after:inset-0 after:content-['']">
          <Box as="span" className="line-clamp-2">{c.course?.name}</Box>
        </Link>
        {c.session ? (
          <Box className="sgp-h-foot">
            <Video className="sg-icon" aria-hidden />
            <Text as="span" className="sgp-meta">Live session</Text>
          </Box>
        ) : (
          <Box className="sgp-h-foot">
            <Ring value={pct} size={feature ? 64 : 52} stroke={6} accent={st.accent} label={`${c.course?.name}: ${pct}%`} />
            <Box className="min-w-0">
              <Box as="span" className="sgp-h-foot-t">{done} of {total} lessons</Box>
              {days != null && c.status !== "completed" ? (
                <Text as="span" className="sgp-meta block">{days < 0 ? `Was due ${relDays(days, locale)}` : `Due ${relDays(days, locale)}`}</Text>
              ) : null}
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
}

function CourseMix({ stats }) {
  const inProgress = stats.in_progress_courses ?? 0;
  const toStart = stats.yet_to_start ?? 0;
  const completed = stats.completed_courses ?? 0;
  const total = inProgress + toStart + completed;
  if (!total) return null;
  return (
    <Section title="Course mix" description="Where your courses stand" accent="violet" icon={GraduationCap} delay={6} className="sgp-h-mix">
      <Donut
        size={124} stroke={16} centerValue={total} centerLabel={total === 1 ? "course" : "courses"}
        segments={[
          { label: "In progress", value: inProgress, accent: "blue" },
          { label: "To start", value: toStart, accent: "amber" },
          { label: "Completed", value: completed, accent: "green" },
        ]}
      />
    </Section>
  );
}

function ThisMonth({ hours, goal }) {
  const pct = goal > 0 ? Math.min(100, Math.round((hours / goal) * 100)) : 0;
  return (
    <Section title="This month" accent="indigo" icon={Clock} action={{ href: "/progress", label: "My progress" }} delay={7} className="sgp-h-month">
      <Box className="sgp-h-month-top">
        <Ring value={pct} size={84} stroke={9} accent="indigo" label={`${pct}% of your monthly learning goal`} />
        <Box>
          <Box className="flex items-baseline gap-1.5">
            <BigNumber value={Math.round(hours * 10) / 10} />
            <Text as="span" className="sgp-meta">of {goal} h goal</Text>
          </Box>
          <Text as="p" className="sgp-meta mt-1">
            {pct >= 100 ? "Goal reached this month." : `${Math.max(0, Math.round((goal - hours) * 10) / 10)} h to go.`}
          </Text>
        </Box>
      </Box>
      <GradientBar value={pct} accent="indigo" size="lg" label="Learning hours this month" className="mt-4" />
    </Section>
  );
}

/* ── journey ─────────────────────────────────────────────────────────────── */

function Journey({ journey }) {
  if (!journey?.total) return null;
  return (
    <Section
      title="Learning journey" description={`${journey.completed} of ${journey.total} complete`}
      accent="blue" icon={Route} action={{ href: "/my-courses", label: "View all" }} delay={8} className="sgp-h-journey-card"
    >
      <GradientBar value={journey.completed} max={journey.total} accent="blue" label="Learning journey progress" className="mb-4" />
      <Box as="ol" className="sgp-h-journey">
        {journey.courses.map((c, i) => {
          const done = c.status === "completed";
          const current = c.status === "in-progress" && journey.courses.slice(0, i).every((x) => x.status === "completed");
          return (
            <Box as="li" key={c.course_id}>
              <Link href={`/my-courses/${c.course_public_id ?? c.course_id}`} className={cn(done && "done", current && "current", c.status === "assigned" && "idle")}>
                <Box as="span" className="dotn">{done ? <Check className="size-3.5" aria-hidden /> : i + 1}</Box>
                <Box className="min-w-0">
                  <Box as="span" className="sgp-h-j-name line-clamp-2">{c.name}</Box>
                  {current && <Box as="span" className="sgp-h-j-here">You are here</Box>}
                </Box>
              </Link>
            </Box>
          );
        })}
      </Box>
    </Section>
  );
}

/* ── schedule ────────────────────────────────────────────────────────────── */

function Sessions({ sessions, locale, span }) {
  return (
    <Section title="Upcoming sessions" accent="green" icon={CalendarDays} action={{ href: "/my-sessions", label: "My sessions" }} delay={9} className={span}>
      {sessions === null ? (
        <Box className="sg-skel h-14" />
      ) : sessions.length === 0 ? (
        <Box className="flex items-center gap-3">
          <Box className="sgp-h-date empty"><CalendarDays className="size-5" aria-hidden /></Box>
          <Box>
            <Text as="span" className="sgp-meta block">No sessions booked.</Text>
            <Link href="/catalogue" className="sg-link">Find one <ArrowRight className="sg-icon" aria-hidden /></Link>
          </Box>
        </Box>
      ) : (
        <Box as="ul" className="sgp-h-list">
          {sessions.slice(0, 3).map((s) => {
            const dm = dayMonth(s.date, locale);
            const Icon = s.session_type === "ILT" ? MapPin : Video;
            return (
              <Box as="li" key={s.id}>
                <Link href="/my-sessions" className="sgp-h-item">
                  <Box className="sgp-h-date">
                    <Box as="small">{dm?.month ?? "TBC"}</Box>
                    <Box as="b">{dm?.day ?? "–"}</Box>
                  </Box>
                  <Box className="min-w-0">
                    <Box as="span" className="sgp-h-item-t truncate">{s.title}</Box>
                    <Text as="span" className="sgp-meta inline-flex items-center gap-1">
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
    </Section>
  );
}

function DueSoon({ items, locale }) {
  return (
    <Section title="Due soon" accent="amber" icon={CalendarClock} action={{ href: "/my-courses", label: "View all" }} delay={10} className="span-5">
      <Box as="ol" className="sgp-h-list">
        {items.map((d) => {
          const days = daysUntil(d.due_date);
          const accent = days == null ? "indigo" : days <= 3 ? "orange" : days <= 7 ? "amber" : "green";
          const dm = dayMonth(d.due_date, locale);
          return (
            <Box as="li" key={d.course_id}>
              <Link href={`/my-courses/${d.course_public_id ?? d.course_id}`} className={cn("sgp-h-item", `sgp-a-${accent}`)}>
                <Box className="sgp-h-date">
                  <Box as="small">{dm?.month ?? "TBC"}</Box>
                  <Box as="b">{dm?.day ?? "–"}</Box>
                </Box>
                <Box className="min-w-0 grow">
                  <Box as="span" className="sgp-h-item-t truncate">{d.name}</Box>
                  <Text as="span" className="sgp-meta block">
                    {days == null ? "" : relDays(days, locale)}
                    {typeof d.progress_percentage === "number" ? ` · ${d.progress_percentage}%` : ""}
                  </Text>
                  {typeof d.progress_percentage === "number" ? (
                    <GradientBar value={d.progress_percentage} accent={accent} size="sm" label={`${d.name}: ${d.progress_percentage}%`} className="mt-1.5" />
                  ) : null}
                </Box>
              </Link>
            </Box>
          );
        })}
      </Box>
    </Section>
  );
}

const ACTIVITY_ICON = { lesson: Play, assessment: CheckCircle2, assignment: ClipboardList };

function Recent({ items }) {
  return (
    <Section title="Recent activity" accent="indigo" icon={History} delay={11} className="span-12">
      {items.length === 0 ? (
        <Text as="p" className="sgp-meta">Your lessons and results will show here.</Text>
      ) : (
        <Box as="ol" className="sgp-h-recent">
          {items.map((a, idx) => {
            const Icon = ACTIVITY_ICON[a.type] || ClipboardList;
            return (
              <Box as="li" key={idx} className="sgp-a-indigo">
                <AccentTile icon={Icon} accent="indigo" size="sm" />
                <Box className="min-w-0">
                  <Box as="span" className="sgp-h-item-t line-clamp-2">{a.title}</Box>
                  <Text as="span" className="sgp-meta">{a.time_label}</Text>
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Section>
  );
}

/* ── page ────────────────────────────────────────────────────────────────── */

function HomeSkeleton() {
  return (
    <Box className="sgp-page" aria-busy="true" aria-label="Loading your home">
      <Box className="sg-skel h-64" />
      <Box className="sgp-bento">
        <Box className="sg-skel h-40 span-6" /><Box className="sg-skel h-40 span-3" /><Box className="sg-skel h-40 span-3" />
      </Box>
      <Box className="sgp-h-kpis"><Box className="sg-skel h-36" /><Box className="sg-skel h-36" /><Box className="sg-skel h-36" /></Box>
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
      <Box className="sgp-card sg-settle text-center">
        <Text as="p" className="sgp-h-error mb-3">{error}</Text>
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
    const lead = continue_learning ?? enrolled_courses[0] ?? null;
    const assigned = stats.assigned_courses ?? enrolled_courses.length;
    const stepsDone = steps.filter((s) => s.done).length;
    return (
      <Box className="sgp-page">
        <PageHero
          eyebrow="Getting started"
          title="Welcome to your learning workspace,"
          emphasis={firstName}
          summary="Begin with one course, a lesson at a time. Your progress saves as you go."
          aside={(
            <Box className="sgp-h-start-aside">
              <Ring value={(stepsDone / steps.length) * 100} size={168} stroke={14} accent="violet" tone="dark" label={`${stepsDone} of ${steps.length} getting-started steps complete`}>
                <Box as="span" className="sgp-h-ring-mid"><Box as="b">{stepsDone}/{steps.length}</Box>steps done</Box>
              </Ring>
            </Box>
          )}
          actions={(
            <Link href={lead ? courseHref(lead) : "/catalogue"} className="sg-btn hero-cta">
              {lead ? "Start learning" : "Browse courses"} <ArrowRight className="sg-icon sg-arrow" aria-hidden />
            </Link>
          )}
          sub={assigned > 0
            ? `${assigned} ${assigned === 1 ? "course is" : "courses are"} assigned to you. Pick up any of them from My Courses.`
            : "Nothing is assigned yet. The catalogue has courses you can join yourself."}
        />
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
  const hasDue = upcoming_deadlines.length > 0;

  return (
    <Box className="sgp-page">
      <ResumeHero lead={continue_learning} locale={locale} hello={hello} firstName={firstName} sub={sub} />

      <Box as="section" aria-labelledby="sg-attn-t">
        <GroupHead id="sg-attn-t" title="Needs your attention" accent="amber" icon={AlertTriangle} delay={2} />
        <Box className="sgp-bento">
          <AttentionCard
            i={3} accent="orange" span="span-6" chipTone="sg-b-overdue" chip="Overdue"
            count={overdue_items.length} unit={overdue_items.length === 1 ? "course" : "courses"}
            href="/my-courses" linkLabel="View overdue" empty="Nothing overdue. Nice work."
          />
          <AttentionCard
            i={4} accent="amber" span="span-3" chipTone="sg-b-tint" chip="Due this week"
            count={dueThisWeek.length} unit={dueThisWeek.length === 1 ? "course" : "courses"}
            href="/my-courses" linkLabel="Open My Courses" empty="No due dates in the next 7 days."
          />
          <AttentionCard
            i={5} accent="blue" span="span-3" chipTone="sg-b-progress" chip="Sessions this week"
            count={sessionsThisWeek.length} unit={sessionsThisWeek.length === 1 ? "session" : "sessions"}
            href="/my-sessions" linkLabel="Open the calendar" empty="No live sessions this week."
          />
        </Box>
      </Box>

      <Box as="section" aria-labelledby="sg-ach-t">
        <GroupHead id="sg-ach-t" title="Your achievements" accent="amber" icon={Trophy} action={{ href: "/achievements", label: "All achievements" }} delay={5} />
        <Box className="sgp-h-kpis">
          <StatTile i={6} Icon={Sparkles} accent="amber" feature label="Points" value={points} sub={`${points_this_month.toLocaleString()} this month`} href="/leaderboard" />
          <StatTile i={7} Icon={Trophy} accent="orange" label="Rank" value={rank} sub={rank != null ? `of ${rank_of} learners` : "Not ranked"} href="/leaderboard" />
          <StatTile i={8} Icon={Medal} accent="violet" label="Badges" value={badges} sub="Earned so far" href="/achievements" />
          <StatTile i={9} Icon={Flame} accent="red" label="Streak" value={streak} suffix={streak === 1 ? " day" : " days"} sub="Days in a row" pips={streak} />
          <StatTile i={10} Icon={Award} accent="green" label="Certificates" value={certificates?.count ?? 0} sub="Ready to share" href="/certifications" />
        </Box>
      </Box>

      <Box as="section" aria-labelledby="sg-assign-t">
        <GroupHead
          id="sg-assign-t" title="My assignments" accent="violet" icon={GraduationCap} delay={5}
          description={`${stats.in_progress_courses ?? 0} in progress · ${stats.yet_to_start ?? 0} to start · ${stats.completed_courses ?? 0} completed`}
          action={{ href: "/my-courses", label: "My Courses" }}
        />
        <Box className="sgp-bento">
          <Box className="span-8 min-w-0">
            {assignments.length === 0 ? (
              <Box className="sgp-card sgp-in sgp-a-green flex items-center gap-3">
                <CheckCircle2 className="sg-icon sgp-h-ok" aria-hidden />
                <Text as="span" className="sgp-meta">Everything assigned to you is complete.</Text>
              </Box>
            ) : (
              <Box className="sgp-h-courses">
                {assignments.map((c, idx) => (
                  <CourseCard key={c.enrollment_id ?? c.course?.id} c={c} feature={idx === 0} locale={locale} />
                ))}
              </Box>
            )}
          </Box>
          <Box className="span-4 sgp-h-aside-col">
            <CourseMix stats={stats} />
            <ThisMonth hours={stats.hours_this_month ?? 0} goal={stats.hours_goal ?? 10} />
          </Box>
        </Box>
      </Box>

      <Journey journey={journey} />

      <Box className="sgp-bento">
        <Sessions sessions={sessions} locale={locale} span={hasDue ? "span-7" : "span-12"} />
        {hasDue ? <DueSoon items={upcoming_deadlines} locale={locale} /> : null}
        <Recent items={recent_activity} />
      </Box>

      {/* The rest of the live Home, unchanged components in the preview. */}
      <Box className="sg-reuse sg-in space-y-6" style={{ "--i": 12 }}>
        <DashboardCohortPeers cohort={data.cohort_leaderboard} peers={data.learning_with_you ?? []} />
        <DashboardCommunity />
        <DashboardPendingSurveys />
        <DashboardRecommended />
      </Box>

      <DashboardAiInsights variant="floating" />
    </Box>
  );
}
