"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Globe } from "lucide-react";

import { LOCALES, LOCALE_NAMES, rememberLocale } from "@/i18n/config";

/**
 * The language switch (`server/specs/i18n.md`).
 *
 * Without `onSave` it only remembers the choice in the `lms_locale` cookie:
 * that is the sign-in page, before anyone is known. With `onSave` (My
 * Profile) the account is updated first, because once signed in the ACCOUNT
 * decides the language and the cookie only follows it.
 *
 * `allowFollow` adds "Organization default", saved as null.
 *
 * Each language is written in its own script, never translated, so a person
 * who cannot read the current page can still find theirs.
 */
export function LanguagePicker({
  value,
  onSave,
  allowFollow = false,
  organizationDefault,
  compact = false,
  id = "language",
  className = "",
}) {
  const t = useTranslations("language");
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const selected = value === undefined ? current : value ?? "";

  const choose = async (next) => {
    const locale = next === "" ? null : next;
    if (onSave) {
      try {
        await onSave(locale);
      } catch {
        return; // the caller shows the error; nothing changed
      }
    }
    const shown = locale ?? organizationDefault ?? current;
    rememberLocale(shown);
    startTransition(() => router.refresh());
  };

  return (
    <label
      htmlFor={id}
      className={`inline-flex items-center gap-2 text-sm text-text-2 ${className}`}
    >
      <Globe className="size-4 shrink-0" aria-hidden />
      {!compact && <span>{t("label")}</span>}
      <select
        id={id}
        aria-label={t("label")}
        value={selected}
        disabled={pending}
        onChange={(e) => choose(e.target.value)}
        className="h-8 rounded-md border border-border bg-background px-2 text-sm text-ink disabled:opacity-60"
      >
        {allowFollow && (
          <option value="">
            {t("followOrganization", { language: LOCALE_NAMES[organizationDefault] ?? LOCALE_NAMES.en })}
          </option>
        )}
        {LOCALES.map((locale) => (
          <option key={locale} value={locale} lang={locale}>
            {LOCALE_NAMES[locale]}
          </option>
        ))}
      </select>
    </label>
  );
}
