import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { LearnerScormContent } from "@/components/learner/learner-scorm-content";

export default async function LearnerScormPage() {
  const t = await getTranslations("lessons.scormPage");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <LearnerScormContent />
    </Box>
  );
}
