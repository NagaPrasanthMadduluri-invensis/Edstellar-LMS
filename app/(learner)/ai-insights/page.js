import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { DashboardAiInsights } from "@/components/learner/dashboard-ai-insights";
import {
  CourseRecommendationsPanel,
  SkillPlanPanel,
} from "@/components/learner/learner-ai-lenses";
import { LearnerInsightsCharts } from "@/components/learner/learner-insights-charts";
import { EngagementVsLearning } from "@/components/shared/engagement-vs-learning";
import { MySkillsCard } from "@/components/learner/my-skills-card";

export default async function LearnerAiInsightsPage() {
  const t = await getTranslations("dashboard.aiPage");
  return (
    <Box className="space-y-5">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <Box className="grid gap-4 md:grid-cols-2">
        <DashboardAiInsights />
        <CourseRecommendationsPanel />
        <SkillPlanPanel />
      </Box>
      <LearnerInsightsCharts />
      <MySkillsCard />
      <EngagementVsLearning scope="learner" />
    </Box>
  );
}
