"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CalendarClock, Lock, Send } from "lucide-react";

import { ApiError } from "@/lib/api-client";
import {
  EXTENSION_REASON_MAX,
  EXTENSION_REASON_MIN,
  reasonError,
} from "@/lib/due-date-extensions";
import { requestMoreTime } from "@/services/api/due-date-extensions-api";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * "Ask for more time": the learner's reason for a course that passed its due
 * date. The server counts the requests (limit in `extension.limit`) and
 * decides; this form only says the rules out loud while the learner types.
 *
 * `onSent(extension)` receives the course's refreshed request history so the
 * caller can switch to the "Request sent" state without a reload.
 */
export function MoreTimeDialog({ courseId, courseName, extension, open, onOpenChange, onSent }) {
  const t = useTranslations("courses.lock.dialog");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const trimmed = reason.trim().length;
  const invalid = reasonError(reason);
  const left = extension?.requestsLeft ?? 0;

  async function send(e) {
    e.preventDefault();
    if (invalid || saving) return;
    setSaving(true);
    setError(null);
    try {
      const d = await requestMoreTime({ courseId, reason: reason.trim() });
      setReason("");
      onOpenChange(false);
      onSent?.(d.extension);
    } catch (err) {
      setError(err instanceof ApiError ? err.errors?.reason || err.message : t("failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <form onSubmit={send}>
          <DialogHeader className="surface-dark px-4 py-3">
            <DialogTitle className="text-white">{t("title")}</DialogTitle>
            <Text as="p" className="mt-1 text-[12px] text-accent-soft">
              {t("intro", { course: courseName ?? "" })}
            </Text>
          </DialogHeader>

          <Box className="space-y-2 px-4 py-4">
            <Text as="p" className="text-[12px] font-semibold text-ink">{t("left", { count: left })}</Text>
            {error && (
              <Box role="alert" className="border border-danger/40 bg-danger/10 px-3 py-2">
                <Text as="p" className="text-[13px] text-danger">{error}</Text>
              </Box>
            )}
            <Label htmlFor="more-time-reason" className="block text-[12px] font-semibold text-ink">
              {t("reasonLabel")}
            </Label>
            <Textarea
              id="more-time-reason"
              rows={4}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={EXTENSION_REASON_MAX + 50}
              placeholder={t("placeholder")}
              aria-invalid={invalid === "long"}
              aria-describedby="more-time-reason-hint"
              className="resize-none"
            />
            <Box id="more-time-reason-hint" className="flex justify-between gap-2">
              <Text as="span" className="text-[11px] text-text-3">
                {trimmed > 0 && invalid === "short" ? t("tooShort", { min: EXTENSION_REASON_MIN }) : ""}
              </Text>
              <Text
                as="span"
                className={`text-[11px] tabular-nums ${invalid === "long" ? "text-danger" : "text-text-3"}`}
                data-testid="more-time-counter"
              >
                {t("counter", { count: trimmed, max: EXTENSION_REASON_MAX })}
              </Text>
            </Box>
          </Box>

          <DialogFooter className="mx-0 mb-0 border-t border-line bg-surface-2 px-4 py-3">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving} className="cursor-pointer">
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={saving || Boolean(invalid)} className="cursor-pointer">
              <Send aria-hidden className="me-1.5 size-3.5 rtl:-scale-x-100" />
              {saving ? t("sending") : t("send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The "this course is locked" notice for the lesson and assessment pages, shown
 * when the API answers 403 COURSE_LOCKED_OVERDUE. It links to the course page,
 * where the request is made.
 */
export function CourseLockedNotice({ courseHref }) {
  const t = useTranslations("lessons.lock");
  return (
    <Box role="alert" className="mx-auto max-w-xl rounded-2xl border border-danger/40 bg-danger/5 p-6 text-center">
      <Lock aria-hidden className="mx-auto h-6 w-6 text-danger" />
      <Text as="h1" className="mt-2 text-lg font-semibold text-ink">{t("title")}</Text>
      <Text as="p" className="mt-1 text-sm text-text-2">{t("body")}</Text>
      <Box className="mt-4 flex flex-wrap justify-center gap-2">
        <Link
          href={`${courseHref}#more-time`}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-accent-blue px-4 text-[14px] font-semibold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue focus-visible:ring-offset-2"
        >
          <CalendarClock aria-hidden className="h-4 w-4" />
          {t("cta")}
        </Link>
        <Link
          href={courseHref}
          className="inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-[14px] font-semibold text-ink transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue"
        >
          {t("back")}
        </Link>
      </Box>
    </Box>
  );
}
