"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { PageHero } from "@/components/gloss/gloss-pro-parts";
import "@/components/gloss/gloss-pro-onboarding.css";

/**
 * The frame every /onboarding step page wears (Gloss theme): the 1-4 stepper,
 * the hero, a "Back to setup" link, a "Next step" link and a link to the real
 * page that does the job. Look, not do: nothing here, or in the steps, writes.
 */
export const STEPS = [
  { href: "/onboarding/add-learners", label: "Add learners" },
  { href: "/onboarding/preview-course", label: "Preview a course" },
  { href: "/onboarding/review-assign", label: "Review and assign" },
  { href: "/onboarding/track-completion", label: "Track completion" },
];

export function StepFrame({ step, title, emphasis, summary, realHref, realLabel, nextHref, children }) {
  const next = step < STEPS.length ? (nextHref ?? STEPS[step].href) : null;
  return (
    <Box className="sgp-page">
      <Box as="nav" aria-label="Setup steps">
        <Box as="ol" className="sgo-stepper">
          {STEPS.map((s, i) => (
            <Box as="li" key={s.href}>
              <Link href={s.href} aria-current={i + 1 === step ? "step" : undefined}>
                <Text as="span" className="n">{i + 1}</Text>
                <Text as="span" className="text-[length:inherit] text-inherit">{s.label}</Text>
              </Link>
            </Box>
          ))}
        </Box>
      </Box>

      <PageHero
        eyebrow={`Step ${step} of ${STEPS.length}`}
        title={title}
        emphasis={emphasis}
        summary={summary}
        actions={(
          <Link href={realHref} target="_blank" rel="noopener noreferrer" className="sg-btn hero-cta">
            {realLabel} <ExternalLink className="sg-icon" aria-hidden />
            <Text as="span" className="sr-only">(opens in a new tab)</Text>
          </Link>
        )}
        sub="This is a preview. Nothing on this page is saved."
      />

      {children}

      <Box className="sgo-bar">
        <Link href="/onboarding" className="sg-link"><ArrowLeft className="sg-icon" aria-hidden /> Back to setup</Link>
        {next ? (
          <Link href={next} className="sg-btn">Next step <ArrowRight className="sg-icon sg-arrow" aria-hidden /></Link>
        ) : (
          <Link href="/onboarding" className="sg-btn secondary">Finish setup</Link>
        )}
      </Box>
    </Box>
  );
}

export function StepSkeleton() {
  return (
    <Box className="sgo-grid" role="status" aria-busy="true" aria-label="Loading">
      <Box className="sg-skel sgo-skel h-56" />
      <Box className="sg-skel sgo-skel h-56" />
    </Box>
  );
}

export function StepMessage({ children }) {
  return <Box className="sgo-msg" role="status">{children}</Box>;
}
