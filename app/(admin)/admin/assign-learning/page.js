import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AssignLearning } from "@/components/admin/assign-learning";
import { MoreTimeRequests } from "@/components/admin/more-time-requests";

export default async function AdminAssignLearningPage() {
  const t = await getTranslations("adminLibrary.page");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      {/* Learners asking for more time on an overdue course (0098). */}
      <MoreTimeRequests />
      <AssignLearning />
    </Box>
  );
}
