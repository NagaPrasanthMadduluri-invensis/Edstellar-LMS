import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { MyCoursesContent } from "@/components/learner/my-courses-content";

export default async function MyCoursesPage() {
  const t = await getTranslations("courses.myCourses.header");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <MyCoursesContent />
    </Box>
  );
}
