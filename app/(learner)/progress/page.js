import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { MyProgressContent } from "@/components/learner/my-progress-content";

export default async function ProgressPage() {
  const t = await getTranslations("progress.myProgress");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <MyProgressContent />
    </Box>
  );
}
