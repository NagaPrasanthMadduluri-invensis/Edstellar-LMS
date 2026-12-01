"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Award, CalendarRange, Download, FileSpreadsheet, FileText, Loader2, MessageSquareText, Star, Users } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { apiClient } from "@/lib/api-client";
import { downloadFile } from "@/lib/download";
import { cn } from "@/lib/utils";
import { DateChangeChip } from "@/components/shared/session-dates";

/**
 * The admin session details additions (2026-11-24): the schedule of every
 * sitting with its seats, every learner's feedback, and the Download Session
 * Report. All three read the server's derived data (`sittings`, the feedback
 * and report routes), so they agree with the calendars and the learner's view.
 */

/** `locale` is the active app locale; English keeps its day-first "5 Nov 2026". */
export function formatDay(iso, locale = "en") {
  if (!iso) return "";
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale === "en" ? "en-GB" : locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** `tFmt` is `useTranslations("sessions.format")`. */
export function formatSpan(start, end, locale, tFmt) {
  if (!start) return tFmt("dateToBeSet");
  return end && end !== start
    ? tFmt("range", { start: formatDay(start, locale), end: formatDay(end, locale) })
    : formatDay(start, locale);
}

export function formatMinutes(min, tFmt) {
  if (!min || min <= 0) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? tFmt("durationHours", { count: h }) : "", m ? tFmt("durationMinutes", { count: m }) : ""].filter(Boolean).join(" ");
}

const SITTING_CHIP = {
  scheduled: "chip-progress",
  pending: "chip-warning",
  completed: "chip-complete",
  cancelled: "chip-error",
};

/** Every sitting of the session: dates, daily times, capacity and seats. */
export function SessionSchedulePanel({ session }) {
  const t = useTranslations("adminSessions.panels");
  const tc = useTranslations("adminSessions.common");
  const tFmt = useTranslations("sessions.format");
  const locale = useLocale();
  const sittings = session?.sittings ?? [];
  if (sittings.length === 0) return null;
  const batched = sittings.some((s) => s.batch_id !== null);
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <Box className="flex items-center gap-2 border-b border-line px-4 py-3">
        <CalendarRange className="h-4 w-4 text-accent-blue" />
        <Text as="h3" className="text-sm font-semibold">{batched ? t("batches", { count: sittings.length }) : t("schedule")}</Text>
      </Box>
      <Box className="overflow-x-auto">
        <Box as="table" className="w-full min-w-[720px] text-[12.5px]">
          <Box as="thead" className="bg-surface-2 text-left text-[10.5px] uppercase tracking-wide text-text-3">
            <Box as="tr">
              {[t("colSitting"), t("colDates"), t("colDailyTime"), t("colDuration"), tc("trainer"), tc("registered"), t("colSeatsLeft"), t("colWaitlist"), tc("status")].map((h, i) => (
                <Box as="th" key={i} className="px-3 py-2 font-semibold">{h}</Box>
              ))}
            </Box>
          </Box>
          <Box as="tbody" className="divide-y divide-border">
            {sittings.map((s) => (
              <Box as="tr" key={s.batch_id ?? "single"}>
                <Box as="td" className="px-3 py-2 font-semibold text-ink">{s.batch_id === null ? t("singleSitting") : s.name}</Box>
                <Box as="td" className="px-3 py-2">
                  {formatSpan(s.start_date, s.end_date, locale, tFmt)}
                  {s.dates.length > 1 && <Text as="span" className="ms-1 text-text-3">{t("days", { count: s.dates.length })}</Text>}
                  {/* Postponed / Preponed on a moved date (0076). */}
                  <DateChangeChip className="ms-1.5" change={(session.schedule || []).find((d) => d.id === s.session_date_id)?.change} />
                </Box>
                <Box as="td" className="px-3 py-2">{s.start_time && s.end_time ? tFmt("range", { start: s.start_time, end: s.end_time }) : ""}</Box>
                <Box as="td" className="px-3 py-2">{formatMinutes(s.total_minutes, tFmt)}</Box>
                <Box as="td" className="px-3 py-2">{s.trainer_name ?? ""}</Box>
                <Box as="td" className="px-3 py-2">{s.registered} / {s.capacity}</Box>
                <Box as="td" className={cn("px-3 py-2 font-semibold", s.is_full ? "text-error" : "text-success")}>
                  {s.is_full ? t("full") : s.available}
                </Box>
                <Box as="td" className="px-3 py-2">{s.waitlist || ""}</Box>
                <Box as="td" className="px-3 py-2"><Text as="span" className={cn("chip", SITTING_CHIP[s.status] ?? "chip-idle")}>{SITTING_CHIP[s.status] ? t(`sittingStatus.${s.status}`) : s.status}</Text></Box>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Card>
  );
}

function Stars({ value }) {
  const t = useTranslations("adminSessions.panels");
  return (
    <Box as="span" className="inline-flex items-center gap-0.5" title={t("outOf", { value })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={cn("h-3 w-3", n <= Math.round(value) ? "fill-current text-warning" : "text-line")} />
      ))}
    </Box>
  );
}

/** Every learner's feedback on the session, with the averages on top. */
export function SessionFeedbackPanel({ sessionId }) {
  const t = useTranslations("adminSessions.panels");
  const tc = useTranslations("adminSessions.common");
  const locale = useLocale();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!sessionId) return;
    setData(null);
    setError(null);
    apiClient(`/api/admin/sessions/${sessionId}/feedback`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [sessionId]);

  const sum = data?.summary;
  return (
    <Card className="gap-0 overflow-hidden p-0">
      <Box className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <Box className="flex items-center gap-2">
          <MessageSquareText className="h-4 w-4 text-accent-blue" />
          <Text as="h3" className="text-sm font-semibold">{t("learnerFeedback")}</Text>
          {sum && <Text as="span" className="text-[11px] text-text-3">{t("responses", { count: sum.count })}</Text>}
        </Box>
        {sum?.count > 0 && (
          <Box className="flex flex-wrap gap-3 text-[11.5px] text-text-2">
            <Text as="span">{t("content")} <Box as="strong" className="text-ink">{sum.content}</Box></Text>
            <Text as="span">{tc("trainer")} <Box as="strong" className="text-ink">{sum.trainer}</Box></Text>
            <Text as="span">{t("delivery")} <Box as="strong" className="text-ink">{sum.delivery}</Box></Text>
            <Text as="span">{t("overall")} <Box as="strong" className="text-ink">{sum.overall} / 5</Box></Text>
          </Box>
        )}
      </Box>
      <Box className="p-4">
        {error ? (
          <Text as="p" className="text-sm text-error">{error}</Text>
        ) : data === null ? (
          <Box className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></Box>
        ) : data.feedback.length === 0 ? (
          <Text as="p" className="text-sm text-text-3">
            {t("noFeedback")}
          </Text>
        ) : (
          <Box as="ul" className="divide-y divide-border">
            {data.feedback.map((f) => (
              <Box as="li" key={f.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
                <Box className="min-w-0">
                  <Text as="p" className="truncate text-[13px] font-semibold text-ink">{f.name}</Text>
                  <Text as="p" className="truncate text-[11px] text-text-3">{f.email}</Text>
                  <Text as="p" className="truncate text-[11px] text-text-3">
                    {[f.department, f.batch].filter(Boolean).join(" · ")}
                  </Text>
                  <Text as="p" className="text-[11px] text-text-3">{t("submitted", { date: formatDay(f.submittedAt, locale) })}</Text>
                </Box>
                <Box className="min-w-0 space-y-1">
                  <Box className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-text-2">
                    <Text as="span" className="inline-flex items-center gap-1">{t("content")} <Stars value={f.ratings.content} /></Text>
                    <Text as="span" className="inline-flex items-center gap-1">{tc("trainer")} <Stars value={f.ratings.trainer} /></Text>
                    <Text as="span" className="inline-flex items-center gap-1">{t("delivery")} <Stars value={f.ratings.delivery} /></Text>
                    <Text as="span" className="font-semibold text-ink">{f.average} / 5</Text>
                  </Box>
                  {f.comment ? (
                    <Text as="p" className="whitespace-pre-wrap text-[13px] text-ink/85">{f.comment}</Text>
                  ) : (
                    <Text as="p" className="text-[12px] italic text-text-3">{t("noComment")}</Text>
                  )}
                </Box>
              </Box>
            ))}
          </Box>
        )}
      </Box>
    </Card>
  );
}

/** How an email row reads. "Handed to Gmail", never "Delivered" (screens-admin-lists §10.3.1.27). */
const EMAIL_STATUS = {
  sent: { tone: "text-success" },
  pending: { tone: "text-text-2" },
  sending: { tone: "text-text-2" },
  failed: { tone: "text-danger" },
  suppressed: { tone: "text-warning" },
};

/**
 * The certificate log for one session (BACKEND_STRUCTURE §10.66): who attended,
 * the certificate completing the session issued them, and whether the bell
 * notification and its email went out. Everything comes from one read; the
 * eligibility rule (present, late, partial) is the server's, sent as `eligible`.
 */
export function SessionCertificatesPanel({ sessionId }) {
  const t = useTranslations("adminSessions.panels");
  const tAtt = useTranslations("sessions.attendance");
  const tc = useTranslations("adminSessions.common");
  const locale = useLocale();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!sessionId) return;
    setData(null);
    setError(null);
    apiClient(`/api/admin/sessions/${sessionId}/certificates`)
      .then(setData)
      .catch((e) => setError(e.message));
  }, [sessionId]);

  const rows = data?.learners ?? [];
  const issued = rows.filter((r) => r.certificate && !r.certificate.revoked).length;
  return (
    <Card className="gap-0 overflow-hidden p-0" data-testid="session-certificates">
      <Box className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <Box className="flex items-center gap-2">
          <Award className="h-4 w-4 text-accent-blue" />
          <Text as="h3" className="text-sm font-semibold">{t("certificates")}</Text>
          {data && (
            <Text as="span" className="text-[11px] text-text-3">
              {t("issued", { count: issued })}
            </Text>
          )}
        </Box>
        <Text as="p" className="text-[11px] text-text-3">
          {t("certBlurb")}
        </Text>
      </Box>
      <Box className="p-4">
        {error ? (
          <Text as="p" className="text-sm text-error">{error}</Text>
        ) : data === null ? (
          <Box className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></Box>
        ) : rows.length === 0 ? (
          <Text as="p" className="text-sm text-text-3">
            {t("certEmpty")}
          </Text>
        ) : (
          <Box className="overflow-x-auto">
            <Box as="table" className="w-full min-w-[640px] text-left text-[12.5px]">
              <Box as="thead" className="text-[11px] uppercase tracking-wide text-text-3">
                <Box as="tr">
                  <Box as="th" className="py-2 pr-3 font-semibold">{tc("learner")}</Box>
                  <Box as="th" className="py-2 pr-3 font-semibold">{t("colAttendance")}</Box>
                  <Box as="th" className="py-2 pr-3 font-semibold">{t("colCertificate")}</Box>
                  <Box as="th" className="py-2 pr-3 font-semibold">{t("colNotified")}</Box>
                  <Box as="th" className="py-2 font-semibold">{t("colEmail")}</Box>
                </Box>
              </Box>
              <Box as="tbody" className="divide-y divide-border">
                {rows.map((r) => {
                  const mail = EMAIL_STATUS[r.emailStatus];
                  return (
                    <Box as="tr" key={r.userId} className="align-top">
                      <Box as="td" className="py-2 pr-3">
                        <Text as="p" className="text-[13px] font-semibold text-ink">{r.name}</Text>
                        <Text as="p" className="text-[11px] text-text-3">{r.email}</Text>
                      </Box>
                      <Box as="td" className="py-2 pr-3 capitalize text-text-2">{r.attendance ? (ATT[r.attendance] ? tAtt(r.attendance) : r.attendance) : tc("notMarked")}</Box>
                      <Box as="td" className="py-2 pr-3">
                        {r.certificate ? (
                          <>
                            <Text as="p" className="font-mono text-[12px] text-ink">{r.certificate.code}</Text>
                            <Text as="p" className={cn("text-[11px]", r.certificate.revoked ? "text-danger" : "text-text-3")}>
                              {r.certificate.revoked ? t("revoked") : t("issuedOn", { date: formatDay(r.certificate.issuedAt, locale) })}
                            </Text>
                          </>
                        ) : (
                          <Text as="p" className="text-[11px] text-text-3">
                            {r.eligible ? t("notIssuedYet") : t("notEligible")}
                          </Text>
                        )}
                      </Box>
                      <Box as="td" className="py-2 pr-3 text-text-2">
                        {r.notifiedAt ? formatDay(r.notifiedAt, locale) : "—"}
                      </Box>
                      <Box as="td" className="py-2">
                        {mail ? (
                          <Text as="p" className={cn("text-[12px] font-medium", mail.tone)} title={r.emailError || undefined}>
                            {t(`email.${r.emailStatus}`)}
                          </Text>
                        ) : (
                          <Text as="p" className="text-[12px] text-text-3">—</Text>
                        )}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          </Box>
        )}
      </Box>
    </Card>
  );
}

/** Download Session Report: an Excel workbook, or a printable PDF. */
export function SessionReportButtons({ sessionId }) {
  const t = useTranslations("adminSessions.panels");
  const tc = useTranslations("adminSessions.common");
  const tFmt = useTranslations("sessions.format");
  const tAtt = useTranslations("sessions.attendance");
  const locale = useLocale();
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  async function excel() {
    setBusy("xlsx"); setError(null);
    try {
      await downloadFile(`/api/admin/sessions/${sessionId}/report.xlsx`, { filename: "session-report.xlsx" });
    } catch (e) { setError(e.message); } finally { setBusy(null); }
  }

  async function pdf() {
    setBusy("pdf"); setError(null);
    // Opened before the await so the browser treats it as the click's own window.
    const win = window.open("", "_blank");
    try {
      const report = await apiClient(`/api/admin/sessions/${sessionId}/report`);
      if (!win) throw new Error(t("popups"));
      win.document.open();
      win.document.write(reportHtml(report, { t, tc, tFmt, tAtt, locale }));
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 300);
    } catch (e) {
      win?.close();
      setError(e.message);
    } finally { setBusy(null); }
  }

  return (
    <Box className="flex flex-wrap items-center gap-2">
      <Text as="span" className="inline-flex items-center gap-1 text-[12px] font-semibold text-text-2">
        <Download className="h-3.5 w-3.5" /> {t("download")}
      </Text>
      <Button size="sm" variant="outline" className="h-8 cursor-pointer gap-1.5" disabled={!!busy} onClick={excel}>
        {busy === "xlsx" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />} {t("excel")}
      </Button>
      <Button size="sm" variant="outline" className="h-8 cursor-pointer gap-1.5" disabled={!!busy} onClick={pdf}>
        {busy === "pdf" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />} {t("pdf")}
      </Button>
      {error && <Text as="span" className="text-[12px] text-error">{error}</Text>}
    </Box>
  );
}

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const ATT = { present: 1, late: 1, partial: 1, absent: 1, excused: 1 };

/**
 * The printable report: a standalone page the browser saves as PDF. Drawn from
 * the same payload as the Excel file. Fixed print colours: it is a document,
 * not a screen (the certificate's rule, design-palette.md).
 */
export function reportHtml(r, { t, tc, tFmt, tAtt, locale }) {
  const rp = (k, v) => t(`report.${k}`, v);
  const tt = r.totals;
  const row = (cells, tag = "td") => `<tr>${cells.map((c) => `<${tag}>${esc(c)}</${tag}>`).join("")}</tr>`;
  const kv = (k, v) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`;
  const att = tt.attendance;
  const dir = locale === "ar" ? "rtl" : "ltr";
  const range = (s) => (s.start_time && s.end_time ? tFmt("range", { start: s.start_time, end: s.end_time }) : "");
  const sittingName = (s) => (s.batch_id === null ? t("singleSitting") : s.name);
  const span = (a, b) => formatSpan(a, b, locale, tFmt);
  return `<!doctype html><html lang="${esc(locale)}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(rp("title", { title: r.session.title }))}</title>
<style>
@page { size: A4 landscape; margin: 14mm; }
body { font: 11px/1.45 Inter, Arial, sans-serif; color: #0F1923; }
h1 { font-size: 20px; margin: 0 0 2px; } h2 { font-size: 13px; margin: 18px 0 6px; color: #1E2D40; }
.muted { color: #888; } .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0; }
.tile { border: 1px solid #D8D8D4; padding: 6px 8px; } .tile b { display: block; font-size: 16px; }
table { width: 100%; border-collapse: collapse; } th, td { border-bottom: 1px solid #D8D8D4; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #F8F8F6; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; }
table.kv th { width: 180px; text-transform: none; font-size: 11px; }
tr { break-inside: avoid; }
</style></head><body>
<h1>${esc(r.session.title)}</h1>
<div class="muted">${esc(rp("generated", { date: formatDay(r.generatedAt, locale) }))}</div>
<div class="grid">
  <div class="tile">${esc(rp("learners"))}<b>${tt.learners}</b></div>
  <div class="tile">${esc(rp("registeredCapacity"))}<b>${tt.registered} / ${tt.capacity}</b></div>
  <div class="tile">${esc(rp("attendanceRate"))}<b>${tt.attendanceRatePct === null ? esc(tc("notMarked")) : `${tt.attendanceRatePct}%`}</b></div>
  <div class="tile">${esc(rp("feedbackOverall"))}<b>${esc(r.feedbackSummary.overall ?? rp("none"))}${r.feedbackSummary.overall ? " / 5" : ""}</b></div>
</div>
<h2>${esc(rp("session"))}</h2>
<table class="kv">
${kv(rp("format"), r.session.type)}${kv(tc("trainer"), r.session.trainer)}${kv(rp("venue"), r.session.venue)}
${kv(tc("status"), r.session.status)}${kv(t("colDates"), span(r.session.firstDate, r.session.lastDate))}
${kv(rp("batches"), tt.batches || t("singleSitting"))}${kv(rp("seatsAvailable"), tt.available)}${kv(rp("onWaitlist"), tt.waitlist)}
${kv(rp("scheduledDuration"), formatMinutes(tt.scheduledMinutes, tFmt))}
${kv(t("colAttendance"), rp("attendanceLine", { present: att.present, late: att.late, partial: att.partial, absent: att.absent, excused: att.excused, unmarked: att.unmarked }))}
</table>
<h2>${esc(rp("batchesAndSchedule"))}</h2>
<table>${row([t("colSitting"), t("colDates"), rp("days"), t("colDailyTime"), t("colDuration"), tc("trainer"), tc("capacity"), tc("registered"), rp("available"), t("colWaitlist"), tc("status")], "th")}
${r.sittings.map((s) => row([sittingName(s), span(s.start_date, s.end_date), s.dates.length, range(s), formatMinutes(s.total_minutes, tFmt), s.trainer_name ?? "", s.capacity, s.registered, s.available, s.waitlist, s.status])).join("")}
</table>
<h2>${esc(rp("learnersHeading", { count: r.learners.length }))}</h2>
<table>${row([rp("colName"), t("colEmail"), tc("department"), rp("colBatch"), t("colAttendance"), rp("colJoinTime"), rp("colRating"), rp("colComment")], "th")}
${r.learners.map((l) => row([l.name, l.email, l.department ?? "", l.batch, l.attendance ? (ATT[l.attendance] ? tAtt(l.attendance) : l.attendance) : tc("notMarked"), l.joinTime ?? "", l.feedback ? `${l.feedback.average} / 5` : "", l.feedback?.comment ?? ""])).join("")}
</table>
<h2>${esc(rp("feedbackSummary"))}</h2>
<table class="kv">
${kv(rp("responses"), r.feedbackSummary.count)}${kv(t("content"), r.feedbackSummary.content ?? "")}${kv(tc("trainer"), r.feedbackSummary.trainer ?? "")}
${kv(t("delivery"), r.feedbackSummary.delivery ?? "")}${kv(t("overall"), r.feedbackSummary.overall ?? "")}
</table>
</body></html>`;
}
