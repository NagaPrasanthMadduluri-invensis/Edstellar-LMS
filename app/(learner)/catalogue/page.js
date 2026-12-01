import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { CourseCatalogueContent } from "@/components/learner/course-catalogue-content";

export default async function CataloguePage() {
  const t = await getTranslations("courses.catalogue.header");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <CourseCatalogueContent />
    </Box>
  );
}
