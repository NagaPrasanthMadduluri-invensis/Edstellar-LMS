"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Sparkles, RefreshCw, TrendingUp, AlertTriangle, Lightbulb, PartyPopper,
} from "lucide-react";
import {
  PolarAngleAxis, PolarGrid, Radar, RadarChart,
  RadialBar, RadialBarChart, ResponsiveContainer,
} from "recharts";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { AiReveal } from "@/components/shared/ai-reveal";
import { AiSections, RichText } from "@/components/shared/ai-sections";
import { ApiError } from "@/lib/api-client";
import { BRAND } from "@/lib/brand";
import { ADMIN_STAGE_KEYS } from "@/lib/ai-visuals";
import {
  fetchAdminInsights,
  refreshAdminInsights,
} from "@/services/api/admin/ai-insights-api";
import { usePermissions } from "@/hooks/use-permissions";

/**
 * "AI briefing" for the admin dashboard (BACKEND_STRUCTURE §10.54) — a real,
 * model-backed synthesis of the organisation's learning health, built
 * server-side from org aggregates (no individual is named). Reached through a
 * compact full-spectrum AI button (`AiReveal`, owner request 2026-11-19), so the
 * paid model is only called on a deliberate click. Renders nothing when the
 * feature is off for the deployment.
 */

const SEVERITY = {
  high: "chip-danger",
  medium: "chip-warning",
  low: "bg-surface-3 text-text-3",
};

function relativeTime(iso, t) {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return t("justNow");
  if (mins < 60) return t("minutesAgo", { count: mins });
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return t("hoursAgo", { count: hrs });
  return t("daysAgo", { count: Math.round(hrs / 24) });
}

function scoreColor(score) {
  if (score >= 75) return BRAND.success;
  if (score >= 50) return BRAND.warning;
  return BRAND.danger;
}

/**
 * Learning Health Score — a radial gauge + a 4-axis radar, both from REAL data
 * (the org's completion, assessment, participation and certification rates). The
 * model narrates it; it does not invent these coordinates (BACKEND_STRUCTURE §10.54).
 */
function HealthScore({ health }) {
  const t = useTranslations("adminInsights.aiBriefing");
  const colour = scoreColor(health.score);
  return (
    <Box className="mb-4 grid gap-3 rounded-lg ai-soft-tint p-3 sm:grid-cols-[180px_1fr]">
      <Box className="relative flex flex-col items-center justify-center">
        <Box className="h-[150px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadialBarChart
              innerRadius="72%"
              outerRadius="100%"
              data={[{ value: health.score, fill: colour }]}
              startAngle={90}
              endAngle={-270}
            >
              <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
              <RadialBar dataKey="value" cornerRadius={8} background isAnimationActive={false} />
            </RadialBarChart>
          </ResponsiveContainer>
        </Box>
        <Box className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <Text as="p" className="font-mono text-3xl font-extrabold leading-none" style={{ color: colour }}>
            {health.score}
          </Text>
          <Text as="p" className="font-mono text-[9px] uppercase tracking-[0.12em] text-text-3">
            {t("healthScore")}
          </Text>
        </Box>
      </Box>
      <Box className="h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={health.dimensions} outerRadius="72%">
            <PolarGrid stroke={BRAND.line} />
            <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11, fill: BRAND.text2 }} />
            <Radar
              dataKey="value"
              stroke={BRAND.accent}
              fill={BRAND.accent}
              fillOpacity={0.3}
              isAnimationActive={false}
            />
          </RadarChart>
        </ResponsiveContainer>
      </Box>
    </Box>
  );
}

function Group({ icon: Icon, title, items, render }) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return (
    <Box className="space-y-2">
      <Box className="flex items-center gap-1.5">
        <Icon className="h-3.5 w-3.5 text-accent-blue" />
        <Text as="p" className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-text-3">
          {title}
        </Text>
      </Box>
      <Box className="space-y-2">{items.map(render)}</Box>
    </Box>
  );
}

const TONE_CARD = {
  critical: "ai-tone-critical",
  warning: "ai-tone-warning",
  positive: "ai-tone-positive",
  neutral: "ai-tone-neutral",
};

function Item({ title, detail, trailing, tone = "neutral" }) {
  return (
    <Box className={`rounded-lg p-2.5 ${TONE_CARD[tone] ?? TONE_CARD.neutral}`}>
      <Box className="flex items-start justify-between gap-2">
        <Text as="p" className="text-[13px] font-semibold text-ink"><RichText text={title} /></Text>
        {trailing}
      </Box>
      {detail && <Text as="p" className="mt-0.5 text-xs text-text-2"><RichText text={detail} /></Text>}
    </Box>
  );
}

/** The revealed briefing — what the AI is showing is labelled up top. */
function BriefingView({ data, onRegenerate }) {
  const t = useTranslations("adminInsights.aiBriefing");
  const tr = useTranslations("adminInsights.relative");
  const payload = data.insight?.payload ?? null;
  const health = data.charts?.healthScore ?? null;
  const generatedAt = data.insight?.generatedAt;

  return (
    <Box className="ai-border ai-card overflow-hidden rounded-xl glass">
      <Box className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-4 py-3">
        <Box className="flex items-center gap-2.5">
          <Box className="ai-soft flex h-8 w-8 items-center justify-center rounded-lg">
            <Sparkles className="h-4 w-4 text-white" />
          </Box>
          <Box>
            <Box className="flex items-center gap-2">
              <Text as="h3" className="text-[13px] font-bold text-ink">{t("title")}</Text>
              <Text as="span" className="ai-soft rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-white">
                {t("badge")}
              </Text>
            </Box>
            <Text as="p" className="text-[11px] text-text-3">
              {t("subtitle")}
              {generatedAt ? ` · ${relativeTime(generatedAt, tr)}` : ""}
            </Text>
          </Box>
        </Box>
        <button
          type="button"
          onClick={onRegenerate}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-line px-2.5 text-xs font-medium text-text-2 transition hover:bg-surface-2"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t("regenerate")}
        </button>
      </Box>

      <Box className="p-4">
        {health && <HealthScore health={health} />}

        {!payload ? (
          <Text as="p" className="py-2 text-sm text-text-2">
            {t("noBriefing")}
          </Text>
        ) : (
          <Box className="space-y-4">
            {payload.summary && (
              <Text as="p" className="text-[13px] leading-relaxed text-ink"><RichText text={payload.summary} /></Text>
            )}

            <AiSections sections={payload.sections} />

            <Box className="grid gap-4 lg:grid-cols-2">
              <Group
                icon={AlertTriangle}
                title={t("needsAttention")}
                items={payload.risks}
                render={(r, i) => (
                  <Item
                    key={i}
                    title={r.title}
                    detail={r.detail}
                    tone={r.severity === "high" ? "critical" : r.severity === "medium" ? "warning" : "neutral"}
                    trailing={
                      r.severity && (
                        <Text as="span" className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${SEVERITY[r.severity] ?? SEVERITY.low}`}>
                          {t.has(`severity.${r.severity}`) ? t(`severity.${r.severity}`) : r.severity}
                        </Text>
                      )
                    }
                  />
                )}
              />
              <Group
                icon={Lightbulb}
                title={t("recommended")}
                items={payload.recommendations}
                render={(r, i) => <Item key={i} title={r.title} detail={r.detail} />}
              />
              <Group
                icon={TrendingUp}
                title={t("patterns")}
                items={payload.patterns}
                render={(p, i) => <Item key={i} title={p.title} detail={p.detail} />}
              />
              <Group
                icon={PartyPopper}
                title={t("wins")}
                items={payload.wins}
                render={(w, i) => <Item key={i} title={w.title} detail={w.detail} tone="positive" />}
              />
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
}

export function AdminDashboardAiInsights() {
  const t = useTranslations("adminInsights.aiBriefing");
  const ts = useTranslations("adminInsights.stages");
  const { can } = usePermissions();
  const canView = can("view_reports");
  const [meta, setMeta] = useState(null);

  useEffect(() => {
    if (!canView) return;
    let cancelled = false;
    fetchAdminInsights()
      .then((d) => { if (!cancelled) setMeta(d); })
      .catch(() => { if (!cancelled) setMeta({ enabled: false }); });
    return () => { cancelled = true; };
  }, [canView]);

  if (!canView || !meta || !meta.enabled) return null;

  const cached = meta.insight?.payload
    ? { insight: meta.insight, charts: meta.charts }
    : null;

  const runRefresh = async () => {
    const d = await refreshAdminInsights();
    if (d?.error === "generation_failed") {
      throw new Error(t("failedGenerate"));
    }
    return { insight: d.insight, charts: d.charts };
  };

  const withFriendlyError = async () => {
    try {
      return await runRefresh();
    } catch (e) {
      throw new Error(
        e instanceof ApiError && e.status === 429
          ? t("tooMany")
          : e?.message || t("failedShort"),
      );
    }
  };

  const generate = async () => (cached ? cached : withFriendlyError());

  return (
    <AiReveal
      title={t("revealTitle")}
      description={t("revealDescription")}
      cta={cached ? t("ctaView") : t("ctaAnalyze")}
      icon={Sparkles}
      stages={ADMIN_STAGE_KEYS.map((k) => ts(k))}
      generate={generate}
      regenerate={withFriendlyError}
    >
      {(data, { regenerate: onRegenerate }) => (
        <BriefingView data={data} onRegenerate={onRegenerate} />
      )}
    </AiReveal>
  );
}
