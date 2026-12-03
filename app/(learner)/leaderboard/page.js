import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { LeaderboardContent } from "@/components/learner/leaderboard-content";

export default async function LeaderboardPage() {
  const t = await getTranslations("progress.leaderboard.page");
  return (
    <Box className="space-y-6">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} emphasis={t("emphasis")} summary={t("summary")} />
      <LeaderboardContent />
    </Box>
  );
}
