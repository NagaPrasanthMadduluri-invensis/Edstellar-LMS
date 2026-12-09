"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { Search, Award, ShieldCheck, ShieldOff, Ban, RotateCcw, Plus, Eye } from "lucide-react";
import { CertificatePrintView } from "@/components/shared/certificate-print-view";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { fetchAdminCourses, fetchUsers, issueCertificate } from "@/services/api/admin/admin-api";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { useAuth } from "@/hooks/use-auth";
import { apiClient } from "@/lib/api-client";
import { usePermissions } from "@/hooks/use-permissions";
import { APP_TIME_ZONE, toInstant } from "@/lib/dates";

function formatDate(iso, locale) {
  if (!iso) return "—";
  const d = toInstant(iso);
  if (!d) return "—";
  return d.toLocaleDateString(locale === "en" ? "en-IN" : locale, { day: "numeric", month: "short", year: "numeric", timeZone: APP_TIME_ZONE });
}

export function CertificatesTable() {
  const t = useTranslations("adminEngage.certificates");
  const locale = useLocale();
  const { user } = useAuth();
  const { can } = usePermissions();
  const canManage = can("manage_certificates");

  const [certificates, setCertificates] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [filterLearner, setFilterLearner] = useState("all");
  const [filterCourse, setFilterCourse] = useState("all");
  const [confirmRevoke, setConfirmRevoke] = useState(null);
  const [revoking, setRevoking] = useState(false);
  const [confirmReissue, setConfirmReissue] = useState(null);
  // The certificate open in the preview (the same document the learner gets).
  const [previewId, setPreviewId] = useState(null);
  const [reissuing, setReissuing] = useState(false);

  // Manual issue. Auto-issue still runs on completion — this covers what the
  // system cannot see, such as training completed offline.
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueForm, setIssueForm] = useState({ userId: "", courseId: "" });
  const [issuing, setIssuing] = useState(false);
  const [issueNote, setIssueNote] = useState(null);
  const [issueLearners, setIssueLearners] = useState([]);
  const [issueCourses, setIssueCourses] = useState([]);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      // Certificates live on the NestJS server; the HttpOnly cookie authenticates.
      const d = await apiClient("/api/admin/certificates");
      setCertificates(d.certificates || []);
    } catch (e) {
      setError(e.message);
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const handleRevoke = async () => {
    if (!confirmRevoke) return;
    setRevoking(true);
    try {
      await apiClient(`/api/admin/certificates/${confirmRevoke.id}`, { method: "DELETE" });
      setCertificates((prev) =>
        prev.map((c) => (c.id === confirmRevoke.id ? { ...c, isRevoked: true } : c))
      );
      setConfirmRevoke(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setRevoking(false);
    }
  };

  const handleReissue = async () => {
    if (!confirmReissue) return;
    setReissuing(true);
    try {
      const d = await apiClient(`/api/admin/certificates/${confirmReissue.id}`, { method: "PATCH" });
      setCertificates((prev) =>
        prev.map((c) =>
          c.id === confirmReissue.id
            ? {
                ...c,
                isRevoked: false,
                certificateCode: d.certificate?.certificateCode ?? c.certificateCode,
                issuedAt: d.certificate?.issuedAt ?? c.issuedAt,
              }
            : c
        )
      );
      setConfirmReissue(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setReissuing(false);
    }
  };

  const learners = useMemo(
    () => [...new Set((certificates || []).map((c) => c.learnerName).filter(Boolean))].sort(),
    [certificates]
  );
  const courses = useMemo(
    () => [...new Set((certificates || []).map((c) => c.courseName).filter(Boolean))].sort(),
    [certificates]
  );

  const filtered = useMemo(() => {
    if (!certificates) return [];
    const q = search.trim().toLowerCase();
    return certificates.filter((c) => {
      const haystack = `${c.learnerName} ${c.courseName} ${c.certificateCode}`.toLowerCase();
      const matchSearch = !q || haystack.includes(q);
      const matchLearner = filterLearner === "all" || c.learnerName === filterLearner;
      const matchCourse = filterCourse === "all" || c.courseName === filterCourse;
      return matchSearch && matchLearner && matchCourse;
    });
  }, [certificates, search, filterLearner, filterCourse]);

  if (error) return (
    <Card className="p-6 text-center">
      <Text as="p" className="text-error text-sm">{error}</Text>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => window.location.reload()}>{t("retry")}</Button>
    </Card>
  );

  if (!certificates) return (
    <Box className="space-y-2">
      {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-lg" />)}
    </Box>
  );

  const hasFilters = search || filterLearner !== "all" || filterCourse !== "all";

  const handleIssue = async () => {
    if (!issueForm.userId || !issueForm.courseId) return;
    setIssuing(true);
    setIssueNote(null);
    try {
      const res = await issueCertificate({
        userId: Number(issueForm.userId),
        courseId: Number(issueForm.courseId),
      });
      setIssueOpen(false);
      setIssueForm({ userId: "", courseId: "" });
      // Surface an override rather than hiding it: the admin should know they
      // granted a certificate to someone the system does not consider finished.
      if (res?.certificate && res.certificate.hadCompleted === false) {
        setIssueNote(t("notCompleted"));
      }
      await load();
    } catch (e) {
      setIssueNote(e.message);
    } finally {
      setIssuing(false);
    }
  };

  return (
    <Box>
      {issueNote && (
        <Text as="p" className="text-xs text-ink/70 mb-2">{issueNote}</Text>
      )}
      <Card className="overflow-hidden">
        {/* ── Header ── */}
        <Box className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-6 py-4 border-b">
          <Box>
            <Text as="h2" className="text-base font-bold">{t("title")}</Text>
            <Text as="p" className="text-xs text-muted-foreground mt-0.5">
              {t("shown", { shown: filtered.length, total: certificates.length })}
            </Text>
          </Box>
          {canManage && (
          <Button
            size="sm"
            className="bg-navy hover:bg-navy-soft text-paper shrink-0"
            onClick={() => {
              setIssueOpen(true);
              if (issueLearners.length === 0) {
                fetchUsers().then((d) => setIssueLearners((d.users || []).filter((u) => u.role === "learner"))).catch(() => {});
                fetchAdminCourses().then((d) => setIssueCourses(d.courses || [])).catch(() => {});
              }
            }}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            {t("issue")}
          </Button>
          )}
        </Box>

        {/* ── Filter Bar ── */}
        <Box className="px-6 py-3 border-b space-y-2.5">
          <Box className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink/45" />
            <Input
              placeholder={t("search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoComplete="off"
              className="pl-10 h-10 text-sm bg-paper-cream border-border placeholder:text-ink/45 focus-visible:ring-1 focus-visible:ring-navy focus-visible:bg-white transition-colors"
            />
          </Box>
          <Box className="flex flex-wrap items-center gap-2">
            <Text as="span" className="text-xs font-medium text-ink/45 mr-1">{t("filterBy")}</Text>
            <Select value={filterLearner} onValueChange={setFilterLearner}>
              <SelectTrigger className={`h-8 text-xs w-[180px] bg-paper-cream border-border hover:bg-paper-cream transition-colors ${filterLearner === "all" ? "text-ink/45" : "text-ink font-medium"}`}>
                <SelectValue>{filterLearner === "all" ? t("allLearners") : filterLearner}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("allLearners")}</SelectItem>
                {learners.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterCourse} onValueChange={setFilterCourse}>
              <SelectTrigger className={`h-8 text-xs w-[200px] bg-paper-cream border-border hover:bg-paper-cream transition-colors ${filterCourse === "all" ? "text-ink/45" : "text-ink font-medium"}`}>
                <SelectValue>{filterCourse === "all" ? t("allCourses") : filterCourse}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("allCourses")}</SelectItem>
                {courses.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-3 text-xs text-ink/45 hover:text-ink/70 hover:bg-paper-cream"
                onClick={() => { setSearch(""); setFilterLearner("all"); setFilterCourse("all"); }}
              >
                {t("clear")}
              </Button>
            )}
          </Box>
        </Box>

        {/* ── Table ── */}
        {filtered.length === 0 ? (
          <Box className="py-16 text-center">
            <Award className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
            <Text as="p" className="text-sm text-muted-foreground">
              {hasFilters ? t("noMatch") : t("none")}
            </Text>
          </Box>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/20">
                {["learner", "course", "code", "issued", "status", "actions"].map((h) => (
                  <TableHead key={h} className="text-[11px] font-semibold text-muted-foreground tracking-wide uppercase px-4 py-3">
                    {t(`h.${h}`)}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((cert) => (
                <TableRow key={cert.id}>
                  <TableCell className="px-4 py-3.5">
                    <Text as="span" className="text-sm font-semibold text-foreground">{cert.learnerName}</Text>
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    <Text as="span" className="text-sm">{cert.courseName}</Text>
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    <Text as="span" className="font-mono text-[11px] text-muted-foreground">{cert.certificateCode}</Text>
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    <Text as="span" className="text-sm">{formatDate(cert.issuedAt, locale)}</Text>
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    {cert.isRevoked ? (
                      <Badge className="gap-1.5 bg-error/10 text-error border border-error/30 font-medium text-xs px-2.5 hover:bg-error/10">
                        <ShieldOff className="h-3 w-3" />
                        {t("revoked")}
                      </Badge>
                    ) : (
                      <Badge className="gap-1.5 bg-paper-cream text-navy border border-navy/20 font-medium text-xs px-2.5 hover:bg-paper-cream">
                        <ShieldCheck className="h-3 w-3" />
                        {t("valid")}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    <Box className="flex flex-wrap items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 px-3 text-xs font-medium gap-1.5"
                      onClick={() => setPreviewId(cert.id)}
                      title={t("viewFor", { name: cert.learnerName })}
                      aria-label={t("viewFor", { name: cert.learnerName })}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {t("view")}
                    </Button>
                    {!canManage ? null : cert.isRevoked ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-3 text-xs font-medium text-navy border-navy/20 hover:bg-paper-cream hover:text-navy gap-1.5"
                        onClick={() => setConfirmReissue({ id: cert.id, learnerName: cert.learnerName, courseName: cert.courseName })}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {t("reissue")}
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 px-3 text-xs font-medium text-error border-error/30 hover:bg-error/10 hover:text-error gap-1.5"
                        onClick={() => setConfirmRevoke({ id: cert.id, learnerName: cert.learnerName, courseName: cert.courseName })}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {t("revoke")}
                      </Button>
                    )}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      {/* ── Preview: the certificate document, with Download PDF ── */}
      <CertificatePrintView
        certificateId={previewId}
        open={previewId !== null}
        onClose={() => setPreviewId(null)}
        endpoint="/api/admin/certificates"
      />

      {/* ── Confirm Revoke ── */}
      <AlertDialog open={!!confirmRevoke} onOpenChange={(o) => { if (!o) setConfirmRevoke(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("revokeTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.rich("revokeBody", {
                learner: confirmRevoke?.learnerName ?? "",
                course: confirmRevoke?.courseName ?? "",
                b: (chunks) => <strong>{chunks}</strong>,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={revoking}>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRevoke}
              disabled={revoking}
              className="bg-error hover:bg-error text-white"
            >
              {revoking ? t("revoking") : t("revokeTitle")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Confirm Re-issue (admin-only reinstate of a revoked certificate) ── */}
      <AlertDialog open={!!confirmReissue} onOpenChange={(o) => { if (!o) setConfirmReissue(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("reissueTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t.rich("reissueBody", {
                learner: confirmReissue?.learnerName ?? "",
                course: confirmReissue?.courseName ?? "",
                b: (chunks) => <strong>{chunks}</strong>,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reissuing}>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReissue}
              disabled={reissuing}
              className="bg-navy hover:bg-navy-soft text-paper"
            >
              {reissuing ? t("reissuing") : t("reissueTitle")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    <Dialog open={issueOpen} onOpenChange={(o) => { if (!issuing) setIssueOpen(o); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("issueTitle")}</DialogTitle>
            <DialogDescription>
              {t("issueBody")}
            </DialogDescription>
          </DialogHeader>

          <Box className="space-y-4">
            <Box className="space-y-1.5">
              <Label className="text-sm font-medium text-ink/80">
                {t("learner")} <Text as="span" className="text-error">*</Text>
              </Label>
              <Select value={issueForm.userId} onValueChange={(v) => setIssueForm((f) => ({ ...f, userId: v }))}>
                <SelectTrigger className="h-10 bg-white"><SelectValue placeholder={t("selectLearner")} /></SelectTrigger>
                <SelectContent>
                  {issueLearners.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.first_name} {u.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Box>

            <Box className="space-y-1.5">
              <Label className="text-sm font-medium text-ink/80">
                {t("course")} <Text as="span" className="text-error">*</Text>
              </Label>
              <Select value={issueForm.courseId} onValueChange={(v) => setIssueForm((f) => ({ ...f, courseId: v }))}>
                <SelectTrigger className="h-10 bg-white"><SelectValue placeholder={t("selectCourse")} /></SelectTrigger>
                <SelectContent>
                  {issueCourses.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Box>
          </Box>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIssueOpen(false)} disabled={issuing}>{t("cancel")}</Button>
            <Button
              onClick={handleIssue}
              disabled={issuing || !issueForm.userId || !issueForm.courseId}
              className="bg-navy hover:bg-navy-soft text-paper"
            >
              {issuing ? t("issuing") : t("issueTitle")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Box>
  );
}
