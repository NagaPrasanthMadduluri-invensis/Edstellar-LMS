"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  RefreshCw, BookOpen, Target, CheckCircle2, CircleDot, ArrowRight, Briefcase,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { AiReveal } from "@/components/shared/ai-reveal";
import { RichText } from "@/components/shared/ai-sections";
import { ApiError } from "@/lib/api-client";
import {
  fetchLearnerLens,
  refreshLearnerLens,
} from "@/services/api/learner/ai-insights-api";

/**
 * The learner's DEEPER AI options beyond the coach (owner request 2026-11-19):
 * "Best courses for you" and "Your skill gaps and a plan". Each is its own
 * full-spectrum AiReveal button → analyzing animation → result, backed by a
 * tenant-fenced server lens (BACKEND_STRUCTURE §10.54). Shown on the AI Insights
 * page beneath the coach, so the learner has multiple AI options in one place.
 */

function friendly(e, t) {
  return e instanceof ApiError && e.status === 429
    ? t("tooMany")
    : e?.message || t("failedShort");
}

/** Shared shell: GET on mount to learn enabled + cache, then an AiReveal. */
function LensPanel({ lens, title, description, cta, icon, renderView }) {
  const t = useTranslations("dashboard.ai.lens");
  const ts = useTranslations("dashboard.ai.stages");
  const [meta, setMeta] = useState(null); // { enabled, insight }

  useEffect(() => {
    let cancelled = false;
    fetchLearnerLens(lens)
      .then((d) => { if (!cancelled) setMeta(d); })
      .catch(() => { if (!cancelled) setMeta({ enabled: false }); });
    return () => { cancelled = true; };
  }, [lens]);

  if (!meta || !meta.enabled) return null;

  const cached = meta.insight?.payload ? { insight: meta.insight } : null;

  const runRefresh = async () => {
    const d = await refreshLearnerLens(lens);
    if (d?.error === "generation_failed") {
      throw new Error(t("failedGenerate"));
    }
    return { insight: d.insight };
  };

  const generate = async () => {
    if (cached) return cached;
    try { return await runRefresh(); } catch (e) { throw new Error(friendly(e, t)); }
  };
  const regenerate = async () => {
    try { return await runRefresh(); } catch (e) { throw new Error(friendly(e, t)); }
  };

  return (
    <AiReveal
      title={title}
      description={description}
      cta={cached ? t("show") : cta}
      icon={icon}
      stages={[ts("history"), ts("skills"), ts("next"), ts("guidance")]}
      generate={generate}
      regenerate={regenerate}
    >
      {(data, { regenerate: onRegenerate }) =>
        renderView(data.insight?.payload ?? null, onRegenerate)
      }
    </AiReveal>
  );
}

/** A reusable revealed-panel header with the spectrum stripe + Regenerate. */
function LensHeader({ icon: Icon, title, subtitle, onRegenerate }) {
  const t = useTranslations("dashboard.ai");
  return (
    <>
      <Box className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
        <Box className="flex items-center gap-2.5">
          <Box className="ai-soft flex h-8 w-8 items-center justify-center rounded-lg">
            <Icon className="h-4 w-4 text-white" />
          </Box>
          <Box>
            <Box className="flex items-center gap-2">
              <Text as="h3" className="text-base font-semibold text-ink">{title}</Text>
              <Text as="span" className="ai-soft rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-white">
                {t("badge")}
              </Text>
            </Box>
            <Text as="p" className="text-xs text-muted-foreground">{subtitle}</Text>
          </Box>
        </Box>
        <button
          type="button"
          onClick={onRegenerate}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-xs font-medium text-text-2 transition hover:bg-surface-2"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t("regenerate")}
        </button>
      </Box>
    </>
  );
}

const FIT = {
  high: { cls: "bg-success/15 text-success" },
  medium: { cls: "bg-accent-tint text-accent-blue" },
  low: { cls: "bg-surface-3 text-text-3" },
};

/** "Best courses for you" — ranked, with why + skills gained. */
// Why a course is on the list (server/src/common/job-role-fit.ts). Courses
// built only for another job never reach it.
const ROLE_FIT = {
  role: { cls: "bg-success/10 text-success" },
  related: { cls: "bg-accent-tint text-accent-blue" },
  general: { cls: "bg-surface-3 text-text-2" },
};

function CourseRecommendationsView(payload, onRegenerate) {
  return <CourseRecommendationsBody payload={payload} onRegenerate={onRegenerate} />;
}

export function CourseRecommendationsBody({ payload, onRegenerate }) {
  const t = useTranslations("dashboard.ai.lens");
  const recs = Array.isArray(payload?.recommendations) ? payload.recommendations : [];
  const role = payload?.role ?? null;
  return (
    <Card className="gap-0 overflow-hidden p-0 border-0 ai-border ai-card">
      <LensHeader
        icon={BookOpen}
        title={t("courses.title")}
        subtitle={t("courses.subtitle")}
        onRegenerate={onRegenerate}
      />
      <Box className="space-y-3 p-4">
        {role?.jobRole && (
          <Box className="flex flex-wrap items-center gap-1.5 text-xs text-text-2">
            <Briefcase className="h-3.5 w-3.5 text-accent-blue" />
            {t("courses.matched")}
            <Text as="span" className="font-semibold text-ink">{role.jobRole}</Text>
            {role.jobFunction && <Text as="span" className="text-text-3">({role.jobFunction})</Text>}
          </Box>
        )}
        {payload?.intro && (
          <Text as="p" className="text-[13px] leading-relaxed text-ink"><RichText text={payload.intro} /></Text>
        )}
        {recs.length === 0 ? (
          <Text as="p" className="text-sm text-text-2">
            {role?.jobRole
              ? t("courses.emptyRole")
              : t("courses.empty")}
          </Text>
        ) : (
          recs.map((r, i) => {
            const fitKey = FIT[r.fit] ? r.fit : "medium";
            const fit = { ...FIT[fitKey], label: t(`fit.${fitKey}`) };
            const roleFit = ROLE_FIT[r.roleFit]
              ? { ...ROLE_FIT[r.roleFit], label: t(`roleFit.${r.roleFit}`) }
              : null;
            return (
              <Box key={i} className="rounded-lg ai-soft-tint p-3">
                <Box className="flex items-start justify-between gap-2">
                  <Text as="p" className="text-[13px] font-semibold text-ink">{r.name}</Text>
                  <Box className="flex shrink-0 flex-wrap justify-end gap-1">
                    {roleFit && (
                      <Text as="span" className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${roleFit.cls}`}>
                        {roleFit.label}
                      </Text>
                    )}
                    <Text as="span" className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${fit.cls}`}>
                      {fit.label}
                    </Text>
                  </Box>
                </Box>
                {r.reason && <Text as="p" className="mt-1 text-xs text-text-2"><RichText text={r.reason} /></Text>}
                {Array.isArray(r.skillsGained) && r.skillsGained.length > 0 && (
                  <Box className="mt-2 flex flex-wrap gap-1">
                    {r.skillsGained.slice(0, 8).map((s, k) => (
                      <Text as="span" key={k} className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-text-2">
                        {s}
                      </Text>
                    ))}
                  </Box>
                )}
              </Box>
            );
          })
        )}
        <Link href="/catalogue" className="inline-flex items-center gap-1 text-[12px] font-bold text-accent-blue hover:underline">
          {t("courses.browse")} <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
        </Link>
      </Box>
    </Card>
  );
}

/** "Your skill gaps and a plan" — strengths, gaps, an ordered path. */
function SkillPlanView(payload, onRegenerate) {
  return <SkillPlanBody payload={payload} onRegenerate={onRegenerate} />;
}

export function SkillPlanBody({ payload, onRegenerate }) {
  const t = useTranslations("dashboard.ai.lens.plan");
  const strengths = Array.isArray(payload?.strengths) ? payload.strengths : [];
  const gaps = Array.isArray(payload?.gaps) ? payload.gaps : [];
  const plan = Array.isArray(payload?.plan) ? payload.plan : [];
  return (
    <Card className="gap-0 overflow-hidden p-0 border-0 ai-border ai-card">
      <LensHeader
        icon={Target}
        title={t("title")}
        subtitle={t("subtitle")}
        onRegenerate={onRegenerate}
      />
      <Box className="space-y-4 p-4">
        {payload?.summary && (
          <Text as="p" className="text-[13px] leading-relaxed text-ink"><RichText text={payload.summary} /></Text>
        )}

        <Box className="grid gap-4 sm:grid-cols-2">
          {strengths.length > 0 && (
            <Box className="space-y-2">
              <Text as="p" className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-text-3">
                {t("strengths")}
              </Text>
              {strengths.slice(0, 8).map((s, i) => (
                <Box key={i} className="flex items-center gap-2 rounded-lg ai-soft-tint p-2">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                  <Text as="span" className="text-[12.5px] text-ink">{s.skill}</Text>
                  {s.level && (
                    <Text as="span" className="ms-auto text-[10px] font-semibold uppercase tracking-wide text-text-3">{s.level}</Text>
                  )}
                </Box>
              ))}
            </Box>
          )}
          {gaps.length > 0 && (
            <Box className="space-y-2">
              <Text as="p" className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-text-3">
                {t("gaps")}
              </Text>
              {gaps.slice(0, 8).map((g, i) => (
                <Box key={i} className="rounded-lg border border-warning/30 bg-warning/10 p-2">
                  <Box className="flex items-center gap-2">
                    <CircleDot className="h-3.5 w-3.5 shrink-0 text-warning" />
                    <Text as="span" className="text-[12.5px] font-semibold text-ink">{g.skill}</Text>
                  </Box>
                  {g.why && <Text as="p" className="mt-0.5 ps-5 text-xs text-text-2"><RichText text={g.why} /></Text>}
                </Box>
              ))}
            </Box>
          )}
        </Box>

        {plan.length > 0 && (
          <Box className="space-y-2">
            <Text as="p" className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-text-3">
              {t("plan")}
            </Text>
            {plan.map((step, i) => (
              <Box key={i} className="flex items-start gap-3 rounded-lg ai-soft-tint p-2.5">
                <Box className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ai-soft text-[11px] font-bold text-white">
                  {step.step ?? i + 1}
                </Box>
                <Box className="min-w-0 flex-1">
                  <Text as="p" className="text-[13px] font-semibold text-ink">{step.title}</Text>
                  {step.detail && <Text as="p" className="mt-0.5 text-xs text-text-2"><RichText text={step.detail} /></Text>}
                  {step.courseName && (
                    <Text as="span" className="mt-1 inline-flex items-center gap-1 rounded-full bg-accent-tint px-2 py-0.5 text-[10px] font-semibold text-accent-blue">
                      <BookOpen className="h-3 w-3" /> {step.courseName}
                    </Text>
                  )}
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Box>
    </Card>
  );
}

export function CourseRecommendationsPanel() {
  const t = useTranslations("dashboard.ai.lens.courses");
  return (
    <LensPanel
      lens="course_recommendations"
      title={t("panelTitle")}
      description={t("panelDescription")}
      cta={t("panelCta")}
      icon={BookOpen}
      renderView={CourseRecommendationsView}
    />
  );
}

export function SkillPlanPanel() {
  const t = useTranslations("dashboard.ai.lens.plan");
  return (
    <LensPanel
      lens="skill_plan"
      title={t("panelTitle")}
      description={t("panelDescription")}
      cta={t("panelCta")}
      icon={Target}
      renderView={SkillPlanView}
    />
  );
}
