import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminScormContent } from "@/components/admin/admin-scorm-content";

export default async function AdminScormPage() {
  const t = await getTranslations("adminContent.pages");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("scorm.title")}
        emphasis={t("scorm.emphasis")}
        summary={t("scorm.summary")}
      />
      <AdminScormContent />
    </Box>
  );
}
