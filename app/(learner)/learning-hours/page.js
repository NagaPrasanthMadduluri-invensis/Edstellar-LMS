import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { LearningHoursContent } from "@/components/learner/learning-hours-content";

export default async function LearningHoursPage() {
  const t = await getTranslations("progress.learningHours");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <LearningHoursContent />
    </Box>
  );
}
