import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { DataRequestsContent } from "@/components/admin/data-requests-content";

export default async function AdminDataRequestsPage() {
  const t = await getTranslations("adminEngage.pages.dataRequests");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <DataRequestsContent />
    </Box>
  );
}
