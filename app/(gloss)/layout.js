import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { GlossShell } from "@/components/gloss/gloss-shell";
import { jakarta } from "@/components/gloss/fonts";
import Box from "@/components/ui/box";
import "@/components/gloss/gloss.css";
import "@/components/gloss/gloss-pro.css";

/**
 * /test: UI-only preview of the learner Home in the Spectra Gloss finish
 * (style-guide.html v1.0 + the owner's glossy mockup, 2026-12-03).
 *
 * Its own route group, so nothing in (learner) changes: the same session and
 * portal checks as `(learner)/layout.js`, then the Gloss shell instead of the
 * shared PortalShell. Delete this folder and `components/gloss/` to remove it.
 */
export default async function GlossTestLayout({ children }) {
  const user = await requireSession();

  if (user.role === "admin") {
    redirect(user.isPlatformAdmin ? "/platform/dashboard" : "/admin/dashboard");
  }
  if (user.role === "trainer") {
    redirect("/trainer/sessions");
  }

  return (
    <Box className={`${jakarta.variable} contents`}>
      <GlossShell user={user} portal="learner">{children}</GlossShell>
    </Box>
  );
}
