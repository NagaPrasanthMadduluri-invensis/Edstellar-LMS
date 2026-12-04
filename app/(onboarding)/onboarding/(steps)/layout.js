import { requireSession } from "@/lib/session";
import { GlossShell } from "@/components/gloss/gloss-shell";
import "@/components/gloss/gloss.css";
import "@/components/gloss/gloss-pro.css";

/**
 * The four /onboarding step pages in the Spectra Gloss theme. The parent
 * layout has already run the admin checks; this one only dresses the pages in
 * the same shell as /admintest.
 */
export default async function OnboardingStepsLayout({ children }) {
  const user = await requireSession();
  return <GlossShell user={user} portal="admin">{children}</GlossShell>;
}
