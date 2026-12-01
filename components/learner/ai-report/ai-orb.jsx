"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";

/**
 * The AI Insights page's 3D centrepiece.
 *
 * Two layers, so the page never waits on, or depends on, a third party:
 *   1. a code-drawn orb (`.ai-orb*` in globals.css), always rendered first;
 *   2. when `NEXT_PUBLIC_SPLINE_AI_SCENE` holds a Spline export URL, the Spline
 *      scene, LAZILY: `@splinetool/react-spline` is a dynamic import with no
 *      SSR, fetched only on this page, only after the browser is idle, and
 *      never for someone who asked for reduced motion. The CSS orb fades out
 *      only once the scene reports it has loaded; if the scene fails, the
 *      orb simply stays.
 *
 * `thinking` is true while the AI is writing: the CSS orb speeds up, and the
 * Spline scene gets `thinking` set on it when the scene defines that variable
 * (see the scene brief in CONTEXT.md, "AI orb"). Purely decorative, so the
 * whole thing is aria-hidden; the page says in words what the AI is doing.
 */
const Spline = dynamic(() => import("@splinetool/react-spline"), { ssr: false });

const SCENE = process.env.NEXT_PUBLIC_SPLINE_AI_SCENE || "";

const SPARKS = [
  { r: "46%", d: "7s", delay: "0s" },
  { r: "40%", d: "9s", delay: "-3s" },
  { r: "52%", d: "11s", delay: "-6s" },
];

export function AiOrb({ thinking = false, className }) {
  const [useScene, setUseScene] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const appRef = useRef(null);

  // Decide on the client, after idle: a scene URL is set and motion is welcome.
  useEffect(() => {
    if (!SCENE) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const go = () => setUseScene(true);
    const id = "requestIdleCallback" in window ? window.requestIdleCallback(go, { timeout: 2500 }) : window.setTimeout(go, 800);
    return () => ("cancelIdleCallback" in window ? window.cancelIdleCallback(id) : window.clearTimeout(id));
  }, []);

  // Tell the scene when the AI is writing, if it listens for it.
  useEffect(() => {
    try { appRef.current?.setVariable?.("thinking", thinking); } catch { /* scene has no such variable */ }
  }, [thinking]);

  const sparkSize = (r) => ({ "--r": `calc(var(--orb) * ${parseFloat(r) / 100})` });

  return (
    <Box aria-hidden className={cn("relative grid place-items-center", className)}>
      <Box
        className={cn("ai-orb transition-opacity duration-700", thinking && "is-thinking", loaded && "opacity-0")}
        style={{ width: "var(--orb)", height: "var(--orb)" }}
      >
        <Box className="ai-orb-halo" />
        <Box className="ai-orb-ring" />
        <Box className="ai-orb-ring two" />
        <Box className="ai-orb-core" />
        {SPARKS.map((s, i) => (
          <Box key={i} className="ai-orb-spark" style={{ ...sparkSize(s.r), "--d": s.d, "--delay": s.delay }} />
        ))}
      </Box>
      {useScene && (
        <Box className={cn("absolute inset-0 transition-opacity duration-700", loaded ? "opacity-100" : "opacity-0")}>
          <Spline
            scene={SCENE}
            onLoad={(app) => { appRef.current = app; setLoaded(true); }}
          />
        </Box>
      )}
    </Box>
  );
}
