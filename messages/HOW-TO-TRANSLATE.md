# How to translate a screen (`server/specs/i18n.md`)

The app is shown in en, es, fr, ar (right-to-left) and pt-BR through
`next-intl` (v4, no URL locale). Translate **everything the product itself
says**: page titles, card headings, tab names, buttons, labels, placeholders,
tooltips, `aria-label`s, empty states, toasts, confirmation text, chart axis
labels and legends, status chips, units ("2h 30m", "3 days ago").

**Do NOT translate** (leave the value exactly as the API sends it):
course, module, lesson, learning-path, assessment and question names and their
descriptions; lesson content; survey questions an admin wrote; community
posts, replies, group names, hashtags; messages; people's names; department,
job role and category names an admin typed; certificate course names;
`PRODUCT_NAME` / `PRODUCT_BY` (`lib/brand.js`); error `message`s that come back
from the API (`err.message`) (server text is a later phase).

## Where strings go

- One file per area: `messages/<locale>/<area>.json`, holding ONE top-level key
  equal to the file name, e.g. `messages/en/courses.json` = `{ "courses": { ... } }`.
- Nest by component: `courses.myCourses.title`, `courses.catalogue.enrol`.
  Keys are camelCase English meaning, never the full sentence.
- Write `en` first, then the SAME keys in `es`, `fr`, `ar`, `pt-BR`.
  `npx vitest run i18n` fails on a missing key, an extra key, a changed
  `{placeholder}`, an empty string or an em dash.
- Use the terms in `messages/GLOSSARY.md`. A new product term gets a row there.
- **English text must stay byte-for-byte what the screen says today**: the
  Playwright journeys select by visible English text. Moving a string into
  `en/*.json` must not reword it, except to remove an em dash.

## How to call it

Client component (`"use client"`):

```jsx
import { useTranslations, useFormatter, useLocale } from "next-intl";
const t = useTranslations("courses.myCourses");
<Text as="h2">{t("title")}</Text>
t("lessonsLeft", { count })      // "{count, plural, one {# lesson left} other {# lessons left}}"
t.rich("agree", { link: (chunks) => <Link href="/privacy">{chunks}</Link> })
```

Server component (a `page.js` without `"use client"`; keep it a server
component, make the function `async`):

```jsx
import { getTranslations } from "next-intl/server";
export default async function Page() {
  const t = await getTranslations("courses.myCourses");
  ...
}
```

`export const metadata = { title }` becomes
`export async function generateMetadata() { const t = await getTranslations("..."); return { title: t("metaTitle") }; }`.

**Constants outside a component** (arrays of tabs, filter options, status
maps): keep the array, replace the English label with a key
(`{ value: "all", labelKey: "all" }`) and translate where it is rendered. A
helper in `lib/` that returns English text takes a `t` argument or returns a
key.

**Plurals**: never build `${n} item${n === 1 ? "" : "s"}`. Use ICU plural.
Arabic messages need `zero`, `one`, `two`, `few`, `many`, `other` arms.

**Dates and numbers**: never hard-code `"en-US"`/`"en-GB"` or `undefined` as
the locale. In a client component use `const format = useFormatter()` then
`format.dateTime(date, { day: "numeric", month: "short" })`,
`format.number(n)`, `format.relativeTime(date)`; or pass `useLocale()` as the
first argument of `toLocaleDateString` / `Intl.*`. A shared formatting helper
in `lib/` gets a `locale` parameter. Times keep the existing 12/24h choice.

**Sentences with data inside**: one message with placeholders,
`"{name} gave you kudos"`, never three concatenated fragments, because word
order changes between languages.

## Right-to-left

Classes are already logical (`ms-`, `pe-`, `start-`, `text-start`); keep it
that way in anything you add. Never add `ml-`, `pr-`, `left-`, `text-left`.
An icon that points (chevron, arrow) gets `rtl:-scale-x-100`. A chart, a
code/ID, an email address or a number range may need `dir="ltr"` on its box.

## Checking your work

1. `npx vitest run i18n` passes.
2. Each changed file parses: `npx esbuild --loader:.jsx=jsx --loader:.js=jsx <file> --log-level=error > /dev/null`.
3. `grep` your files for leftover English in JSX text and in `placeholder=`,
   `title=`, `aria-label=`, `label:` and `toast(` calls.
4. Do **not** run `npm run build` (it disrupts the running dev server).
