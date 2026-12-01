"use client";

import { useTranslations } from "next-intl";

/**
 * Sidebar labels are written once, in English, in `lib/nav-config.js`, for
 * every portal. They are translated where they are drawn: the English text
 * becomes a key in the `nav` messages ("Surveys & Feedback" ->
 * "surveysFeedback"), and a label with no entry yet stays English. That lets
 * the admin and trainer menus pick up translations simply by adding messages,
 * without touching the config (`server/specs/i18n.md` phase 2).
 */
export function navKey(text) {
  const words = String(text ?? "")
    .replace(/&/g, " ")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  return words
    .map((w, i) => (i === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join("");
}

export function useNavLabel() {
  const t = useTranslations("nav");
  return (text) => {
    if (!text) return text;
    const key = navKey(text);
    return key && t.has(key) ? t(key) : text;
  };
}

/** The same sections with every title and heading translated. */
export function useTranslatedSections(sections) {
  const label = useNavLabel();
  const item = (it) => ({ ...it, title: label(it.title) });
  return (sections ?? []).map((section) =>
    section.link
      ? { ...section, link: item(section.link) }
      : { ...section, label: label(section.label), items: (section.items ?? []).map(item) },
  );
}
