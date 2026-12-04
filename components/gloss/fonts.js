import { Plus_Jakarta_Sans } from "next/font/google";

/* Display face for the Gloss Pro previews (ui-ux-pro-max: enterprise SaaS, ExtraBold 800
   for titles). Declared once here and imported by both gloss layouts, as a CSS variable,
   so nothing else in the app changes. */
export const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});
