import { redirect } from "next/navigation";
import { requireSession } from "@/lib/session";
import { adminNav } from "@/lib/nav-config";
import { flattenSections, hasAdminAccess, itemAllowed } from "@/lib/permissions";
import { GlossShell } from "@/components/gloss/gloss-shell";
import { jakarta } from "@/components/gloss/fonts";
import Box from "@/components/ui/box";
import "@/components/gloss/gloss.css";
import "@/components/gloss/gloss-pro.css";

/**
 * /admintest: UI-only preview of the admin Dashboard in the Spectra Gloss
 * finish (owner, 2026-12-04). Its own route group, so nothing in (admin)
 * changes: the same session and portal checks as `(admin)/layout.js`, then the
 * Gloss shell instead of AdminShell. Delete this folder and `components/gloss/`
 * to remove the preview.
 */
export default async function GlossAdminTestLayout({ children }) {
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
      <GlossShell user={user} portal="admin">{children}</GlossShell>
    </Box>
  );
}
