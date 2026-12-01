/**
 * The product languages (`server/specs/i18n.md`). Mirrors
 * `server/src/common/locales.ts`; the two must list the same codes.
 *
 * Course content is never translated: a locale changes what Spectra says,
 * not what an admin wrote.
 */
export const LOCALES = ["en", "es", "fr", "ar", "pt-BR"];
export const DEFAULT_LOCALE = "en";
export const RTL_LOCALES = ["ar"];

/** Each language in its own name, which is how a picker should show it. */
export const LOCALE_NAMES = {
  en: "English",
  es: "Español",
  fr: "Français",
  ar: "العربية",
  "pt-BR": "Português (Brasil)",
};

/**
 * Non-secret, readable by the browser. It only decides the language of pages
 * shown before sign-in (and the sign-in page after sign-out); once signed in,
 * the account's language wins.
 */
export const LOCALE_COOKIE = "lms_locale";

export function isLocale(value) {
  return LOCALES.includes(value);
}

export function dirFor(locale) {
  return RTL_LOCALES.includes(locale) ? "rtl" : "ltr";
}

/** Best match for an Accept-Language header ("pt-BR,pt;q=0.9,en;q=0.8"). */
export function matchAcceptLanguage(header) {
  if (!header) return null;
  const wanted = header
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { tag: tag.trim(), q: q ? Number(q) : 1 };
    })
    .filter((x) => x.tag)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of wanted) {
    const exact = LOCALES.find((l) => l.toLowerCase() === tag.toLowerCase());
    if (exact) return exact;
    const base = tag.split("-")[0].toLowerCase();
    const byBase = LOCALES.find((l) => l.split("-")[0].toLowerCase() === base);
    if (byBase) return byBase;
  }
  return null;
}

/** Writes the language cookie from the browser (a year, whole site). */
export function rememberLocale(locale) {
  if (!isLocale(locale)) return;
  document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(locale)}; path=/; max-age=31536000; samesite=lax`;
}
