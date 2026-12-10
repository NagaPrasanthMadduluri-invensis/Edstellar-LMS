import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminAnalyticsContent } from "@/components/admin/admin-analytics-content";
import { AdminDashboardAiInsights } from "@/components/admin/dashboard-ai-insights";
import { AdminIntelligence } from "@/components/admin/admin-intelligence";
import { EngagementVsLearning } from "@/components/shared/engagement-vs-learning";
import Text from "@/components/ui/text";

/**
 * Server Component — a static shell (TASTE §2.3). The granularity switcher and
 * every chart live in the client component below, which fetches after mount.
 * The AI briefing is the same self-gated button used on the dashboard: it stays
 * a compact entry point and only calls the model on a deliberate click.
 */
export default async function AdminAnalyticsPage() {
  const t = await getTranslations("adminInsights.pages.analytics");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminDashboardAiInsights />
      <AdminAnalyticsContent />
      <Box as="section" id="health-and-risk" className="scroll-mt-20 space-y-4">
        <Text as="h2" className="text-lg font-semibold text-ink">{t("healthTitle")}</Text>
        <AdminIntelligence />
        <EngagementVsLearning scope="admin" />
      </Box>
    </Box>
  );
}
