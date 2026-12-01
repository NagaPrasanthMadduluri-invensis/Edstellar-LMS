import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { ActivityLog } from "@/components/shared/activity-log";

export default async function AdminActivityPage() {
  const t = await getTranslations("adminInsights.pages.activity");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <ActivityLog base="admin" />
    </Box>
  );
}
