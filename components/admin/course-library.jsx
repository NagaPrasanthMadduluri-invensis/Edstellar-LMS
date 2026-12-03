"use client";

import { useAppFormatter } from "@/lib/use-app-formatter";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Archive, ArchiveRestore, Ban, BookOpen, CheckCircle2, ClipboardList,
  Clock, Layers, Pencil, Plus, Search, TrendingUp, Trash2, Users, Percent,
  AlertTriangle, CalendarDays, Eye,
} from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { CourseArt } from "@/components/shared/course-art";
import { DescriptionField } from "@/components/shared/description-field";
import { ThumbnailField } from "@/components/admin/thumbnail-field";
import { fetchSurveyOptions } from "@/services/api/surveys-api";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import {
  bulkCourseAction, createCourse, deleteCourse, discardCourseThumbnail,
  fetchAdminCourses, fetchAssignments, updateCourse, uploadCourseThumbnail,
} from "@/services/api/admin/admin-api";
import {
  COMPLIANCE_CATEGORY, COURSE_CATEGORIES, RENEWAL_MONTHS,
  categoryColor, categoryKey, categoryTint, isMandatory,
} from "@/lib/course-taxonomy";
import { BRAND, progressFill } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { previewEntryPath } from "@/lib/course-preview";

const EMPTY_FORM = {
  name: "", description: "", is_active: false,
  category: "", is_mandatory: false, expiry_months: "", tags: "",
  feedback_enabled: true, feedback_template_id: "", self_enrol: false,
};

function formatDuration(minutes, t) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return t("duration.hm", { h, m });
  if (h) return t("duration.h", { h });
  return t("duration.min", { m });
}

function formatDate(iso, format) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return format.dateTime(d, { day: "numeric", month: "short", year: "numeric" });
}

/** The category as the reader's language says it; an unknown one is shown as sent. */
function useCategoryLabel() {
  const t = useTranslations("courses.categories");
  return (category) => {
    const key = categoryKey(category);
    return key ? t(key) : category;
  };
}

/** A square icon button in the card's action strip. */
function CardAction({ icon: Icon, label, onClick, danger = false, disabled = false, tone }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => { event.stopPropagation(); onClick?.(); }}
      className={cn(
        "flex flex-1 items-center justify-center gap-1.5 border-r border-line py-2",
        "text-[11.5px] font-semibold transition-colors duration-150 last:border-r-0",
        disabled
          ? "cursor-not-allowed bg-surface-2 text-text-3/50"
          : danger
            // Filled on hover, not tinted: these sit in a row of five and a
            // 10% wash was hard to tell from the one beside it.
            ? "cursor-pointer text-text-2 hover:bg-danger hover:text-white"
            : "cursor-pointer text-text-2 hover:bg-accent-blue hover:text-white",
        tone,
      )}
    >
      <Icon className="size-3.5" />
    </button>
  );
}

/** One filled pill. Category carries its own colour; the rest are neutral. */
function Pill({ children, bg, fg }) {
  return (
    <Text
      as="span"
      className="shrink-0 whitespace-nowrap px-2 py-0.5 text-[10px] font-bold"
      style={{ background: bg, color: fg }}
    >
      {children}
    </Text>
  );
}

function LibrarySkeleton() {
  return (
    <Box className="space-y-4">
      <Skeleton className="h-[86px] w-full" />
      <Skeleton className="h-11 w-full" />
      <Box className="grid gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[300px]" />)}
      </Box>
    </Box>
  );
}

export function CourseLibrary() {
  const t = useTranslations("adminLibrary");
  const categoryLabel = useCategoryLabel();
  const { user } = useAuth();
  const { can } = usePermissions();
  const canManage = can("manage_courses");
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [showArchived, setShowArchived] = useState(false);

  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [selected, setSelected] = useState(new Set());

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const [confirmDelete, setConfirmDelete] = useState(null);
  const [roster, setRoster] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setData(await fetchAdminCourses({ archived: showArchived }));
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [user, showArchived]);

  useEffect(() => { load(); }, [load]);
  // A selection made in the active library means nothing in the archive, and
  // acting on it there would apply an action to ids the view no longer shows.
  useEffect(() => { setSelected(new Set()); }, [showArchived]);

  const courses = data?.courses ?? [];
  const stats = data?.stats;

  const categories = useMemo(
    () => [...new Set(courses.map((c) => c.category).filter(Boolean))].sort(),
    [courses],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = courses.filter((c) => {
      // Title, category and tags — the three things the search box promises.
      const haystack = `${c.name} ${c.category ?? ""} ${c.tags ?? ""} ${c.description ?? ""}`.toLowerCase();
      const matchSearch = !q || haystack.includes(q);
      const matchCategory = filterCategory === "all" || c.category === filterCategory;
      const matchStatus =
        filterStatus === "all"
        || (filterStatus === "published" && c.is_active)
        || (filterStatus === "draft" && !c.is_active);
      return matchSearch && matchCategory && matchStatus;
    });
    if (sortOrder === "newest") rows = [...rows].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (sortOrder === "alpha") rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
    if (sortOrder === "enrolled") rows = [...rows].sort((a, b) => b.enrollments_count - a.enrollments_count);
    return rows;
  }, [courses, search, filterCategory, filterStatus, sortOrder]);

  const allSelected = filtered.length > 0 && filtered.every((c) => selected.has(c.id));

  const toggleOne = (id) => setSelected((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  async function runBulk(action) {
    setBusy(true);
    try {
      await bulkCourseAction({ action, courseIds: [...selected] });
      setSelected(new Set());
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  /** Single-card actions reuse the bulk endpoint — one code path, one result. */
  async function runOne(action, id) {
    setBusy(true);
    try {
      await bulkCourseAction({ action, courseIds: [id] });
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setThumbnailFile(null);
    setFormError(null);
    setDialogOpen(true);
  }

  /**
   * `?edit=<id>` opens that course's editor as soon as the list has loaded.
   *
   * The course detail page's "Edit course" button navigates here rather than
   * carrying a second copy of this form. One editor means the category,
   * compliance and expiry rules cannot come to differ between two screens —
   * and the URL is the only way to say "open it" across a navigation.
   */
  useEffect(() => {
    const wanted = searchParams.get("edit");
    if (!wanted || !data?.courses) return;
    const course = findCourseByRef(data.courses, wanted);
    if (course && canManage) openEdit(course);
    // Consume the intent, so a refresh or a Back does not reopen the dialog.
    router.replace("/admin/courses", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, searchParams]);

  function openEdit(course) {
    setEditing(course);
    setForm({
      name: course.name ?? "",
      description: course.description ?? "",
      is_active: Boolean(course.is_active),
      category: course.category ?? "",
      is_mandatory: Boolean(course.is_mandatory),
      expiry_months: course.expiry_months ? String(course.expiry_months) : "",
      tags: course.tags ?? "",
      // The LIST row comes from `SELECT c.*` and carries 1/0; the detail read
      // is shaped and carries true/false. `Number()` accepts both, which
      // matters because `0 !== false` is true and the switch would have shown
      // "on" for every course that had it off — the §10.10 shape seam, seen
      // from the browser's side.
      feedback_enabled:
        course.feedback_enabled === undefined || course.feedback_enabled === null
          ? true
          : Boolean(Number(course.feedback_enabled)),
      // "" is the override being unset — the course follows its category.
      feedback_template_id: course.feedback_template_id
        ? String(course.feedback_template_id)
        : "",
      // Same 1/0-vs-boolean coercion as the flag above: the list row is raw
      // SQL and the detail read is shaped.
      self_enrol: Boolean(Number(course.self_enrol ?? 0)),
    });
    setThumbnailFile(null);
    setFormError(null);
    setDialogOpen(true);
  }

  async function handleSave() {
    if (!form.name.trim()) { setFormError(t("library.form.nameRequired")); return; }
    setSaving(true); setFormError(null);

    // The image must exist before the course can reference it, so it is
    // uploaded first and rolled back if the save then fails — the same
    // ordering the lesson editor uses for a SCORM package.
    let uploadedUrl = null;
    try {
      if (thumbnailFile) {
        uploadedUrl = (await uploadCourseThumbnail({ file: thumbnailFile })).url;
      }
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        is_active: form.is_active,
        category: form.category || null,
        is_mandatory: form.is_mandatory,
        // Only a compliance course carries a cadence; the server drops it
        // otherwise, and sending it anyway would be a value the card never
        // shows and the admin cannot explain.
        expiry_months:
          form.category === COMPLIANCE_CATEGORY && form.expiry_months
            ? Number(form.expiry_months)
            : null,
        tags: form.tags.trim() || null,
        feedback_enabled: form.feedback_enabled,
        // Null clears the override and returns the course to the form its
        // category implies — a working state, not an absence.
        feedback_template_id: form.feedback_template_id
          ? Number(form.feedback_template_id)
          : null,
        self_enrol: form.self_enrol,
        ...(uploadedUrl ? { thumbnail_url: uploadedUrl } : {}),
      };
      if (editing) await updateCourse({ courseId: editing.id, data: payload });
      else await createCourse({ data: payload });
      setDialogOpen(false);
      await load();
    } catch (e) {
      if (uploadedUrl) await discardCourseThumbnail({ url: uploadedUrl });
      setFormError(e.message);
    } finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    setBusy(true);
    try {
      await deleteCourse({ courseId: confirmDelete.id });
      setConfirmDelete(null);
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  if (error && !data) {
    return (
      <Box className="border border-line bg-surface px-4 py-10 text-center">
        <Text as="p" className="text-sm text-danger">{error}</Text>
        <Button size="sm" variant="outline" className="mt-3" onClick={load}>{t("common.retry")}</Button>
      </Box>
    );
  }
  if (!data) return <LibrarySkeleton />;

  const tiles = [
    { id: "total", label: showArchived ? t("library.tiles.archivedCourses") : t("library.tiles.totalCourses"), value: stats.total, hint: t("library.tiles.statusHint", { published: stats.published, draft: stats.draft }), icon: Layers, tone: "tile-accent" },
    { id: "enrolled", label: t("library.tiles.totalEnrolled"), value: stats.enrolled, hint: t("library.tiles.acrossAll"), icon: Users, tone: "tile-accent" },
    { id: "completion", label: t("library.tiles.avgCompletion"), value: `${stats.avg_completion}%`, hint: t("library.tiles.ofEnrolled"), icon: TrendingUp, tone: "tile-success" },
    { id: "score", label: t("library.tiles.avgScore"), value: `${stats.avg_score}%`, hint: t("library.tiles.whereAssessed"), icon: Percent, tone: "tile-success" },
    { id: "mandatory", label: t("library.tiles.mandatory"), value: stats.mandatory, hint: t("library.tiles.inclCompliance"), icon: ClipboardList, tone: "tile-warning" },
    { id: "attention", label: t("library.tiles.needAttention"), value: stats.needs_attention, hint: t("library.tiles.needAttentionHint"), icon: AlertTriangle, tone: stats.needs_attention ? "tile-rust" : "tile-accent" },
  ];

  return (
    <Box className="space-y-4">
      {/* ── KPI tiles ── */}
      <Box className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 xl:grid-cols-6">
        {tiles.map((tile) => (
          <Box key={tile.id} className="bg-surface px-3.5 py-3">
            <Box className={cn("mb-2 flex size-7 items-center justify-center", tile.tone)}>
              <tile.icon className="size-[15px]" />
            </Box>
            <Text as="p" className="text-xl font-bold leading-none text-ink">{tile.value}</Text>
            <Text as="p" className="mt-1 text-[10.5px] font-medium text-text-2">{tile.label}</Text>
            <Text as="p" className="mt-0.5 text-[10px] text-text-3">{tile.hint}</Text>
          </Box>
        ))}
      </Box>

      {/* ── Toolbar ── */}
      <Box className="flex flex-wrap items-center gap-2">
        <Box className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-3" />
          <Input
            placeholder={t("library.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 bg-white pl-9 text-[13px]"
          />
        </Box>
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="h-9 w-[160px] text-[12.5px]"><SelectValue>{filterCategory === "all" ? t("library.allCategories") : categoryLabel(filterCategory)}</SelectValue></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("library.allCategories")}</SelectItem>
            {categories.map((c) => <SelectItem key={c} value={c}>{categoryLabel(c)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="h-9 w-[130px] text-[12.5px]">
            <SelectValue>
              {{ all: t("library.allStatus"), published: t("library.published"), draft: t("library.draft") }[filterStatus]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("library.allStatus")}</SelectItem>
            <SelectItem value="published">{t("library.published")}</SelectItem>
            <SelectItem value="draft">{t("library.draft")}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sortOrder} onValueChange={setSortOrder}>
          <SelectTrigger className="h-9 w-[150px] text-[12.5px]">
            <SelectValue>
              {{ newest: t("library.sortNewest"), alpha: t("library.sortAlpha"), enrolled: t("library.sortEnrolled") }[sortOrder]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">{t("library.sortNewest")}</SelectItem>
            <SelectItem value="alpha">{t("library.sortAlpha")}</SelectItem>
            <SelectItem value="enrolled">{t("library.sortEnrolled")}</SelectItem>
          </SelectContent>
        </Select>

        <Button
          type="button"
          variant="outline"
          onClick={() => setShowArchived((v) => !v)}
          className={cn("h-9 gap-1.5 rounded-none text-[12.5px] font-semibold",
            showArchived && "bg-navy text-accent-soft hover:bg-navy hover:text-accent-soft")}
        >
          <Archive className="size-3.5" />
          {showArchived
            ? t("library.backToActive")
            : data.archived_count
              ? t("library.archivedCount", { count: data.archived_count })
              : t("library.archived")}
        </Button>

        {canManage && (
          <Button
            onClick={openCreate}
            disabled={showArchived}
            title={showArchived ? t("library.addDisabled") : undefined}
            className="h-9 gap-1.5 rounded-none bg-navy px-4 text-[12.5px] font-bold text-accent-soft hover:bg-accent-blue hover:text-white"
          >
            <Plus className="size-3.5" />
            {t("library.addCourse")}
          </Button>
        )}
      </Box>

      {/* ── Bulk action bar ── */}
      {canManage && selected.size > 0 && (
        <Box className="flex flex-wrap items-center gap-2 bg-navy px-4 py-2.5">
          <Text as="span" className="text-[12.5px] font-semibold text-on-navy">
            {t("library.bulk.selected", { count: selected.size })}
          </Text>
          <Box className="flex-1" />
          {!showArchived ? (
            <>
              <BulkButton onClick={() => runBulk("publish")} disabled={busy}>{t("library.bulk.publish")}</BulkButton>
              <BulkButton onClick={() => runBulk("unpublish")} disabled={busy}>{t("library.bulk.unpublish")}</BulkButton>
              <BulkButton onClick={() => runBulk("archive")} disabled={busy}>{t("library.bulk.archive")}</BulkButton>
            </>
          ) : (
            <BulkButton onClick={() => runBulk("restore")} disabled={busy}>{t("library.bulk.restore")}</BulkButton>
          )}
          <BulkButton onClick={() => setSelected(new Set())} disabled={busy} plain>{t("library.bulk.clear")}</BulkButton>
        </Box>
      )}

      {/* ── Select all + count ── */}
      <Box className="flex items-center gap-3">
        {canManage && filtered.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-[12px] text-text-2">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setSelected(allSelected ? new Set() : new Set(filtered.map((c) => c.id)))}
              className="size-3.5 accent-accent-blue"
            />
            {t("library.selectAll")}
          </label>
        )}
        <Text as="span" className="text-[12px] text-text-3">
          {showArchived
            ? t("library.countArchived", { filtered: filtered.length, total: courses.length })
            : t("library.count", { filtered: filtered.length, total: courses.length })}
        </Text>
      </Box>

      {/* ── Card grid ── */}
      {filtered.length === 0 ? (
        <Box className="border border-dashed border-line-strong bg-surface px-6 py-16 text-center">
          <BookOpen className="mx-auto mb-3 size-8 text-text-3" />
          <Text as="p" className="text-[13px] font-semibold text-ink">
            {showArchived ? t("library.empty.titleArchived") : t("library.empty.title")}
          </Text>
          <Text as="p" className="mt-1 text-[12px] text-text-2">
            {showArchived
              ? t("library.empty.hintArchived")
              : t("library.empty.hint")}
          </Text>
        </Box>
      ) : (
        <Box className="grid gap-3 sm:gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filtered.map((course, index) => (
            <CourseCard
              key={course.id}
              course={course}
              // The first row is above the fold on every viewport we support.
              priority={index < 3}
              archived={showArchived}
              selected={selected.has(course.id)}
              busy={busy}
              canManage={canManage}
              onToggleSelect={() => toggleOne(course.id)}
              onOpen={() => router.push(
                course.session_id
                  ? `/admin/sessions?session=${course.session_id}`
                  : `/admin/courses/${course.public_id ?? course.id}`,
              )}
              onPreview={() => router.push(previewEntryPath(course.public_id ?? course.id))}
              onEdit={() => openEdit(course)}
              onPublish={() => runOne(course.is_active ? "unpublish" : "publish", course.id)}
              onArchive={() => runOne(showArchived ? "restore" : "archive", course.id)}
              onDelete={() => setConfirmDelete(course)}
              onOpenRoster={() => setRoster(course)}
            />
          ))}
        </Box>
      )}

      <CourseDialog
        open={canManage && dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        form={form}
        setForm={setForm}
        thumbnailFile={thumbnailFile}
        setThumbnailFile={setThumbnailFile}
        saving={saving}
        error={formError}
        onSave={handleSave}
      />

      <RosterDialog course={roster} onClose={() => setRoster(null)} />

      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("library.confirm.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.rich("library.confirm.body", {
                name: confirmDelete?.name ?? "",
                b: (chunks) => <strong>{chunks}</strong>,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={busy}
              className="bg-danger text-white hover:bg-danger/90"
            >
              {busy ? t("library.confirm.deleting") : t("library.confirm.action")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Box>
  );
}

function BulkButton({ children, onClick, disabled, plain = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "px-3 py-1.5 text-[11.5px] font-semibold text-on-navy transition-colors disabled:opacity-50",
        plain ? "hover:underline" : "border border-white/25 hover:bg-white/10",
      )}
    >
      {children}
    </button>
  );
}

/* ── One course card ─────────────────────────────────────────────────────── */

function CourseCard({
  course, archived, selected, busy, priority = false, canManage = false,
  onToggleSelect, onOpen, onPreview, onEdit, onPublish, onArchive, onDelete, onOpenRoster,
}) {
  const t = useTranslations("adminLibrary");
  const format = useAppFormatter();
  const categoryLabel = useCategoryLabel();
  const colour = categoryColor(course.category);
  const mandatory = course.mandatory ?? isMandatory(course);
  const compliance = course.category === COMPLIANCE_CATEGORY;
  const duration = formatDuration(course.total_duration_minutes, t);
  const enrolled = Number(course.enrollments_count ?? 0);
  const done = Number(course.completed_count ?? 0);
  const inProgress = Number(course.in_progress_count ?? 0);
  const notStarted = Number(course.not_started_count ?? 0);
  const pct = (n) => (enrolled ? (n / enrolled) * 100 : 0);

  // A session's companion training is generated from the session and kept in
  // step with it, so the API refuses edits here (422, §10.7). The actions say
  // so rather than offering something that will be rejected.
  const isSessionTraining = Boolean(course.session_id);

  const statusLabel = archived ? t("library.archived") : course.is_active ? t("library.published") : t("library.draft");
  const statusTint = archived ? "rgba(90,107,130,.12)" : course.is_active ? "rgba(26,94,58,.10)" : "rgba(138,98,0,.10)";
  const statusFg = archived ? "#5A6B82" : course.is_active ? BRAND.success : BRAND.warning;

  return (
    <Box
      className={cn(
        "flex flex-col border border-line bg-surface transition-colors",
        selected && "outline outline-2 -outline-offset-2 outline-accent-blue",
      )}
    >
      {/* ── Artwork, with the select box and the importance ribbon over it ── */}
      <Box className="relative h-[92px] shrink-0 cursor-pointer sm:h-[100px]" onClick={onOpen}>
        <CourseArt
          thumbnailUrl={course.thumbnail_url}
          category={course.category}
          seed={course.public_id ?? course.id}
          alt=""
          scrim="light"
          priority={priority}
          className="h-full w-full"
          sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, (max-width: 1536px) 33vw, 25vw"
        />
        {canManage && (
          <label
            className="absolute left-2 top-2 flex size-[22px] cursor-pointer items-center justify-center border border-line bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              aria-label={t("library.card.selectAria", { name: course.name })}
              className="size-3 accent-accent-blue"
            />
          </label>
        )}
        {mandatory && (
          <Text
            as="span"
            className="absolute right-2 top-2 px-2 py-[3px] text-[9px] font-extrabold uppercase tracking-wider text-white"
            style={{ background: BRAND.danger }}
          >
            {compliance ? t("library.card.compliance") : t("library.card.mandatory")}
          </Text>
        )}
      </Box>

      {/* ── Body ── */}
      <Box className="flex flex-1 flex-col px-3.5 py-2.5">
        <Box className="mb-2 flex flex-wrap items-center gap-1.5">
          {course.category && (
            <Pill bg={categoryTint(course.category)} fg={colour}>{categoryLabel(course.category)}</Pill>
          )}
          <Pill bg="var(--spectra-surface-3)" fg="var(--spectra-text-2)">
            {t("library.card.modules", { count: course.modules_count ?? 0 })}
          </Pill>
          <Pill bg={statusTint} fg={statusFg}>{statusLabel}</Pill>
          {isSessionTraining && (
            <Pill bg="rgba(59,111,212,.10)" fg={BRAND.accent}>{t("library.card.session")}</Pill>
          )}
        </Box>

        <Text
          as="h3"
          className="line-clamp-2 min-h-[2rem] cursor-pointer text-[13px] font-bold leading-snug tracking-tight text-ink hover:text-accent-blue"
          title={course.name}
          onClick={onOpen}
        >
          {course.name}
        </Text>

        <Box className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-text-3">
          <Text as="span" className="inline-flex items-center gap-1">
            <CalendarDays className="size-3" />{formatDate(course.created_at, format)}
          </Text>
          {duration && (
            <Text as="span" className="inline-flex items-center gap-1">
              <Clock className="size-3" />{duration}
            </Text>
          )}
          {compliance && course.expiry_months && (
            <Text as="span" className="font-semibold text-danger">
              {t("library.card.renews", { count: course.expiry_months })}
            </Text>
          )}
        </Box>

        {/* ── Stats ── */}
        <Box className="mt-2.5 flex items-center justify-between border-t border-line pt-2.5">
          {/* Enrolled is a BUTTON — it opens the roster. The other two are
              plain figures, so only this one gets the affordance: an
              underline on hover and a pointer, rather than all three looking
              clickable when two are not. */}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onOpenRoster?.(); }}
            disabled={enrolled === 0}
            title={enrolled === 0 ? t("library.card.nobodyEnrolled") : t("library.card.viewEnrolled", { count: enrolled })}
            className={cn(
              "group flex-1 rounded-none py-0.5 text-center transition-colors",
              enrolled === 0
                ? "cursor-default"
                : "cursor-pointer hover:bg-accent-tint",
            )}
          >
            <Text
              as="span"
              className={cn(
                "block text-sm font-bold leading-none",
                enrolled === 0 ? "text-ink" : "text-accent-blue group-hover:underline",
              )}
            >
              {enrolled}
            </Text>
            <Text as="span" className="mt-1 block font-mono text-[8.5px] font-semibold uppercase tracking-wider text-text-3">
              {t("library.card.enrolled")}
            </Text>
          </button>
          {[
            { id: "complete", value: `${course.completion_pct ?? 0}%`, label: t("library.card.complete") },
            { id: "score", value: `${course.avg_score ?? 0}%`, label: t("library.card.avgScore") },
          ].map((s) => (
            <Box key={s.id} className="flex-1 text-center">
              <Text as="p" className="text-sm font-bold leading-none text-ink">{s.value}</Text>
              <Text as="p" className="mt-1 font-mono text-[8.5px] font-semibold uppercase tracking-wider text-text-3">
                {s.label}
              </Text>
            </Box>
          ))}
        </Box>

        {/* ── Breakdown. Every figure is counted, never estimated. ── */}
        <Box className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[8px] text-text-2">
          <Text as="span" className="inline-flex items-center gap-1.5">
            <Box className="size-2 shrink-0" style={{ background: BRAND.success }} />{t("library.card.completed", { count: done })}
          </Text>
          <Text as="span" className="inline-flex items-center gap-1.5">
            <Box className="size-2 shrink-0" style={{ background: BRAND.accent }} />{t("library.card.inProgress", { count: inProgress })}
          </Text>
          <Text as="span" className="inline-flex items-center gap-1.5">
            <Box className="size-2 shrink-0" style={{ background: BRAND.lineStrong }} />{t("library.card.notStarted", { count: notStarted })}
          </Text>
        </Box>
        <Box className="mt-2 flex h-1.5 w-full overflow-hidden bg-surface-3">
          <Box style={{ width: `${pct(done)}%`, background: BRAND.success }} />
          <Box style={{ width: `${pct(inProgress)}%`, background: BRAND.accent }} />
          <Box style={{ width: `${pct(notStarted)}%`, background: BRAND.lineStrong }} />
        </Box>
      </Box>

      {/* ── Actions ── */}
      <Box className="flex border-t border-line">
        {archived ? (
          <>
            <CardAction icon={Eye} label={t("library.actions.preview")} onClick={onPreview} disabled={busy} />
            {canManage && (
              <>
                <CardAction icon={ArchiveRestore} label={t("library.actions.restore")} onClick={onArchive} disabled={busy} tone="text-success hover:!bg-success hover:!text-white" />
                <CardAction icon={Trash2} label={t("library.actions.deletePermanently")} onClick={onDelete} disabled={busy} danger />
              </>
            )}
          </>
        ) : (
          <>
            <CardAction icon={Layers} label={t("library.actions.manage")} onClick={onOpen} disabled={busy} />
            <CardAction icon={Eye} label={t("library.actions.preview")} onClick={onPreview} disabled={busy} />
            {canManage && (
              <>
                <CardAction
                  icon={Pencil}
                  label={isSessionTraining ? t("library.actions.editSession") : t("library.actions.editDetails")}
                  onClick={onEdit}
                  disabled={busy || isSessionTraining}
                />
                <CardAction
                  icon={course.is_active ? Ban : CheckCircle2}
                  label={isSessionTraining ? t("library.actions.sessionFollows") : course.is_active ? t("library.actions.unpublish") : t("library.actions.publish")}
                  onClick={onPublish}
                  disabled={busy || isSessionTraining}
                />
                <CardAction
                  icon={Archive}
                  label={isSessionTraining ? t("library.actions.deleteSessionFirst") : t("library.actions.archive")}
                  onClick={onArchive}
                  disabled={busy || isSessionTraining}
                />
                <CardAction icon={Trash2} label={t("library.actions.delete")} onClick={onDelete} disabled={busy} danger />
              </>
            )}
          </>
        )}
      </Box>
    </Box>
  );
}

/* ── Enrolled-learner roster ─────────────────────────────────────────────── */

/** The learner assigned the course to themselves: they joined it from the Course Catalogue. */
function isSelfEnrolled(r) {
  return r.assigned_by != null && Number(r.assigned_by) === Number(r.user_id);
}

/**
 * Who is enrolled on one course, opened from the card's Enrolled count.
 *
 * Reads `GET /admin/courses/:id/assignments`, which already existed for the
 * course detail page — the card needed a popup, not a new endpoint. Fetched on
 * open rather than with the library: eleven rosters nobody has asked for is
 * eleven queries and a payload several times the size of the grid itself.
 */
function RosterDialog({ course, onClose }) {
  const t = useTranslations("adminLibrary");
  const format = useAppFormatter();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!course) { setRows(null); setError(null); return undefined; }
    let alive = true;
    setRows(null);
    setError(null);
    fetchAssignments({ courseId: course.id })
      .then((d) => alive && setRows(d.assignments ?? []))
      .catch((e) => alive && setError(e.message || t("library.roster.loadError")));
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course]);

  return (
    <Dialog open={!!course} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-line px-5 py-4">
          <DialogTitle className="text-[15px]">{t("library.roster.title")}</DialogTitle>
          <Text as="p" className="mt-0.5 text-[12px] text-text-3">
            {course?.name}
            {rows ? ` · ${t("library.roster.count", { count: rows.length })}` : ""}
            {/* A self-enrolment is an assignment the learner made themselves
                (assigned_by = their own id, from the Course Catalogue). */}
            {rows && rows.some(isSelfEnrolled)
              ? ` · ${t("library.roster.selfCount", { count: rows.filter(isSelfEnrolled).length })}`
              : ""}
          </Text>
        </DialogHeader>

        <Box className="max-h-[60vh] overflow-y-auto">
          {error ? (
            <Box className="px-5 py-10 text-center">
              <Text as="p" className="text-[13px] text-danger">{error}</Text>
            </Box>
          ) : !rows ? (
            <Box className="space-y-2 p-5">
              {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11" />)}
            </Box>
          ) : rows.length === 0 ? (
            <Box className="px-5 py-12 text-center">
              <Users className="mx-auto mb-2 size-7 text-text-3" />
              <Text as="p" className="text-[12.5px] text-text-2">
                {t("library.roster.empty")}
              </Text>
            </Box>
          ) : (
            <table className="w-full border-collapse">
              <thead className="sticky top-0">
                <tr>
                  {["learner", "progress", "assigned"].map((h, i) => (
                    <th
                      key={h}
                      className={cn(
                        "border-b border-line bg-surface-2 px-5 py-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-text-3",
                        i === 0 ? "text-left" : "text-right",
                      )}
                    >
                      {t(`library.roster.${h}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const total = Number(r.total_lessons ?? 0);
                  const done = Number(r.completed_lessons ?? 0);
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                  return (
                    <tr key={r.id ?? r.user_id} className="hover:bg-surface-2">
                      <td className="border-b border-line px-5 py-2.5">
                        <Box className="flex flex-wrap items-center gap-1.5">
                          <Text as="p" className="text-[12.5px] font-semibold text-ink">
                            {r.first_name} {r.last_name}
                          </Text>
                          {isSelfEnrolled(r) && (
                            <Text
                              as="span"
                              title={t("library.roster.selfHint")}
                              className="rounded-full bg-accent-tint px-1.5 py-0.5 text-[10px] font-bold text-accent-blue"
                            >
                              {t("library.roster.selfEnrolled")}
                            </Text>
                          )}
                        </Box>
                        <Text as="p" className="text-[11px] text-text-3">{r.email}</Text>
                      </td>
                      <td className="border-b border-line px-5 py-2.5">
                        <Box className="flex items-center justify-end gap-2">
                          <Box className="h-1.5 w-20 shrink-0 bg-surface-3">
                            <Box
                              className="h-full"
                              style={{ width: `${pct}%`, background: progressFill(pct) }}
                            />
                          </Box>
                          <Text as="span" className="w-9 shrink-0 text-right text-[12px] font-semibold text-text-2">
                            {pct}%
                          </Text>
                        </Box>
                        <Text as="p" className="mt-0.5 text-right text-[10.5px] text-text-3">
                          {t("library.roster.lessonsOf", { done, total })}
                        </Text>
                      </td>
                      <td className="whitespace-nowrap border-b border-line px-5 py-2.5 text-right text-[12px] text-text-2">
                        {formatDate(r.assigned_at, format)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Box>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The course a `?edit=` value names. The course page links with the course's
 * public_id (a UUID, the id every course URL carries); an older link may still
 * carry the integer id. Either matches; anything else matches nothing.
 */
export function findCourseByRef(courses, ref) {
  const wanted = String(ref ?? "").trim();
  if (!wanted || !Array.isArray(courses)) return null;
  return (
    courses.find(
      (c) =>
        (c.public_id != null && String(c.public_id) === wanted) ||
        String(c.id) === wanted,
    ) ?? null
  );
}

/* ── Create / edit dialog ────────────────────────────────────────────────── */

function CourseDialog({
  open, onOpenChange, editing, form, setForm,
  thumbnailFile, setThumbnailFile, saving, error, onSave,
}) {
  const t = useTranslations("adminLibrary");
  const categoryLabel = useCategoryLabel();
  const compliance = form.category === COMPLIANCE_CATEGORY;
  const survey = useSurveyOptions(open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? t("library.form.edit") : t("library.form.add")}</DialogTitle>
        </DialogHeader>

        <Box className="space-y-4">
          <Box className="space-y-1.5">
            <Label>{t("library.form.name")} <Text as="span" className="text-danger">*</Text></Label>
            <Input
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder={t("library.form.namePlaceholder")}
            />
          </Box>

          <DescriptionField
            value={form.description}
            onChange={(v) => setForm((p) => ({ ...p, description: v }))}
          />

          <Box className="grid gap-3 sm:grid-cols-2">
            <Box className="space-y-1.5">
              <Label>{t("library.form.category")}</Label>
              {/* `value` is always a defined string — "" for "not chosen".
                  Passing `undefined` first and a string later makes the Select
                  switch from uncontrolled to controlled, which React warns
                  about and which loses the first selection on some paths. */}
              <Select
                value={form.category}
                onValueChange={(v) => setForm((p) => ({
                  ...p,
                  category: v,
                  // Leaving Compliance clears the cadence in the form as well
                  // as on the server, so the field cannot keep a stale value
                  // the admin can no longer see.
                  expiry_months: v === COMPLIANCE_CATEGORY ? p.expiry_months : "",
                }))}
              >
                <SelectTrigger><SelectValue placeholder={t("library.form.selectCategory")}>
                  {form.category ? categoryLabel(form.category) : undefined}
                </SelectValue></SelectTrigger>
                <SelectContent>
                  {COURSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{categoryLabel(c)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Box>

            <Box className="space-y-1.5">
              <Label>{t("library.form.renews")}</Label>
              <Select
                value={form.expiry_months}
                onValueChange={(v) => setForm((p) => ({ ...p, expiry_months: v }))}
                disabled={!compliance}
              >
                <SelectTrigger>
                  <SelectValue placeholder={compliance ? t("library.form.doesNotExpire") : t("library.form.complianceOnly")} />
                </SelectTrigger>
                <SelectContent>
                  {RENEWAL_MONTHS.map((m) => (
                    <SelectItem key={m} value={String(m)}>{t("library.form.months", { count: m })}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Box>
          </Box>

          <Box className="space-y-1.5">
            <Label>{t("library.form.tags")}</Label>
            <Input
              value={form.tags}
              onChange={(e) => setForm((p) => ({ ...p, tags: e.target.value }))}
              placeholder={t("library.form.tagsPlaceholder")}
            />
            <Text as="p" className="text-[11px] text-text-3">
              {t("library.form.tagsHelp")}
            </Text>
          </Box>

          <ThumbnailField
            value={editing?.thumbnail_url ?? null}
            file={thumbnailFile}
            onSelect={setThumbnailFile}
            onClear={() => setThumbnailFile(null)}
            disabled={saving}
          />

          <Box className="flex items-center justify-between border border-line bg-surface-2 px-3 py-2.5">
            <Box>
              <Text as="p" className="text-[13px] font-semibold text-ink">{t("library.form.mandatory")}</Text>
              <Text as="p" className="text-[11px] text-text-3">
                {compliance
                  ? t("library.form.mandatoryCompliance")
                  : t("library.form.mandatoryHint")}
              </Text>
            </Box>
            {/* Forced on and locked for compliance: the server derives it that
                way regardless, so an unticked box here would be a lie. */}
            <Switch
              checked={compliance || form.is_mandatory}
              disabled={compliance}
              onCheckedChange={(v) => setForm((p) => ({ ...p, is_mandatory: v }))}
            />
          </Box>

          <FeedbackBlock
            form={form}
            setForm={setForm}
            survey={survey}
            category={form.category}
          />

          <Box className="border border-line bg-surface-2">
            <Box className="flex items-center justify-between px-3 py-2.5">
              <Box>
                <Text as="p" className="text-[13px] font-semibold text-ink">
                  {t("library.form.selfEnrol")}
                </Text>
                <Text as="p" className="text-[11px] text-text-3">
                  {t("library.form.selfEnrolHint")}
                </Text>
              </Box>
              <Switch
                checked={form.self_enrol}
                onCheckedChange={(v) => setForm((p) => ({ ...p, self_enrol: v }))}
              />
            </Box>
            {form.self_enrol && (
              <Box className="border-t border-line px-3 py-2">
                {/* Said before Save, because a fan-out to the whole
                    organization is not something to discover from the bell
                    afterwards. It fires once, on the transition — editing the
                    course again will not repeat it. */}
                <Text as="p" className="text-[11px] text-text-2">
                  {form.is_active
                    ? t("library.form.selfNotifyPublished")
                    : t("library.form.selfNotifyDraft")}
                </Text>
              </Box>
            )}
          </Box>

          <Box className="flex items-center justify-between border border-line bg-surface-2 px-3 py-2.5">
            <Box>
              <Text as="p" className="text-[13px] font-semibold text-ink">{t("library.form.published")}</Text>
              <Text as="p" className="text-[11px] text-text-3">
                {t("library.form.publishedHint")}
              </Text>
            </Box>
            <Switch
              checked={form.is_active}
              onCheckedChange={(v) => setForm((p) => ({ ...p, is_active: v }))}
            />
          </Box>

          {error && (
            <Box className="border border-danger/30 bg-danger/10 px-3 py-2">
              <Text as="p" className="text-[12.5px] text-danger">{error}</Text>
            </Box>
          )}
        </Box>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>{t("common.cancel")}</Button>
          <Button
            onClick={onSave}
            disabled={saving}
            className="bg-navy text-accent-soft hover:bg-accent-blue hover:text-white"
          >
            {saving ? t("library.form.saving") : editing ? t("library.form.saveChanges") : t("library.form.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Feedback, on the course form ────────────────────────────────────────── */

/**
 * The templates this org has, and which one each CATEGORY implies.
 *
 * Fetched once per dialog open rather than with the library: eleven courses
 * on screen do not need a template list until one of them is being edited.
 * The category mapping is the API's answer, never recomputed here — a second
 * copy of the resolution rule would be free to disagree with the form a
 * learner is actually shown.
 */
function useSurveyOptions(open) {
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!open || data) return;
    let cancelled = false;
    fetchSurveyOptions()
      .then((res) => { if (!cancelled) setData(res); })
      // A failed fetch leaves the block in its "could not load" state rather
      // than hiding it: the switch still works, and hiding the control would
      // make a course silently keep a setting nobody could see.
      .catch(() => { if (!cancelled) setData({ templates: [], category_templates: {} }); });
    return () => { cancelled = true; };
  }, [open, data]);

  return data;
}

function FeedbackBlock({ form, setForm, survey, category }) {
  const t = useTranslations("adminLibrary");
  const categoryLabel = useCategoryLabel();
  const implied = category
    ? survey?.category_templates?.[category]
    : survey?.default_template;
  const templates = survey?.templates ?? [];
  const chosen = templates.find((tpl) => String(tpl.id) === form.feedback_template_id);

  return (
    <Box className="border border-line bg-surface-2">
      <Box className="flex items-center justify-between px-3 py-2.5">
        <Box>
          <Text as="p" className="text-[13px] font-semibold text-ink">{t("library.feedback.ask")}</Text>
          <Text as="p" className="text-[11px] text-text-3">
            {t("library.feedback.askHint")}
          </Text>
        </Box>
        <Switch
          checked={form.feedback_enabled}
          onCheckedChange={(v) => setForm((p) => ({ ...p, feedback_enabled: v }))}
        />
      </Box>

      {form.feedback_enabled && (
        <Box className="space-y-1.5 border-t border-line px-3 py-2.5">
          <Label className="text-[12px]">{t("library.feedback.form")}</Label>
          <Select
            value={form.feedback_template_id || "auto"}
            onValueChange={(v) =>
              setForm((p) => ({ ...p, feedback_template_id: v === "auto" ? "" : v }))
            }
          >
            <SelectTrigger>
              {/* SelectValue prints the raw value without children, and every
                  value here is an id. */}
              <SelectValue>
                {form.feedback_template_id
                  ? (chosen?.name ?? t("library.feedback.chosen"))
                  : implied
                    ? t("library.feedback.followNamed", { name: implied.name })
                    : t("library.feedback.follow")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">
                {implied ? t("library.feedback.followNamed", { name: implied.name }) : t("library.feedback.follow")}
              </SelectItem>
              {templates.map((tpl) => (
                <SelectItem key={tpl.id} value={String(tpl.id)}>{tpl.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Text as="p" className="text-[11px] text-text-3">
            {form.feedback_template_id
              ? t("library.feedback.override")
              : category
                ? implied
                  ? t("library.feedback.hintNamed", { category: categoryLabel(category), name: implied.name })
                  : t("library.feedback.hintStandard", { category: categoryLabel(category) })
                : t("library.feedback.hintNone")}
          </Text>
        </Box>
      )}
    </Box>
  );
}
