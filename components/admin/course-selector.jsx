"use client";

import { useAppFormatter } from "@/lib/use-app-formatter";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
import {
  BookOpen, Search, Plus, Clock, CalendarDays, Settings2, Link2,
  Pencil, Eye, PowerOff, Power, Trash2, Layers, Users, TrendingUp, CalendarCheck,
  CheckCircle, ClipboardList, GripVertical,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/hooks/use-auth";
import { usePermissions } from "@/hooks/use-permissions";
import {
  fetchAdminCourses, createCourse, deleteCourse, updateCourse,
  uploadCourseThumbnail, discardCourseThumbnail,
} from "@/services/api/admin/admin-api";
import { ThumbnailField } from "@/components/admin/thumbnail-field";
import { DescriptionField } from "@/components/shared/description-field";
import { CourseArt } from "@/components/shared/course-art";
import { toInstant } from "@/lib/dates";

function formatDuration(minutes, t) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return t("duration.hm", { h, m });
  if (h) return t("duration.h", { h });
  return t("duration.m", { m });
}

function formatDate(iso, format) {
  if (!iso) return "—";
  return format.dateTime(toInstant(iso) ?? new Date(NaN), { day: "numeric", month: "short", year: "numeric" });
}

export function CourseSelector() {
  const t = useTranslations("adminLibrary");
  const ts = useTranslations("adminLibrary.selector");
  const format = useAppFormatter();
  const { user } = useAuth();
  const { can } = usePermissions();
  const canManage = can("manage_courses");
  const router = useRouter();
  const [courses, setCourses] = useState(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [error, setError] = useState(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", is_active: false });
  // Held as a File until the admin saves, so a dialog that is opened and
  // abandoned never leaves an uploaded image behind.
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(null);

  const load = useCallback(() => {
    if (!user) return;
    fetchAdminCourses()
      .then((d) => setCourses(d.courses || []))
      .catch((e) => setError(e.message));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async () => {
    if (!form.name.trim()) { setFormError(ts("form.nameRequired")); return; }
    setSaving(true); setFormError(null);

    /**
     * The image has to exist before the course can reference it, so it is
     * uploaded first and rolled back if the create then fails — the same
     * ordering, and the same client-side rollback, the lesson editor uses for
     * a SCORM package. Without a thumbnail the field is simply omitted, and
     * the course gets the generated artwork.
     */
    let thumbnailUrl = null;
    try {
      if (thumbnailFile) {
        const uploaded = await uploadCourseThumbnail({ file: thumbnailFile });
        thumbnailUrl = uploaded.url;
      }
      await createCourse({
        data: {
          name: form.name.trim(),
          description: form.description.trim() || null,
          is_active: form.is_active,
          ...(thumbnailUrl ? { thumbnail_url: thumbnailUrl } : {}),
        },
      });
      setDialogOpen(false);
      setForm({ name: "", description: "", is_active: false });
      setThumbnailFile(null);
      load();
    } catch (e) {
      if (thumbnailUrl) await discardCourseThumbnail({ url: thumbnailUrl });
      setFormError(e.message);
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await deleteCourse({ courseId: confirmDelete.id });
      setCourses((prev) => prev.filter((c) => c.id !== confirmDelete.id));
      setConfirmDelete(null);
    } catch (e) { setError(e.message); } finally { setDeleting(false); }
  };

  const handleToggleActive = async (course, e) => {
    e.stopPropagation();
    setToggling(course.id);
    try {
      await updateCourse({ courseId: course.id, data: { is_active: !course.is_active } });
      setCourses((prev) => prev.map((c) => c.id === course.id ? { ...c, is_active: !c.is_active } : c));
    } catch (e) { setError(e.message); } finally { setToggling(null); }
  };

  if (error) return (
    <Card className="p-6 text-center">
      <Text as="p" className="text-error text-sm">{error}</Text>
      <Button size="sm" variant="outline" className="mt-3" onClick={load}>{t("common.retry")}</Button>
    </Card>
  );

  if (!courses) return (
    <Box className="space-y-4">
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
      </Box>
      <Skeleton className="h-10 w-full rounded-lg" />
      <Box className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-56 w-full rounded-xl" />)}
      </Box>
    </Box>
  );

  const totalCourses  = courses.length;
  const published     = courses.filter((c) => c.is_active).length;
  const drafts        = totalCourses - published;
  const totalEnrolled = courses.reduce((s, c) => s + Number(c.enrollments_count || 0), 0);
  const avgCompletion = totalCourses > 0
    ? Math.round(courses.reduce((s, c) => s + Number(c.completion_pct || 0), 0) / totalCourses)
    : 0;

  const statCards = [
    { label: ts("stats.total"),      value: totalCourses,        sub: null,                           icon: Layers,       iconBg: "bg-paper-cream",    iconColor: "text-navy",    circle: "bg-paper-cream"    },
    { label: ts("stats.published"),  value: published,           sub: ts("stats.drafts", { count: drafts }), icon: CheckCircle,  iconBg: "bg-paper-cream", iconColor: "text-navy", circle: "bg-paper-cream" },
    { label: ts("stats.enrolled"),   value: totalEnrolled,       sub: null,                           icon: Users,        iconBg: "bg-paper-cream",  iconColor: "text-ink/70",  circle: "bg-paper-cream"  },
    { label: ts("stats.completion"), value: `${avgCompletion}%`, sub: null,                           icon: TrendingUp,   iconBg: "bg-paper-cream",    iconColor: "text-navy",    circle: "bg-paper-cream"    },
  ];

  let filtered = courses.filter((c) => {
    const q = search.toLowerCase();
    const matchSearch = !q
      || c.name.toLowerCase().includes(q)
      || (c.description || "").toLowerCase().includes(q);
    const matchStatus = filterStatus === "all"
      || (filterStatus === "active" && c.is_active)
      || (filterStatus === "inactive" && !c.is_active);
    return matchSearch && matchStatus;
  });

  if (sortOrder === "newest")   filtered = [...filtered].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (sortOrder === "oldest")   filtered = [...filtered].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  if (sortOrder === "name")     filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
  if (sortOrder === "enrolled") filtered = [...filtered].sort((a, b) => b.enrollments_count - a.enrollments_count);

  return (
    <Box className="space-y-5">

      {/* ── Stat Cards ── */}
      <Box className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((s) => (
          <Card key={s.label} className="relative overflow-hidden p-5">
            <Box className="relative z-10 flex items-start gap-3">
              <Box className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${s.iconBg}`}>
                <s.icon className={`h-5 w-5 ${s.iconColor}`} />
              </Box>
              <Box>
                <Text as="h2" className="text-3xl font-bold leading-tight">{s.value}</Text>
                <Text as="p" className="text-sm text-muted-foreground">{s.label}</Text>
                {s.sub && <Text as="p" className="text-xs text-muted-foreground/70">{s.sub}</Text>}
              </Box>
            </Box>
            <Box className={`pointer-events-none absolute -right-5 -top-5 h-20 w-20 rounded-full opacity-60 sm:h-24 sm:w-24 ${s.circle}`} />
          </Card>
        ))}
      </Box>

      {/* ── Toolbar ── */}
      <Box className="flex flex-wrap items-center gap-3">
        <Box className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder={ts("search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 h-11 bg-white border-border shadow-sm text-sm"
          />
        </Box>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="h-11 w-[140px] text-sm bg-white border-border shadow-sm">
            <SelectValue placeholder={ts("allStatus")}>
              {{ all: ts("allStatus"), active: ts("published"), inactive: ts("draft") }[filterStatus]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{ts("allStatus")}</SelectItem>
            <SelectItem value="active">{ts("published")}</SelectItem>
            <SelectItem value="inactive">{ts("draft")}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sortOrder} onValueChange={setSortOrder}>
          <SelectTrigger className="h-11 w-[155px] text-sm bg-white border-border shadow-sm">
            <SelectValue>
              {{ newest: ts("sortNewest"), oldest: ts("sortOldest"), name: ts("sortName"), enrolled: ts("sortEnrolled") }[sortOrder]}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">{ts("sortNewest")}</SelectItem>
            <SelectItem value="oldest">{ts("sortOldest")}</SelectItem>
            <SelectItem value="name">{ts("sortName")}</SelectItem>
            <SelectItem value="enrolled">{ts("sortEnrolled")}</SelectItem>
          </SelectContent>
        </Select>
        {canManage && (
          <Button
            className="h-11 bg-navy hover:bg-navy-soft text-paper gap-1.5 shrink-0 px-5 text-sm font-medium"
            onClick={() => {
              setForm({ name: "", description: "", is_active: false });
              setThumbnailFile(null);
              setFormError(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            {ts("addCourse")}
          </Button>
        )}
      </Box>

      <Text as="p" className="text-sm text-muted-foreground -mt-1">
        {ts("count", { filtered: filtered.length, total: totalCourses })}
      </Text>

      {/* ── Course List ── */}
      {filtered.length === 0 ? (
        <Card className="p-14 text-center">
          <BookOpen className="h-10 w-10 mx-auto text-muted-foreground/25 mb-3" />
          <Text as="p" className="text-sm text-muted-foreground">
            {search || filterStatus !== "all"
              ? ts("emptyFiltered")
              : ts("emptyNone")}
          </Text>
        </Card>
      ) : (
        <Box className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {filtered.map((course) => {
            const duration = formatDuration(course.total_duration_minutes, t);
            // A live session's companion training. It is generated from the
            // session and kept in step with it, so the API refuses edits here
            // (422) — the buttons say so rather than offering an action that
            // will be rejected.
            const isSessionTraining = Boolean(course.session_id);
            // Everything about a session training — its schedule, its roster,
            // its attendance, its completion — is managed in Sessions. Opening
            // the generic course editor showed modules and lessons that cannot
            // be edited and no way to reach the things that can.
            const href = isSessionTraining
              ? `/admin/sessions?session=${course.session_id}`
              : `/admin/courses/${course.id}`;
            return (
              <Card
                key={course.id}
                // py-0: the Box below pads the card; the primitive's own
                // py-4 stacked on top of it, top and bottom.
                className="py-0 cursor-pointer hover:shadow-md transition-shadow group overflow-hidden border-l-4 border-l-blue-500"
                onClick={() => router.push(href)}
              >
                <Box className="p-4 space-y-4 sm:p-6">

                  {/* ── Top row: icon + title + action buttons ── */}
                  <Box className="flex flex-wrap items-start gap-3">
                    {/* The course's own picture when it has one, so an
                        uploaded thumbnail is visible where the admin works,
                        not only to the learner. */}
                    {course.thumbnail_url ? (
                      <CourseArt
                        thumbnailUrl={course.thumbnail_url}
                        category={course.category}
                        seed={course.public_id ?? course.id}
                        alt={course.name}
                        scrim="light"
                        sizes="48px"
                        className="w-12 h-12 rounded-xl border border-navy/20 shrink-0"
                      />
                    ) : (
                      <Box className="w-12 h-12 rounded-xl bg-paper-cream border border-navy/20 flex items-center justify-center shrink-0">
                        <Settings2 className="h-5.5 w-5.5 text-navy" />
                      </Box>
                    )}

                    <Box className="min-w-0 flex-1 basis-[12rem]">
                      {/* Badges row */}
                      <Box className="flex items-center gap-1.5 flex-wrap mb-1.5">
                        {course.assessments_count > 0 && (
                          <Badge className="text-[11px] bg-paper-cream text-ink/70 border-0 font-medium px-2 py-0.5">
                            <ClipboardList className="h-3 w-3 mr-1" />{ts("assessment")}
                          </Badge>
                        )}
                        {isSessionTraining && (
                          <Badge className="text-[11px] bg-navy text-paper border-0 font-medium px-2 py-0.5">
                            <CalendarCheck className="h-3 w-3 mr-1" />{ts("liveSession")}
                          </Badge>
                        )}
                        <Badge className="text-[11px] bg-paper-cream text-ink/70 border-0 font-medium px-2 py-0.5">
                          <Layers className="h-3 w-3 mr-1" />
                          {ts("modules", { count: course.modules_count })}
                        </Badge>
                        <Box className="flex items-center gap-1.5">
                          <Box className={`w-2 h-2 rounded-full ${course.is_active ? "bg-navy" : "bg-ink/45"}`} />
                          <Text as="span" className={`text-xs font-semibold ${course.is_active ? "text-navy" : "text-ink/60"}`}>
                            {course.is_active ? ts("published") : ts("draft")}
                          </Text>
                        </Box>
                      </Box>

                      {/* Title */}
                      <Text as="h3" className="text-[17px] font-extrabold leading-snug break-words group-hover:text-navy transition-colors">
                        {course.name}
                      </Text>
                    </Box>

                    {/* Action buttons — horizontal row at top right */}
                    <Box className="ml-auto flex flex-wrap items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                      {canManage && !isSessionTraining && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" title={ts("edit")}
                          onClick={(e) => { e.stopPropagation(); router.push(href); }}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" className="h-8 w-8"
                        title={isSessionTraining ? ts("openInSessions") : ts("view")}
                        onClick={(e) => { e.stopPropagation(); router.push(href); }}>
                        <Eye className="h-3.5 w-3.5" />
                      </Button>
                      {isSessionTraining ? (
                        <Button variant="ghost" size="sm" className="h-8 text-xs px-2.5 text-navy"
                          title={ts("managedFromSessions")}
                          onClick={(e) => { e.stopPropagation(); router.push("/admin/sessions"); }}>
                          {ts("manageInSessions")}
                        </Button>
                      ) : canManage && (
                        <>
                          <Button
                            variant="ghost" size="icon"
                            className={`h-8 w-8 ${course.is_active ? "text-ink/70 hover:bg-paper-cream" : "text-navy hover:bg-paper-cream"}`}
                            title={course.is_active ? ts("deactivate") : ts("activate")}
                            disabled={toggling === course.id}
                            onClick={(e) => handleToggleActive(course, e)}
                          >
                            {course.is_active ? <PowerOff className="h-3.5 w-3.5" /> : <Power className="h-3.5 w-3.5" />}
                          </Button>
                          <Button
                            variant="ghost" size="icon"
                            className="h-8 w-8 text-error hover:bg-error/10"
                            title={ts("delete")}
                            onClick={(e) => { e.stopPropagation(); setConfirmDelete({ id: course.id, name: course.name }); }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </Box>
                  </Box>

                  {/* Meta row */}
                  <Box className="flex items-center gap-4 flex-wrap text-sm text-muted-foreground">
                    {duration && (
                      <Box className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        <Text as="span">{duration}</Text>
                      </Box>
                    )}
                    <Box className="flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5" />
                      <Text as="span">{formatDate(course.created_at, format)}</Text>
                    </Box>
                    {course.first_assessment_title && (
                      <Box className="flex items-center gap-1.5 text-navy">
                        <Link2 className="h-3.5 w-3.5" />
                        <Text as="span" className="font-medium truncate max-w-[160px]">{course.first_assessment_title}</Text>
                      </Box>
                    )}
                  </Box>

                  {/* Description — always rendered, and always two lines tall.
                      These cards sit in a two-column grid, so a card with no
                      description used to pull its divider and stat row up
                      while its neighbour's stayed down. Reserving the height
                      is what makes the rows line up across the grid; the clamp
                      is what stops a long one pushing them apart the other
                      way. */}
                  <Text
                    as="p"
                    className="text-sm text-muted-foreground line-clamp-2 leading-relaxed min-h-[2.75rem]"
                  >
                    {course.description}
                  </Text>

                  {/* Divider */}
                  <Box className="h-px bg-border" />

                  {/* Bottom stats */}
                  <Box className="flex items-center gap-5 flex-wrap">
                    <Box>
                      <Text as="p" className="text-xl font-extrabold text-navy leading-none">{course.enrollments_count}</Text>
                      <Text as="p" className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mt-0.5">{ts("enrolled")}</Text>
                    </Box>
                    <Box>
                      <Text as="p" className="text-xl font-extrabold text-ink/70 leading-none">{course.completion_pct ?? 0}%</Text>
                      <Text as="p" className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mt-0.5">{ts("completion")}</Text>
                    </Box>
                    {course.avg_score != null && (
                      <Box>
                        <Text as="p" className="text-xl font-extrabold text-navy leading-none">{course.avg_score}%</Text>
                        <Text as="p" className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider mt-0.5">{ts("avgScore")}</Text>
                      </Box>
                    )}
                    <Box className="flex-1 flex items-center gap-2.5 min-w-[80px]">
                      <Progress value={course.completion_pct ?? 0} className="h-2 flex-1" />
                      <Text as="span" className="text-xs font-semibold text-muted-foreground shrink-0">{course.completion_pct ?? 0}%</Text>
                    </Box>
                  </Box>
                </Box>
              </Card>
            );
          })}
        </Box>
      )}

      {/* ── Delete Confirmation ── */}
      <AlertDialog open={!!confirmDelete} onOpenChange={(o) => { if (!o) setConfirmDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{ts("confirm.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {ts.rich("confirm.body", {
                name: confirmDelete?.name ?? "",
                b: (chunks) => <strong>{chunks}</strong>,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-error hover:bg-error text-white">
              {deleting ? ts("confirm.deleting") : ts("confirm.action")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Create Course Dialog ── */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md gap-0 p-0 overflow-hidden">
          <Box className="px-6 py-5 border-b bg-white">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold">{ts("form.title")}</DialogTitle>
              <Text as="p" className="text-sm text-muted-foreground mt-0.5">{ts("form.subtitle")}</Text>
            </DialogHeader>
          </Box>
          <Box className="px-6 py-5 space-y-4">
            <Box className="space-y-1.5">
              <Label htmlFor="course-name" className="text-sm font-medium text-ink/80">
                {ts("form.name")} <Text as="span" className="text-error">*</Text>
              </Label>
              <Input
                id="course-name"
                placeholder={ts("form.namePlaceholder")}
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="h-10 bg-paper-warm border-border placeholder:text-ink/35 focus-visible:ring-2 focus-visible:ring-navy/20 focus-visible:border-navy/20 transition-colors"
              />
            </Box>
            <DescriptionField
              id="course-desc"
              placeholder={ts("form.descPlaceholder")}
              value={form.description}
              onChange={(v) => setForm((p) => ({ ...p, description: v }))}
            />
            <ThumbnailField
              value={null}
              file={thumbnailFile}
              onSelect={setThumbnailFile}
              onClear={() => setThumbnailFile(null)}
              disabled={saving}
            />
            <Box className="flex items-center justify-between rounded-xl border border-border bg-paper-warm px-4 py-3.5">
              <Box>
                <Text as="p" className="text-sm font-medium text-ink">{ts("form.publishNow")}</Text>
                <Text as="p" className="text-xs text-muted-foreground mt-0.5">{ts("form.publishHint")}</Text>
              </Box>
              <Switch
                checked={!!form.is_active}
                onCheckedChange={(v) => setForm((p) => ({ ...p, is_active: v }))}
              />
            </Box>
            {formError && (
              <Box className="bg-error/10 border border-error/30 rounded-xl px-4 py-3">
                <Text as="p" className="text-sm text-error">{formError}</Text>
              </Box>
            )}
          </Box>
          <Box className="px-6 py-4 border-t bg-paper-warm flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDialogOpen(false)}>{t("common.cancel")}</Button>
            <Button onClick={handleCreate} disabled={saving} className="bg-navy hover:bg-navy-soft text-paper">
              {saving ? ts("form.creating") : form.is_active ? ts("form.createPublish") : ts("form.saveDraft")}
            </Button>
          </Box>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
