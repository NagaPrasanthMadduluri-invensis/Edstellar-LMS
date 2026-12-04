import Box from "@/components/ui/box";

export default function OnboardingLoading() {
  return <Box className="min-h-screen bg-surface-2" role="status" aria-busy="true" aria-label="Loading onboarding" />;
}
