"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { BookOpen, ExternalLink } from "lucide-react";

import Text from "@/components/ui/text";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MyCoursesContent } from "@/components/learner/my-courses-content";
import { ExternalCompletions } from "@/components/learner/external-completions";
import { apiClient } from "@/lib/api-client";

/** My Courses with its second tab, External completions (0090). The count rides on the tab. */
export function MyCoursesTabs() {
  const t = useTranslations("integrations.learner.tabs");
  const [tab, setTab] = useState("assigned");
  const [external, setExternal] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    apiClient("/api/learner/external-completions")
      .then((r) => setExternal(r.completions ?? []))
      .catch(() => setError(true));
  }, []);

  return (
    <Tabs value={tab} onValueChange={setTab} className="gap-5">
      <TabsList className="h-10 p-1">
        <TabsTrigger value="assigned" className="h-8 gap-2 px-3 text-[13px]">
          <BookOpen className="size-4" />
          {t("assigned")}
        </TabsTrigger>
        <TabsTrigger value="external" className="h-8 gap-2 px-3 text-[13px]">
          <ExternalLink className="size-4" />
          {t("external")}
          {external && (
            <Text as="span" className="rounded-full bg-surface-3 px-1.5 font-mono text-[10.5px] font-bold text-text-2">{external.length}</Text>
          )}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="assigned"><MyCoursesContent /></TabsContent>
      <TabsContent value="external"><ExternalCompletions data={external} error={error} /></TabsContent>
    </Tabs>
  );
}
