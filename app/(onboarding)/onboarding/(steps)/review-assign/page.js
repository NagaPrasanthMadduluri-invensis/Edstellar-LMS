import { Suspense } from "react";
import { OnboardingReviewAssign } from "@/components/gloss/onboarding-review-assign";

export const metadata = { title: "Review and assign (onboarding preview)" };

export default function ReviewAssignPage() {
  return <Suspense fallback={null}><OnboardingReviewAssign /></Suspense>;
}
