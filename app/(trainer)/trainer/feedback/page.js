import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { TrainerFeedbackContent } from "@/components/trainer/trainer-feedback-content";

export default async function TrainerFeedbackPage() {
  const t = await getTranslations("trainer.pages.feedback");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <TrainerFeedbackContent />
    </Box>
  );
}
