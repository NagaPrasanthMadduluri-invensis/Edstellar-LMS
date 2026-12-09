"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  CalendarDays, Clock, Users, MapPin, Video, Plus, Search,
  Pencil, Trash2, CheckCircle2, AlertCircle, BookOpen, UserCircle,
  CalendarCheck, BarChart3, Lock, Save, UserPlus, ChevronDown,
  TrendingUp, Archive, ArchiveRestore, X, ArrowLeft, Layers, UserCheck,
} from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { sessionTypeLabel } from "@/lib/session-types";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import { apiClient } from "@/lib/api-client";
import {
  bulkSessionAction, createSessionBatch, updateSessionBatch, deleteSessionBatch,
  fetchSessionWaitlist, promoteFromWaitlist, dropFromWaitlist,
  uploadCourseThumbnail, discardCourseThumbnail,
  fetchSessionSchedule, saveSessionSchedule, setRosterBatch,
} from "@/services/api/admin/admin-api";
import { SessionScheduleEditor } from "@/components/admin/session-schedule-editor";
import { DateChangeChip, useSessionDatesText } from "@/components/shared/session-dates";
import { datesInRange } from "@/lib/sittings";
import { useSessionFormat } from "@/lib/use-session-format";
import { ThumbnailField } from "@/components/admin/thumbnail-field";
import { DescriptionField } from "@/components/shared/description-field";
import { CourseArt } from "@/components/shared/course-art";
import {
  SessionCertificatesPanel,
  SessionFeedbackPanel,
  SessionReportButtons,
  SessionSchedulePanel,
} from "@/components/admin/session-details-panels";
import { todayIndia } from "@/lib/dates";

/* ── constants ── */

const EMPTY_FORM = {
  title: "", session_type: "ILT", department: "", course_id: "",
  capacity: 20, trainer: "", trainer_user_id: "", venue_url: "", date: "", end_date: "",
  start_time: "", end_time: "", description: "", status: "upcoming",
  // 'assigned' (an admin books people) or 'self' (learners book themselves
  // from the Course Catalogue, and queue when it is full). The column has
  // existed since 0025; until 0035 nothing in the product set it.
  enroll_mode: "assigned",
  // Create: extra time slots after the first (the Start/End time fields); each
  // slot becomes a batch on every date (0076). Edit: the session's dates.
  slots: [],
  dates: [],
};

/* Four states, in the fill weights the design system defines: not started is
   the lightest, complete is the heaviest, failure is the only colour.
   `in_progress` is derived from the clock by the API (display_status) rather
   than stored — see server/src/modules/sessions/session-status.util.ts. */
/* `solid` is the card's badge over the artwork — a filled block in the status
   hue with white on it, because a 12% tint has nothing to sit against there
   (§10.3 says the chips go muddy off a light field). */
const STATUS_CFG = {
  upcoming:    { key: "upcoming",   cls: "bg-paper-warm text-ink/60 border-border", chip: "chip-idle",     solid: "bg-warning" },
  in_progress: { key: "inProgress", cls: "bg-paper-cream text-ink border-navy/25",  chip: "chip-progress", solid: "bg-accent-blue" },
  completed:   { key: "completed",  cls: "bg-navy text-paper border-navy",          chip: "chip-complete", solid: "bg-success" },
  cancelled:   { key: "cancelled",  cls: "bg-error/10 text-error border-error/30",  chip: "chip-error",    solid: "bg-danger" },
};

/** The status to show. Falls back to the stored one if the API is older. */
function displayOf(session) {
  return session?.display_status || session?.status || "upcoming";
}

/* Labels come from lib/session-types so the list, both calendars and the form
   all say the same thing. Only the icon and chip live here. */
/* `border` is the card's 3px top rule and `text` its type pill — the reference
   colours a card by delivery mode. Three values, all already in the palette
   (§10.1): no new hue is introduced to carry this. */
const TYPE_CFG = {
  ILT:     { cls: "bg-paper-cream text-navy border-0", chip: "chip-idle", icon: MapPin, border: "border-t-accent-blue", text: "text-accent-blue" },
  Virtual: { cls: "bg-paper-cream text-navy border-0", chip: "chip-idle", icon: Video,  border: "border-t-navy",        text: "text-navy" },
  Webinar: { cls: "bg-paper-cream text-navy border-0", chip: "chip-idle", icon: Video,  border: "border-t-success",     text: "text-success" },
};

const ATTENDANCE_STATUS_CFG = {
  present:  { cls: "bg-navy text-paper border-navy", triggerCls: "border-navy/20 bg-paper-cream text-navy" },
  absent:   { cls: "bg-error/10 text-error border-error/30",     triggerCls: "border-error/30 bg-error/10 text-error"             },
  late:     { cls: "bg-paper-cream text-ink border-navy/25",    triggerCls: "border-navy/20 bg-paper-cream text-navy"           },
  partial:  { cls: "bg-paper-cream text-ink border-navy/25",  triggerCls: "border-navy/20 bg-paper-cream text-navy"    },
  excused:  { cls: "bg-paper-warm text-ink/60 border-border",  triggerCls: "border-border bg-paper-cream text-ink/70"    },
};

const AVATAR_COLORS = [
  "bg-navy","bg-navy","bg-navy","bg-navy",
  "bg-navy","bg-navy","bg-navy","bg-navy",
  "bg-error","bg-navy","bg-navy","bg-navy",
];

/** Spectra tinted tiles (TASTE §10.4) — replaces the old paper-cream circles. */
const TILE = {
  accent: "tile-accent", success: "tile-success",
  warning: "tile-warning", rust: "tile-rust",
};

/* ── helpers ── */

function avatarInitials(first, last) {
  return `${(first || "")[0] || ""}${(last || "")[0] || ""}`.toUpperCase();
}

function avatarColor(id) {
  return AVATAR_COLORS[Number(id || 0) % AVATAR_COLORS.length];
}

function BulkBtn({ children, onClick, disabled, danger = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "cursor-pointer border px-3 py-1.5 text-[11.5px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        danger
          ? "border-danger bg-danger text-white hover:bg-danger/85"
          : "border-white/25 bg-transparent text-white hover:bg-white/10",
      )}
    >
      {children}
    </button>
  );
}

function LoadingSkeleton() {
  return (
    <Box className="space-y-5">
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
      </Box>
      <Skeleton className="h-12 rounded-lg" />
      {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
    </Box>
  );
}

/* ══════════════════════════════════════════
   ROSTER DIALOG
══════════════════════════════════════════ */

function RosterDialog({ sessionId, sessionTitle, open, onClose, onRosterSaved }) {
  const t = useTranslations("adminSessions");
  const { can } = usePermissions();
  const canRoster = can("manage_session_roster");
  const [enrolled,    setEnrolled]    = useState([]);
  const [available,   setAvailable]   = useState([]);
  const [loading,     setLoading]     = useState(false);
  const [deptFilter,  setDeptFilter]  = useState("all");
  const [addDept,     setAddDept]     = useState("all");
  const [activeDept,  setActiveDept]  = useState("all");

  const load = useCallback(async () => {
    if (!open || !sessionId) return;
    setLoading(true);
    try {
      const d = await apiClient(`/api/admin/sessions/${sessionId}/roster`);
      setEnrolled(d.enrolled || []);
      setAvailable(d.available || []);
    } finally { setLoading(false); }
  }, [open, sessionId]);

  useEffect(() => { load(); }, [load]);

  const handleAdd = async (userId) => {
    const d = await apiClient(`/api/admin/sessions/${sessionId}/roster`, { method: "POST", body: { user_id: userId } });
    setEnrolled(d.enrolled || []);
    setAvailable(d.available || []);
  };

  const handleRemove = async (userId) => {
    const d = await apiClient(`/api/admin/sessions/${sessionId}/roster`, { method: "DELETE", body: { user_id: userId } });
    setEnrolled(d.enrolled || []);
    setAvailable(d.available || []);
  };

  const handleEnrollAll = async (dept) => {
    const d = await apiClient(`/api/admin/sessions/${sessionId}/roster`, { method: "POST", body: { enroll_all: true, department: dept } });
    setEnrolled(d.enrolled || []);
    setAvailable(d.available || []);
  };

  const enrolledDepts = [...new Set(enrolled.map((e) => e.department).filter(Boolean))].sort();
  const filteredEnrolled = activeDept === "all" ? enrolled : enrolled.filter((e) => e.department === activeDept);
  const filteredAvailable = addDept === "all" ? available : available.filter((a) => a.department === addDept);
  const availableDepts = [...new Set(available.map((a) => a.department).filter(Boolean))].sort();

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("roster.title")}</DialogTitle>
          <Text as="p" className="text-xs text-muted-foreground mt-0.5">{sessionTitle}</Text>
        </DialogHeader>

        {loading ? (
          <Box className="space-y-3 py-4">
            {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </Box>
        ) : (
          <Box className="space-y-5 py-2">

            {/* ── ENROLLED section ── */}
            <Box>
              <Text as="p" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
                {t("roster.enrolledByDept")}
              </Text>

              {/* Dept chips */}
              <Box className="flex items-center gap-2 flex-wrap mb-3">
                {enrolledDepts.map((dept) => (
                  <Box key={dept} className="flex items-center gap-1">
                    <Button
                      variant="outline" size="sm"
                      className={cn("h-7 text-xs px-2.5", activeDept === dept && "bg-paper-cream border-navy/20 text-navy")}
                      onClick={() => setActiveDept(activeDept === dept ? "all" : dept)}
                    >
                      {dept}
                    </Button>
                    {canRoster && (
                      <Button
                        variant="outline" size="sm"
                        className="h-7 text-xs px-2 text-navy border-navy/20 hover:bg-paper-cream"
                        onClick={() => handleEnrollAll(dept)}
                        title={t("roster.enrollAllTitle", { dept })}
                      >
                        {t("roster.allBtn")}
                      </Button>
                    )}
                  </Box>
                ))}
                {canRoster && enrolledDepts.length === 0 && available.length > 0 && (
                  <Text as="span" className="text-xs text-muted-foreground">{t("roster.noDepartments")}</Text>
                )}
              </Box>

              {filteredEnrolled.length === 0 ? (
                <Box className="py-4 text-center border border-dashed rounded-lg">
                  <Text as="p" className="text-sm text-muted-foreground">{t("roster.noneEnrolled")}</Text>
                </Box>
              ) : (
                <Box className="space-y-2 max-h-48 overflow-y-auto pe-1">
                  {filteredEnrolled.map((u) => (
                    <Box key={u.id} className="flex items-center gap-3 p-2.5 rounded-lg border bg-paper-warm">
                      <Avatar className="h-8 w-8 shrink-0">
                        <AvatarFallback className={`text-xs font-bold text-white ${avatarColor(u.id)}`}>
                          {avatarInitials(u.first_name, u.last_name)}
                        </AvatarFallback>
                      </Avatar>
                      <Box className="flex-1 min-w-0">
                        <Text as="p" className="text-sm font-semibold leading-none">{u.first_name} {u.last_name}</Text>
                        <Text as="p" className="text-xs text-muted-foreground">{u.email}</Text>
                      </Box>
                      {u.department && (
                        <Badge variant="outline" className="text-[10px] border-border text-ink/60 shrink-0">{u.department}</Badge>
                      )}
                      {canRoster && (
                        <Button
                          variant="ghost" size="sm"
                          className="h-7 text-xs text-error hover:bg-error/10 hover:text-error shrink-0"
                          onClick={() => handleRemove(u.id)}
                        >
                          {t("common.remove")}
                        </Button>
                      )}
                    </Box>
                  ))}
                </Box>
              )}
            </Box>

            {/* ── ADD INDIVIDUAL section ── */}
            {canRoster && (
              <Box>
                <Text as="p" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
                  {t("roster.addIndividual")}
                </Text>

                <Select value={addDept} onValueChange={setAddDept}>
                  <SelectTrigger className="h-8 text-xs w-[180px] mb-3">
                    <SelectValue>{addDept === "all" ? t("common.allDepartments") : addDept}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("common.allDepartments")}</SelectItem>
                    {availableDepts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>

                {filteredAvailable.length === 0 ? (
                  <Box className="py-4 text-center border border-dashed rounded-lg">
                    <Text as="p" className="text-sm text-muted-foreground">
                      {available.length === 0 ? t("roster.allEnrolled") : t("roster.noneInDept")}
                    </Text>
                  </Box>
                ) : (
                  <Box className="space-y-2 max-h-52 overflow-y-auto pe-1">
                    {filteredAvailable.map((u) => (
                      <Box key={u.id} className="flex items-center gap-3 p-2.5 rounded-lg border hover:bg-paper-warm transition-colors">
                        <Avatar className="h-8 w-8 shrink-0">
                          <AvatarFallback className={`text-xs font-bold text-white ${avatarColor(u.id)}`}>
                            {avatarInitials(u.first_name, u.last_name)}
                          </AvatarFallback>
                        </Avatar>
                        <Box className="flex-1 min-w-0">
                          <Text as="p" className="text-sm font-semibold leading-none">{u.first_name} {u.last_name}</Text>
                          <Text as="p" className="text-xs text-muted-foreground">{u.email}</Text>
                        </Box>
                        {u.department && (
                          <Badge variant="outline" className="text-[10px] border-border text-ink/60 shrink-0">{u.department}</Badge>
                        )}
                        <Button
                          variant="outline" size="sm"
                          className="h-7 text-xs text-navy border-navy/20 hover:bg-paper-cream shrink-0"
                          onClick={() => handleAdd(u.id)}
                        >
                          <UserPlus className="h-3 w-3 me-1" />{t("roster.add")}
                        </Button>
                      </Box>
                    ))}
                  </Box>
                )}
              </Box>
            )}
          </Box>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button className="bg-navy hover:bg-navy-soft text-paper" onClick={() => { onRosterSaved(); onClose(); }}>
            {t("roster.done")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ══════════════════════════════════════════
   SESSIONS TAB
══════════════════════════════════════════ */

function SessionsTab({
  sessions, courses, allDepts,
  openCreate, openEdit, load,
  setDeleteTarget,
  onMarkAttendance,
  focusSessionId,
  showArchived, setShowArchived, archivedCount,
  setBatchTarget, setWaitlistTarget,
}) {
  const t = useTranslations("adminSessions");
  const tStatus = useTranslations("sessions.status");
  const tTypes = useTranslations("sessions.types");
  const { can } = usePermissions();
  const canManage = can("manage_sessions");
  const canComplete = can("complete_session");
  const focusRef = useRef(null);

  // Bring the session the admin came here for into view, once, after the list
  // has rendered. The ring fades on its own — a permanent highlight would
  // still be there next time they visit the page from the sidebar.
  const [highlighted, setHighlighted] = useState(focusSessionId ?? null);
  useEffect(() => {
    if (!focusSessionId || !focusRef.current) return;
    focusRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    const timer = setTimeout(() => setHighlighted(null), 2600);
    return () => clearTimeout(timer);
  }, [focusSessionId, sessions.length]);
  const [filterType,     setFilterType]     = useState("all");
  const [filterStatus,   setFilterStatus]   = useState("all");
  const [search,         setSearch]         = useState("");
  const [sortOrder,      setSortOrder]      = useState("newest");
  const [selected,       setSelected]       = useState(new Set());
  const [bulkBusy,       setBulkBusy]       = useState(false);
  const [bulkError,      setBulkError]      = useState(null);
  // What completing a session did: credited N, issued and emailed M certificates.
  const [completeNotice, setCompleteNotice] = useState(null);
  const [bulkConfirm,    setBulkConfirm]    = useState(null);
  const [rosterTarget,   setRosterTarget]   = useState(null);
  const [cancelTarget,   setCancelTarget]   = useState(null);
  const [cancelling,     setCancelling]     = useState(false);
  const [completeTarget, setCompleteTarget] = useState(null);
  const [completing,     setCompleting]     = useState(false);
  const [completeError,  setCompleteError]  = useState(null);

  // Switching sets invalidates the selection: those ids are no longer on
  // screen and a bulk action would act on rows the admin can no longer see.
  useEffect(() => { setSelected(new Set()); }, [showArchived]);

  const query = search.trim().toLowerCase();
  let filtered = sessions.filter((s) => {
    const matchType   = filterType   === "all" || s.session_type === filterType;
    const matchStatus = filterStatus === "all" || displayOf(s)   === filterStatus;
    const matchSearch =
      !query ||
      s.title.toLowerCase().includes(query) ||
      (s.trainer ?? "").toLowerCase().includes(query) ||
      (s.session_type ?? "").toLowerCase().includes(query) ||
      (s.venue_url ?? "").toLowerCase().includes(query);
    return matchType && matchStatus && matchSearch;
  });
  if (sortOrder === "alpha") {
    filtered = [...filtered].sort((a, b) => a.title.localeCompare(b.title));
  } else if (sortOrder === "registered") {
    filtered = [...filtered].sort(
      (a, b) => Number(b.roster_count || 0) - Number(a.roster_count || 0),
    );
  }
  // "newest" is the API's own order (date DESC, start_time DESC) — left alone
  // rather than re-sorted, so the two cannot drift apart.

  const allVisibleSelected =
    filtered.length > 0 && filtered.every((s) => selected.has(s.id));

  function toggleAll() {
    setSelected(allVisibleSelected ? new Set() : new Set(filtered.map((s) => s.id)));
  }

  function toggleOne(id) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function runBulk(action, ids = [...selected]) {
    if (ids.length === 0) return;
    setBulkBusy(true); setBulkError(null);
    try {
      const res = await bulkSessionAction({ ids, action });
      if (res.affected < res.requested) {
        setBulkError(t("list.bulkPartial", { affected: res.affected, requested: res.requested }));
      }
      setSelected(new Set());
      setBulkConfirm(null);
      await load();
    } catch (e) { setBulkError(e.message); } finally { setBulkBusy(false); }
  }

  const totalRegistered = sessions.reduce((sum, s) => sum + Number(s.roster_count || 0), 0);
  const countOf = (status) => sessions.filter((s) => displayOf(s) === status).length;

  const completedSessions = sessions.filter((s) => displayOf(s) === "completed");

  /**
   * Attendance actually CREDITED, averaged over completed sessions.
   *
   * Only `present`, `late` and `partial` credit a learner (§10.7), which is
   * exactly what `credited_count` counts — so this rate matches the hours and
   * completions those sessions produced, rather than being a turnout figure
   * that would quietly disagree with them.
   */
  const avgAttendance = completedSessions.length
    ? Math.round(
        completedSessions.reduce((sum, s) => {
          const roster = Number(s.roster_count || 0);
          return sum + (roster ? (Number(s.credited_count || 0) / roster) * 100 : 0);
        }, 0) / completedSessions.length,
      )
    : null;

  /**
   * Completed sessions whose attendance is not fully marked.
   *
   * The one actionable number on the strip: until every name is marked, the
   * people who turned up have not been credited with the training or its
   * hours. A prompt, not a fault — which is why it reads "need attention" and
   * only takes the danger colour when there is something to do.
   */
  const needsAttention = completedSessions.filter(
    (s) => Number(s.attendance_marked_count || 0) < Number(s.roster_count || 0),
  ).length;

  const statCards = [
    { icon: CalendarCheck, value: sessions.length,      label: t("list.totalSessions"),   tone: "accent"  },
    { icon: Clock,         value: countOf("upcoming"),  label: tStatus("upcoming"),       tone: "warning" },
    { icon: CheckCircle2,  value: countOf("completed"), label: tStatus("completed"),      tone: "success" },
    { icon: Users,         value: totalRegistered,      label: t("list.totalRegistered"), tone: "accent"  },
    { icon: TrendingUp,    value: avgAttendance === null ? "—" : `${avgAttendance}%`,
      label: t("list.avgAttendance"), tone: "success" },
    { icon: AlertCircle,   value: needsAttention,       label: t("list.needAttention"),
      tone: "rust", alert: needsAttention > 0 },
  ];

  /**
   * Manual completion. This is the only thing that credits the roster with the
   * training, its learning hours and its completion — so it confirms first, and
   * surfaces the API's refusal (422) when attendance has not been marked rather
   * than failing quietly.
   */
  const handleComplete = async () => {
    if (!completeTarget) return;
    setCompleting(true);
    setCompleteError(null);
    try {
      const res = await apiClient(`/api/admin/sessions/${completeTarget.id}/complete`, {
        method: "POST",
      });
      setCompleteNotice(res?.message ? `${completeTarget.title}: ${res.message}` : null);
      load();
      setCompleteTarget(null);
    } catch (e) {
      setCompleteError(e.message);
    } finally {
      setCompleting(false);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiClient(`/api/admin/sessions/${cancelTarget.id}`, {
        method: "PUT",
        body: { ...cancelTarget, status: "cancelled", capacity: Number(cancelTarget.capacity), course_id: cancelTarget.course_id || null },
      });
      load();
      setCancelTarget(null);
    } finally { setCancelling(false); }
  };

  return (
    <Box className="space-y-5">

      {/* ── KPI strip. Reduced from the rows already on screen, never from a
              second query, so a tile cannot disagree with the list beneath it —
              the rule the Manage Users directory follows (§10.12). ── */}
      <Box className="grid gap-px border border-line bg-line sm:grid-cols-3 xl:grid-cols-6">
        {statCards.map((s) => (
          <Box key={s.label} className="flex items-center gap-3 bg-surface px-4 py-3">
            <Box className={cn("flex size-8 shrink-0 items-center justify-center", TILE[s.tone])}>
              <s.icon className="size-4" />
            </Box>
            <Box className="min-w-0">
              <Text
                as="p"
                className={cn(
                  "text-xl font-bold leading-none",
                  s.alert ? "text-danger" : "text-ink",
                )}
              >
                {s.value}
              </Text>
              <Text as="p" className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-text-3">
                {s.label}
              </Text>
            </Box>
          </Box>
        ))}
      </Box>

      {/* Toolbar */}
      <Box className="flex items-center gap-3 flex-wrap">
        <Box className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-text-3" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("list.searchPlaceholder")}
            className="h-10 bg-white ps-9 text-sm"
          />
        </Box>
        <Select value={filterType} onValueChange={setFilterType}>
          <SelectTrigger className="h-10 w-[140px] text-sm bg-white border-border shadow-sm">
            <SelectValue>{filterType === "all" ? t("list.allTypes") : sessionTypeLabel(filterType, tTypes)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.allTypes")}</SelectItem>
            <SelectItem value="ILT">{sessionTypeLabel("ILT", tTypes)}</SelectItem>
            <SelectItem value="Virtual">{sessionTypeLabel("Virtual", tTypes)}</SelectItem>
            <SelectItem value="Webinar">{sessionTypeLabel("Webinar", tTypes)}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="h-10 w-[150px] text-sm bg-white border-border shadow-sm">
            <SelectValue>{filterStatus === "all" ? t("list.allStatus") : (STATUS_CFG[filterStatus] ? tStatus(STATUS_CFG[filterStatus].key) : filterStatus)}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("list.allStatus")}</SelectItem>
            <SelectItem value="upcoming">{tStatus("upcoming")}</SelectItem>
            <SelectItem value="in_progress">{tStatus("inProgress")}</SelectItem>
            <SelectItem value="completed">{tStatus("completed")}</SelectItem>
            <SelectItem value="cancelled">{tStatus("cancelled")}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sortOrder} onValueChange={setSortOrder}>
          <SelectTrigger className="h-10 w-[170px] bg-white text-sm">
            <SelectValue>
              {sortOrder === "alpha" ? t("list.sortAlpha")
                : sortOrder === "registered" ? t("list.sortRegistered") : t("list.sortNewest")}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">{t("list.sortNewest")}</SelectItem>
            <SelectItem value="alpha">{t("list.sortAlpha")}</SelectItem>
            <SelectItem value="registered">{t("list.sortRegistered")}</SelectItem>
          </SelectContent>
        </Select>

        <Button
          variant="outline"
          onClick={() => setShowArchived((v) => !v)}
          className={cn(
            "h-10 cursor-pointer gap-1.5 shrink-0 text-sm font-semibold",
            showArchived && "border-navy bg-navy text-accent-soft hover:bg-navy-soft hover:text-accent-soft",
          )}
        >
          {showArchived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
          {showArchived ? t("list.active") : archivedCount ? t("list.archivedCount", { count: archivedCount }) : t("list.archived")}
        </Button>

        {canManage && (
          <Button
            className="h-10 shrink-0 cursor-pointer gap-1.5 bg-navy px-5 text-sm text-paper hover:bg-navy-soft"
            onClick={openCreate}
            disabled={showArchived}
          >
            <Plus className="h-4 w-4" />{t("list.newSession")}
          </Button>
        )}
      </Box>

      {bulkError && (
        <Box className="border border-danger/30 bg-danger/10 px-3 py-2">
          <Text as="p" className="text-[12.5px] text-danger">{bulkError}</Text>
        </Box>
      )}

      {completeNotice && (
        <Box role="status" className="flex items-start justify-between gap-3 border border-success/30 bg-success/10 px-3 py-2">
          <Text as="p" className="text-[12.5px] text-success">{completeNotice}</Text>
          <Button variant="ghost" size="sm" className="h-6 px-2 text-[11px]" onClick={() => setCompleteNotice(null)}>
            {t("common.dismiss")}
          </Button>
        </Box>
      )}

      {/* ── Bulk action bar ── */}
      {canManage && selected.size > 0 && (
        <Box className="flex flex-wrap items-center gap-2 bg-navy px-4 py-2.5">
          <Text as="span" className="text-[12.5px] font-semibold text-white">
            {t("list.selected", { count: selected.size })}
          </Text>
          <Box className="flex-1" />
          {!showArchived ? (
            <>
              <BulkBtn onClick={() => runBulk("cancel")} disabled={bulkBusy}>{t("list.cancel")}</BulkBtn>
              <BulkBtn onClick={() => runBulk("archive")} disabled={bulkBusy}>{t("list.archive")}</BulkBtn>
            </>
          ) : (
            <BulkBtn onClick={() => runBulk("restore")} disabled={bulkBusy}>{t("list.restore")}</BulkBtn>
          )}
          <BulkBtn danger onClick={() => setBulkConfirm(selected.size)} disabled={bulkBusy}>
            {t("common.delete")}
          </BulkBtn>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            className="cursor-pointer px-2 text-[11.5px] text-white/80 hover:text-white"
          >
            {t("list.clear")}
          </button>
        </Box>
      )}

      {/* ── Select all + count ── */}
      <Box className="flex items-center gap-2.5">
        {canManage && filtered.length > 0 && (
          <Checkbox
            checked={allVisibleSelected}
            onCheckedChange={toggleAll}
            aria-label={t("list.selectAll")}
            className="cursor-pointer"
          />
        )}
        <Text as="p" className="text-[12px] text-text-3">
          {showArchived ? t("list.countArchived", { count: filtered.length }) : t("list.count", { count: filtered.length })}
        </Text>
      </Box>

      <AlertDialog open={bulkConfirm !== null} onOpenChange={(o) => { if (!o) setBulkConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("list.bulkDeleteTitle", { count: bulkConfirm })}</AlertDialogTitle>
            <AlertDialogDescription>
              {/* The warning is the point. A session IS a course assignment
                  (§10.7), so deleting one takes real learning history with
                  it — the archive is the reversible alternative and the
                  dialog has to say so. */}
              {t("list.bulkDeleteBody")}
              <br /><br />
              {t.rich("list.bulkDeleteHint", { b: (chunks) => <strong>{chunks}</strong> })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkBusy}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => runBulk("delete")}
              disabled={bulkBusy}
              className="bg-danger text-white hover:bg-danger/90"
            >
              {bulkBusy ? t("common.deleting") : t("list.deleteCount", { count: bulkConfirm })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Session List */}
      {filtered.length === 0 ? (
        <Card className="p-14 text-center">
          <CalendarCheck className="h-10 w-10 mx-auto text-muted-foreground/25 mb-3" />
          <Text as="p" className="text-sm text-muted-foreground">
            {filterType !== "all" || filterStatus !== "all" ? t("list.noMatch") : t("list.noSessions")}
          </Text>
        </Card>
      ) : (
        <Box className="grid items-stretch gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => (
            <SessionCard
              key={s.id}
              session={s}
              canManage={canManage}
              canComplete={canComplete}
              selected={selected.has(s.id)}
              highlighted={String(s.id) === String(highlighted)}
              cardRef={String(s.id) === String(focusSessionId) ? focusRef : null}
              onToggle={() => toggleOne(s.id)}
              onRoster={() => setRosterTarget({ id: s.id, title: s.title })}
              onBatches={() => setBatchTarget(s)}
              onWaitlist={() => setWaitlistTarget(s)}
              onAttendance={() => onMarkAttendance(String(s.id))}
              onEdit={() => openEdit(s)}
              onComplete={() => { setCompleteError(null); setCompleteTarget(s); }}
              onCancel={() => setCancelTarget(s)}
            />
          ))}
        </Box>
      )}

      {/* Roster Dialog */}
      {rosterTarget && (
        <RosterDialog
          sessionId={rosterTarget.id}
          sessionTitle={rosterTarget.title}
          open={!!rosterTarget}
          onClose={() => setRosterTarget(null)}
          onRosterSaved={load}
        />
      )}

      {/* Complete Confirm — spells out the side effects, because they reach the
          learner's course card, their learning hours and their completion. */}
      <AlertDialog open={!!completeTarget} onOpenChange={(o) => { if (!o) { setCompleteTarget(null); setCompleteError(null); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("list.completeTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.rich("list.completeBody", { title: completeTarget?.title ?? "", b: (chunks) => <strong>{chunks}</strong> })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {completeError && (
            <Text as="p" className="text-sm text-error">{completeError}</Text>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={completing}>{t("common.back")}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); handleComplete(); }} disabled={completing}
              className="bg-navy hover:bg-navy-soft text-paper">
              {completing ? t("list.completing") : t("list.markCompleted")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cancel Confirm */}
      <AlertDialog open={!!cancelTarget} onOpenChange={(o) => { if (!o) setCancelTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("list.cancelTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.rich("list.cancelBody", { title: cancelTarget?.title ?? "", b: (chunks) => <strong>{chunks}</strong> })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelling}>{t("common.back")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancel} disabled={cancelling} className="bg-error hover:bg-error text-white">
              {cancelling ? t("list.cancelling") : t("list.cancelTitle")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Box>
  );
}

/* ══════════════════════════════════════════
   MARK ATTENDANCE TAB
══════════════════════════════════════════ */


/* ── One session ───────────────────────────────────────────────────────────
   Spectra: square, hairline-ruled, no shadow (§10.4). The old card carried
   `rounded-xl` and `hover:shadow-md`, which is the one thing that makes a
   component look foreign here.

   Three things the reference card shows that our data now supports: which
   sitting people are in (batches), who is queuing (waitlist), and how they got
   on (enrolment mode). A single-sitting session — the default, and every
   session that predates batches — draws a plain meter and says none of it.
────────────────────────────────────────────────────────────────────────────*/

function SessionCard({
  session: s, canManage = false, canComplete = false, selected, highlighted, cardRef,
  onToggle, onRoster, onBatches, onWaitlist, onAttendance, onEdit,
  onComplete, onCancel,
}) {
  const t = useTranslations("adminSessions");
  const tStatus = useTranslations("sessions.status");
  const tTypes = useTranslations("sessions.types");
  const datesText = useSessionDatesText();
  const { dayDate: formatDayDate } = useSessionFormat();
  const typeCfg = TYPE_CFG[s.session_type] || TYPE_CFG.ILT;
  const view = displayOf(s);
  const statusCfg = STATUS_CFG[view] || STATUS_CFG.upcoming;
  const TypeIcon = typeCfg.icon;
  const isCompleted = view === "completed";
  const isCancelled = view === "cancelled";
  const isUpcoming = view === "upcoming";

  const roster = Number(s.roster_count || 0);
  const credited = Number(s.credited_count || 0);
  const marked = Number(s.attendance_marked_count || 0);
  const capacity = Number(s.capacity || 0);
  const attendancePct = roster > 0 ? Math.round((credited / roster) * 100) : 0;

  const batches = (s.batches ?? []).filter((b) => b.display_status !== "cancelled");
  // A batch is one time slot on one date (0076); "multi-batch" means a date
  // offers a choice of slots, not merely that the session runs on several days.
  const perDate = new Map();
  for (const b of batches) perDate.set(b.session_date_id ?? b.date, (perDate.get(b.session_date_id ?? b.date) ?? 0) + 1);
  const isMultiBatch = [...perDate.values()].some((n) => n > 1);
  const dateCount = (s.schedule || []).length || perDate.size;
  const pending = batches.filter((b) => b.display_status === "pending");
  const waiting = Number(s.waitlist_count || 0);
  const isSelf = s.enroll_mode === "self";

  /**
   * What "out of" means when there are several sittings.
   *
   * Batches may carry different capacities, so "N per batch" is only true when
   * they all match — the reference could assume one number because its mock
   * had one. Mixed sizes report the TOTAL instead, because a single per-batch
   * figure would be wrong for at least one of them.
   */
  const batchCaps = batches.map((b) => Number(b.capacity || capacity || 0));
  const sameCap = batchCaps.length > 0 && batchCaps.every((c) => c === batchCaps[0]);
  const batchCapacityLabel = sameCap
    ? t("card.perBatch", { count: batchCaps[0] })
    : t("card.seatsAcross", { seats: batchCaps.reduce((a, c) => a + c, 0), batches: batches.length });

  /** How the enrolment mode reads. Only ever one of three, so it is a map. */
  const modeChip = isSelf
    ? { label: t("card.modeSelf"), cls: "bg-success/10 text-success" }
    : s.session_type === "Webinar"
      ? { label: t("card.modeWebinar"), cls: "bg-success/10 text-success" }
      : { label: t("card.modeAdmin"), cls: "bg-accent-blue/10 text-accent-blue" };

  const isVirtual = s.session_type !== "ILT";
  const joinUrl =
    typeof s.venue_url === "string" && /^https?:\/\//i.test(s.venue_url)
      ? s.venue_url
      : null;

  return (
    <Card
      ref={cardRef}
      className={cn(
        "flex h-full flex-col gap-0 overflow-hidden p-0 border-t-[3px] transition-colors",
        typeCfg.border ?? "border-t-accent-blue",
        selected ? "ring-2 ring-accent-blue ring-inset" : "",
        highlighted && "ring-2 ring-accent-blue/40",
      )}
    >
      {/* ── Art, with the selection box, type and status over it ── */}
      <Box className="relative h-[110px] shrink-0 bg-surface-3">
        <CourseArt
          thumbnailUrl={s.thumbnail_url}
          contentType="session"
          seed={s.public_id ?? s.id}
          alt=""
          scrim="light"
          sizes="(max-width: 768px) 100vw, 33vw"
          className="h-full w-full"
        />
        {canManage && (
          <Box className="absolute start-2 top-2 z-10 flex size-[22px] items-center justify-center border border-line bg-white">
            <Checkbox
              checked={selected}
              onCheckedChange={onToggle}
              aria-label={t("list.selectOne", { title: s.title })}
              className="size-3.5 cursor-pointer"
            />
          </Box>
        )}
        <Text
          as="span"
          className={cn(
            "absolute start-[38px] top-2 inline-flex items-center gap-1 bg-white/92 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide",
            typeCfg.text ?? "text-accent-blue",
          )}
        >
          <TypeIcon className="size-3" />
          {sessionTypeLabel(s.session_type, tTypes)}
        </Text>
        <Text
          as="span"
          className={cn(
            "absolute end-2 top-2 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white",
            statusCfg.solid ?? "bg-text-3",
          )}
        >
          {tStatus(statusCfg.key)}
        </Text>
      </Box>

      <Box className="flex min-w-0 flex-1 flex-col">
        <Box className="flex flex-1 flex-col px-4 pt-3.5">
          {/* How people get on it. Said on every card, unlike the old chip
              that appeared only for self-enrol — three modes with different
              consequences, and "which is this?" is the first thing an admin
              looking at a roster figure needs to know. */}
          <Box className="mb-2 flex flex-wrap items-center gap-1.5">
            <Text as="span" className={cn("px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide", modeChip.cls)}>
              {modeChip.label}
            </Text>
            {isMultiBatch && (
              <Text as="span" className="chip chip-idle text-[10px]">
                {t("card.datesBatches", { dates: dateCount, batches: batches.length })}
              </Text>
            )}
          </Box>

          <Text as="h3" className="mb-2 line-clamp-2 min-h-[2.4rem] text-[15px] font-bold leading-snug text-ink">
            {s.title}
          </Text>

          {s.course_name && (
            <Text as="p" className="mb-2 inline-flex items-center gap-1 text-[11px] text-text-3">
              <BookOpen className="size-3 shrink-0" />
              <Text as="span" className="truncate">{s.course_name}</Text>
            </Text>
          )}

          <Box className="space-y-1.5 text-[11.5px] text-text-2">
            <Box className="flex items-center gap-1.5">
              <UserCircle className="size-3.5 shrink-0 text-text-3" />
              <Text as="span" className="truncate">{s.trainer}</Text>
            </Box>
            <Box className="flex items-center gap-1.5">
              <CalendarDays className="size-3.5 shrink-0 text-text-3" />
              {/* A multi-batch session has no single date of its own —
                  naming one would name whichever sitting happened to be
                  first. */}
              {/* Every date in words (0076): "5th, 6th November and 2nd December 2026". */}
              <Text as="span" className="truncate" data-testid={`session-dates-${s.id}`} title={datesText(s)}>
                {datesText(s)} · {s.start_time}–{s.end_time} IST
              </Text>
            </Box>
            {s.rescheduled && (
              <Box className="flex flex-wrap items-center gap-1.5">
                {(s.schedule || []).filter((d) => d.change).map((d) => (
                  <Text as="span" key={d.id} className="inline-flex items-center gap-1 text-[10.5px] text-text-3">
                    <DateChangeChip change={d.change} /> {formatDayDate(d.date)}
                  </Text>
                ))}
              </Box>
            )}
            <Box className="flex items-start gap-1.5">
              {isVirtual
                ? <Video className="mt-0.5 size-3.5 shrink-0 text-text-3" />
                : <MapPin className="mt-0.5 size-3.5 shrink-0 text-text-3" />}
              <Text as="span" className="min-w-0 flex-1 truncate">{s.venue_url}</Text>
              {joinUrl && (
                <a
                  href={joinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="shrink-0 bg-accent-blue/10 px-2 py-0.5 text-[10.5px] font-bold text-accent-blue"
                >
                  {t("card.join")}
                </a>
              )}
            </Box>
          </Box>

          {/* ── The count block is pinned to the bottom of the body, so cards
                in a row line their meters up however long the titles are. ── */}
          <Box className="mt-auto border-t border-line pt-2.5">
            <Box className="mb-1.5 flex items-baseline justify-between gap-2">
              <Text as="span" className="shrink-0 text-[11px] text-text-3">
                {isSelf ? t("card.registered") : t("card.assigned")}
              </Text>
              <Text as="span" className="text-right text-[12.5px] font-bold text-ink">
                {roster}
                <Text as="span" className="text-[11px] font-normal text-text-3">
                  {isMultiBatch ? ` · ${batchCapacityLabel}` : ` / ${capacity}`}
                </Text>
                {isCompleted && roster > 0 && (
                  <Text
                    as="span"
                    className={cn("font-semibold", attendancePct >= 70 ? "text-success" : "text-danger")}
                  >
                    {" "}· {t("card.attendedPct", { pct: attendancePct })}
                  </Text>
                )}
              </Text>
            </Box>
            <BatchMeter batches={isMultiBatch ? batches : []} roster={roster} capacity={capacity} />
            {pending.length > 0 && (
              <Text as="p" className="mt-1 text-[10.5px] text-warning">
                {t("card.awaitingDate", { count: pending.length })}
              </Text>
            )}
            {!isCompleted && !isCancelled && roster > 0 && (
              <Text as="p" className="mt-1 text-[10.5px] text-text-3">
                {marked > 0
                  ? t("card.marked", { marked, roster })
                  : t("card.notMarkedYet")}
              </Text>
            )}
            {waiting > 0 && (
              <button
                type="button"
                onClick={onWaitlist}
                className="mt-1 cursor-pointer text-[10.5px] font-semibold text-warning underline-offset-2 hover:underline"
              >
                {t("card.waiting", { count: waiting })}
              </button>
            )}
          </Box>
        </Box>

        {/* ── Action bar: full width, divided, one row. Icons with names,
              because five text buttons did not fit a third of a row and an
              icon with no accessible name is an unlabelled control
              (§10.3.1.2). ── */}
        <Box className="mt-3 flex border-t border-line">
          {canManage && !isCancelled && (
            <CardAction
              icon={Layers}
              label={pending.length ? t("card.datesAndBatchesNeed", { count: pending.length }) : t("card.datesAndBatches")}
              badge={pending.length || null}
              onClick={onBatches}
            />
          )}
          {!isCompleted && <CardAction icon={Users} label={t("card.roster")} onClick={onRoster} />}
          {!isCancelled && (
            <CardAction
              icon={UserCheck}
              label={isCompleted ? t("card.viewAttendance") : t("card.markAttendance")}
              onClick={onAttendance}
            />
          )}
          {canManage && !isCompleted && <CardAction icon={Pencil} label={t("card.editSession")} onClick={onEdit} />}
          {canComplete && !isCompleted && !isCancelled && (
            <CardAction icon={CheckCircle2} label={t("card.markCompleted")} onClick={onComplete} accent />
          )}
          {canManage && isUpcoming && <CardAction icon={X} label={t("card.cancelSession")} onClick={onCancel} danger />}
        </Box>
      </Box>
    </Card>
  );
}


/**
 * The fill bar.
 *
 * One plain bar for a single sitting; one segment per batch when there are
 * several. A `pending` batch is hatched, not filled — it has no date, so a
 * proportional bar would read as a scheduled sitting that is partly full.
 */
function BatchMeter({ batches, roster, capacity }) {
  const t = useTranslations("adminSessions");
  const { dayDate: formatDayDate } = useSessionFormat();
  if (batches.length === 0) {
    const pct = capacity ? Math.min(100, Math.round((roster / capacity) * 100)) : 0;
    return (
      <Box className="mt-1.5 h-[7px] w-full bg-surface-3">
        <Box className="h-full bg-accent-blue" style={{ width: `${pct}%` }} />
      </Box>
    );
  }
  return (
    <Box className="mt-1.5 flex h-[7px] gap-[3px]">
      {batches.map((b) => {
        const cap = Number(b.capacity || capacity || 0);
        const pct = cap ? Math.min(100, Math.round((Number(b.roster_count) / cap) * 100)) : 0;
        const label = [
          b.date ? formatDayDate(b.date) : null,
          t("card.batchTitle", { no: b.batch_no, registered: b.roster_count, cap }),
          b.display_status === "pending" ? t("card.awaitingDateShort") : null,
        ].filter(Boolean).join(" · ");
        return (
          <Box key={b.id} title={label} className="relative flex-1 overflow-hidden bg-surface-3">
            {b.display_status === "pending" ? (
              <Box className="absolute inset-0 bg-[repeating-linear-gradient(45deg,var(--spectra-warning)_0_3px,color-mix(in_oklab,var(--spectra-warning)_60%,white)_3px_6px)]" />
            ) : (
              <Box
                className={cn(
                  "absolute inset-y-0 start-0",
                  b.display_status === "completed" ? "bg-success" : "bg-accent-blue",
                )}
                style={{ width: `${pct}%` }}
              />
            )}
          </Box>
        );
      })}
    </Box>
  );
}

/**
 * One cell of the card's action bar.
 *
 * Icon-only to fit six of them across a third of a row, so `title` AND
 * `aria-label` are mandatory — a bare glyph in a button has no name
 * (§10.3.1.2). Hover FILLS rather than tints, for the reason that section
 * gives: a 10% wash on one of six was impossible to tell from its neighbour.
 */
function CardAction({ icon: Icon, label, onClick, badge, accent, danger }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "flex flex-1 cursor-pointer items-center justify-center gap-1 border-r border-line py-2.5 transition-colors last:border-r-0",
        danger
          ? "text-text-2 hover:bg-danger hover:text-white"
          : accent
            ? "text-accent-blue hover:bg-accent-blue hover:text-white"
            : "text-text-2 hover:bg-accent-blue hover:text-white",
      )}
    >
      <Icon className="size-3.5" />
      {badge ? (
        <Text as="span" className="bg-warning px-1 text-[9px] font-bold leading-[14px] text-white">
          {badge}
        </Text>
      ) : null}
    </button>
  );
}


function CardBtn({ children, onClick, icon: Icon, primary = false, danger = false, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex h-7 items-center gap-1 border px-2.5 text-[11.5px] font-semibold transition-colors",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        primary
          ? "border-navy bg-navy text-accent-soft hover:bg-accent-blue hover:text-white"
          : danger
            ? "border-line bg-surface text-text-2 hover:bg-danger hover:text-white"
            : "border-line bg-surface text-text-2 hover:bg-accent-blue hover:text-white",
      )}
    >
      {Icon && <Icon className="size-3" />}
      {children}
    </button>
  );
}


/* ── Schedule and batches (0076, BACKEND_STRUCTURE 10.67) ────────────────
   A session runs on a set of dates; each date has one or more batches, each
   with its own times and capacity. Every learner attends every date and is
   in one batch on each. This dialog edits all three: the dates (moving one
   keeps its batches and people and is labelled postponed or preponed), the
   batches on each date, and who is in which batch where a date offers a
   choice. A date with one batch places everyone in it automatically.
────────────────────────────────────────────────────────────────────────────*/

const EMPTY_BATCH = { label: "", start_time: "", end_time: "", capacity: "" };

function BatchesDialog({ session, onClose, onChanged }) {
  const t = useTranslations("adminSessions");
  const tDates = useTranslations("sessions.dates");
  const { dayDate: formatDayDate, seats: seatsText } = useSessionFormat();
  const { can } = usePermissions();
  const canRoster = can("manage_session_roster");
  const [schedule, setSchedule] = useState(null);
  const [people, setPeople] = useState([]);
  const [wanted, setWanted] = useState([]);
  const [form, setForm] = useState(EMPTY_BATCH);
  const [target, setTarget] = useState(null); // { dateId, batch? } being added to / edited
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(async () => {
    try {
      const [sch, att] = await Promise.all([
        fetchSessionSchedule({ sessionId: session.id }),
        apiClient(`/api/admin/sessions/${session.id}/attendance`),
      ]);
      setSchedule(sch);
      setWanted((sch.dates || []).map((d) => d.date));
      setPeople(att.records || []);
      setError(null);
    } catch (e) { setError(e.message); }
  }, [session.id]);

  useEffect(() => { load(); }, [load]);

  async function run(fn, success) {
    setBusy(true); setError(null); setNotice(null);
    try {
      await fn();
      await load();
      await onChanged();
      if (success) setNotice(success);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const locked = session.status === "completed" || session.status === "cancelled";
  const dates = schedule?.dates || [];

  const saveDates = () => run(() => saveSessionSchedule({ sessionId: session.id, dates: wanted }), t("batches.datesSaved"));

  const saveBatch = () => {
    if (!target) return;
    const data = {
      label: form.label.trim() || null,
      start_time: form.start_time || null,
      end_time: form.end_time || null,
      capacity: form.capacity ? Number(form.capacity) : null,
    };
    return run(async () => {
      if (target.batch) await updateSessionBatch({ batchId: target.batch.batch_id, data: { ...data, status: target.batch.status === "cancelled" ? "cancelled" : "scheduled" } });
      else await createSessionBatch({ sessionId: session.id, data: { ...data, session_date_id: target.dateId } });
      setTarget(null); setForm(EMPTY_BATCH);
    });
  };

  const placeIn = (userId, dateId, batchId) =>
    run(() => setRosterBatch({ sessionId: session.id, userId, batchId: batchId || null, sessionDateId: dateId }));

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t("batches.title", { title: session.title })}</DialogTitle>
        </DialogHeader>

        {schedule === null ? (
          <Text as="p" className="py-6 text-center text-[12.5px] text-text-3">{t("common.loading")}</Text>
        ) : (
          <Box className="space-y-5">
            <Box className="border-l-2 border-accent-blue bg-accent-tint px-3 py-2">
              <Text as="p" className="text-[11.5px] leading-relaxed text-text-2">
                {t("batches.intro")}
              </Text>
            </Box>

            <Box className="space-y-2 rounded-md border border-line p-3.5">
              <SessionScheduleEditor saved={dates} value={wanted} onChange={setWanted} disabled={busy || locked} />
              {locked && (
                <Text as="p" className="text-[11px] text-text-3">{session.status === "completed" ? t("batches.lockedCompleted") : t("batches.lockedCancelled")}</Text>
              )}
              <Button
                onClick={saveDates}
                disabled={busy || locked || [...wanted].sort().join() === dates.map((d) => d.date).join()}
                className="h-8 cursor-pointer bg-navy text-[12.5px] text-accent-soft hover:bg-accent-blue hover:text-white"
              >
                {busy ? t("common.saving") : t("batches.saveDates")}
              </Button>
            </Box>

            {dates.map((d) => {
              const choice = d.batches.filter((b) => b.status !== "cancelled").length > 1;
              return (
                <Box key={d.id} className="space-y-2 rounded-md border border-line p-3.5" data-testid={`date-batches-${d.date}`}>
                  <Box className="flex flex-wrap items-center gap-2">
                    <Text as="p" className="text-[13px] font-semibold text-ink">{formatDayDate(d.date)}</Text>
                    <DateChangeChip change={d.change} />
                    {d.change && d.previous_date && (
                      <Text as="span" className="text-[11px] text-text-3">{tDates("movedFrom", { date: formatDayDate(d.previous_date) })}</Text>
                    )}
                    {!locked && (
                      <CardBtn icon={Plus} onClick={() => { setTarget({ dateId: d.id }); setForm(EMPTY_BATCH); }}>
                        {t("batches.addBatch")}
                      </CardBtn>
                    )}
                  </Box>

                  <Box className="divide-y divide-line border border-line">
                    {d.batches.map((b) => (
                      <Box key={b.batch_id} className="flex flex-wrap items-center gap-3 bg-surface px-3 py-2">
                        <Text as="span" className="flex size-6 shrink-0 items-center justify-center bg-navy font-mono text-[11px] font-bold text-accent-soft">
                          {b.batch_no}
                        </Text>
                        <Box className="min-w-0 flex-1">
                          <Text as="p" className="truncate text-[12.5px] font-semibold text-ink">{b.name}</Text>
                          <Text as="p" className="text-[11px] text-text-3">
                            {b.start_time ?? session.start_time}–{b.end_time ?? session.end_time}
                            {" · "}{seatsText(b)}
                          </Text>
                        </Box>
                        {!locked && (
                          <Box className="flex shrink-0 gap-1">
                            <CardBtn icon={Pencil} onClick={() => {
                              setTarget({ dateId: d.id, batch: b });
                              setForm({ label: b.label ?? "", start_time: b.start_time ?? "", end_time: b.end_time ?? "", capacity: b.capacity ? String(b.capacity) : "" });
                            }}>{t("common.edit")}</CardBtn>
                            <CardBtn danger icon={Trash2} disabled={busy || d.batches.length <= 1}
                              onClick={() => run(() => deleteSessionBatch({ batchId: b.batch_id }))}>
                              {t("common.delete")}
                            </CardBtn>
                          </Box>
                        )}
                      </Box>
                    ))}
                  </Box>

                  {target?.dateId === d.id && (
                    <Box className="space-y-2 border border-line bg-surface-2 p-3">
                      <Text as="p" className="font-mono text-[10px] font-bold uppercase tracking-[0.1em] text-text-3">
                        {target.batch ? t("batches.editTitle", { name: target.batch.name }) : t("batches.addOn", { date: formatDayDate(d.date) })}
                      </Text>
                      <Box className="grid gap-2 sm:grid-cols-4">
                        <Input aria-label={t("batches.labelAria")} placeholder={t("batches.labelPlaceholder")} maxLength={80} value={form.label}
                          onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))} className="h-8 text-xs" />
                        <Input aria-label={t("batches.startAria")} type="time" value={form.start_time}
                          onChange={(e) => setForm((p) => ({ ...p, start_time: e.target.value }))} className="h-8 text-xs" />
                        <Input aria-label={t("batches.endAria")} type="time" value={form.end_time}
                          onChange={(e) => setForm((p) => ({ ...p, end_time: e.target.value }))} className="h-8 text-xs" />
                        <Input aria-label={t("batches.capacityAria")} type="number" min="1" placeholder={t("batches.capacityPlaceholder", { count: session.capacity })} value={form.capacity}
                          onChange={(e) => setForm((p) => ({ ...p, capacity: e.target.value }))} className="h-8 text-xs" />
                      </Box>
                      <Text as="p" className="text-[10.5px] text-text-3">
                        {t("batches.blankHelp")}
                      </Text>
                      <Box className="flex gap-2">
                        <Button onClick={saveBatch} disabled={busy}
                          className="h-8 cursor-pointer bg-navy text-[12.5px] text-accent-soft hover:bg-accent-blue hover:text-white">
                          {busy ? t("common.saving") : target.batch ? t("batches.saveBatch") : t("batches.addBatch")}
                        </Button>
                        <Button variant="outline" className="h-8 text-[12.5px]" onClick={() => { setTarget(null); setForm(EMPTY_BATCH); }}>
                          {t("common.cancel")}
                        </Button>
                      </Box>
                    </Box>
                  )}

                  {choice && people.length > 0 && (
                    <Box className="space-y-1.5" data-testid={`placements-${d.date}`}>
                      <Text as="p" className="text-[11px] font-semibold text-text-2">{t("batches.whoIn")}</Text>
                      {people.map((p) => {
                        const day = (p.days || []).find((x) => x.session_date_id === d.id);
                        return (
                          <Box key={p.user_id} className="flex flex-wrap items-center justify-between gap-2">
                            <Text as="span" className="text-[12px] text-ink">{p.first_name} {p.last_name}</Text>
                            <Select
                              value={day?.batch_id ? String(day.batch_id) : "none"}
                              onValueChange={(v) => placeIn(p.user_id, d.id, v === "none" ? null : Number(v))}
                              disabled={busy || locked || !canRoster}
                            >
                              <SelectTrigger aria-label={t("batches.batchFor", { name: `${p.first_name} ${p.last_name}`, date: formatDayDate(d.date) })} className="h-8 w-56 text-xs">
                                <SelectValue>{day?.batch_name || t("batches.notPlaced")}</SelectValue>
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">{t("batches.notPlaced")}</SelectItem>
                                {d.batches.filter((b) => b.status !== "cancelled").map((b) => (
                                  <SelectItem key={b.batch_id} value={String(b.batch_id)}>{b.name} · {seatsText(b)}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </Box>
                        );
                      })}
                    </Box>
                  )}
                </Box>
              );
            })}

            {notice && (
              <Box className="border border-success/30 bg-success/10 px-3 py-2" role="status">
                <Text as="p" className="text-[12.5px] text-success">{notice}</Text>
              </Box>
            )}
            {error && (
              <Box className="border border-danger/30 bg-danger/10 px-3 py-2">
                <Text as="p" className="text-[12.5px] text-danger">{error}</Text>
              </Box>
            )}
          </Box>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Waitlist ──────────────────────────────────────────────────────────────
   Only self-enrol sessions produce one. A waitlisted person is NOT enrolled —
   promoting them is what creates their assignment and puts the training in
   their My Courses, which is why it goes through the roster path.
────────────────────────────────────────────────────────────────────────────*/

function WaitlistDialog({ session, onClose, onChanged }) {
  const t = useTranslations("adminSessions");
  const { can } = usePermissions();
  const canRoster = can("manage_session_roster");
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      const d = await fetchSessionWaitlist({ sessionId: session.id });
      setRows(d.waitlist ?? []);
      setError(null);
    } catch (e) { setError(e.message); setRows([]); }
  }, [session.id]);

  useEffect(() => { load(); }, [load]);

  const full = Number(session.roster_count || 0) >= Number(session.capacity || 0);

  async function act(fn, userId) {
    setBusy(true); setError(null);
    try {
      await fn({ sessionId: session.id, userId });
      await load();
      await onChanged();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("waitlist.title", { title: session.title })}</DialogTitle>
        </DialogHeader>

        <Text as="p" className="-mt-2 text-[12px] text-text-2">
          {t(full ? "waitlist.full" : "waitlist.room", { taken: session.roster_count, capacity: session.capacity })}
        </Text>

        {error && (
          <Box className="border border-danger/30 bg-danger/10 px-3 py-2">
            <Text as="p" className="text-[12.5px] text-danger">{error}</Text>
          </Box>
        )}

        {rows === null ? (
          <Text as="p" className="py-6 text-center text-[12.5px] text-text-3">{t("common.loading")}</Text>
        ) : rows.length === 0 ? (
          <Box className="border border-dashed border-line-strong bg-surface-2 px-4 py-10 text-center">
            <Text as="p" className="text-[12.5px] text-text-2">{t("waitlist.nobody")}</Text>
          </Box>
        ) : (
          <Box className="divide-y divide-line border border-line">
            {rows.map((r, i) => (
              <Box key={r.id} className="flex items-center gap-3 bg-surface px-3.5 py-2.5">
                <Text as="span" className="w-5 shrink-0 font-mono text-[11px] font-bold text-text-3">
                  {i + 1}
                </Text>
                <Box className="min-w-0 flex-1">
                  <Text as="p" className="truncate text-[12.5px] font-semibold text-ink">
                    {r.first_name} {r.last_name}
                  </Text>
                  <Text as="p" className="truncate text-[11px] text-text-3">{r.email}</Text>
                </Box>
                {canRoster && (
                  <Box className="flex shrink-0 gap-1">
                    <CardBtn primary disabled={busy} onClick={() => act(promoteFromWaitlist, r.user_id)}>
                      {t("waitlist.enrol")}
                    </CardBtn>
                    <CardBtn danger disabled={busy} onClick={() => act(dropFromWaitlist, r.user_id)}>
                      {t("common.remove")}
                    </CardBtn>
                  </Box>
                )}
              </Box>
            ))}
          </Box>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.close")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MarkAttendanceTab({ sessions, initialSessionId }) {
  const t = useTranslations("adminSessions");
  const tStatus = useTranslations("sessions.status");
  const tAtt = useTranslations("sessions.attendance");
  const datesText = useSessionDatesText();
  const { dayDate: formatDayDate } = useSessionFormat();
  const [selectedId,     setSelectedId]     = useState(initialSessionId || "");
  const [records,        setRecords]        = useState([]);
  const [dates,          setDates]          = useState([]);
  const [dateId,         setDateId]         = useState(null);
  const [isLocked,       setIsLocked]       = useState(false);
  const [loadingAtt,     setLoadingAtt]     = useState(false);
  const [saving,         setSaving]         = useState(false);
  const [localRows,      setLocalRows]      = useState([]);
  const { can } = usePermissions();
  // Recording attendance needs mark_attendance; without it the sheet is read-only.
  const canMark = can("mark_attendance");

  const selectedSession = sessions.find((s) => String(s.id) === selectedId);

  /**
   * Attendance is marked PER DATE (0076); the overall status each learner
   * carries is the server's roll-up of their dates. The rows being edited are
   * the selected date's marks, so switching date shows that day's.
   */
  const rowsFor = (recs, id) => recs.map((r) => {
    const day = id ? (r.days || []).find((x) => x.session_date_id === id) : null;
    const src = day || (id ? {} : r);
    return {
      user_id:   r.user_id,
      status:    src.status || "",
      join_time: src.join_time || "",
      notes:     src.notes || "",
    };
  });

  const pickDate = (ds, recs) => {
    if (ds.length === 0) return null;
    const today = todayIndia();
    const hit = ds.find((d) => d.date === today)
      || ds.find((d) => recs.some((r) => !(r.days || []).find((x) => x.session_date_id === d.id)?.status))
      || ds[0];
    return hit.id;
  };

  const apply = (d, keepDate) => {
    const ds = d.dates || [];
    const recs = d.records || [];
    const id = keepDate && ds.some((x) => x.id === keepDate) ? keepDate : pickDate(ds, recs);
    setRecords(recs);
    setDates(ds);
    setDateId(id);
    setIsLocked(!!d.is_locked);
    setLocalRows(rowsFor(recs, id));
  };

  useEffect(() => {
    if (!selectedId) return;
    setLoadingAtt(true);
    apiClient(`/api/admin/sessions/${selectedId}/attendance`)
      .then((d) => apply(d, null))
      .finally(() => setLoadingAtt(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const chooseDate = (id) => {
    setDateId(id);
    setLocalRows(rowsFor(records, id));
  };

  const updateRow = (userId, field, value) => {
    setLocalRows((prev) => prev.map((r) => r.user_id === userId ? { ...r, [field]: value } : r));
  };

  const quickMarkAll = (status) => {
    setLocalRows((prev) => prev.map((r) => ({ ...r, status })));
  };

  const handleSave = async (lock) => {
    setSaving(true);
    try {
      const d = await apiClient(`/api/admin/sessions/${selectedId}/attendance`, {
        method: "PUT",
        body: { records: localRows, lock, ...(dateId ? { session_date_id: dateId } : {}) },
      });
      apply(d, dateId);
    } finally { setSaving(false); }
  };

  const markedCount = localRows.filter((r) => r.status).length;

  // The same four states the Sessions tab shows, from the same config — this
  // used to read "Scheduled" for anything that was not completed, including a
  // cancelled session.
  const statusCfg   = STATUS_CFG[displayOf(selectedSession)] || STATUS_CFG.upcoming;
  const statusLabel = selectedSession ? tStatus(statusCfg.key) : "";
  const statusCls   = statusCfg.cls;

  return (
    <Box className="space-y-5">

      {/* Session selector row */}
      <Box className="flex items-center gap-3 flex-wrap">
        <Text as="label" className="text-sm font-semibold whitespace-nowrap">{t("attendance.selectSession")}</Text>
        <Select value={selectedId} onValueChange={setSelectedId}>
          <SelectTrigger className="h-10 flex-1 min-w-[300px] max-w-xl text-sm bg-white">
            <SelectValue placeholder={t("attendance.chooseSession")}>
              {selectedSession
                ? `${selectedSession.date} · ${selectedSession.title} (${selectedSession.session_type})`
                : t("attendance.chooseSession")}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {sessions.map((s) => (
              <SelectItem key={s.id} value={String(s.id)}>
                {s.date} · {s.title} ({s.session_type})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selectedSession && (
          <Badge className={`text-[11px] font-medium border ${statusCls}`}>{statusLabel}</Badge>
        )}
      </Box>

      {/* Session info banner */}
      {selectedSession && (
        <Card className="border">
          <CardContent className="p-4">
            <Box className="grid grid-cols-2 lg:grid-cols-6 gap-4">
              <Box className="lg:col-span-2">
                <Text as="p" className="text-[10px] text-muted-foreground uppercase tracking-wide">{t("attendance.session")}</Text>
                <Text as="p" className="text-sm font-semibold leading-tight">{selectedSession.title}</Text>
              </Box>
              <Box>
                <Text as="p" className="text-[10px] text-muted-foreground uppercase tracking-wide">{t("common.date")}</Text>
                <Text as="p" className="text-sm font-semibold">{datesText(selectedSession)}</Text>
              </Box>
              <Box>
                <Text as="p" className="text-[10px] text-muted-foreground uppercase tracking-wide">{t("common.time")}</Text>
                <Text as="p" className="text-sm font-semibold">{selectedSession.start_time}–{selectedSession.end_time}</Text>
              </Box>
              <Box>
                <Text as="p" className="text-[10px] text-muted-foreground uppercase tracking-wide">{t("common.trainer")}</Text>
                <Text as="p" className="text-sm font-semibold">{selectedSession.trainer}</Text>
              </Box>
              <Box className="flex gap-4">
                <Box>
                  <Text as="p" className="text-[10px] text-muted-foreground uppercase tracking-wide">{t("common.registered")}</Text>
                  <Text as="p" className="text-sm font-semibold">{selectedSession.roster_count}</Text>
                </Box>
                <Box>
                  <Text as="p" className="text-[10px] text-muted-foreground uppercase tracking-wide">{t("attendance.marked")}</Text>
                  <Text as="p" className={cn("text-sm font-semibold", markedCount === 0 ? "text-ink/70" : markedCount === localRows.length ? "text-navy" : "text-navy")}>
                    {markedCount}/{localRows.length}
                  </Text>
                </Box>
              </Box>
            </Box>
          </CardContent>
        </Card>
      )}

      {/* Download Session Report, and every sitting's schedule and seats (0074) */}
      {selectedSession && (
        <>
          <SessionReportButtons sessionId={selectedSession.id} />
          <SessionSchedulePanel session={selectedSession} />
        </>
      )}

      {/* One tab per date: attendance is marked for each day (0076). */}
      {selectedSession && dates.length > 1 && (
        <Box className="flex flex-wrap gap-2" role="tablist" aria-label={t("attendance.datesAria")}>
          {dates.map((d) => (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={d.id === dateId}
              data-testid={`attendance-date-${d.id}`}
              onClick={() => chooseDate(d.id)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-3 py-1.5 text-[12px] font-medium transition-colors",
                d.id === dateId ? "border-navy bg-navy text-white" : "border-line bg-surface text-ink hover:border-accent-blue",
              )}
            >
              {formatDayDate(d.date)}
              <DateChangeChip change={d.change} onDark={d.id === dateId} />
            </button>
          ))}
        </Box>
      )}

      {/* Locked banner */}
      {isLocked && (
        <Box className="flex items-center gap-2 px-4 py-3 rounded-lg bg-paper-cream border border-navy/20">
          <Lock className="h-4 w-4 text-navy shrink-0" />
          <Text as="p" className="text-sm text-navy font-medium">
            {t("attendance.locked", {
              present: localRows.filter((r) => r.status === "present").length,
              absent: localRows.filter((r) => r.status === "absent").length,
              late: localRows.filter((r) => r.status === "late").length,
            })}
          </Text>
        </Box>
      )}

      {/* Quick mark all */}
      {canMark && !isLocked && localRows.length > 0 && (
        <Box className="flex items-center gap-3 flex-wrap">
          <Text as="span" className="text-sm font-medium">{t("attendance.quickMarkAll")}</Text>
          {Object.entries(ATTENDANCE_STATUS_CFG).map(([key, cfg]) => (
            <button
              key={key}
              className={`text-sm font-semibold cursor-pointer hover:underline ${cfg.cls}`}
              onClick={() => quickMarkAll(key)}
            >
              {tAtt(key)}
            </button>
          ))}
        </Box>
      )}

      {/* Attendance table */}
      {!selectedId ? (
        <Card className="p-12 text-center">
          <CalendarCheck className="h-10 w-10 mx-auto text-muted-foreground/25 mb-3" />
          <Text as="p" className="text-sm text-muted-foreground">{t("attendance.selectToMark")}</Text>
        </Card>
      ) : loadingAtt ? (
        <Box className="space-y-2">{[...Array(4)].map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}</Box>
      ) : localRows.length === 0 ? (
        <Card className="p-12 text-center">
          <Users className="h-10 w-10 mx-auto text-muted-foreground/25 mb-3" />
          <Text as="p" className="text-sm text-muted-foreground">{t("attendance.noLearners")}</Text>
        </Card>
      ) : (
        <Card className="overflow-x-auto">
          {/* Table header */}
          <Box className="grid min-w-[52rem] grid-cols-[40px_1fr_130px_160px_110px_1fr_120px] gap-0 px-5 py-2.5 border-b bg-muted/30">
            {["#", t("attendance.colLearner"), t("attendance.colDepartment"), t("attendance.colStatus"), t("attendance.colJoinTime"), t("attendance.colNotes"), t("attendance.colMarkedBy")].map((h, i) => (
              <Text key={i} as="span" className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{h}</Text>
            ))}
          </Box>

          {localRows.map((row, idx) => {
            const rec = records.find((r) => r.user_id === row.user_id) || {};
            const statusCfgItem = ATTENDANCE_STATUS_CFG[row.status] || null;

            return (
              <Box
                key={row.user_id}
                className="grid min-w-[52rem] grid-cols-[40px_1fr_130px_160px_110px_1fr_120px] gap-0 items-center px-5 py-3 border-b last:border-b-0 hover:bg-muted/10"
              >
                <Text as="span" className="text-sm text-muted-foreground">{idx + 1}</Text>

                {/* Learner */}
                <Box className="flex items-center gap-2.5 min-w-0">
                  <Avatar className="h-8 w-8 shrink-0">
                    <AvatarFallback className={`text-xs font-bold text-white ${avatarColor(row.user_id)}`}>
                      {avatarInitials(rec.first_name, rec.last_name)}
                    </AvatarFallback>
                  </Avatar>
                  <Box className="min-w-0">
                    <Text as="p" className="text-sm font-semibold leading-none truncate">{rec.first_name} {rec.last_name}</Text>
                    <Text as="p" className="text-[11px] text-muted-foreground truncate">{rec.email}</Text>
                  </Box>
                </Box>

                <Text as="span" className="text-sm text-muted-foreground">{rec.department || "—"}</Text>

                {/* Status select */}
                <Select value={row.status || ""} onValueChange={(v) => updateRow(row.user_id, "status", v)} disabled={isLocked || !canMark}>
                  <SelectTrigger className={cn("h-8 text-xs w-[140px]", statusCfgItem ? statusCfgItem.triggerCls : "")}>
                    <SelectValue placeholder={t("attendance.select")}>
                      {row.status && statusCfgItem ? tAtt(row.status) : t("attendance.select")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="">{t("attendance.select")}</SelectItem>
                    {Object.keys(ATTENDANCE_STATUS_CFG).map((k) => (
                      <SelectItem key={k} value={k}>{tAtt(k)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Join time */}
                <Input
                  type="time"
                  value={row.join_time}
                  onChange={(e) => updateRow(row.user_id, "join_time", e.target.value)}
                  className="h-8 text-xs w-[95px]"
                  disabled={isLocked || !canMark}
                  placeholder="HH:MM"
                />

                {/* Notes */}
                <Input
                  value={row.notes}
                  onChange={(e) => updateRow(row.user_id, "notes", e.target.value)}
                  className="h-8 text-xs"
                  disabled={isLocked || !canMark}
                  placeholder={t("attendance.notesPlaceholder")}
                />

                {/* Marked by, and the overall status across every date */}
                <Box className="min-w-0">
                  <Text as="span" className="block text-xs text-muted-foreground">
                    {rec.marker_name || "—"}
                  </Text>
                  {dates.length > 1 && (
                    <Text as="span" className="block text-[10.5px] text-text-3">
                      {t("attendance.overall", { status: ATTENDANCE_STATUS_CFG[rec.status] ? tAtt(rec.status) : t("common.notMarked") })}
                    </Text>
                  )}
                  {(() => {
                    const day = (rec.days || []).find((x) => x.session_date_id === dateId);
                    return day?.batch_name ? <Text as="span" className="block text-[10.5px] text-text-3">{day.batch_name}</Text> : null;
                  })()}
                </Box>
              </Box>
            );
          })}
        </Card>
      )}

      {/* Footer buttons */}
      {canMark && !isLocked && localRows.length > 0 && (
        <Box className="flex items-center justify-end gap-3">
          <Button variant="outline" className="gap-2" onClick={() => handleSave(false)} disabled={saving}>
            <Save className="h-4 w-4" />{saving ? t("common.saving") : t("attendance.saveDraft")}
          </Button>
          <Button className="bg-navy hover:bg-navy-soft text-paper gap-2" onClick={() => handleSave(true)} disabled={saving}>
            <CheckCircle2 className="h-4 w-4" />{saving ? t("attendance.locking") : t("attendance.saveLock")}
          </Button>
        </Box>
      )}

      {/* Every learner's feedback on this session (0074) */}
      {selectedSession && <SessionFeedbackPanel sessionId={selectedSession.id} />}

      {/* Certificates issued on completion, with notification and email status (§10.66) */}
      {selectedSession && <SessionCertificatesPanel sessionId={selectedSession.id} />}
    </Box>
  );
}

/* ══════════════════════════════════════════
   ATTENDANCE REPORTS TAB
══════════════════════════════════════════ */

function AttendanceReportsTab({ sessions }) {
  const t = useTranslations("adminSessions");
  const tTypes = useTranslations("sessions.types");
  const tStatus = useTranslations("sessions.status");
  const { shortDate } = useSessionFormat();
  /**
   * Reads the counts the sessions endpoint already returns — `roster_count`,
   * `attendance_marked_count` and `credited_count` — rather than fetching each
   * session's full attendance record.
   *
   * This replaces two bugs that made a trainer's saved attendance look like it
   * had never happened:
   *
   *  1. It gated every figure on `is_locked`, so attendance that had been saved
   *     but not LOCKED counted as zero and the session read "Not yet held — no
   *     attendance data". Nothing in the trainer portal locks, and an admin who
   *     saves without ticking lock hit the same thing.
   *  2. It counted only `status === "present"`. `late` and `partial` also credit
   *     the learner with the training, its hours and its completion
   *     (`CREDITING_STATUSES` on the server), so the report disagreed with both
   *     the sessions list and the learner's own record.
   *
   * It also removes an N+1: the old version issued one request per session from
   * the browser, so ten sessions meant ten round trips for numbers already
   * present in the list response.
   */
  const rows = sessions.map((s) => {
    const roster = Number(s.roster_count || 0);
    const marked = Number(s.attendance_marked_count || 0);
    const credited = Number(s.credited_count || 0);
    return {
      session: s,
      roster,
      marked,
      credited,
      // Marked, but with a status that earns nothing — absent or excused.
      notCredited: Math.max(0, marked - credited),
      unmarked: Math.max(0, roster - marked),
      // Null until something has actually been recorded, so "no data yet" and
      // "everyone was absent" stay distinguishable.
      pct: marked > 0 && roster > 0 ? Math.round((credited / roster) * 100) : null,
    };
  });

  const totalRegistered = rows.reduce((sum, r) => sum + r.roster, 0);
  const totalCredited = rows.reduce((sum, r) => sum + r.credited, 0);
  const withData = rows.filter((r) => r.pct !== null);
  const overallPct =
    totalRegistered > 0 ? Math.round((totalCredited / totalRegistered) * 100) : 0;
  const avgPerSession =
    withData.length > 0
      ? Math.round(withData.reduce((sum, r) => sum + r.pct, 0) / withData.length)
      : 0;

  const reportStatCards = [
    { icon: CalendarCheck, value: sessions.length,     label: t("reports.totalSessions"),     circle: "bg-paper-cream" },
    { icon: Users,         value: totalRegistered,     label: t("reports.totalRegistered"),   circle: "bg-paper-cream" },
    { icon: CheckCircle2,  value: `${overallPct}%`,    label: t("reports.overall"), circle: "bg-paper-cream" },
    { icon: BarChart3,     value: `${avgPerSession}%`, label: t("reports.avgPerSession"),    circle: "bg-paper-cream" },
  ];

  return (
    <Box className="space-y-5">
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {reportStatCards.map((s) => (
          <Card key={s.label} className="gap-0 relative overflow-hidden p-4 sm:p-5">
            <Box className="relative z-10 flex items-start gap-3">
              <Box className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-paper-cream">
                <s.icon className="h-5 w-5 text-navy" />
              </Box>
              <Box className="min-w-0">
                <Text as="h2" className="text-xl font-bold leading-tight sm:text-2xl">{s.value}</Text>
                <Text as="p" className="text-sm text-muted-foreground">{s.label}</Text>
              </Box>
            </Box>
            <Box className={`pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full opacity-60 sm:h-24 sm:w-24 ${s.circle}`} />
          </Card>
        ))}
      </Box>

      {/* Breakdown */}
      <Box>
        <Text as="h3" className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground mb-3">
          {t("reports.breakdown")}
        </Text>
        <Box className="space-y-2">
          {rows.map(({ session: s, roster, credited, notCredited, unmarked, marked, pct }) => {
            const typeCfg = TYPE_CFG[s.session_type] || TYPE_CFG.ILT;
            return (
              <Card key={s.id} className="gap-0 border">
                <CardContent className="px-4 py-3">
                  <Box className="flex flex-wrap items-start justify-between gap-4">
                    <Box className="min-w-0 flex-1 basis-[12rem]">
                      <Box className="flex flex-wrap items-center gap-2 mb-1">
                        <Badge className={`text-[10px] font-medium border-0 ${typeCfg.cls}`}>{sessionTypeLabel(s.session_type, tTypes)}</Badge>
                        <Text as="p" className="text-sm font-semibold leading-snug">{s.title}</Text>
                      </Box>
                      {marked > 0 ? (
                        <Box className="space-y-1.5">
                          <Text as="p" className="text-xs text-muted-foreground">
                            {/* "Credited" rather than "Present": late and partial
                                earn the training too, so counting only present
                                would disagree with the learner's own record. */}
                            <Text as="span" className="text-navy font-medium">{t("reports.credited", { n: credited })}</Text>
                            {"  "}
                            <Text as="span" className="text-error font-medium">{t("reports.notCredited", { n: notCredited })}</Text>
                            {"  "}
                            <Text as="span" className="text-muted-foreground">{t("reports.unmarked", { n: unmarked })}</Text>
                            {"  "}
                            {t("reports.totalRegisteredLine", { n: roster })}
                          </Text>
                          <Box className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <Box className="h-full rounded-full bg-navy" style={{ width: `${pct ?? 0}%` }} />
                          </Box>
                        </Box>
                      ) : (
                        <Box className="flex items-center gap-1.5">
                          <CalendarCheck className="h-3.5 w-3.5 text-muted-foreground/40" />
                          <Text as="p" className="text-xs text-muted-foreground">
                            {t("reports.noneRecorded")}
                          </Text>
                        </Box>
                      )}
                    </Box>
                    <Box className="ml-auto shrink-0 text-right">
                      <Text as="p" className="text-xs text-muted-foreground">{shortDate(s.date) || "—"}</Text>
                      <Text
                        as="p"
                        className={pct !== null ? "text-base font-extrabold text-navy" : "text-base font-bold text-muted-foreground"}
                      >
                        {pct !== null ? `${pct}%` : "—"}
                      </Text>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
}

/* ══════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════ */

export function AdminSessionsContent() {
  const t = useTranslations("adminSessions");
  const tStatus = useTranslations("sessions.status");
  const tTypes = useTranslations("sessions.types");
  // Set when the admin arrived from a training card in the Content Library.
  // Landing on an unfiltered list of every session would make them hunt for
  // the one they just clicked.
  const focusSessionId = useSearchParams().get("session");
  const { user } = useAuth();
  const { can } = usePermissions();
  const canListPeople = can("view_employees");

  /** "sessions" | "attendance" | "reports" — a place the page goes, reached
   *  from a card, not a tab the page always wears. */
  const [view, setView] = useState("sessions");
  const [attendanceSessionId, setAttendanceSessionId] = useState("");
  const [sessions,    setSessions]    = useState(null);
  const [courses,     setCourses]     = useState([]);
  const [trainers,    setTrainers]    = useState([]);
  const [deptOptions, setDeptOptions] = useState([]);
  const [error,       setError]       = useState(null);

  // Create/Edit dialog state
  const [dialogOpen,  setDialogOpen]  = useState(false);
  const [editTarget,  setEditTarget]  = useState(null);
  const [form,        setForm]        = useState(EMPTY_FORM);
  const [saving,      setSaving]      = useState(false);
  const [formError,   setFormError]   = useState(null);
  const [deleteTarget,setDeleteTarget]= useState(null);
  const [deleting,    setDeleting]    = useState(false);
  /**
   * The cover picture, kept OUT of `form` on purpose: `handleSave` spreads
   * `form` straight into the request body, and a `thumbnail_url` key present
   * on every save is exactly what would overwrite the picture on an edit that
   * never touched it. These two say what the admin actually did — picked a new
   * file, or asked to remove the existing one.
   */
  const [thumbnailFile,    setThumbnailFile]    = useState(null);
  const [thumbnailCleared, setThumbnailCleared] = useState(false);

  /**
   * The batch manager and waitlist open from a card but render up here, beside
   * the other dialogs — so the state lives with the dialog, not with the tab
   * that triggers it. Same shape as `deleteTarget`.
   */
  const [batchTarget,    setBatchTarget]    = useState(null);
  const [waitlistTarget, setWaitlistTarget] = useState(null);

  /**
   * Archived sessions instead of live ones. Held HERE rather than in
   * `SessionsTab`, because `load` is what fetches and the flag changes which
   * set the API returns — a swap, not a client-side filter.
   */
  const [showArchived,  setShowArchived]  = useState(false);
  const [archivedCount, setArchivedCount] = useState(0);

  const load = useCallback(() => {
    if (!user) return;
    Promise.all([
      apiClient(`/api/admin/sessions${showArchived ? "?archived=true" : ""}`),
      apiClient("/api/admin/courses"),
      // Only used for the department list; the call is gated by view_employees.
      canListPeople ? apiClient("/api/admin/employees") : Promise.resolve({ employees: [] }),
      // The organization's trainer accounts. Assigning one is what puts the
      // session in that trainer's portal (`specs/rbac.md` §3.6.1).
      apiClient("/api/admin/sessions/trainers"),
    ])
      .then(([sRes, cRes, eRes, tRes]) => {
        setSessions(sRes.sessions || []);
        setArchivedCount(sRes.archived_count ?? 0);
        setCourses((cRes.courses || []).filter((c) => c.is_active));
        setTrainers(tRes.trainers || []);
        const depts = [...new Set((eRes.employees || []).map((e) => e.department).filter(Boolean))].sort();
        setDeptOptions(depts);
      })
      .catch((e) => setError(e.message));
  }, [user, showArchived, canListPeople]);

  useEffect(() => { load(); }, [load]);

  const allDepts = [
    ...new Set([
      ...deptOptions,
      ...(sessions ?? []).map((s) => s.department).filter(Boolean),
    ]),
  ].sort();

  const openCreate = () => {
    setEditTarget(null);
    setForm(EMPTY_FORM);
    setThumbnailFile(null);
    setThumbnailCleared(false);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (s) => {
    setEditTarget(s);
    setForm({
      title:        s.title        || "",
      session_type: s.session_type || "ILT",
      department:   s.department   || "",
      course_id:    s.course_id ? String(s.course_id) : "",
      capacity:     s.capacity     ?? 20,
      trainer:      s.trainer      || "",
      trainer_user_id: s.trainer_user_id ? String(s.trainer_user_id) : "",
      venue_url:    s.venue_url    || "",
      date:         s.date         || "",
      end_date:     s.end_date     || "",
      start_time:   s.start_time   || "",
      end_time:     s.end_time     || "",
      description:  s.description  || "",
      status:       s.status       || "upcoming",
      enroll_mode:  s.enroll_mode  || "assigned",
      slots:        [],
      // Every scheduled date (0076); edited in the dialog and saved as `dates`.
      dates:        (s.schedule || []).map((d) => d.date),
    });
    setThumbnailFile(null);
    setThumbnailCleared(false);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.title?.trim())      { setFormError(t("form.errTitle"));   return; }
    if (!form.trainer?.trim())    { setFormError(t("form.errTrainer")); return; }
    if (!form.venue_url?.trim())  { setFormError(t("form.errVenue"));   return; }
    if (editTarget ? form.dates.length === 0 : !form.date?.trim()) { setFormError(t("form.errDate")); return; }
    if (!form.start_time?.trim()) { setFormError(t("form.errStart"));   return; }
    if (!form.end_time?.trim())   { setFormError(t("form.errEnd"));     return; }
    if (!editTarget && form.end_date && form.end_date < form.date) { setFormError(t("form.errEndBeforeStart")); return; }
    if (!editTarget && form.slots.some((x) => !x.start_time || !x.end_time)) { setFormError(t("form.errSlots")); return; }

    setSaving(true); setFormError(null);

    /**
     * The image is uploaded first because the session has to be able to
     * reference it, and rolled back if the save then fails — the same ordering
     * the course dialog uses. `thumbnail_url` is sent ONLY when the admin
     * changed it, so editing a venue leaves the picture where it was.
     */
    let uploadedUrl = null;
    try {
      if (thumbnailFile) {
        const uploaded = await uploadCourseThumbnail({ file: thumbnailFile });
        uploadedUrl = uploaded.url;
      }
      const { slots: extraSlots, dates: pickedDates, slot1_label: slot1Label, ...rest } = form;
      const body = { ...rest, end_date: form.end_date && form.end_date !== form.date ? form.end_date : null, trainer_user_id: form.trainer_user_id ? Number(form.trainer_user_id) : null, capacity: Number(form.capacity) || 20, course_id: form.course_id || null, department: form.department || null };
      if (editTarget) {
        // The dates the admin left in the editor. The server pairs a removed
        // and an added date as a move (postponed or preponed) and tells people.
        const dates = [...new Set(pickedDates)].sort();
        body.dates = dates;
        body.date = dates[0];
        body.end_date = dates.length > 1 ? dates[dates.length - 1] : null;
      } else if (extraSlots.length > 0) {
        // Several time slots: the first is the Start/End time above. Each slot
        // becomes a batch on every date.
        body.slots = [
          { label: slot1Label?.trim() || null, start_time: form.start_time, end_time: form.end_time, capacity: null },
          ...extraSlots.map((x) => ({ label: x.label?.trim() || null, start_time: x.start_time, end_time: x.end_time, capacity: x.capacity ? Number(x.capacity) : null })),
        ];
      }
      if (uploadedUrl) body.thumbnail_url = uploadedUrl;
      else if (thumbnailCleared) body.thumbnail_url = null;

      if (editTarget) {
        await apiClient(`/api/admin/sessions/${editTarget.id}`, { method: "PUT", body });
      } else {
        await apiClient("/api/admin/sessions", { method: "POST", body });
      }
      // Reloading rather than merging the response in: the row carries derived
      // fields the write does not return (the attendance tally), and a merge
      // left them undefined, which the stat cards and percentages read.
      load();
      setDialogOpen(false);
    } catch (e) {
      if (uploadedUrl) await discardCourseThumbnail({ url: uploadedUrl });
      setFormError(e.message);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiClient(`/api/admin/sessions/${deleteTarget.id}`, { method: "DELETE" });
      setSessions((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (e) { setError(e.message); } finally { setDeleting(false); }
  };

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e?.target ? e.target.value : e }));

  const onMarkAttendance = (sessionId) => {
    setAttendanceSessionId(sessionId);
    setView("attendance");
  };

  if (error) return (
    <Card className="p-8 text-center">
      <Text as="p" className="text-error text-sm">{error}</Text>
      <Button size="sm" variant="outline" className="mt-3" onClick={load}>{t("common.retry")}</Button>
    </Card>
  );
  if (!sessions) return <LoadingSkeleton />;

  return (
    <Box className="space-y-5">

      {/* ── No tab bar: the sessions grid IS the page.
              Attendance and reports are reached FROM a session — marking
              attendance is something you do to one sitting, not a mode the
              whole page sits in — and each shows a back link to return. The
              three-tab bar made the grid one of three equals and buried the
              thing every visit starts with. ── */}
      {view !== "sessions" && (
        <button
          type="button"
          onClick={() => setView("sessions")}
          className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-text-3 transition-colors hover:text-accent-blue"
        >
          <ArrowLeft className="size-3.5 rtl:-scale-x-100" />
          {t("form.backToSessions")}
        </button>
      )}

      {view === "sessions" && (
        <SessionsTab
          sessions={sessions}
          courses={courses}
          allDepts={allDepts}
          openCreate={openCreate}
          openEdit={openEdit}
          load={load}
          setDeleteTarget={setDeleteTarget}
          onMarkAttendance={onMarkAttendance}
          focusSessionId={focusSessionId}
          showArchived={showArchived}
          setShowArchived={setShowArchived}
          archivedCount={archivedCount}
          onViewReports={() => setView("reports")}
          setBatchTarget={setBatchTarget}
          setWaitlistTarget={setWaitlistTarget}
        />
      )}

      {view === "attendance" && (
        <MarkAttendanceTab
          sessions={sessions}
          initialSessionId={attendanceSessionId}
        />
      )}

      {view === "reports" && (
        <AttendanceReportsTab
          sessions={sessions}
        />
      )}

      {batchTarget && (
        <BatchesDialog
          session={sessions?.find((x) => x.id === batchTarget.id) ?? batchTarget}
          onClose={() => setBatchTarget(null)}
          onChanged={load}
        />
      )}

      {waitlistTarget && (
        <WaitlistDialog
          session={sessions?.find((x) => x.id === waitlistTarget.id) ?? waitlistTarget}
          onClose={() => setWaitlistTarget(null)}
          onChanged={load}
        />
      )}

      {/* ── Create / Edit Dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editTarget ? t("form.editTitle") : t("form.createTitle")}</DialogTitle>
          </DialogHeader>

          <Box className="space-y-5 py-2">
            <Box className="space-y-2">
              <Label className="text-sm font-medium">{t("form.sessionTitle")} <Text as="span" className="text-error">*</Text></Label>
              <Input placeholder={t("form.titlePlaceholder")} value={form.title} onChange={set("title")} className="h-10" />
            </Box>

            <Box className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Box className="space-y-2">
                <Label className="text-sm font-medium">{t("form.sessionType")}</Label>
                <Box className="flex flex-wrap gap-2">
                  {["ILT", "Virtual", "Webinar"].map((type) => (
                    <Button key={type} type="button" variant="outline" size="sm"
                      className={cn("flex-1 min-w-[6.5rem] h-10 px-2 text-xs font-medium transition-colors", form.session_type === type
                        ? "bg-paper-cream border-navy/20 text-navy"
                        : "bg-white text-muted-foreground")}
                      onClick={() => setForm((p) => ({ ...p, session_type: type }))}>
                      {type === "ILT" ? <MapPin className="h-3.5 w-3.5 me-1" /> : <Video className="h-3.5 w-3.5 me-1" />}
                      {sessionTypeLabel(type, tTypes)}
                    </Button>
                  ))}
                </Box>
              </Box>
              <Box className="space-y-2">
                <Label className="text-sm font-medium">{t("form.department")}</Label>
                <Select value={form.department || "all"} onValueChange={(v) => setForm((p) => ({ ...p, department: v === "all" ? "" : v }))}>
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder={t("common.allDepartments")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("common.allDepartments")}</SelectItem>
                    {allDepts.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Box>
            </Box>

            <Box className="space-y-2">
              <Label className="text-sm font-medium">{t("form.linkedCourse")}</Label>
              <Select value={form.course_id || "none"} onValueChange={(v) => setForm((p) => ({ ...p, course_id: v === "none" ? "" : v }))}>
                <SelectTrigger className="h-10">
                  <SelectValue placeholder={t("form.standalone")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("form.standalone")}</SelectItem>
                  {/* Session trainings are generated from sessions, so they are
                      not catalog courses a session can be linked to. */}
                  {courses.filter((c) => !c.session_id).map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Box>

            <Box className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Box className="space-y-2">
                <Label className="text-sm font-medium">{t("form.trainerFacilitator")} <Text as="span" className="text-error">*</Text></Label>
                {/* A picker, with free text still available.
                    Choosing a trainer account is what puts this session in that
                    trainer's portal — it sets `trainer_user_id`, and the server
                    then DERIVES the display name from that account so the two
                    cannot disagree (`specs/rbac.md` §3.6.1).
                    "Someone else" keeps the original behaviour, which an
                    external facilitator needs and which is the only option for
                    an organization that has no trainer accounts yet. */}
                {trainers.length === 0 ? (
                  /* A new session REQUIRES a trainer account, so an org with
                     none cannot create one — and the form says where to fix
                     that rather than leaving the admin at a dead end. Linking
                     an account is what puts the session in the trainer's
                     portal, which is where attendance is marked. */
                  <Box className="border border-dashed border-line-strong bg-surface-2 px-3 py-2.5">
                    <Text as="p" className="text-[11.5px] font-semibold text-ink">
                      {t("form.noTrainers")}
                    </Text>
                    <Text as="p" className="mt-0.5 text-[11px] text-muted-foreground">
                      {t("form.noTrainersBody")}
                    </Text>
                    <Link
                      href="/admin/users"
                      className="mt-1.5 inline-block text-[11.5px] font-semibold text-accent-blue underline-offset-2 hover:underline"
                    >
                      {t("form.addTrainerLink")}
                    </Link>
                  </Box>
                ) : (
                  <Select
                    value={form.trainer_user_id ? String(form.trainer_user_id) : "none"}
                    onValueChange={(v) => {
                      if (v === "none") {
                        setForm((f) => ({ ...f, trainer_user_id: "" }));
                        return;
                      }
                      const picked = trainers.find((tr) => String(tr.id) === v);
                      setForm((f) => ({
                        ...f,
                        trainer_user_id: v,
                        trainer: picked ? picked.name : f.trainer,
                      }));
                    }}
                  >
                    <SelectTrigger className="h-10 w-full text-sm bg-white">
                      <SelectValue>
                        {form.trainer_user_id
                          ? trainers.find((tr) => String(tr.id) === String(form.trainer_user_id))?.name
                            ?? t("form.trainerAccount")
                          : editTarget
                            ? t("form.someoneElse")
                            : t("form.selectTrainer")}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {trainers.map((tr) => (
                        <SelectItem key={tr.id} value={String(tr.id)}>{tr.name}</SelectItem>
                      ))}
                      {/* Only offered while editing a session that already
                          has no linked account. A NEW session must name one. */}
                      {editTarget && (
                        <SelectItem value="none">{t("form.someoneElse")}</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                )}
                {/* Free text survives ONLY for sessions that already have it.
                    A new session must name an account, so typing a name into
                    a box the API will refuse would be a control that lies. */}
                {editTarget && !form.trainer_user_id && (
                  <>
                    <Input
                      placeholder={t("form.fullName")}
                      value={form.trainer}
                      onChange={set("trainer")}
                      className="h-10"
                    />
                    <Text as="p" className="text-[11px] text-warning">
                      {t("form.predates")}
                    </Text>
                  </>
                )}
                {form.trainer_user_id && (
                  <Text as="p" className="text-[11px] text-muted-foreground">
                    {t("form.trainerSees")}
                  </Text>
                )}
              </Box>
              <Box className="space-y-2">
                <Label className="text-sm font-medium">{t("form.capacity")}</Label>
                <Input type="number" min={1} max={500} value={form.capacity} onChange={set("capacity")} className="h-10" />
              </Box>
            </Box>

            {/* Self-enrolment sits directly under Capacity on purpose: the two
                only mean something together. Opening a session to everyone
                without knowing how many seats it has is how a waitlist takes
                the whole organization. */}
            <Box className="border border-line bg-surface-2">
              <Box className="flex items-center justify-between px-3 py-2.5">
                <Box>
                  <Text as="p" className="text-[13px] font-semibold text-ink">
                    {t("form.selfEnrol")}
                  </Text>
                  <Text as="p" className="text-[11px] text-text-3">
                    {t("form.selfEnrolHelp")}
                  </Text>
                </Box>
                <Switch
                  checked={form.enroll_mode === "self"}
                  onCheckedChange={(v) =>
                    setForm((p) => ({ ...p, enroll_mode: v ? "self" : "assigned" }))
                  }
                />
              </Box>
              {form.enroll_mode === "self" && (
                <Box className="border-t border-line px-3 py-2">
                  <Text as="p" className="text-[11px] text-text-2">
                    {t("form.selfEnrolNotice", { capacity: form.capacity || 0 })}
                  </Text>
                </Box>
              )}
            </Box>

            <Box className="space-y-2">
              <Label className="text-sm font-medium">{t("form.venue")} <Text as="span" className="text-error">*</Text></Label>
              <Input placeholder={t("form.venuePlaceholder")} value={form.venue_url} onChange={set("venue_url")} className="h-10" />
            </Box>

            {editTarget ? (
              <SessionScheduleEditor
                saved={editTarget.schedule || []}
                value={form.dates}
                onChange={(dates) => setForm((p) => ({ ...p, dates }))}
                disabled={saving || editTarget.status === "completed" || editTarget.status === "cancelled"}
              />
            ) : (
              <Box className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Box className="space-y-2">
                  <Label htmlFor="session-start-date" className="text-sm font-medium">{t("form.startDate")} <Text as="span" className="text-error">*</Text></Label>
                  <Input id="session-start-date" type="date" value={form.date} onChange={set("date")} className="h-10" />
                </Box>
                <Box className="space-y-2">
                  <Label htmlFor="session-end-date" className="text-sm font-medium">{t("form.endDate")} <Text as="span" className="text-text-3">{t("form.multiDay")}</Text></Label>
                  <Input id="session-end-date" type="date" value={form.end_date} min={form.date || undefined} onChange={set("end_date")} className="h-10" />
                </Box>
              </Box>
            )}

            <Box className="space-y-2">
              <Box className="grid grid-cols-1 sm:grid-cols-[1fr_1fr] gap-4">
                <Box className="space-y-2">
                  <Label htmlFor="session-start-time" className="text-sm font-medium">{t("form.startTime")} <Text as="span" className="text-error">*</Text></Label>
                  <Input id="session-start-time" type="time" value={form.start_time} onChange={set("start_time")} className="h-10" />
                </Box>
                <Box className="space-y-2">
                  <Label htmlFor="session-end-time" className="text-sm font-medium">{t("form.endTime")} <Text as="span" className="text-error">*</Text></Label>
                  <Input id="session-end-time" type="time" value={form.end_time} onChange={set("end_time")} className="h-10" />
                </Box>
              </Box>
              {!editTarget && form.slots.length > 0 && (
                <Input
                  aria-label={t("form.slot1Aria")}
                  placeholder={t("form.slot1Placeholder")}
                  value={form.slot1_label || ""}
                  maxLength={80}
                  onChange={set("slot1_label")}
                  className="h-9 text-xs"
                />
              )}
            </Box>

            {!editTarget && (
              <Box className="space-y-2" data-testid="time-slots">
                {form.slots.map((slot, i) => (
                  <Box key={i} className="grid grid-cols-2 gap-2 rounded-md border border-line bg-surface-2 p-2.5 sm:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto]">
                    <Input aria-label={t("form.slotLabelAria", { n: i + 2 })} placeholder={t("batches.labelPlaceholder")} maxLength={80} value={slot.label}
                      onChange={(e) => setForm((p) => ({ ...p, slots: p.slots.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) }))} className="h-9 text-xs" />
                    <Input aria-label={t("form.slotStartAria", { n: i + 2 })} type="time" value={slot.start_time}
                      onChange={(e) => setForm((p) => ({ ...p, slots: p.slots.map((x, j) => (j === i ? { ...x, start_time: e.target.value } : x)) }))} className="h-9 text-xs" />
                    <Input aria-label={t("form.slotEndAria", { n: i + 2 })} type="time" value={slot.end_time}
                      onChange={(e) => setForm((p) => ({ ...p, slots: p.slots.map((x, j) => (j === i ? { ...x, end_time: e.target.value } : x)) }))} className="h-9 text-xs" />
                    <Input aria-label={t("form.slotCapacityAria", { n: i + 2 })} type="number" min={1} placeholder={t("batches.capacityPlaceholder", { count: form.capacity || 20 })} value={slot.capacity}
                      onChange={(e) => setForm((p) => ({ ...p, slots: p.slots.map((x, j) => (j === i ? { ...x, capacity: e.target.value } : x)) }))} className="h-9 text-xs" />
                    <Button type="button" variant="outline" size="sm" className="h-9"
                      aria-label={t("form.removeSlotAria", { n: i + 2 })} title={t("form.removeSlotTitle")}
                      onClick={() => setForm((p) => ({ ...p, slots: p.slots.filter((_, j) => j !== i) }))}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </Box>
                ))}
                <Button type="button" variant="outline" size="sm" className="h-8 text-xs"
                  onClick={() => setForm((p) => ({ ...p, slots: [...p.slots, { label: "", start_time: "", end_time: "", capacity: "" }] }))}>
                  {t("form.addSlot")}
                </Button>
              </Box>
            )}
            <Text as="p" className="-mt-2 text-[11px] text-text-3" data-testid="schedule-summary">
              {editTarget
                ? t("form.summaryEdit")
                : (() => {
                    const days = datesInRange(form.date, form.end_date).length;
                    const slots = 1 + form.slots.length;
                    return days
                      ? (slots > 1
                        ? t("form.runsOnSlots", { days, slots, batches: days * slots })
                        : t("form.runsOn", { days }))
                      : t("form.pickStart");
                  })()}
            </Text>

            <Box className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Box className="space-y-2">
                <Label className="text-sm font-medium">{t("form.status")}</Label>
                <Select value={form.status} onValueChange={set("status")}>
                  <SelectTrigger className="h-10"><SelectValue>{tStatus(form.status === "in_progress" ? "inProgress" : form.status)}</SelectValue></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="upcoming">{tStatus("upcoming")}</SelectItem>
                    <SelectItem value="completed">{tStatus("completed")}</SelectItem>
                    <SelectItem value="cancelled">{tStatus("cancelled")}</SelectItem>
                  </SelectContent>
                </Select>
              </Box>
            </Box>

            <ThumbnailField
              value={thumbnailCleared ? null : editTarget?.thumbnail_url || null}
              file={thumbnailFile}
              onSelect={(f) => { setThumbnailFile(f); setThumbnailCleared(false); }}
              onClear={() => {
                // Clearing a pending file goes back to the stored picture;
                // clearing again removes that too.
                if (thumbnailFile) setThumbnailFile(null);
                else setThumbnailCleared(true);
              }}
              disabled={saving}
            />

            <DescriptionField
              placeholder={t("form.descriptionPlaceholder")}
              value={form.description}
              onChange={set("description")}
            />

            {formError && (
              <Box className="bg-error/10 border border-error/30 rounded-lg px-3 py-2">
                <Text as="p" className="text-sm text-error">{formError}</Text>
              </Box>
            )}
          </Box>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>{t("common.cancel")}</Button>
            {/* A NEW session needs a trainer account; the API returns 422
                without one, so the button disables and its title says why
                rather than letting the admin fill the form and be refused
                (§10.3.1.2). Editing is unaffected — a legacy session with a
                typed name stays editable. */}
            <Button
              onClick={handleSave}
              disabled={saving || (!editTarget && !form.trainer_user_id)}
              title={
                !editTarget && !form.trainer_user_id
                  ? trainers.length === 0
                    ? t("form.noTrainersTitle")
                    : t("form.pickTrainerTitle")
                  : undefined
              }
              className="bg-navy hover:bg-navy-soft text-paper"
            >
              {saving ? t("common.saving") : editTarget ? t("form.saveChanges") : t("form.createSession")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirmation ── */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("form.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.rich("form.deleteBody", { title: deleteTarget?.title ?? "", b: (chunks) => <strong>{chunks}</strong> })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-error hover:bg-error text-white">
              {deleting ? t("common.deleting") : t("form.deleteTitle")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </Box>
  );
}
