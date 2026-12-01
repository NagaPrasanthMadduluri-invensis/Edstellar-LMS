import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Card, CardContent } from "@/components/ui/card";
import { PRODUCT_BY, PRODUCT_NAME } from "@/lib/brand";
import { CURRENT_PRIVACY_VERSION } from "@/lib/consent";

export async function generateMetadata() {
  const t = await getTranslations("account.privacyPage");
  return {
    title: t("title"),
    description:
      "How Spectra LMS collects, uses, discloses and protects personal data, and your rights under applicable data-protection law.",
  };
}

/**
 * Public privacy policy. Server Component — static, no session required (the
 * consent screen, the My Data page and the data-request emails link here, and a
 * privacy policy must be readable by anyone).
 *
 * Structured to the standard a data-protection notice follows and written to
 * the laws that govern this deployment: Singapore's PDPA 2012, India's DPDP Act
 * 2023 (the platform is hosted in India), and the EU/UK GDPR where those apply.
 * It is a complete template; each organization should have its DPO/legal team
 * confirm the specifics (retention periods, DPO contact, sub-processors) before
 * publishing it as their binding notice.
 */
export default async function PrivacyPolicyPage() {
  const t = await getTranslations("account.privacyPage");
  const p = await getTranslations("privacy");
  const locale = await getLocale();
  // Bold and link tags used inside the policy sentences.
  const rich = {
    b: (chunks) => <b>{chunks}</b>,
    link: (chunks) => (
      <Link
        href="/my-data"
        className="font-medium text-accent-blue underline-offset-2 hover:underline"
      >
        {chunks}
      </Link>
    ),
  };
  return (
    <>
      <Box className="mb-6 text-center">
        <Text as="p" className="text-2xl font-bold leading-none text-ink">
          {PRODUCT_NAME}
        </Text>
        <Text
          as="p"
          className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-text-3"
        >
          {PRODUCT_BY}
        </Text>
      </Box>

      <Card>
        <CardContent className="space-y-6 px-6 py-6 sm:px-8 sm:py-8">
          <Box>
            <Text as="h1" className="text-2xl font-bold text-ink">
              {t("title")}
            </Text>
            <Text as="p" className="mt-1 text-[12px] text-text-3">
              {t("versionLine", { version: CURRENT_PRIVACY_VERSION })}
            </Text>
          </Box>

          {locale !== "en" && (
            <Text as="p" className="border-s-2 border-accent-blue bg-accent-tint px-3 py-2 text-[12px] leading-relaxed text-text-2">
              {p("translationNotice")}
            </Text>
          )}

          <Text as="p" className="text-[13px] leading-relaxed text-text-2">
            {p("intro", { product: PRODUCT_NAME })}
          </Text>

          <Section title={p("s1.title")}>{p("s1.body", { product: PRODUCT_NAME })}</Section>

          <Section title={p("s2.title")}>{p.rich("s2.body", rich)}</Section>

          <Section title={p("s3.title")}>
            {p("s3.intro")}
            <List items={[p("s3.i1"), p("s3.i2"), p("s3.i3")]} />
            {p("s3.outro")}
          </Section>

          <Section title={p("s4.title")}>
            <List items={[p("s4.i1"), p("s4.i2"), p("s4.i3"), p("s4.i4")]} />
            {p("s4.outro")}
          </Section>

          <Section title={p("s5.title")}>{p("s5.body")}</Section>

          <Section title={p("s6.title")}>{p.rich("s6.body", rich)}</Section>

          <Section title={p("s7.title")}>{p.rich("s7.body", rich)}</Section>

          <Section title={p("s8.title")}>
            {p("s8.intro")}
            <List items={[p("s8.i1"), p("s8.i2"), p("s8.i3")]} />
            {p("s8.outro")}
          </Section>

          <Section title={p("s9.title")}>{p("s9.body")}</Section>

          <Section title={p("s10.title")}>{p("s10.body")}</Section>

          <Section title={p("s11.title")}>{p("s11.body")}</Section>

          <Section title={p("s12.title")}>
            {p("s12.intro")}
            <List items={[p("s12.i1"), p("s12.i2"), p("s12.i3"), p("s12.i4"), p("s12.i5")]} />
            {p.rich("s12.outro", rich)}
          </Section>

          <Section title={p("s13.title")}>{p("s13.body")}</Section>

          <Section title={p("s14.title")}>{p("s14.body")}</Section>

          <Section title={p("s15.title")}>
            {p("s15.body", { version: CURRENT_PRIVACY_VERSION })}
          </Section>

          <Section title={p("s16.title")}>{p("s16.body")}</Section>

          <Box className="border-t border-line pt-4">
            <Text as="p" className="text-[11px] text-text-3">
              {p("template")}
            </Text>
          </Box>

          <Box className="flex flex-wrap gap-4">
            <Link
              href="/login"
              className="text-[13px] font-medium text-accent-blue underline-offset-2 hover:underline"
            >
              {t("backToSignIn")}
            </Link>
            <Link
              href="/my-data"
              className="text-[13px] font-medium text-accent-blue underline-offset-2 hover:underline"
            >
              {t("goToMyData")}
            </Link>
          </Box>
        </CardContent>
      </Card>
    </>
  );
}

function Section({ title, children }) {
  return (
    <Box className="space-y-2">
      <Text as="h2" className="text-[15px] font-semibold text-ink">
        {title}
      </Text>
      <Text as="div" className="text-[13px] leading-relaxed text-text-2">
        {children}
      </Text>
    </Box>
  );
}

function List({ items }) {
  return (
    <Box as="ul" className="mt-1.5 list-disc space-y-1 ps-5">
      {items.map((item) => (
        <Text key={item} as="li" className="text-[13px] leading-relaxed text-text-2">
          {item}
        </Text>
      ))}
    </Box>
  );
}
