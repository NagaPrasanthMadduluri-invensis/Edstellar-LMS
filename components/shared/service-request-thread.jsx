"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Lock, Send } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import {
  COURSE_TRAINING_KIND, MESSAGE_MAX_LENGTH, isClosedStatus, statusOf,
} from "@/lib/edstellar-services";
import { useAppFormatter } from "@/lib/use-app-formatter";
import { cn } from "@/lib/utils";
import { toInstant } from "@/lib/dates";

/** "2026-12-07" to a local date without the timezone shifting it a day. */
/** A calendar day ("2026-12-10") as the instant that starts that India day, so it never shifts. */
function parseDay(value) {
  return toInstant(String(value).slice(0, 10)) ?? new Date(NaN);
}

/**
 * One request as a side panel: summary on top, the conversation, then the
 * reply box (or the closed sentence). Opening it clears this side's unread
 * count; `onRead` lets the parent drop the row badge at once.
 *
 * `api` is the portal's four calls `{ request, messages, post, read }`, passed
 * in so this shared file imports neither portal's API module. `base` (`admin`
 * is the organisation, `platform` is Edstellar) only decides the side labels.
 *
 * `children` may be a function `(request, refresh) => node`, rendered under the
 * summary: the Platform page puts its status controls and questionnaire there.
 */
export function ServiceRequestPanel({
  base, api, requestId, onClose, onRead, onChanged, children,
}) {
  const t = useTranslations("adminOrg.thread");
  const [request, setRequest] = useState(null);
  const [messages, setMessages] = useState(null);
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const [detail, thread] = await Promise.all([
        api.request({ requestId }),
        api.messages({ requestId }),
      ]);
      setRequest(detail.request);
      setMessages(thread.messages);
      setClosed(Boolean(thread.closed));
      setError(null);
    } catch (e) {
      setError(e.message || t("loadFailed"));
    }
  }, [api, requestId, t]);

  useEffect(() => {
    let alive = true;
    setRequest(null); setMessages(null); setError(null);
    load().then(async () => {
      if (!alive) return;
      try {
        await api.read({ requestId });
        if (alive) onRead?.(requestId);
      } catch {
        // Clearing a badge is best effort; the conversation is already open.
      }
    });
    return () => { alive = false; };
    // Reload only when another request is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId]);

  const refresh = useCallback(async () => {
    await load();
    onChanged?.();
  }, [load, onChanged]);

  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full gap-0 p-0 sm:max-w-xl" showCloseButton>
        <SheetHeader className="border-b border-line bg-surface-2 p-4 pe-14">
          <SheetTitle className="text-[15px] font-bold text-ink">
            {request ? <RequestTitle request={request} /> : t("loading")}
          </SheetTitle>
          <SheetDescription className="text-[12px] text-text-3">
            {request ? request.ref_no : " "}
          </SheetDescription>
        </SheetHeader>

        {error && !request ? (
          <Box className="m-4 border border-danger/30 bg-danger/10 px-3 py-2">
            <Text as="p" className="text-[12.5px] text-danger">{error}</Text>
          </Box>
        ) : !request || !messages ? (
          <Box className="space-y-3 p-4">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-16 w-3/4" />
            <Skeleton className="ms-auto h-16 w-3/4" />
          </Box>
        ) : (
          <>
            <Box className="flex-1 space-y-5 overflow-y-auto p-4">
              <Summary request={request} base={base} />
              {typeof children === "function" ? children(request, refresh) : children}
              <Conversation request={request} messages={messages} base={base} />
            </Box>
            <Composer
              post={api.post}
              requestId={requestId}
              closed={closed || isClosedStatus(request.status)}
              onPosted={(message) => {
                setMessages((list) => [...(list ?? []), message]);
                onChanged?.();
              }}
              onClosedRefusal={refresh}
            />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function RequestTitle({ request }) {
  const t = useTranslations("adminOrg.thread");
  return request.kind === COURSE_TRAINING_KIND
    ? t("courseTraining", { count: request.courses?.length ?? request.course_count ?? 0 })
    : request.service;
}

/* ── Summary ─────────────────────────────────────────────────────────────── */

function Summary({ request, base }) {
  const t = useTranslations("adminOrg.thread");
  const ts = useTranslations("adminOrg.services.status");
  const format = useAppFormatter();
  const status = statusOf(request.status);
  const training = request.training;
  const day = (v) => format.dateTime(parseDay(v), { day: "numeric", month: "short", year: "numeric" });

  const facts = [
    [t("submitted"), format.dateTime(toInstant(request.created_at) ?? new Date(NaN), { day: "numeric", month: "short", year: "numeric" })],
    base === "platform" && request.organization_name ? [t("tenant"), request.organization_name] : null,
    [t("raisedBy"), [request.contact_name, request.contact_email].filter(Boolean).join(" · ")],
    request.timeline ? [t("timeline"), request.timeline] : null,
    request.budget ? [t("budget"), request.budget] : null,
  ].filter(Boolean);

  const details = training ? [
    [t("participants"), String(training.participants)],
    training.participant_level ? [t("level"), t(`levels.${training.participant_level}`)] : null,
    [t("delivery"), t(`modes.${training.delivery_mode}`)],
    training.city ? [t("city"), training.city] : null,
    training.preferred_start_month
      ? [t("start"), format.dateTime(parseDay(`${training.preferred_start_month}-01`), { month: "long", year: "numeric" })]
      : null,
    training.start_date
      ? [t("dates"), training.end_date ? `${day(training.start_date)} - ${day(training.end_date)}` : day(training.start_date)]
      : null,
    training.duration
      ? [t("duration"), training.duration === "custom" && training.duration_note
        ? training.duration_note
        : t(`durations.${training.duration}`)]
      : null,
    training.contact_name || training.contact_phone
      ? [t("trainingContact"), [training.contact_name, training.contact_phone].filter(Boolean).join(" · ")]
      : null,
    training.notes ? [t("notes"), training.notes] : null,
  ].filter(Boolean) : [];

  return (
    <Box className="space-y-3">
      <Box className="flex items-center gap-2">
        <Text as="span" className={cn("chip", status.chip)}>{ts(status.key)}</Text>
        {isClosedStatus(request.status) && (
          <Text as="span" className="inline-flex items-center gap-1 text-[11px] text-text-3">
            <Lock className="size-3" aria-hidden="true" />
            {t("readOnly")}
          </Text>
        )}
      </Box>

      <Facts rows={facts} />

      {request.courses?.length > 0 && (
        <Box>
          <SectionLabel>{t("courses")}</SectionLabel>
          <Box as="ul" className="mt-2 space-y-1.5">
            {request.courses.map((c) => (
              <Box as="li" key={c.public_id} className="border border-line bg-surface px-3 py-2">
                <Text as="p" className="text-[12.5px] font-semibold text-ink">{c.name}</Text>
                <Text as="p" className="text-[11px] text-text-3">{c.category}</Text>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      {details.length > 0 && (
        <Box>
          <SectionLabel>{t("trainingDetails")}</SectionLabel>
          <Box className="mt-2"><Facts rows={details} /></Box>
        </Box>
      )}
    </Box>
  );
}

function SectionLabel({ children }) {
  return (
    <Text as="p" className="border-b border-line pb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-text-3">
      {children}
    </Text>
  );
}

function Facts({ rows }) {
  return (
    <Box as="dl" className="grid gap-px border border-line bg-line sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <Box key={label} className="bg-surface px-3 py-2">
          <Box as="dt" className="font-mono text-[10px] uppercase tracking-[0.1em] text-text-3">{label}</Box>
          <Box as="dd" className="mt-0.5 break-words text-[12.5px] font-semibold text-ink">{value}</Box>
        </Box>
      ))}
    </Box>
  );
}

/* ── Conversation ────────────────────────────────────────────────────────── */

function Conversation({ request, messages, base }) {
  const t = useTranslations("adminOrg.thread");
  const ts = useTranslations("adminOrg.services.status");
  const format = useAppFormatter();
  const endRef = useRef(null);
  const when = (v) => format.dateTime(toInstant(v) ?? new Date(NaN), {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [messages.length]);

  return (
    <Box>
      <SectionLabel>{t("conversation")}</SectionLabel>
      <Box role="log" aria-live="polite" aria-label={t("conversation")} className="mt-3 space-y-3">
        {messages.length === 0 && (
          <Text as="p" className="py-6 text-center text-[12.5px] text-text-3">{t("empty")}</Text>
        )}
        {messages.map((m) => {
          if (m.kind === "status") {
            return (
              <Text key={m.id} as="p" className="text-center text-[11px] text-text-3">
                {t(m.status_from ? "statusLineFrom" : "statusLine", {
                  from: m.status_from ? ts(m.status_from) : "",
                  to: ts(m.status_to),
                  author: m.author_name,
                  date: when(m.created_at),
                })}
              </Text>
            );
          }
          const fromEdstellar = m.side === "edstellar";
          const sideLabel = fromEdstellar
            ? t("edstellar")
            : (base === "platform" ? request.organization_name : t("yourOrg"));
          return (
            <Box
              key={m.id}
              className={cn("flex", fromEdstellar ? "justify-start" : "justify-end")}
            >
              <Box
                className={cn(
                  "max-w-[85%] border px-3 py-2",
                  fromEdstellar
                    ? "border-line bg-surface-2"
                    : "border-accent-blue/30 bg-accent-tint",
                )}
              >
                <Text as="p" className="text-[11px] text-text-3">
                  <Text as="span" className="font-bold text-ink">{m.author_name}</Text>
                  {/* A note backfilled from response_note is signed "Edstellar";
                      don't repeat the side label after it. */}
                  {m.author_name?.trim().toLowerCase() !== String(sideLabel ?? "").trim().toLowerCase()
                    && <>{" · "}{sideLabel}</>}
                </Text>
                <Text as="p" className="mt-1 whitespace-pre-wrap break-words text-[12.5px] text-ink">
                  {m.body}
                </Text>
                <Text as="p" className="mt-1 text-[10.5px] text-text-3">{when(m.created_at)}</Text>
              </Box>
            </Box>
          );
        })}
        {/* Box forwards ref (React 19 passes it as a prop), so the anchor is a Box. */}
        <Box ref={endRef} />
      </Box>
    </Box>
  );
}

/* ── Reply box ───────────────────────────────────────────────────────────── */

function Composer({ post, requestId, closed, onPosted, onClosedRefusal }) {
  const t = useTranslations("adminOrg.thread");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  if (closed) {
    return (
      <Box className="flex items-start gap-2 border-t border-line bg-surface-2 p-4">
        <Lock className="mt-0.5 size-3.5 shrink-0 text-text-3" aria-hidden="true" />
        <Text as="p" className="text-[12.5px] text-text-2">{t("closed")}</Text>
      </Box>
    );
  }

  const trimmed = text.trim();

  async function send() {
    if (!trimmed || sending) return;
    setSending(true); setError(null);
    try {
      const res = await post({ requestId, body: trimmed });
      onPosted(res.message);
      setText("");
    } catch (e) {
      setError(e.message || t("sendFailed"));
      // A 409 means someone closed it while this was open; show the closed state.
      if (e.status === 409) await onClosedRefusal();
    } finally { setSending(false); }
  }

  return (
    <Box className="space-y-2 border-t border-line bg-surface p-4">
      <Label htmlFor={`thread-reply-${requestId}`}>{t("replyLabel")}</Label>
      <Textarea
        id={`thread-reply-${requestId}`}
        rows={3}
        value={text}
        maxLength={MESSAGE_MAX_LENGTH}
        placeholder={t("placeholder")}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); send(); }
        }}
        className="max-h-40 resize-none text-[13px]"
      />
      {error && <Text as="p" role="alert" className="text-[12px] text-danger">{error}</Text>}
      <Box className="flex items-center justify-between gap-2">
        <Text as="span" className="font-mono text-[11px] text-text-3" aria-live="off">
          {t("counter", { count: text.length, max: MESSAGE_MAX_LENGTH })}
        </Text>
        <Button
          onClick={send}
          disabled={!trimmed || sending}
          className="h-11 cursor-pointer gap-1.5 bg-navy px-4 text-accent-soft hover:bg-accent-blue hover:text-white sm:h-9"
        >
          <Send className="size-3.5" aria-hidden="true" />
          {sending ? t("sending") : t("send")}
        </Button>
      </Box>
    </Box>
  );
}
