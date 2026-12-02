import {
  Award, BarChart3, Bell, BookOpen, Bookmark, Building2, Calendar, CalendarCheck, CalendarDays, ClipboardList, Clock, CloudUpload, CreditCard, ExternalLink, FileBarChart, Gift, GraduationCap, HeadphonesIcon, Hourglass, Inbox, KeyRound, Layers, Layers3, LayoutDashboard, LayoutGrid, Library, LibraryBig, LineChart, List, LogOut, LucideGitGraph, Mail, Map, Megaphone, MessageCircle, MessageSquare, Navigation, Package, PenTool, Plug, Play, Receipt, RefreshCcw, RotateCcw, Route, ScrollText, Send, Settings, ShieldAlert, ShieldCheck, Sparkles, SquareCheck, Star, Ticket, TrendingUp, Trophy, User, UserCheck, UserPlus, Users, Users2, Wallet,
} from "lucide-react";

/* ── Learner Navigation ── */

/**
 * Built to match the reference HTML's learner sidebar row for row. Same
 * ordered shape as `adminNav.sections` below — read its docblock for the
 * three kinds of row ({ items } / { label, items } / { link }).
 *
 * Left out on purpose, with every route still answering:
 * - My Achievements and Learning Hours are not in the reference nav. Both
 *   pages keep an entry point from inside the product — the dashboard links
 *   to /achievements and My Sessions links to /learning-hours.
 * - Learning Community has no page or endpoint here; a link to nothing is the
 *   screen-that-lies failure (§5.2.1).
 * - Change Password moved out of the footer: it is already in the top bar's
 *   account menu, for every portal.
 */
export const learnerNav = {
  sections: [
    {
      items: [
        { title: "Home", icon: LayoutGrid, href: "/dashboard" },
      ],
    },
    {
      label: "My Learning",
      items: [
        { title: "My Courses",        icon: Layers,     href: "/my-courses"        },
        // A path is an ORDER somebody chose (§10.11), so it is its own module
        // rather than five more cards among the courses.
        { title: "My Learning Paths", icon: TrendingUp, href: "/learning-paths"    },
        // A learner cannot move a session's progress themselves, so sessions
        // never behaved like the course rows beside them.
        { title: "My Sessions",       icon: Calendar,   href: "/my-sessions"       },
        { title: "Training Calendar", icon: Calendar,   href: "/training-calendar" },
      ],
    },
    { link: { title: "My Progress", href: "/progress", icon: LineChart } },
    { link: { title: "AI Insights", href: "/ai-insights", icon: Sparkles } },
    {
      label: "Recognition",
      items: [
        { title: "My Achievements", icon: Trophy,     href: "/achievements"   },
        { title: "Leaderboard",     icon: TrendingUp, href: "/leaderboard"    },
        { title: "Certificates",    icon: Award,      href: "/certifications" },
      ],
    },
    // Browsing, not "my learning": nothing in it is theirs until they press
    // the button, and then it appears in My Courses or My Sessions.
    { link: { title: "Course Catalogue", href: "/catalogue", icon: LibraryBig } },
    // What somebody has been ASKED — neither coursework nor something won.
    { link: { title: "Surveys & Feedback", href: "/surveys", icon: ClipboardList } },
    // The Learning Community — open to every learner; the module is gated by the
    // org's community_enabled flag, enforced by the API (the page shows a
    // turned-off state if disabled).
    { link: { title: "Learning Community", href: "/community", icon: MessageSquare } },
    // Direct messages with the people you learn alongside — opened by the
    // dashboard "Say hi" and this entry. Open to every learner (messaging a
    // colleague is not an org-granted capability).
    { link: { title: "Messages", href: "/messages", icon: MessageCircle, badge: "messages" } },
    // Data rights under PDPA: what is held, a copy, and correction or deletion
    // requests. Open to every learner; nobody grants their own privacy.
    { link: { title: "My Data", href: "/my-data", icon: ShieldCheck } },
    /**
     * The manager's extra module (`specs/rbac.md` decision 2). Gated on the
     * permission, so a plain learner never sees it — the reference likewise
     * shows MY TEAM only to somebody with reports.
     */
    { link: { title: "My Team", href: "/team-learning", permission: "view_team_learning", icon: Users2 } },
  ],
  footer: [
    { title: "Sign Out", icon: LogOut, href: "/logout" },
  ],
};



/* ── Admin Navigation ── */

/**
 * Every item carries the permission its page actually needs
 * (`specs/rbac.md` §3.9).
 *
 * This matters now in a way it did not before. The admin portal used to be
 * all-or-nothing: `@Roles('admin')` and nothing finer, so every admin saw
 * every item and every item worked. Since the guards went onto the routes, an
 * organization can define a restricted admin-portal role — a coordinator who
 * only reads reports, an auditor who only sees certificates — and an ungated
 * sidebar would offer that person eleven links, nine of which answer 403.
 *
 * `useVisibleItems` in `sidebar-nav.jsx` does the filtering, against the
 * `permissions[]` claim in the signed token. It is a NAVIGATION aid, not the
 * boundary: the API refuses the request regardless, which is why an item is
 * hidden rather than disabled. A full admin holds the whole catalogue and so
 * sees exactly what they saw before.
 *
 * `anyPermission` (optional) lists the OTHER permissions whose holders also
 * need the page: a role that may only change session rosters still has to open
 * Live Sessions to do it. Either is enough (`itemAllowed` in
 * `lib/permissions.js`). It only ever ADDS people; nobody who saw an item
 * before loses it.
 *
 * The same list feeds the "Admin" group in the learner and trainer sidebars:
 * a Learner, Manager or Trainer role given an admin permission in the
 * Permission Matrix gets those modules too (`adminToolsFor`).
 *
 * Each item names the permission of its OWN page, not the most permissive
 * thing on it. `/admin/roles` is gated on `manage_roles` rather than being
 * shown to anyone who may read roles, because the screen is a permission
 * editor — offering it to someone whose every Save answers 403 is worse than
 * not offering it.
 *
 * ── Shape: an ORDERED list, because the reference sidebar is one ──
 *
 * The reference HTML (`spectra-lms - updated with feedback`) interleaves
 * three kinds of row, and their order is the design:
 *
 *   { items }          no heading — Dashboard, Analytics, Reports
 *   { label, items }   a COLLAPSIBLE heading over its links, closed by default
 *   { link }           a heading that IS the link, with nothing under it
 *
 * A heading over a single page would be a label repeating the page, so the
 * reference makes those one-page modules a link in heading type instead —
 * Survey / Feedback and Edstellar Services here.
 *
 * Four reference entries are deliberately absent: AI Insights, Learning
 * Community, and the System group's Notifications and Audit Log. None has a
 * page or an endpoint in this product, and a link to nothing is the
 * screen-that-lies failure (§5.2.1) — add each back in the change that builds
 * its page.
 */
export const adminNav = {
  sections: [
    {
      // Analytics and Reports sit at the TOP, beside Dashboard. The three are
      // one story — what is true now, how it got here, and the evidence — and
      // an admin moves between them constantly.
      items: [
        { title: "Dashboard", icon: LayoutGrid, href: "/admin/dashboard", permission: "view_dashboard" },
        { title: "Analytics", icon: BarChart3,  href: "/admin/analytics", permission: "view_reports"   },
        { title: "Reports",   icon: List,       href: "/admin/reports",   permission: "view_reports"   },
        { title: "AI Insights", icon: Sparkles, href: "/admin/ai-insights", permission: "view_reports" },
        { title: "Skills", icon: GraduationCap, href: "/admin/skills", permission: "view_reports" },
      ],
    },
    {
      label: "User Management",
      items: [
        { title: "Manage Users",        icon: UserPlus,    href: "/admin/users", permission: "view_employees", anyPermission: ["manage_users", "edit_employees"] },
        { title: "Roles & Permissions", icon: SquareCheck, href: "/admin/roles", permission: "manage_roles"   },
        // Under People rather than its own group: every row names somebody
        // in this organization and their address, which is why it carries
        // `view_employees` rather than a permission of its own.
        { title: "Email Delivery",      icon: Mail,        href: "/admin/email", permission: "view_employees" },
      ],
    },
    {
      // What an admin BUILDS: the content itself, and the paths through it.
      label: "Course Management",
      items: [
        { title: "Course Library", icon: CloudUpload, href: "/admin/courses",  permission: "manage_courses" },
        { title: "Learning Paths", icon: TrendingUp,  href: "/admin/journeys", permission: "manage_courses", anyPermission: ["manage_journeys"] },
      ],
    },
    {
      // What an admin DELIVERS to people: who gets it, when it runs, who
      // turned up. Scheduling a session, assigning it and marking attendance
      // are one job, so they are one group.
      label: "Training Delivery",
      items: [
        { title: "Assign Learning",   icon: Send,     href: "/admin/assign-learning", permission: "assign_learning" },
        { title: "Live Sessions",     icon: Calendar, href: "/admin/sessions",        permission: "manage_sessions", anyPermission: ["complete_session", "manage_session_roster", "mark_attendance"] },
        { title: "Training Calendar", icon: Calendar, href: "/admin/calendar",        permission: "manage_sessions", anyPermission: ["complete_session", "manage_session_roster", "mark_attendance"] },
      ],
    },
    {
      // What a learner EARNS. Departments and Learning Hours were dropped from
      // the nav, not deleted: both routes still answer. The dashboard's
      // Department progress panel links to /admin/departments.
      label: "Recognition",
      items: [
        { title: "Certificates", icon: Award, href: "/admin/certificates", permission: "view_certificates", anyPermission: ["manage_certificates"] },
        { title: "Leaderboard",  icon: Award, href: "/admin/leaderboard",  permission: "view_reports"      },
      ],
    },
    // Which feedback form a course asks for is a column on `courses`, so the
    // page carries the same permission as the course editor.
    { link: { title: "Survey / Feedback", href: "/admin/surveys", permission: "manage_courses", icon: ClipboardList } },
    // Edstellar's own offering, not the org's content. `request_services`
    // gates it because this is the one module whose output leaves the tenant.
    { link: { title: "Edstellar Services", href: "/admin/services", permission: "request_services", icon: HeadphonesIcon } },
    // Activity Log sits at the BOTTOM, beside Edstellar Services, rather than up
    // top with Analytics/Reports. It is still the fourth of that story — what is
    // true now, how it got here, the evidence, and WHO DID IT — and keeps
    // `view_reports` (an activity log IS evidence; a dedicated permission would
    // cost a grant migration that signs every org out once, BACKEND_STRUCTURE
    // §10.24). It is a heading-link here, so it carries no icon, matching the
    // two links beside it.
    { link: { title: "Activity Log", href: "/admin/activity", permission: "view_reports", icon: ScrollText } },
    // Community moderation — gated on moderate_community, so only moderators see it.
    { link: { title: "Learning Community", href: "/admin/community", permission: "moderate_community", icon: MessageSquare } },
    // Referrals sit at the very bottom. The admin refers another company to
    // Edstellar and earns a tiered discount; `manage_referrals` gates it,
    // because opening a commercial conversation on the org's behalf is a
    // capability it may withhold (BACKEND_STRUCTURE §10.36).
    { link: { title: "Referrals", href: "/admin/referrals", permission: "manage_referrals", icon: Gift } },
    // xAPI receive (0090): connections that let LinkedIn Learning and other
    // tools send completions in. `manage_integrations`, because a connection
    // is a credential that writes into the organisation.
    { link: { title: "Integrations", href: "/admin/integrations", permission: "manage_integrations", icon: Plug } },
    // Correction and deletion requests name people in this organization, so it
    // carries `view_employees` like Email Delivery rather than a new permission.
    { link: { title: "Data requests", href: "/admin/data-requests", permission: "view_employees", icon: ShieldCheck } },
  ],
  footer: [
    // No permission: signing out is not a capability an org can withhold.
    { title: "Sign Out", icon: LogOut, href: "/logout" },
  ],
};

/* ── Trainer Navigation ── */

/**
 * The trainer portal — `specs/rbac.md` §3.6.1.
 *
 * Deliberately short. A trainer runs sessions; he is not an admin (decision 6)
 * and he is not a learner, so there is no course catalogue here, no reports, no
 * users, and no other trainer's sessions. Everything he needs hangs off one
 * session: its details, its participants, and their attendance.
 */
export const trainerNav = {
  main: [
    { title: "My Sessions",      icon: CalendarCheck,  href: "/trainer/sessions", permission: "view_own_sessions" },
    // The calendar is a second VIEW over the same read, not a second query —
    // so it carries the same permission. A trainer who can list their
    // sessions can see them on a grid; there is nothing extra to withhold.
    { title: "Training Calendar", icon: CalendarDays,  href: "/trainer/calendar", permission: "view_own_sessions" },
    { title: "Feedback",          icon: MessageSquare, href: "/trainer/feedback", permission: "view_own_sessions" },
  ],
  footer: [
    // Restored: change-password now lives at POST /api/auth/change-password,
    // reachable by any authenticated role, so this no longer 403s.
    { title: "Change Password", icon: KeyRound, href: "/trainer/change-password" },
    { title: "Logout",          icon: LogOut,   href: "/logout"                  },
  ],
};

/* ── Platform (super-admin) Navigation ── */

export const platformNav = {
  main: [
    { title: "Platform Overview", icon: LayoutDashboard, href: "/platform/dashboard" },
    { title: "Tenant Directory",  icon: Building2,       href: "/platform/tenants"   },
    { title: "Service Requests",  icon: Inbox,           href: "/platform/services"  },
    { title: "Seat Requests",     icon: UserPlus,        href: "/platform/seats"     },
    { title: "Access Control",    icon: ShieldCheck,     href: "/platform/access"    },
    // Cross-tenant, and it includes what each tenant's OWN admins did —
    // which is the half a tenant cannot audit for itself.
    { title: "Activity Log",      icon: ScrollText,      href: "/platform/activity"  },
    { title: "Referrals",         icon: Gift,            href: "/platform/referrals" },
    // Personal data breaches across every tenant, with the legal clocks.
    { title: "Security Incidents", icon: ShieldAlert,    href: "/platform/incidents" },
  ],
  footer: [
    { title: "Logout", icon: LogOut, href: "/logout" },
  ],
};
