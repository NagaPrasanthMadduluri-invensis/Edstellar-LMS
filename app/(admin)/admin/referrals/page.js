import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { ReferralsContent } from "@/components/admin/referrals-content";

export default async function AdminReferralsPage() {
  const t = await getTranslations("adminOrg.pages.referrals");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <ReferralsContent />
    </Box>
  );
}
