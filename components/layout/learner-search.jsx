"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Award, BookOpen, CalendarDays, CornerDownLeft, FileText, Loader2, MessageSquare,
  Route, Search, User, X,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { learnerNav } from "@/lib/nav-config";
import { itemAllowed } from "@/lib/permissions";
import { useNavLabel } from "@/lib/nav-i18n";
import { useAuth } from "@/hooks/use-auth";
import { searchLearner } from "@/services/api/learner/learner-api";
import { CoverImage } from "@/components/shared/course-art";

/**
 * The learner's search (owner, 2026-12-08): one box in the top bar, just
 * before THEME, for everything a learner can open. Ctrl/Cmd+K or "/" opens it
 * from any learner page.
 *
 * Three sources, merged into one keyboard list:
 *   - pages: every learner page by its sidebar name, filtered locally;
 *   - the server (`GET /api/learner/search`), debounced, for courses to
 *     join, paths, sessions, community posts, colleagues and certificates.
 *
 * It is a combobox over a listbox (WAI-ARIA 1.2), so a screen reader hears
 * the active option as the arrow keys move.
 */

/** Lower-case and strip accents, so "resume" finds "Résumé". */
const fold = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Every learner page the signed-in person may open, flattened from the sidebar. */
function pagesFor(user) {
  const out = [];
  for (const section of learnerNav.sections) {
    if (section.link && itemAllowed(user, section.link)) out.push(section.link);
    for (const item of section.items ?? []) if (itemAllowed(user, item)) out.push(item);
  }
  return out;
}

export function CommandPalette({ open, onClose }) {
  const t = useTranslations("search");
  const navLabel = useNavLabel();
  const router = useRouter();
  const { user } = useAuth();
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  // Reset and focus each time it opens; give focus back when it closes.
  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    setQ("");
    setRemote(null);
    setActive(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      cancelAnimationFrame(id);
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [open]);

  // The server search: 220 ms after the last keystroke, the stale one aborted.
  useEffect(() => {
    const query = q.trim();
    if (!open || query.length < 2) {
      setRemote(null);
      setLoading(false);
      return undefined;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      searchLearner(query, { signal: ctrl.signal })
        .then((d) => { setRemote(d); setLoading(false); })
        .catch((e) => { if (e?.name !== "AbortError") { setRemote(null); setLoading(false); } });
    }, 220);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [q, open]);

  const pageLabel = useCallback(
    (item) => navLabel(item.title),
    [navLabel],
  );

  const groups = useMemo(() => {
    const needle = fold(q.trim());
    const pages = pagesFor(user)
      .map((p) => ({ key: `page:${p.href}`, label: pageLabel(p), href: p.href, Icon: p.icon ?? FileText }))
      .filter((p) => !needle || fold(p.label).includes(needle))
      .slice(0, needle ? 6 : 8);

    const r = remote ?? {};
    const courses = (r.courses ?? [])
      .map((c) => ({
        key: `course:${c.id}`,
        label: c.name,
        sub: c.assigned ? t("assigned") : t("joinable"),
        href: c.assigned ? `/my-courses/${c.id}` : "/catalogue",
        thumb: { thumbnailUrl: c.thumbnail_url, category: c.category, seed: c.id },
      }));
    const paths = (r.paths ?? []).map((p) => ({
      key: `path:${p.id}`, label: p.title, sub: p.completed ? t("completed") : null, href: "/learning-paths", Icon: Route,
    }));
    const sessions = (r.sessions ?? []).map((s) => ({
      key: `session:${s.id}`, label: s.title, sub: s.date ?? null, href: "/my-sessions", Icon: CalendarDays,
    }));
    const posts = (r.posts ?? []).map((p) => ({
      key: `post:${p.id}`, label: p.text, sub: p.author ? t("postBy", { name: p.author }) : null, href: "/community", Icon: MessageSquare,
    }));
    const people = (r.people ?? []).map((p) => ({
      key: `person:${p.id}`, label: p.name, sub: [p.department, t("message")].filter(Boolean).join(" · "), href: `/messages?with=${p.id}`, Icon: User, avatar: p.avatar,
    }));
    const certificates = (r.certificates ?? []).map((c) => ({
      key: `cert:${c.id ?? c.code}`, label: c.name ?? c.code, sub: t("certificateCode", { code: c.code }), href: "/certifications", Icon: Award,
    }));

    return [
      { id: "courses", items: courses },
      { id: "paths", items: paths },
      { id: "sessions", items: sessions },
      { id: "people", items: people },
      { id: "posts", items: posts },
      { id: "certificates", items: certificates },
      { id: "pages", items: pages },
    ].filter((g) => g.items.length > 0);
  }, [q, remote, user, pageLabel, t]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => { setActive(0); }, [q, remote]);

  // Keep the active option in view.
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = useCallback((item) => {
    if (!item) return;
    onClose();
    router.push(item.href);
  }, [onClose, router]);

  const onKeyDown = (e) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => Math.min(flat.length - 1, i + 1)); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); return; }
    if (e.key === "Home") { e.preventDefault(); setActive(0); return; }
    if (e.key === "End") { e.preventDefault(); setActive(Math.max(0, flat.length - 1)); return; }
    if (e.key === "Enter") { e.preventDefault(); go(flat[active]); }
    // Keep Tab inside the dialog: the input and the close button are its only stops.
    if (e.key === "Tab") {
      const nodes = e.currentTarget.querySelectorAll("input, button");
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };

  if (!open || !mounted) return null;

  const query = q.trim();
  let index = -1;

  return createPortal(
    <Box className="fixed inset-0 z-[80] flex items-start justify-center p-3 pt-[8vh] sm:p-6 sm:pt-[12vh]">
      <Box aria-hidden className="home-fade absolute inset-0 bg-navy-deep/60 backdrop-blur-sm" onClick={onClose} />
      <Box
        role="dialog"
        aria-modal="true"
        aria-label={t("title")}
        onKeyDown={onKeyDown}
        className="home-pop relative flex max-h-[min(36rem,calc(100dvh-4rem))] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-white/60 bg-white/95 shadow-[0_40px_80px_-30px_rgba(20,16,60,0.55)] backdrop-blur-xl"
      >
        <Box className="flex items-center gap-3 border-b border-line/70 px-4 py-3 sm:px-5">
          {loading ? (
            <Loader2 aria-hidden className="size-5 shrink-0 animate-spin text-accent-blue" />
          ) : (
            <Search aria-hidden className="size-5 shrink-0 text-accent-blue" />
          )}
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls={listId}
            aria-activedescendant={flat[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            aria-label={t("title")}
            placeholder={t("placeholder")}
            maxLength={80}
            className="min-w-0 flex-1 bg-transparent py-1.5 text-[16px] text-ink outline-none placeholder:text-text-3"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-text-2 transition-colors hover:bg-surface-3 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent-blue"
          >
            <X className="size-4" />
          </button>
        </Box>

        <Box ref={listRef} id={listId} role="listbox" aria-label={t("title")} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
          {query.length > 0 && query.length < 2 && (
            <Text as="p" className="px-3 py-2 text-[12.5px] text-text-3">{t("typeMore")}</Text>
          )}
          {groups.map((g) => (
            <Box key={g.id} role="group" aria-label={t(`groups.${g.id}`)} className="mb-1">
              <Text as="p" className="px-3 pb-1 pt-2 font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-text-3">
                {t(`groups.${g.id}`)}
              </Text>
              {g.items.map((item) => {
                index += 1;
                const i = index;
                const on = i === active;
                const Icon = item.Icon ?? BookOpen;
                return (
                  <Box
                    key={item.key}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={on}
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(item)}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 transition-colors",
                      on ? "bg-accent-tint" : "hover:bg-surface-2",
                    )}
                  >
                    {item.thumb ? (
                      <Box className="relative h-10 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-3">
                        <CoverImage {...item.thumb} alt="" fill sizes="64px" className="object-cover" />
                      </Box>
                    ) : item.avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.avatar} alt="" className="size-10 shrink-0 rounded-full object-cover" loading="lazy" />
                    ) : (
                      <Box className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", on ? "bg-accent-blue text-white" : "bg-surface-3 text-text-2")}>
                        <Icon className="size-4" />
                      </Box>
                    )}
                    <Box className="min-w-0 flex-1">
                      <Text as="p" className="truncate text-[13.5px] font-semibold text-ink">{item.label}</Text>
                      {item.sub && <Text as="p" className="truncate text-[11.5px] text-text-2">{item.sub}</Text>}
                    </Box>
                    {on && <CornerDownLeft aria-hidden className="size-4 shrink-0 text-accent-blue rtl:-scale-x-100" />}
                  </Box>
                );
              })}
            </Box>
          ))}
          {query.length >= 2 && !loading && remote && flat.length === 0 && (
            <Text as="p" className="px-3 py-6 text-center text-[13px] text-text-2">{t("noResults", { q: query })}</Text>
          )}
        </Box>

        <Box className="hidden items-center gap-2 border-t border-line/70 bg-surface-2/70 px-5 py-2 sm:flex">
          <Text as="p" className="text-[11px] text-text-3">{t("hint")}</Text>
        </Box>
      </Box>
    </Box>,
    document.body,
  );
}

/**
 * The top bar's search field, learners only (the endpoint is learner-only).
 * A compact field on a wide screen, an icon on a phone; both open the same
 * dialog. Ctrl/Cmd+K anywhere, or "/" when not typing in a field.
 */
export function LearnerSearch() {
  const t = useTranslations("search");
  const [open, setOpen] = useState(false);
  const [shortcut, setShortcut] = useState("Ctrl K");

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) setShortcut("⌘ K");
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); return; }
      const el = e.target;
      const typing = el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("open")}
        aria-haspopup="dialog"
        data-testid="learner-search-trigger"
        className="flex size-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full bg-white/70 text-text-2 ring-1 ring-line/80 backdrop-blur transition hover:bg-white hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue md:h-9 md:w-64 md:justify-start md:px-3 lg:w-80"
      >
        <Search aria-hidden className="size-4 shrink-0 text-accent-blue" />
        <Text as="span" className="hidden min-w-0 flex-1 truncate text-start text-[12.5px] text-text-3 md:block">{t("placeholder")}</Text>
        <Text as="span" className="hidden shrink-0 rounded border border-line bg-surface-2 px-1.5 font-mono text-[10.5px] font-bold text-text-2 md:inline">{shortcut}</Text>
      </button>
      <CommandPalette open={open} onClose={close} />
    </>
  );
}
