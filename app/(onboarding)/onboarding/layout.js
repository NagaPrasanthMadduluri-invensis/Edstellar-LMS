import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { adminNav } from "@/lib/nav-config";
import { flattenSections, hasAdminAccess, itemAllowed } from "@/lib/permissions";
import { AuthProvider } from "@/providers/auth-provider";
import { jakarta } from "@/components/gloss/fonts";
import Box from "@/components/ui/box";

/**
 * /onboarding: UI-only preview of the first-time admin setup (owner,
 * 2026-12-04). Its own route group, so nothing in (admin) changes: the same
 * session and portal checks as `(gloss-admin)/layout.js`. The index page is the
 * owner's mockup in its own styles; the four step pages under `(steps)` wear the
 * Gloss theme. Delete `app/(onboarding)` and `components/onboarding/` to remove it.
 */
export default async function OnboardingLayout({ children }) {
  const user = await requireSession();

  if (!hasAdminAccess(user)) {
    redirect(user.role === "trainer" ? "/trainer/sessions" : "/dashboard");
  }
  if (user.isPlatformAdmin) {
    redirect("/platform/dashboard");
  }

  // Same outcome as AdminPageGate on the real dashboard: without
  // `view_dashboard`, move to the first admin page the person may open.
  const dashboard = flattenSections(adminNav.sections).find((i) => i.href === "/admin/dashboard");
  if (!itemAllowed(user, dashboard)) {
    const first = flattenSections(adminNav.sections).find(
      (i) => (i.permission || i.anyPermission) && itemAllowed(user, i),
    );
    redirect(first?.href ?? "/admin/dashboard");
  }

  return (
    <Box className={`${jakarta.variable} contents`}>
      <AuthProvider initialUser={user}>{children}</AuthProvider>
    </Box>
  );
}
