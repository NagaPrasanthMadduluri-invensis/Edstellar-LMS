"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, Menu, X } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { AuthProvider } from "@/providers/auth-provider";
import { useAuth } from "@/hooks/use-auth";
import { useUnreadMessages } from "@/hooks/use-unread-messages";
import { adminNav, learnerNav } from "@/lib/nav-config";
import { itemAllowed } from "@/lib/permissions";
import { useNavLabel } from "@/lib/nav-i18n";
import { PRODUCT_NAME } from "@/lib/brand";
import { NotificationBell } from "@/components/layout/notification-bell";
import { SupportSessionBanner } from "@/components/layout/support-session-banner";
import { LanguageMenu } from "@/components/layout/language-menu";
import { MyProfileDialog } from "@/components/shared/my-profile-dialog";
import { EngagementTracker } from "@/components/shared/engagement-tracker";
import { cn } from "@/lib/utils";

/**
 * The Spectra Gloss shell for the /test and /admintest previews (style guide §4
 * sidebar, §5 top bar; owner's mockup 2026-12-03). One shell, two portals: the
 * layout passes a `portal` ("learner" or "admin"), which picks the nav, the
 * permission filter, the "Home" row and the title. Both read the same nav
 * config and `itemAllowed` filter as the real sidebars; only the finish differs.
 *
 * Motion: the lit active row is one element that SLIDES to the row under the
 * pointer or keyboard focus and back to the current page on leave; sections
 * open with the guide's grid-rows expand; the top bar turns opaque once the
 * page scrolls. All of it is transform/opacity at 120–180 ms and stops under
 * reduced motion (gloss.css).
 */

/** The Spectra diamond's colours, for the strip under the brand (mockup). */
const SPECTRUM = ["#7c3aed", "#4f46e5", "#2563eb", "#059669", "#d97706", "#ea580c", "#dc2626"];

/**
 * Per portal: the nav it renders, which row is "Home" (the real route it
 * stands in for) and where that row points in the preview, the top-bar title
 * and the role pill. Plain data, so a Server Component layout passes only a
 * string across the client boundary.
 */
const PORTALS = {
  learner: {
    sections: learnerNav.sections,
    homeReal: "/dashboard",
    homePreview: "/test",
    title: "Home",
    // Real route -> its preview route (rows that point at a preview page), and the
    // top-bar title per preview route.
    previews: { "/dashboard": "/test", "/my-courses": "/testcourses" },
    titles: { "/test": "Home", "/testcourses": "My courses" },
    roleLabel: (user) =>
      (user?.permissions ?? []).includes("view_team_learning") ? "Manager" : (user?.roleLabel || "Learner"),
  },
  admin: {
    sections: adminNav.sections,
    homeReal: "/admin/dashboard",
    homePreview: "/admintest",
    title: "Admin Dashboard",
    previews: { "/admin/dashboard": "/admintest" },
    titles: {
      "/admintest": "Admin Dashboard",
      "/onboarding/add-learners": "Add learners",
      "/onboarding/preview-course": "Preview a course",
      "/onboarding/review-assign": "Review and assign",
      "/onboarding/track-completion": "Track completion",
    },
    // Other preview routes that keep the Dashboard row lit (the /onboarding step pages).
    alsoActive: { "/admin/dashboard": "/onboarding/" },
    roleLabel: (user) => (user?.role === "admin" ? "Organization Admin" : (user?.roleLabel || "Admin")),
  },
};

/** Where a nav row points: its preview page when it has one, else its real route. */
const previewHref = (portal, href) => portal.previews?.[href] ?? href;

/** The top-bar title for this page (falls back to the portal's own). */
const titleFor = (portal, pathname) => portal.titles?.[pathname] ?? portal.title;

function isActive(pathname, href, portal) {
  const target = previewHref(portal, href);
  if (target !== href) {
    const also = portal.alsoActive?.[href];
    return pathname === target || pathname.startsWith(`${target}/`) || (also ? pathname.startsWith(also) : false);
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavRow({ item, sub, portal, pathname, unread, onPoint, onNavigate }) {
  const Icon = item.icon;
  const active = isActive(pathname, item.href, portal);
  const badge = item.badge === "messages" && unread > 0 ? unread : null;
  return (
    <Box as="li">
      <Link
        href={previewHref(portal, item.href)}
        className={cn("sg-nav-row", sub && "sub")}
        aria-current={active ? "page" : undefined}
        data-active={active ? "true" : undefined}
        onMouseEnter={onPoint}
        onFocus={onPoint}
        onClick={onNavigate}
      >
        {Icon && <Icon className="sg-icon" aria-hidden />}
        <Text as="span" className="truncate text-[length:inherit] text-inherit">{item.title}</Text>
        {badge != null && <Text as="span" className="sg-nav-badge">{badge > 99 ? "99+" : badge}</Text>}
      </Link>
    </Box>
  );
}

function GlossSidebar({ open, onNavigate, portal }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const unread = useUnreadMessages();
  const label = useNavLabel();
  const scrollRef = useRef(null);
  const glowRef = useRef(null);
  const [closed, setClosed] = useState({});

  const allowed = (it) => itemAllowed(user, it);
  const sections = portal.sections;

  /** Move the single glow onto `el` (or the current page's row). */
  const placeGlow = useCallback((el) => {
    const box = scrollRef.current;
    const glow = glowRef.current;
    if (!box || !glow) return;
    const target = el ?? box.querySelector('[data-active="true"]');
    if (!target || target.offsetParent === null || target.getBoundingClientRect().height < 4) {
      glow.style.opacity = "0";
      return;
    }
    const top = target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    glow.style.opacity = "1";
    glow.style.transform = `translateY(${top}px)`;
    glow.style.height = `${target.offsetHeight}px`;
  }, []);

  useLayoutEffect(() => { placeGlow(null); }, [placeGlow, pathname]);
  // After a section opens or closes, the rows have moved: follow them once the
  // expand transition has settled.
  useEffect(() => {
    const t = setTimeout(() => placeGlow(null), 200);
    return () => clearTimeout(t);
  }, [closed, open, placeGlow]);
  useEffect(() => {
    const onResize = () => placeGlow(null);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [placeGlow]);

  const point = (e) => placeGlow(e.currentTarget);
  const back = () => placeGlow(null);

  return (
    <Box as="aside" className="sg-sidebar" data-open={open ? "true" : "false"} aria-label="Main navigation">
      <Box className="sg-nav-streak" aria-hidden />
      <Box className="sg-brand">
        <Box className="sg-brand-tile">
          <Image src="/brand/spectra-logo.png" alt="" width={34} height={34} className="object-contain" priority />
        </Box>
        <Box className="min-w-0">
          <Box as="b">{PRODUCT_NAME}</Box>
          <Box as="span">By Edstellar</Box>
        </Box>
      </Box>
      <Box className="sg-spectrum" aria-hidden>
        {SPECTRUM.map((c) => (
          <Box as="i" key={c} style={{ background: c, color: c }} />
        ))}
      </Box>

      <Box as="nav" ref={scrollRef} className="sg-sidebar-scroll" onMouseLeave={back} onBlur={back}>
        <Box ref={glowRef} className="sg-nav-glow" aria-hidden />
        <Box as="ul" className="sg-nav">
          {sections.map((section, si) => {
            if (section.link) {
              if (!allowed(section.link)) return null;
              return (
                <NavRow
                  key={section.link.href}
                  item={{ ...section.link, title: label(section.link.title) }}
                  portal={portal} pathname={pathname}
                  unread={unread}
                  onPoint={point}
                  onNavigate={onNavigate}
                />
              );
            }
            const items = (section.items ?? []).filter(allowed);
            if (!items.length) return null;
            if (!section.label) {
              return items.map((it) => (
                <NavRow key={it.href} item={{ ...it, title: label(it.title) }} portal={portal} pathname={pathname} unread={unread} onPoint={point} onNavigate={onNavigate} />
              ));
            }
            const isOpen = !closed[si];
            const id = `sg-nav-${si}`;
            return (
              <Box as="li" key={section.label}>
                <Box
                  as="button"
                  type="button"
                  className="sg-nav-head"
                  aria-expanded={isOpen}
                  aria-controls={id}
                  onClick={() => setClosed((c) => ({ ...c, [si]: !c[si] }))}
                >
                  <Text as="span" className="text-[length:inherit] text-inherit">{label(section.label)}</Text>
                  <ChevronDown className="sg-icon" aria-hidden />
                </Box>
                <Box id={id} className="sg-nav-panel" data-open={isOpen ? "true" : "false"}>
                  <Box as="ul" className="sg-nav" inert={!isOpen}>
                    {items.map((it) => (
                      <NavRow key={it.href} sub item={{ ...it, title: label(it.title) }} portal={portal} pathname={pathname} unread={unread} onPoint={point} onNavigate={onNavigate} />
                    ))}
                  </Box>
                </Box>
              </Box>
            );
          })}
        </Box>
      </Box>

      <Box className="sg-sidebar-foot">
        <Box as="button" type="button" className="sg-signout" onClick={logout}>
          <LogOut className="sg-icon" aria-hidden />
          <Text as="span" className="text-[length:inherit] text-inherit">{label("Sign Out")}</Text>
        </Box>
      </Box>
    </Box>
  );
}

function GlossTopBar({ scrolled, onMenu, menuOpen, portal }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const [profileOpen, setProfileOpen] = useState(false);
  const role = portal.roleLabel(user);
  return (
    <Box as="header" className={cn("sg-topbar", scrolled && "scrolled")}>
      <Box
        as="button"
        type="button"
        className="sg-menu-btn"
        aria-label={menuOpen ? "Close menu" : "Open menu"}
        aria-expanded={menuOpen}
        onClick={onMenu}
      >
        {menuOpen ? <X className="sg-icon" /> : <Menu className="sg-icon" />}
      </Box>
      <Text as="h1" className="sg-topbar-title">{titleFor(portal, pathname)}</Text>
      <Box className="sg-topbar-actions">
        {!user?.impersonation && <Box className="sg-pill-control sg-lang"><LanguageMenu /></Box>}
        <Box className="sg-bell-wrap nudge"><NotificationBell /></Box>
        <Text as="span" className="sg-role-pill">{role}</Text>
        <Box
          as="button"
          type="button"
          className="sg-avatar"
          aria-label={user?.name ? `${user.name}: my profile` : "My profile"}
          title={user?.name}
          onClick={() => setProfileOpen(true)}
        >
          {user?.avatar
            ? <Image src={user.avatar} alt="" width={38} height={38} unoptimized />
            : (user?.initials || "")}
        </Box>
      </Box>
      <MyProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    </Box>
  );
}

export function GlossShell({ user, portal: portalKey = "learner", children }) {
  const portal = PORTALS[portalKey] ?? PORTALS.learner;
  const mainRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const el = mainRef.current;
    if (!el) return undefined;
    const onScroll = () => setScrolled(el.scrollTop > 8);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <AuthProvider initialUser={user}>
      <EngagementTracker />
      <Box className="sg-shell" data-spectra-finish="gloss">
        <GlossSidebar portal={portal} open={menuOpen} onNavigate={() => setMenuOpen(false)} />
        {menuOpen && <Box className="sg-scrim lg:hidden" aria-hidden onClick={() => setMenuOpen(false)} />}
        <Box ref={mainRef} className="sg-main">
          <Box className="sg-canvas-glow" aria-hidden />
          {/* One sticky wrapper: a support session's banner and the top bar stay together, so the menu button is never covered. */}
          <Box className="sg-sticky-head">
            <SupportSessionBanner session={user?.impersonation} />
            <GlossTopBar portal={portal} scrolled={scrolled} menuOpen={menuOpen} onMenu={() => setMenuOpen((o) => !o)} />
          </Box>
          <Box as="main" className="sg-content">{children}</Box>
        </Box>
      </Box>
    </AuthProvider>
  );
}
