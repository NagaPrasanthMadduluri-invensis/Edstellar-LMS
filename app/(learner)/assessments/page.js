import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { LearnerAssessmentsContent } from "@/components/learner/learner-assessments-content";

export default async function AssessmentsPage() {
  const t = await getTranslations("lessons.assessmentsPage");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <LearnerAssessmentsContent />
    </Box>
  );
}
