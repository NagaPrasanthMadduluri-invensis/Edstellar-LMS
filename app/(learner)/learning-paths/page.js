import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { LearningPathsContent } from "@/components/learner/learning-paths-content";

export default async function LearningPathsPage() {
  const t = await getTranslations("courses.paths.header");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <LearningPathsContent />
    </Box>
  );
}
