import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { ChangePasswordContent } from "@/components/shared/change-password-content";

/**
 * The admin portal had no route for this at all, while the learner and trainer
 * portals both did — so the one shared component was reachable from two of the
 * four portals and an admin had no way to change their own password in the UI.
 * `POST /api/auth/change-password` was already open to any role; only the page
 * was missing.
 */
export default async function AdminChangePasswordPage() {
  const t = await getTranslations("adminOrg.pages.changePassword");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <ChangePasswordContent />
    </Box>
  );
}
