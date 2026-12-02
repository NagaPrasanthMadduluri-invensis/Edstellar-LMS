"use client";

import { useTranslations } from "next-intl";
import { ExternalLink } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAppFormatter } from "@/lib/use-app-formatter";

/**
 * My Courses > External completions (xAPI receive, 0090). Learning finished
 * outside Spectra LMS and sent by the organisation's connected tools. Kept in
 * its own tab (owner decision X2) and says plainly that Spectra issues no
 * certificate for it: the provider's own certificate is the record.
 */
export function ExternalCompletions({ data, error }) {
  const t = useTranslations("integrations.learner");
  const format = useAppFormatter();

  if (error) return <Card className="p-6 text-sm text-danger" role="alert">{t("loadError")}</Card>;
  if (!data) return <Skeleton className="h-40 w-full rounded-lg" />;

  return (
    <Box className="space-y-4">
      <Card className="flex-row items-start gap-3 border-accent-blue/20 bg-accent-tint p-4">
        <ExternalLink className="mt-0.5 size-4 shrink-0 text-accent-blue" aria-hidden />
        <Text as="p" className="text-sm text-text-2">{t("note")}</Text>
      </Card>
      {data.length === 0 ? (
        <Card className="border-dashed p-10 text-center">
          <Text as="p" className="mx-auto max-w-md text-sm text-text-2">{t("empty")}</Text>
        </Card>
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <Box className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-2 text-xs text-text-2">
                <tr>
                  {["title", "provider", "completed", "hours", "score"].map((c) => (
                    <th key={c} className="px-4 py-2 text-start font-semibold">{t(`col.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c.id} data-testid="external-completion-row" className="border-t border-line">
                    <td className="px-4 py-3">
                      <Text as="span" className="block text-sm font-medium text-ink">{c.title}</Text>
                      <Text as="span" className="block text-xs text-text-3">{t("noCertificate")}</Text>
                    </td>
                    <td className="px-4 py-3">{c.provider}</td>
                    <td className="whitespace-nowrap px-4 py-3">{format.dateTime(new Date(c.completedAt), { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="px-4 py-3 font-mono">{c.hours}</td>
                    <td className="px-4 py-3 font-mono">{c.score === null ? <span className="text-text-3">{t("noScore")}</span> : `${c.score}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Box>
        </Card>
      )}
    </Box>
  );
}
