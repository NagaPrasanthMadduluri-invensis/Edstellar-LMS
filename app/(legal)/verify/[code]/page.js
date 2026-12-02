import { getTranslations } from "next-intl/server";
import { CertificateVerify } from "@/components/shared/certificate-verify";
import { PRODUCT_NAME } from "@/lib/brand";

// Server-side hop to the API, the same pair lib/session.js uses.
const API = (process.env.SERVER_API_URL || process.env.NEXT_PUBLIC_SERVER_URL || "").replace(/\/+$/, "");

async function fetchVerification(code) {
  try {
    const res = await fetch(`${API}/api/certificates/verify/${encodeURIComponent(code)}`, {
      next: { revalidate: 300 },
    });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/**
 * Open Graph and Twitter tags for the credential (2026-12-02), so a "Share on
 * LinkedIn" post shows the course, the issuer and whether it is valid rather
 * than a generic preview. Only what the verify page already shows publicly
 * (CONTEXT.md, Certificate verification): title, issuer, holder, code, status.
 * Any failure falls back to the generic title, never to an error page.
 */
export async function generateMetadata({ params }) {
  const { code } = await params;
  const t = await getTranslations("progress.verify");
  const v = await fetchVerification(code);
  let title = t("metaTitle");
  let description = t("metaDescription");
  if (v?.found && v.valid) {
    title = t("metaCredential", { title: v.title || code, org: v.organizationName || PRODUCT_NAME });
    description = t("metaValid", { org: v.organizationName || PRODUCT_NAME, name: v.learnerName || "", code });
  } else if (v?.found && !v.valid) {
    description = t("metaRevoked", { code });
  }
  return {
    title,
    description,
    openGraph: { title, description, type: "website", siteName: PRODUCT_NAME },
    twitter: { card: "summary", title, description },
  };
}

/**
 * Public certificate verification — reached by scanning the QR printed on a
 * certificate (or opening /verify/:code). Server Component shell; the client
 * component fetches the public, unauthenticated verify endpoint. No session,
 * no sidebar (it renders under the plain (legal) shell).
 */
export default async function VerifyCertificatePage({ params }) {
  const { code } = await params;
  return <CertificateVerify code={code} />;
}
