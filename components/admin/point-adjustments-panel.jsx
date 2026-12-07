"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Undo2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { formatDay } from "@/lib/dates";
import { signedPoints } from "@/lib/scoring";

const PAGE = 20;

/**
 * Recent manual adjustments with Undo (GET /api/admin/scoring/adjustments,
 * POST .../:id/undo). `refreshKey` changes when a new adjustment was made
 * elsewhere on the page, so the list reloads. `onChanged()` fires after an undo
 * so the Leaderboard totals reload.
 */
export function PointAdjustmentsPanel({ refreshKey = 0, onChanged }) {
  const t = useTranslations("adminInsights.adjustments");
  const locale = useLocale();
  const dateLocale = locale === "en" ? "en-IN" : locale;
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [undoError, setUndoError] = useState(null);
  const [undoneNote, setUndoneNote] = useState(null);

  const load = useCallback(() => {
    setError(null);
    return apiClient(`/api/admin/scoring/adjustments?limit=${PAGE}&offset=0`)
      .then((d) => { setRows(d.adjustments ?? []); setTotal(d.total ?? 0); })
      .catch((e) => setError(e.message || t("loadError")));
  }, [t]);

  useEffect(() => { load(); }, [load, refreshKey]);

  async function more() {
    setLoadingMore(true);
    try {
      const d = await apiClient(`/api/admin/scoring/adjustments?limit=${PAGE}&offset=${rows.length}`);
      setRows((r) => [...r, ...(d.adjustments ?? [])]);
      setTotal(d.total ?? total);
    } catch (e) {
      setError(e.message || t("loadError"));
    } finally {
      setLoadingMore(false);
    }
  }

  async function undo() {
    if (!target) return;
    setBusy(true);
    setUndoError(null);
    try {
      await apiClient(`/api/admin/scoring/adjustments/${target.id}/undo`, { method: "POST" });
      setTarget(null);
      setUndoneNote(t("undoSuccess"));
      await load();
      onChanged?.();
    } catch (e) {
      // 409 "Already undone", 422 below zero, and so on, in the server's words.
      setUndoError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <Box className="flex flex-wrap items-baseline justify-between gap-2 border-b px-6 py-4">
        <Box>
          <Text as="h3" className="text-base font-bold">{t("title")}</Text>
          <Text as="p" className="text-xs text-muted-foreground">{t("sub")}</Text>
        </Box>
        {rows && total > 0 && <Text as="span" className="text-xs text-text-3">{t("total", { count: total })}</Text>}
      </Box>

      <Text as="p" role="status" className={undoneNote ? "border-b bg-success/10 px-6 py-2 text-sm text-success" : "sr-only"}>
        {undoneNote}
      </Text>

      {error ? (
        <Text as="p" role="alert" className="px-6 py-6 text-sm text-error">{error}</Text>
      ) : !rows ? (
        <Box className="space-y-2 p-4">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
        </Box>
      ) : rows.length === 0 ? (
        <Text as="p" className="px-6 py-8 text-center text-sm text-muted-foreground">{t("empty")}</Text>
      ) : (
        <ul>
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-6 py-3 last:border-b-0">
              <Text
                as="span"
                className={cn("w-16 shrink-0 text-sm font-bold", a.delta > 0 ? "text-navy" : "text-error")}
              >
                {signedPoints(a.delta)}
              </Text>
              <Box className="min-w-0 flex-1 basis-56">
                <Text as="p" className="truncate text-sm font-semibold">{a.learnerName}</Text>
                <Text as="p" className="text-xs text-text-2 [overflow-wrap:anywhere]">{a.reason}</Text>
                <Text as="p" className="text-[11px] text-text-3">
                  {t("by", { name: a.createdBy?.name ?? "-", date: formatDay(a.createdAt, dateLocale) })}
                </Text>
              </Box>
              {a.reversesId ? (
                <Badge className="border-line bg-surface-2 text-[10px] text-text-2">{t("undoRow")}</Badge>
              ) : a.reversed ? (
                <Badge className="border-line bg-surface-2 text-[10px] text-text-2">{t("undone")}</Badge>
              ) : (
                <Button
                  variant="outline"
                  className="h-11 gap-1.5 md:h-9"
                  aria-label={`${t("undoLabel")}: ${a.learnerName} ${signedPoints(a.delta)}`}
                  onClick={() => { setUndoError(null); setUndoneNote(null); setTarget(a); }}
                >
                  <Undo2 aria-hidden className="h-4 w-4" />{t("undo")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {rows && rows.length < total && (
        <Box className="border-t px-6 py-3 text-center">
          <Button variant="ghost" className="h-11 md:h-9" disabled={loadingMore} onClick={more}>{t("more")}</Button>
        </Box>
      )}

      <AlertDialog open={Boolean(target)} onOpenChange={(o) => { if (!o && !busy) setTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("undoTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {target ? t("undoBody", { name: target.learnerName, delta: signedPoints(-target.delta) }) : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {undoError && <Text as="p" role="alert" className="text-sm text-error">{undoError}</Text>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("undoCancel")}</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={undo}>{t("undoConfirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
