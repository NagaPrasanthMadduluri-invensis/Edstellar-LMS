import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminEmployeesContent } from "@/components/admin/admin-employees-content";

export default async function AdminUsersPage() {
  const t = await getTranslations("adminPeople.users.header");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminEmployeesContent />
    </Box>
  );
}
