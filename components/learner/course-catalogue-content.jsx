"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  MonitorPlay,
  CalendarDays,
  CheckCircle2,
  Clock,
  Hourglass,
  Layers,
  MapPin,
  PlusCircle,
  Search,
  Users,
  Video,
  Sparkles,
  Star,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { formatDay, formatTimeRange } from "@/lib/dates";
import { ApiError } from "@/lib/api-client";
import { categoryColor, categoryKey, categoryTint } from "@/lib/course-taxonomy";
import { useLocale, useTranslations } from "next-intl";
import { sessionFormatLabel } from "@/lib/session-types";
import { ImportanceFlag } from "@/components/shared/course-card";
import { useSessionFormat } from "@/lib/use-session-format";
import {
  isBookable, isMyBatch, scheduleOf, sittingsOf,
} from "@/lib/sittings";
import {
  enrolInCourse,
  enrolInSession,
  fetchCatalogue,
  leaveSession,
} from "@/services/api/catalogue-api";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CourseArt } from "@/components/shared/course-art";
import { KpiStatCard } from "@/components/shared/kpi-stat-card";
import { DateChangeChip, SessionDateList, useSessionDatesText } from "@/components/shared/session-dates";

/**
 * The Course Catalogue — what this learner may add to their own learning,
 * restyled to the Harbor reference: a KPI stat-card row, a search + filter bar,
 * an "All Learning" grid, and a "Recommended for you" row.
 *
 * The decision records in screens-learner-learning.md §10.3.1.19 still hold and
 * are the reason this is a restyle, not a rewrite:
 *   - COURSES AND SESSIONS ARE DELIBERATELY NOT THE SAME CARD. Four signals
 *     separate them — the type chip, the stripe/mode colour, what the body
 *     reports, and what the button says.
 *   - NOTHING HERE DECIDES WHETHER SOMETHING IS JOINABLE. `is_enrolled`,
 *     `is_full`, `seats_left`, `waitlist_position` all arrive from the API,
 *     which enforces them.
 *   - A learner can leave a SESSION and not a COURSE; the absent control is the
 *     honest one.
 *   - After any action the page REFETCHES rather than patching the row.
 *
 * The reference's manager-approval / request-access, prerequisites and
 * pathways-in-catalogue are deliberately NOT built — this product has no such
 * backend, and a control that does nothing is the screen that lies (§10.3.1.2).
 */

/**
 * The catalogue is two tabs (owner's call, 2026-12-01): COURSES (every open
 * self-enrol course, e-learning included, own and Platform) and LIVE SESSIONS
 * (every open self-enrol session). Each tab has its own filter: a course by
 * category, a session by delivery format. Search is shared. `?tab=sessions`
 * opens the second tab directly (the Home quick action "My sessions" does not
 * use it; a booking link may).
 */
const SESSION_FORMATS = ["all", "ILT", "Virtual", "Webinar"];

/** Delivery mode → the stripe and pill colour (§10.1 / §10.3.1.17). */
const SESSION_TONE = {
  ILT: { bar: "bg-accent-blue", text: "text-accent-blue", icon: MapPin, wordKey: "ILT" },
  Virtual: { bar: "bg-navy", text: "text-navy", icon: Video, wordKey: "Virtual" },
  Webinar: { bar: "bg-success", text: "text-success", icon: Video, wordKey: "Webinar" },
};

/** A category's display name; the stored value is unchanged. */
function useCategoryName() {
  const t = useTranslations("courses");
  return (cat) => {
    const k = categoryKey(cat);
    return k ? t(`categories.${k}`) : cat;
  };
}

export function CourseCatalogueContent() {
  const t = useTranslations("courses.catalogue");
  const router = useRouter();
  const categoryName = useCategoryName();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState("courses");
  // `?tab=sessions` deep-links the second tab; read after mount so the page
  // shell stays static (no Suspense boundary for useSearchParams).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "sessions") setTab("sessions");
  }, []);
  const [format, setFormat] = useState("all");
  const tFormat = useTranslations("courses.card.type");
  const [category, setCategory] = useState("all");
  // Audit CT1: the catalogue opens on what the learner can still join.
  // "All" brings the joined ones back, marked as already theirs.
  const [show, setShow] = useState("open");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [note, setNote] = useState(null);
  // Cards joined during THIS visit stay on screen under "Open to join", so the
  // learner sees "Booked, see My Sessions" instead of the card vanishing the
  // moment they press the button. A reload applies the filter to them again.
  const [touched, setTouched] = useState(() => new Set());

  const load = useCallback(async () => {
    try {
      setData(await fetchCatalogue());
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.loadFailed"));
      setData({ courses: [], sessions: [] });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(key, fn, said) {
    setBusyId(key);
    setNote(null);
    setTouched((prev) => new Set(prev).add(key));
    try {
      const res = await fn();
      setNote(said(res));
      await load();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.failed"));
    } finally {
      setBusyId(null);
    }
    return false;
  }

  const courses = data?.courses ?? [];
  const sessions = data?.sessions ?? [];

  const categories = useMemo(
    () => [...new Set(courses.map((c) => c.category).filter(Boolean))].sort(),
    [courses],
  );

  const { shownCourses, shownSessions } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (...fields) =>
      !q || fields.filter(Boolean).join(" ").toLowerCase().includes(q);
    return {
      shownCourses: courses.filter(
        (c) =>
          (category === "all" || c.category === category) &&
          (show === "all" || !c.is_enrolled || touched.has(`c${c.id}`)) &&
          match(c.name, c.category, c.tags, c.description),
      ),
      shownSessions: sessions.filter(
        (s) =>
          (format === "all" || (s.session_type || "ILT") === format) &&
          (show === "all" || (!s.is_enrolled && !s.is_waitlisted) || touched.has(`s${s.id}`)) &&
          match(s.title, s.trainer, s.venue_url, s.description),
      ),
    };
  }, [courses, sessions, format, category, query, show, touched]);

  if (!data) {
    return (
      <Box className="space-y-5">
        <Box className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </Box>
        <Box className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72 w-full rounded-xl" />)}
        </Box>
      </Box>
    );
  }

  const total = courses.length + sessions.length;
  if (total === 0) return <EmptyCatalogue />;

  const joinedCourses = courses.filter((c) => c.is_enrolled).length;
  const joinedSessions = sessions.filter((s) => s.is_enrolled).length;
  const available =
    courses.filter((c) => !c.is_enrolled).length +
    sessions.filter((s) => !s.is_enrolled && !s.is_waitlisted).length;

  return (
    <Box className="space-y-5">
      {error && (
        <Box className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2">
          <Text as="p" className="text-[13px] text-danger">{error}</Text>
        </Box>
      )}
      {note && (
        <Box className="rounded-lg border border-success/40 bg-success/10 px-3 py-2">
          <Text as="p" className="text-[13px] text-success">{note}</Text>
        </Box>
      )}

      {/* KPI row */}
      <Box className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiStatCard icon={Layers} tone="accent" value={total} label={t("kpi.openToJoin")} sub={t("kpi.categories", { count: categories.length })} />
        <KpiStatCard icon={CheckCircle2} tone="success" value={joinedCourses + joinedSessions} label={t("kpi.alreadyJoined")} sub={total ? t("kpi.pctOfCatalogue", { pct: Math.round(((joinedCourses + joinedSessions) / total) * 100) }) : "—"} />
        <KpiStatCard icon={PlusCircle} tone="warning" value={available} label={t("kpi.availableToJoin")} sub={t("kpi.readyToStart")} />
        <KpiStatCard icon={CalendarDays} tone="rust" value={sessions.length} label={t("kpi.openSessions")} sub={sessions.length ? t("kpi.keepDateFree") : t("kpi.noneOpen")} />
      </Box>

      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <Box className="flex flex-wrap items-center gap-2">
          <TabsList className="h-10 p-1">
            <TabsTrigger value="courses" className="h-8 gap-2 px-3 text-[13px]">
              <BookOpen className="size-4" />
              {t("tabs.courses")}
              <Text as="span" className="rounded-full bg-surface-3 px-1.5 font-mono text-[10.5px] font-bold text-text-2">{courses.length}</Text>
            </TabsTrigger>
            <TabsTrigger value="sessions" className="h-8 gap-2 px-3 text-[13px]">
              <CalendarDays className="size-4" />
              {t("tabs.sessions")}
              <Text as="span" className="rounded-full bg-surface-3 px-1.5 font-mono text-[10.5px] font-bold text-text-2">{sessions.length}</Text>
            </TabsTrigger>
          </TabsList>

          {/* Search is shared; the second filter belongs to the open tab. */}
          <Box className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-text-3" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === "sessions" ? t("searchSessions") : t("searchPlaceholder")}
              aria-label={tab === "sessions" ? t("searchSessions") : t("searchPlaceholder")}
              className="h-9 ps-8 text-[13px]"
            />
          </Box>
          {tab === "courses" ? (
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger className="h-9 w-[170px] text-[13px]">
                <SelectValue>{category === "all" ? t("allCategories") : categoryName(category)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("allCategories")}</SelectItem>
                {categories.map((c) => <SelectItem key={c} value={c}>{categoryName(c)}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : (
            <Select value={format} onValueChange={setFormat}>
              <SelectTrigger className="h-9 w-[170px] text-[13px]">
                <SelectValue>{format === "all" ? t("allFormats") : sessionFormatLabel(format, tFormat)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {SESSION_FORMATS.map((f) => (
                  <SelectItem key={f} value={f}>{f === "all" ? t("allFormats") : sessionFormatLabel(f, tFormat)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Box role="group" aria-label={t("show.label")} className="inline-flex h-9 rounded-lg border border-line bg-surface p-0.5">
            {["open", "all"].map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={show === v}
                onClick={() => setShow(v)}
                className={cn(
                  "rounded-md px-3 text-[12.5px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue",
                  show === v ? "bg-accent-blue text-white" : "text-text-2 hover:bg-surface-2",
                )}
              >
                {t(`show.${v}`)}
              </button>
            ))}
          </Box>
        </Box>

        <TabsContent value="courses" className="space-y-3">
          {shownCourses.length === 0 ? (
            <NoMatch empty={courses.length === 0} kind="courses" allJoined={show === "open" && courses.length > 0 && courses.every((c) => c.is_enrolled)} onShowAll={() => setShow("all")} />
          ) : (
            <Box className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {shownCourses.map((c) => (
                <CourseCard
                  key={`c${c.id}`}
                  course={c}
                  busy={busyId === `c${c.id}`}
                  // "Start learning" means it: an e-learning course has no seat
                  // and no date, so joining it and starting it are one act and
                  // the learner lands in the course (owner, 2026-12-03). A
                  // session is BOOKED instead, and stays on this page.
                  onEnrol={async () => {
                    const ok = await act(`c${c.id}`, () => enrolInCourse(c.id), () => t("notes.courseAdded", { name: c.name }));
                    if (ok) router.push(`/my-courses/${c.public_id ?? c.id}`);
                  }}
                />
              ))}
            </Box>
          )}
        </TabsContent>

        <TabsContent value="sessions" className="space-y-3">
          {shownSessions.length === 0 ? (
            <NoMatch empty={sessions.length === 0} kind="sessions" allJoined={show === "open" && sessions.length > 0 && sessions.every((x) => x.is_enrolled || x.is_waitlisted)} onShowAll={() => setShow("all")} />
          ) : (
            <Box className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {shownSessions.map((s) => (
                <SessionCard
                  key={`s${s.id}`}
                  session={s}
                  busy={busyId === `s${s.id}`}
                  onEnrol={(batchIds = null) =>
                    act(`s${s.id}`, () => enrolInSession(s.id, batchIds), (r) =>
                      r.state === "waitlisted"
                        ? t("notes.waitlisted", { position: r.position, title: s.title })
                        : t("notes.booked", { title: s.title }),
                    )
                  }
                  onLeave={() =>
                    act(`s${s.id}`, () => leaveSession(s.id), (r) =>
                      r.was === "waitlisted"
                        ? t("notes.leftWaitlist", { title: s.title })
                        : t("notes.gaveUp", { title: s.title }),
                    )
                  }
                />
              ))}
            </Box>
          )}
        </TabsContent>
      </Tabs>

    </Box>
  );
}

/** An empty tab: nothing open of this kind, or nothing matching the filters. */
function NoMatch({ empty, kind, allJoined = false, onShowAll }) {
  const t = useTranslations("courses.catalogue");
  if (allJoined) {
    // Everything here is already theirs: say so, and offer the way back.
    return (
      <Box className="rounded-xl border border-dashed border-line-strong bg-surface px-4 py-12 text-center">
        <CheckCircle2 className="mx-auto size-7 text-success" />
        <Text as="p" className="mt-2 text-[13px] font-semibold text-ink">{t(`allJoined.${kind}`)}</Text>
        <Text as="p" className="mt-1 text-[12px] text-text-2">{t("allJoined.hint")}</Text>
        <button
          type="button"
          onClick={onShowAll}
          className="mt-3 inline-flex min-h-10 items-center rounded-lg border border-line bg-surface px-4 text-[13px] font-semibold text-ink hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
        >
          {t("allJoined.showAll")}
        </button>
      </Box>
    );
  }
  const Icon = kind === "sessions" ? CalendarDays : empty ? BookOpen : Search;
  return (
    <Box className="rounded-xl border border-dashed border-line-strong bg-surface px-4 py-12 text-center">
      <Icon className="mx-auto size-7 text-text-3" />
      <Text as="p" className="mt-2 text-[13px] font-semibold text-ink">
        {empty ? t(`tabs.${kind}Empty`) : t("noMatch")}
      </Text>
      {!empty && <Text as="p" className="mt-1 text-[12px] text-text-2">{t("noMatchHint")}</Text>}
    </Box>
  );
}

function EmptyCatalogue() {
  const t = useTranslations("courses.catalogue");
  return (
    <Box className="rounded-xl border border-dashed border-line-strong bg-surface px-4 py-12 text-center">
      <BookOpen className="mx-auto size-8 text-text-3" />
      <Text as="p" className="mt-2 text-[13px] font-semibold text-ink">{t("empty.title")}</Text>
      <Text as="p" className="mx-auto mt-1 max-w-md text-[12px] text-text-2">
        {t.rich("empty.body", {
          courses: (chunks) => <Link href="/my-courses" className="text-accent-blue hover:underline">{chunks}</Link>,
          sessions: (chunks) => <Link href="/my-sessions" className="text-accent-blue hover:underline">{chunks}</Link>,
        })}
      </Text>
    </Box>
  );
}

/* ───────────────────────────── Course card ─────────────────────────────── */

function CourseCard({ course, busy, onEnrol }) {
  const t = useTranslations("courses.catalogue");
  const tc = useTranslations("courses");
  const categoryName = useCategoryName();
  const colour = categoryColor(course.category);
  return (
    <Box className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow)] transition-transform hover:-translate-y-0.5">
      <Box className="relative h-32 w-full overflow-hidden">
        <CourseArt thumbnailUrl={course.thumbnail_url} contentType="MIXED" category={course.category} seed={course.public_id ?? course.id} alt="" className="h-full w-full" />
        <Box className="h-[3px] w-full absolute top-0 start-0 z-10" style={{ backgroundColor: colour }} />
        <Box className="absolute start-2 top-2.5 z-10 flex items-center gap-1 rounded-md bg-white/85 px-1.5 py-0.5 backdrop-blur-sm">
          {/* Every course is "E-learning", whatever it is built from (owner,
              2026-12-03); a session card names its format instead. */}
          <MonitorPlay aria-hidden className="size-3 text-accent-blue" />
          <Text as="span" className="font-mono text-[9.5px] font-bold uppercase tracking-wide text-navy">{tc("card.type.elearning")}</Text>
        </Box>
        {course.is_mandatory && (
          // Navy with a shield, the ribbon My Courses and Home draw: red is
          // kept for overdue and not passed (§10.3.1.3).
          <ImportanceFlag className="absolute end-2 top-2.5 z-10 px-1.5 py-0.5 text-[9.5px]">
            {course.category === "Compliance" ? tc("myCourses.flag.compliance") : tc("myCourses.flag.required")}
          </ImportanceFlag>
        )}
      </Box>

      <Box className="flex flex-1 flex-col p-3.5">
        {course.category && (
          <Text as="p" className="font-mono text-[10px] font-semibold uppercase tracking-wide" style={{ color: colour }}>
            {categoryName(course.category)}
          </Text>
        )}
        <Text as="h3" className="mt-1 line-clamp-2 text-[13.5px] font-bold text-ink">{course.name}</Text>
        <Text as="p" className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-[12px] leading-relaxed text-text-2">
          {course.description || ""}
        </Text>
        {/* Why take it, from its own skill tags (audit CT3, the Home
            "Recommended" line). Reserved height keeps the grid aligned. */}
        <Text as="p" className="mt-1 flex min-h-[1.1rem] items-center gap-1 truncate text-[11.5px] font-medium text-text-2">
          {Array.isArray(course.skills) && course.skills.length > 0 && (
            <>
              <Sparkles aria-hidden className="size-3.5 shrink-0 text-warning" />
              <Text as="span" className="truncate text-[length:inherit] text-inherit">
                {t("course.builds", { skills: course.skills.slice(0, 2).join(", ") })}
              </Text>
            </>
          )}
        </Text>

        <Box className="mt-auto flex items-center gap-3 border-t border-line pt-2.5 text-[11px] text-text-2">
          <Text as="span" className="flex items-center gap-1">
            <BookOpen className="size-3.5 text-text-3" />
            {t("course.lessons", { count: course.lessons_count })}
          </Text>
          {course.duration_minutes > 0 && (
            <Text as="span" className="flex items-center gap-1">
              <Clock className="size-3.5 text-text-3" />
              {formatMinutes(course.duration_minutes, tc)}
            </Text>
          )}
          {/* Its learners' rating, from three ratings up (the API sends null
              below that, so one 2-star review never brands a course). */}
          {course.rating && (
            <Text
              as="span"
              className="flex items-center gap-1 font-semibold text-ink"
              title={t("course.ratingTitle", { average: course.rating.average, count: course.rating.count })}
            >
              <Star aria-hidden className="size-3.5 fill-warning text-warning" />
              {course.rating.average.toFixed(1)}
              <Text as="span" className="font-normal text-text-3 text-[length:inherit]">({course.rating.count})</Text>
            </Text>
          )}
          {/* A bare "8" beside a people icon did not say what it counted. */}
          <Text as="span" className="ms-auto flex items-center gap-1 text-text-3">
            <Users aria-hidden className="size-3.5" />
            {t("course.enrolled", { count: Number(course.enrolled_count) || 0 })}
          </Text>
        </Box>
      </Box>

      <Box className="border-t border-line p-3 pt-2.5">
        {course.is_enrolled ? (
          <Link href={`/my-courses/${course.public_id ?? course.id}`} className="block">
            <Button variant="outline" size="sm" className="w-full cursor-pointer text-xs">
              <CheckCircle2 className="me-1.5 size-3.5 text-success" />
              {t("course.alreadyYours")}
              <ArrowRight className="ms-1.5 size-3.5 rtl:-scale-x-100" />
            </Button>
          </Link>
        ) : (
          <Button size="sm" className="w-full cursor-pointer text-xs" disabled={busy} onClick={() => onEnrol()}>
            {busy ? t("course.adding") : t("course.add")}
            <ArrowRight className="ms-1.5 size-3.5 rtl:-scale-x-100" />
          </Button>
        )}
      </Box>
    </Box>
  );
}

/* ───────────────────────────── Session card ────────────────────────────── */

function SessionCard({ session, busy, onEnrol, onLeave }) {
  const t = useTranslations("courses.catalogue");
  const tFormat = useTranslations("courses.card.type");
  const sessionDatesText = useSessionDatesText();
  const locale = useLocale();
  const tone = SESSION_TONE[session.session_type] ?? SESSION_TONE.ILT;
  const ToneIcon = tone.icon;
  const sittings = sittingsOf(session);
  // Since 0076 every date has a batch; the picker is only for a session where
  // some date offers a CHOICE. One batch per date books like a single sitting.
  const perDate = new Map();
  for (const x of sittings) {
    if (x.batch_id === null || x.status === "cancelled") continue;
    const k = x.session_date_id ?? x.dates?.[0];
    perDate.set(k, (perDate.get(k) ?? 0) + 1);
  }
  const batched = [...perDate.values()].some((n) => n > 1);
  const openSittings = sittings.filter(isBookable);

  return (
    <Box className="flex flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow)] transition-transform hover:-translate-y-0.5">
      <Box className="relative h-32 w-full overflow-hidden">
        <CourseArt thumbnailUrl={session.thumbnail_url} contentType="session" seed={session.public_id ?? session.id} alt="" className="h-full w-full" />
        <Box className={cn("absolute top-0 start-0 z-10 h-[3px] w-full", tone.bar)} />
        <Box className="absolute start-2 top-2.5 z-10 flex items-center gap-1 rounded-md bg-white/85 px-1.5 py-0.5 backdrop-blur-sm">
          <ToneIcon className={cn("size-3", tone.text)} />
          <Text as="span" className="font-mono text-[9.5px] font-bold uppercase tracking-wide text-navy">
            {sessionFormatLabel(session.session_type, tFormat)}
          </Text>
        </Box>
      </Box>

      <Box className="flex flex-1 flex-col p-3.5">
        <Text as="p" className={cn("font-mono text-[10px] font-semibold uppercase tracking-wide", tone.text)}>
          {t(`mode.${tone.wordKey}`)}
        </Text>
        <Text as="h3" className="mt-1 line-clamp-2 text-[13.5px] font-bold text-ink">{session.title}</Text>

        <Box className="mt-2 space-y-1 text-[11px] text-text-2">
          {session.dates_text || (session.schedule?.length ?? 0) > 0 ? (
            <Box data-testid={`session-dates-${session.id}`} className="space-y-1">
              <Text as="p" className="flex items-start gap-1.5">
                <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-text-3" />
                <Text as="span">{sessionDatesText(session)}</Text>
              </Text>
              {session.rescheduled && <SessionDateList session={session} compact className="ps-5" />}
            </Box>
          ) : (
            <Text as="p" className="flex items-center gap-1.5">
              <CalendarDays className="size-3.5 shrink-0 text-text-3" />
              {batched
                ? t("session.batchesOpen", { count: openSittings.length })
                : `${formatDate(session.date, locale, t)} · ${(formatTimeRange(session.start_time, session.end_time, locale) ?? "")}`}
            </Text>
          )}
          <Text as="p" className="flex items-center gap-1.5">
            <ToneIcon className="size-3.5 shrink-0 text-text-3" />
            <Text as="span" className="truncate">{session.venue_url}</Text>
          </Text>
          <Text as="p" className="flex items-center gap-1.5">
            <Users className="size-3.5 shrink-0 text-text-3" />
            {session.trainer}
          </Text>
        </Box>

        <Box className="mt-auto border-t border-line pt-2.5">
          <SeatMeter session={session} />
        </Box>
      </Box>

      <Box className="space-y-1.5 border-t border-line p-3 pt-2.5">
        {batched ? (
          <BatchPicker session={session} sittings={sittings} busy={busy} onEnrol={onEnrol} onLeave={onLeave} />
        ) : session.is_enrolled ? (
          <>
            <Link href="/my-sessions" className="block">
              <Button variant="outline" size="sm" className="w-full cursor-pointer text-xs">
                <CheckCircle2 className="me-1.5 size-3.5 text-success" />
                {t("session.booked")}
                <ArrowRight className="ms-1.5 size-3.5 rtl:-scale-x-100" />
              </Button>
            </Link>
            <button type="button" onClick={onLeave} disabled={busy}
              className="w-full cursor-pointer text-[11px] text-text-3 underline-offset-2 hover:text-danger hover:underline disabled:cursor-not-allowed">
              {busy ? t("session.working") : t("session.giveUp")}
            </button>
          </>
        ) : session.is_waitlisted ? (
          <>
            <Box className="flex items-center justify-center gap-1.5 rounded-md border border-warning/40 bg-warning/12 px-2 py-2">
              <Hourglass className="size-3.5 text-warning" />
              <Text as="span" className="text-[12px] font-semibold text-warning">
                {session.waitlist_position ? t("session.waitlistNumber", { position: session.waitlist_position }) : t("session.onWaitlist")}
              </Text>
            </Box>
            <button type="button" onClick={onLeave} disabled={busy}
              className="w-full cursor-pointer text-[11px] text-text-3 underline-offset-2 hover:text-danger hover:underline disabled:cursor-not-allowed">
              {busy ? t("session.working") : t("session.leaveWaitlist")}
            </button>
          </>
        ) : session.is_full ? (
          <>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onEnrol()}
              className="w-full cursor-pointer border-warning/50 text-xs text-warning hover:bg-warning hover:text-white">
              <Hourglass className="me-1.5 size-3.5" />
              {busy ? t("session.joining") : t("session.joinWaitlist")}
            </Button>
            <Text as="p" className="text-center text-[11px] text-text-3">
              {t("session.fullNote")}
            </Text>
          </>
        ) : (
          <Button size="sm" className="w-full cursor-pointer text-xs" disabled={busy} onClick={() => onEnrol()}>
            <CalendarDays className="me-1.5 size-3.5" />
            {busy ? t("session.booking") : t("session.book")}
          </Button>
        )}
      </Box>
    </Box>
  );
}

/**
 * The per-date batch picker (0076). A learner attends EVERY date and sits in one
 * batch on each, so each date with more than one open batch asks for a choice;
 * a date with a single open batch is placed automatically and only listed.
 * Every row is a sitting the server derived, so seats and "full" cannot
 * disagree with what Book will do. Booking sends `batch_ids`, one per choice.
 */
function BatchPicker({ session, sittings, busy, onEnrol, onLeave }) {
  const t = useTranslations("courses.catalogue");
  const fmt = useSessionFormat();
  const [picked, setPicked] = useState({});
  const waitBatch = session.waitlist_batch_id ?? null;
  const myIds = session.my_batch_ids?.length
    ? session.my_batch_ids
    : session.my_batch_id != null ? [session.my_batch_id] : [];
  const placed = session.is_enrolled || session.is_waitlisted || myIds.length > 0 || waitBatch != null;

  /* One group per date: the schedule gives the order and the change chips, the
     sittings (grouped by session_date_id) give the batches on it. */
  const groups = scheduleOf(session).map((d) => {
    const key = d.id ?? d.date;
    const batches = sittings.filter(
      (x) => x.batch_id !== null && (x.session_date_id ?? x.dates?.[0]) === key,
    );
    return { d, key, batches, open: batches.filter(isBookable) };
  }).filter((g) => g.batches.length > 0);

  if (groups.length === 0 || groups.every((g) => g.open.length === 0 && !placed)) {
    return (
      <Text as="p" className="text-center text-[11px] text-text-3">
        {t("batch.noneOpen")}
      </Text>
    );
  }

  const choiceGroups = groups.filter((g) => g.open.length > 1);
  const ready = choiceGroups.every((g) => picked[g.key] != null);
  const chosenSittings = groups.flatMap((g) =>
    g.open.length === 1 ? g.open : g.open.filter((x) => x.batch_id === picked[g.key]));
  const willWaitlist = chosenSittings.some((x) => x.is_full);

  return (
    <Box className="space-y-2">
      <Text as="p" className="font-mono text-[10px] font-semibold uppercase tracking-wide text-text-3">
        {placed ? t("batch.yours") : choiceGroups.length ? t("batch.choose") : t("batch.yours")}
      </Text>
      {groups.map((g) => {
        const mine = g.batches.filter((x) => isMyBatch(session, x));
        const choosing = !placed && g.open.length > 1;
        const shown = placed ? g.batches.filter((x) => mine.includes(x) || x.batch_id === waitBatch) : g.open;
        return (
          <Box
            key={g.key}
            data-testid={`batch-choice-${g.d.id ?? g.key}`}
            role={choosing ? "radiogroup" : undefined}
            aria-label={t("batch.aria", { date: fmt.dayDate(g.d.date) })}
            className="space-y-1.5 rounded-lg border border-line bg-surface-2 p-2.5"
          >
            <Box className="flex flex-wrap items-center gap-2">
              <Text as="span" className="text-[12.5px] font-bold text-ink">{fmt.dayDate(g.d.date)}</Text>
              <DateChangeChip change={g.d.change} />
            </Box>
            {shown.map((x) => {
              const range = fmt.timeRange(x.start_time, x.end_time);
              const isMine = mine.includes(x);
              const waiting = waitBatch != null && x.batch_id === waitBatch;
              const on = picked[g.key] === x.batch_id;
              const body = (
                <>
                  <Box className="flex items-start justify-between gap-2">
                    <Text as="span" className="text-[12px] font-semibold text-ink">{x.name}</Text>
                    {isMine && (
                      <Text as="span" className="shrink-0 font-mono text-[9.5px] font-bold uppercase tracking-wide text-accent-blue">
                        {t("batch.yourBatch")}
                      </Text>
                    )}
                    {waiting && !isMine && (
                      <Text as="span" className="shrink-0 font-mono text-[9.5px] font-bold uppercase tracking-wide text-warning">
                        {session.waitlist_position ? t("batch.waitlistedPos", { position: session.waitlist_position }) : t("batch.waitlisted")}
                      </Text>
                    )}
                  </Box>
                  <Text as="span" className="block text-[11px] text-text-2">{range}</Text>
                  <Text as="span" className={cn("block text-[11px] font-semibold", x.is_full ? "text-warning" : "text-text-2")}>
                    {fmt.seats(x)}
                  </Text>
                </>
              );
              return choosing ? (
                <button
                  key={x.batch_id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={busy}
                  onClick={() => setPicked((p) => ({ ...p, [g.key]: x.batch_id }))}
                  className={cn(
                    "block w-full cursor-pointer rounded-md border p-2 text-start transition-colors disabled:cursor-not-allowed",
                    on ? "border-accent-blue bg-accent-tint" : "border-line bg-surface hover:border-line-strong",
                  )}
                >
                  {body}
                </button>
              ) : (
                <Box
                  key={x.batch_id}
                  className={cn("rounded-md border p-2", isMine ? "border-accent-blue bg-accent-tint" : "border-line bg-surface")}
                >
                  {body}
                </Box>
              );
            })}
            {!placed && g.open.length === 1 && (
              <Text as="p" className="text-[10.5px] text-text-3">{t("batch.onlyOne")}</Text>
            )}
          </Box>
        );
      })}

      {!placed && (
        <>
          <Button
            size="sm"
            variant={willWaitlist ? "outline" : "default"}
            disabled={busy || !ready}
            onClick={() => onEnrol(choiceGroups.length ? choiceGroups.map((g) => picked[g.key]) : null)}
            className={cn(
              "w-full cursor-pointer text-xs",
              willWaitlist && "border-warning/50 text-warning hover:bg-warning hover:text-white",
            )}
          >
            {willWaitlist
              ? <Hourglass className="me-1.5 size-3.5" />
              : <CalendarDays className="me-1.5 size-3.5" />}
            {busy ? t("session.booking") : willWaitlist ? t("session.joinWaitlist") : t("session.book")}
          </Button>
          {!ready && (
            <Text as="p" className="text-center text-[11px] text-text-3">
              {t("batch.chooseEvery")}
            </Text>
          )}
        </>
      )}
      {(session.is_enrolled || myIds.length > 0) && (
        <Link href="/my-sessions" className="block">
          <Button variant="outline" size="sm" className="w-full cursor-pointer text-xs">
            <CheckCircle2 className="me-1.5 size-3.5 text-success" />
            {t("session.booked")}
            <ArrowRight className="ms-1.5 size-3.5 rtl:-scale-x-100" />
          </Button>
        </Link>
      )}
      {placed && (
        <button type="button" onClick={onLeave} disabled={busy}
          className="w-full cursor-pointer text-[11px] text-text-3 underline-offset-2 hover:text-danger hover:underline disabled:cursor-not-allowed">
          {busy ? t("session.working") : session.is_enrolled || myIds.length > 0 ? t("session.giveUp") : t("session.leaveWaitlist")}
        </button>
      )}
    </Box>
  );
}

function SeatMeter({ session }) {
  const t = useTranslations("courses.catalogue");
  const taken = session.roster_count;
  const cap = session.capacity;
  const pct = cap > 0 ? Math.min(100, Math.round((taken / cap) * 100)) : 0;
  return (
    <Box>
      <Box className="flex items-center justify-between text-[11px]">
        <Text as="span" className="text-text-2">{t("seats.booked", { taken, cap })}</Text>
        <Text as="span" className={cn("font-semibold", session.is_full ? "text-warning" : "text-text-2")}>
          {session.is_full
            ? session.waitlist_count > 0 ? t("seats.fullWaiting", { count: session.waitlist_count }) : t("seats.full")
            : t("seats.left", { count: session.seats_left })}
        </Text>
      </Box>
      <Box className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
        <Box className={cn("h-full rounded-full", session.is_full ? "bg-warning" : "bg-accent-blue")} style={{ width: `${pct}%` }} />
      </Box>
    </Box>
  );
}

function formatMinutes(total, tc) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return tc("duration.m", { m });
  return m === 0 ? tc("duration.h", { h }) : tc("duration.hm", { h, m });
}

function formatDate(value, locale, t) {
  if (!value) return t("session.dateTbc");
  return formatDay(value, locale) ?? String(value);
}
