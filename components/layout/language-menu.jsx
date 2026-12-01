"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Building2, Check, ChevronDown, Globe } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import Text from "@/components/ui/text";
import { LOCALES, LOCALE_NAMES, rememberLocale } from "@/i18n/config";
import { fetchMyProfile, updateMyProfile } from "@/services/api/profile-api";

/** The short code the trigger shows: "EN", "ES", "FR", "AR", "PT". */
const SHORT = { en: "EN", es: "ES", fr: "FR", ar: "AR", "pt-BR": "PT" };

/**
 * The language switch in the top bar, beside the THEME toggle (owner's call,
 * 2026-12-01; it used to live inside My profile).
 *
 * The trigger reads the current language as a short code with a ▾. The menu
 * lists the five languages, each written in its own script (never
 * translated, so a person who cannot read the current page can still find
 * theirs), with a tick on the current one.
 *
 * Choosing one SAVES IT TO THE ACCOUNT (`PATCH /api/auth/profile { locale }`,
 * 0077), because once signed in the account decides the language; the
 * `lms_locale` cookie then follows it and the route refreshes in the new
 * language (Arabic turns the page right-to-left). Nothing changes if the save
 * fails, and the menu says so.
 *
 * "Organization default" sits at the foot of the list: it saves null, so the
 * person follows their organisation's language again, including a later
 * change of it (0077). The menu reads the saved choice and the organisation's
 * default from the profile when it opens, so the tick lands on "Organization
 * default" for someone who never picked, not on the language it resolved to.
 *
 * Not offered where the product is English by rule: the platform console and
 * a support session (specs/i18n.md). The sign-in page keeps its own picker.
 */
export function LanguageMenu() {
  const t = useTranslations("language");
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  // undefined = not read yet; null = following the organisation.
  const [preference, setPreference] = useState(undefined);
  const [orgDefault, setOrgDefault] = useState(null);

  const load = () => {
    fetchMyProfile()
      .then((d) => {
        setPreference(d.profile?.locale_preference ?? null);
        setOrgDefault(d.profile?.organization_default_locale ?? null);
      })
      .catch(() => {}); // the list still works; only the tick is approximate
  };

  // `locale` null = Organization default.
  const choose = async (locale) => {
    if (preference !== undefined && locale === preference) return;
    setFailed(false);
    try {
      await updateMyProfile({ data: { locale } });
    } catch {
      setFailed(true);
      return;
    }
    setPreference(locale);
    rememberLocale(locale ?? orgDefault ?? current);
    startTransition(() => router.refresh());
  };

  // Which row carries the tick: the saved choice once known, else the page's.
  const ticked = preference === undefined ? current : preference;

  return (
    <DropdownMenu onOpenChange={(open) => { if (open) load(); }}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            id="topbar-language"
            aria-label={`${t("label")}: ${LOCALE_NAMES[current] ?? current}`}
            title={t("label")}
            disabled={pending}
            className="flex h-8 items-center gap-1 rounded-full px-2 font-mono text-[11px] font-bold tracking-wide text-foreground hover:bg-white/40 sm:text-xs"
          >
            <Globe className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
            <span>{SHORT[current] ?? current.toUpperCase()}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("label")}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {LOCALES.map((locale) => (
            <DropdownMenuItem key={locale} lang={locale} onClick={() => choose(locale)}>
              <span className="w-7 shrink-0 font-mono text-[10.5px] font-bold text-text-3">{SHORT[locale]}</span>
              <span className="min-w-0 flex-1 truncate">{LOCALE_NAMES[locale]}</span>
              {locale === ticked && <Check className="ms-2 h-4 w-4 shrink-0 text-accent-blue" aria-hidden />}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem id="topbar-language-org" onClick={() => choose(null)}>
            <Building2 className="me-2 h-3.5 w-3.5 shrink-0 text-text-3" aria-hidden />
            <span className="min-w-0 flex-1 truncate">
              {t("followOrganization", { language: LOCALE_NAMES[orgDefault] ?? LOCALE_NAMES.en })}
            </span>
            {ticked === null && <Check className="ms-2 h-4 w-4 shrink-0 text-accent-blue" aria-hidden />}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <Text as="p" className="px-2 py-1.5 text-[11px] leading-snug text-text-3">
          {failed ? <span className="text-error">{t("failed")}</span> : t("help")}
        </Text>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
