"use client";

import { isLockedError } from "@/lib/due-date-extensions";
import { CourseLockedNotice } from "@/components/learner/more-time-dialog";
import { apiClient, SERVER_URL } from "@/lib/api-client";
import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { formatDay, formatTimeRange } from "@/lib/dates";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowLeft, ArrowRight, CheckCircle2, Clock, PlayCircle, Lock,
  FileArchive, Trophy, RefreshCw, ExternalLink,
  CalendarDays, MapPin, Video, UserCircle, Users,
  FileText, FileSpreadsheet, Presentation, Link2, Paperclip, Download,
  ChevronLeft, ChevronRight, RotateCcw, X, Sparkles,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { fetchLessonContent, markLessonComplete } from "@/services/api/learner/learner-api";
import { YoutubePlayer, isYouTubeUrl, extractYouTubeId } from "@/components/learner/youtube-player";
import { LocalVideoPlayer, isVideoFile } from "@/components/learner/local-video-player";
import { LessonPlaylist } from "@/components/learner/lesson-playlist";
import { courseBasePath, lessonPath, previewEndpoints } from "@/lib/course-preview";
import { ScormPlayerClient } from "@/components/scorm/scorm-player-client";
import { toEmbedUrl } from "@/lib/video-embed";

/** Seconds the autoplay end-card counts down before advancing. */
const AUTOPLAY_SECONDS = 5;

/* These chips sit on the navy panel below, so the light-surface fill weights do
   not apply: on a dark surface the heaviest state is the accent on navy, and
   the
   lighter states are paper at decreasing opacity. */
const SESSION_STATE = {
  upcoming: {
    labelKey: "stateUpcoming",
    chip: "bg-paper/10 text-paper/70 border-paper/20",
    noteKey: "noteUpcoming",
  },
  in_progress: {
    labelKey: "stateInProgress",
    chip: "bg-paper/15 text-paper border-paper/30",
    noteKey: "noteInProgress",
  },
  completed: {
    labelKey: "stateCompleted",
    chip: "bg-lime text-navy border-lime",
    noteKey: "noteCompleted",
  },
  cancelled: {
    labelKey: "stateCancelled",
    chip: "bg-error/25 text-paper border-error/40",
    noteKey: "noteCancelled",
  },
};

/**
 * A live or in-person session has nothing to play and nothing the learner can
 * mark done, so this replaces the player entirely: where and when the sitting
 * is, who is running it, and who closes it out. Dark surface because it is the
 * one thing on the page, and an empty video frame would read as a broken lesson.
 */
function SessionLessonView({ session }) {
  const t = useTranslations("lessons.player");
  const locale = useLocale();
  const state = SESSION_STATE[session.status] ?? SESSION_STATE.upcoming;
  const isVirtual = session.type === "Virtual";
  const timeRange = formatTimeRange(session.start_time, session.end_time, locale) ?? "";

  const rows = [
    {
      icon: <CalendarDays className="h-4 w-4 shrink-0 text-accent-soft" />,
      label: t("rowWhen"),
      value: [formatDay(session.date, locale) ?? session.date_label, timeRange].filter(Boolean).join(" · "),
    },
    {
      icon: isVirtual
        ? <Video className="h-4 w-4 shrink-0 text-accent-soft" />
        : <MapPin className="h-4 w-4 shrink-0 text-accent-soft" />,
      label: isVirtual ? t("rowJoiningLink") : t("rowVenue"),
      value: session.venue,
    },
    {
      icon: <UserCircle className="h-4 w-4 shrink-0 text-accent-soft" />,
      label: t("rowTrainer"),
      value: session.trainer,
    },
  ].filter((row) => row.value);

  return (
    // `surface-dark` goes on the inner Box, not the Card: it is defined in the
    // components layer, so Card's own `bg-card` utility beats it and the panel
    // renders light — with paper-coloured text on it, i.e. invisible.
    <Card className="overflow-hidden border-0 p-0">
      <Box className="surface-dark p-8 space-y-6">
        <Box className="flex items-center gap-3 flex-wrap">
          <Users className="h-5 w-5 text-accent-soft shrink-0" />
          <Text as="span" className="font-mono text-[11px] uppercase tracking-widest text-paper/60">
            {isVirtual ? t("virtualSession") : t("inPersonSession")}
          </Text>
          <Badge className={`text-[10px] font-semibold px-2 py-0.5 border ${state.chip}`}>
            {t(state.labelKey)}
          </Badge>
        </Box>

        <Box className="grid gap-4 sm:grid-cols-3">
          {rows.map((row) => (
            <Box key={row.label} className="space-y-1.5">
              <Box className="flex items-center gap-2">
                {row.icon}
                <Text as="span" className="font-mono text-[11px] uppercase tracking-widest text-paper/50">
                  {row.label}
                </Text>
              </Box>
              <Text as="p" className="text-sm text-paper break-words">
                {row.value}
              </Text>
            </Box>
          ))}
        </Box>

        {isVirtual && session.venue && (
          <Box>
            <a href={session.venue} target="_blank" rel="noopener noreferrer">
              {/* cta-lime is the house primary CTA on a dark surface. */}
              <Button size="sm" className="cta-lime font-semibold">
                {t("joinSession")}
                <ExternalLink className="h-4 w-4 ms-1.5" />
              </Button>
            </a>
          </Box>
        )}

        <Text as="p" className="text-sm text-paper/70 leading-relaxed border-t border-paper/10 pt-5">
          {t(state.noteKey)}
        </Text>
      </Box>
    </Card>
  );
}

const RESOURCE_ICON = {
  pdf: FileText,
  doc: FileText,
  ppt: Presentation,
  xls: FileSpreadsheet,
  link: Link2,
  other: Paperclip,
};

function formatBytes(bytes) {
  if (!bytes) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * The lesson's primary document.
 *
 * A PDF is shown inline, because that is what the learner came for and making
 * them download it first is a worse read. Everything else — Word, PowerPoint,
 * Excel — has no reliable in-browser viewer, so it gets an honest download
 * card rather than an iframe that renders a grey box.
 *
 * An uploaded file arrives as a signed URL from `GET /learner/lessons/:id/media`
 * and expires; a linked one is just the admin's URL. Both are opened the same
 * way from here.
 */
function DocumentLessonView({ lesson, media }) {
  const t = useTranslations("lessons.player");
  /*
   * An UPLOADED document now arrives as a path rather than a presigned URL,
   * and it has to be resolved against the API origin — not this page's.
   *
   * The API sends `/api/learner/lessons/:id/document`, which a browser would
   * otherwise resolve against the frontend host, where nothing serves it.
   * `SERVER_URL` is the same base `apiClient` uses, so the two cannot point
   * at different APIs.
   *
   * The cookie rides along because the frontend and the API are same-SITE
   * (both under one registrable domain, with `COOKIE_DOMAIN` set to the
   * shared parent), which is what lets a SameSite=Lax cookie reach a
   * cross-origin iframe. A linked document is left exactly as the admin
   * typed it — it is somebody else's host and nothing here can sign for it.
   */
  const rawUrl = media?.documentUrl ?? lesson.content_url ?? null;
  const url = rawUrl?.startsWith("/") ? `${SERVER_URL}${rawUrl}` : rawUrl;
  const isLinked = !lesson.has_document && Boolean(lesson.content_url);
  const mime = (lesson.document_mime || "").toLowerCase();
  const looksPdf =
    mime.includes("pdf") || /\.pdf($|\?)/i.test(url || "");

  // Only an UPLOADED document waits on a signed URL. A linked one already has
  // its URL, and would otherwise sit on "Preparing…" forever, because nothing
  // is ever fetched for it.
  if (lesson.has_document && media === undefined) {
    return (
      <Card className="p-10 text-center">
        <Text as="p" className="text-sm text-muted-foreground font-mono">
          {t("preparingDocument")}
        </Text>
      </Card>
    );
  }

  if (!url) {
    return (
      <Card className="p-10 text-center">
        <FileText className="h-12 w-12 mx-auto text-muted-foreground/30 mb-3" />
        <Text as="p" className="text-sm text-muted-foreground">
          {t("documentLoadFailed")}
        </Text>
      </Card>
    );
  }

  if (looksPdf) {
    return (
      <Card className="overflow-hidden h-[calc(100dvh-9.5rem)] min-h-[420px] p-0">
        {/*
          `#toolbar=0` hides the built-in viewer's download and print
          buttons in Chrome and Edge.

          It is an AFFORDANCE, not a boundary, and worth being plain about:
          a learner who opens DevTools can still reach the bytes their own
          browser has fetched in order to show them, and no browser-side
          trick changes that. What the fragment does is stop the product
          inviting a download it does not want — the real control is that
          the URL behind it is cookie-authenticated and same-origin, so
          copying it out of the Network tab gets somebody else a 401.
        */}
        <iframe
          src={`${url}#toolbar=0&navpanes=0`}
          title={lesson.title}
          className="w-full h-full border-0 bg-paper-warm"
        />
      </Card>
    );
  }

  /*
   * An image lesson renders as an image, not as a download card.
   *
   * It fell through to the card before because the card was written when
   * every non-PDF was an Office file. An image is the other thing a browser
   * renders natively, so showing it is both possible and obviously right —
   * and it keeps the file out of the learner's hands for the same reason
   * the PDF does.
   */
  const looksImage =
    (lesson.document_mime || "").toLowerCase().startsWith("image/") ||
    lesson.content_type === "image" ||
    /\.(png|jpe?g|gif|webp|avif|bmp)($|\?)/i.test(url || "");

  if (looksImage) {
    return (
      <Card className="overflow-hidden p-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- the source is
            an authenticated API stream, which next/image's optimizer cannot
            fetch: it runs server-side and carries no cookie. */}
        <img
          src={url}
          alt={lesson.title}
          className="w-full h-auto select-none"
          draggable={false}
          onContextMenu={(e) => e.preventDefault()}
        />
      </Card>
    );
  }

  return (
    <Card className="p-0 overflow-hidden">
      <Box className="surface-dark p-8 flex items-center gap-5 flex-wrap">
        <Box className="w-14 h-14 rounded-xl bg-paper/10 flex items-center justify-center shrink-0">
          <FileText className="h-6 w-6 text-accent-soft" />
        </Box>
        <Box className="flex-1 min-w-0">
          <Text as="p" className="text-base font-bold text-paper truncate">
            {lesson.document_name || lesson.title}
          </Text>
          <Text as="p" className="text-sm text-paper/60 mt-0.5">
            {[
              isLinked ? t("externalDocument") : t("document"),
              formatBytes(lesson.document_size_bytes),
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </Box>
        <a href={url} target="_blank" rel="noopener noreferrer" className="shrink-0">
          <Button size="sm" className="cta-lime font-semibold">
            {t("openDocument")}
            <ExternalLink className="h-4 w-4 ms-1.5" />
          </Button>
        </a>
      </Box>
    </Card>
  );
}

/**
 * Supporting material listed under whatever the lesson's primary content is.
 *
 * An uploaded resource's URL is fetched on click rather than handed out with
 * the lesson — the storage key never reaches the browser, and an unopened
 * resource costs nothing. A linked one already has its URL and opens straight
 * away.
 */
function LessonResources({ resources, preview = false }) {
  const t = useTranslations("lessons.player");
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState(null);

  if (!resources?.length) return null;

  const open = async (resource) => {
    if (resource.url) {
      window.open(resource.url, "_blank", "noopener,noreferrer");
      return;
    }
    setError(null);
    setOpening(resource.id);
    try {
      const { url } = await apiClient(
        preview ? previewEndpoints.resourceUrl(resource.id) : `/api/learner/resources/${resource.id}/url`,
      );
      if (url) window.open(url, "_blank", "noopener,noreferrer");
      else setError(t("resourceOpenFailed"));
    } catch (e) {
      setError(e.message);
    } finally {
      setOpening(null);
    }
  };

  return (
    <Card className="p-5">
      <Box className="flex items-center gap-2 mb-3">
        <Paperclip className="h-4 w-4 text-navy shrink-0" />
        <Text as="h2" className="text-sm font-bold text-ink">
          {t("resources")}
        </Text>
        <Text as="span" className="text-[11px] text-ink/45">
          {t("itemCount", { count: resources.length })}
        </Text>
      </Box>

      <Box className="space-y-2">
        {resources.map((resource) => {
          const Icon = RESOURCE_ICON[resource.resource_type] ?? Paperclip;
          const size = formatBytes(resource.file_size_bytes);
          const isLink = resource.source === "link";
          return (
            <Box
              key={resource.id}
              role="button"
              tabIndex={0}
              onClick={() => open(resource)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  open(resource);
                }
              }}
              className="group flex items-center gap-3.5 rounded-lg border border-border bg-paper-warm hover:bg-paper-cream px-3.5 py-3 cursor-pointer transition-colors"
            >
              <Box className="w-9 h-9 rounded-xl bg-paper-cream border border-navy/10 group-hover:border-navy/40 flex items-center justify-center shrink-0 transition-colors">
                <Icon className="h-4 w-4 text-navy" />
              </Box>
              <Box className="flex-1 min-w-0">
                <Text as="p" className="text-[15px] font-semibold text-ink truncate group-hover:text-navy transition-colors">
                  {resource.title}
                </Text>
                <Text as="p" className="text-[11px] text-ink/45 truncate">
                  {isLink
                    ? t("externalLink")
                    : [resource.file_name, size].filter(Boolean).join(" · ")}
                </Text>
              </Box>
              {opening === resource.id ? (
                <Text as="span" className="text-[11px] text-ink/50 shrink-0">
                  {t("opening")}
                </Text>
              ) : isLink ? (
                <ExternalLink className="h-4 w-4 text-ink/30 group-hover:text-navy transition-colors shrink-0" />
              ) : (
                <Download className="h-4 w-4 text-ink/30 group-hover:text-navy transition-colors shrink-0" />
              )}
            </Box>
          );
        })}
      </Box>

      {error && (
        <Text as="p" className="text-xs text-error mt-3">{error}</Text>
      )}
    </Card>
  );
}

function LessonSkeleton() {
  return (
    <Box className="space-y-4">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-8 w-full rounded-xl" />
      <Skeleton className="aspect-video w-full rounded-xl" />
    </Box>
  );
}

// Handles both ISO 8601 (PT1H2M3S) and SCORM 1.2 HH:MM:SS.SS formats
function parseScormTime(raw, t) {
  if (!raw) return null;
  if (raw.startsWith("PT")) {
    const m = raw.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?/);
    if (!m) return null;
    const parts = [];
    if (m[1]) parts.push(t("unitHours", { n: m[1] }));
    if (m[2]) parts.push(t("unitMinutes", { n: m[2] }));
    if (m[3]) parts.push(t("unitSeconds", { n: Math.floor(parseFloat(m[3])) }));
    return parts.join(" ") || null;
  }
  const parts = raw.split(":");
  if (parts.length < 2) return null;
  const h = parseInt(parts[0], 10);
  const min = parseInt(parts[1], 10);
  const s = Math.floor(parseFloat(parts[2] || "0"));
  const out = [];
  if (h > 0) out.push(t("unitHours", { n: h }));
  if (min > 0) out.push(t("unitMinutes", { n: min }));
  if (s > 0) out.push(t("unitSeconds", { n: s }));
  return out.join(" ") || null;
}

function ScormLessonView({ lesson, courseId, nextLessonId, progressStatus, onStatusRefresh, preview = false }) {
  const t = useTranslations("lessons.player");
  const router = useRouter();
  const { user } = useAuth();
  const [tracking, setTracking] = useState(undefined);
  const [refreshing, setRefreshing] = useState(false);
  // The player now opens INLINE, right here in the lesson, rather than in a
  // popup window. `playing` swaps the launch card for the embedded player.
  const [playing, setPlaying] = useState(false);

  const loadTracking = useCallback(async () => {
    if (!user || !lesson.scorm_package_id) return;
    // Preview records nothing, so there is no learner tracking to read.
    if (preview) { setTracking(null); return; }
    try {
      const d = await apiClient(`/api/learner/scorm/${lesson.scorm_package_id}/tracking`);
      setTracking(d.tracking ?? null);
    } catch {
      setTracking(null);
    }
  }, [user, lesson.scorm_package_id, preview]);

  useEffect(() => { if (user) loadTracking(); }, [user, loadTracking]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadTracking();
    if (onStatusRefresh) onStatusRefresh();
    setRefreshing(false);
  };

  const isCompleted = progressStatus === "completed";
  const isPassed = tracking?.success_status === "passed" || tracking?.lesson_status === "passed";
  const isFailed = tracking?.success_status === "failed" || tracking?.lesson_status === "failed";
  const isAttempted = tracking && tracking.lesson_status !== "not attempted";
  const scoreRaw = tracking?.score_raw != null ? Number(tracking.score_raw) : null;
  const scoreMax = tracking?.score_max != null ? Number(tracking.score_max) : null;
  const scorePct = scoreRaw !== null && scoreMax ? Math.round((scoreRaw / scoreMax) * 100) : null;
  const timeSpent = parseScormTime(tracking?.total_time, t);

  const launchLabel = !isAttempted ? t("launchCourse") : t("resumeCourse");

  // Launch by the package's PUBLIC uuid, not the sequential id (0046); fall
  // back to the integer id only for an older payload without it.
  // Preview reads the admin endpoint, which takes the INTEGER package id.
  const playerId = preview
    ? lesson.scorm_package_id
    : lesson.scorm_package_public_id ?? lesson.scorm_package_id;

  /*
   * Opening the player just mounts it INLINE (see `playing` below) — no popup,
   * no new tab. The learner stays on the lesson page; Exit closes the panel and
   * refreshes the gate, Next Lesson navigates in place.
   */
  const openPlayer = () => setPlaying(true);

  /* Closing the inline player: refresh tracking + the lesson so a package that
   * reported completion flips the gate from Launch to Review / Next Lesson. */
  const closePlayer = async () => {
    setPlaying(false);
    await handleRefresh();
  };

  // ── Inline player ── the whole SCORM runtime, mounted in the lesson rather
  // than a popup window. It owns its own tracking, saving and resume, so a
  // learner who exits mid-way is put back where they left off on next launch.
  // Focus mode (audit LP6): while a package runs it owns the screen. The
  // lesson card, the outline and the LMS chrome were stacked above an 82vh
  // frame whose bottom (the package's own buttons) fell below the fold.
  // The player's own slim bar carries the title and Exit.
  if (playing) {
    return (
      <Box
        role="dialog"
        aria-modal="true"
        aria-label={lesson.title}
        className="fixed inset-0 z-[60] flex flex-col bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        <ScormPlayerClient
          packageId={playerId}
          courseId={courseId}
          nextLessonId={nextLessonId}
          embedded
          preview={preview}
          onExit={closePlayer}
          onNextLesson={() =>
            nextLessonId
              ? router.push(lessonPath(courseId, nextLessonId, preview))
              : router.push(courseBasePath(courseId, preview))
          }
        />
      </Box>
    );
  }

  return (
    <Box className="space-y-4">
      {/* Results card — shown ONLY once there is an actual score. Before the
          package is completed (or if it has no score) nothing is shown here, so
          there is no "No results yet" placeholder. */}
      {tracking === undefined ? (
        <Skeleton className="h-28 rounded-xl" />
      ) : tracking && scoreRaw !== null ? (
        <Card className="p-5">
          <Box className="flex items-start justify-between gap-4 flex-wrap">
            <Box className="space-y-3 flex-1 min-w-0">
              <Box className="flex items-center gap-2 flex-wrap">
                <Text as="p" className="text-sm font-semibold">{t("yourResults")}</Text>
                {isPassed && (
                  <Badge className="text-[10px] bg-paper-cream text-navy border-0">
                    <CheckCircle2 className="h-3 w-3 me-1" />{t("passed")}
                  </Badge>
                )}
                {isFailed && (
                  <Badge className="text-[10px] bg-error/10 text-error border-0">{t("failed")}</Badge>
                )}
                {!isPassed && !isFailed && isAttempted && (
                  <Badge className="text-[10px] bg-paper-cream text-navy border-0">
                    {tracking.completion_status === "completed" ? t("stateCompleted") : t("inProgressCap")}
                  </Badge>
                )}
              </Box>

              <Box className="flex items-center gap-5 flex-wrap">
                {scoreRaw !== null && (
                  <Box className="flex items-center gap-1.5">
                    <Trophy className="h-4 w-4 text-ink/70 shrink-0" />
                    <Text as="span" className="text-sm font-bold">
                      {Math.round(scoreRaw)}{scoreMax ? `/${Math.round(scoreMax)}` : ""}
                    </Text>
                    {scorePct !== null && (
                      <Text as="span" className="text-xs text-muted-foreground">({scorePct}%)</Text>
                    )}
                  </Box>
                )}
                {timeSpent && (
                  <Box className="flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-navy/70 shrink-0" />
                    <Text as="span" className="text-xs text-muted-foreground">{t("timeSpent", { time: timeSpent })}</Text>
                  </Box>
                )}
              </Box>
            </Box>

            <Button
              size="sm"
              variant="outline"
              onClick={handleRefresh}
              disabled={refreshing}
              className="shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 me-1.5 ${refreshing ? "animate-spin" : ""}`} />
              {t("refresh")}
            </Button>
          </Box>
        </Card>
      ) : null}

      {/* Launch / proceed */}
      <Card className="p-5">
        <Box className="flex items-center justify-between gap-4 flex-wrap">
          <Box>
            <Text as="p" className="text-sm font-medium">
              {isCompleted ? t("courseCompleted") : t("readyToStart")}
            </Text>
            <Text as="p" className="text-xs text-muted-foreground mt-0.5">
              {preview
                ? t("opensHerePreview")
                : t("opensHere")}
            </Text>
          </Box>
          {/*
            Once completed, the primary action is to move ON — Next Lesson when
            there is one, otherwise back to the course — rather than "Review
            Course". Review stays available as a secondary action so a learner
            can still re-open the package.
          */}
          {isCompleted || preview ? (
            <Box className="flex items-center gap-2 shrink-0 flex-wrap">
              {/* "Replay lesson", not "Review course" (owner, 2026-12-03): it
                  reopens THIS package, and "course" here read as the course
                  page that "Revisit course" opens. */}
              <Button variant="outline" onClick={openPlayer}>
                {preview ? <PlayCircle className="h-4 w-4 me-1.5" /> : <RotateCcw className="h-4 w-4 me-1.5" />}
                {preview ? t("launchCoursePreview") : t("reviewCourse")}
              </Button>
              {nextLessonId ? (
                <Button
                  onClick={() => router.push(lessonPath(courseId, nextLessonId, preview))}
                  className="bg-navy hover:bg-navy-soft text-paper"
                >
                  {t("nextLessonCap")}
                  <ArrowRight className="h-4 w-4 ms-1.5 rtl:-scale-x-100" />
                </Button>
              ) : (
                <Button
                  onClick={() => router.push(courseBasePath(courseId, preview))}
                  className="bg-navy hover:bg-navy-soft text-paper"
                >
                  {t("backToCourse")}
                </Button>
              )}
            </Box>
          ) : (
            <Button onClick={openPlayer} className="shrink-0 bg-navy hover:bg-navy-soft text-paper">
              <PlayCircle className="h-4 w-4 me-1.5" />
              {launchLabel}
            </Button>
          )}
        </Box>
      </Card>
    </Box>
  );
}

/**
 * `preview` is the admin audit mode: the lesson, media and resources are read
 * from the admin preview endpoints, links stay under the preview route, and
 * nothing is written (no completion, no watch progress, no SCORM tracking).
 */
export function LessonContent({ courseId, lessonId, preview = false }) {
  // Due-date lock (0098): the API answers 403 COURSE_LOCKED_OVERDUE.
  const [dueLocked, setDueLocked] = useState(false);
  const t = useTranslations("lessons.player");
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [completing, setCompleting] = useState(false);
  const [status, setStatus] = useState(null);
  const [videoEnded, setVideoEnded] = useState(false);
  // Presigned R2 URLs for an uploaded video. undefined = not yet asked,
  // null = this lesson has no hosted video.
  const [media, setMedia] = useState(undefined);
  // Autoplay-next is OFF by default and remembered per browser. When on, the
  // end card counts down and advances; Replay/Cancel interrupt it.
  const [autoplay, setAutoplay] = useState(false);
  const [countdown, setCountdown] = useState(null);
  // Bumped to remount the player for Replay (restart at 0); `replayed` then
  // keeps the resume point at 0 for the rest of this lesson view.
  const [playNonce, setPlayNonce] = useState(0);
  const [replayed, setReplayed] = useState(false);
  // The integer lesson id the admin media route needs, kept in a ref so
  // `loadMedia` stays stable and a learner's media fetch is unchanged.
  const lessonIntId = useRef(null);

  /**
   * Fetches a fresh signed URL pair. Also handed to the player as `onRefresh`
   * so it can re-sign before the current URL expires mid-playback.
   */
  /** Fire-and-forget: a lost progress ping is re-sent by the next one. */
  const reportProgress = useCallback(
    (payload) => {
      if (preview) return;
      apiClient(`/api/learner/lessons/${lessonId}/video-progress`, {
        method: "POST",
        body: payload,
      }).catch(() => {});
    },
    [lessonId, preview],
  );

  lessonIntId.current = data?.lesson?.id ?? null;

  const loadMedia = useCallback(async () => {
    // The admin media route takes the INTEGER lesson id, not the public one.
    const res = await apiClient(
      preview
        ? previewEndpoints.media(lessonIntId.current)
        : `/api/learner/lessons/${lessonId}/media`,
    );
    // The same endpoint serves both: a video URL for a video lesson, a document
    // URL for a document one. Null only when it carries neither, which is what
    // the players and the document view read as "nothing to show".
    setMedia(res.videoUrl || res.documentUrl ? res : null);
    return res;
  }, [lessonId, preview]);

  const loadLesson = useCallback(async () => {
    if (!user) return;
    try {
      const res = preview
        ? await apiClient(previewEndpoints.lesson(lessonId))
        : await fetchLessonContent({ lessonId });
      setData(res);
      setStatus(res.progress_status);
    } catch (e) {
      if (isLockedError(e)) setDueLocked(true);
      setError(e.message);
    }
  }, [user, user, lessonId, preview]);

  useEffect(() => { loadLesson(); }, [loadLesson]);
  // A new lesson resets everything the player/overlay track.
  useEffect(() => {
    setVideoEnded(false);
    setMedia(undefined);
    setCountdown(null);
    setReplayed(false);
    setPlayNonce(0);
    // Preview signs media by the integer id inside `data`, so drop the previous
    // lesson's data rather than let a stale id be signed for the new lesson.
    if (preview) setData(null);
  }, [lessonId, preview]);

  // Autoplay preference, remembered per browser.
  useEffect(() => {
    try { setAutoplay(localStorage.getItem("lesson-autoplay") === "1"); } catch {}
  }, []);
  const toggleAutoplay = (on) => {
    setAutoplay(on);
    try { localStorage.setItem("lesson-autoplay", on ? "1" : "0"); } catch {}
  };

  // Only ask for a signed URL when the lesson actually has an uploaded file —
  // a video or a document. Signing is cheap but pointless for a YouTube-backed
  // lesson, a SCORM package, or a document that is only a link.
  const needsSignedUrl = Boolean(
    data?.lesson?.has_video || data?.lesson?.has_document,
  );
  useEffect(() => {
    if (!user || !needsSignedUrl) return;
    loadMedia().catch(() => setMedia(null));
  }, [user, needsSignedUrl, loadMedia]);

  const handleMarkComplete = async () => {
    setCompleting(true);
    try {
      // Preview never records a completion: it only moves on.
      if (!preview) {
        await markLessonComplete({ lessonId });
        setStatus("completed");
      }
      if (data?.next_lesson_id) {
        router.push(lessonPath(courseId, data.next_lesson_id, preview));
      } else {
        router.push(courseBasePath(courseId, preview));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setCompleting(false);
    }
  };

  const goToLesson = (id) => router.push(lessonPath(courseId, id, preview));

  // Continue to the next lesson from the end card / Next button. If the lesson
  // is already complete, just navigate; otherwise complete it first (which also
  // unlocks the next), exactly like the footer's Save-and-move button.
  const continueNext = () => {
    if (!data?.next_lesson_id) {
      router.push(courseBasePath(courseId, preview));
      return;
    }
    if (status === "completed" || preview) goToLesson(data.next_lesson_id);
    else handleMarkComplete();
  };

  // Replay — remount the player at 0 and clear the end card, instead of leaving
  // a frozen last frame.
  const handleReplay = () => {
    setCountdown(null);
    setVideoEnded(false);
    setReplayed(true);
    setPlayNonce((n) => n + 1);
  };

  // Autoplay-next: once a video ends, if the toggle is on and there is a next
  // lesson, count down and advance. Replay and Cancel both clear it.
  useEffect(() => {
    if (!videoEnded || !autoplay || !data?.next_lesson_id) {
      setCountdown(null);
      return;
    }
    setCountdown(AUTOPLAY_SECONDS);
    const iv = setInterval(() => {
      setCountdown((c) => {
        if (c === null) return null;
        if (c <= 1) {
          clearInterval(iv);
          continueNext();
          return null;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoEnded, autoplay, data?.next_lesson_id]);

  if (dueLocked) return <CourseLockedNotice courseHref={`/my-courses/${courseId}`} />;

  if (error) {
    const isLocked = error.toLowerCase().includes("locked");
    return (
      <Card className="p-8 text-center">
        {isLocked && <Lock className="h-10 w-10 mx-auto text-ink/70 mb-3" />}
        <Text as="p" className={`text-sm font-medium mb-1 ${isLocked ? "text-ink/70" : "text-error"}`}>{error}</Text>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => router.push(courseBasePath(courseId, preview))}>
          {t("backToCourseCap")}
        </Button>
      </Card>
    );
  }

  if (!data) return <LessonSkeleton />;
  const { lesson } = data;

  const isScorm = lesson.content_type === "scorm";
  // A live/offline session's lesson. The learner cannot complete it — the admin
  // marks the session done and attendance decides who is credited — so every
  // completion affordance is withheld rather than shown and rejected.
  const isSession = lesson.content_type === "session" && Boolean(lesson.session);
  // A document lesson: the file is uploaded (has_document) or linked. Either
  // way there is nothing to play and nothing to measure, so its declared
  // duration is what counts — completion is the learner's to mark.
  /*
   * Mirrors the server's DOCUMENT_LIKE_TYPES. `image` and `word` were missing
   * — so an IMAGE lesson never reached the document view at all: it fell
   * through to the video branches, matched none of them, and rendered "No
   * video content available for this lesson yet" over a perfectly good
   * uploaded picture.
   */
  const isDocument =
    // `link` too: a link-only lesson is a URL to open, which this view
    // already handles; it used to fall through to "No video content".
    ["document", "pdf", "ppt", "doc", "xls", "image", "word", "link"].includes(lesson.content_type) &&
    (lesson.has_document || Boolean(lesson.content_url));
  // An uploaded R2 video wins over content_url — the admin form presents the
  // upload first and says as much.
  const isHosted = !isScorm && !isSession && !isDocument && Boolean(lesson.has_video);
  const isYT = !isScorm && !isSession && !isDocument && !isHosted && isYouTubeUrl(lesson.content_url);
  const isLocal = !isScorm && !isSession && !isDocument && !isHosted && isVideoFile(lesson.content_url);
  // Audit LP3: a lesson with NOTHING in it (a seeded row with no file, link
  // or video) can't be marked done. Counting an empty lesson as complete
  // undermined both the content and the completion. The server already
  // refuses to SAVE such a lesson, so only legacy rows reach this.
  const isEmpty = !isScorm && !isSession && !isDocument && !isHosted && !isYT && !isLocal;
  const docLikeType = ["document", "pdf", "ppt", "doc", "xls", "image", "word", "link"].includes(lesson.content_type);
  const canMarkComplete =
    !isSession && !(isEmpty && !preview) && (preview || isScorm || isDocument || videoEnded || (!isYT && !isLocal && !isHosted));

  // When there is a next lesson, the button saves AND moves on, and names where
  // it goes — a friendlier end to a lesson than a bare "Mark complete".
  const nextLessonTitle = data?.next_lesson_title ?? null;
  const hasNextLesson = Boolean(data?.next_lesson_id);
  const MarkCompleteButton = () => (
    <Button
      size="sm"
      onClick={handleMarkComplete}
      disabled={completing}
      className="shrink-0 bg-navy hover:bg-navy-soft text-paper"
      title={hasNextLesson && nextLessonTitle ? t("nextTitle", { title: nextLessonTitle }) : undefined}
    >
      <CheckCircle2 className="h-4 w-4 me-1.5" />
      {completing
        ? t("saving")
        : preview
          ? hasNextLesson
            ? t("nextLesson")
            : t("backToCourse")
          : hasNextLesson
            ? t("saveMoveNext")
            : t("saveFinish")}
      {hasNextLesson && !completing && <ArrowRight className="h-4 w-4 ms-1.5 rtl:-scale-x-100" />}
    </Button>
  );

  const lessonTypeLabel = isSession
    ? t("typeLiveSession")
    : isScorm
    ? t("typeElearning")
    : isDocument
    ? t("document")
    : t("typeVideoLesson");
  const lessonTypeIcon = isSession
    ? <Users className="h-4 w-4 text-navy shrink-0" />
    : isScorm
    ? <FileArchive className="h-4 w-4 text-navy shrink-0" />
    : isDocument
    ? <FileText className="h-4 w-4 text-navy shrink-0" />
    : <PlayCircle className="h-4 w-4 text-navy shrink-0" />;

  // Next is purely navigational and never bypasses a completion gate: it is
  // enabled only when the next lesson is actually unlocked (the server's
  // playlist status says so). A completed current lesson shows as 'completed'
  // (not 'current'), so revisiting it leaves Next free.
  const curIdx = data.playlist?.findIndex((l) => l.status === "current") ?? -1;
  const nextEntry = curIdx >= 0 ? data.playlist?.[curIdx + 1] ?? null : null;
  const nextReachable =
    hasNextLesson && (status === "completed" || !nextEntry || nextEntry.status !== "locked");

  const isVideoType = isHosted || isYT || isLocal;
  const nextTypeLabel = data.next_lesson
    ? ({ scorm: t("typeElearning"), session: t("typeSession"), document: t("document"), pdf: t("document"), ppt: t("document"), doc: t("document"), word: t("document"), xls: t("document"), image: t("document"), quiz: t("typeQuiz") }[data.next_lesson.content_type] || t("typeVideo"))
    : "";

  // The end card shown over a finished video instead of a frozen last frame:
  // what was earned, what's next, and Continue / Replay (+ Cancel during an
  // autoplay countdown).
  const videoEndCard = (
    <Box className="absolute inset-0 z-10 flex items-center justify-center bg-navy/85 p-5 backdrop-blur-sm">
      <Box className="w-full max-w-sm rounded-xl border border-white/15 bg-navy-deep/80 p-5 text-center text-paper">
        <Box className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-success/20">
          <CheckCircle2 className="h-5 w-5 text-success" />
        </Box>
        <Text as="p" className="text-sm font-semibold">{t("lessonFinished")}</Text>
        <Text as="p" className="mt-0.5 text-xs text-paper/70">
          {preview
            ? t("nothingRecorded")
            : lesson.duration_minutes
            ? t("minutesAdded", { count: lesson.duration_minutes })
            : t("niceWork")}
        </Text>

        {data.next_lesson ? (
          <>
            <Box className="mt-4 rounded-lg border border-white/15 bg-white/5 p-3 text-start">
              <Text as="p" className="font-mono text-[10px] uppercase tracking-wide text-paper/50">{t("upNext")}</Text>
              <Text as="p" className="mt-0.5 truncate text-sm font-semibold">{data.next_lesson.title}</Text>
              <Text as="p" className="mt-0.5 text-[11px] text-paper/60">
                {nextTypeLabel}
                {data.next_lesson.duration_minutes ? ` · ${t("minutes", { count: data.next_lesson.duration_minutes })}` : ""}
              </Text>
            </Box>
            {countdown !== null && (
              <Text as="p" className="mt-3 text-xs text-paper/80">{t("continuingIn", { count: countdown })}</Text>
            )}
            <Box className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" variant="outline" className="border-white/25 bg-transparent text-paper hover:bg-white/10" onClick={handleReplay}>
                <RotateCcw className="h-4 w-4 me-1.5" />{t("replay")}
              </Button>
              {countdown !== null && (
                <Button size="sm" variant="outline" className="border-white/25 bg-transparent text-paper hover:bg-white/10" onClick={() => setCountdown(null)}>
                  <X className="h-4 w-4 me-1.5" />{t("cancel")}
                </Button>
              )}
              <Button size="sm" className="bg-accent-blue text-white hover:bg-accent-blue/90" onClick={continueNext} disabled={completing}>
                {t("continue")}<ArrowRight className="h-4 w-4 ms-1.5 rtl:-scale-x-100" />
              </Button>
            </Box>
          </>
        ) : (
          <>
            <Text as="p" className="mt-4 text-xs text-paper/70">{t("endOfCourse")}</Text>
            <Box className="mt-3 flex items-center justify-center gap-2">
              <Button size="sm" variant="outline" className="border-white/25 bg-transparent text-paper hover:bg-white/10" onClick={handleReplay}>
                <RotateCcw className="h-4 w-4 me-1.5" />{t("replay")}
              </Button>
              <Button size="sm" className="bg-accent-blue text-white hover:bg-accent-blue/90" onClick={continueNext} disabled={completing}>
                {t("finish")}<CheckCircle2 className="h-4 w-4 ms-1.5" />
              </Button>
            </Box>
          </>
        )}
      </Box>
    </Box>
  );

  const autoplayBar = (
    <Card className="p-3">
      <Box className="flex items-center justify-between gap-3">
        <Box className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-navy" />
          <Box>
            <Text as="p" className="text-sm font-medium leading-none">{t("autoplayTitle")}</Text>
            <Text as="p" className="mt-1 text-xs text-muted-foreground">{t("autoplayHint")}</Text>
          </Box>
        </Box>
        <Switch checked={autoplay} onCheckedChange={toggleAutoplay} />
      </Box>
    </Card>
  );

  return (
    <Box className="space-y-4">
      {/* One slim bar (learner design audit): back, course, module and
          "Lesson n of N" on one line, the state and the completion action on
          the right. It replaces a 150px title card that said "Completed"
          twice and pushed the player's controls below the fold. Sticky, and
          z-10 keeps it under the hover sidebar (z-30). */}
      <Box className="sticky top-2 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-surface/95 px-3 py-2.5 shadow-sm backdrop-blur">
        {/* A real button, outlined, so it reads as the way out (owner,
            2026-12-03: the ghost link was hard to see). A rule separates it
            from the title block. */}
        <Button
          variant="outline"
          size="sm"
          className="h-9 shrink-0 gap-1.5 rounded-lg border-line-strong bg-surface px-3 font-semibold text-ink hover:bg-surface-2"
          onClick={() => router.push(courseBasePath(courseId, preview))}
          aria-label={t("backToCourseCap")}
        >
          <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
          <Text as="span" className="hidden text-[length:inherit] text-inherit sm:inline">{t("backToCourseCap")}</Text>
        </Button>
        <Box aria-hidden className="hidden h-8 w-px shrink-0 bg-line sm:block" />
        {/* Where you are, then what this is: the course and module as a quiet
            breadcrumb, the lesson title as the heading, and the position as
            its own pill so it no longer runs into the names. */}
        <Box className="min-w-0 flex-1">
          <Box className="flex min-w-0 items-center gap-1 text-[11.5px] leading-tight text-text-3">
            {data.course?.name && <Text as="span" className="truncate text-[length:inherit] text-inherit">{data.course.name}</Text>}
            {data.course?.name && lesson.module?.title && <ChevronRight aria-hidden className="h-3 w-3 shrink-0 rtl:-scale-x-100" />}
            {lesson.module?.title && <Text as="span" className="truncate text-[length:inherit] text-inherit">{lesson.module.title}</Text>}
          </Box>
          <Box className="mt-0.5 flex min-w-0 items-center gap-2">
            <Text as="h1" className="flex min-w-0 items-center gap-2 text-[16px] font-semibold leading-snug text-ink">
              {lessonTypeIcon}
              <Text as="span" className="truncate text-[length:inherit] text-inherit">{lesson.title}</Text>
            </Text>
            {data.position && data.total ? (
              <Text as="span" className="shrink-0 rounded-full bg-surface-3 px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums text-text-2">
                {t("lessonOf", { n: data.position, total: data.total })}
              </Text>
            ) : null}
          </Box>
        </Box>
        <Box className="flex shrink-0 items-center gap-2">
          {lesson.duration_minutes ? (
            <Text as="span" className="hidden items-center gap-1 text-xs text-text-3 md:inline-flex">
              <Clock className="h-3.5 w-3.5" />{t("minutes", { count: lesson.duration_minutes })}
            </Text>
          ) : null}
          {status === "completed" ? (
            <Text as="span" className="chip chip-complete text-[11px] font-semibold">{t("stateCompleted")}</Text>
          ) : (
            <Text as="span" className="chip chip-idle text-[11px] font-semibold">{lessonTypeLabel}</Text>
          )}
          {!isScorm && !isSession && status !== "completed" && canMarkComplete && <MarkCompleteButton />}
        </Box>
      </Box>

      {/* Content + the collapsible playlist sidebar. */}
      <Box className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <Box className="min-w-0 space-y-4 lg:order-2">

      {/* Session, SCORM or video content */}
      {isSession ? (
        <SessionLessonView session={lesson.session} />
      ) : isDocument ? (
        <DocumentLessonView lesson={lesson} media={media} />
      ) : isScorm ? (
        <ScormLessonView
          lesson={lesson}
          courseId={courseId}
          nextLessonId={data.next_lesson_id}
          progressStatus={status}
          onStatusRefresh={loadLesson}
          preview={preview}
        />
      ) : isHosted ? (
        <Card className="relative w-full overflow-hidden p-0 aspect-video max-h-[calc(100dvh-9.5rem)]">
          {media === undefined ? (
            <Box className="h-full w-full bg-navy flex items-center justify-center">
              <Text as="p" className="text-sm text-paper/60 font-mono">{t("preparingVideo")}</Text>
            </Box>
          ) : media ? (
            <LocalVideoPlayer
              key={`${lessonId}-${playNonce}`}
              src={media.videoUrl}
              captionSrc={media.captionUrl}
              expiresIn={media.expiresIn}
              onRefresh={loadMedia}
              onProgress={reportProgress}
              resumeAt={replayed ? 0 : media.resumeAtSeconds}
              watchedSeconds={media.watchedSeconds}
              resetKey={`${lessonId}-${playNonce}`}
              onEnded={() => setVideoEnded(true)}
              className="h-full"
            />
          ) : (
            <Box className="h-full w-full bg-navy flex items-center justify-center px-6">
              <Text as="p" className="text-sm text-paper/70 text-center">
                {t("videoLoadFailed")}
              </Text>
            </Box>
          )}
          {videoEnded && videoEndCard}
        </Card>
      ) : lesson.content_url ? (
        <Card className="relative w-full overflow-hidden p-0 aspect-video max-h-[calc(100dvh-9.5rem)]">
          {isYT ? (
            <YoutubePlayer
              key={`${lessonId}-${playNonce}`}
              videoId={extractYouTubeId(lesson.content_url)}
              onEnded={() => setVideoEnded(true)}
              className="h-full"
            />
          ) : isLocal ? (
            <LocalVideoPlayer
              key={`${lessonId}-${playNonce}`}
              src={lesson.content_url}
              resetKey={`${lessonId}-${playNonce}`}
              resumeAt={0}
              onEnded={() => setVideoEnded(true)}
              className="h-full"
            />
          ) : (
            <Box className="h-full w-full bg-navy">
              {/*
                A watch-page URL is translated to its player URL first.
                Vimeo, Loom and Drive all refuse to be framed on their public
                page, so the link an admin actually copies renders a black
                box — with the reason only in the console. Anything
                unrecognised passes through unchanged.
              */}
              <iframe
                src={toEmbedUrl(lesson.content_url)}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                title={lesson.title}
              />
            </Box>
          )}
          {videoEnded && videoEndCard}
        </Card>
      ) : (
        <Card className="p-10 text-center">
          {docLikeType
            ? <FileText aria-hidden className="h-12 w-12 mx-auto text-muted-foreground/30 mb-3" />
            : <PlayCircle aria-hidden className="h-12 w-12 mx-auto text-muted-foreground/30 mb-3" />}
          <Text as="p" className="text-sm font-semibold text-ink">{t(docLikeType ? "emptyReading" : "noVideo")}</Text>
          <Text as="p" className="mt-1 text-[13px] text-muted-foreground">{t("emptyHint")}</Text>
        </Card>
      )}

      {/* Previous / Next under the content (audit: there was no way to move
          between lessons except the sidebar). Next never bypasses the gate:
          when the next lesson is locked it is disabled and SAYS why. */}
      {(data.prev_lesson || data.next_lesson) && (
        <Box as="nav" aria-label={t("lessonNav")} className="flex flex-wrap items-center justify-between gap-2">
          {data.prev_lesson ? (
            <Button variant="outline" size="sm" className="min-h-10 max-w-full gap-1.5" onClick={() => goToLesson(data.prev_lesson.id)}>
              <ArrowLeft className="h-4 w-4 shrink-0 rtl:-scale-x-100" />
              <Text as="span" className="truncate text-[length:inherit] text-inherit">{t("previous")}</Text>
            </Button>
          ) : <Box />}
          {data.next_lesson && (
            nextReachable ? (
              <Button size="sm" className="min-h-10 max-w-full gap-1.5 bg-accent-blue text-white hover:brightness-110" onClick={() => goToLesson(data.next_lesson.id)}>
                <Text as="span" className="truncate text-[length:inherit] text-inherit">
                  {t("nextNamed", { title: data.next_lesson.title, min: data.next_lesson.duration_minutes || 0 })}
                </Text>
                <ArrowRight className="h-4 w-4 shrink-0 rtl:-scale-x-100" />
              </Button>
            ) : (
              <Box className="flex items-center gap-2 text-end">
                <Text as="span" className="text-xs text-text-3">{t("nextLockedWhy")}</Text>
                <Button size="sm" disabled className="min-h-10 gap-1.5" aria-disabled="true">
                  <Lock className="h-4 w-4" />{t("nextLesson")}
                </Button>
              </Box>
            )
          )}
        </Box>
      )}

      {lesson.description && (
        <Box className="rounded-xl border border-line bg-surface p-4">
          <Text as="h2" className="mb-1 text-[13px] font-semibold text-ink">{t("aboutLesson")}</Text>
          <Text as="p" className="text-sm leading-relaxed text-text-2">{lesson.description}</Text>
        </Box>
      )}

      {/* Autoplay-next toggle — only for video lessons, where "ends" is a thing. */}
      {isVideoType && autoplayBar}

      {/* Supporting material, for every lesson type that has any. */}
      <LessonResources resources={data.resources} preview={preview} />

      {/* Preview only: a session lesson has no completion, so give the admin a
          way on to the next lesson the way a learner would navigate. */}
      {preview && isSession && (
        <Card className="p-4">
          <Box className="flex items-center justify-between gap-4 flex-wrap">
            <Text as="p" className="text-sm text-muted-foreground">
              {hasNextLesson && nextLessonTitle ? t("previewNextUp", { title: nextLessonTitle }) : t("lastLesson")}
            </Text>
            <Button size="sm" onClick={continueNext} className="shrink-0 bg-navy hover:bg-navy-soft text-paper">
              {hasNextLesson ? t("nextLesson") : t("backToCourse")}
              {hasNextLesson && <ArrowRight className="h-4 w-4 ms-1.5 rtl:-scale-x-100" />}
            </Button>
          </Box>
        </Card>
      )}

      {/* Footer action card — only while the learner can still complete the
          lesson. Once it is done the header chip is the ONE "Completed"
          (audit LP4: a chip, a sentence and a disabled button said it three
          times); Previous / Next carry on from there. */}
      {!isScorm && !isSession && status !== "completed" && (
        <Card className="p-4">
          <Box className="flex items-center justify-between gap-4 flex-wrap">
            {canMarkComplete ? (
              <>
                <Text as="p" className="text-sm text-muted-foreground">
                  {hasNextLesson && nextLessonTitle ? (
                    t.rich(isDocument ? "finishedReadingNextUp" : "finishedWatchingNextUp", {
                      title: nextLessonTitle,
                      b: (chunks) => (
                        <Text as="span" className="font-semibold text-ink">
                          {chunks}
                        </Text>
                      ),
                    })
                  ) : preview ? (
                    t("lastLessonPreview")
                  ) : isDocument ? (
                    t("finishedReadingSave")
                  ) : (
                    t("finishedWatchingSave")
                  )}
                </Text>
                <MarkCompleteButton />
              </>
            ) : (
              <>
                <Box className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-ink/70 shrink-0" />
                  <Text as="p" className="text-sm text-muted-foreground">
                    {t("watchToUnlock")}
                  </Text>
                </Box>
                <Button size="sm" disabled className="shrink-0 opacity-50 cursor-not-allowed">
                  <CheckCircle2 className="h-4 w-4 me-1.5" />
                  {t("markComplete")}
                </Button>
              </>
            )}
          </Box>
        </Card>
      )}
        </Box>

        {/* Collapsible lesson playlist — current highlighted, ticks for done,
            padlocks for locked, one-click jump. Sticky on wide screens. */}
        {data.playlist?.length ? (
          <Box className="lg:order-1 lg:sticky lg:top-[5.25rem]">
            <LessonPlaylist playlist={data.playlist} courseId={courseId} courseName={data.course?.name} preview={preview} />
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}
