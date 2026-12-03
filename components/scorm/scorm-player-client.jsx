"use client";

import { apiClient, SERVER_URL } from "@/lib/api-client";
import { isXapiPackage, lrsEndpoint, standardLabel } from "@/lib/package-standard";
import {
  attachRecorder,
  createDatamodelRecorder,
} from "@/components/scorm/datamodel-recorder";
import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { X, Loader2, AlertCircle, CheckCircle2, BookOpen, ArrowRight, Maximize2, Minimize2 } from "lucide-react";
import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { lessonPath, previewEndpoints } from "@/lib/course-preview";

const STATUS_CFG = {
  "not attempted": { labelKey: "notStarted",  cls: "bg-paper-warm text-ink/60 border-border"          },
  incomplete:      { labelKey: "inProgress",  cls: "bg-navy text-paper border-navy"           },
  completed:       { labelKey: "completed",    cls: "bg-navy text-paper border-navy"     },
  passed:          { labelKey: "passed",       cls: "bg-navy text-paper border-navy"     },
  failed:          { labelKey: "failed",       cls: "bg-error/10 text-error border-error/30"             },
};

/**
 * Writes `cmi.core.lesson_status` style paths into the snapshot object.
 *
 * The keys are the element names the package passed to `LMSSetValue`, so they
 * carry the leading `cmi.` that the stored shape does not — `api.cmi`
 * serialises as `{ core: { lesson_status } }`, not `{ cmi: { core: ... } }`.
 * That prefix is stripped, and anything that is not addressing `cmi` is
 * ignored rather than guessed at.
 *
 * Intermediate objects are created as needed, but an existing NON-object is
 * never replaced: `cmi.core.score` is an object in the snapshot and a package
 * writing `cmi.core.score.raw` must land inside it, while a package writing
 * something malformed must not be able to blow away a subtree.
 */
function applyWrites(target, writes) {
  if (!target || !writes || typeof writes.forEach !== "function") return target;

  writes.forEach((value, key) => {
    if (typeof key !== "string") return;
    const parts = key.split(".");
    if (parts.shift() !== "cmi" || parts.length === 0) return;

    const leaf = parts.pop();
    let node = target;
    for (const part of parts) {
      if (node[part] === null || typeof node[part] !== "object") {
        if (node[part] !== undefined) return; // refuse to overwrite a scalar
        node[part] = {};
      }
      node = node[part];
    }
    if (node && typeof node === "object" && !Array.isArray(node)) {
      node[leaf] = value;
    }
  });

  return target;
}

/** The two statuses that mean the learner has finished, across 1.2 and 2004. */
const DONE = new Set(["completed", "passed"]);

/**
 * Has the package reported completion, from either the loaded resume record or
 * the live runtime? Reads both shapes — 1.2 keeps it under `core.lesson_status`,
 * 2004 under `completion_status` / `success_status` — and the recorder's own
 * writes are overlaid for the same reason `persistTracking` overlays them: the
 * runtime snapshot was observed not to hold the package's own final write.
 */
function readCompleted(api, recorder) {
  const cmi = JSON.parse(JSON.stringify(api?.cmi ?? {}));
  applyWrites(cmi, recorder?.writes?.());
  return (
    DONE.has(cmi?.core?.lesson_status) ||
    DONE.has(cmi?.completion_status) ||
    DONE.has(cmi?.success_status)
  );
}

export function ScormPlayerClient({
  packageId,
  courseId = null,
  nextLessonId = null,
  // Embedded mode: the player renders INSIDE the lesson page (a sized panel)
  // rather than as its own full-screen popup window. Exit and Next Lesson then
  // hand back to the lesson via these callbacks instead of closing a window or
  // navigating this one. Tracking, saving and resume are identical either way.
  embedded = false,
  onExit = null,
  onNextLesson = null,
  // Admin preview: package metadata comes from the admin endpoint (integer
  // package id) and NOTHING is tracked: no tracking read or write, no
  // data-model recorder. The content itself still runs against the SCORM API.
  preview = false,
}) {
  const t = useTranslations("lessons.scormPlayer");
  const { user } = useAuth();
  const router = useRouter();
  const apiRef  = useRef(null);
  const saveRef = useRef(null); // debounced save fn
  const recorderRef = useRef(null); // granular data-model delta recorder
  const iframeRef = useRef(null); // the SCORM content frame, for fullscreen

  // Whether the content frame is currently fullscreen, so the button can
  // toggle its icon and label. Tracks the real browser state (Esc also exits).
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [pkg,      setPkg]      = useState(null);
  const [tracking, setTracking] = useState(null);
  const [status,   setStatus]   = useState("loading"); // loading | ready | error
  const [saveMsg,  setSaveMsg]  = useState("");
  // Drives the completion footer (Exit + Next Lesson). Seeded from the loaded
  // resume record and flipped on whenever a live save reports completion, so a
  // learner who finishes IN this sitting sees it without reloading.
  const [completed, setCompleted] = useState(false);
  // xAPI packages (Tin Can, cmi5; server 0091): the content URL with its launch
  // parameters. The content then reports to Spectra's LRS by itself, so there
  // is no SCORM API on window and progress is read back by polling tracking.
  const [launchUrl, setLaunchUrl] = useState(null);

  /* ── Persist CMI data to server ── */
  const persistTracking = useCallback(async (api, recorder) => {
    if (!user || !api || preview) return;
    try {
      const cmiData = JSON.parse(JSON.stringify(api.cmi ?? {}));

      /**
       * Overlay what the package ACTUALLY wrote.
       *
       * `api.cmi` is the runtime's interpretation of the session, and it was
       * observed in production not to hold the module's own writes: the
       * package set `cmi.core.lesson_status = "completed"` three times, and
       * the snapshot committed 224 ms after the last one still read
       * `"not attempted"`. The lesson therefore never completed and the next
       * one stayed locked behind the sequential gate — with the learner
       * having genuinely finished the content.
       *
       * The recorder intercepts `LMSSetValue` at the boundary, so its map is
       * the exact set of values the package reported. Applying it over the
       * snapshot means the stored record can never contradict what the
       * package said — the snapshot still supplies everything the package
       * did not write (loaded resume state, runtime-computed fields), and
       * the package wins wherever both have an opinion.
       */
      applyWrites(cmiData, recorder?.writes?.());

      await apiClient(`/api/learner/scorm/${packageId}/tracking`, {
        method: "POST",
        body: { cmi_data: cmiData },
      });
      setSaveMsg("saved");
      setTimeout(() => setSaveMsg(""), 2000);
    } catch {
      setSaveMsg("save failed");
    }
  }, [user, packageId, preview]);

  /* ── Bootstrap: fetch metadata + tracking, init scorm-again ── */
  useEffect(() => {
    if (!user) return;

    let cancelled = false;

    Promise.all([
      apiClient(preview ? previewEndpoints.scormPackage(packageId) : `/api/learner/scorm/${packageId}`),
      preview
        ? Promise.resolve({ tracking: null })
        : apiClient(`/api/learner/scorm/${packageId}/tracking`).catch(() => ({ tracking: null })),
    ])
      .then(async ([pkgData, trackingData]) => {
        if (cancelled) return;
        if (!pkgData?.package) { setStatus("error"); return; }

        setPkg(pkgData.package);
        setTracking(trackingData.tracking);
        const loaded = trackingData.tracking;
        if (DONE.has(loaded?.lesson_status) || DONE.has(loaded?.completion_status)) {
          setCompleted(true);
        }

        if (isXapiPackage(pkgData.package)) {
          const plain = `/scorm/${pkgData.package.package_dir}/${pkgData.package.entry_point}`;
          if (preview) {
            // Admin preview: the content runs, nothing is tracked (no launch credential).
            setLaunchUrl(plain);
          } else {
            const d = await apiClient(`/api/learner/xapi/launch/${packageId}`, {
              method: "POST",
              body: { endpoint: lrsEndpoint(SERVER_URL) },
            });
            if (cancelled) return;
            setLaunchUrl(d.launch.url);
          }
          setStatus("ready");
          return;
        }

        /* Dynamically import scorm-again (browser only) */
        const { Scorm12API, Scorm2004API } = await import("scorm-again");
        if (cancelled) return;

        const is2004  = pkgData.package.version === "2004";
        const APIClass = is2004 ? Scorm2004API : Scorm12API;

        const api = new APIClass({ autocommit: false, logLevel: 4 });

        /**
         * Granular telemetry, layered ON TOP of the runtime rather than
         * replacing it. `scorm-again` keeps owning window.API and the whole
         * data model; this records each individual SetValue so the API gets a
         * timeline, not just the latest snapshot. Attached before any restore
         * or event wiring so no write can slip past it.
         */
        const recorder = preview ? null : createDatamodelRecorder({ packageId });
        recorderRef.current = recorder;
        if (recorder) attachRecorder(api, recorder);

        /* Restore saved data */
        const savedCmi = trackingData.tracking?.cmi_data;
        if (savedCmi) {
          try {
            const parsed = typeof savedCmi === "string" ? JSON.parse(savedCmi) : savedCmi;
            api.loadFromJSON(parsed, "");
          } catch { /* ignore corrupt data */ }
        }

        /**
         * Save on commit / finish.
         *
         * Two writes, deliberately not merged. `persistTracking` upserts the
         * resume record the player reloads via loadFromJSON on next launch;
         * the recorder appends the timeline. Losing a delta batch costs
         * analytics, losing the resume record costs the learner their place —
         * so a failure in one must not take the other down with it.
         */
        const save = () => {
          const tracking = persistTracking(api, recorder);
          const deltas = recorder ? recorder.flush() : Promise.resolve();
          // Reveal the completion footer the moment the package reports done,
          // from the same values that are being persisted.
          if (readCompleted(api, recorder)) setCompleted(true);
          return Promise.allSettled([tracking, deltas]);
        };
        saveRef.current = save;

        if (is2004) {
          api.on("Commit",    save);
          api.on("Terminate", save);
        } else {
          api.on("LMSCommit", save);
          api.on("LMSFinish", save);
        }

        /* Expose on window so iframe content can call window.parent.API */
        if (is2004) window.API_1484_11 = api;
        else        window.API          = api;

        apiRef.current = api;
        setStatus("ready");
      })
      .catch(() => { if (!cancelled) setStatus("error"); });

    /**
     * The tab closing is not an unmount — React's cleanup never runs — so the
     * last deltas need their own exit. `pagehide` rather than `beforeunload`:
     * it fires for a backgrounded or discarded page too, which is how a mobile
     * learner actually leaves, and it is compatible with the back/forward cache.
     */
    const handlePageHide = () => recorderRef.current?.flushOnUnload();
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", handlePageHide);
      /* Save on unmount */
      if (apiRef.current && saveRef.current) saveRef.current();
      void recorderRef.current?.close();
      recorderRef.current = null;
      delete window.API;
      delete window.API_1484_11;
    };
  }, [user, packageId, persistTracking, preview]);

  /**
   * xAPI packages report to the LRS directly, so the player learns about
   * progress by reading tracking back: every 10 seconds while the frame is open.
   */
  useEffect(() => {
    if (!launchUrl || preview || status !== "ready") return undefined;
    let stop = false;
    const tick = async () => {
      try {
        const d = await apiClient(`/api/learner/scorm/${packageId}/tracking`);
        if (stop) return;
        setTracking(d.tracking);
        if (DONE.has(d.tracking?.completion_status) || DONE.has(d.tracking?.lesson_status)) setCompleted(true);
      } catch { /* the next tick tries again */ }
    };
    const timer = setInterval(tick, 10_000);
    return () => { stop = true; clearInterval(timer); };
  }, [launchUrl, preview, status, packageId]);

  /** Flush the final save/batch while the page still exists (unlike pagehide). */
  const saveThenLeave = async () => {
    if (apiRef.current && saveRef.current) await saveRef.current();
    // Awaited, unlike the pagehide path: there IS still a page here, so the
    // final batch can be confirmed rather than fired into an unloading document.
    await recorderRef.current?.close();
  };

  /*
   * Exit closes the window. The player is launched with `window.open`, so it is
   * its own popup window and `window.close()` is permitted. If it was instead
   * reached by direct navigation (no opener — e.g. a bookmarked player URL),
   * the browser refuses to close it, so a short fallback goes back in history.
   * The fallback timer never fires when the window actually closes, because the
   * document is gone by then.
   */
  const handleExit = async () => {
    await saveThenLeave();
    // Embedded: hand back to the lesson, which closes the panel and refreshes
    // the gate (Launch → Review / Next Lesson) from the tracking just saved.
    if (embedded) {
      onExit?.();
      return;
    }
    window.close();
    setTimeout(() => router.back(), 150);
  };

  /*
   * Next Lesson navigates THIS window to the next lesson. The player is a
   * self-contained popup, so the learner continues the course inside it rather
   * than hunting for the tab they came from. Only offered when the launcher
   * supplied the course and next lesson (i.e. launched from a course lesson).
   */
  const handleNextLesson = async () => {
    await saveThenLeave();
    if (embedded) {
      onNextLesson?.();
      return;
    }
    window.location.href = lessonPath(courseId, nextLessonId, preview);
  };

  // Fill the sized parent when embedded; own the viewport when standalone.
  const frameH = embedded ? "h-full" : "h-screen";

  /*
   * Fullscreen the CONTENT frame, so an interactive activity gets the whole
   * screen instead of the 82vh panel it is embedded in. Fullscreen is requested
   * on the iframe element itself; its window.parent is unchanged, so the SCORM
   * API bridge keeps working. Esc (or the button) returns to the panel.
   */
  const toggleFullscreen = () => {
    const el = iframeRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.();
    } else {
      el.requestFullscreen?.();
    }
  };

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  /* ── Loading ── */
  if (status === "loading") {
    return (
      <Box className={cn("flex items-center justify-center bg-background gap-3", frameH)}>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <Text as="span" className="text-sm text-muted-foreground">{t("loading")}</Text>
      </Box>
    );
  }

  /* ── Error ── */
  if (status === "error") {
    return (
      <Box className={cn("flex flex-col items-center justify-center gap-4", frameH)}>
        <AlertCircle className="h-10 w-10 text-error" />
        <Text as="h2" className="text-base font-semibold">{t("loadFailed")}</Text>
        <Button variant="outline" onClick={() => (embedded ? onExit?.() : router.back())}>{t("goBack")}</Button>
      </Box>
    );
  }

  const currentStatus = tracking?.lesson_status ?? tracking?.completion_status ?? "not attempted";
  const statusCfg     = STATUS_CFG[currentStatus] ?? STATUS_CFG["not attempted"];
  const iframeSrc     = launchUrl ?? `/scorm/${pkg.package_dir}/${pkg.entry_point}`;

  return (
    <Box className={cn("flex flex-col bg-background overflow-hidden", frameH)}>

      {/* ── Top bar ── */}
      <Box className="flex items-center justify-between px-4 h-12 border-b bg-card shrink-0 gap-3">
        <Box className="flex items-center gap-2.5 min-w-0">
          <BookOpen className="h-4 w-4 text-navy shrink-0" />
          <Text as="span" className="text-sm font-semibold truncate">{pkg.title}</Text>
          <Badge className={cn("text-[11px] hidden sm:flex", statusCfg.cls)}>{t(`status.${statusCfg.labelKey}`)}</Badge>
          {/* The package standard ("SCORM 1.2") is an admin's concern, not a
              learner's (audit LP6), so only a preview shows it. */}
          {preview && (
            <Badge className="text-[11px] border-0 bg-paper-cream text-navy hidden md:flex">
              {standardLabel(pkg)}
            </Badge>
          )}
        </Box>

        <Box className="flex items-center gap-3 shrink-0">
          {saveMsg === "saved" && (
            <Box className="flex items-center gap-1 text-navy">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <Text as="span" className="text-xs">{t("saved")}</Text>
            </Box>
          )}
          {saveMsg === "save failed" && (
            <Text as="span" className="text-xs text-error">{t("saveFailed")}</Text>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5"
            onClick={toggleFullscreen}
            title={isFullscreen ? t("exitFullscreen") : t("viewFullscreen")}
            aria-label={isFullscreen ? t("exitFullscreen") : t("viewFullscreen")}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <Text as="span" className="hidden sm:inline">
              {isFullscreen ? t("exitFullscreen") : t("fullscreen")}
            </Text>
          </Button>
          <Button variant="ghost" size="sm" className="h-8 gap-1.5" onClick={handleExit}>
            <X className="h-4 w-4" />
            <Text as="span" className="hidden sm:inline">{t("exit")}</Text>
          </Button>
        </Box>
      </Box>

      {/* ── SCORM iframe ── */}
      <iframe
        ref={iframeRef}
        src={iframeSrc}
        title={pkg.title}
        className="flex-1 w-full border-0"
        allow="fullscreen"
      />

      {/*
        ── Completion footer ──
        Appears once the package reports done, giving the learner a clear way
        out and, when the player was launched from a course lesson, a way
        straight on to the next one without returning to the course page first.
      */}
      {completed && (
        <Box className="flex items-center justify-between gap-3 px-4 h-14 border-t bg-card shrink-0">
          <Box className="flex items-center gap-2 text-navy min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <Text as="span" className="text-sm font-medium truncate">
              {t("courseCompleted")}
            </Text>
          </Box>
          <Box className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" className="h-9 gap-1.5" onClick={handleExit}>
              <X className="h-4 w-4" />
              {t("exit")}
            </Button>
            {courseId && nextLessonId && (
              <Button
                size="sm"
                className="h-9 gap-1.5 bg-navy hover:bg-navy-soft text-paper"
                onClick={handleNextLesson}
              >
                {t("nextLesson")}
                <ArrowRight className="h-4 w-4 rtl:-scale-x-100" />
              </Button>
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
}
