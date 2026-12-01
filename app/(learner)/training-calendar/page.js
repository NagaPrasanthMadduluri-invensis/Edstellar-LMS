import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { LearnerTrainingCalendar } from "@/components/learner/learner-training-calendar";

export default async function TrainingCalendarPage() {
  const t = await getTranslations("sessions.pages.trainingCalendar");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <LearnerTrainingCalendar />
    </Box>
  );
}
