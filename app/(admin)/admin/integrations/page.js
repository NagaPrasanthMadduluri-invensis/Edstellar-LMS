import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminIntegrationsContent } from "@/components/admin/admin-integrations-content";

export default async function AdminIntegrationsPage() {
  const t = await getTranslations("integrations.pages.admin");
  return (
    <Box className="space-y-6">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} emphasis={t("emphasis")} summary={t("summary")} />
      <AdminIntegrationsContent />
    </Box>
  );
}
