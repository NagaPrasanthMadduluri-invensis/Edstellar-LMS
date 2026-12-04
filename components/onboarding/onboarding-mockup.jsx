"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Bell, BookOpen, Check, ChevronDown, LogOut, Menu, Sparkles, Users, X } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { useAuth } from "@/hooks/use-auth";
import { apiClient } from "@/lib/api-client";
import { adminNav } from "@/lib/nav-config";
import { itemAllowed } from "@/lib/permissions";
import { PRODUCT_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

/**
 * The owner's onboarding mockup, built in its own styles (onboarding-mockup.css),
 * not the Gloss theme. Look, not do: every action is a link, and the checklist's
 * done-state is read from existing GET endpoints. Preview code.
 */

/** The Spectra diamond's seven hues; the colours live in the CSS (nth-child). */
const STRIP = [0, 1, 2, 3, 4, 5, 6];

/** The checklist rows and where each leads. Done-state is filled in from real data. */
const STEPS = [
  { key: "learners", title: "Add learners", desc: "Start with a few people or prepare a bulk upload.", href: "/onboarding/add-learners" },
  { key: "course", title: "Choose and preview a course", desc: "See what learners will experience before you assign it.", href: "/onboarding/preview-course" },
  { key: "assign", title: "Review and assign", desc: "Confirm the audience, due date, and notifications.", href: "/onboarding/review-assign" },
  { key: "track", title: "Track completion", desc: "See who has started, finished, or needs a reminder.", href: "/onboarding/track-completion" },
];

/** The admin nav as the sidebar draws it: grouped, permission filtered, Dashboard kept on this page. */
function useNavGroups(user) {
  const ok = (it) => itemAllowed(user, it);
  const mapHref = (it) => (it.href === "/admin/dashboard" ? "/onboarding" : it.href);
  const groups = [];
  let flat = [];
  const flush = () => { if (flat.length) { groups.push({ items: flat }); flat = []; } };
  adminNav.sections.forEach((section) => {
    if (section.link) {
      if (ok(section.link)) flat.push({ ...section.link, href: mapHref(section.link) });
      return;
    }
    const items = (section.items ?? []).filter(ok).map((it) => ({ ...it, href: mapHref(it) }));
    if (!items.length) return;
    if (section.label) { flush(); groups.push({ label: section.label, items }); } else flat.push(...items);
  });
  flush();
  return groups;
}

function NavLink({ item, sub, onNavigate }) {
  const Icon = item.icon;
  const active = item.href === "/onboarding";
  return (
    <Box as="li">
      <Link
        href={item.href}
        className={cn("om-nav-row", sub && "sub", active && "active")}
        aria-current={active ? "page" : undefined}
        onClick={onNavigate}
      >
        {Icon && <Icon className="om-ico" aria-hidden />}
        <Text as="span" className="text-[length:inherit] text-inherit">{item.title}</Text>
      </Link>
    </Box>
  );
}

function Sidebar({ open, onNavigate }) {
  const { user, logout } = useAuth();
  const groups = useNavGroups(user);
  const [closed, setClosed] = useState({});
  return (
    <Box as="aside" className="om-sidebar" data-open={open ? "true" : "false"} aria-label="Main navigation">
      <Box className="om-brand">
        <Box className="om-brand-tile">
          <Image src="/brand/spectra-logo.png" alt="" width={34} height={34} className="object-contain" priority />
        </Box>
        <Box className="min-w-0">
          <Box as="b">{PRODUCT_NAME}</Box>
          <Box as="span">By Edstellar</Box>
        </Box>
      </Box>
      <Box className="om-strip" aria-hidden>
        {STRIP.map((n) => <Box as="i" key={n} />)}
      </Box>

      <Box as="nav" className="om-nav-scroll" aria-label="Admin">
        {groups.map((g, gi) => {
          if (!g.label) {
            return (
              <Box as="ul" key={`flat-${gi}`} className={cn("om-nav", gi > 0 && "om-divided")}>
                {g.items.map((it) => <NavLink key={it.href} item={it} onNavigate={onNavigate} />)}
              </Box>
            );
          }
          const isOpen = !closed[g.label];
          const id = `om-nav-${gi}`;
          return (
            <Box key={g.label}>
              <Box
                as="button"
                type="button"
                className="om-nav-head"
                aria-expanded={isOpen}
                aria-controls={id}
                onClick={() => setClosed((c) => ({ ...c, [g.label]: !c[g.label] }))}
              >
                <Text as="span" className="text-[length:inherit] text-inherit">{g.label}</Text>
                <ChevronDown className={cn("om-ico om-chev", !isOpen && "shut")} aria-hidden />
              </Box>
              <Box as="ul" id={id} className="om-nav" hidden={!isOpen}>
                {g.items.map((it) => <NavLink key={it.href} sub item={it} onNavigate={onNavigate} />)}
              </Box>
            </Box>
          );
        })}
      </Box>

      <Box className="om-foot">
        <Box as="button" type="button" className="om-nav-row" onClick={logout}>
          <LogOut className="om-ico" aria-hidden />
          <Text as="span" className="text-[length:inherit] text-inherit">Sign Out</Text>
        </Box>
      </Box>
    </Box>
  );
}

function HeroArt() {
  return (
    <Box className="om-art" aria-hidden>
      <Box className="om-iso i1"><Box className="face" /><Box className="glyph"><Users /></Box></Box>
      <Box className="om-iso i2"><Box className="face" /><Box className="glyph"><BookOpen /></Box></Box>
      <Box className="om-iso i3"><Box className="face" /><Box className="glyph"><Box className="chk"><Check /></Box></Box></Box>
      <Sparkles className="om-spark s1" />
      <Sparkles className="om-spark s2" />
    </Box>
  );
}

export function OnboardingMockup() {
  const { user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [org, setOrg] = useState(null);
  const [dash, setDash] = useState(null);

  useEffect(() => {
    let alive = true;
    apiClient("/api/admin/organization").then((d) => alive && setOrg(d?.organization ?? null)).catch(() => {});
    apiClient("/api/admin/dashboard").then((d) => alive && setDash(d ?? null)).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const orgName = org?.name || null;
  const done = {
    learners: (dash?.headline?.totalLearners ?? 0) > 0,
    course: false, // a preview is never recorded
    assign: (dash?.headline?.assigned ?? 0) > 0,
    track: (dash?.stats?.totalCompleted ?? 0) > 0,
  };
  const doneCount = STEPS.filter((s) => done[s.key]).length;
  const nextKey = STEPS.find((s) => !done[s.key])?.key;
  const role = user?.role === "admin" ? "Organization Admin" : user?.roleLabel || "Admin";

  return (
    <Box className="om-root">
      <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
      {menuOpen && <Box className="om-scrim" aria-hidden onClick={() => setMenuOpen(false)} />}
      <Box className="om-main">
        <Box className="om-glow" aria-hidden />
        <Box as="header" className="om-top">
          <Box
            as="button"
            type="button"
            className="om-menu-btn"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X className="om-ico" /> : <Menu className="om-ico" />}
          </Box>
          <Text as="p" className="om-top-title">Admin Dashboard</Text>
          <Box className="om-top-actions">
            <Text as="span" className="om-lang">English</Text>
            <Box as="span" className="om-bell" title="Notifications" role="img" aria-label="Notifications"><Bell className="om-ico" /></Box>
            <Text as="span" className="om-pill">{role}</Text>
            <Text as="span" className="om-avatar" title={user?.name}>{user?.initials || ""}</Text>
          </Box>
        </Box>

        <Box as="main" className="om-content">
          <Text as="p" className="om-eyebrow">First-time setup</Text>
          <Text as="h1" className="om-h1">
            Welcome to {orgName ? `${orgName}’s` : "your"} learning workspace
          </Text>

          <Box as="section" className="om-banner" aria-labelledby="om-banner-t">
            <Box className="om-banner-copy">
              <Text as="h2" id="om-banner-t" className="om-banner-title">Launch your first training</Text>
              <Text as="p" className="om-banner-sum">Start with a small pilot group before rolling out to everyone.</Text>
              <Link href="/onboarding/add-learners" className="om-cta">
                Add learners <ArrowRight className="om-ico" aria-hidden />
              </Link>
              <Text as="p" className="om-banner-sub">Review recipients and notifications before sending.</Text>
            </Box>
            <HeroArt />
          </Box>

          <Box as="section" className="om-card" aria-labelledby="om-check-t">
            <Box className="om-card-head">
              <Text as="h2" id="om-check-t" className="om-card-title">Your rollout checklist</Text>
              <Text as="span" className="om-count" aria-live="polite">{doneCount} of {STEPS.length} complete</Text>
            </Box>
            <Box as="ol" className="om-steps">
              {STEPS.map((s, i) => {
                const isDone = done[s.key];
                const isNext = s.key === nextKey;
                return (
                  <Box as="li" key={s.key} className={cn("om-step", isNext && "next", isDone && "is-done")}>
                    <Link href={s.href} className="om-step-link" aria-label={`${s.title}${isDone ? " (complete)" : ""}`} />
                    <Box className="om-num" aria-hidden>{isDone ? <Check className="om-ico" /> : i + 1}</Box>
                    <Box className="min-w-0">
                      <Text as="h3" className="om-step-title">{s.title}</Text>
                      <Text as="p" className="om-step-desc">{s.desc}</Text>
                    </Box>
                    {isNext && <Text as="span" className="om-next">Up next</Text>}
                  </Box>
                );
              })}
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}
