"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, BellRing, CheckCircle2, Clock, X } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { CELEBRATION_TYPES, onPopup, playChime, POPUP_MAX_VISIBLE } from "@/lib/popup-notifications";

/**
 * The popup layer (owner request, 2026-12-02): important notifications slide
 * in at the TOP CENTRE of the screen, coloured by what they mean, with a soft
 * chime. Mounted once in the shell (all four portals) and fed through the
 * `showPopup()` bus in lib/popup-notifications.js, by the bell's poll and by
 * pages (Home's overdue strip).
 *
 * - Green and amber close by themselves after 6 seconds (paused on hover);
 *   red stays until closed, because it asks for action.
 * - Clicking a popup opens its link (and `onOpen`, e.g. marking it read).
 * - At most three are on screen; the rest wait their turn.
 * - `role="status"` for good news and heads-ups, `role="alert"` for red, so a
 *   screen reader announces them with the right urgency.
 */
const TONES = {
  good:  { icon: CheckCircle2, bar: "bg-success", ring: "ring-success/30", tint: "bg-success/10", text: "text-success" },
  heads: { icon: Clock,        bar: "bg-warning", ring: "ring-warning/30", tint: "bg-warning/10", text: "text-warning" },
  alert: { icon: AlertTriangle, bar: "bg-danger", ring: "ring-danger/35", tint: "bg-danger/10", text: "text-danger" },
  info:  { icon: BellRing,     bar: "bg-accent-blue", ring: "ring-accent-blue/25", tint: "bg-accent-tint", text: "text-accent-blue" },
};
const AUTO_CLOSE_MS = 6000;

function Popup({ popup, onClose }) {
  const t = useTranslations("account.bell");
  const router = useRouter();
  const tone = TONES[popup.tone] ?? TONES.info;
  const Icon = tone.icon;
  const sticky = popup.tone === "alert";
  const [hover, setHover] = useState(false);

  useEffect(() => {
    if (sticky || hover) return undefined;
    const timer = setTimeout(() => onClose(popup.key), AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [sticky, hover, popup.key, onClose]);

  function open() {
    popup.onOpen?.();
    onClose(popup.key);
    if (!popup.href) return;
    if (/^https?:\/\//i.test(popup.href)) window.open(popup.href, "_blank", "noopener,noreferrer");
    else router.push(popup.href);
  }

  return (
    <Box
      role={sticky ? "alert" : "status"}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      className={cn(
        "popup-in pointer-events-auto relative flex w-[min(28rem,calc(100vw-2rem))] items-start gap-3 overflow-hidden rounded-2xl bg-white/95 py-3 pe-10 ps-4 shadow-[0_18px_40px_-16px_rgba(15,25,35,0.45)] ring-1 backdrop-blur",
        tone.ring,
      )}
    >
      <Box aria-hidden className={cn("absolute inset-y-0 start-0 w-1.5", tone.bar)} />
      <Box className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", tone.tint, tone.text)}>
        <Icon className="h-5 w-5" aria-hidden />
      </Box>
      <button type="button" onClick={open} className="min-w-0 flex-1 cursor-pointer text-start focus-visible:outline-none">
        <Text as="p" className="text-[13.5px] font-semibold leading-snug text-ink">{popup.title}</Text>
        {popup.body && <Text as="p" className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-text-2">{popup.body}</Text>}
        {popup.href && <Text as="span" className={cn("mt-1 inline-block text-[11.5px] font-bold", tone.text)}>{popup.cta || t("popupOpen")}</Text>}
      </button>
      <button
        type="button"
        onClick={() => onClose(popup.key)}
        aria-label={t("popupClose")}
        title={t("popupClose")}
        className="absolute end-2 top-2 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-text-3 transition hover:bg-surface-3 hover:text-ink"
      >
        <X className="h-4 w-4" />
      </button>
    </Box>
  );
}

export function NotificationPopups() {
  const [queue, setQueue] = useState([]);
  const counter = useRef(0);

  useEffect(() => onPopup((p) => {
    if (!p?.title) return;
    // On Learner Home an achievement is CELEBRATED instead (its own card,
    // flight and sound, achievement-celebration.jsx), so no plain popup.
    if (p.type && CELEBRATION_TYPES.has(p.type) && window.location.pathname === "/dashboard") return;
    counter.current += 1;
    const key = p.id ? `n${p.id}` : `p${counter.current}`;
    setQueue((q) => (q.some((x) => x.key === key) ? q : [...q, { ...p, key }]));
    playChime(p.tone);
  }), []);

  const close = useCallback((key) => setQueue((q) => q.filter((x) => x.key !== key)), []);

  if (queue.length === 0) return null;
  return (
    <Box
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[70] flex flex-col items-center gap-2 px-4"
    >
      {queue.slice(0, POPUP_MAX_VISIBLE).map((p) => <Popup key={p.key} popup={p} onClose={close} />)}
    </Box>
  );
}
