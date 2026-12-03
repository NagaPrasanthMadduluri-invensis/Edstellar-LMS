import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AchievementsContent } from "@/components/learner/achievements-content";

export default async function AchievementsPage() {
  const t = await getTranslations("progress.achievements.page");
  return (
    <Box className="space-y-6">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} emphasis={t("emphasis")} summary={t("summary")} />
      <AchievementsContent />
    </Box>
  );
}
