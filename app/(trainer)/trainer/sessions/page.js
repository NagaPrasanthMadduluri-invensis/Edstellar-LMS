import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { TrainerSessionsContent } from "@/components/trainer/trainer-sessions-content";

export default async function TrainerSessionsPage() {
  const t = await getTranslations("trainer.pages.sessions");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <TrainerSessionsContent />
    </Box>
  );
}
