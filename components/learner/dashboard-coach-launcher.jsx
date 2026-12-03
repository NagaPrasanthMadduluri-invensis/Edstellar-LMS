"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";

/**
 * The floating "Your coach" button on Home: the learning coach's way in, kept
 * out of the page flow so it never takes a row of the dashboard.
 *
 * It sits TOP-RIGHT (top-left in Arabic, through `end-*`), owner's call
 * 2026-12-01: just under the top bar while the page is at the top, then
 * tucked into the corner once the top bar has scrolled away. On a phone it is the round icon alone; from `sm`
 * up the "Your coach" label rides beside it, so the persona is named where
 * there is room. It is a real <button> with an accessible name either way.
 *
 * Once the page is scrolled it also shrinks to the round icon alone, so it
 * does not sit over the right-hand column while the learner reads; hovering or
 * focusing it (or scrolling back to the top) brings the label back.
 *
 * Opening it runs the same AiReveal flow the coach panel uses: the model is
 * called only on this click, and once a report exists the button reopens it
 * (the dot turns from "new" to "ready") instead of paying for another.
 */
export function CoachLauncher({ open, ready, refocus = false }) {
  const t = useTranslations("dashboard.ai.coach");
  const ref = useRef(null);
  // Back from the coach dialog: focus returns here, where it started.
  useEffect(() => { if (refocus) ref.current?.focus({ preventScroll: true }); }, [refocus]);

  // `compact`: the page has been read past the greeting (icon only).
  // `tucked`: the top bar itself has scrolled away, so the corner is free.
  // Listened to in the capture phase, so a scrolling <main> counts as well as
  // the window; only the window scrolling takes the top bar away.
  const [compact, setCompact] = useState(false);
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    const onScroll = (e) => {
      const el = e?.target;
      const inner = el && el !== document && typeof el.scrollTop === "number" ? el.scrollTop : 0;
      setCompact(Math.max(window.scrollY, inner) > 160);
      setTucked(window.scrollY > 56);
    };
    onScroll();
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  return (
    <Box
      // Phone: docked bottom-end, clear of the greeting it used to cover
      // (audit MO1). Tablet and up: top-right, the owner's placement.
      className={`pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] end-4 z-50 transition-[top] duration-300 sm:bottom-auto sm:end-6 ${
        tucked ? "sm:top-[max(0.75rem,env(safe-area-inset-top))]" : "sm:top-[calc(3.75rem+env(safe-area-inset-top))]"
      }`}
    >
      <button
        ref={ref}
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        aria-label={ready ? t("launcherReopen") : t("launcherOpen")}
        title={ready ? t("launcherReopen") : t("launcherOpen")}
        className={`ai-trigger group pointer-events-auto inline-flex cursor-pointer items-center gap-3 rounded-full bg-white/90 p-1.5 shadow-[0_14px_34px_-12px_rgba(79,70,229,0.55)] backdrop-blur-md transition hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-12px_rgba(79,70,229,0.65)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue focus-visible:ring-offset-2 ${
          compact ? "sm:hover:pe-5 sm:focus-visible:pe-5" : "sm:pe-5"
        }`}
      >
        <Box className="ai-soft relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
          <Sparkles className="h-5 w-5 text-white" />
          {/* No endless pulse (a nudge that never stops is noise); a small
              dot says "new" (ochre) until a report exists, then "ready" (green). */}
          <Box
            aria-hidden
            className={
              ready
                ? "absolute -end-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-success"
                : "absolute -end-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-warning"
            }
          />
        </Box>
        <Box
          className={
            compact
              ? "hidden min-w-0 text-start sm:group-hover:block sm:group-focus-visible:block"
              : "hidden min-w-0 text-start sm:block"
          }
        >
          <Text as="span" className="block text-[13.5px] font-semibold leading-tight text-ink">
            {t("launcherName")}
          </Text>
          <Text as="span" className="block text-[11px] leading-tight text-text-2">
            {ready ? t("launcherReady") : t("launcherHint")}
          </Text>
        </Box>
      </button>
    </Box>
  );
}
