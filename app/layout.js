import { Inter, IBM_Plex_Mono, IBM_Plex_Sans_Arabic, Fraunces } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { dirFor } from "@/i18n/config";
import { PRODUCT_FULL } from "@/lib/brand";
import { APP_TIME_ZONE } from "@/lib/dates";
import { ThemeProvider } from "@/components/layout/theme-provider";
import "./globals.css";

/* Three typefaces, each with one job — the Harbor pairing.
   Fraunces       — headlines and display titles (serif voice)
   Inter          — body copy, UI, supporting text
   IBM Plex Mono  — labels, eyebrows, section markers, stat numbers

   The emphasis clause inside a hero title is Fraunces ITALIC in the accent
   (`.editorial`/`em` in globals.css), matching the reference. */

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

/* Arabic letters for every stack (globals.css); see specs/i18n.md. */
const plexArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata = {
  title: PRODUCT_FULL,
  description: "Spectra LMS — a learning management system by Edstellar",
  robots: {
    index: false,
    follow: false,
  },
};

/**
 * Next injects a default viewport meta tag, but it is declared explicitly here
 * because the whole responsive layer depends on it: without
 * `width=device-width` a phone lays the page out at ~980px and then scales it
 * down, so every breakpoint below `lg` would never match and the work in the
 * shells and grids would be invisible.
 *
 * No `maximumScale` and no `userScalable: false` — pinch-zoom stays available.
 * Disabling it is an accessibility regression, and it is the usual reason a
 * "mobile-optimised" page cannot be zoomed to read a dense table.
 */
export const viewport = {
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }) {
  // The account's language when signed in, else the sign-in cookie / browser
  // (`i18n/request.js`). `dir` flips the whole layout for Arabic.
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html
      lang={locale}
      dir={dirFor(locale)}
      suppressHydrationWarning
      className={`${inter.variable} ${plexMono.variable} ${plexArabic.variable} ${fraunces.variable} h-full antialiased`}
    >
      {/* suppressHydrationWarning: next-themes sets data-theme on <html> before
          hydration, so the server/client attribute differ by design. */}
      {/* No-flash for the THEME on/off toggle (theme-toggle.jsx): apply the
          persisted plain state before first paint, so an OFF viewer never sees
          the colourful scene flash in. Mirrors what next-themes does for the
          hue. Inert and tiny; failures fall back to themed. */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "try{if(localStorage.getItem('spectra-chrome')==='plain')document.documentElement.setAttribute('data-plain','')}catch(e){}",
        }}
      />
      <body className="h-full">
        <NextIntlClientProvider locale={locale} messages={messages} timeZone={APP_TIME_ZONE}>
          <ThemeProvider>{children}</ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
