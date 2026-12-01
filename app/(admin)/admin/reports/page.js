import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminReportsContent } from "@/components/admin/admin-reports-content";

/**
 * Server Component — a static shell (TASTE §2.3). The builder, its filters and
 * every result live in the client component, which fetches after mount.
 */
export default async function AdminReportsPage() {
  const t = await getTranslations("adminInsights.pages.reports");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminReportsContent />
    </Box>
  );
}
