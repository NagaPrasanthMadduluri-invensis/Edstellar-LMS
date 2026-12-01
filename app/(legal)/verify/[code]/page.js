import { getTranslations } from "next-intl/server";
import { CertificateVerify } from "@/components/shared/certificate-verify";

export async function generateMetadata() {
  const t = await getTranslations("progress.verify");
  return { title: t("metaTitle"), description: t("metaDescription") };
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
