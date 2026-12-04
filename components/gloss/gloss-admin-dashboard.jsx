"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import {
  Activity, AlertTriangle, ArrowRight, Award, Building2, CalendarCheck, CheckCircle2, Clock, FileText,
  Percent, Send, Sparkles, UserCheck, UserPlus, Users,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { adminNav } from "@/lib/nav-config";
import { flattenSections, itemAllowed } from "@/lib/permissions";
import { fetchActionRequired, fetchAdminDashboard, fetchRecentActivity } from "@/services/api/admin/admin-api";
import { fetchMyProfile } from "@/services/api/profile-api";
import { AdminDashboardAiInsights } from "@/components/admin/dashboard-ai-insights";
import { EngagementVsLearning } from "@/components/shared/engagement-vs-learning";
import { Checklist, HeroArt } from "@/components/gloss/gloss-parts";
import { AccentTile, BigNumber, Donut, GradientBar, PageHero, Ring, Section } from "@/components/gloss/gloss-pro-parts";
import "@/components/gloss/gloss-pro-admin.css";

/**
 * Admin Dashboard in the Spectra Gloss finish: the /admintest preview (owner,
 * 2026-12-04). Same calls as the live dashboard (`GET /api/admin/dashboard`,
 * `/action-required`, `/activity`), no new figures.
 *
 * Which state shows is decided from the dashboard payload alone:
 *   FIRST LOGIN when `headline.totalLearners` is 0 OR `headline.assigned` is 0
 *   (nobody to teach, or nothing assigned yet); ESTABLISHED otherwise.
 */

/* ── helpers ─────────────────────────────────────────────────────────────── */

function isoDay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** A YYYY-MM-DD from a date string or Date, or null. Never String(object). */
function dayOf(v) {
  if (typeof v === "string") return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) return isoDay(v);
  return null;
}

/** Every date a session sits on: its schedule, its sittings and its day batches. */
function sessionDays(s) {
  const raw = [];
  for (const d of Array.isArray(s.schedule) ? s.schedule : []) raw.push(d?.date);
  for (const x of Array.isArray(s.sittings) ? s.sittings : []) {
    raw.push(x?.start_date, x?.end_date);
    if (Array.isArray(x?.dates)) raw.push(...x.dates);
  }
  for (const b of Array.isArray(s.batches) ? s.batches : []) raw.push(b?.date, b?.end_date);
  if (!raw.some(Boolean)) raw.push(s.date);
  return raw.map(dayOf).filter(Boolean);
}

/** Sessions with a sitting today or in the next 7 days, not cancelled or finished. */
function sessionsThisWeek(sessions) {
  const from = new Date();
  const to = new Date();
  to.setDate(to.getDate() + 7);
  const lo = isoDay(from);
  const hi = isoDay(to);
  return sessions.filter((s) => {
    if (s.status === "cancelled" || s.display_status === "cancelled" || s.display_status === "completed") return false;
    return sessionDays(s).some((d) => d >= lo && d <= hi);
  }).length;
}

function formatWhen(iso, locale) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString(locale, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

const ACTIVITY_ICON = { users: UserPlus, content: FileText, assign: Send, sessions: CalendarCheck, recognition: Award };

/* ── blocks ──────────────────────────────────────────────────────────────── */

const accentCls = (a) => `sgp-a-${a}`;
const ACTIVITY_ACCENT = { users: "violet", content: "blue", assign: "orange", sessions: "green", recognition: "amber" };

/** The heading that sits above a bento block: a coloured rule, the title, an optional link. */
function SecHead({ id, title, accent = "violet", href, label, delay = 0 }) {
  return (
    <Box className={cn("sgpa-sec-head sgp-in", accentCls(accent))} style={{ "--i": delay }}>
      <Text as="h2" id={id} className="sg-section-title sgpa-sec-title">{title}</Text>
      {href && <Link href={href} className="sg-link">{label} <ArrowRight className="sg-icon" aria-hidden /></Link>}
    </Box>
  );
}

function AttentionCard({ i, span, hero, accent, Icon, label, count, unit, href, linkLabel, empty, note, share }) {
  const unknown = count == null;
  const quiet = !unknown && !count;
  const tone = quiet ? "green" : accent;
  return (
    <Box className={cn("sgp-card edge sgp-lift sgp-in sgpa-attn", accentCls(tone), hero && "hero-card", span)} style={{ "--i": i }}>
      <Box className="sgpa-attn-top">
        <AccentTile icon={quiet ? CheckCircle2 : Icon} accent={tone} size={hero ? "lg" : "md"} />
        <Text as="h3" className="sgpa-attn-label">{label}</Text>
      </Box>
      <Box className="sgpa-attn-value">
        {unknown ? <Box as="span" className="sgp-big">—</Box> : <BigNumber value={count} />}
        <Text as="span" className="sgpa-attn-unit">{unit}</Text>
      </Box>
      {share != null && !unknown && (
        <GradientBar value={share.pct} accent={tone} size="lg" label={share.label} />
      )}
      {quiet && <Box as="span" className="sgpa-quiet-ok"><Sparkles aria-hidden />{empty}</Box>}
      {note && !quiet && <Text as="p" className="sgpa-attn-note line-clamp-2">{note}</Text>}
      {href && <Link href={href} className="sg-link">{linkLabel} <ArrowRight className="sg-icon" aria-hidden /></Link>}
    </Box>
  );
}

function KpiTile({ i, accent, Icon, label, value, suffix, sub, href, visual, extra, wide }) {
  const body = (
    <>
      <Box className="sgpa-kpi-top">
        <AccentTile icon={Icon} accent={accent} />
        {visual}
      </Box>
      {value == null ? <Box as="span" className="sgp-big">—</Box> : <BigNumber value={value} suffix={suffix} />}
      <Box as="span" className="sgpa-kpi-label">{label}</Box>
      <Text as="span" className="sgp-meta">{sub}</Text>
      {extra}
    </>
  );
  const cls = cn("sgp-card edge sgp-lift sgp-in sgpa-kpi", accentCls(accent), wide && "wide");
  return href ? (
    <Link href={href} className={cls} style={{ "--i": i }}>{body}</Link>
  ) : (
    <Box className={cls} style={{ "--i": i }}>{body}</Box>
  );
}

function BarRow({ name, pct, accent, valueNode, label }) {
  return (
    <Box as="li" className={cn("sgpa-row", accentCls(accent))}>
      <Text as="span" className="sgpa-row-name text-[length:inherit] text-[color:inherit]">{name}</Text>
      <GradientBar value={pct} accent={accent} label={label} />
      <Box as="span" className="sgpa-row-val">{valueNode}</Box>
    </Box>
  );
}

function Skeleton() {
  return (
    <Box className="sgp-page" role="status" aria-busy="true" aria-label="Loading your dashboard">
      <Box className="sg-skel sgpa-skel h-64" />
      <Box className="sgp-bento">
        <Box className="sg-skel sgpa-skel h-48 span-5" />
        <Box className="sg-skel sgpa-skel h-48 span-4" />
        <Box className="sg-skel sgpa-skel h-48 span-3" />
      </Box>
      <Box className="sgp-bento"><Box className="sg-skel sgpa-skel h-72 span-5" /><Box className="sg-skel sgpa-skel h-72 span-7" /></Box>
    </Box>
  );
}

/* ── first login ─────────────────────────────────────────────────────────── */

function FirstLogin({ learners, courses, assigned, completed, canOpen }) {
  const [orgName, setOrgName] = useState(null);

  useEffect(() => {
    let alive = true;
    fetchMyProfile()
      .then((p) => alive && setOrgName(p?.profile?.organization_name || null))
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const base = [
    { key: "learners", title: "Add learners", cta: "Add learners", desc: "Start with a few people or prepare a bulk upload.", done: learners > 0, to: "/admin/users" },
    { key: "course", title: "Choose and preview a course", cta: "Choose a course", desc: "See what learners will experience before you assign it.", done: courses > 0, to: "/admin/courses" },
    { key: "assign", title: "Review and assign", cta: "Review and assign", desc: "Confirm the audience, due date, and notifications.", done: assigned > 0, to: "/admin/assign-learning" },
    { key: "track", title: "Track completion", cta: "Track completion", desc: "See who has started, finished, or needs a reminder.", done: assigned > 0 && completed > 0, to: "/admin/reports" },
  ];
  // A step is a link only when the person can open its page; otherwise plain text.
  const steps = base.map((st) => ({ ...st, href: canOpen(st.to) ? st.to : undefined, plain: !canOpen(st.to) }));
  const nextStep = steps.find((st) => !st.done) ?? steps[steps.length - 1];
  const doneCount = steps.filter((st) => st.done).length;

  return (
    <Box className="sgp-page">
      <PageHero
        eyebrow="First-time setup"
        title={`Welcome to ${orgName ? `${orgName}’s` : "your"}`}
        emphasis="learning workspace"
        summary="Launch your first training. Start with a small pilot group before rolling out to everyone."
        stats={[{ value: `${doneCount} of ${steps.length}`, label: "Steps complete" }]}
        actions={nextStep.href ? (
          <Link href={nextStep.href} className="sg-btn hero-cta">
            {nextStep.cta} <ArrowRight className="sg-icon sg-arrow" aria-hidden />
          </Link>
        ) : null}
        sub="Review recipients and notifications before sending."
        aside={<Box className="sgpa-hero-art-wrap"><HeroArt /></Box>}
      />

      <Box className="sgpa-check">
        <Checklist title="Your rollout checklist" steps={steps} onAction={() => {}} />
      </Box>
    </Box>
  );
}

/* ── established ─────────────────────────────────────────────────────────── */

function Established({ data, actions, activity, sessions, canReports, locale, canOpen }) {
  const h = data.headline ?? {};
  const e = data.engagement ?? {};
  const breakdown = data.statusBreakdown ?? [];
  const depts = data.deptCompletion ?? [];
  const learners = h.totalLearners ?? 0;
  const assigned = h.assigned ?? 0;
  const overdue = h.overdue ?? 0;
  const completion = h.completionRate ?? 0;
  const total = breakdown.reduce((a, x) => a + x.value, 0);
  const STATUS = {
    Completed: { accent: "green", name: "Completed" },
    "In Progress": { accent: "blue", name: "In progress" },
    "Not Started": { accent: "violet", name: "Not started" },
    Failed: { accent: "red", name: "Failed" },
  };
  const deptAccent = (pct) => (pct >= 75 ? "green" : pct >= 50 ? "blue" : "amber");
  const actionLearners = actions == null ? null : [...new Map(actions.map((a) => [a.user_id ?? a.name, a.name])).values()];
  const actionNote = actionLearners && actionLearners.length
    ? actionLearners.slice(0, 2).join(", ") + (actionLearners.length > 2 ? ` and ${actionLearners.length - 2} more` : "")
    : null;
  const sessionCount = sessions == null ? null : sessionsThisWeek(sessions);
  const activePct = learners ? Math.round(((h.activeLearners ?? 0) / learners) * 100) : 0;
  const hp = e.hoursByPeriod;
  // Hours by window are cumulative (week within month within quarter within year): four labelled figures, each with its own bar.
  const hoursRows = hp ? [
    { key: "week", name: "This week", n: Number(hp.weekly) || 0 },
    { key: "month", name: "This month", n: Number(hp.monthly) || 0 },
    { key: "quarter", name: "This quarter", n: Number(hp.quarterly) || 0 },
    { key: "year", name: "This year", n: Number(hp.yearly) || 0 },
  ] : null;
  const hoursMax = hoursRows ? Math.max(1, ...hoursRows.map((r) => r.n)) : 1;

  return (
    <Box className="sgp-page">
      <PageHero
        eyebrow="Overview"
        title="Learning across"
        emphasis="your organization"
        summary={`${learners.toLocaleString()} ${learners === 1 ? "learner" : "learners"}, ${assigned.toLocaleString()} ${assigned === 1 ? "assignment" : "assignments"}, ${completion}% of learners complete.`}
        stats={[
          { value: learners.toLocaleString(), label: learners === 1 ? "Learner" : "Learners" },
          { value: assigned.toLocaleString(), label: assigned === 1 ? "Assignment" : "Assignments" },
          { value: `${completion}%`, label: "Complete" },
          { value: overdue.toLocaleString(), label: "Overdue" },
        ]}
        aside={(
          <Box className="sgpa-hero-ring">
            <Ring value={completion} size={168} stroke={14} accent="violet" tone="dark" label={`Completion rate ${completion} percent`}>
              <Box className="big"><Box as="b">{completion}%</Box><Box as="span">complete</Box></Box>
            </Ring>
            <Text as="p" className="cap">Of all learners across your organization</Text>
          </Box>
        )}
      />

      <Box as="section" aria-labelledby="sg-attn-t">
        <SecHead id="sg-attn-t" title="Needs your attention" accent="orange" delay={1} />
        <Box className="sgp-bento">
          <AttentionCard
            i={2} span="span-5" hero accent="red" Icon={AlertTriangle} label="Overdue assignments"
            count={overdue} unit={overdue === 1 ? "assignment" : "assignments"}
            share={{ pct: assigned ? Math.round((overdue / assigned) * 100) : 0, label: `Overdue: ${overdue} of ${assigned} assignments` }}
            href={canOpen("/admin/reports") ? "/admin/reports" : undefined} linkLabel="Open reports" empty="Nothing overdue. Nice work."
          />
          <AttentionCard
            i={3} span="span-4" accent="green" Icon={CalendarCheck} label="Sessions this week"
            count={sessionCount} unit={sessionCount === 1 ? "session" : "sessions"}
            href={canOpen("/admin/sessions") ? "/admin/sessions" : undefined} linkLabel="Open Live Sessions" empty="No live sessions in the next 7 days."
          />
          <AttentionCard
            i={4} span="span-3" accent="orange" Icon={UserCheck} label="Action required"
            count={actionLearners == null ? null : actionLearners.length} unit={actionLearners?.length === 1 ? "learner" : "learners"}
            note={actionNote}
            href={canOpen("/admin/reports") ? "/admin/reports" : undefined} linkLabel="Review progress" empty="Everyone is on track."
          />
        </Box>
      </Box>

      <Box as="section" aria-labelledby="sg-fig-t">
        <SecHead
          id="sg-fig-t" title="Key figures" accent="indigo" delay={4}
          href={canOpen("/admin/analytics") ? "/admin/analytics" : undefined} label="See full analytics"
        />
        <Box className="sgpa-kpis">
          <KpiTile i={5} accent="violet" Icon={Users} label="Learners" value={learners} sub="In your organization" href={canOpen("/admin/users") ? "/admin/users" : undefined} />
          <KpiTile
            i={6} accent="indigo" Icon={UserCheck} label="Active learners" value={h.activeLearners ?? 0}
            sub={learners ? `${activePct}% of learners` : "No learners yet"}
            visual={<Ring value={activePct} size={52} stroke={6} accent="indigo" label={`${activePct} percent of learners are active`} />}
          />
          <KpiTile i={7} accent="blue" Icon={Send} label="Assigned" value={assigned} sub="Assignments made" href={canOpen("/admin/assign-learning") ? "/admin/assign-learning" : undefined} />
          <KpiTile
            i={8} accent="green" Icon={Percent} label="Completion" value={completion} suffix="%" sub="Of all learners"
            visual={<Ring value={completion} size={52} stroke={6} accent="green" label={`Completion ${completion} percent`} />}
          />
          <KpiTile
            i={9} accent="amber" Icon={Clock} label="Learning hours" value={Math.round(e.totalHours ?? 0)} suffix=" h" sub={`${e.hoursThisMonth ?? 0} h this month`} wide
            extra={hoursRows ? (
              <Box as="ul" className="sgpa-hours">
                {hoursRows.map((r) => (
                  <Box as="li" key={r.key}>
                    <Text as="span" className="sgpa-hours-name">{r.name}</Text>
                    <GradientBar value={r.n} max={hoursMax} accent="amber" size="sm" label={`Learning hours ${r.name.toLowerCase()}: ${r.n} h`} />
                    <Text as="span" className="sgpa-hours-val">{r.n.toLocaleString()} h</Text>
                  </Box>
                ))}
              </Box>
            ) : null}
          />
        </Box>
      </Box>

      <Box className="sgp-bento">
        <Section
          id="sg-split" title="Learner status" accent="blue" icon={Users} delay={9} className="span-5"
          description="Counts people. Overdue counts assignments."
        >
          {total === 0 ? (
            <Text as="p" className="sgp-meta">No learner progress to show yet.</Text>
          ) : (
            <Donut
              size={176} stroke={20} centerValue={total.toLocaleString()} centerLabel={total === 1 ? "learner" : "learners"}
              label={breakdown.map((s) => `${(STATUS[s.status] ?? { name: s.status }).name} ${s.value}`).join(", ")}
              segments={breakdown.map((s) => ({ label: (STATUS[s.status] ?? { name: s.status }).name, value: s.value, accent: (STATUS[s.status] ?? { accent: "violet" }).accent }))}
            />
          )}
          <Box className={cn("sgpa-row sgpa-overdue-row", accentCls("red"))}>
            <Text as="span" className="sgpa-row-name text-[length:inherit] text-[color:inherit]">Overdue</Text>
            <GradientBar value={assigned ? Math.round((overdue / assigned) * 100) : 0} accent="red" label={`Overdue: ${overdue} of ${assigned} assignments`} />
            <Box as="span" className="sgpa-row-val"><b>{overdue}</b> of {assigned}</Box>
          </Box>
        </Section>

        <Section
          id="sg-dept" title="Department roll-up" accent="green" icon={Building2} delay={10} hero className="span-7"
          action={canOpen("/admin/departments") ? { href: "/admin/departments", label: "All departments" } : undefined}
        >
          {depts.length === 0 ? (
            <Text as="p" className="sgp-meta">No department data yet.</Text>
          ) : (
            <Box as="ul" className="sgpa-rows scroll">
              {depts.map((d) => (
                <BarRow
                  key={d.dept} name={d.dept} pct={d.pct} accent={deptAccent(d.pct)}
                  label={`${d.dept}: ${d.pct} percent complete`}
                  valueNode={<><b>{d.pct}%</b>{d.completed}/{d.total}</>}
                />
              ))}
            </Box>
          )}
        </Section>
      </Box>

      {canReports && (
        <Box className="sgp-card edge hero-card sgp-lift sgp-in sgp-a-violet sgpa-ai sgpa-reuse sg-reuse" style={{ "--i": 11 }}>
          <AdminDashboardAiInsights />
        </Box>
      )}

      <Box className="sgp-bento sgpa-pair">
        {canReports && (
          <Box className="sgp-card edge sgp-in sgp-a-blue sgpa-reuse sg-reuse span-12" style={{ "--i": 12 }}>
            <EngagementVsLearning scope="admin" />
          </Box>
        )}
        <Section id="sg-act" title="Recent activity" accent="orange" icon={Activity} delay={13} className="span-12 sgpa-activity">
          {activity == null ? (
            <Box className="space-y-2"><Box className="sg-skel h-12" /><Box className="sg-skel h-12" /><Box className="sg-skel h-12" /></Box>
          ) : activity.length === 0 ? (
            <Text as="p" className="sgp-meta">Changes made in your organization will show here.</Text>
          ) : (
            <Box as="ol" className="sgpa-timeline">
              {activity.map((a) => {
                const Icon = ACTIVITY_ICON[a.group] ?? CheckCircle2;
                const tone = ACTIVITY_ACCENT[a.group] ?? "violet";
                return (
                  <Box as="li" key={a.id} className={accentCls(tone)}>
                    <AccentTile icon={Icon} accent={tone} size="sm" />
                    <Box className="min-w-0">
                      <Text as="span" className="tl-title">{a.title}</Text>
                      <Text as="span" className="tl-meta">
                        {[a.detail, a.actor_name, formatWhen(a.created_at, locale)].filter(Boolean).join(" · ")}
                      </Text>
                    </Box>
                    <Text as="span" className="sgpa-chip">{a.group}</Text>
                  </Box>
                );
              })}
            </Box>
          )}
        </Section>
      </Box>
    </Box>
  );
}

/* ── page ────────────────────────────────────────────────────────────────── */

export function GlossAdminDashboard() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const locale = useLocale();
  const canReports = can("view_reports");
  const canSessions = can("manage_sessions");
  const navItems = flattenSections(adminNav.sections);
  /** A link is shown only when the nav item for that route is one this user may open. */
  const canOpen = (href) => {
    const item = navItems.find((it) => it.href === href);
    return item ? itemAllowed(user, item) : false;
  };
  const [data, setData] = useState(null);
  const [actions, setActions] = useState(null);
  const [activity, setActivity] = useState(null);
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    fetchAdminDashboard()
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e.message || "Could not load the dashboard."));
    fetchActionRequired()
      .then((d) => alive && setActions(d.items ?? []))
      .catch(() => alive && setActions([]));
    fetchRecentActivity({ limit: 8 })
      .then((d) => alive && setActivity(d.activity ?? []))
      .catch(() => alive && setActivity([]));
    if (canSessions) {
      apiClient("/api/admin/sessions")
        .then((d) => alive && setSessions(d.sessions ?? []))
        .catch(() => alive && setSessions(null));
    }
    return () => { alive = false; };
  }, [user, canSessions]);

  if (error) {
    return (
      <Box className="sg-panel pad sg-settle text-center" role="alert">
        <Text as="p" className="mb-3 text-[14px] text-[color:var(--sg-status-error)]">{error}</Text>
        <Box as="button" type="button" className="sg-btn secondary" onClick={() => window.location.reload()}>Try again</Box>
      </Box>
    );
  }
  if (!data) return <Skeleton />;

  const h = data.headline ?? {};
  const learners = h.totalLearners ?? 0;
  const assigned = h.assigned ?? data.stats?.totalAssigned ?? 0;
  const firstLogin = learners === 0 || assigned === 0;

  if (firstLogin) {
    const completed = breakdownCompleted(data);
    return <FirstLogin learners={learners} courses={data.stats?.totalCourses ?? 0} assigned={assigned} completed={completed} canOpen={canOpen} />;
  }
  return <Established data={data} actions={actions} activity={activity} sessions={canSessions ? sessions : null} canReports={canReports} locale={locale} canOpen={canOpen} />;
}

function breakdownCompleted(data) {
  const fromBreakdown = (data.statusBreakdown ?? []).find((s) => s.status === "Completed")?.value ?? 0;
  return Math.max(fromBreakdown, data.stats?.totalCompleted ?? 0);
}
