import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { EmailDeliveryContent } from "@/components/admin/email-delivery-content";

export default async function AdminEmailPage() {
  const t = await getTranslations("adminOrg.pages.email");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <EmailDeliveryContent />
    </Box>
  );
}
