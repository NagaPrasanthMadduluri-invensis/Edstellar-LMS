"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertCircle } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { ADJUST_REASON_MAX, adjustmentError, previewTotal } from "@/lib/scoring";

/**
 * Give or take points by hand for one learner (POST /api/admin/scoring/adjustments).
 *
 * `learner` is `{ id, name }`. `currentTotal` is the learner's all-time points
 * when the screen knows it (the Leaderboard does); null when it does not (the
 * People list), in which case the server does the same-total and below-zero
 * checks and the dialog shows their message. `onDone({ adjustment, total })`.
 */
export function AdjustPointsDialog({ learner, currentTotal = null, open, onClose, onDone }) {
  const t = useTranslations("adminInsights.adjust");
  const [mode, setMode] = useState("add");
  const [points, setPoints] = useState("");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState(null);

  // A fresh form every time the dialog opens for a learner.
  useEffect(() => {
    if (open) {
      setMode("add"); setPoints(""); setReason(""); setTouched(false); setServerError(null);
    }
  }, [open, learner?.id]);

  const known = typeof currentTotal === "number";
  const problem = adjustmentError(mode, known ? currentTotal : null, points, reason);
  const preview = known ? previewTotal(mode, currentTotal, points) : null;
  const shown = touched ? problem : null;
  // The first problem names a field; reason problems sit under the reason.
  const reasonProblem = shown === "reasonRequired" || shown === "reasonLong" ? shown : null;
  const pointsProblem = shown && !reasonProblem ? shown : null;

  async function submit(e) {
    e.preventDefault();
    setTouched(true);
    if (problem || !learner) return;
    setBusy(true);
    setServerError(null);
    try {
      const res = await apiClient("/api/admin/scoring/adjustments", {
        method: "POST",
        body: { userId: learner.id, mode, points: Number(points.trim()), reason: reason.trim() },
      });
      onDone?.(res);
      onClose();
    } catch (err) {
      setServerError(err.message || t("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {learner?.name ? t("for", { name: learner.name }) : ""}
            {known && ` · ${t("current", { n: currentTotal })}`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <Box role="group" aria-label={t("mode.label")} className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-3 p-1">
            {["add", "set"].map((m) => (
              <Button
                key={m}
                type="button"
                variant="ghost"
                aria-pressed={mode === m}
                onClick={() => { setMode(m); setPoints(""); }}
                className={cn(
                  "h-11 text-sm md:h-9",
                  mode === m ? "bg-surface font-semibold text-navy shadow-sm hover:bg-surface" : "text-text-2",
                )}
              >
                {t(`mode.${m}`)}
              </Button>
            ))}
          </Box>

          <Box className="space-y-1.5">
            <Label htmlFor="adjust-points">{mode === "add" ? t("addLabel") : t("setLabel")}</Label>
            <Input
              id="adjust-points"
              type="text"
              inputMode={mode === "add" ? "text" : "numeric"}
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              aria-invalid={Boolean(pointsProblem)}
              aria-describedby="adjust-points-hint"
              className="h-11 md:h-9"
              autoComplete="off"
            />
            {pointsProblem ? (
              <Text as="p" id="adjust-points-hint" className="text-xs text-error">{t(`error.${pointsProblem}`)}</Text>
            ) : (
              <Text as="p" id="adjust-points-hint" className="text-xs text-text-3">
                {mode === "add" ? t("addHint") : ""}
              </Text>
            )}
            {preview !== null && (
              <Text as="p" aria-live="polite" className={cn("text-sm font-semibold", preview < 0 ? "text-error" : "text-navy")}>
                {t("preview", { n: preview })}
              </Text>
            )}
          </Box>

          <Box className="space-y-1.5">
            <Label htmlFor="adjust-reason">{t("reasonLabel")}</Label>
            <Textarea
              id="adjust-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={ADJUST_REASON_MAX + 50}
              aria-invalid={Boolean(reasonProblem)}
              aria-describedby="adjust-reason-hint"
              rows={3}
            />
            <Box className="flex items-start justify-between gap-3">
              <Text as="p" id="adjust-reason-hint" className={cn("text-xs", reasonProblem ? "text-error" : "text-text-3")}>
                {reasonProblem ? t(`error.${reasonProblem}`) : t("reasonHint")}
              </Text>
              <Text as="span" className={cn("shrink-0 text-xs", reason.trim().length > ADJUST_REASON_MAX ? "text-error" : "text-text-3")}>
                {t("counter", { n: reason.trim().length })}
              </Text>
            </Box>
          </Box>

          {serverError && (
            <Box role="alert" className="flex items-start gap-2 rounded-lg border border-error/30 bg-error/10 p-3 text-sm text-error">
              <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              <Text as="p">{serverError}</Text>
            </Box>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" className="h-11 md:h-9" disabled={busy} onClick={onClose}>
              {t("cancel")}
            </Button>
            <Button type="submit" className="h-11 md:h-9" disabled={busy}>
              {busy ? t("saving") : t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
