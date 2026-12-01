"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CalendarPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import Text from "@/components/ui/text";
import { buildIcs, downloadIcs, icsFileName, sessionEvents } from "@/lib/ics";
import { cn } from "@/lib/utils";

/**
 * "Add to calendar" for a live session: saves an .ics file holding one event
 * per date the person attends (their own batch for a learner, every sitting
 * for a trainer), which Outlook, Apple Calendar and Google Calendar open.
 *
 * Rendered only when there is a dated sitting to add: a session whose dates
 * are not set yet has nothing a calendar could hold (§10.3.1.2).
 */
export function AddToCalendar({ session, mineOnly = true, size = "sm", variant = "outline", className }) {
  const t = useTranslations("sessions.calendarFile");
  const [failed, setFailed] = useState(false);
  const events = sessionEvents(session, { mineOnly });
  if (!events.length) return null;

  const save = () => {
    setFailed(false);
    try {
      downloadIcs(buildIcs(events, { calendarName: session.title }), icsFileName(session.title));
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <Button
        type="button"
        size={size}
        variant={variant}
        onClick={save}
        className={cn("cursor-pointer gap-1.5", className)}
        title={t("hint", { count: events.length })}
        data-testid="add-to-calendar"
      >
        <CalendarPlus className="size-3.5" aria-hidden />
        {t("add")}
      </Button>
      {failed && (
        <Text as="p" role="alert" className="mt-1 text-[11px] text-error">{t("failed")}</Text>
      )}
    </>
  );
}
