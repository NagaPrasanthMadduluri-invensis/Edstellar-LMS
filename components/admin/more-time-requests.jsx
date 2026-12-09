"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CalendarClock, CheckCircle2 } from "lucide-react";

import { ApiError } from "@/lib/api-client";
import { EXTENSION_NOTE_MAX, isFutureDay, tomorrowIso } from "@/lib/due-date-extensions";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/hooks/use-permissions";
import {
  decideExtensionRequest,
  fetchExtensionRequests,
} from "@/services/api/due-date-extensions-api";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { indiaDayOf } from "@/lib/dates";

const PAGE = 20;
const STATUSES = ["pending", "approved", "declined"];
const CHIP = { pending: "chip-warning", approved: "chip-complete", declined: "chip-error" };

function fmtDay(iso, locale) {
  if (!iso) return "";
  // `requested_at` is a timestamp: its India day. A bare YYYY-MM-DD stays as written.
  const day = indiaDayOf(iso) ?? String(iso).slice(0, 10);
  const d = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/**
 * The full "More time requests" list on Assign Learning (`id="more-time"`, the
 * link every notification and the Dashboard panel use). Only for a role
 * holding `assign_learning`, the permission the API checks.
 */
export function MoreTimeRequests() {
  const t = useTranslations("adminLibrary.moreTime");
  const locale = useLocale();
  const { can } = usePermissions();
  const allowed = can("assign_learning");
  const [status, setStatus] = useState("pending");
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [deciding, setDeciding] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(() => {
    if (!allowed) return;
    setError(false);
    fetchExtensionRequests({ status, limit: PAGE, offset })
      .then(setData)
      .catch(() => setError(true));
  }, [allowed, status, offset]);

  useEffect(() => { load(); }, [load]);

  // Notifications link here with #more-time: bring the section into view once it exists.
  useEffect(() => {
    if (data && typeof window !== "undefined" && window.location.hash === "#more-time") {
      document.getElementById("more-time")?.scrollIntoView({ block: "start" });
    }
  }, [data]);

  if (!allowed) return null;

  const counts = data?.counts ?? { pending: 0, approved: 0, declined: 0 };
  const rows = data?.requests ?? [];
  const total = data?.total ?? 0;

  return (
    <Card id="more-time" className="scroll-mt-20 gap-0 py-0" data-testid="more-time-requests">
      <Box className="border-b border-line px-4 py-3">
        <Text as="h2" className="flex items-center gap-2 text-[15px] font-semibold text-ink">
          <CalendarClock aria-hidden className="size-4 text-accent-blue" />
          {t("title")}
        </Text>
        <Text as="p" className="mt-0.5 text-[12px] text-text-2">{t("blurb")}</Text>
        <Box role="tablist" aria-label={t("tabs")} className="mt-3 flex flex-wrap gap-1.5">
          {STATUSES.map((s) => (
            <Button
              key={s}
              role="tab"
              aria-selected={status === s}
              size="sm"
              variant={status === s ? "default" : "outline"}
              className="cursor-pointer"
              onClick={() => { setStatus(s); setOffset(0); }}
            >
              {s === "pending" ? t("pending", { count: counts.pending }) : t(s)}
            </Button>
          ))}
        </Box>
      </Box>

      {notice && (
        <Box role="status" className="flex items-center gap-2 border-b border-line bg-success/10 px-4 py-2">
          <CheckCircle2 aria-hidden className="size-4 text-success" />
          <Text as="p" className="text-[13px] text-success">{notice}</Text>
        </Box>
      )}

      {error ? (
        <Box className="flex items-center gap-3 px-4 py-4">
          <Text as="p" className="text-[13px] text-danger">{t("loadFailed")}</Text>
          <Button size="sm" variant="outline" onClick={load}>{t("retry")}</Button>
        </Box>
      ) : !data ? (
        <Box className="px-4 py-4"><Text as="p" className="text-[13px] text-text-3">…</Text></Box>
      ) : rows.length === 0 ? (
        <Box className="px-4 py-5">
          <Text as="p" className="text-[13px] text-text-2">
            {t(status === "pending" ? "emptyPending" : status === "approved" ? "emptyApproved" : "emptyDeclined")}
          </Text>
        </Box>
      ) : (
        <Box as="ul" className="divide-y divide-line">
          {rows.map((r) => (
            <Box as="li" key={r.id} className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-start md:justify-between" data-testid="more-time-row">
              <Box className="min-w-0 space-y-1">
                <Text as="p" className="text-[13px] font-semibold text-ink">
                  {r.learner.name}
                  <Text as="span" className="ms-2 font-normal text-text-3">{r.learner.department ?? r.learner.email}</Text>
                </Text>
                <Text as="p" className="text-[13px] text-text-2">
                  {r.course.name}
                  {" · "}{t("dueAtRequest", { date: fmtDay(r.due_date_at_request, locale) })}
                  {" · "}{t("progress", { pct: r.progress_pct })}
                </Text>
                <Text as="p" className="whitespace-pre-line break-words text-[13px] text-ink">
                  <Text as="span" className="font-semibold">{t("reason")}: </Text>{r.reason}
                </Text>
                <Text as="p" className="text-[11px] text-text-3">
                  {t("asked", { date: fmtDay(r.requested_at, locale) })}
                  {" · "}{t("used", { used: r.requests_used, limit: r.requests_limit })}
                  {r.decided_by_name && <>{" · "}{t("decidedBy", { name: r.decided_by_name })}</>}
                </Text>
                {r.status === "approved" && r.new_due_date && (
                  <Text as="p" className="text-[12px] text-success">{t("approvedUntil", { date: fmtDay(r.new_due_date, locale) })}</Text>
                )}
                {r.decision_note && (
                  <Text as="p" className="text-[12px] text-text-2">{t("declinedNote", { note: r.decision_note })}</Text>
                )}
              </Box>
              <Box className="flex shrink-0 items-center gap-2">
                <Text as="span" className={cn("chip", CHIP[r.status])}>
                  {r.status === "approved" ? t("statusApproved") : r.status === "declined" ? t("statusDeclined") : t("statusPending")}
                </Text>
                {r.status === "pending" && (
                  <>
                    <Button size="sm" className="cursor-pointer" onClick={() => setDeciding({ row: r, approve: true })}>
                      {t("approve")}
                    </Button>
                    <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => setDeciding({ row: r, approve: false })}>
                      {t("decline")}
                    </Button>
                  </>
                )}
              </Box>
            </Box>
          ))}
        </Box>
      )}

      {total > PAGE && (
        <Box className="flex items-center justify-between border-t border-line px-4 py-2">
          <Text as="span" className="text-[12px] text-text-3">
            {t("range", { from: offset + 1, to: Math.min(offset + PAGE, total), total })}
          </Text>
          <Box className="flex gap-2">
            <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>{t("previous")}</Button>
            <Button size="sm" variant="outline" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>{t("next")}</Button>
          </Box>
        </Box>
      )}

      <DecideExtensionDialog
        deciding={deciding}
        onClose={() => setDeciding(null)}
        onDone={(message) => { setDeciding(null); setNotice(message); load(); }}
      />
    </Card>
  );
}

/** Approve (needs a date, tomorrow or later) or decline (optional note). */
export function DecideExtensionDialog({ deciding, onClose, onDone }) {
  const t = useTranslations("adminLibrary.moreTime");
  const locale = useLocale();
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { setDate(""); setNote(""); setError(null); }, [deciding]);

  if (!deciding) return null;
  const { row, approve } = deciding;
  const dateOk = isFutureDay(date);
  const values = { learner: row.learner.name, course: row.course.name };

  async function submit(e) {
    e.preventDefault();
    if (saving || (approve && !dateOk)) return;
    setSaving(true);
    setError(null);
    try {
      const trimmed = note.trim();
      await decideExtensionRequest(row.id, {
        approve,
        dueDate: approve ? date : null,
        note: trimmed === "" ? null : trimmed,
      });
      onDone(approve
        ? t("approvedToast", { ...values, date: fmtDay(date, locale) })
        : t("declinedToast", values));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("failed"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <form onSubmit={submit}>
          <DialogHeader className="surface-dark px-4 py-3">
            <DialogTitle className="text-white">
              {approve ? t("approveTitle", values) : t("declineTitle")}
            </DialogTitle>
            <Text as="p" className="mt-1 text-[12px] text-accent-soft">
              {approve ? t("approveBody", values) : t("declineBody", values)}
            </Text>
          </DialogHeader>
          <Box className="space-y-3 px-4 py-4">
            {error && (
              <Box role="alert" className="border border-danger/40 bg-danger/10 px-3 py-2">
                <Text as="p" className="text-[13px] text-danger">{error}</Text>
              </Box>
            )}
            {approve && (
              <Box className="space-y-1">
                <Label htmlFor="more-time-date" className="text-[12px] font-semibold text-ink">{t("dateLabel")}</Label>
                <Input id="more-time-date" type="date" min={tomorrowIso()} value={date} onChange={(e) => setDate(e.target.value)} />
                <Text as="p" className="text-[11px] text-text-3">{t("dateHint")}</Text>
              </Box>
            )}
            <Box className="space-y-1">
              <Label htmlFor="more-time-note" className="text-[12px] font-semibold text-ink">{t("noteLabel")}</Label>
              <Textarea
                id="more-time-note"
                rows={3}
                maxLength={EXTENSION_NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("notePlaceholder")}
                className="resize-none"
              />
            </Box>
          </Box>
          <DialogFooter className="mx-0 mb-0 border-t border-line bg-surface-2 px-4 py-3">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving} className="cursor-pointer">{t("cancel")}</Button>
            <Button
              type="submit"
              variant={approve ? "default" : "destructive"}
              disabled={saving || (approve && !dateOk)}
              className="cursor-pointer"
            >
              {saving ? t("saving") : approve ? t("confirmApprove") : t("confirmDecline")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Dashboard panel: the five oldest waiting requests and "See all". Renders
 * nothing without `assign_learning` or with nothing waiting.
 */
export function MoreTimeRequestsPanel() {
  const t = useTranslations("adminLibrary.moreTime");
  const locale = useLocale();
  const { can } = usePermissions();
  const allowed = can("assign_learning");
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!allowed) return;
    fetchExtensionRequests({ status: "pending", limit: 5 }).then(setData).catch(() => setData(null));
  }, [allowed]);

  if (!allowed || !data || data.counts.pending === 0) return null;

  return (
    <Card className="gap-0 py-0" data-testid="more-time-panel">
      <Box className="flex items-center justify-between border-b border-line px-4 py-3">
        <Text as="h2" className="flex items-center gap-2 text-[14px] font-semibold text-ink">
          <CalendarClock aria-hidden className="size-4 text-accent-blue" />
          {t("panelTitle")}
        </Text>
        <Text as="span" className="chip chip-warning">{t("panelWaiting", { count: data.counts.pending })}</Text>
      </Box>
      <Box as="ul" className="divide-y divide-line">
        {data.requests.map((r) => (
          <Box as="li" key={r.id} className="px-4 py-2.5">
            <Text as="p" className="text-[13px] font-semibold text-ink">{r.learner.name}</Text>
            <Text as="p" className="truncate text-[12px] text-text-2">
              {r.course.name}{" · "}{t("asked", { date: fmtDay(r.requested_at, locale) })}
            </Text>
          </Box>
        ))}
      </Box>
      <Box className="border-t border-line px-4 py-2.5">
        <Link href="/admin/assign-learning#more-time" className="text-[13px] font-semibold text-accent-blue hover:underline">
          {t("seeAll")}
        </Link>
      </Box>
    </Card>
  );
}
