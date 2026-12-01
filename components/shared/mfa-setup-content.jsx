"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { LogOut, ShieldCheck } from "lucide-react";
import { PRODUCT_BY, PRODUCT_NAME } from "@/lib/brand";
import { Card } from "@/components/ui/card";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { TwoFactorSection } from "@/components/shared/two-factor-section";

/**
 * Where an admin without two-step sign-in is held (2026-11-18). One job: set
 * it up. The same panel as My Profile (its "page" variant), so the two flows
 * cannot drift; once the recovery codes are saved, a hard navigation to `/`
 * re-runs every layout against the new state (the same reason the consent
 * page uses one).
 *
 * Laid out the standard way (2026-11-27): the product mark, a heading with a
 * one-line lead, a short "why" note, the steps with the methods as option
 * cards, and a footer with the way out.
 */
export function MfaSetupContent() {
  const t = useTranslations("auth.mfaSetup");
  return (
    <Card className="w-full max-w-2xl gap-0 overflow-hidden py-0">
      {/* Product mark */}
      <Box className="border-b border-line px-6 py-4 text-center">
        <Text as="p" className="text-[15px] font-bold leading-none text-ink">{PRODUCT_NAME}</Text>
        <Text as="p" className="mt-1 text-[10px] font-medium uppercase tracking-[0.2em] text-text-3">
          {PRODUCT_BY}
        </Text>
      </Box>

      {/* Heading and lead */}
      <Box className="flex items-start gap-3.5 px-6 pt-6">
        <Text as="span" className="tile-accent flex size-11 shrink-0 items-center justify-center rounded-lg">
          <ShieldCheck className="size-5" />
        </Text>
        <Box className="min-w-0">
          <Text as="h1" className="text-xl font-semibold leading-tight text-ink">
            {t("title")}
          </Text>
          <Text as="p" className="mt-1 text-[13px] leading-relaxed text-text-2">
            {t("lead")}
          </Text>
        </Box>
      </Box>

      {/* Why */}
      <Box className="mx-6 mt-4 rounded-md border-s-2 border-accent-blue bg-accent-tint px-3.5 py-2.5">
        <Text as="p" className="text-[12px] leading-relaxed text-text-2">
          <Text as="span" className="text-[12px] font-semibold text-ink">{t("whyLabel")} </Text>
          {t("whyBody")}
        </Text>
      </Box>

      {/* Steps and methods */}
      <TwoFactorSection variant="page" onComplete={() => window.location.assign("/")} />

      {/* Footer */}
      <Box className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2 px-6 py-3">
        <Text as="p" className="text-[11.5px] text-text-3">
          {t("switchLater")}
        </Text>
        <Link
          href="/logout"
          className="inline-flex items-center gap-1.5 text-[12px] text-text-3 underline-offset-2 hover:text-ink hover:underline"
        >
          <LogOut className="size-3.5" />
          {t("signOutInstead")}
        </Link>
      </Box>
    </Card>
  );
}
