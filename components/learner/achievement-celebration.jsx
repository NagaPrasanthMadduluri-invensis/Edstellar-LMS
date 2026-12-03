"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  Award, CheckCircle2, Flame, GraduationCap, Sparkles, Trophy,
} from "lucide-react";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { CELEBRATION_TYPES, onPopup, playCelebration } from "@/lib/popup-notifications";
import { fetchCelebrations, markCelebrated } from "@/services/api/learner/celebrations-api";

/**
 * The achievement celebration on Learner Home (owner request 2026-12-03).
 *
 * An achievement does not pop up here like an ordinary notification. It
 * appears as a card at the top of the screen, folds into a glowing orb that
 * flies, trailing sparkles, down to ITS tile in the Achievements strip (a
 * badge to Badges, a certificate to Certificates, TILE_FOR), bursts into
 * confetti there, and leaves that tile with a gold border for the rest of the
 * learner's day. Five seconds each, one at a time.
 *
 * - Once ever per event: the server records each one as played BEFORE it
 *   plays (`celebrated_at`), so a refresh, another device or the next sign-in
 *   never replays it.
 * - Several at once play in order; after three the rest fold into one final
 *   "+N more achievements".
 * - Reduced motion: no confetti and no flight, the card fades and the border
 *   turns gold. The sound still plays, and obeys the popup sound switch.
 * - The gold border lasts until the learner's local midnight, per tile.
 * - Course assignments are never celebrated (the server's CELEBRATION_TYPES).
 *
 * The colours here are a recorded exception to the closed palette
 * (design-status-and-surfaces.md, "The celebration layer").
 */

const ICONS = { Award, CheckCircle2, Flame, GraduationCap, Sparkles, Trophy };
/**
 * Which Achievements tile each kind of achievement flies to and leaves gold
 * (owner, 2026-12-03: "if certificates, the certificate box"). A completed
 * course has no tile of its own; it lands on Points, which it pays.
 */
const TILE_FOR = {
  badge_earned: "badges",
  certificate_issued: "certs",
  skill_gained: "skills",
  points_milestone: "points",
  streak_milestone: "streak",
  leaderboard_best: "rank",
  course_completed: "points",
};
const tileEl = (key) => document.querySelector(`[data-achievement-tile="${key}"]`);
const DURATION = 5000;
const GAP = 450;
const MAX_INDIVIDUAL = 3;
const FLY_START = 1150;
const FLY_END = 2650;
const GOLD = ["#FFE08A", "#F5B700", "#E0A100", "#FFF3C4"];
const CONFETTI = ["#F5B700", "#FFE08A", "#7C3AED", "#3B82F6", "#10B981", "#F97316", "#EC4899", "#FFFFFF"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** `2026-12-03 09:12:00+00` (Postgres) or ISO, as a Date. */
function toDate(value) {
  if (!value) return null;
  const s = String(value).replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}
function isToday(value) {
  const d = toDate(value);
  if (!d) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}
function msToMidnight() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  return next.getTime() - now.getTime();
}
function waitVisible() {
  if (typeof document === "undefined" || !document.hidden) return Promise.resolve();
  return new Promise((resolve) => {
    const on = () => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", on);
      resolve();
    };
    document.addEventListener("visibilitychange", on);
  });
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
function bezier(p0, p1, p2, t) {
  const u = 1 - t;
  return { x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y };
}

/** A four-point sparkle. */
function star(c, x, y, r, rotation) {
  c.save();
  c.translate(x, y);
  c.rotate(rotation);
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.28;
    const a = (i * Math.PI) / 4;
    c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  c.closePath();
  c.fill();
  c.restore();
}

/**
 * The flight: an orb with a glowing core travels a curve from the card to the
 * Achievements strip, shedding a trail of sparks, then a ring of sparkles
 * settles around the strip. Canvas, one requestAnimationFrame loop.
 */
function runFlight(canvas, origin, targetRect, onImpact) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const c = canvas.getContext("2d");
  c.scale(dpr, dpr);

  const end = { x: targetRect.left + targetRect.width / 2, y: Math.max(24, Math.min(h - 24, targetRect.top + 18)) };
  const side = end.x >= origin.x ? 1 : -1;
  const ctrl = { x: origin.x + side * Math.min(260, w * 0.3), y: origin.y + (end.y - origin.y) * 0.18 };
  const sparks = [];
  const ring = [];
  let impacted = false;
  const t0 = performance.now();

  return new Promise((resolve) => {
    const frame = (now) => {
      const t = now - t0;
      c.clearRect(0, 0, w, h);
      c.globalCompositeOperation = "lighter";

      if (t >= FLY_START && t <= FLY_END) {
        const p = easeInOut((t - FLY_START) / (FLY_END - FLY_START));
        const pos = bezier(origin, ctrl, end, p);
        // Shed sparks behind the orb: gold, with a few spectrum flecks.
        for (let i = 0; i < 4; i++) {
          sparks.push({
            x: pos.x + (Math.random() - 0.5) * 8,
            y: pos.y + (Math.random() - 0.5) * 8,
            vx: (Math.random() - 0.5) * 0.9,
            vy: (Math.random() - 0.2) * 0.9,
            life: 1,
            r: 1.2 + Math.random() * 2.6,
            color: Math.random() < 0.8 ? GOLD[i % GOLD.length] : CONFETTI[2 + Math.floor(Math.random() * 4)],
            rot: Math.random() * Math.PI,
          });
        }
        // The orb: a wide soft glow, then a bright core.
        const glow = c.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, 46);
        glow.addColorStop(0, "rgba(255,236,170,0.85)");
        glow.addColorStop(0.35, "rgba(245,183,0,0.35)");
        glow.addColorStop(1, "rgba(245,183,0,0)");
        c.fillStyle = glow;
        c.beginPath(); c.arc(pos.x, pos.y, 46, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#FFFBEA";
        c.beginPath(); c.arc(pos.x, pos.y, 6.5, 0, Math.PI * 2); c.fill();
      }

      if (!impacted && t >= FLY_END) {
        impacted = true;
        onImpact(end);
        // Sparkles that settle along the strip's top edge and corners.
        for (let i = 0; i < 26; i++) {
          ring.push({
            x: targetRect.left + Math.random() * targetRect.width,
            y: targetRect.top + (Math.random() < 0.7 ? -6 + Math.random() * 14 : Math.random() * targetRect.height),
            born: t + Math.random() * 900,
            r: 3 + Math.random() * 5,
            rot: Math.random() * Math.PI,
          });
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx; s.y += s.vy; s.vy += 0.02; s.life -= 0.022;
        if (s.life <= 0) { sparks.splice(i, 1); continue; }
        c.globalAlpha = s.life;
        c.fillStyle = s.color;
        star(c, s.x, s.y, s.r * (0.6 + s.life), s.rot + t / 300);
      }
      for (const s of ring) {
        const age = t - s.born;
        if (age < 0 || age > 1700) continue;
        const a = Math.sin((age / 1700) * Math.PI);
        c.globalAlpha = a;
        c.fillStyle = "#FFE08A";
        star(c, s.x, s.y, s.r * a, s.rot + age / 400);
      }
      c.globalAlpha = 1;

      if (t < DURATION - 200) requestAnimationFrame(frame);
      else { c.clearRect(0, 0, w, h); resolve(); }
    };
    requestAnimationFrame(frame);
  });
}

/**
 * The tile this achievement lands on (the strip when it has none), scrolled
 * into view when the learner is idle.
 */
async function findTarget(tiles, lastInteraction) {
  const el = (tiles.length === 1 && tileEl(tiles[0])) || document.querySelector("[data-achievements]");
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const visible = r.top >= 0 && r.top < window.innerHeight - 80;
  const a = document.activeElement;
  const typing = a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable);
  const busy = typing || Date.now() - lastInteraction.current < 1500;
  if (!visible && !busy) {
    el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
    await sleep(reducedMotion() ? 50 : 750);
  }
  return el;
}

export function AchievementCelebration() {
  const t = useTranslations("dashboard.celebration");
  const canvasRef = useRef(null);
  const playing = useRef(false);
  const lastInteraction = useRef(0);
  const midnightTimer = useRef(null);
  const goldTiles = useRef(new Set());
  const [card, setCard] = useState(null); // { title, body, icon, phase }
  const [announce, setAnnounce] = useState("");

  // Gold on these tiles for the rest of the learner's own day.
  const setGold = useCallback((keys) => {
    for (const key of keys) {
      if (!key) continue;
      goldTiles.current.add(key);
      tileEl(key)?.setAttribute("data-gold", "on");
    }
    clearTimeout(midnightTimer.current);
    midnightTimer.current = setTimeout(() => {
      for (const key of goldTiles.current) tileEl(key)?.removeAttribute("data-gold");
      goldTiles.current.clear();
    }, msToMidnight());
  }, []);

  const playOne = useCallback(async (item) => {
    await waitVisible();
    const reduce = reducedMotion();
    const target = await findTarget(item.tiles, lastInteraction);
    const origin = { x: window.innerWidth / 2, y: Math.min(140, window.innerHeight * 0.18) };
    setAnnounce(t("announce", { title: item.title }));
    setCard({ ...item, phase: "in" });
    playCelebration("burst", 0);

    if (reduce || !target) {
      // No confetti, no flight: the card fades and the strip turns gold.
      await sleep(300);
      setGold(item.tiles);
      await sleep(2400);
      setCard((c) => (c ? { ...c, phase: "out" } : c));
      await sleep(400);
      setCard(null);
      return;
    }

    const confetti = (await import("canvas-confetti")).default;
    const burst = (x, y, opts) => confetti({
      origin: { x: x / window.innerWidth, y: y / window.innerHeight },
      colors: CONFETTI,
      zIndex: 80,
      disableForReducedMotion: true,
      ticks: 230,
      scalar: 0.9,
      ...opts,
    });
    setTimeout(() => burst(origin.x, origin.y + 30, { particleCount: 90, spread: 110, startVelocity: 34, gravity: 0.9 }), 160);
    setTimeout(() => setCard((c) => (c ? { ...c, phase: "fold" } : c)), FLY_START - 150);

    const rect = target.getBoundingClientRect();
    await runFlight(canvasRef.current, origin, rect, (end) => {
      playCelebration("land", (end.x / window.innerWidth) * 2 - 1);
      setCard(null);
      const glowing = item.tiles.map(tileEl).filter(Boolean);
      glowing.forEach((el) => el.setAttribute("data-glow", "on"));
      setGold(item.tiles);
      burst(rect.left + 8, rect.top + 8, { particleCount: 45, angle: 60, spread: 60, startVelocity: 38 });
      burst(rect.right - 8, rect.top + 8, { particleCount: 45, angle: 120, spread: 60, startVelocity: 38 });
      burst(end.x, end.y, { particleCount: 40, spread: 360, startVelocity: 18, shapes: ["star"], colors: GOLD, scalar: 1.1 });
      setTimeout(() => glowing.forEach((el) => el.removeAttribute("data-glow")), 2300);
    });
  }, [setGold, t]);

  const run = useCallback(async () => {
    if (playing.current) return;
    playing.current = true;
    try {
      const data = await fetchCelebrations();
      setGold((data.celebrated_recently ?? []).filter((r) => isToday(r.celebrated_at)).map((r) => TILE_FOR[r.type]));
      const list = (data.celebrations ?? []).filter((c) => CELEBRATION_TYPES.has(c.type));
      if (list.length === 0) return;
      // Only today's play; an older one that was never seen is retired quietly.
      const today = list.filter((c) => isToday(c.created_at));
      // Recorded as played BEFORE playing, so nothing can ever replay.
      await markCelebrated(list.map((c) => c.id));
      const items = today.slice(0, MAX_INDIVIDUAL).map((c) => ({
        key: c.id, title: c.title, body: c.body, icon: ICONS[c.icon] ?? Award, tiles: [TILE_FOR[c.type]],
      }));
      if (today.length > MAX_INDIVIDUAL) {
        const rest = today.slice(MAX_INDIVIDUAL);
        // The folded ones light their own tiles together.
        const tiles = [...new Set(rest.map((c) => TILE_FOR[c.type]))];
        items.push({ key: "more", title: t("more", { count: rest.length }), body: t("moreBody"), icon: Sparkles, tiles });
      }
      for (const item of items) {
        await playOne(item);
        await sleep(GAP);
      }
    } catch {
      /* best-effort: the bell still has every achievement */
    } finally {
      playing.current = false;
    }
  }, [playOne, setGold, t]);

  useEffect(() => {
    run();
    // A new achievement arriving while Home is open (the bell's poll).
    const off = onPopup((p) => {
      if (p?.type && CELEBRATION_TYPES.has(p.type)) setTimeout(run, 600);
    });
    const touch = () => { lastInteraction.current = Date.now(); };
    window.addEventListener("wheel", touch, { passive: true });
    window.addEventListener("touchmove", touch, { passive: true });
    window.addEventListener("keydown", touch);
    return () => {
      off();
      clearTimeout(midnightTimer.current);
      window.removeEventListener("wheel", touch);
      window.removeEventListener("touchmove", touch);
      window.removeEventListener("keydown", touch);
    };
  }, [run]);

  const Icon = card?.icon ?? Award;
  return (
    <>
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-[75] h-full w-full" />
      <Text as="p" role="status" aria-live="polite" className="sr-only">{announce}</Text>
      {card && (
        <Box
          data-testid="achievement-celebration"
          aria-hidden
          className="pointer-events-none fixed inset-x-0 top-[clamp(3.5rem,12vh,6.5rem)] z-[76] flex justify-center px-4"
        >
          <Box
            className={cn(
              "celebrate-card relative flex w-[min(23rem,100%)] items-center gap-3 rounded-2xl bg-white/95 p-3.5 pe-5 backdrop-blur",
              card.phase === "in" && "celebrate-card-in",
              card.phase === "fold" && "celebrate-card-fold",
              card.phase === "out" && "celebrate-card-out",
            )}
          >
            <Box className="celebrate-medal flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white">
              <Icon className="h-6 w-6" aria-hidden />
            </Box>
            <Box className="min-w-0">
              <Text as="span" className="block font-mono text-[10.5px] font-bold uppercase tracking-[0.18em] text-[color:var(--celebrate-gold-ink)]">
                {t("eyebrow")}
              </Text>
              <Text as="span" className="mt-0.5 block truncate text-[14.5px] font-semibold leading-snug text-ink">{card.title}</Text>
              {card.body && <Text as="span" className="mt-0.5 block truncate text-[12px] text-text-2">{card.body}</Text>}
            </Box>
          </Box>
        </Box>
      )}
    </>
  );
}
