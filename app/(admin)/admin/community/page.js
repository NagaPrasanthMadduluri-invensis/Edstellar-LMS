import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { CommunityModeration } from "@/components/admin/community-moderation";

export default async function AdminCommunityPage() {
  const t = await getTranslations("adminEngage.pages.community");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <CommunityModeration />
    </Box>
  );
}
