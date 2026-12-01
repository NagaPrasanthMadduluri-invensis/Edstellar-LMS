"use client";

import { useEffect, useRef, useState } from "react";
import { Sparkles, AlertCircle, X, History } from "lucide-react";
import { useTranslations } from "next-intl";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { AiAnalyzing } from "./ai-analyzing";

/**
 * The AI entry point (owner request 2026-11-19, refined 2026-11-20): a COMPACT,
 * frosted card that sits in a grid. Clicking it opens a FULLSCREEN overlay — the
 * "analyzing the whole picture" animation (a real minimum so it is always felt,
 * even on a cached result), then the briefing/recommendation in a large, calm
 * modal. The idle card never fills the page; the result is what earns the room.
 *
 * Gating generation behind a deliberate click also stops the paid model being
 * called on every dashboard load.
 *
 * Props:
 *   title/description/cta/icon — the idle card's wording
 *   stages      — the lines the animation cycles (lib/ai-visuals)
 *   generate    — async () => result (throws on failure); the first reveal
 *   regenerate  — async () => result; the in-panel "regenerate" (defaults to generate)
 *   children    — (result, { regenerate }) => node, rendered in the overlay when done
 *   renderTrigger — optional ({ open, ready }) => node. Replaces the idle and
 *                 "last report" cards with the caller's own control (the Home
 *                 page's floating coach button). `ready` is true once a report
 *                 has been generated, so `open` reopens it rather than calling
 *                 the model again.
 */
const MIN_MS = 2600;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/** A fullscreen, frosted overlay. The result is shown here, never inline.
 *  Every AI popup (learner coach, lenses, admin briefing) opens in this one
 *  panel; it is max-w-6xl (1152px, owner's call 2026-12-01, was 4xl) and
 *  still the full width less a gutter on a phone. */
function Overlay({ children, onClose, center = false }) {
  const t = useTranslations("dashboard.ai.reveal");
  const panelRef = useRef(null);
  // A dialog: focus moves in when it opens and goes back to whatever opened it
  // (the coach button) when it closes, so a keyboard user is never stranded.
  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus({ preventScroll: true });
    return () => { if (opener && typeof opener.focus === "function" && document.contains(opener)) opener.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <Box
      className={`fixed inset-0 z-[60] flex justify-center overflow-y-auto bg-ink/45 p-3 backdrop-blur-md sm:p-6 ${
        center ? "items-center" : "items-start"
      }`}
      onClick={onClose}
    >
      <Box
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t("dialogLabel")}
        tabIndex={-1}
        className="ai-rise-in relative w-full max-w-6xl outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="absolute -top-2 end-0 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-white/90 text-text-2 shadow transition hover:bg-white hover:text-ink sm:-end-2"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {children}
      </Box>
    </Box>
  );
}

export function AiReveal({
  title,
  description,
  cta,
  icon: Icon = Sparkles,
  stages,
  generate,
  regenerate,
  children,
  renderTrigger,
}) {
  const t = useTranslations("dashboard.ai.reveal");
  const tAi = useTranslations("dashboard.ai");
  const ctaLabel = cta ?? t("defaultCta");
  const [phase, setPhase] = useState("idle"); // idle | analyzing | done | error | collapsed
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);
  const [reopened, setReopened] = useState(false);
  // True once a report has been closed, so a caller's trigger (the floating
  // coach) takes focus back: the button that opened it unmounted meanwhile.
  const [refocus, setRefocus] = useState(false);
  const runningRef = useRef(false);

  async function invoke(fn) {
    if (runningRef.current) return;
    runningRef.current = true;
    setErrorMsg(null);
    setReopened(false);
    setPhase("analyzing");
    try {
      const [res] = await Promise.all([fn(), delay(MIN_MS)]);
      setResult(res);
      setPhase("done");
    } catch (e) {
      setErrorMsg(e?.message || t("analysisFailed"));
      setPhase("error");
    } finally {
      runningRef.current = false;
    }
  }

  const doRegenerate = () => invoke(regenerate ?? generate);
  // Closing a report we have already generated collapses to a compact "Last
  // report" button rather than the full CTA — the person has seen it once, so
  // the big invitation is no longer the right thing to show.
  const close = () => { setRefocus(true); setPhase(result != null ? "collapsed" : "idle"); };
  const reopen = () => { setReopened(true); setPhase("done"); };

  if (phase === "analyzing") {
    return (
      <Overlay center>
        <AiAnalyzing stages={stages} />
      </Overlay>
    );
  }

  if (phase === "error") {
    return (
      <Overlay center onClose={close}>
        <Box className="ai-card rounded-2xl border border-danger/30 bg-white/80 p-8 text-center backdrop-blur">
          <AlertCircle className="mx-auto mb-2 h-6 w-6 text-danger" />
          <Text as="p" className="mx-auto max-w-md text-sm text-danger">{errorMsg}</Text>
          <button
            type="button"
            onClick={() => invoke(generate)}
            className="ai-trigger mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white transition hover:brightness-110"
          >
            <Sparkles className="h-4 w-4" />
            {t("tryAgain")}
          </button>
        </Box>
      </Overlay>
    );
  }

  if (phase === "done" && result != null) {
    return (
      <Overlay onClose={close}>
        {reopened && (
          <Box className="mx-auto mb-2 flex w-fit items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-center text-[11px] text-text-2 shadow-sm backdrop-blur">
            {t.rich("lastReportNote", {
              b: (chunks) => <Box as="span" className="font-semibold text-ink">{chunks}</Box>,
            })}
          </Box>
        )}
        {children(result, { regenerate: doRegenerate })}
      </Overlay>
    );
  }

  // A caller-supplied trigger (the floating coach) stands in for both cards.
  if (renderTrigger) {
    return phase === "collapsed"
      ? renderTrigger({ open: reopen, ready: true, refocus })
      : renderTrigger({ open: () => invoke(generate), ready: false, refocus });
  }

  // collapsed — generated once, then closed: a compact "Last report" button
  if (phase === "collapsed") {
    return (
      <Box className="ai-card ai-border flex h-full flex-col justify-between gap-3 rounded-2xl glass p-5">
        <Box className="flex items-center gap-2.5">
          <Box className="ai-soft flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
            <Icon className="h-4 w-4 text-white" />
          </Box>
          <Box className="min-w-0">
            <Text as="h3" className="text-[14px] font-semibold text-ink">{title}</Text>
            <Text as="p" className="text-[11px] text-text-3">{t("reportReady")}</Text>
          </Box>
        </Box>
        <button
          type="button"
          onClick={reopen}
          className="ai-trigger inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
        >
          <History className="h-4 w-4" />
          {t("lastReport")}
        </button>
      </Box>
    );
  }

  // idle — the compact card that lives in the grid
  return (
    <Box className="ai-card ai-border group flex h-full flex-col rounded-2xl glass p-5">
      <Box className="ai-soft mb-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl shadow-sm">
        <Icon className="h-5 w-5 text-white" />
      </Box>
      <Box className="flex items-center gap-2">
        <Text as="h3" className="text-[15px] font-semibold text-ink">{title}</Text>
        <Text as="span" className="ai-soft rounded-full px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-[0.12em] text-white">
          {tAi("badge")}
        </Text>
      </Box>
      {description && (
        <Text as="p" className="mt-1.5 flex-1 text-[12.5px] leading-relaxed text-text-2">{description}</Text>
      )}
      <button
        type="button"
        onClick={() => invoke(generate)}
        aria-label={ctaLabel}
        className="ai-trigger mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
      >
        <Sparkles className="h-4 w-4" />
        {ctaLabel}
      </button>
    </Box>
  );
}
