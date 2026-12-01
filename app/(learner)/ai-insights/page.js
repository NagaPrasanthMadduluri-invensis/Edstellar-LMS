import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { LearnerAiReport } from "@/components/learner/ai-report/learner-ai-report";
import { LearnerInsightsCharts } from "@/components/learner/learner-insights-charts";
import { EngagementVsLearning } from "@/components/shared/engagement-vs-learning";
import { MySkillsCard } from "@/components/learner/my-skills-card";

/**
 * The learner's AI Insights page (rebuilt 2026-12-01): the AI LEARNING REPORT
 * on top (written by the model, open by default), then "The numbers behind
 * it", the learner's real figures drawn by the page itself, so a reader can
 * always tell the model's prose from the record it was written from.
 */
export default async function LearnerAiInsightsPage() {
  const t = await getTranslations("dashboard.aiReport");
  return (
    <Box className="space-y-8 pb-8">
      <LearnerAiReport />
      <Box as="section" aria-labelledby="ai-data" className="space-y-4">
        <Box>
          <Text as="h2" id="ai-data" className="text-[20px] font-semibold text-ink">{t("data")}</Text>
          <Text as="p" className="mt-0.5 text-[12.5px] text-text-2">{t("dataNote")}</Text>
        </Box>
        <LearnerInsightsCharts />
        <MySkillsCard />
        <EngagementVsLearning scope="learner" />
      </Box>
    </Box>
  );
}
