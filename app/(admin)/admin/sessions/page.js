import { Suspense } from "react";
import { getTranslations } from "next-intl/server";

import Box from "@/components/ui/box";
import { PageHeader } from "@/components/shared/page-header";
import { AdminSessionsContent } from "@/components/admin/admin-sessions-content";

export default async function AdminSessionsPage() {
  const t = await getTranslations("adminSessions.page");
  return (
    <Box className="space-y-6">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        emphasis={t("emphasis")}
        summary={t("summary")}
      />
      {/* The content reads `?session=` to open on a specific session, which
          Next requires a Suspense boundary for. */}
      <Suspense>
        <AdminSessionsContent />
      </Suspense>
    </Box>
  );
}
