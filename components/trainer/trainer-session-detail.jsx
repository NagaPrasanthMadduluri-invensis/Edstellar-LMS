"use client";

import { AddToCalendar } from "@/components/shared/add-to-calendar";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  MapPin,
  Users,
  Video,
} from "lucide-react";

import { apiClient } from "@/lib/api-client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { useSessionFormat } from "@/lib/use-session-format";
import { DateChangeChip, SessionDateList } from "@/components/shared/session-dates";
import { usePermissions } from "@/hooks/use-permissions";

/**
 * One session, its participants, and attendance — `specs/rbac.md` §3.6.1.
 *
 * What is deliberately NOT here (decisions 7 and 8): no "mark completed" and
 * no add/remove participant. Completing a session credits every attendee with
 * the training, its hours and its completion; changing the roster creates
 * course assignments. Both belong to an org admin, and the API has no trainer
 * route for either — so this is not a hidden button, there is nothing to hide.
 *
 * Participants carry no email address: the API narrows that before it leaves
 * the server, so it is not merely unrendered here.
 */

const STATUS_OPTIONS = [
  { value: "present", credits: true },
  { value: "late", credits: true },
  { value: "partial", credits: true },
  { value: "absent", credits: false },
  { value: "excused", credits: false },
];

const SESSION_STATUS_CFG = {
  upcoming: { key: "upcoming", cls: "bg-paper-warm text-ink/60 border border-border" },
  in_progress: { key: "inProgress", cls: "bg-paper-cream text-ink border border-navy/20" },
  completed: { key: "completed", cls: "bg-navy text-paper border-0" },
  cancelled: { key: "cancelled", cls: "bg-error/10 text-error border-0" },
};

function todayIso() {
  const n = new Date();
  const mm = String(n.getMonth() + 1).padStart(2, "0");
  const dd = String(n.getDate()).padStart(2, "0");
  return `${n.getFullYear()}-${mm}-${dd}`;
}

/** The status a participant holds on one date (the overall one if days are absent). */
function dayOf(p, dateId) {
  return (p.days || []).find((d) => d.session_date_id === dateId) || null;
}

function statusOnDate(p, dateId) {
  if (dateId == null) return p.status || "";
  return dayOf(p, dateId)?.status || "";
}

/** Today if it is one of the dates, else the first unmarked, else the first. */
function defaultDate(dates, rows) {
  if (dates.length === 0) return null;
  const today = dates.find((d) => String(d.date).slice(0, 10) === todayIso());
  if (today) return today.id;
  const open = dates.find((d) => rows.some((p) => !statusOnDate(p, d.id)));
  return (open || dates[0]).id;
}

function draftFor(rows, dateId) {
  return Object.fromEntries(rows.map((row) => [row.user_id, statusOnDate(row, dateId)]));
}

export function TrainerSessionDetail({ sessionId }) {
  const t = useTranslations("trainer.detail");
  const tStatus = useTranslations("sessions.status");
  const tAtt = useTranslations("sessions.attendance");
  const locale = useLocale();
  const { dayDate, timeRange } = useSessionFormat();
  const attLabel = (value) => (value ? tAtt(value) : t("notMarked"));
  const { can } = usePermissions();
  const canSeeRoster = can("view_session_participants");
  const canMark = can("mark_attendance");
  const [session, setSession] = useState(null);
  const [participants, setParticipants] = useState(null);
  const [dates, setDates] = useState([]);
  const [dateId, setDateId] = useState(null);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      // The roster is its own permission; without it the page renders the
      // session alone rather than failing on a 403.
      const [s, p] = await Promise.all([
        apiClient(`/api/trainer/sessions/${sessionId}`),
        canSeeRoster
          ? apiClient(`/api/trainer/sessions/${sessionId}/participants`)
          : Promise.resolve({ participants: [] }),
      ]);
      setSession(s.session);
      setParticipants(p.participants || []);
      const ds = p.dates || [];
      const first = defaultDate(ds, p.participants || []);
      setDates(ds);
      setDateId(first);
      setDraft(draftFor(p.participants || [], first));
    } catch (e) {
      setError(e.message);
    }
  }, [sessionId, canSeeRoster]);

  useEffect(() => {
    load();
  }, [load]);

  const pickDate = (id) => {
    setDateId(id);
    setDraft(draftFor(participants || [], id));
    setSaved(false);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const records = Object.entries(draft)
        .filter(([, status]) => status)
        .map(([userId, status]) => ({ user_id: Number(userId), status }));
      const d = await apiClient(`/api/trainer/sessions/${sessionId}/attendance`, {
        method: "PUT",
        body: dateId != null ? { records, session_date_id: dateId } : { records },
      });
      setParticipants(d.participants || []);
      if (d.dates) setDates(d.dates);
      setDraft(draftFor(d.participants || [], dateId));
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (error && !session) {
    return (
      <Card className="p-6">
        <Text as="p" className="text-sm text-error">
          {error}
        </Text>
        <Link href="/trainer/sessions" className="mt-3 inline-block text-sm font-semibold text-navy">
          {t("backError")}
        </Link>
      </Card>
    );
  }

  if (!session || !participants) {
    return (
      <Box className="space-y-5">
        <Skeleton className="h-8 w-40 rounded" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </Box>
    );
  }

  const cfg = SESSION_STATUS_CFG[session.display_status] || SESSION_STATUS_CFG.upcoming;
  const isVirtual = session.session_type === "Virtual";
  const marked = participants.filter((p) => statusOnDate(p, dateId)).length;
  const dirty = participants.some(
    (p) => (draft[p.user_id] || "") !== statusOnDate(p, dateId),
  );
  const multiDate = dates.length > 1;
  const selectedDate = dates.find((d) => d.id === dateId) || null;

  return (
    <Box className="space-y-5">
      <Link
        href="/trainer/sessions"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
        {t("back")}
      </Link>

      {/* ── Session details ── */}
      <Card className="gap-0 p-4 sm:p-5">
        <Box className="flex flex-wrap items-start gap-4">
          <Box className="min-w-0 flex-1 basis-[14rem] space-y-2">
            <Box className="flex flex-wrap items-center gap-2">
              <Badge className={cn("text-[11px] font-medium", cfg.cls)}>{tStatus(cfg.key)}</Badge>
              {session.course_name && (
                <Badge
                  variant="outline"
                  className="border-navy/20 bg-paper-cream text-[11px] font-medium text-navy"
                >
                  {session.course_name}
                </Badge>
              )}
            </Box>
            <Text as="h1" className="text-xl font-extrabold leading-snug">
              {session.title}
            </Text>
            {session.description && (
              <Text as="p" className="text-sm leading-relaxed text-muted-foreground">
                {session.description}
              </Text>
            )}
            <Box className="flex flex-wrap items-center gap-4 pt-1 text-sm text-muted-foreground">
              <Box className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <Text as="span">
                  {locale === "en" ? `${session.start_time}–${session.end_time}` : timeRange(session.start_time, session.end_time)} IST
                </Text>
              </Box>
              <Box className="flex items-center gap-1.5">
                {isVirtual ? (
                  <Video className="h-3.5 w-3.5 shrink-0 text-navy" />
                ) : (
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-navy" />
                )}
                <Text as="span" className="max-w-[260px] truncate">
                  {session.venue_url}
                </Text>
              </Box>
            </Box>
            <Box className="flex items-start gap-1.5 pt-1">
              <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <SessionDateList session={session} />
            </Box>
            {session.status !== "completed" && session.status !== "cancelled" && (
              <Box className="pt-1">
                {/* A trainer gets every sitting they deliver, not one batch. */}
                <AddToCalendar session={session} mineOnly={false} />
              </Box>
            )}
            {session.rescheduled && (
              <Text as="p" className="text-xs font-medium text-warning">
                {t("datesMoved")}
              </Text>
            )}
          </Box>

          {canSeeRoster && (
          <Box className="ms-auto flex w-full shrink-0 flex-col items-start gap-1 sm:w-auto sm:items-end">
            <Text as="p" className="text-sm font-semibold text-muted-foreground">
              {t.rich("registered", {
                value: `${participants.length}/${session.capacity}`,
                b: (chunks) => (
                  <Text as="span" className="text-foreground">
                    {chunks}
                  </Text>
                ),
              })}
            </Text>
            <Text as="p" className="text-xs text-muted-foreground">
              {selectedDate && multiDate
                ? t("attendanceMarkedForOn", { marked, total: participants.length, date: dayDate(selectedDate.date) })
                : t("attendanceMarkedFor", { marked, total: participants.length })}
            </Text>
          </Box>
          )}
        </Box>
      </Card>

      {/* ── Participants + attendance ── */}
      {canSeeRoster && (
      <Card className="gap-0 overflow-hidden p-0">
        <Box className="flex flex-col gap-3 border-b px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <Box className="min-w-0">
            <Text as="h3" className="text-base font-bold">
              {t("participants")}
            </Text>
            <Text as="p" className="text-xs text-muted-foreground">
              {multiDate ? t("helpMulti") : t("helpSingle")}
            </Text>
          </Box>
          <Box className="flex shrink-0 items-center gap-2">
            {saved && (
              <Text as="span" className="text-xs font-semibold text-navy">
                {t("saved")}
              </Text>
            )}
            {canMark && (
              <Button
                size="sm"
                className="h-9 gap-2 bg-navy text-paper hover:bg-navy-soft"
                disabled={!dirty || saving}
                onClick={save}
              >
                <Check className="h-3.5 w-3.5" />
                {saving ? t("saving") : t("save")}
              </Button>
            )}
          </Box>
        </Box>

        {error && (
          <Box className="border-b bg-error/10 px-4 py-2.5 sm:px-5">
            <Text as="p" className="text-xs font-medium text-error">
              {error}
            </Text>
          </Box>
        )}

        {multiDate && (
          <Box
            className="flex flex-wrap gap-2 border-b bg-surface-2 px-4 py-3 sm:px-5"
            role="group"
            aria-label={t("dateGroup")}
          >
            {dates.map((d) => (
              <Button
                key={d.id}
                type="button"
                size="sm"
                variant="outline"
                data-testid={`attendance-date-${d.id}`}
                aria-pressed={d.id === dateId}
                onClick={() => pickDate(d.id)}
                className={cn(
                  "h-8 gap-1.5 px-2.5 text-xs",
                  d.id === dateId && "border-navy bg-navy text-paper hover:bg-navy-soft hover:text-paper",
                )}
              >
                {dayDate(d.date)}
                <DateChangeChip change={d.change} onDark={d.id === dateId} />
              </Button>
            ))}
          </Box>
        )}

        {participants.length === 0 ? (
          <Box className="flex flex-col items-center justify-center gap-3 py-14 text-center">
            <Users className="h-9 w-9 text-muted-foreground/25" />
            <Text as="p" className="px-6 text-sm text-muted-foreground">
              {t("emptyRoster")}
            </Text>
          </Box>
        ) : (
          participants.map((p, idx) => (
            <Box
              key={p.user_id}
              className={cn(
                "flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5",
                idx !== participants.length - 1 && "border-b",
              )}
            >
              <Box className="min-w-0 flex-1 basis-[10rem]">
                <Text as="p" className="text-sm font-semibold leading-tight">
                  {p.first_name} {p.last_name}
                </Text>
                {p.department && (
                  <Text as="p" className="mt-0.5 text-[11px] text-muted-foreground">
                    {p.department}
                  </Text>
                )}
                {dayOf(p, dateId)?.batch_name && (
                  <Text as="p" className="mt-0.5 text-[11px] text-muted-foreground">
                    {dayOf(p, dateId).batch_name}
                  </Text>
                )}
                {multiDate && (
                  <Text as="p" className="mt-0.5 text-[11px] text-muted-foreground">
                    {t("overall", { status: attLabel(p.status) })}
                  </Text>
                )}
              </Box>

              {canMark ? (
              <Box className="ms-auto flex flex-wrap items-center gap-1.5">
                {STATUS_OPTIONS.map((opt) => {
                  const active = (draft[p.user_id] || "") === opt.value;
                  return (
                    <Button
                      key={opt.value}
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={p.is_locked}
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          [p.user_id]: active ? "" : opt.value,
                        }))
                      }
                      className={cn(
                        "h-8 px-2.5 text-xs",
                        active && opt.credits && "border-navy bg-navy text-paper hover:bg-navy-soft",
                        active && !opt.credits && "border-error/30 bg-error/10 text-error",
                      )}
                    >
                      {tAtt(opt.value)}
                    </Button>
                  );
                })}
              </Box>
              ) : (
                <Text as="span" className="ms-auto text-xs text-muted-foreground">
                  {attLabel(statusOnDate(p, dateId))}
                </Text>
              )}
            </Box>
          ))
        )}
      </Card>
      )}
    </Box>
  );
}
