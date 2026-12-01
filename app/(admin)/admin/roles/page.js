import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminRolesContent } from "@/components/admin/admin-roles-content";

export default async function AdminRolesPage() {
  const t = await getTranslations("adminPeople.roles.header");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <AdminRolesContent />
    </Box>
  );
}
