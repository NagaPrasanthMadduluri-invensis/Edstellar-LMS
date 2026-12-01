import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminSurveysContent } from "@/components/admin/admin-surveys-content";

export default async function AdminSurveysPage() {
  const t = await getTranslations("adminEngage.pages.surveys");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminSurveysContent />
    </Box>
  );
}
