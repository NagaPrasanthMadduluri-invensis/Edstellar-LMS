import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminLearningHoursContent } from "@/components/admin/admin-learning-hours-content";

export default async function AdminLearningHoursPage() {
  const t = await getTranslations("adminInsights.pages.learningHours");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminLearningHoursContent />
    </Box>
  );
}
