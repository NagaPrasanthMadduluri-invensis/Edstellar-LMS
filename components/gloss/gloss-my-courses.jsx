"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  AlertTriangle, ArrowRight, Award, BookOpen, Calendar, CalendarClock, CheckCircle2, Clock,
  ExternalLink, Layers, MapPin, MonitorPlay, RefreshCcw, Search, ShieldCheck, Sparkles,
  TrendingUp, X,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useDates } from "@/lib/use-dates";
import { categoryKey } from "@/lib/course-taxonomy";
import { courseState, byUrgency, minutesLabel, earlyBonus } from "@/lib/course-state";
import { CoverImage } from "@/components/shared/course-art";
import { ExternalCompletions } from "@/components/learner/external-completions";
import { PageHero, AccentTile, Ring, GradientBar, BigNumber } from "@/components/gloss/gloss-pro-parts";
import "@/components/gloss/gloss-courses.css";

/**
 * Learner My courses in the Spectra Gloss finish: the /testcourses preview
 * (owner, 2026-12-04). Same `GET /api/learner/courses` and
 * `GET /api/learner/external-completions` payloads and the same `courseState`
 * derivation as /my-courses; only the skin changes. Delete this file,
 * gloss-courses.css and app/(gloss)/testcourses/ to remove it.
 */

function typeInfo(contentType) {
  if ((contentType || "").toLowerCase() !== "session") return { key: "elearning", Icon: MonitorPlay };
  return { key: "inPerson", Icon: MapPin };
}

/* Status chip: the accent says the state, an icon always sits beside the
   word (colour is never alone: guide §15). Red means overdue or not passed only. */
const CHIP = {
  overdue: { accent: "red", Icon: AlertTriangle },
  failed: { accent: "red", Icon: AlertTriangle },
  "due-soon": { accent: "amber", Icon: CalendarClock },
  "assessment-due": { accent: "indigo", Icon: TrendingUp },
  "in-progress": { accent: "blue", Icon: TrendingUp },
  "not-started": { accent: "violet", Icon: Clock },
  completed: { accent: "green", Icon: CheckCircle2 },
};

/* Category is the card's edge colour (design-status-and-surfaces 10.3.1.3), drawn from the Gloss spectrum. */
const CATEGORY_ACCENT = {
  "Soft Skills": "green", Technical: "blue", Leadership: "indigo", Compliance: "orange",
  Finance: "amber", Operations: "blue", HR: "violet",
};
const categoryAccent = (c) => CATEGORY_ACCENT[c] ?? "violet";

function GlossCourseCard({ c, i, featured }) {
  const t = useTranslations("courses.myCourses");
  const tc = useTranslations("courses");
  const tState = useTranslations("courses.state");
  const dates = useDates();
  const { state, days, assessmentDue } = courseState({ ...c, progress: c.lessonsPct ?? c.progressPct });
  const href = `/my-courses/${c.course.public_id ?? c.course.id}`;
  const reward = c.reward;
  const isComplete = state === "completed";
  const chip = CHIP[state];

  const flag = c.isMandatory ? (c.category === "Compliance" ? t("flag.compliance") : t("flag.required")) : null;

  const statusLabel = {
    overdue: tState("overdue", { days: Math.abs(days ?? 0) }),
    failed: tState("failed"),
    "due-soon": days === 0 ? tState("dueToday") : tState("dueIn", { days }),
    "assessment-due": tState("assessmentToTake"),
    "in-progress": tState("inProgress"),
    "not-started": tState("notStarted"),
    completed: tState("completed"),
  }[state];

  const dueDate = c.dueDate ? dates.day(c.dueDate) : null;
  const due = !isComplete && dueDate ? tState(state === "overdue" ? "wasDue" : "due", { date: dueDate }) : null;
  const timeLeft = !isComplete && state !== "failed" && c.remainingMinutes > 0
    ? tState("left", { time: minutesLabel(c.remainingMinutes, tState) })
    : null;

  const note = isComplete
    ? [
        c.completedAt ? tState("completedOn", { date: dates.day(c.completedAt) }) : null,
        c.bestScore !== null && c.bestScore !== undefined ? tState("scored", { score: Math.round(c.bestScore) }) : null,
      ].filter(Boolean).join(" · ") || null
    : assessmentDue
    ? tState("assessmentDue")
    : state === "failed" || (state === "overdue" && c.status === "failed")
    ? c.bestScore !== null
      ? tState("scoreNeeded", { score: c.bestScore, pass: c.passingScore })
      : tState("assessmentDue")
    : null;

  const early = earlyBonus({ reward, earlyBy: c.earlyBy, complete: isComplete || c.session });
  const points = reward && reward.totalPoints > 0
    ? isComplete
      ? t("pointsEarned", { points: reward.earnedPoints })
      : [
          tState("pointsUpTo", { points: reward.totalPoints }),
          early ? tState("earlyBonus", { points: early.points, date: dates.day(early.date), days: early.days }) : null,
        ].filter(Boolean).join(" · ")
    : null;

  let primary;
  let secondary = null;
  if (isComplete) {
    primary = c.certificateId
      ? { label: tState("cta.certificate"), href: `/certifications?certificate=${c.certificatePublicId ?? c.certificateId}`, cert: true }
      : { label: tState("cta.review"), href };
    if (c.certificateId) secondary = { label: tState("cta.review"), href };
  } else if (c.status === "failed") primary = { label: tState("cta.retake"), href: `${href}#assessments` };
  else if (assessmentDue) primary = { label: tState("cta.takeAssessment"), href: `${href}#assessments` };
  else if (c.status === "assigned") primary = { label: tState("cta.start"), href };
  else primary = { label: tState("cta.resume"), href };

  const progress = c.session || isComplete || c.status === "assigned" ? null : c.progressPct;
  const { key: typeKey, Icon: TypeIcon } = typeInfo(c.contentType);
  const catKey = categoryKey(c.category);
  const rawCategory = c.category ? (catKey ? tc(`categories.${catKey}`) : c.category) : null;
  const category = flag && flag === rawCategory ? null : rawCategory;

  const ringAccent = chip.accent;

  return (
    <Box as="article" className={cn("sgc-card sgp-card edge sgp-lift sgp-in", `sgp-a-${categoryAccent(c.category)}`, featured && "featured")} style={{ "--i": Math.min(i, 12) }}>
      <Box className="sgc-cover">
        <CoverImage thumbnailUrl={c.course.thumbnail_url} category={c.category} seed={c.course.public_id ?? c.course.id}
          alt="" fill sizes={featured ? "(max-width:900px) 100vw, 40vw" : "(max-width:640px) 100vw, (max-width:1280px) 50vw, 25vw"} className="object-cover" />
        <Box className="sgc-cover-top">
          <Text as="span" className="sgc-tag"><TypeIcon className="sg-icon" aria-hidden />{tc(`card.type.${typeKey}`)}</Text>
          {flag && <Text as="span" className="sgc-ribbon"><ShieldCheck className="sg-icon" aria-hidden />{flag}</Text>}
        </Box>
        {featured && typeof progress === "number" && (
          <Box className="sgc-cover-ring">
            <Ring value={progress} size={76} stroke={8} accent={ringAccent} label={tc("card.progressLabel", { pct: progress })}>
              <Box as="span" className="sgc-ring-num">{progress}%</Box>
            </Ring>
          </Box>
        )}
      </Box>
      <Box className="sgc-body">
        <Box className="sgc-meta-row">
          <Text as="span" className={cn("sgc-status", `sgp-a-${chip.accent}`)}>
            {chip.Icon && <chip.Icon className="sg-icon" aria-hidden />}{statusLabel}
          </Text>
          {category && <Text as="span" className="sgc-cat">{category}</Text>}
        </Box>
        <Text as="h3" className="sgc-title"><Link href={href}>{c.course.name}</Link></Text>
        {(due || timeLeft) && (
          <Box className="sgc-facts">
            {due && <Text as="span"><CalendarClock className="sg-icon" aria-hidden />{due}</Text>}
            {timeLeft && <Text as="span"><Clock className="sg-icon" aria-hidden />{timeLeft}</Text>}
          </Box>
        )}
        {note && <Text as="p" className="sgc-note">{note}</Text>}
        {typeof progress === "number" && (
          <Box className="sgc-prog">
            <GradientBar value={progress} accent={ringAccent} label={tc("card.progressLabel", { pct: progress })} className="grow" />
            <Text as="span" className="sgc-pct">{progress}%</Text>
          </Box>
        )}
        {points && <Text as="p" className="sgc-points"><Sparkles className="sg-icon" aria-hidden />{points}</Text>}
        <Box className="sgc-cta-wrap">
          <Link href={primary.href} className="sg-btn sgc-cta">
            {primary.cert && <Award className="sg-icon" aria-hidden />}
            <Box as="span">{primary.label}</Box>
            {!primary.cert && <ArrowRight className="sg-icon sg-arrow" aria-hidden />}
          </Link>
          {secondary && (
            <Link href={secondary.href} className="sg-btn secondary sgc-cta"><Box as="span">{secondary.label}</Box></Link>
          )}
        </Box>
      </Box>
    </Box>
  );
}

function Kpi({ i, Icon, accent, label, sub, value, suffix, extra }) {
  return (
    <Box className={cn("sgc-kpi sgp-card sgp-lift sgp-in edge", `sgp-a-${accent}`)} style={{ "--i": i }}>
      <Box className="sgc-kpi-top">
        <AccentTile icon={Icon} accent={accent} size="sm" />
        <Text as="span" className="sgc-kpi-label">{label}</Text>
      </Box>
      <Box as="span" className="sgc-kpi-val">
        {typeof value === "number" ? <BigNumber value={value} suffix={suffix} /> : <Box as="span" className="sgp-big">{value}</Box>}
      </Box>
      <Text as="span" className="sgc-kpi-sub">{sub}</Text>
      {extra}
    </Box>
  );
}

function Skeleton() {
  const t = useTranslations("courses.myCourses");
  return (
    <Box className="sgp-page" role="status" aria-busy="true" aria-label={t("overview.heading")}>
      <Box className="sgc-kpis">
        {[...Array(6)].map((_, i) => <Box key={i} className="sgc-skel h-[148px]" />)}
      </Box>
      <Box className="sgc-skel h-[116px]" />
      <Box className="sgc-grid">
        <Box className="sgc-skel h-[300px] sgc-skel-feat" />
        {[...Array(3)].map((_, i) => <Box key={i} className="sgc-skel h-[400px]" />)}
      </Box>
    </Box>
  );
}

const STATUS_TABS = [
  { key: "all", labelKey: "all", accent: "violet" },
  { key: "assigned", labelKey: "assigned", accent: "indigo" },
  { key: "in-progress", labelKey: "inProgress", accent: "blue" },
  { key: "completed", labelKey: "completed", accent: "green" },
  { key: "failed", labelKey: "failed", accent: "red" },
];

export function GlossMyCourses() {
  const t = useTranslations("courses.myCourses");
  const tt = useTranslations("integrations.learner.tabs");
  const dates = useDates();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [statusFilter, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("assigned");
  const [external, setExternal] = useState(null);
  const [externalError, setExternalError] = useState(false);

  useEffect(() => {
    if (!user) return;
    apiClient("/api/learner/courses").then(setData).catch((e) => setError(e.message));
  }, [user]);

  useEffect(() => {
    apiClient("/api/learner/external-completions")
      .then((r) => setExternal(r.completions ?? []))
      .catch(() => setExternalError(true));
  }, []);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.courses
      .filter((c) => {
        if (statusFilter !== "all" && c.status !== statusFilter) return false;
        if (q && !c.course.name.toLowerCase().includes(q) && !(c.category || "").toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => byUrgency(a, b));
  }, [data, statusFilter, search]);

  const ov = data?.overview;
  const counts = ov
    ? { all: data.courses.length, assigned: ov.assigned, "in-progress": ov.inProgress, completed: ov.completed, failed: ov.failed }
    : {};
  const activeFilterCount = (statusFilter !== "all" ? 1 : 0) + (search ? 1 : 0);
  const completionPct = ov && ov.totalAssigned > 0 ? Math.round((ov.completed / ov.totalAssigned) * 100) : 0;
  const avgScore = ov && ov.avgScore !== null && ov.avgScore !== undefined ? Math.round(ov.avgScore) : null;

  let body;
  if (error) {
    body = (
      <Box className="sgp-card sgp-a-red sgp-in" role="alert">
        <Box className="sgc-state">
          <Box className="ico err" aria-hidden><AlertTriangle className="sg-icon" /></Box>
          <Text as="p" className="sg-card-title">{error}</Text>
          <Box as="button" type="button" className="sg-btn secondary sm mt-2" onClick={() => window.location.reload()}>
            <RefreshCcw className="sg-icon" aria-hidden />{t("retry")}
          </Box>
        </Box>
      </Box>
    );
  } else if (!data) {
    body = <Skeleton />;
  } else {
    body = (
      <>
        <Box as="section" aria-label={t("overview.heading")} className="sgc-kpis">
          <Kpi i={1} Icon={Layers} accent="violet" label={t("overview.totalAssigned")} sub={t("overview.yetToStart", { count: ov.assigned })} value={ov.totalAssigned} />
          <Kpi i={2} Icon={TrendingUp} accent="blue" label={t("overview.inProgress")} sub={t("overview.currentlyActive")} value={ov.inProgress} />
          <Kpi i={3} Icon={CheckCircle2} accent="green" label={t("overview.completed")} sub={t("overview.completionRate", { pct: completionPct })} value={ov.completed}
            extra={<GradientBar value={completionPct} accent="green" size="sm" label={t("overview.completionRate", { pct: completionPct })} />} />
          <Kpi i={4} Icon={Award} accent="indigo" label={t("overview.avgScore")} sub={t("overview.acrossAssessments")}
            value={avgScore !== null ? avgScore : "—"} suffix="%" />
          <Kpi i={5} Icon={AlertTriangle} accent="red" label={t("overview.failed")} sub={t("overview.needRetake")} value={ov.failed} />
          <Kpi i={6} Icon={Calendar} accent="amber" label={t("overview.nextDeadline")}
            sub={ov.nextDeadline ? ov.nextDeadline.courseName : t("overview.noDeadlines")}
            value={ov.nextDeadline ? (ov.nextDeadline.date ? dates.dayShort(ov.nextDeadline.date) : ov.nextDeadline.short) : "—"} />
        </Box>

        <Box as="section" className="sgc-toolbar sgp-card sgp-in" style={{ "--i": 7 }} aria-label={t("statusLabel")}>
          <Box className="sgc-toolbar-row">
            <Box className="sgc-search">
              <Search className="sg-icon" aria-hidden />
              <Box as="input" type="text" className="sgc-input" placeholder={t("searchPlaceholder")} aria-label={t("searchPlaceholder")}
                value={search} onChange={(e) => setSearch(e.target.value)} />
              {search && (
                <Box as="button" type="button" className="sgc-clear" aria-label={t("clearSearch")} onClick={() => setSearch("")}>
                  <X className="sg-icon" aria-hidden />
                </Box>
              )}
            </Box>
            <Box className="sgc-chips" role="group" aria-label={t("statusLabel")}>
              {STATUS_TABS.filter((s) => s.key === "all" || counts[s.key] > 0).map((s) => (
                <Box as="button" type="button" key={s.key} className={cn("sgc-chip", `sgp-a-${s.accent}`)} aria-pressed={statusFilter === s.key} onClick={() => setStatus(s.key)}>
                  <Box as="span">{t(`tabs.${s.labelKey}`)}</Box>
                  {s.key !== "all" && counts[s.key] !== undefined && <Box as="b">{counts[s.key]}</Box>}
                </Box>
              ))}
            </Box>
          </Box>
          <Box className="sgc-count-row">
            <Text as="p" className="sgc-count" aria-live="polite">
              {t.rich("showing", { shown: filtered.length, total: data.courses.length, b: (chunks) => <b>{chunks}</b> })}
            </Text>
            {activeFilterCount > 0 && (
              <Box as="button" type="button" className="sgc-reset" onClick={() => { setStatus("all"); setSearch(""); }}>
                <X className="sg-icon" aria-hidden />
                {activeFilterCount > 1 ? t("clearFiltersCount", { count: activeFilterCount }) : t("clearFilters")}
              </Box>
            )}
          </Box>
        </Box>

        {filtered.length === 0 ? (
          <Box className="sgp-card sgp-a-violet sgp-in" style={{ "--i": 8 }}>
            <Box className="sgc-state">
              <Box className="ico" aria-hidden><BookOpen className="sg-icon" /></Box>
              <Text as="p" className="sg-card-title">{t("emptyTitle")}</Text>
              <Text as="p" className="sgp-meta">{t("emptyHint")}</Text>
            </Box>
          </Box>
        ) : (
          <Box className="sgc-grid">
            {filtered.map((c, i) => (
              <GlossCourseCard key={c.enrollmentId} c={c} i={i} featured={i === 0 && courseState({ ...c, progress: c.lessonsPct ?? c.progressPct }).state !== "completed"} />
            ))}
          </Box>
        )}
      </>
    );
  }

  const aside = ov ? (
    <Box className="sgc-hero-rings">
      <Box className="sgc-hero-ring sgp-a-green">
        <Ring value={completionPct} size={104} stroke={11} accent="green" tone="dark" label={t("overview.completionRate", { pct: completionPct })}>
          <Box as="span" className="sgc-ring-num lg">{completionPct}%</Box>
        </Ring>
        <Text as="span" className="sgc-ring-cap">{t("overview.completed")}</Text>
      </Box>
      <Box className="sgc-hero-ring sgp-a-indigo">
        <Ring value={avgScore ?? 0} size={104} stroke={11} accent="indigo" tone="dark" label={`${t("overview.avgScore")} ${avgScore !== null ? `${avgScore}%` : "—"}`}>
          <Box as="span" className="sgc-ring-num lg">{avgScore !== null ? `${avgScore}%` : "—"}</Box>
        </Ring>
        <Text as="span" className="sgc-ring-cap">{t("overview.avgScore")}</Text>
      </Box>
    </Box>
  ) : undefined;

  return (
    <Box className="sgp-page sgc-page">
      <PageHero
        eyebrow="My learning"
        title="My courses"
        summary="Everything assigned to you, and how far you have come."
        aside={aside}
        keepAside
        accent="violet"
        actions={(
          <Link href="/my-courses" target="_blank" rel="noopener" className="sgp-btn-ghost-light">
            <Box as="span">View current page</Box> <Box as="span" className="sr-only">(opens in a new tab)</Box> <ExternalLink className="sg-icon" aria-hidden />
          </Link>
        )}
      >
        <Box className="sgc-tabs" role="group" aria-label="My courses">
          <Box as="button" type="button" id="sgc-tab-assigned" aria-pressed={tab === "assigned"} aria-controls="sgc-panel" className="sgc-tab" onClick={() => setTab("assigned")}>
            <BookOpen className="sg-icon" aria-hidden /><Box as="span">{tt("assigned")}</Box>
          </Box>
          <Box as="button" type="button" id="sgc-tab-external" aria-pressed={tab === "external"} aria-controls="sgc-panel" className="sgc-tab" onClick={() => setTab("external")}>
            <ExternalLink className="sg-icon" aria-hidden /><Box as="span">{tt("external")}</Box>
            {external && <Text as="span" className="sgc-tab-count">{external.length}</Text>}
          </Box>
        </Box>
      </PageHero>

      <Box id="sgc-panel" className="sgp-page sgc-panel">
        {tab === "assigned" ? body : (
          <Box className="sgp-card sgp-a-violet sg-reuse sgp-in">
            <ExternalCompletions data={external} error={externalError} />
          </Box>
        )}
      </Box>
    </Box>
  );
}

export default GlossMyCourses;
