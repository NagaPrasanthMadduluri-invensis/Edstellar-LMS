import { cookies, headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { getSessionUser } from "@/lib/session";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  isLocale,
  matchAcceptLanguage,
} from "./config";
import { withEnglishFallback } from "./messages";
import { MESSAGE_FILES } from "./namespaces";
import { APP_TIME_ZONE } from "@/lib/dates";

/**
 * The language for this request (next-intl without i18n routing: URLs never
 * change). Signed in, the ACCOUNT decides: the person's own choice, else the
 * organisation's default, already resolved by `/api/auth/me`. Signed out,
 * the `lms_locale` cookie, then the browser's languages, then English.
 *
 * `getSessionUser` is memoised per request, so the layouts that also ask who
 * is signed in do not cost a second `/api/auth/me`.
 */
export async function resolveLocale() {
  const user = await getSessionUser();
  if (user && isLocale(user.locale)) return user.locale;

  const cookieLocale = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(cookieLocale)) return cookieLocale;

  return matchAcceptLanguage((await headers()).get("accept-language")) ?? DEFAULT_LOCALE;
}

/** One locale's messages: every area file merged (each owns one top-level key). */
export async function loadMessages(locale) {
  const files = await Promise.all(
    MESSAGE_FILES.map((file) => import(`../messages/${locale}/${file}.json`).then((m) => m.default)),
  );
  return Object.assign({}, ...files);
}

export default getRequestConfig(async () => {
  const locale = await resolveLocale();
  const english = await loadMessages(DEFAULT_LOCALE);
  const own = locale === DEFAULT_LOCALE ? english : await loadMessages(locale);
  // A string not yet translated shows in English rather than as a key.
  // Dates are India time on the server render and in the browser alike.
  return { locale, timeZone: APP_TIME_ZONE, messages: withEnglishFallback(english, own) };
});
