import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { MySessionsContent } from "@/components/learner/my-sessions-content";

export default async function MySessionsPage() {
  const t = await getTranslations("sessions.pages.mySessions");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <MySessionsContent />
    </Box>
  );
}
