import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminLeaderboardContent } from "@/components/admin/admin-leaderboard-content";

export default async function AdminLeaderboardPage() {
  const t = await getTranslations("adminInsights.pages.leaderboard");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminLeaderboardContent />
    </Box>
  );
}
