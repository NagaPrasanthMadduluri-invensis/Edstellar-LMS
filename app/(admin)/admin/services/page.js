import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { EdstellarServices } from "@/components/admin/edstellar-services";

export default async function AdminServicesPage() {
  const t = await getTranslations("adminOrg.pages.services");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <EdstellarServices />
    </Box>
  );
}
