"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, ArrowDown, Send, MessageCircle, Search, Paperclip, FileText, X, SquarePen } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { searchPeople } from "@/services/api/learner/community-api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { formatDay } from "@/lib/dates";
import { useAuth } from "@/hooks/use-auth";
import { UserAvatar } from "@/components/shared/user-avatar";
import { EmojiPicker, insertEmoji } from "@/components/shared/emoji-picker";
import { Linkify } from "@/components/shared/linkify";
import { PageHeader } from "@/components/shared/page-header";
import { useTimeAgo } from "@/components/shared/community-engagement";
import { MESSAGE_MAX_LENGTH } from "@/lib/content-limits";
import {
  fetchConversations,
  fetchThread,
  messageAttachmentUrl,
  sendMessage,
} from "@/services/api/learner/messages-api";

/* Postgres timestamps are not ISO — repair the offset before Date sees it. */
function toDate(value) {
  const d = new Date(String(value || "").trim().replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
  return Number.isNaN(d.getTime()) ? null : d;
}
/* "3h ago" in the reader's language, from a raw API timestamp. */
function useWhen() {
  const timeAgo = useTimeAgo();
  return (value) => {
    const d = toDate(value);
    return d ? timeAgo(d) : "";
  };
}
/* A local (not UTC) day key, so a separator falls on the reader's midnight. */
function dayKey(value) {
  const d = toDate(value);
  return d ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : "";
}
function dayLabel(value, t, locale) {
  const d = toDate(value);
  if (!d) return "";
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return t("today");
  if (d.toDateString() === yesterday.toDateString()) return t("yesterday");
  return formatDay(d, locale);
}

/* ── Presence (0055): green "Available" when online, else "Active … ago" ── */
function PresenceLine({ online, lastSeen }) {
  const t = useTranslations("community.messages");
  const when = useWhen();
  if (online) {
    return (
      <Box className="flex items-center gap-1.5">
        <Box as="span" className="h-2 w-2 shrink-0 rounded-full bg-success" />
        <Text as="span" className="text-[11px] font-medium text-success">{t("available")}</Text>
      </Box>
    );
  }
  return (
    <Text as="span" className="text-[11px] text-text-3">
      {lastSeen ? t("activeWhen", { when: when(lastSeen) }) : t("offline")}
    </Text>
  );
}

/* A small green dot over an avatar, shown only when the person is online. */
function AvatarWithPresence({ src, name, online, className }) {
  const t = useTranslations("community.messages");
  return (
    <Box className="relative shrink-0">
      <UserAvatar src={src} name={name} className={className} />
      {online && (
        <Box
          as="span"
          className="absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-success"
          aria-label={t("available")}
        />
      )}
    </Box>
  );
}

/* ── Conversation list ── */
function ConversationList({ items, activeId, onSelect, searching }) {
  const t = useTranslations("community.messages");
  const when = useWhen();
  if (items.length === 0) {
    return (
      <Box className="p-6 text-center">
        <Text as="p" className="text-xs text-text-3">
          {searching ? t("noMatch") : t("noConversations")}
        </Text>
      </Box>
    );
  }
  return (
    <Box className="divide-y divide-line">
      {items.map((c) => (
        <button
          key={c.user_id}
          type="button"
          onClick={() => onSelect(c.user_id)}
          className={cn(
            "flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-2",
            c.user_id === activeId && "bg-surface-2",
          )}
        >
          <AvatarWithPresence src={c.avatar_url} name={c.name} online={c.online} className="size-10" />
          <Box className="min-w-0 flex-1">
            <Box className="flex items-center justify-between gap-2">
              <Text as="p" className="truncate text-sm font-semibold text-ink">{c.name}</Text>
              <Text as="span" className="shrink-0 text-[10px] text-text-3">{when(c.last_message.at)}</Text>
            </Box>
            <Box className="flex items-center justify-between gap-2">
              <Text as="p" className={cn("truncate text-xs", c.unread > 0 ? "font-semibold text-ink" : "text-text-2")}>
                {c.last_message.from_me ? t("youPrefix", { body: c.last_message.body }) : c.last_message.body}
              </Text>
              {c.unread > 0 && (
                <Text as="span" className="flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-accent-blue px-1 text-[10px] font-bold text-white">
                  {c.unread}
                </Text>
              )}
            </Box>
          </Box>
        </button>
      ))}
    </Box>
  );
}

/* ── Thread + composer ── */
/* A message's attachment: an inline image, or a file chip that opens it. */
function MessageAttachment({ m, mine }) {
  const t = useTranslations("community.messages");
  const url = messageAttachmentUrl(m.id);
  const a = m.attachment;
  if ((a.mime || "").startsWith("image/")) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="mt-1 block">
        {/* A streamed data route next/image cannot optimise; a plain img is right. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={a.name || t("attachmentAlt")} className="max-h-48 w-auto rounded-lg object-contain" />
      </a>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "mt-1 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] transition-colors",
        mine ? "bg-white/15 text-white hover:bg-white/25" : "bg-surface-2 text-ink hover:brightness-95",
      )}
    >
      <FileText className="h-4 w-4 shrink-0" />
      <Text as="span" className="truncate font-medium text-inherit">{a.name || t("fileDefault")}</Text>
    </a>
  );
}

function Thread({ thread, loading, onSend, pending, onRetry, onBack }) {
  const t = useTranslations("community.messages");
  const locale = useLocale();
  const when = useWhen();
  const [input, setInput] = useState("");
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const atBottomRef = useRef(true);
  const [showJump, setShowJump] = useState(false);

  const peerId = thread?.peer?.user_id;
  const msgCount = thread?.messages?.length ?? 0;
  const pendCount = pending?.length ?? 0;

  // Jump to the newest message, and remember that we are pinned to the bottom.
  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    atBottomRef.current = true;
    setShowJump(false);
  }, []);

  // Opening a conversation always lands on the newest message.
  useEffect(() => {
    if (peerId) scrollToBottom();
  }, [peerId, scrollToBottom]);

  // A new/changed message only pulls the view down if the reader is already at
  // the bottom — otherwise it would yank them away from history they are reading.
  useEffect(() => {
    if (atBottomRef.current) {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    } else if (msgCount) {
      setShowJump(true);
    }
  }, [msgCount, pendCount]);

  // Grow the composer with its contents, up to the max height, then clamp back.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    atBottomRef.current = near;
    if (near) setShowJump(false);
  };

  const submit = () => {
    const body = input.trim();
    if (!body && !file) return;
    atBottomRef.current = true;
    onSend(body, file);
    setInput("");
    setFile(null);
    // Keep the cursor in the box so a quick back-and-forth needs no re-click.
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  if (loading && !thread) {
    return (
      <Box className="flex h-full flex-col gap-3 p-6">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="mt-4 h-16 w-2/3 rounded-2xl" />
        <Skeleton className="h-12 w-1/2 self-end rounded-2xl" />
      </Box>
    );
  }

  if (!thread) {
    return (
      <Box className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center">
        <MessageCircle className="h-10 w-10 text-text-3" />
        <Text as="p" className="text-sm font-semibold text-ink">{t("emptyTitle")}</Text>
        <Text as="p" className="max-w-xs text-xs text-text-2">
          {t("emptyBody")}
        </Text>
      </Box>
    );
  }

  const firstName = thread.peer.name.split(" ")[0];
  let lastDay = null;

  return (
    <Box className="flex h-full min-h-0 flex-col">
      {/* Header — avatar + name + presence line */}
      <Box className="flex items-center gap-3 border-b border-line px-4 py-2.5">
        <button type="button" onClick={onBack} className="md:hidden" aria-label={t("backToConversations")}>
          <ArrowLeft className="h-5 w-5 text-text-2 rtl:-scale-x-100" />
        </button>
        <AvatarWithPresence src={thread.peer.avatar_url} name={thread.peer.name} online={thread.peer.online} className="size-9" />
        <Box className="min-w-0">
          <Text as="p" className="truncate text-sm font-semibold leading-tight text-ink">{thread.peer.name}</Text>
          <PresenceLine online={thread.peer.online} lastSeen={thread.peer.last_seen} />
        </Box>
      </Box>

      {/* Messages — the ONLY thing that scrolls (min-h-0 lets it, not the page) */}
      <Box ref={scrollRef} onScroll={onScroll} className="relative flex-1 min-h-0 space-y-2.5 overflow-y-auto bg-surface-2/40 px-4 py-4">
        {thread.messages.length === 0 ? (
          <Box className="flex h-full items-center justify-center">
            <Text as="p" className="text-center text-xs text-text-3">
              {t("noMessagesYet", { name: firstName })}
            </Text>
          </Box>
        ) : (
          thread.messages.map((m) => {
            const key = dayKey(m.at);
            const showDay = key !== lastDay;
            lastDay = key;
            return (
              <Box key={m.id}>
                {showDay && (
                  <Box className="my-3 flex items-center justify-center">
                    <Text as="span" className="rounded-full bg-surface-3 px-2.5 py-0.5 text-[10px] font-medium text-text-3">
                      {dayLabel(m.at, t, locale)}
                    </Text>
                  </Box>
                )}
                <Box className={cn("flex items-end gap-2", m.from_me ? "justify-end" : "justify-start")}>
                  {!m.from_me && (
                    <UserAvatar src={thread.peer.avatar_url} name={thread.peer.name} className="size-6 shrink-0" />
                  )}
                  <Box className="max-w-[78%]">
                    <Box
                      className={cn(
                        "rounded-2xl px-3.5 py-2 text-[13px] leading-snug",
                        m.from_me
                          ? "rounded-ee-sm bg-accent-blue text-white"
                          : "rounded-es-sm border border-line bg-surface text-ink",
                      )}
                    >
                      {m.body && (
                        <Text as="span" className="whitespace-pre-wrap break-words text-inherit">
                          <Linkify>{m.body}</Linkify>
                        </Text>
                      )}
                      {m.attachment && <MessageAttachment m={m} mine={m.from_me} />}
                    </Box>
                    <Text as="p" className={cn("mt-0.5 text-[10px] text-text-3", m.from_me ? "text-end" : "text-start")}>
                      {when(m.at)}
                    </Text>
                  </Box>
                </Box>
              </Box>
            );
          })
        )}

        {/* Optimistic bubbles — your message shows instantly, before the server
            confirms it; a failed send offers Retry rather than vanishing. */}
        {pending.map((p) => (
          <Box key={p.tempId} className="flex items-end justify-end gap-2">
            <Box className="max-w-[78%]">
              <Box
                className={cn(
                  "rounded-2xl rounded-ee-sm px-3.5 py-2 text-[13px] leading-snug",
                  p.failed ? "border border-danger/40 bg-danger/10 text-ink" : "bg-accent-blue/70 text-white",
                )}
              >
                <Text as="span" className="whitespace-pre-wrap break-words text-inherit">
                  <Linkify>{p.body}</Linkify>
                </Text>
              </Box>
              {p.failed ? (
                <Text as="p" className="mt-0.5 text-end text-[10px] text-danger">
                  {t("notDelivered")}{" "}
                  <button type="button" onClick={() => onRetry(p.tempId)} className="font-semibold underline">
                    {t("retry")}
                  </button>
                </Text>
              ) : (
                <Text as="p" className="mt-0.5 text-end text-[10px] text-text-3">{t("sending")}</Text>
              )}
            </Box>
          </Box>
        ))}
      </Box>

      {/* A nudge back to the newest message when the reader has scrolled up. */}
      {showJump && (
        <Box className="relative">
          <button
            type="button"
            onClick={scrollToBottom}
            className="absolute -top-12 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 text-[11px] font-medium text-accent-blue shadow-sm hover:bg-surface-2"
          >
            <ArrowDown className="h-3.5 w-3.5" />
            {t("latest")}
          </button>
        </Box>
      )}

      {/* Composer */}
      <Box className="border-t border-line p-3">
        {/* Selected attachment, shown before it is sent. */}
        {file && (
          <Box className="mb-2 flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-xs">
            <FileText className="h-4 w-4 shrink-0 text-accent-blue" />
            <Text as="span" className="min-w-0 flex-1 truncate font-medium text-ink">{file.name}</Text>
            <Text as="span" className="shrink-0 text-text-3">{t("fileSize", { size: (file.size / 1024 / 1024).toFixed(1) })}</Text>
            <button type="button" onClick={() => setFile(null)} aria-label={t("removeAttachment")} className="shrink-0 text-text-3 hover:text-danger">
              <X className="h-3.5 w-3.5" />
            </button>
          </Box>
        )}
        <Box className="flex items-end gap-2">
          <input
            ref={fileRef}
            type="file"
            hidden
            accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t("attach")}
            title={t("attachTitle")}
            onClick={() => fileRef.current?.click()}
            className="h-10 w-10 shrink-0 text-text-2 hover:text-ink"
          >
            <Paperclip className="h-5 w-5" />
          </Button>
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            maxLength={MESSAGE_MAX_LENGTH}
            placeholder={t("placeholder", { name: firstName })}
            className="max-h-32 min-h-[40px] flex-1 resize-none rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none focus:border-accent-blue"
          />
          <EmojiPicker onSelect={(e) => insertEmoji(inputRef, setInput, e)} />
          <Button
            onClick={submit}
            disabled={input.trim().length === 0 && !file}
            className="h-10 shrink-0 gap-1.5 bg-navy text-paper hover:bg-navy-soft"
          >
            <Send className="h-4 w-4" />
            <Text as="span" className="hidden text-inherit sm:inline">{t("send")}</Text>
          </Button>
        </Box>
        <Text as="p" className="mt-1 px-1 text-[10px] text-text-3">
          {t("composerHint")}
        </Text>
      </Box>
    </Box>
  );
}

/* ── Page ── */
export function MessagesContent() {
  const t = useTranslations("community.messages");
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const withParam = params.get("with");

  const [conversations, setConversations] = useState(null);
  const [activeId, setActiveId] = useState(withParam ? Number(withParam) : null);
  const [thread, setThread] = useState(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [pending, setPending] = useState([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState(null);

  const loadConversations = useCallback(() => {
    return fetchConversations()
      .then((d) => setConversations(d.conversations || []))
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!user) return;
    loadConversations();
  }, [user, loadConversations]);

  // The deep link (?with=) selects a conversation.
  useEffect(() => {
    if (withParam) setActiveId(Number(withParam));
  }, [withParam]);

  // Load (and mark read) the open thread; refresh the list so its unread clears.
  const loadThread = useCallback((id) => {
    if (!id) return;
    setLoadingThread(true);
    fetchThread(id)
      .then((d) => setThread(d))
      .catch((e) => setError(e.message))
      .finally(() => setLoadingThread(false));
  }, []);

  useEffect(() => {
    if (!activeId) { setThread(null); return; }
    loadThread(activeId);
  }, [activeId, loadThread]);

  // Light polling: the open thread and the list, so a reply (and presence)
  // lands without a refresh. No websocket — a message is not a chat-app.
  useEffect(() => {
    if (!user) return undefined;
    const t = setInterval(() => {
      loadConversations();
      if (activeId) {
        fetchThread(activeId).then(setThread).catch(() => {});
      }
    }, 15000);
    return () => clearInterval(t);
  }, [user, activeId, loadConversations]);

  const [composing, setComposing] = useState(false);

  const select = (id) => {
    setActiveId(id);
    setPending([]); // in-flight bubbles belong to the thread they were sent in
    // Keep the URL in sync so Back works and the thread is shareable in-app.
    router.replace(`/messages?with=${id}`, { scroll: false });
  };

  const back = () => {
    setActiveId(null);
    setThread(null);
    setPending([]);
    router.replace("/messages", { scroll: false });
  };

  // Optimistic: show the bubble at once, reconcile when the server replies, and
  // mark it failed (with a Retry) rather than letting it disappear on error.
  const deliver = useCallback((toId, body, tempId) => {
    sendMessage(toId, body)
      .then((d) => {
        setThread((prev) =>
          prev && prev.peer.user_id === toId
            ? { ...prev, messages: [...prev.messages, d.message] }
            : prev,
        );
        setPending((p) => p.filter((m) => m.tempId !== tempId));
        loadConversations();
      })
      .catch(() =>
        setPending((p) => p.map((m) => (m.tempId === tempId ? { ...m, failed: true } : m))),
      );
  }, [loadConversations]);

  // A file send is not optimistic (there is no local URL to preview): it awaits
  // the server, then appends the returned message. A text-only send stays
  // optimistic with a Retry on failure.
  const sendWithFile = (toId, body, file) => {
    sendMessage(toId, body, file)
      .then((d) => {
        setThread((prev) =>
          prev && prev.peer.user_id === toId
            ? { ...prev, messages: [...prev.messages, d.message] }
            : prev,
        );
        loadConversations();
      })
      .catch((e) => setError(e.message));
  };

  const onSend = (body, file) => {
    if (!activeId) return;
    if (file) {
      sendWithFile(activeId, body, file);
      return;
    }
    const tempId = `tmp-${Date.now()}`;
    setPending((p) => [...p, { tempId, body, failed: false }]);
    deliver(activeId, body, tempId);
  };

  const onRetry = (tempId) => {
    setPending((p) => {
      const item = p.find((m) => m.tempId === tempId);
      if (item) deliver(activeId, item.body, tempId);
      return p.map((m) => (m.tempId === tempId ? { ...m, failed: false } : m));
    });
  };

  return (
    <Box className="space-y-5">
      <PageHeader
        eyebrow={t("eyebrow")}
        title={t("title")}
        summary={t("summary")}
      />

      <NewMessageDialog
        open={composing}
        onOpenChange={setComposing}
        onPick={(id) => { setComposing(false); select(id); }}
      />

      {error && (
        <Card className="p-4">
          <Text as="p" className="text-sm text-danger">{error}</Text>
        </Card>
      )}

      {/* The card is capped to the viewport so only the thread body scrolls —
          the header, composer, sidebar and page stay put. min-h keeps it usable
          on short screens. */}
      <Card className="h-[calc(100dvh-12rem)] min-h-[460px] gap-0 overflow-hidden p-0">
        <Box className="grid h-full md:grid-cols-[300px_1fr]">
          {/* List — its own scroll; hidden on mobile when a thread is open. */}
          <Box className={cn("h-full min-h-0 overflow-y-auto border-line md:border-e", activeId && "hidden md:block")}>
            {conversations === null ? (
              <Box className="space-y-3 p-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Box key={i} className="flex items-center gap-3">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <Box className="flex-1 space-y-2">
                      <Skeleton className="h-3 w-24" />
                      <Skeleton className="h-3 w-36" />
                    </Box>
                  </Box>
                ))}
              </Box>
            ) : (
              <>
                {/* Start a conversation from here (audit ME1): the page used
                    to send the learner back to the dashboard's "Say hi". */}
                <Box className="sticky top-0 z-10 space-y-2 border-b border-line bg-surface p-2.5">
                  <Button
                    size="sm"
                    onClick={() => setComposing(true)}
                    className="w-full cursor-pointer gap-1.5 text-xs font-semibold"
                  >
                    <SquarePen className="size-3.5" />
                    {t("newMessage")}
                  </Button>
                {conversations.length > 0 && (
                    <Box className="relative">
                      <Search className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-3" />
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={t("search")}
                        className="w-full rounded-lg border border-line bg-surface-2 py-1.5 ps-8 pe-2.5 text-xs text-ink outline-none focus:border-accent-blue"
                      />
                    </Box>
                )}
                </Box>
                <ConversationList
                  items={conversations.filter((c) =>
                    c.name.toLowerCase().includes(query.trim().toLowerCase()),
                  )}
                  activeId={activeId}
                  onSelect={select}
                  searching={query.trim().length > 0}
                />
              </>
            )}
          </Box>

          {/* Thread — hidden on mobile when no thread is open. */}
          <Box className={cn("h-full min-h-0", !activeId && "hidden md:block")}>
            <Thread
              thread={thread}
              loading={loadingThread}
              onSend={onSend}
              pending={pending}
              onRetry={onRetry}
              onBack={back}
            />
          </Box>
        </Box>
      </Card>
    </Box>
  );
}

/**
 * "New message": search a colleague by name and open the thread with them
 * (audit ME1). It reuses the community people search, the same one the kudos
 * picker reads, and lands on `?with=<id>`, which opens an empty thread when
 * there is no history yet, so the first message is sent from the usual
 * composer.
 */
function NewMessageDialog({ open, onOpenChange, onPick }) {
  const t = useTranslations("community.messages");
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);

  useEffect(() => {
    if (!open) { setQ(""); setResults(null); return undefined; }
    let live = true;
    const id = setTimeout(() => {
      searchPeople({ q: q.trim() || undefined })
        .then((d) => live && setResults(d.people || []))
        .catch(() => live && setResults([]));
    }, 180);
    return () => { live = false; clearTimeout(id); };
  }, [q, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("newMessage")}</DialogTitle>
          <DialogDescription>{t("newMessageHint")}</DialogDescription>
        </DialogHeader>
        <Box className="relative">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-text-3" />
          <input
            autoFocus
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("findPerson")}
            aria-label={t("findPerson")}
            className="w-full rounded-lg border border-line bg-surface-2 py-2 ps-8 pe-2.5 text-sm text-ink outline-none focus:border-accent-blue"
          />
        </Box>
        <Box className="max-h-64 overflow-y-auto rounded-md border border-line">
          {results === null ? (
            <Box className="space-y-2 p-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></Box>
          ) : results.length === 0 ? (
            <Text as="p" className="p-3 text-center text-xs text-text-3">{t("noPeople")}</Text>
          ) : (
            results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onPick(p.id)}
                className="flex w-full cursor-pointer items-center gap-3 border-b border-line p-2.5 text-start last:border-0 hover:bg-surface-2"
              >
                <UserAvatar src={p.avatar} name={p.name} className="size-8" />
                <Box className="min-w-0">
                  <Text as="p" className="truncate text-sm font-semibold text-ink">{p.name}</Text>
                  {p.department && <Text as="p" className="truncate text-xs text-text-3">{p.department}</Text>}
                </Box>
              </button>
            ))
          )}
        </Box>
      </DialogContent>
    </Dialog>
  );
}
