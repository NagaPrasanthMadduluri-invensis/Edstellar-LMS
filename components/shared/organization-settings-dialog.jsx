"use client";

import { useDates } from "@/lib/use-dates";
import { useEffect, useState } from "react";
import {
  AlertTriangle, BookOpen, Building2, CalendarCheck, CalendarClock,
  CheckCircle2, Globe, Lock, MessageSquare, Target, Trophy, Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LOCALES, LOCALE_NAMES } from "@/i18n/config";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import {
  fetchMyOrganization, updateMyOrganization,
} from "@/services/api/profile-api";
import { CONTRACT_STATE, PLANS, formatMoney } from "@/lib/tenant-account";
import {
  DEFAULT_LEADERBOARD_NAME_DISPLAY, LEADERBOARD_NAME_DISPLAYS,
} from "@/lib/leaderboard-privacy";
import { cn } from "@/lib/utils";
import { indiaParts } from "@/lib/dates";

/**
 * Organization settings, as the TENANT's admin sees them.
 *
 * Two halves, and keeping them visibly apart is the whole design:
 *
 *   * **Yours to change** — name, industry, region. Three fields, behind
 *     `manage_organization`.
 *   * **Your account with Edstellar** — plan, contract dates, contract value,
 *     seat limit. Read-only here and written only by a platform admin. They
 *     are SHOWN rather than hidden because the customer signed the contract
 *     and is entitled to see its terms without asking; they are locked
 *     because a tenant editing its own contract, or raising its own seat cap,
 *     would make the renewal warnings and the seat enforcement decorative.
 *
 * Rendering the second group as disabled inputs would have been the obvious
 * move and the wrong one — a greyed input reads as "temporarily unavailable",
 * not "not yours". They are facts with a padlock and a sentence saying who to
 * ask.
 *
 * `manage_organization` is checked before the form is offered, so an admin
 * whose role lacks it gets the read view rather than a Save that 403s
 * (§10.3.1.2).
 */
/** A stored date (YYYY-MM-DD) reads in the reader's locale; anything else stays as sent. */
function dateOnly(value, dates) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) return value;
  return dates.day(value);
}

/** The stored value picks the label; anything unknown reads as the default. */
function nameDisplayKey(value) {
  return LEADERBOARD_NAME_DISPLAYS.some((d) => d.value === value)
    ? value
    : LEADERBOARD_NAME_DISPLAYS[0].value;
}

export function OrganizationSettingsDialog({ open, onOpenChange }) {
  const t = useTranslations("adminOrg.org");
  const { user } = useAuth();
  const [org, setOrg] = useState(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(null);

  const canEdit = (user?.permissions ?? []).includes("manage_organization");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setError(null);
    fetchMyOrganization()
      .then((d) => alive && setOrg(d.organization))
      .catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [open]);

  useEffect(() => { if (!open) setEditing(false); }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 sm:max-w-2xl">
        <DialogHeader className="px-5 pt-5">
          <DialogTitle>{t("title")}</DialogTitle>
        </DialogHeader>

        {error && (
          <Box className="mx-5 border border-danger/30 bg-danger/10 px-3 py-2">
            <Text as="p" className="text-[12.5px] text-danger">{error}</Text>
          </Box>
        )}

        {!org && !error ? (
          <Box className="space-y-3 px-5 pb-5">
            <Skeleton className="h-[72px] w-full" />
            <Skeleton className="h-[220px] w-full" />
          </Box>
        ) : org ? (
          <>
            <Box className="surface-dark flex items-center gap-3.5 px-5 py-4">
              <Box className="flex size-12 shrink-0 items-center justify-center border border-white/25 bg-white/10">
                <Building2 className="size-5 text-white" />
              </Box>
              <Box className="min-w-0">
                <Text as="p" className="truncate text-[16px] font-bold text-white">
                  {org.name}
                </Text>
                <Text as="p" className="mt-0.5 font-mono text-[11px] text-accent-soft">
                  {org.slug}
                </Text>
              </Box>
            </Box>

            {editing ? (
              <OrgForm
                org={org}
                onCancel={() => setEditing(false)}
                onSaved={(next) => { setOrg(next); setEditing(false); }}
              />
            ) : (
              <OrgView
                org={org}
                canEdit={canEdit}
                onEdit={() => setEditing(true)}
              />
            )}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/* ── Read ────────────────────────────────────────────────────────────────── */

function OrgView({ org: o, canEdit, onEdit }) {
  const t = useTranslations("adminOrg.org");
  const locale = useLocale();
  const dates = useDates();
  const cs = CONTRACT_STATE[o.contract_state] ?? CONTRACT_STATE.none;
  const contractKey = CONTRACT_STATE[o.contract_state] ? o.contract_state : "none";
  const renewalSoon =
    o.contract_state === "expiring" || o.contract_state === "expired";

  return (
    <>
      <Box className="space-y-4 px-5 py-4">
        {/* The renewal warning belongs on the tenant's own screen too, not
            only on Edstellar's console — they are the ones who have to act. */}
        {renewalSoon && (
          <Box
            className={cn(
              "flex items-start gap-2.5 border px-3 py-2.5",
              o.contract_state === "expired"
                ? "border-danger/40 bg-danger/5"
                : "border-warning/40 bg-[color-mix(in_oklab,var(--spectra-warning)_8%,transparent)]",
            )}
          >
            <AlertTriangle
              className={cn(
                "mt-0.5 size-4 shrink-0",
                o.contract_state === "expired" ? "text-danger" : "text-warning",
              )}
            />
            <Text as="p" className="text-[12px] leading-relaxed text-text-2">
              <Text as="span" className="font-bold text-ink">
                {o.contract_state === "expired"
                  ? t("contractExpired", { days: Math.abs(o.contract_days_left) })
                  : t("contractRenews", { days: o.contract_days_left })}
              </Text>{" "}
              {t("renewalNote")}
            </Text>
          </Box>
        )}

        <Box>
          <Text as="p" className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-text-3">
            {t("profile")}
          </Text>
          <Box className="grid gap-px border border-line bg-line sm:grid-cols-2">
            <Fact label={t("fact.name")} value={o.name} />
            <Fact label={t("fact.identifier")} value={o.slug} mono />
            <Fact label={t("fact.industry")} value={o.industry} />
            <Fact label={t("fact.region")} value={o.region} />
          </Box>
        </Box>

        <Box>
          <Text as="p" className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-text-3">
            {t("modules")}
          </Text>
          <Box className="flex items-center gap-3 border border-line bg-surface px-3.5 py-3">
            <Box className="flex size-8 shrink-0 items-center justify-center bg-accent-tint text-accent-blue">
              <MessageSquare className="size-4" />
            </Box>
            <Box className="min-w-0 flex-1">
              <Text as="p" className="text-[13px] font-semibold text-ink">
                {t("community")}
              </Text>
              <Text as="p" className="text-[11px] text-text-3">
                {t("communityDesc")}
              </Text>
            </Box>
            <Text
              as="span"
              className={cn(
                "chip shrink-0",
                o.community_enabled ? "chip-complete" : "chip-idle",
              )}
            >
              {o.community_enabled ? t("on") : t("off")}
            </Text>
          </Box>
          {/* Leaderboard privacy (0064). */}
          <Box className="mt-px flex items-center gap-3 border border-line bg-surface px-3.5 py-3">
            <Box className="flex size-8 shrink-0 items-center justify-center bg-accent-tint text-accent-blue">
              <Trophy className="size-4" />
            </Box>
            <Box className="min-w-0 flex-1">
              <Text as="p" className="text-[13px] font-semibold text-ink">
                {t("leaderboard")}
              </Text>
              <Text as="p" className="text-[11px] text-text-3">
                {o.leaderboard_enabled === false
                  ? t("leaderboardHidden")
                  : t("leaderboardShown", {
                    display: t(`nameDisplay.${nameDisplayKey(o.leaderboard_name_display)}`),
                  })}
              </Text>
            </Box>
            <Text
              as="span"
              className={cn(
                "chip shrink-0",
                o.leaderboard_enabled === false ? "chip-idle" : "chip-complete",
              )}
            >
              {o.leaderboard_enabled === false ? t("off") : t("on")}
            </Text>
          </Box>
          {/* Default language (0077, specs/i18n.md). */}
          <Box className="mt-px flex items-center gap-3 border border-line bg-surface px-3.5 py-3">
            <Box className="flex size-8 shrink-0 items-center justify-center bg-accent-tint text-accent-blue">
              <Globe className="size-4" />
            </Box>
            <Box className="min-w-0 flex-1">
              <Text as="p" className="text-[13px] font-semibold text-ink">
                {t("defaultLanguage")}
              </Text>
              <Text as="p" className="text-[11px] text-text-3">
                {t("defaultLanguageView")}
              </Text>
            </Box>
            <Text as="span" className="chip chip-complete shrink-0" lang={o.default_locale ?? "en"}>
              {LOCALE_NAMES[o.default_locale] ?? LOCALE_NAMES.en}
            </Text>
          </Box>
          {/* Learning-hours goal for the year (0099). Every monthly goal
              learners see is this divided by 12. */}
          <Box className="mt-px flex items-center gap-3 border border-line bg-surface px-3.5 py-3" data-testid="org-yearly-goal">
            <Box className="flex size-8 shrink-0 items-center justify-center bg-accent-tint text-accent-blue">
              <Target className="size-4" />
            </Box>
            <Box className="min-w-0 flex-1">
              <Text as="p" className="text-[13px] font-semibold text-ink">
                {t("yearlyGoal", { year: o.goal_year ?? indiaParts(new Date()).year })}
              </Text>
              <Text as="p" className="text-[11px] text-text-3">
                {o.yearly_hours_goal == null
                  ? t("yearlyGoalDefault", { monthly: o.monthly_hours_goal ?? 10 })
                  : t("yearlyGoalView", { monthly: o.monthly_hours_goal })}
              </Text>
            </Box>
            <Text as="span" className="chip chip-complete shrink-0">
              {t("yearlyGoalHours", { hours: o.effective_yearly_hours_goal ?? 120 })}
            </Text>
          </Box>
        </Box>

        <Box>
          <Box className="mb-2 flex items-center gap-1.5">
            <Lock className="size-3 text-text-3" />
            <Text as="p" className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-text-3">
              {t("account")}
            </Text>
          </Box>
          <Box className="grid gap-px border border-line bg-line sm:grid-cols-2">
            <Fact
              label={t("fact.plan")}
              value={o.plan ? (PLANS[o.plan] ? t(`plan.${o.plan}`) : o.plan) : null}
            />
            <Fact
              label={t("fact.billingCycle")}
              value={o.billing_cycle && t.has(`billing.${o.billing_cycle}`) ? t(`billing.${o.billing_cycle}`) : o.billing_cycle}
            />
            <Fact label={t("fact.contractStart")} value={dateOnly(o.contract_start, dates)} />
            <Fact
              label={t("fact.contractEnd")}
              value={dateOnly(o.contract_end, dates)}
              chip={o.contract_end ? { label: t(`contract.${contractKey}`), className: cs.chip } : null}
            />
            <Fact label={t("fact.contractValue")} value={formatMoney(o.contract_value, locale)} />
            <Fact
              label={t("fact.seats")}
              value={
                o.seat_limit === null
                  ? t("seatsNoLimit", { used: o.seats_used })
                  : t("seatsUsed", { used: o.seats_used, limit: o.seat_limit })
              }
            />
          </Box>
          <Text as="p" className="mt-1.5 text-[11px] text-text-3">
            {t("contractNote")}
          </Text>
        </Box>

        <Box>
          <Text as="p" className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-text-3">
            {t("usage")}
          </Text>
          <Box className="grid gap-px border border-line bg-line grid-cols-2 sm:grid-cols-4">
            <Stat icon={Users} value={o.learners} label={t("stat.learners")} />
            <Stat icon={Users} value={o.admins} label={t("stat.admins")} />
            <Stat icon={BookOpen} value={o.courses} label={t("stat.courses")} />
            <Stat icon={CalendarCheck} value={o.sessions} label={t("stat.sessions")} />
          </Box>
        </Box>
      </Box>

      <DialogFooter className="mx-0 mb-0 flex-row items-center gap-2 border-t border-line px-5 py-3">
        {canEdit ? (
          <Button
            onClick={onEdit}
            className="cursor-pointer gap-1.5 bg-navy text-accent-soft hover:bg-accent-blue hover:text-white"
          >
            <Building2 className="size-3.5" />{t("editDetails")}
          </Button>
        ) : (
          /* No disabled Save button: the role simply cannot do this, and a
             greyed control invites a click that would 403. Say why instead. */
          <Text as="p" className="text-[11.5px] text-text-3">
            {t("readOnly")}
          </Text>
        )}
      </DialogFooter>
    </>
  );
}

function Fact({ label, value, mono = false, chip = null }) {
  return (
    <Box className="bg-surface px-3.5 py-2.5">
      <Text as="p" className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-text-3">
        {label}
      </Text>
      <Box className="mt-1 flex flex-wrap items-center gap-2">
        <Text
          as="p"
          className={cn(
            "break-words text-[13px]",
            value ? "font-semibold text-ink" : "text-text-3",
            mono && "font-mono text-[12px]",
          )}
        >
          {value || "—"}
        </Text>
        {chip && <Text as="span" className={cn("chip", chip.className)}>{chip.label}</Text>}
      </Box>
    </Box>
  );
}

function Stat({ icon: Icon, value, label }) {
  return (
    <Box className="bg-surface px-3.5 py-2.5">
      <Box className="flex items-center gap-1.5">
        <Icon className="size-3 shrink-0 text-text-3" />
        <Text as="p" className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-text-3">
          {label}
        </Text>
      </Box>
      <Text as="p" className="mt-1 text-[15px] font-bold text-ink">{value}</Text>
    </Box>
  );
}

/* ── Edit ────────────────────────────────────────────────────────────────── */

function OrgForm({ org: o, onCancel, onSaved }) {
  const t = useTranslations("adminOrg.org");
  const router = useRouter();
  const [form, setForm] = useState({
    name: o.name ?? "",
    slug: o.slug ?? "",
    industry: o.industry ?? "",
    region: o.region ?? "",
    community_enabled: o.community_enabled !== false,
    leaderboard_enabled: o.leaderboard_enabled !== false,
    leaderboard_name_display: o.leaderboard_name_display ?? DEFAULT_LEADERBOARD_NAME_DISPLAY,
    default_locale: o.default_locale ?? "en",
    linkedin_page_id: o.linkedin_page_id ?? "",
    yearly_hours_goal: o.yearly_hours_goal == null ? "" : String(o.yearly_hours_goal),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }));
  // Digits only, mirroring the API's check, so the admin hears it while typing.
  const linkedinInvalid = form.linkedin_page_id.trim() !== "" && !/^\d{1,20}$/.test(form.linkedin_page_id.trim());
  // Whole hours, 1 to 2000, mirroring the API (common/hours-goal.ts). Empty = the default.
  const goalText = form.yearly_hours_goal.trim();
  const goalInvalid = goalText !== "" && (!/^\d{1,4}$/.test(goalText) || Number(goalText) < 1 || Number(goalText) > 2000);
  const goalYear = o.goal_year ?? indiaParts(new Date()).year;
  const goalMonthly = goalText && !goalInvalid ? Math.round((Number(goalText) / 12) * 10) / 10 : null;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const { organization } = await updateMyOrganization({
        data: {
          name: form.name.trim(),
          slug: form.slug.trim().toLowerCase(),
          industry: form.industry.trim() || null,
          region: form.region.trim() || null,
          community_enabled: form.community_enabled,
          leaderboard_enabled: form.leaderboard_enabled,
          leaderboard_name_display: form.leaderboard_name_display,
          default_locale: form.default_locale,
          linkedin_page_id: form.linkedin_page_id.trim() || null,
          yearly_hours_goal: goalText ? Number(goalText) : null,
        },
      });
      onSaved(organization);
      // A new default can change this admin's own language (when they have
      // not chosen one), so re-render the page in it.
      if (form.default_locale !== (o.default_locale ?? "en")) router.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Box className="space-y-3.5 px-5 py-4">
        <Box className="space-y-1.5">
          <Label>{t("form.orgName")}</Label>
          <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
          <Text as="p" className="text-[10.5px] text-text-3">
            {t("form.orgNameHelp")}
          </Text>
        </Box>

        <Box className="space-y-1.5">
          <Label>{t("fact.identifier")}</Label>
          <Input
            value={form.slug}
            onChange={(e) => set("slug", e.target.value.toLowerCase())}
            placeholder={t("form.identifierPh")}
            className="font-mono"
          />
          <Text as="p" className="text-[10.5px] text-text-3">
            {t("form.identifierHelp")}
          </Text>
        </Box>

        <Box className="grid gap-3 sm:grid-cols-2">
          <Box className="space-y-1.5">
            <Label>{t("fact.industry")}</Label>
            <Input
              value={form.industry}
              onChange={(e) => set("industry", e.target.value)}
              placeholder={t("form.industryPh")}
            />
          </Box>
          <Box className="space-y-1.5">
            <Label>{t("fact.region")}</Label>
            <Input
              value={form.region}
              onChange={(e) => set("region", e.target.value)}
              placeholder={t("form.regionPh")}
            />
          </Box>
        </Box>

        <Box className="flex items-center gap-3 border border-line bg-surface px-3.5 py-3">
          <Box className="flex size-8 shrink-0 items-center justify-center bg-accent-tint text-accent-blue">
            <MessageSquare className="size-4" />
          </Box>
          <Box className="min-w-0 flex-1">
            <Label className="text-[13px]">{t("community")}</Label>
            <Text as="p" className="text-[11px] text-text-3">
              {form.community_enabled
                ? t("form.communityOn")
                : t("form.communityOff")}
            </Text>
          </Box>
          <Switch
            checked={form.community_enabled}
            onCheckedChange={(v) => set("community_enabled", v)}
            aria-label={t("community")}
          />
        </Box>

        {/* Leaderboard privacy (0064): the switch, and how colleagues are named. */}
        <Box className="border border-line bg-surface px-3.5 py-3">
          <Box className="flex items-center gap-3">
            <Box className="flex size-8 shrink-0 items-center justify-center bg-accent-tint text-accent-blue">
              <Trophy className="size-4" />
            </Box>
            <Box className="min-w-0 flex-1">
              <Label className="text-[13px]">{t("leaderboard")}</Label>
              <Text as="p" className="text-[11px] text-text-3">
                {form.leaderboard_enabled
                  ? t("form.leaderboardOn")
                  : t("form.leaderboardOff")}
              </Text>
            </Box>
            <Switch
              checked={form.leaderboard_enabled}
              onCheckedChange={(v) => set("leaderboard_enabled", v)}
              aria-label={t("leaderboard")}
            />
          </Box>

          {form.leaderboard_enabled && (
            <Box className="mt-3 border-t border-line pt-3">
              <Text as="p" className="mb-1.5 text-[11.5px] font-semibold text-ink">
                {t("form.howNamed")}
              </Text>
              <Box role="radiogroup" aria-label={t("form.howNamedAria")} className="grid gap-1.5 sm:grid-cols-2">
                {LEADERBOARD_NAME_DISPLAYS.map((d) => {
                  const on = form.leaderboard_name_display === d.value;
                  return (
                    <Box
                      as="button"
                      type="button"
                      role="radio"
                      aria-checked={on}
                      key={d.value}
                      onClick={() => set("leaderboard_name_display", d.value)}
                      className={cn(
                        "cursor-pointer border px-3 py-2 text-start transition-colors",
                        on
                          ? "border-accent-blue bg-accent-tint"
                          : "border-line bg-surface-2 hover:border-line-strong",
                      )}
                    >
                      <Text as="span" className="block text-[12px] font-semibold text-ink">{t(`nameDisplay.${d.value}`)}</Text>
                      <Text as="span" className="block font-mono text-[11px] text-text-3">{d.example}</Text>
                    </Box>
                  );
                })}
              </Box>
              <Text as="p" className="mt-1.5 text-[10.5px] text-text-3">
                {t("form.adminFull")}
              </Text>
            </Box>
          )}
        </Box>

        {/* Default language (0077): people who chose their own keep it. */}
        <Box className="flex items-center gap-3 border border-line bg-surface px-3.5 py-3">
          <Box className="flex size-8 shrink-0 items-center justify-center bg-accent-tint text-accent-blue">
            <Globe className="size-4" />
          </Box>
          <Box className="min-w-0 flex-1">
            <Label htmlFor="org-default-locale" className="text-[13px]">{t("defaultLanguage")}</Label>
            <Text as="p" className="text-[11px] text-text-3">
              {t("form.languageHelp")}
            </Text>
          </Box>
          <select
            id="org-default-locale"
            value={form.default_locale}
            onChange={(e) => set("default_locale", e.target.value)}
            className="h-8 shrink-0 rounded-md border border-border bg-background px-2 text-sm text-ink"
          >
            {LOCALES.map((locale) => (
              <option key={locale} value={locale} lang={locale}>{LOCALE_NAMES[locale]}</option>
            ))}
          </select>
        </Box>

        {/* LinkedIn Company Page ID (0081): the employer becomes the issuer,
            with its logo, when a learner adds a certificate to LinkedIn. */}
        <Box className="space-y-1.5">
          <Label htmlFor="org-linkedin-page">{t("form.linkedinLabel")}</Label>
          <Input
            id="org-linkedin-page"
            inputMode="numeric"
            value={form.linkedin_page_id}
            onChange={(e) => set("linkedin_page_id", e.target.value)}
            placeholder={t("form.linkedinPh")}
            maxLength={20}
            aria-invalid={linkedinInvalid}
          />
          <Text as="p" className={linkedinInvalid ? "text-[10.5px] text-danger" : "text-[10.5px] text-text-3"}>
            {linkedinInvalid ? t("form.linkedinInvalid") : t("form.linkedinHelp")}
          </Text>
        </Box>

        {/* Learning-hours goal for the year (0099). */}
        <Box className="space-y-1.5">
          <Label htmlFor="org-yearly-goal">{t("form.yearlyGoalLabel", { year: goalYear })}</Label>
          <Box className="flex items-center gap-2">
            <Input
              id="org-yearly-goal"
              inputMode="numeric"
              value={form.yearly_hours_goal}
              onChange={(e) => set("yearly_hours_goal", e.target.value)}
              placeholder={String(o.default_yearly_hours_goal ?? 120)}
              maxLength={4}
              className="w-28"
              aria-invalid={goalInvalid}
              aria-describedby="org-yearly-goal-help"
            />
            <Text as="span" className="text-[12px] text-text-2">{t("form.yearlyGoalUnit")}</Text>
          </Box>
          <Text as="p" id="org-yearly-goal-help" className={goalInvalid ? "text-[10.5px] text-danger" : "text-[10.5px] text-text-3"}>
            {goalInvalid
              ? t("form.yearlyGoalInvalid")
              : goalMonthly !== null
                ? t("form.yearlyGoalHelpSet", { monthly: goalMonthly })
                : t("form.yearlyGoalHelp", { hours: o.default_yearly_hours_goal ?? 120 })}
          </Text>
        </Box>

        <Box className="flex items-start gap-2 border border-line bg-surface-2 px-3 py-2">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-text-3" />
          <Text as="p" className="text-[11.5px] leading-relaxed text-text-2">
            {t("form.changeNote")}
          </Text>
        </Box>

        {error && (
          <Box className="border border-danger/30 bg-danger/10 px-3 py-2">
            <Text as="p" className="text-[12.5px] text-danger">{error}</Text>
          </Box>
        )}
      </Box>

      <DialogFooter className="mx-0 mb-0 border-t border-line px-5 py-3">
        <Button variant="outline" onClick={onCancel} disabled={saving}>{t("form.cancel")}</Button>
        <Button
          onClick={save}
          disabled={saving || !form.name.trim() || linkedinInvalid || goalInvalid}
          className="cursor-pointer bg-navy text-accent-soft hover:bg-accent-blue hover:text-white"
        >
          {saving ? t("form.saving") : t("form.save")}
        </Button>
      </DialogFooter>
    </>
  );
}
