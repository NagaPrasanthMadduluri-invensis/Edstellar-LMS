"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Check, CheckCircle2, Sparkles, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";

/**
 * Pieces shared by the Gloss previews (/test and /admintest): the count-up
 * figure, the mount-after-paint flag that lets width transitions play, the
 * glass isometric hero art and the self-ticking checklist.
 */

/* ── motion primitives ───────────────────────────────────────────────────── */

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Counts up to `value` once, then pops (guide: countPop). */
export function CountUp({ value, suffix = "", className }) {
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
export function useMounted(delay = 60) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOn(true), delay);
    return () => clearTimeout(t);
  }, [delay]);
  return on;
}

export function HeroArt() {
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

export function Checklist({ title = "Your getting-started checklist", steps, onAction }) {
  const done = steps.filter((s) => s.done).length;
  const nextIdx = steps.findIndex((s) => !s.done);
  const on = useMounted(300);
  return (
    <Box as="section" className="sg-panel sg-in" style={{ "--i": 2 }} aria-labelledby="sg-check-t">
      <Box className="sg-panel-head">
        <Text as="h2" id="sg-check-t" className="sg-section-title">{title}</Text>
        <Text as="span" className="sg-badge sg-b-tint" aria-live="polite">{done} of {steps.length} complete</Text>
      </Box>
      <Box className="sg-steps-progress mt-4" aria-hidden><Box as="i" style={{ width: on ? `${(done / steps.length) * 100}%` : 0 }} /></Box>
      <Box as="ol" className="sg-steps">
        {steps.map((s, i) => {
          const isNext = i === nextIdx;
          return (
            <Box as="li" key={s.key} className={cn("sg-step sg-in", s.done && "is-done", isNext && "next")} style={{ "--i": 3 + i }}>
              {s.plain ? null : s.href ? (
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

