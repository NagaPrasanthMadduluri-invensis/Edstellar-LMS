"use client";

import { useTranslations } from "next-intl";
import { CertificationApprovals } from "@/components/shared/certification-approvals";
import {
  decideAsManager,
  fetchManagerCertificationQueue,
} from "@/services/api/external-certifications-api";

/**
 * The manager's step, on Team Learning where a manager already works.
 *
 * The question at this step is narrow and the wording says so: did this
 * person actually complete it? Nothing is created by a yes — L&D still has
 * the final call — and the dialog states that, because "Approve" without
 * it reads as the decision rather than the first of two.
 */
export function ManagerCertificationApprovals() {
  const t = useTranslations("sessions.managerApprovals");
  return (
    <CertificationApprovals
      title={t("title")}
      blurb={t("blurb")}
      emptyText={t("emptyText")}
      approveLabel={t("approveLabel")}
      approveConsequence={t("approveConsequence")}
      fetchQueue={fetchManagerCertificationQueue}
      decide={decideAsManager}
    />
  );
}
