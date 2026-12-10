import Link from "next/link";
import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { PageHeader } from "@/components/shared/page-header";
import { AdminDashboardAiInsights } from "@/components/admin/dashboard-ai-insights";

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
      <Text as="p" className="text-xs text-text-2">
        <Link
          href="/admin/analytics#health-and-risk"
          className="inline-flex min-h-11 items-center font-medium text-accent-blue underline-offset-2 hover:underline focus-visible:underline"
        >
          {t("chartsLink")}
        </Link>
      </Text>
    </Box>
  );
}
