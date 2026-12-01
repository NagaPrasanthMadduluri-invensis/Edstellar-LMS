"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ArrowLeft,
  Award,
  BookmarkPlus,
  ExternalLink,
  FileText,
  Hash,
  Heart,
  HelpCircle,
  Link2,
  Loader2,
  MessageSquare,
  MessagesSquare,
  Paperclip,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  UsersRound,
  X,
} from "lucide-react";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { EmojiPicker, insertEmoji } from "@/components/shared/emoji-picker";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import {
  COMMUNITY_BODY_MAX,
  COMMUNITY_TITLE_MAX,
  COMMUNITY_HASHTAGS_PER_POST_MAX,
  KUDOS_MESSAGE_MAX,
} from "@/lib/content-limits";
import { normalizeHashtag } from "@/lib/community-hashtags";
import { useAuth } from "@/hooks/use-auth";
import {
  communityResourceFileUrl,
  createCommunityPost,
  createCommunityReply,
  createCommunityResource,
  deleteCommunityPost,
  deleteCommunityReply,
  fetchCommunityFeed,
  fetchCommunityGroups,
  fetchCommunityLikers,
  fetchCommunityPost,
  fetchKudosLeaderboard,
  fetchMyCertificates,
  fetchTrendingHashtags,
  giveKudos,
  joinCommunityGroup,
  leaveCommunityGroup,
  reactToCommunityPost,
  removeCommunityReaction,
  searchPeople,
  suggestHashtags,
} from "@/services/api/learner/community-api";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ReactionControls, ReplyThread, StaffChip, useTimeAgo } from "@/components/shared/community-engagement";
import { Linkify } from "@/components/shared/linkify";

// The learner portal's calls for the shared engagement component. Module
// level, so its identity is stable across renders.
const LEARNER_ENGAGEMENT = {
  react: (postId, kind) => reactToCommunityPost({ postId, kind }),
  unreact: (postId) => removeCommunityReaction({ postId }),
  fetchReactors: async (postId) => {
    const r = await fetchCommunityLikers({ postId });
    return {
      counts: r.counts,
      people: (r.likers ?? []).map((p) => ({
        id: p.user_id,
        name: p.name,
        avatar: p.avatar,
        kind: p.kind,
        isMe: p.is_me,
        isStaff: p.is_staff,
      })),
    };
  },
  createReply: (postId, body, parentReplyId) =>
    createCommunityReply({ postId, body, parentReplyId }),
};

// Tab and type names come from messages (community.tabs / community.types),
// looked up by `key` where they are rendered.
const TYPE_TABS = [
  { key: "all" },
  { key: "question" },
  { key: "achievement" },
  { key: "discussion" },
  { key: "resource" },
];

const TYPE_META = {
  question: { icon: HelpCircle, tone: "bg-accent-tint text-accent-blue" },
  achievement: { icon: Award, tone: "bg-[#FBF3E6] text-[#8A6200]" },
  discussion: { icon: MessagesSquare, tone: "bg-[#F3EEFC] text-[#6D28D9]" },
  kudos: { icon: Sparkles, tone: "bg-success/10 text-success" },
  resource: { icon: BookmarkPlus, tone: "bg-accent-tint text-accent-blue" },
};

function initials(name = "") {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "?";
}

export function CommunityContent() {
  const t = useTranslations("community");
  const { user } = useAuth();
  const [posts, setPosts] = useState(null);
  const [nextCursor, setNextCursor] = useState(null);
  const [error, setError] = useState(null);
  const [disabled, setDisabled] = useState(false);
  const [tab, setTab] = useState("all");
  const [hashtag, setHashtag] = useState(null); // active hashtag filter (normalised tag)
  const [loadingMore, setLoadingMore] = useState(false);
  const [composeOpen, setComposeOpen] = useState(false);
  const [kudosOpen, setKudosOpen] = useState(false);
  const [trending, setTrending] = useState([]);
  const [groups, setGroups] = useState([]);
  const [activeGroup, setActiveGroup] = useState(null); // the group being viewed, or null (main feed)
  const [groupBusy, setGroupBusy] = useState(false);

  async function load(reset) {
    try {
      const data = await fetchCommunityFeed({
        type: tab,
        hashtag: hashtag || undefined,
        group: activeGroup?.id || undefined,
        cursor: reset ? undefined : nextCursor,
      });
      setPosts((prev) => (reset || !prev ? data.posts : [...prev, ...data.posts]));
      setNextCursor(data.nextCursor);
      setDisabled(false);
      setError(null);
    } catch (e) {
      if (e.status === 403) setDisabled(true);
      else setError(e.message);
    }
  }

  useEffect(() => {
    if (!user) return;
    setPosts(null);
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, tab, hashtag, activeGroup]);

  // Trending hashtags — fetched once; a quiet failure just hides the row.
  useEffect(() => {
    if (!user) return;
    fetchTrendingHashtags()
      .then((d) => setTrending(d.hashtags || []))
      .catch(() => setTrending([]));
  }, [user]);

  const loadGroups = useCallback(() => {
    return fetchCommunityGroups()
      .then((d) => setGroups(d.groups || []))
      .catch(() => setGroups([]));
  }, []);

  useEffect(() => {
    if (!user) return;
    loadGroups();
  }, [user, loadGroups]);

  function openGroup(g) {
    setActiveGroup(g);
    setHashtag(null);
    setTab("all");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function backToCommunity() {
    setActiveGroup(null);
  }

  async function toggleJoin() {
    if (!activeGroup || groupBusy) return;
    setGroupBusy(true);
    const joining = !activeGroup.joined;
    try {
      if (joining) await joinCommunityGroup({ groupId: activeGroup.id });
      else await leaveCommunityGroup({ groupId: activeGroup.id });
      setActiveGroup((g) => ({
        ...g,
        joined: joining,
        memberCount: Math.max(0, (g.memberCount ?? 0) + (joining ? 1 : -1)),
      }));
      loadGroups();
    } catch {
      /* leave the button state; a refetch of groups keeps truth */
    } finally {
      setGroupBusy(false);
    }
  }

  function pickHashtag(tag) {
    setHashtag(tag);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function loadMore() {
    setLoadingMore(true);
    await load(false);
    setLoadingMore(false);
  }

  function onCreated(post) {
    setPosts((prev) => [post, ...(prev ?? [])]);
    setComposeOpen(false);
  }
  function onDeleted(id) {
    setPosts((prev) => (prev ?? []).filter((p) => p.id !== id));
  }

  if (disabled) {
    return (
      <Card className="p-10 text-center">
        <MessagesSquare className="mx-auto h-8 w-8 text-ink/30" />
        <Text as="p" className="mt-3 font-semibold text-ink">
          {t("feed.disabledTitle")}
        </Text>
        <Text as="p" className="mt-1 text-sm text-ink/60">
          {t("feed.disabledBody")}
        </Text>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="p-8 text-center">
        <Text as="p" className="text-error text-sm">{error}</Text>
        <Button size="sm" variant="outline" className="mt-3" onClick={() => load(true)}>
          {t("feed.retry")}
        </Button>
      </Card>
    );
  }

  const canPost = !activeGroup || activeGroup.joined;

  return (
    <Box className="space-y-5">
      {/* Spaces: the main community plus the admin-created groups you can join. */}
      {(groups.length > 0 || activeGroup) && (
        <Box className="flex flex-wrap items-center gap-2">
          <Text as="span" className="inline-flex items-center gap-1 text-xs font-semibold text-ink/50">
            <UsersRound className="h-3.5 w-3.5" />{t("feed.spaces")}
          </Text>
          <button
            type="button"
            onClick={backToCommunity}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
              !activeGroup ? "border-navy/20 bg-navy text-white" : "border-border bg-white text-ink/70 hover:border-navy/20",
            )}
          >
            {t("feed.community")}
          </button>
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => openGroup(g)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                activeGroup?.id === g.id ? "border-navy/20 bg-navy text-white" : "border-border bg-white text-ink/70 hover:border-navy/20",
              )}
            >
              {g.name}
              {g.joined && <Text as="span" className="ms-1 text-[10px] opacity-70">{t("feed.joined")}</Text>}
            </button>
          ))}
        </Box>
      )}

      {/* Group header, when a group is open. */}
      {activeGroup && (
        <Card className="p-4">
          <Box className="flex items-start justify-between gap-3">
            <Box className="min-w-0">
              <button
                type="button"
                onClick={backToCommunity}
                className="mb-1 inline-flex items-center gap-1 text-xs text-ink/50 transition-colors hover:text-ink"
              >
                <ArrowLeft className="h-3 w-3 rtl:-scale-x-100" />{t("feed.backToCommunity")}
              </button>
              <Text as="h2" className="text-lg font-bold text-ink">{activeGroup.name}</Text>
              {activeGroup.description && (
                <Text as="p" className="mt-0.5 text-sm text-ink/70">{activeGroup.description}</Text>
              )}
              <Text as="p" className="mt-1 inline-flex items-center gap-1 text-xs text-ink/50">
                <Users className="h-3 w-3" />
                {t("feed.memberCount", { count: activeGroup.memberCount ?? 0 })}
              </Text>
            </Box>
            <Button
              size="sm"
              variant={activeGroup.joined ? "outline" : "default"}
              disabled={groupBusy}
              onClick={toggleJoin}
            >
              {activeGroup.joined ? t("feed.leave") : t("feed.join")}
            </Button>
          </Box>
        </Card>
      )}

      <Box className="flex flex-wrap items-center justify-between gap-3">
        <Box className="flex flex-wrap gap-2">
          {TYPE_TABS.map((tabItem) => (
            <button
              key={tabItem.key}
              type="button"
              onClick={() => setTab(tabItem.key)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                tab === tabItem.key
                  ? "border-navy/20 bg-navy text-white shadow-sm"
                  : "border-border bg-white text-ink/70 hover:border-navy/20 hover:text-navy",
              )}
            >
              {t(`tabs.${tabItem.key}`)}
            </button>
          ))}
        </Box>
        <Box className="flex gap-2">
          {!activeGroup && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setKudosOpen(true)}>
              <Sparkles className="h-4 w-4" />
              {t("feed.giveKudos")}
            </Button>
          )}
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!canPost}
            title={canPost ? undefined : t("feed.joinToPost")}
            onClick={() => setComposeOpen(true)}
          >
            <Plus className="h-4 w-4" />
            {t("feed.shareSomething")}
          </Button>
        </Box>
      </Box>

      {/* Trending hashtags — a quick way into popular discussions. */}
      {trending.length > 0 && !hashtag && (
        <Box className="flex flex-wrap items-center gap-2">
          <Text as="span" className="text-xs font-semibold text-ink/50">{t("feed.trending")}</Text>
          {trending.map((h) => (
            <button
              key={h.tag}
              type="button"
              onClick={() => pickHashtag(h.tag)}
              className="inline-flex items-center gap-0.5 rounded-full border border-border bg-white px-2.5 py-1 text-xs font-medium text-accent-blue transition-colors hover:border-accent-blue/40 hover:bg-accent-tint"
            >
              <Hash className="h-3 w-3" />{h.label}
            </button>
          ))}
        </Box>
      )}

      {/* Active hashtag filter banner. */}
      {hashtag && (
        <Box className="flex items-center justify-between gap-3 rounded-lg border border-accent-blue/25 bg-accent-tint px-3 py-2">
          <Text as="span" className="inline-flex items-center gap-1 text-sm font-semibold text-accent-blue">
            <Hash className="h-4 w-4" />{t("feed.postsTagged", { tag: hashtag })}
          </Text>
          <button
            type="button"
            onClick={() => setHashtag(null)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-ink/60 hover:text-ink"
          >
            <X className="h-3.5 w-3.5" />{t("feed.clear")}
          </button>
        </Box>
      )}

      {posts === null ? (
        <FeedSkeleton />
      ) : posts.length === 0 ? (
        <Card className="p-10 text-center">
          <Text as="p" className="font-semibold text-ink">{t("feed.nothingYet")}</Text>
          <Text as="p" className="mt-1 text-sm text-ink/60">
            {t("feed.nothingYetBody")}
          </Text>
        </Card>
      ) : (
        <Box className="space-y-4">
          {posts.map((p) => (
            <CommunityPostCard key={p.id} post={p} onDeleted={onDeleted} onHashtag={pickHashtag} />
          ))}
          {nextCursor && (
            <Box className="flex justify-center pt-1">
              <Button variant="outline" size="sm" disabled={loadingMore} onClick={loadMore}>
                {loadingMore ? t("feed.loading") : t("feed.loadMore")}
              </Button>
            </Box>
          )}
        </Box>
      )}

      <ComposeDialog
        open={composeOpen}
        onOpenChange={setComposeOpen}
        onCreated={onCreated}
        groupId={activeGroup?.id ?? null}
        groupName={activeGroup?.name ?? null}
      />
      <KudosDialog open={kudosOpen} onOpenChange={setKudosOpen} onCreated={onCreated} />
    </Box>
  );
}

export function CommunityPostCard({ post, onDeleted, onHashtag }) {
  const t = useTranslations("community");
  const timeAgo = useTimeAgo();
  const meta = TYPE_META[post.type] ?? TYPE_META.discussion;
  const TypeIcon = meta.icon;

  const [replyCount, setReplyCount] = useState(post.replyCount);
  const [open, setOpen] = useState(false);
  const [replies, setReplies] = useState(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function toggleReplies() {
    const willOpen = !open;
    setOpen(willOpen);
    if (willOpen && replies === null) {
      try {
        const data = await fetchCommunityPost({ postId: post.id });
        setReplies(data.replies);
      } catch {
        setReplies([]);
      }
    }
  }

  // Keep the visible count in step with the thread (responses count too).
  function changeReplies(update) {
    const prev = replies ?? [];
    const next = typeof update === "function" ? update(prev) : update;
    setReplies(next);
    setReplyCount((c) => Math.max(0, c + (next.length - prev.length)));
  }

  async function deleteOwnReply(reply) {
    try {
      await deleteCommunityReply({ replyId: reply.id });
      return true;
    } catch {
      return false;
    }
  }

  async function removePost() {
    setDeleting(true);
    try {
      await deleteCommunityPost({ postId: post.id });
      onDeleted?.(post.id);
    } catch {
      setDeleting(false);
      setConfirmDel(false);
    }
  }

  return (
    <Card className="p-0 overflow-hidden">
      <Box className="p-5">
        <Box className="flex items-start gap-3">
          {post.author?.avatar ? (
            <UserAvatar src={post.author.avatar} name={post.author?.name} className="size-10 shrink-0" />
          ) : (
            <Box className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-bold text-white">
              {initials(post.author?.name)}
            </Box>
          )}
          <Box className="min-w-0 flex-1">
            <Box className="flex flex-wrap items-center gap-2">
              <Text as="span" className="text-sm font-semibold text-ink">
                {post.author?.name || t("post.someone")}
              </Text>
              {post.author?.isStaff && <StaffChip />}
              <Text as="span" className="text-xs text-ink/45">
                {timeAgo(post.createdAt)}
              </Text>
              <Text
                as="span"
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold",
                  meta.tone,
                )}
              >
                <TypeIcon className="h-3 w-3" />
                {t(`types.${TYPE_META[post.type] ? post.type : "discussion"}`)}
              </Text>
            </Box>

            {post.type === "kudos" && post.recipient && (
              <Box className="mt-1.5 inline-flex flex-wrap items-center gap-2">
                <Text as="span" className="text-sm text-ink/60">{t("post.gaveKudosTo")}</Text>
                {post.recipient.avatar ? (
                  <UserAvatar src={post.recipient.avatar} name={post.recipient.name} className="size-6 shrink-0" />
                ) : (
                  <Box className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success/15 text-[10px] font-bold text-success">
                    {initials(post.recipient.name)}
                  </Box>
                )}
                <Text as="span" className="text-sm font-semibold text-ink">{post.recipient.name}</Text>
              </Box>
            )}

            {post.title && (
              <Text as="h3" className="mt-1.5 text-lg font-bold text-ink">
                {post.title}
              </Text>
            )}
            {post.body && (
              <Text as="p" className="mt-1 whitespace-pre-wrap text-sm text-ink/80">
                <Linkify className="text-accent-blue">{post.body}</Linkify>
              </Text>
            )}

            {post.resource && <ResourceBlock post={post} />}

            {post.certificate && (
              <Box className="mt-3 flex items-center gap-3 rounded-lg border border-success/25 bg-success/5 p-3">
                <Award className="h-5 w-5 shrink-0 text-success" />
                <Box className="min-w-0 flex-1">
                  <Text as="p" className="text-sm font-semibold text-ink">
                    {t("post.certificateEarned")}
                    {post.certificate.revoked && (
                      <Text as="span" className="ms-2 text-xs font-bold text-error">
                        {t("post.revoked")}
                      </Text>
                    )}
                  </Text>
                  <Text as="p" className="font-mono text-xs text-ink/50">
                    {post.certificate.code}
                  </Text>
                </Box>
                <Link
                  href="/certifications"
                  className="shrink-0 text-xs font-semibold text-accent-blue hover:underline"
                >
                  {t("post.view")}
                </Link>
              </Box>
            )}

            {post.hashtags?.length > 0 && (
              <Box className="mt-3 flex flex-wrap gap-1.5">
                {post.hashtags.map((h) => (
                  <button
                    key={h.tag}
                    type="button"
                    onClick={() => onHashtag?.(h.tag)}
                    className="inline-flex items-center gap-0.5 rounded-full bg-accent-tint px-2 py-0.5 text-xs font-medium text-accent-blue transition-colors hover:underline"
                  >
                    <Hash className="h-3 w-3" />{h.label}
                  </button>
                ))}
              </Box>
            )}
          </Box>

          {post.isMine && (
            <Button
              variant="ghost"
              size="icon-sm"
              className="shrink-0 text-ink/40 hover:text-error"
              aria-label={t("post.deletePost")}
              onClick={() => setConfirmDel(true)}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </Box>

        <Box className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-3">
          <ReactionControls postId={post.id} initial={post} api={LEARNER_ENGAGEMENT} />
          <button
            type="button"
            onClick={toggleReplies}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink/55 transition-colors hover:text-ink"
          >
            <MessageSquare className="h-4 w-4" />
            {post.type === "question"
              ? (replyCount > 0 ? t("post.contributionsCount", { count: replyCount }) : t("post.contributionsLabel"))
              : (replyCount > 0 ? t("post.commentsCount", { count: replyCount }) : t("post.commentsLabel"))}
          </button>
        </Box>
      </Box>

      {open && (
        <Box className="border-t border-border bg-surface-2 p-5">
          {replies === null ? (
            <Skeleton className="h-10 w-full" />
          ) : (
            <ReplyThread
              post={post}
              replies={replies}
              onRepliesChange={changeReplies}
              api={LEARNER_ENGAGEMENT}
              canDelete={(r) => r.isMine}
              onDelete={deleteOwnReply}
            />
          )}
        </Box>
      )}

      <AlertDialog open={confirmDel} onOpenChange={(o) => { if (!deleting) setConfirmDel(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("post.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("post.deleteBody")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("post.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={removePost} disabled={deleting} className="bg-error hover:bg-error text-white">
              {deleting ? t("post.deleting") : t("post.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </Card>
  );
}

// Discussions are admin-curated (§10.41), so the learner composer offers only
// questions and achievements. Admins start discussion threads.
const COMPOSE_TYPES = [
  { key: "question", labelKey: "askQuestion", icon: HelpCircle, hintKey: "askQuestionHint" },
  { key: "achievement", labelKey: "shareAchievement", icon: Award, hintKey: "shareAchievementHint" },
  { key: "resource", labelKey: "shareResource", icon: BookmarkPlus, hintKey: "shareResourceHint" },
];

function ComposeDialog({ open, onOpenChange, onCreated, groupId = null, groupName = null }) {
  const t = useTranslations("community.compose");
  const [step, setStep] = useState(1);
  const [type, setType] = useState(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const bodyRef = useRef(null);
  const [certId, setCertId] = useState("");
  const [certs, setCerts] = useState(null);
  const [tags, setTags] = useState([]); // [{tag,label}]
  const [resourceMode, setResourceMode] = useState("link"); // 'link' | 'file'
  const [link, setLink] = useState("");
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!open) {
      // reset on close
      setStep(1); setType(null); setTitle(""); setBody(""); setCertId(""); setTags([]); setErr(null);
      setResourceMode("link"); setLink(""); setFile(null);
    }
  }, [open]);

  async function pick(kind) {
    setType(kind);
    setStep(2);
    if (kind === "achievement" && certs === null) {
      try {
        const data = await fetchMyCertificates();
        setCerts((data.certificates || []).filter((c) => !c.isRevoked));
      } catch {
        setCerts([]);
      }
    }
  }

  async function submit() {
    setErr(null);
    setSubmitting(true);
    try {
      if (type === "resource") {
        if (!title.trim()) { setErr(t("errTitle")); setSubmitting(false); return; }
        if (resourceMode === "link" && !link.trim()) { setErr(t("errLink")); setSubmitting(false); return; }
        if (resourceMode === "file" && !file) { setErr(t("errFile")); setSubmitting(false); return; }
        if (tags.length === 0) { setErr(t("errHashtag")); setSubmitting(false); return; }
        const { post } = await createCommunityResource({
          title: title.trim(),
          body: body.trim() || undefined,
          hashtags: tags.map((tag) => tag.label).join(" "),
          link: resourceMode === "link" ? link.trim() : undefined,
          file: resourceMode === "file" ? file : undefined,
        });
        onCreated(post);
        return;
      }
      const payload = { type };
      if (type === "achievement") {
        if (!certId) { setErr(t("errCertificate")); setSubmitting(false); return; }
        payload.certificateId = Number(certId);
        payload.body = body.trim() || undefined;
      } else {
        if (!title.trim()) { setErr(t("errTitle")); setSubmitting(false); return; }
        payload.title = title.trim();
        payload.body = body.trim() || undefined;
      }
      if (tags.length === 0) {
        setErr(t("errHashtag"));
        setSubmitting(false);
        return;
      }
      payload.hashtags = tags.map((tag) => tag.label);
      if (groupId) payload.groupId = groupId;
      const { post } = await createCommunityPost(payload);
      onCreated(post);
    } catch (e) {
      setErr(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!submitting) onOpenChange(o); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {step === 1 ? t("step1Title") : t(COMPOSE_TYPES.find((c) => c.key === type)?.labelKey)}
          </DialogTitle>
          <DialogDescription>
            {step === 1
              ? t("step1Description")
              : groupName
                ? t("postingIn", { group: groupName })
                : t("visibleToOrg")}
          </DialogDescription>
        </DialogHeader>

        {step === 1 ? (
          <Box className="grid gap-3">
            {COMPOSE_TYPES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => pick(c.key)}
                className="flex items-center gap-3 rounded-xl border border-border p-4 text-start transition-colors hover:border-navy/30 hover:bg-surface-2"
              >
                <Box className="flex h-10 w-10 items-center justify-center rounded-full bg-accent-tint text-accent-blue">
                  <c.icon className="h-5 w-5" />
                </Box>
                <Box>
                  <Text as="p" className="font-semibold text-ink">{t(c.labelKey)}</Text>
                  <Text as="p" className="text-xs text-ink/55">{t(c.hintKey)}</Text>
                </Box>
              </button>
            ))}
          </Box>
        ) : (
          <Box className="space-y-4">
            {type === "achievement" ? (
              <Box className="space-y-1.5">
                <Label htmlFor="cert" className="text-sm font-medium text-ink/80">{t("certificate")}</Label>
                {certs === null ? (
                  <Skeleton className="h-10 w-full" />
                ) : certs.length === 0 ? (
                  <Text as="p" className="text-sm text-ink/60">
                    {t("noCertificates")}
                  </Text>
                ) : (
                  <select
                    id="cert"
                    value={certId}
                    onChange={(e) => setCertId(e.target.value)}
                    className="h-10 w-full rounded-md border border-border bg-paper-warm px-3 text-sm"
                  >
                    <option value="">{t("chooseCertificate")}</option>
                    {certs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.courseName || c.journeyName}
                      </option>
                    ))}
                  </select>
                )}
              </Box>
            ) : (
              <Box className="space-y-1.5">
                <Label htmlFor="title" className="text-sm font-medium text-ink/80">{t("title")}</Label>
                <Input
                  id="title"
                  value={title}
                  maxLength={COMMUNITY_TITLE_MAX}
                  placeholder={
                    type === "question" ? t("titleQuestion")
                    : type === "resource" ? t("titleResource")
                    : t("titleOther")
                  }
                  onChange={(e) => setTitle(e.target.value)}
                />
              </Box>
            )}

            {type === "resource" && (
              <Box className="space-y-2">
                <Label className="text-sm font-medium text-ink/80">{t("whatSharing")}</Label>
                <Box className="flex gap-2">
                  {[
                    { key: "link", label: t("aLink"), icon: Link2 },
                    { key: "file", label: t("aFile"), icon: Paperclip },
                  ].map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => setResourceMode(m.key)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                        resourceMode === m.key
                          ? "border-navy/20 bg-navy text-white"
                          : "border-border bg-white text-ink/70 hover:border-navy/20",
                      )}
                    >
                      <m.icon className="h-3.5 w-3.5" />{m.label}
                    </button>
                  ))}
                </Box>
                {resourceMode === "link" ? (
                  <Input
                    value={link}
                    maxLength={2048}
                    placeholder="https://…"
                    onChange={(e) => setLink(e.target.value)}
                  />
                ) : (
                  <Box className="space-y-1.5">
                    <input
                      ref={fileRef}
                      type="file"
                      hidden
                      accept="application/pdf,image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => fileRef.current?.click()}>
                      <Paperclip className="h-4 w-4" />{file ? t("changeFile") : t("chooseFile")}
                    </Button>
                    {file && (
                      <Text as="p" className="text-xs text-ink/70">
                        {t("fileMeta", { name: file.name, size: (file.size / 1024 / 1024).toFixed(1) })}
                      </Text>
                    )}
                    <Text as="p" className="text-[11px] text-ink/45">
                      {t("fileHint")}
                    </Text>
                  </Box>
                )}
              </Box>
            )}

            <Box className="space-y-1.5">
              <Box className="flex items-center justify-between">
                <Label htmlFor="body" className="text-sm font-medium text-ink/80">
                  {type === "achievement" ? t("captionAchievement")
                    : type === "question" ? t("captionQuestion")
                    : type === "resource" ? t("captionResource")
                    : t("captionOther")}
                </Label>
                <EmojiPicker onSelect={(e) => insertEmoji(bodyRef, setBody, e)} />
              </Box>
              <Textarea
                ref={bodyRef}
                id="body"
                rows={4}
                value={body}
                maxLength={COMMUNITY_BODY_MAX}
                placeholder={type === "achievement" ? t("bodyAchievement") : t("bodyOther")}
                onChange={(e) => setBody(e.target.value)}
                className="resize-none bg-paper-warm"
              />
            </Box>

            <Box className="space-y-1.5">
              <Label className="text-sm font-medium text-ink/80">
                {t("hashtags")} <Text as="span" className="text-ink/45">{t("atLeastOne")}</Text>
              </Label>
              <HashtagInput value={tags} onChange={setTags} />
            </Box>

            {err && <Text as="p" className="text-sm text-error">{err}</Text>}
          </Box>
        )}

        <DialogFooter>
          {step === 2 && (
            <Button variant="outline" onClick={() => setStep(1)} disabled={submitting}>
              {t("back")}
            </Button>
          )}
          {step === 2 && (
            <Button onClick={submit} disabled={submitting}>
              {submitting ? t("posting") : t("post")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* A chip-style hashtag input with reuse-the-existing autocomplete. */
function HashtagInput({ value, onChange }) {
  const t = useTranslations("community.hashtagInput");
  const [input, setInput] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const atMax = value.length >= COMMUNITY_HASHTAGS_PER_POST_MAX;

  useEffect(() => {
    const q = input.trim();
    if (!q) { setSuggestions([]); return undefined; }
    let live = true;
    const id = setTimeout(() => {
      suggestHashtags({ q })
        .then((d) => {
          if (!live) return;
          const have = new Set(value.map((v) => v.tag));
          setSuggestions((d.hashtags || []).filter((h) => !have.has(h.tag)));
        })
        .catch(() => live && setSuggestions([]));
    }, 180);
    return () => { live = false; clearTimeout(id); };
  }, [input, value]);

  function addTag(raw) {
    const n = normalizeHashtag(raw);
    setInput("");
    setSuggestions([]);
    if (!n || atMax) return;
    if (!value.some((v) => v.tag === n.tag)) onChange([...value, n]);
  }
  function removeTag(tag) { onChange(value.filter((v) => v.tag !== tag)); }

  return (
    <Box className="space-y-1.5">
      <Box className="flex flex-wrap items-center gap-1.5 rounded-md border border-border bg-paper-warm p-2">
        {value.map((v) => (
          <Text as="span" key={v.tag} className="inline-flex items-center gap-1 rounded-full bg-accent-tint px-2 py-0.5 text-xs font-medium text-accent-blue">
            <Hash className="h-3 w-3" />{v.label}
            <button type="button" onClick={() => removeTag(v.tag)} aria-label={t("remove", { label: v.label })} className="text-accent-blue/60 hover:text-accent-blue">
              <X className="h-3 w-3" />
            </button>
          </Text>
        ))}
        {!atMax && (
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === "," || e.key === " ") { e.preventDefault(); addTag(input); }
              else if (e.key === "Backspace" && !input && value.length) removeTag(value[value.length - 1].tag);
            }}
            placeholder={value.length ? t("addAnother") : t("example")}
            className="min-w-[8rem] flex-1 bg-transparent px-1 py-0.5 text-sm outline-none"
          />
        )}
      </Box>
      {suggestions.length > 0 && (
        <Box className="flex flex-wrap gap-1.5">
          {suggestions.map((h) => (
            <button
              key={h.tag}
              type="button"
              onClick={() => addTag(h.label)}
              className="inline-flex items-center gap-0.5 rounded-full border border-border bg-white px-2 py-0.5 text-xs text-ink/70 transition-colors hover:border-accent-blue/40 hover:text-accent-blue"
            >
              <Hash className="h-3 w-3" />{h.label}
              <Text as="span" className="ms-0.5 text-ink/40">{h.count}</Text>
            </button>
          ))}
        </Box>
      )}
      <Text as="p" className="text-[11px] text-ink/45">
        {t("hint", { count: value.length, max: COMMUNITY_HASHTAGS_PER_POST_MAX })}
      </Text>
    </Box>
  );
}

/* Give kudos: pick a colleague, write a message. */
function KudosDialog({ open, onOpenChange, onCreated }) {
  const t = useTranslations("community.kudos");
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [recipient, setRecipient] = useState(null);
  const [message, setMessage] = useState("");
  const msgRef = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!open) { setQ(""); setResults([]); setRecipient(null); setMessage(""); setErr(null); }
  }, [open]);

  useEffect(() => {
    if (!open || recipient) return undefined;
    let live = true;
    const id = setTimeout(() => {
      searchPeople({ q: q.trim() || undefined })
        .then((d) => live && setResults(d.people || []))
        .catch(() => live && setResults([]));
    }, 180);
    return () => { live = false; clearTimeout(id); };
  }, [q, recipient, open]);

  async function submit() {
    if (!recipient) { setErr(t("errRecipient")); return; }
    if (!message.trim()) { setErr(t("errMessage")); return; }
    setErr(null);
    setSubmitting(true);
    try {
      const { post } = await giveKudos({ recipientUserId: recipient.id, message: message.trim() });
      onCreated(post);
      onOpenChange(false);
    } catch (e) {
      setErr(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!submitting) onOpenChange(o); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("description")}
          </DialogDescription>
        </DialogHeader>
        <Box className="space-y-4">
          {recipient ? (
            <Box className="flex items-center gap-3 rounded-lg border border-border bg-surface-2 p-3">
              {recipient.avatar ? (
                <UserAvatar src={recipient.avatar} name={recipient.name} className="size-9" />
              ) : (
                <Box className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">{initials(recipient.name)}</Box>
              )}
              <Box className="min-w-0 flex-1">
                <Text as="p" className="text-sm font-semibold text-ink">{recipient.name}</Text>
                {recipient.department && <Text as="p" className="text-xs text-ink/55">{recipient.department}</Text>}
              </Box>
              <button type="button" onClick={() => setRecipient(null)} className="text-xs font-semibold text-accent-blue hover:underline">{t("change")}</button>
            </Box>
          ) : (
            <Box className="space-y-1.5">
              <Label className="text-sm font-medium text-ink/80">{t("who")}</Label>
              <Box className="relative">
                <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/40" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("searchPlaceholder")} className="ps-8" />
              </Box>
              <Box className="max-h-52 overflow-y-auto rounded-md border border-border">
                {results.length === 0 ? (
                  <Text as="p" className="p-3 text-center text-xs text-ink/50">{t("noMatch")}</Text>
                ) : (
                  results.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { setRecipient(p); requestAnimationFrame(() => msgRef.current?.focus()); }}
                      className="flex w-full items-center gap-3 border-b border-border p-2.5 text-start last:border-0 hover:bg-surface-2"
                    >
                      {p.avatar ? (
                        <UserAvatar src={p.avatar} name={p.name} className="size-8" />
                      ) : (
                        <Box className="flex h-8 w-8 items-center justify-center rounded-full bg-navy text-[11px] font-bold text-white">{initials(p.name)}</Box>
                      )}
                      <Box className="min-w-0">
                        <Text as="p" className="truncate text-sm font-medium text-ink">{p.name}</Text>
                        {p.department && <Text as="p" className="truncate text-xs text-ink/50">{p.department}</Text>}
                      </Box>
                    </button>
                  ))
                )}
              </Box>
            </Box>
          )}

          <Box className="space-y-1.5">
            <Box className="flex items-center justify-between">
              <Label htmlFor="kudos-msg" className="text-sm font-medium text-ink/80">{t("message")}</Label>
              <EmojiPicker onSelect={(e) => insertEmoji(msgRef, setMessage, e)} />
            </Box>
            <Textarea
              ref={msgRef}
              id="kudos-msg"
              rows={3}
              value={message}
              maxLength={KUDOS_MESSAGE_MAX}
              placeholder={t("messagePlaceholder")}
              onChange={(e) => setMessage(e.target.value)}
              className="resize-none bg-paper-warm"
            />
          </Box>

          {err && <Text as="p" className="text-sm text-error">{err}</Text>}
        </Box>
        <DialogFooter>
          <Button onClick={submit} disabled={submitting || !recipient || !message.trim()} className="gap-1.5">
            <Sparkles className="h-4 w-4" />{submitting ? t("sending") : t("title")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function formatBytes(n) {
  if (!n && n !== 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/* A resource post's attachment: an external link, an inline image, or a file. */
function ResourceBlock({ post }) {
  const t = useTranslations("community.resource");
  const r = post.resource;
  if (r.kind === "link") {
    return (
      <a
        href={r.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="mt-3 flex items-center gap-3 rounded-lg border border-accent-blue/25 bg-accent-tint px-3 py-2.5 transition-colors hover:brightness-95"
      >
        <Link2 className="h-5 w-5 shrink-0 text-accent-blue" />
        <Box className="min-w-0 flex-1">
          <Text as="p" className="truncate text-sm font-semibold text-accent-blue">{r.url}</Text>
          <Text as="p" className="text-[11px] text-ink/50">{t("externalLink")}</Text>
        </Box>
        <ExternalLink className="h-4 w-4 shrink-0 text-accent-blue" />
      </a>
    );
  }
  const url = communityResourceFileUrl(post.id);
  if ((r.mime || "").startsWith("image/")) {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" className="mt-3 block w-fit">
        {/* A streamed data route next/image cannot optimise; a plain img is right. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={r.name || t("altDefault")}
          className="max-h-72 w-auto rounded-lg border border-border object-contain"
        />
      </a>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-3 flex items-center gap-3 rounded-lg border border-border bg-surface-2 px-3 py-2.5 transition-colors hover:brightness-95"
    >
      <FileText className="h-5 w-5 shrink-0 text-accent-blue" />
      <Box className="min-w-0 flex-1">
        <Text as="p" className="truncate text-sm font-semibold text-ink">{r.name || t("fileDefault")}</Text>
        <Text as="p" className="text-[11px] text-ink/50">{formatBytes(r.size)} · {t("open")}</Text>
      </Box>
      <ExternalLink className="h-4 w-4 shrink-0 text-ink/50" />
    </a>
  );
}

function FeedSkeleton() {
  return (
    <Box className="space-y-4">
      {Array.from({ length: 3 }).map((_, i) => (
        <Card key={i} className="p-5">
          <Box className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 rounded-full" />
            <Box className="flex-1 space-y-2">
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-3 w-24" />
            </Box>
          </Box>
          <Skeleton className="mt-4 h-4 w-3/4" />
          <Skeleton className="mt-2 h-3 w-full" />
        </Card>
      ))}
    </Box>
  );
}
