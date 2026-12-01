import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { MyDataContent } from "@/components/learner/my-data-content";

export default async function MyDataPage() {
  const t = await getTranslations("account.myData.page");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <MyDataContent />
    </Box>
  );
}
