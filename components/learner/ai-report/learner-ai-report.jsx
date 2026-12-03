"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Sparkles, RefreshCw, TrendingUp, Sprout, CalendarRange, BookOpenCheck,
  Briefcase, Trophy, Quote, ShieldCheck,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api-client";
import { AiSections, RichText } from "@/components/shared/ai-sections";
import { CoachView } from "@/components/learner/dashboard-ai-insights";
import { CourseRecommendationsBody, SkillPlanBody } from "@/components/learner/learner-ai-lenses";
import { AiOrb } from "@/components/learner/ai-report/ai-orb";
import {
  fetchLearnerInsights, refreshLearnerInsights,
  fetchLearnerLens, refreshLearnerLens,
} from "@/services/api/learner/ai-insights-api";

/**
 * The learner's AI Insights page, rebuilt as one premium AI LEARNING REPORT
 * (owner request 2026-12-01, ui-ux-pro-max + spline-interactive skills).
 *
 * Four AI pieces, all generated server-side from the learner's anonymised
 * context through the tenant-fenced chokepoint (BACKEND_STRUCTURE §10.54):
 *   - the Learning report (`learning_report` lens, the big one: headline,
 *     summary, sections, strengths, growth areas, a 4-week plan, course notes,
 *     career outlook, milestone, closing);
 *   - the coach (`recommendations`): what to do next;
 *   - Courses chosen for you (`course_recommendations`);
 *   - the Skill plan (`skill_plan`).
 *
 * OPEN BY DEFAULT: on load the page reads what is stored, and generates
 * whatever is missing straight away (the owner accepts the model spend). A
 * stored report is shown as-is, with its age; "Write a fresh report" redoes
 * all four. Each block shows its own "the AI is writing" state, so a slow or
 * failed piece never blanks the others. The real-data charts below are drawn
 * by the page itself (`LearnerInsightsCharts`), labelled as not AI-written.
 */
const PIECES = [
  { key: "coach" },
  { key: "learning_report", lens: true },
  { key: "course_recommendations", lens: true },
  { key: "skill_plan", lens: true },
];

function readPiece(p) {
  return p.lens ? fetchLearnerLens(p.key) : fetchLearnerInsights();
}

/**
 * The Learning report is written in the BACKGROUND on the server (two passes
 * of the model with a large budget take minutes): the refresh answers
 * `pending`, and we poll the read until it is done.
 */
const POLL_MS = 4000;
const POLL_LIMIT_MS = 8 * 60 * 1000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForLens(key, startedAt) {
  const until = Date.now() + POLL_LIMIT_MS;
  while (Date.now() < until) {
    await sleep(POLL_MS);
    const d = await fetchLearnerLens(key);
    if (d?.pending) continue;
    if (d?.failedAt && d.failedAt >= startedAt) throw new Error("generation_failed");
    if (d?.insight) return d;
    throw new Error("generation_failed");
  }
  throw new Error("generation_failed");
}

async function writePiece(p) {
  const startedAt = Date.now();
  const d = p.lens ? await refreshLearnerLens(p.key) : await refreshLearnerInsights();
  if (d?.error === "generation_failed") throw new Error("generation_failed");
  if (d?.pending) return waitForLens(p.key, startedAt - 1000);
  return d;
}

function ago(iso, locale) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.round((then - Date.now()) / 60000);
  const rtf = new Intl.RelativeTimeFormat(locale === "en" ? "en-GB" : locale, { numeric: "auto" });
  if (Math.abs(mins) < 60) return rtf.format(mins, "minute");
  const hrs = Math.round(mins / 60);
  if (Math.abs(hrs) < 24) return rtf.format(hrs, "hour");
  return rtf.format(Math.round(hrs / 24), "day");
}

/** A frosted report block with an icon, a title and the AI's writing state. */
function Block({ icon: Icon, title, tone = "violet", writing, children, className, i = 0 }) {
  const TONES = {
    violet: "from-violet-500 to-indigo-500",
    green: "from-emerald-600 to-teal-500",
    amber: "from-amber-500 to-orange-500",
    blue: "from-sky-500 to-blue-600",
  };
  return (
    <Box
      as="section"
      className={cn(
        "home-rise relative overflow-hidden rounded-[24px] border border-white/70 bg-white/80 p-5 shadow-[0_14px_40px_-24px_rgba(79,70,229,0.55)] backdrop-blur",
        className,
      )}
      style={{ "--i": i }}
    >
      <Box className="mb-4 flex items-center gap-3">
        <Box className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-md", TONES[tone])}>
          <Icon className="h-5 w-5" aria-hidden />
        </Box>
        <Text as="h2" className="text-[16px] font-semibold text-ink">{title}</Text>
      </Box>
      {writing ? <Writing /> : children}
    </Box>
  );
}

/**
 * A report is a snapshot: it was written from the figures of the moment, and
 * the page around it shows today's (audit AI1). When they no longer match,
 * say so plainly rather than let "rank #6" sit above a live "#7" as if one of
 * them were wrong. Silent when they match, or for a report written before the
 * figures were kept.
 */
function BasisNote({ basis, live }) {
  const t = useTranslations("dashboard.aiReport");
  if (!basis || !live) return null;
  const changed =
    (basis.points ?? null) !== (live.points ?? null) ||
    (basis.rankLabel ?? null) !== (live.rankLabel ?? null);
  if (!changed) return null;
  const figures = (f) =>
    [
      f.points != null ? t("basisPoints", { points: f.points }) : null,
      f.rankLabel ? t("basisRank", { rank: f.rankLabel }) : null,
    ].filter(Boolean).join(", ");
  return (
    <Text as="p" data-testid="ai-report-basis" className="rounded-xl bg-white/10 px-3 py-2 text-[12px] leading-relaxed text-white/80 ring-1 ring-white/15">
      {t("basisChanged", { then: figures(basis), now: figures(live) })}
    </Text>
  );
}

function Writing() {
  const t = useTranslations("dashboard.aiReport");
  return (
    <Box role="status" className="space-y-2.5">
      <Text as="p" className="text-[12px] font-medium text-violet-700">{t("writing")}</Text>
      <Box className="ai-shimmer h-3 w-11/12 rounded-full" />
      <Box className="ai-shimmer h-3 w-9/12 rounded-full" />
      <Box className="ai-shimmer h-3 w-10/12 rounded-full" />
    </Box>
  );
}

export function LearnerAiReport() {
  const t = useTranslations("dashboard.aiReport");
  const tc = useTranslations("dashboard.ai.coach");
  const [enabled, setEnabled] = useState(null); // null = loading
  const [data, setData] = useState({});         // key -> insight
  const [busy, setBusy] = useState({});         // key -> true while writing
  const [errors, setErrors] = useState({});     // key -> message
  const [locale, setLocale] = useState("en");
  const started = useRef(false);

  useEffect(() => { setLocale(document.documentElement.lang || "en"); }, []);

  const write = useCallback(async (keys) => {
    setBusy((b) => ({ ...b, ...Object.fromEntries(keys.map((k) => [k, true])) }));
    setErrors((e) => ({ ...e, ...Object.fromEntries(keys.map((k) => [k, null])) }));
    await Promise.all(PIECES.filter((p) => keys.includes(p.key)).map(async (p) => {
      try {
        const d = await writePiece(p);
        setData((prev) => ({ ...prev, [p.key]: p.lens ? d.insight : { ...d.insight, charts: d.charts } }));
      } catch (e) {
        setErrors((prev) => ({
          ...prev,
          [p.key]: e instanceof ApiError && e.status === 429 ? tc("tooMany") : t("failed"),
        }));
      } finally {
        setBusy((b) => ({ ...b, [p.key]: false }));
      }
    }));
  }, [t, tc]);

  // Read everything; then write whatever is missing (open by default).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    Promise.all(PIECES.map((p) => readPiece(p).catch(() => ({ enabled: false }))))
      .then((results) => {
        const on = results.some((r) => r?.enabled);
        setEnabled(on);
        const next = {};
        results.forEach((r, i) => {
          const p = PIECES[i];
          if (r?.insight?.payload) next[p.key] = p.lens ? r.insight : { ...r.insight, charts: r.charts };
        });
        setData(next);
        if (on) {
          // A report still being written from an earlier visit: wait for it.
          const inFlight = PIECES.filter((p, i) => results[i]?.pending).map((p) => p.key);
          inFlight.forEach((key) => {
            setBusy((b) => ({ ...b, [key]: true }));
            waitForLens(key, 0)
              .then((d) => setData((prev) => ({ ...prev, [key]: d.insight })))
              .catch(() => setErrors((prev) => ({ ...prev, [key]: t("failed") })))
              .finally(() => setBusy((b) => ({ ...b, [key]: false })));
          });
          const missing = PIECES.filter((p) => !next[p.key] && !inFlight.includes(p.key)).map((p) => p.key);
          if (missing.length) write(missing);
        }
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [write]);

  const anyBusy = Object.values(busy).some(Boolean);
  const report = data.learning_report?.payload ?? null;
  const coach = data.coach ?? null;

  if (enabled === false) {
    return (
      <Box className="rounded-[24px] border border-dashed border-line-strong bg-white/70 px-6 py-10 text-center">
        <Sparkles className="mx-auto mb-2 h-7 w-7 text-text-3" />
        <Text as="p" className="text-sm text-text-2">{t("off")}</Text>
      </Box>
    );
  }

  return (
    <Box className="space-y-6">
      {/* ── Hero: the AI's headline beside the orb, on a deep violet field. ── */}
      <Box
        as="section"
        aria-labelledby="ai-report-headline"
        className="home-rise relative overflow-hidden rounded-[28px] bg-[radial-gradient(120%_140%_at_0%_0%,#4C1D95_0%,#1E1B4B_45%,#0B1023_100%)] p-6 text-white shadow-[0_30px_70px_-35px_rgba(76,29,149,0.9)] md:p-9"
      >
        {/* faint grid, for depth */}
        <Box aria-hidden className="pointer-events-none absolute inset-0 opacity-[0.12] [background-image:linear-gradient(rgba(255,255,255,.5)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.5)_1px,transparent_1px)] [background-size:36px_36px] [mask-image:radial-gradient(70%_70%_at_70%_40%,#000,transparent)]" />
        <Box className="relative grid items-center gap-6 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <Box className="min-w-0 space-y-4">
            <Box className="flex flex-wrap items-center gap-2">
              <Text as="span" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.18em] text-violet-200 ring-1 ring-white/15">
                <Sparkles className="h-3.5 w-3.5" aria-hidden /> {t("eyebrow")}
              </Text>
              {data.learning_report?.generatedAt && (
                <Text as="span" className="text-[11.5px] text-white/60">
                  {t("generatedAt", { when: ago(data.learning_report.generatedAt, locale) })}
                </Text>
              )}
            </Box>
            {!busy.learning_report && (
              <BasisNote basis={report?.basis} live={coach?.charts?.points} />
            )}
            {busy.learning_report || (!report && enabled === null) ? (
              <Box role="status" className="space-y-3">
                <Text as="p" className="text-[13px] font-medium text-violet-200">{t("writingDeep")}</Text>
                <Box className="h-8 w-11/12 rounded-xl bg-white/10" />
                <Box className="h-8 w-8/12 rounded-xl bg-white/10" />
              </Box>
            ) : (
              <>
                <Text as="h1" id="ai-report-headline" className="text-[30px] font-semibold leading-[1.12] tracking-tight text-white md:text-[38px]">
                  {report ? <RichText text={report.headline} onDark /> : t("fallbackHeadline")}
                </Text>
                {report?.summary && (
                  <Text as="p" className="max-w-2xl text-[14.5px] leading-relaxed text-white/80">
                    <RichText text={report.summary} onDark />
                  </Text>
                )}
              </>
            )}
            {errors.learning_report && <Text as="p" className="text-[12.5px] text-rose-200">{errors.learning_report}</Text>}
            <Box className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => write(PIECES.map((p) => p.key))}
                disabled={anyBusy}
                className="ai-trigger inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13.5px] font-semibold text-indigo-950 shadow-lg transition hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-70"
              >
                <RefreshCw className={cn("h-4 w-4", anyBusy && "animate-spin")} aria-hidden />
                {anyBusy ? t("regenerating") : t("regenerateAll")}
              </button>
              <Text as="span" className="inline-flex items-center gap-1.5 text-[11.5px] text-white/60">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> {t("aiNote")}
              </Text>
            </Box>
          </Box>
          <AiOrb thinking={anyBusy} className="mx-auto h-[220px] w-full [--orb:200px] md:h-[300px] md:[--orb:260px]" />
        </Box>
      </Box>

      {/* ── The report body ── */}
      {(report || busy.learning_report) && (
        <>
          {Array.isArray(report?.sections) && report.sections.length > 0 && (
            <Block icon={Sparkles} title={t("deepDive")} writing={busy.learning_report} i={1}>
              <AiSections sections={report.sections} />
            </Block>
          )}

          <Box className="grid gap-5 lg:grid-cols-2">
            <Block icon={TrendingUp} title={t("strengths")} tone="green" writing={busy.learning_report} i={2}>
              <Box as="ul" className="space-y-3">
                {(report?.strengths ?? []).map((s, i) => (
                  <Box as="li" key={i} className="rounded-2xl border border-emerald-600/20 bg-emerald-50/70 p-3.5">
                    <Text as="p" className="text-[13.5px] font-semibold text-ink"><RichText text={s.title} /></Text>
                    <Text as="p" className="mt-1 text-[12.5px] leading-relaxed text-text-2"><RichText text={s.detail} /></Text>
                  </Box>
                ))}
              </Box>
            </Block>
            <Block icon={Sprout} title={t("growth")} tone="amber" writing={busy.learning_report} i={3}>
              <Box as="ul" className="space-y-3">
                {(report?.growthAreas ?? []).map((g, i) => (
                  <Box as="li" key={i} className="rounded-2xl border border-amber-500/25 bg-amber-50/70 p-3.5">
                    <Text as="p" className="text-[13.5px] font-semibold text-ink"><RichText text={g.title} /></Text>
                    <Text as="p" className="mt-1 text-[12.5px] leading-relaxed text-text-2"><RichText text={g.detail} /></Text>
                    {g.action && (
                      <Text as="p" className="mt-2 text-[12px] font-semibold text-amber-800">
                        {t("nextStep")}: <Box as="span" className="font-normal"><RichText text={g.action} /></Box>
                      </Text>
                    )}
                  </Box>
                ))}
              </Box>
            </Block>
          </Box>

          {/* The 30-day plan as a four-step timeline. */}
          <Block icon={CalendarRange} title={t("plan")} tone="blue" writing={busy.learning_report} i={4}>
            <Box as="ol" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {(report?.plan ?? []).slice(0, 4).map((w, i) => (
                <Box as="li" key={i} className="relative rounded-2xl bg-gradient-to-b from-indigo-50 to-white p-4 ring-1 ring-indigo-100">
                  <Text as="span" className="bg-gradient-to-br from-violet-600 to-sky-500 bg-clip-text font-mono text-[28px] font-extrabold leading-none text-transparent">
                    {String(w.week ?? i + 1).padStart(2, "0")}
                  </Text>
                  <Text as="p" className="mt-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-text-3">{t("week", { n: w.week ?? i + 1 })}</Text>
                  <Text as="p" className="mt-2 text-[14px] font-semibold text-ink"><RichText text={w.theme} /></Text>
                  <Box as="ul" className="mt-2 space-y-1.5">
                    {(w.actions ?? []).map((a, j) => (
                      <Box as="li" key={j} className="flex gap-2 text-[12.5px] leading-snug text-text-2">
                        <Box aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-500" />
                        <Box as="span" className="min-w-0"><RichText text={a} /></Box>
                      </Box>
                    ))}
                  </Box>
                </Box>
              ))}
            </Box>
          </Block>

          <Box className={cn("grid gap-5", report?.courseNotes?.length > 0 || busy.learning_report ? "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" : "")}>
            {(report?.courseNotes?.length > 0 || busy.learning_report) && (
              <Block icon={BookOpenCheck} title={t("courseNotes")} writing={busy.learning_report} i={5}>
                <Box as="ul" className="divide-y divide-line/70">
                  {(report?.courseNotes ?? []).map((c, i) => (
                    <Box as="li" key={i} className="py-3 first:pt-0 last:pb-0">
                      <Text as="p" className="text-[13.5px] font-semibold text-ink">{c.name}</Text>
                      <Text as="p" className="mt-0.5 text-[12.5px] leading-relaxed text-text-2"><RichText text={c.note} /></Text>
                    </Box>
                  ))}
                </Box>
              </Block>
            )}
            <Box className={cn("gap-5", report?.courseNotes?.length > 0 || busy.learning_report ? "space-y-5" : "grid lg:grid-cols-2")}>
              <Block icon={Briefcase} title={t("career")} tone="blue" writing={busy.learning_report} i={6}>
                <Text as="p" className="text-[13.5px] leading-relaxed text-text-2"><RichText text={report?.careerOutlook ?? ""} /></Text>
              </Block>
              {report?.nextMilestone?.title && (
                <Block icon={Trophy} title={t("milestone")} tone="amber" i={7}>
                  <Text as="p" className="text-[14px] font-semibold text-ink"><RichText text={report.nextMilestone.title} /></Text>
                  <Text as="p" className="mt-1 text-[12.5px] text-text-2"><RichText text={report.nextMilestone.detail} /></Text>
                </Block>
              )}
            </Box>
          </Box>

          {report?.closing && (
            <Box className="home-rise relative overflow-hidden rounded-[24px] bg-gradient-to-r from-violet-700 via-indigo-700 to-sky-700 px-6 py-5 text-white" style={{ "--i": 8 }}>
              <Quote aria-hidden className="absolute -end-2 -top-3 h-20 w-20 text-white/10" />
              <Text as="p" className="relative text-[16px] font-medium leading-relaxed text-white"><RichText text={report.closing} onDark /></Text>
            </Box>
          )}
        </>
      )}

      {/* ── The other three AI pieces, inline. ── */}
      <Box className="grid gap-5 xl:grid-cols-2">
        <Box>
          {busy.coach && !coach ? (
            <Block icon={Sparkles} title={tc("title")} writing i={9} />
          ) : coach?.payload ? (
            <CoachView data={{ insight: coach, charts: coach.charts }} onRegenerate={() => write(["coach"])} />
          ) : errors.coach ? (
            <Text as="p" className="text-[12.5px] text-danger">{errors.coach}</Text>
          ) : null}
        </Box>
        <Box className="space-y-5">
          {busy.course_recommendations && !data.course_recommendations ? (
            <Block icon={Sparkles} title={t("picks")} writing i={10} />
          ) : data.course_recommendations?.payload ? (
            <CourseRecommendationsBody payload={data.course_recommendations.payload} onRegenerate={() => write(["course_recommendations"])} />
          ) : null}
          {busy.skill_plan && !data.skill_plan ? (
            <Block icon={Sparkles} title={t("skillPlan")} writing i={11} />
          ) : data.skill_plan?.payload ? (
            <SkillPlanBody payload={data.skill_plan.payload} onRegenerate={() => write(["skill_plan"])} />
          ) : null}
        </Box>
      </Box>
    </Box>
  );
}
