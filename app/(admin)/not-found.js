import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import Link from "next/link";

export default async function AdminNotFound() {
  const t = await getTranslations("adminOrg.pages.notFound");
  return (
    <Box className="flex flex-1 flex-col items-center justify-center h-full min-h-[calc(100vh-3.5rem)]">
      <Text as="h1" className="text-6xl font-extrabold text-muted-foreground/30">404</Text>
      <Text as="h2" className="text-xl mt-2">{t("title")}</Text>
      <Text as="p" className="text-sm text-muted-foreground mt-1">
        {t("body")}
      </Text>
      <Button asChild className="mt-6" variant="outline">
        <Link href="/admin/dashboard">{t("back")}</Link>
      </Button>
    </Box>
  );
}
