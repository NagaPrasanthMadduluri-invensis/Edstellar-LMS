import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { TrainerTrainingCalendar } from "@/components/trainer/trainer-training-calendar";

export default async function TrainerCalendarPage() {
  const t = await getTranslations("trainer.pages.calendar");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <TrainerTrainingCalendar />
    </Box>
  );
}
