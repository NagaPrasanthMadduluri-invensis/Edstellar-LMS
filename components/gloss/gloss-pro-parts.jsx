"use client";

import { useId } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { CountUp, useMounted } from "@/components/gloss/gloss-parts";

/**
 * Gloss Pro shared parts for /test, /testcourses and /admintest (owner,
 * 2026-12-04). Styling is in gloss-pro.css; every part reads the section accent
 * from a `sgp-a-<accent>` class, so colour is a prop, never a hex in markup.
 * Charts are inline SVG drawn from the data and carry text alternatives:
 * colour is never the only carrier (counts and labels sit beside every shape).
 */

/** The spectrum accents, in the diamond's order. */
export const ACCENTS = ["violet", "indigo", "blue", "green", "amber", "orange", "red"];

const accentClass = (accent) => `sgp-a-${ACCENTS.includes(accent) ? accent : "violet"}`;

/**
 * PageHero: the bold spectrum band at the top of a page.
 * Props: eyebrow, title, emphasis (one phrase, gradient-lit, rendered after
 * title), summary, actions (node: buttons/links), aside (node: right-side art
 * or metric; hidden below 1024px unless `keepAside`), stats ([{value,label}]),
 * sub (small line under actions), accent, className, children (under summary).
 */
export function PageHero({
  eyebrow, title, emphasis, summary, actions, aside, keepAside = false, stats, sub, accent = "violet", className, children,
}) {
  return (
    <Box as="section" className={cn("sgp-hero sgp-in", accentClass(accent), !aside && "no-aside", className)}>
      <Box className="rim" aria-hidden />
      <Box className="min-w-0">
        {eyebrow ? <Text as="p" className="sgp-eyebrow">{eyebrow}</Text> : null}
        <Text as="h2" className="sgp-hero-title">
          {title}
          {emphasis ? <>{" "}<Box as="em">{emphasis}</Box></> : null}
        </Text>
        {summary ? <Text as="p" className="sgp-hero-summary">{summary}</Text> : null}
        {children}
        {stats?.length ? (
          <Box as="dl" className="sgp-hero-stats">
            {stats.map((s) => (
              <Box key={s.label}>
                <Box as="dt"><Box as="span">{s.label}</Box></Box>
                <Box as="dd" className="m-0"><Box as="b">{s.value}</Box></Box>
              </Box>
            ))}
          </Box>
        ) : null}
        {actions ? <Box className="sgp-hero-actions">{actions}</Box> : null}
        {sub ? <Text as="p" className="sgp-hero-sub">{sub}</Text> : null}
      </Box>
      {aside ? <Box className={cn("sgp-hero-aside", keepAside && "keep")}>{aside}</Box> : null}
    </Box>
  );
}

/**
 * Section: a glass card with a coloured heading rule.
 * Props: title, description, accent, icon (lucide component), action
 * ({href,label} renders a link; or pass `actionNode`), edge (top accent line,
 * default true), hero (roomier padding for the one hero card of a section),
 * delay (stagger index), className, bodyClassName, id, children.
 */
export function Section({
  title, description, accent = "violet", icon: Icon, action, actionNode, edge = true, hero = false, delay = 0, className, bodyClassName, id, children,
}) {
  const uid = useId();
  const tid = id ? `${id}-t` : `sgp-s-${uid}`;
  return (
    <Box
      as="section"
      id={id}
      aria-labelledby={tid}
      className={cn("sgp-card sgp-lift sgp-in", accentClass(accent), edge && "edge", hero && "hero-card", className)}
      style={{ "--i": delay }}
    >
      <Box className="sgp-section-head">
        {Icon ? <AccentTile icon={Icon} accent={accent} size="sm" /> : null}
        <Box className="grow">
          <Text as="h2" id={tid} className="sg-section-title">{title}</Text>
          {description ? <Text as="p" className="sgp-meta mt-0.5">{description}</Text> : null}
        </Box>
        {actionNode ?? (action ? (
          <Link href={action.href} className="sg-link">
            {action.label}<ArrowRight className="sg-icon" aria-hidden />
          </Link>
        ) : null)}
      </Box>
      <Box className={bodyClassName}>{children}</Box>
    </Box>
  );
}

/** AccentTile: glossy icon tile. Props: icon (lucide component), accent, size "sm" | "md" | "lg". */
export function AccentTile({ icon: Icon, accent = "violet", size = "md", className }) {
  return (
    <Box className={cn("sgp-tile", size !== "md" && size, accentClass(accent), className)} aria-hidden>
      {Icon ? <Icon /> : null}
    </Box>
  );
}

/**
 * Ring: animated progress ring with a gradient stroke.
 * Props: value (0-100), size (px, default 64), stroke (default 7), accent,
 * tone ("light" default, "dark" for a ring on a dark hero), label (accessible name, e.g. "Course progress 62%"), children (centre; default the percent).
 */
export function Ring({ value = 0, size = 64, stroke = 7, accent = "violet", tone = "light", label, children, className }) {
  const gid = useId();
  const on = useMounted(120);
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <Box className={cn("sgp-ring", tone === "dark" && "dark", accentClass(accent), className)} role="img" aria-label={label ?? `${Math.round(v)}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className="sgp-stop-a" />
            <stop offset="1" className="sgp-stop-b" />
          </linearGradient>
        </defs>
        <circle className="trk" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="val" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} stroke={`url(#${gid})`}
          strokeDasharray={c} strokeDashoffset={on ? c * (1 - v / 100) : c}
        />
      </svg>
      <Box className="mid" aria-hidden>{children ?? <Text as="span">{Math.round(v)}%</Text>}</Box>
    </Box>
  );
}

/**
 * Sparkline: tiny trend line from an array of numbers.
 * Props: data (number[]), accent, width (default 120), height (default 36),
 * label (accessible name, e.g. "Completions, last 8 weeks, rising"), area (default true).
 */
export function Sparkline({ data, accent = "violet", width = 120, height = 36, label, area = true, className }) {
  const gid = useId();
  const on = useMounted(120);
  const pts = (Array.isArray(data) ? data : []).map((n) => Number(n) || 0);
  if (pts.length < 2) return null;
  const pad = 4;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = max - min || 1;
  const step = (width - pad * 2) / (pts.length - 1);
  const xy = pts.map((n, i) => [pad + i * step, height - pad - ((n - min) / span) * (height - pad * 2)]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg
      className={cn("sgp-spark", accentClass(accent), className)}
      width={width} height={height} viewBox={`0 0 ${width} ${height}`}
      role="img" aria-label={label ?? `Trend, ${pts.length} points, from ${pts[0]} to ${pts[pts.length - 1]}`}
    >
      <defs>
        <linearGradient id={`${gid}-l`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className="sgp-stop-b" />
          <stop offset="1" className="sgp-stop-a" />
        </linearGradient>
        <linearGradient id={`${gid}-a`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="area-top" />
          <stop offset="1" className="area-bot" />
        </linearGradient>
      </defs>
      {area ? <path d={`${d} L${lx.toFixed(1)} ${height} L${pad} ${height} Z`} fill={`url(#${gid}-a)`} stroke="none" /> : null}
      <path className={cn("line draw", on && "on")} d={d} pathLength="1" stroke={`url(#${gid}-l)`} />
      <circle className="dot" cx={lx} cy={ly} r="3.2" />
    </svg>
  );
}

/**
 * Donut: segments with a legend that always carries the numbers.
 * Props: segments ([{label, value, accent}]), size (default 148), stroke (default 18),
 * centerValue, centerLabel (shown in the hole), label (accessible name), className.
 */
export function Donut({ segments, size = 148, stroke = 18, centerValue, centerLabel, label, className }) {
  const on = useMounted(120);
  const items = (segments ?? []).map((s) => ({ ...s, value: Math.max(0, Number(s.value) || 0) }));
  const total = items.reduce((a, s) => a + s.value, 0);
  const r = (size - stroke) / 2;
  const gap = items.filter((s) => s.value > 0).length > 1 ? 1.2 : 0;
  let acc = 0;
  const summary = label ?? items.map((s) => `${s.label} ${s.value}`).join(", ");
  return (
    <Box className={cn("sgp-donut", className)}>
      <Box className="sgp-donut-ring" style={{ width: size, height: size }} role="img" aria-label={summary}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
          <circle className="trk" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
          {total > 0 && items.map((s) => {
            if (s.value <= 0) return null;
            const len = (s.value / total) * 100;
            const start = acc;
            acc += len;
            return (
              <circle
                key={s.label} className={cn("seg", accentClass(s.accent))}
                cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} pathLength="100"
                strokeDasharray={`${on ? Math.max(0, len - gap) : 0} 100`} strokeDashoffset={-start}
              />
            );
          })}
        </svg>
        <Box className="mid" aria-hidden>
          {centerValue != null ? <Box as="b">{centerValue}</Box> : null}
          {centerLabel ? <Box as="span">{centerLabel}</Box> : null}
        </Box>
      </Box>
      <Box as="ul" className="sgp-legend">
        {items.map((s) => (
          <Box as="li" key={s.label} className={accentClass(s.accent)}>
            <Box as="i" aria-hidden />
            <Text as="span">{s.label}</Text>
            <Text as="span" className="n">{s.value.toLocaleString()}</Text>
            <Text as="span" className="p">{total ? `${Math.round((s.value / total) * 100)}%` : "0%"}</Text>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/**
 * GradientBar: a progress bar with a lit gradient fill.
 * Props: value, max (default 100), accent, size "sm" | "md" | "lg", label (accessible name; required for a meaningful bar).
 */
export function GradientBar({ value = 0, max = 100, accent = "violet", size = "md", label, className }) {
  const on = useMounted(120);
  const pct = max > 0 ? Math.max(0, Math.min(100, (Number(value) / max) * 100)) : 0;
  return (
    <Box
      className={cn("sgp-bar", size !== "md" && size, accentClass(accent), className)}
      role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(Number(value) || 0)}
    >
      <Box as="i" style={{ width: on ? `${pct}%` : 0 }} />
    </Box>
  );
}

/** BigNumber: a display-size count-up figure. Props: value, suffix, className. */
export function BigNumber({ value, suffix, className }) {
  return <CountUp value={value} suffix={suffix} className={cn("sgp-big", className)} />;
}
