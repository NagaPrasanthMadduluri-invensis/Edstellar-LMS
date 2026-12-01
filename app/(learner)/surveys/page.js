import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { SurveysContent } from "@/components/learner/surveys-content";

export default async function SurveysPage() {
  const t = await getTranslations("sessions.pages.surveys");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <SurveysContent />
    </Box>
  );
}
