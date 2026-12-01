import { getTranslations } from "next-intl/server";
import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { ChangePasswordContent } from "@/components/shared/change-password-content";

/**
 * The same screen the learner portal uses. It lives in `components/shared/`
 * because changing your own password is not portal-specific work — TASTE §1.2
 * forbids one portal importing another's components, and this used to sit
 * under `components/learner/`.
 */
export default async function TrainerChangePasswordPage() {
  const t = await getTranslations("trainer.pages.changePassword");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      <ChangePasswordContent />
    </Box>
  );
}
