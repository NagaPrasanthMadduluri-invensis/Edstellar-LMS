import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { CommunityContent } from "@/components/learner/community-content";

export default async function CommunityPage() {
  const t = await getTranslations("community.page");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <CommunityContent />
    </Box>
  );
}
