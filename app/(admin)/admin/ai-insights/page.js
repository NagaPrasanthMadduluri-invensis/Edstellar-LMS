import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminDashboardAiInsights } from "@/components/admin/dashboard-ai-insights";
import { AdminIntelligence } from "@/components/admin/admin-intelligence";
import { EngagementVsLearning } from "@/components/shared/engagement-vs-learning";

export default async function AdminAiInsightsPage() {
  const t = await getTranslations("adminInsights.pages.aiInsights");
  return (
    <Box className="space-y-5">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminDashboardAiInsights />
      <AdminIntelligence />
      <EngagementVsLearning scope="admin" />
    </Box>
  );
}
