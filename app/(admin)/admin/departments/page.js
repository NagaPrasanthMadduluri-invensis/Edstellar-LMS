import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminDepartmentsContent } from "@/components/admin/admin-departments-content";

export default async function AdminDepartmentsPage() {
  const t = await getTranslations("adminPeople.departments.header");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminDepartmentsContent />
    </Box>
  );
}
