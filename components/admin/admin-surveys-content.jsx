"use client";

import { useAppFormatter } from "@/lib/use-app-formatter";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlignLeft,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  CircleDot,
  Lock,
  MessageSquare,
  Plus,
  Star,
  ToggleLeft,
  Trash2,
  Type,
  X,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api-client";
import {
  FEEDBACK_QUESTION_TYPES,
  FEEDBACK_QUESTION_TYPE_IDS,
  MAX_TEMPLATE_QUESTIONS,
} from "@/lib/feedback-questions";
import {
  createSurveyTemplate,
  deleteSurveyTemplate,
  fetchSessionFeedbackResponses,
  fetchSurveyResponses,
  fetchSurveyTemplate,
  fetchSurveyTemplates,
  updateSurveyTemplate,
} from "@/services/api/surveys-api";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DescriptionField } from "@/components/shared/description-field";

/**
 * Surveys & Feedback.
 *
 * Two tabs over one subject: the FORMS an admin writes, and the ANSWERS
 * learners gave. They are one page because editing a question and reading
 * what it collected are the same job seen from two ends — and because the
 * response count on a template card is the thing that makes an admin click
 * through.
 *
 * Three templates are seeded per organization and cannot be deleted: a
 * course's CATEGORY resolves to one of them by key (Technical → technical,
 * Compliance → compliance, everything else → standard), so deleting one would
 * leave every course in its category resolving to nothing. Their questions
 * and their wording are fully editable, which is what the owner asked for.
 *
 * WHICH form a given course shows is answered by the API, never recomputed
 * here — a second copy of the resolution rule would be free to drift from the
 * one the learner actually gets.
 */

/** Lucide names from the catalogue, mapped here — the catalogue stays data
 *  (§10.3.1.6). `Type` is the text icon and does not shadow anything. */
const QUESTION_ICON = {
  Star,
  AlignLeft,
  CircleDot,
  ToggleLeft,
  Type,
};

const TABS = ["templates", "responses"];

const EMPTY_QUESTION = {
  question_type: "rating",
  prompt: "",
  options: [],
  is_required: false,
};

export function AdminSurveysContent() {
  const t = useTranslations("adminEngage.surveys");
  const [tab, setTab] = useState("templates");
  const [templates, setTemplates] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchSurveyTemplates();
      setTemplates(data.templates || []);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("err.loadTemplates"));
      setTemplates([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function openEditor(templateId) {
    try {
      const data = await fetchSurveyTemplate(templateId);
      setEditing(data.template);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("err.openForm"));
    }
  }

  function openCreate() {
    setEditing({
      id: null,
      key: null,
      name: "",
      description: "",
      is_system: false,
      is_active: true,
      questions: [{ ...EMPTY_QUESTION }],
    });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteSurveyTemplate(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("err.deleteForm"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box className="space-y-4">
      {error && (
        <Box className="border border-danger/40 bg-danger/10 px-3 py-2">
          <Text as="p" className="text-[13px] text-danger">{error}</Text>
        </Box>
      )}

      <Box className="flex border border-line bg-surface-2">
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={cn(
              "flex-1 cursor-pointer border-b-2 px-3 py-2.5 text-[13px] transition-colors",
              tab === key
                ? "border-navy bg-surface font-bold text-ink"
                : "border-transparent font-semibold text-text-3 hover:bg-surface hover:text-ink",
            )}
          >
            {t(`tab.${key}`)}
          </button>
        ))}
      </Box>

      {tab === "templates" && (
        <TemplatesTab
          templates={templates}
          onEdit={openEditor}
          onCreate={openCreate}
          onDelete={setDeleteTarget}
        />
      )}
      {tab === "responses" && <ResponsesView />}

      {editing && (
        <TemplateEditor
          template={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}

      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("delete.title", { name: deleteTarget?.name ?? "" })}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <Box className="space-y-2 text-[13px]">
                <Text as="p">
                  {deleteTarget?.course_count
                    ? t("delete.courses", { count: deleteTarget.course_count })
                    : t("delete.noCourses")}
                </Text>
                <Text as="p">
                  {deleteTarget?.response_count
                    ? t("delete.answers", { count: deleteTarget.response_count })
                    : t("delete.noAnswers")}
                </Text>
              </Box>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmDelete();
              }}
              disabled={busy}
              className="bg-danger text-white hover:bg-danger/90"
            >
              {busy ? t("deleting") : t("deleteForm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Box>
  );
}

/* ───────────────────────────── Templates ───────────────────────────── */

function TemplatesTab({ templates, onEdit, onCreate, onDelete }) {
  const t = useTranslations("adminEngage.surveys");
  if (!templates) {
    return (
      <Box className="grid gap-3 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-44 w-full" />
        ))}
      </Box>
    );
  }

  return (
    <Box className="space-y-3">
      <Box className="flex items-center justify-between">
        <Text as="p" className="text-[13px] text-text-2">
          {t("formCount", { count: templates.length })}
        </Text>
        <Button size="sm" onClick={onCreate} className="cursor-pointer">
          <Plus className="mr-1.5 size-4" /> {t("newForm")}
        </Button>
      </Box>

      <Box className="grid gap-3 lg:grid-cols-3">
        {templates.map((t) => (
          <TemplateCard key={t.id} template={t} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </Box>
    </Box>
  );
}

function TemplateCard({ template, onEdit, onDelete }) {
  const t = useTranslations("adminEngage.surveys");
  return (
    <Box className="flex flex-col border border-line bg-surface">
      <Box className="flex items-start justify-between gap-2 border-b border-line px-3 py-2.5">
        <Box className="min-w-0">
          <Text as="h3" className="truncate text-[13px] font-bold text-ink">
            {template.name}
          </Text>
          <Text as="p" className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-text-3">
            {template.categories.length > 0
              ? template.categories.join(" · ")
              : t("onlyPicked")}
          </Text>
        </Box>
        {template.is_system ? (
          <Badge variant="outline" className="shrink-0 gap-1 text-[10px]">
            <Lock className="size-3" /> {t("builtIn")}
          </Badge>
        ) : null}
      </Box>

      <Box className="flex-1 px-3 py-2.5">
        <Text as="p" className="line-clamp-2 min-h-[2.75rem] text-[12px] leading-relaxed text-text-2">
          {template.description || ""}
        </Text>
        <Box className="mt-2 grid grid-cols-3 gap-2 border-t border-line pt-2">
          <Stat label={t("stat.questions")} value={template.question_count} />
          <Stat label={t("stat.courses")} value={template.course_count || "—"} />
          <Stat label={t("stat.answers")} value={template.response_count || "—"} />
        </Box>
      </Box>

      <Box className="flex gap-2 border-t border-line px-3 py-2">
        <Button
          size="sm"
          variant="outline"
          className="flex-1 cursor-pointer"
          onClick={() => onEdit(template.id)}
        >
          {t("editQuestions")}
        </Button>
        <Button
          size="icon"
          variant="outline"
          className={cn(
            "size-8 cursor-pointer",
            template.is_system && "cursor-not-allowed opacity-50",
          )}
          disabled={template.is_system}
          onClick={() => onDelete(template)}
          title={
            template.is_system
              ? t("builtInNoDeleteTitle")
              : t("deleteNamed", { name: template.name })
          }
          aria-label={
            template.is_system
              ? t("builtInNoDelete")
              : t("deleteNamed", { name: template.name })
          }
        >
          <Trash2 className="size-4" />
        </Button>
      </Box>
    </Box>
  );
}

function Stat({ label, value }) {
  return (
    <Box>
      <Text as="p" className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-3">
        {label}
      </Text>
      <Text as="p" className="text-[15px] font-bold text-ink">{value}</Text>
    </Box>
  );
}

/* ───────────────────────── The question builder ─────────────────────── */

function TemplateEditor({ template, onClose, onSaved }) {
  const t = useTranslations("adminEngage.surveys");
  const format = useAppFormatter();
  const [name, setName] = useState(template.name);
  const [description, setDescription] = useState(template.description || "");
  const [questions, setQuestions] = useState(
    (template.questions || []).map((q) => ({
      question_type: q.question_type,
      prompt: q.prompt,
      options: q.options || [],
      is_required: !!q.is_required,
    })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const isNew = !template.id;

  function patch(index, next) {
    setQuestions((qs) => qs.map((q, i) => (i === index ? { ...q, ...next } : q)));
  }

  function move(index, delta) {
    setQuestions((qs) => {
      const target = index + delta;
      if (target < 0 || target >= qs.length) return qs;
      const copy = [...qs];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = {
        name: name.trim(),
        description: description.trim() || null,
        questions: questions.map((q) => ({
          question_type: q.question_type,
          prompt: q.prompt.trim(),
          // Only `choice` carries a list; sending one on any other type would
          // store a field the learner never sees.
          ...(q.question_type === "choice"
            ? { options: q.options.map((o) => o.trim()).filter(Boolean) }
            : {}),
          is_required: !!q.is_required,
        })),
      };
      if (isNew) await createSurveyTemplate(body);
      else await updateSurveyTemplate(template.id, body);
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("err.saveForm"));
      setSaving(false);
    }
  }

  const blocked = useMemo(() => {
    if (!name.trim()) return t("blocked.name");
    if (questions.length === 0) return t("blocked.questions");
    if (questions.some((q) => !q.prompt.trim())) return t("blocked.wording");
    if (
      questions.some(
        (q) =>
          q.question_type === "choice" &&
          q.options.map((o) => o.trim()).filter(Boolean).length < 2,
      )
    ) {
      return t("blocked.choices");
    }
    return null;
  }, [name, questions, t]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        <DialogHeader className="surface-dark px-4 py-3">
          <DialogTitle className="text-white">
            {isNew ? t("newFormTitle") : template.name}
          </DialogTitle>
          {template.is_system && (
            <Text as="p" className="mt-1 text-[12px] text-accent-soft">
              {t("builtInNote", { categories: format.list(template.categories.map((c) => c.toLowerCase()), { type: "conjunction" }) })}
            </Text>
          )}
        </DialogHeader>

        <Box className="space-y-4 px-4 py-4">
          {error && (
            <Box className="border border-danger/40 bg-danger/10 px-3 py-2">
              <Text as="p" className="text-[13px] text-danger">{error}</Text>
            </Box>
          )}

          <Box className="space-y-1.5">
            <Text as="label" className="text-[12px] font-semibold text-ink">{t("formName")}</Text>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </Box>

          <DescriptionField
            value={description}
            onChange={setDescription}
            label={t("purpose")}
          />

          <Box className="space-y-2">
            <Box className="flex items-center justify-between">
              <Text as="p" className="text-[12px] font-semibold text-ink">
                {t("questionsCount", { count: questions.length, max: MAX_TEMPLATE_QUESTIONS })}
              </Text>
              <Button
                size="sm"
                variant="outline"
                className="cursor-pointer"
                disabled={questions.length >= MAX_TEMPLATE_QUESTIONS}
                onClick={() => setQuestions((qs) => [...qs, { ...EMPTY_QUESTION }])}
                title={
                  questions.length >= MAX_TEMPLATE_QUESTIONS
                    ? t("limitTitle", { max: MAX_TEMPLATE_QUESTIONS })
                    : t("addQuestionTitle")
                }
              >
                <Plus className="mr-1.5 size-4" /> {t("addQuestion")}
              </Button>
            </Box>

            {questions.map((q, i) => (
              <QuestionRow
                key={i}
                index={i}
                question={q}
                total={questions.length}
                onPatch={(next) => patch(i, next)}
                onMove={(d) => move(i, d)}
                onRemove={() => setQuestions((qs) => qs.filter((_, j) => j !== i))}
              />
            ))}
          </Box>
        </Box>

        {/* p-0 above means the footer's own -mx-4 -mb-4 has nothing to cancel,
            so it is reset — without this the footer is 16px wider than the
            dialog and gives it a horizontal scrollbar (§10.3.1.11). */}
        <DialogFooter className="mx-0 mb-0 border-t border-line bg-surface-2 px-4 py-3">
          <Box className="mr-auto">
            {blocked && (
              <Text as="p" className="text-[12px] text-text-3">{blocked}</Text>
            )}
          </Box>
          <Button variant="outline" onClick={onClose} disabled={saving} className="cursor-pointer">
            {t("cancel")}
          </Button>
          <Button
            onClick={save}
            disabled={saving || !!blocked}
            className="cursor-pointer"
            title={blocked || undefined}
          >
            {saving ? t("saving") : isNew ? t("createForm") : t("saveForm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function QuestionRow({ index, question, total, onPatch, onMove, onRemove }) {
  const t = useTranslations("adminEngage.surveys");
  const def = FEEDBACK_QUESTION_TYPES[question.question_type];
  const Icon = QUESTION_ICON[def?.icon] ?? Type;

  return (
    <Box className="border border-line bg-surface-2 p-2.5">
      <Box className="flex items-start gap-2">
        <Box className="mt-1.5 flex size-7 shrink-0 items-center justify-center border border-line bg-surface">
          <Icon className="size-3.5 text-accent-blue" />
        </Box>

        <Box className="min-w-0 flex-1 space-y-2">
          <Input
            value={question.prompt}
            onChange={(e) => onPatch({ prompt: e.target.value })}
            placeholder={t("questionN", { n: index + 1 })}
            maxLength={300}
          />

          <Box className="flex flex-wrap items-center gap-2">
            <Select
              value={question.question_type}
              onValueChange={(v) =>
                onPatch({
                  question_type: v,
                  // An open text question is never required — a mandatory
                  // essay is how a form gets abandoned. The API enforces it
                  // too; this keeps the switch from lying on screen.
                  is_required: v === "text" ? false : question.is_required,
                  options: v === "choice" ? question.options : [],
                })
              }
            >
              <SelectTrigger className="h-8 w-[170px] text-[12px]">
                {/* SelectValue renders the raw value without children. */}
                <SelectValue>{FEEDBACK_QUESTION_TYPES[question.question_type] ? t(`type.${question.question_type}.label`) : t("question")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {FEEDBACK_QUESTION_TYPE_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {t(`type.${id}.label`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Box className="flex items-center gap-1.5">
              <Switch
                checked={!!question.is_required}
                disabled={question.question_type === "text"}
                onCheckedChange={(v) => onPatch({ is_required: v })}
                aria-label={t("required")}
              />
              <Text
                as="span"
                className={cn(
                  "text-[12px]",
                  question.question_type === "text" ? "text-text-3" : "text-text-2",
                )}
                title={
                  question.question_type === "text"
                    ? t("textNeverRequired")
                    : undefined
                }
              >
                {t("required")}
              </Text>
            </Box>

            <Box className="ml-auto flex items-center gap-1">
              <IconButton
                icon={ArrowUp}
                label={t("moveUp")}
                disabled={index === 0}
                onClick={() => onMove(-1)}
              />
              <IconButton
                icon={ArrowDown}
                label={t("moveDown")}
                disabled={index === total - 1}
                onClick={() => onMove(1)}
              />
              <IconButton
                icon={Trash2}
                label={t("removeQuestion")}
                destructive
                onClick={onRemove}
              />
            </Box>
          </Box>

          <Text as="p" className="text-[11px] text-text-3">{def ? t(`type.${question.question_type}.help`) : null}</Text>

          {question.question_type === "choice" && (
            <OptionsEditor
              options={question.options}
              onChange={(options) => onPatch({ options })}
            />
          )}
          {question.question_type === "likert" && (
            <Text as="p" className="text-[11px] text-text-3">
              {t("answersList", { list: [0, 1, 2, 3, 4].map((i) => t(`likert.${i}`)).join(" · ") })}
            </Text>
          )}
        </Box>
      </Box>
    </Box>
  );
}

function OptionsEditor({ options, onChange }) {
  const t = useTranslations("adminEngage.surveys");
  return (
    <Box className="space-y-1.5 border-l-2 border-line pl-2.5">
      {options.map((o, i) => (
        <Box key={i} className="flex items-center gap-1.5">
          <Input
            value={o}
            onChange={(e) =>
              onChange(options.map((x, j) => (j === i ? e.target.value : x)))
            }
            placeholder={t("choiceN", { n: i + 1 })}
            className="h-8 text-[12px]"
            maxLength={100}
          />
          <IconButton
            icon={X}
            label={t("removeChoice", { n: i + 1 })}
            onClick={() => onChange(options.filter((_, j) => j !== i))}
          />
        </Box>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="h-7 cursor-pointer text-[12px]"
        disabled={options.length >= 10}
        onClick={() => onChange([...options, ""])}
      >
        <Plus className="mr-1 size-3" /> {t("addChoice")}
      </Button>
    </Box>
  );
}

/** A square icon action. Every one carries `title` AND `aria-label`
 *  (§10.3.1.2) — a bare glyph in a button is an unlabelled control. */
function IconButton({ icon: Icon, label, onClick, disabled, destructive }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={cn(
        "flex size-7 items-center justify-center border border-line bg-surface text-text-2 transition-colors",
        disabled
          ? "cursor-not-allowed opacity-40"
          : destructive
            ? "cursor-pointer hover:border-danger hover:bg-danger hover:text-white"
            : "cursor-pointer hover:border-accent-blue hover:bg-accent-blue hover:text-white",
      )}
    >
      <Icon className="size-3.5" />
    </button>
  );
}

/* ───────────────────────────── Responses ───────────────────────────── */

/**
 * Two kinds of feedback, kept apart because they are different forms with
 * different audiences (§10.3.1.25): course feedback answers the admin's own
 * template; session feedback is three fixed ratings and a comment, anonymous
 * to the trainer but named here (2026-11-27).
 */
function ResponsesView() {
  const t = useTranslations("adminEngage.surveys");
  const [kind, setKind] = useState("course");
  return (
    <Box className="space-y-3">
      <Box className="inline-flex rounded-md border border-line bg-surface p-0.5" role="tablist" aria-label={t("kindOfFeedback")}>
        {[
          { key: "course", label: t("courseFeedback") },
          { key: "session", label: t("sessionFeedback") },
        ].map((k) => (
          <button
            key={k.key}
            type="button"
            role="tab"
            aria-selected={kind === k.key}
            onClick={() => setKind(k.key)}
            className={cn(
              "cursor-pointer rounded px-3 py-1.5 text-[12.5px] font-medium transition-colors",
              kind === k.key ? "bg-navy text-white" : "text-text-2 hover:text-ink",
            )}
          >
            {k.label}
          </button>
        ))}
      </Box>
      {kind === "course" ? <ResponsesTab /> : <SessionResponsesTab />}
    </Box>
  );
}

/**
 * Session feedback, one row per session (owner, 2026-12-03): the session,
 * its trainer and date, its OVERALL rating and the three averages behind it.
 * Opening a row loads that session's responses, each learner named with
 * their three ratings and comment, so an admin reads a session's verdict
 * first and the people behind it on demand. Lowest-rated first is one click
 * away on the sort; newest first is the default.
 */
function SessionResponsesTab() {
  const t = useTranslations("adminEngage.surveys");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const [sort, setSort] = useState("recent");

  useEffect(() => {
    let cancelled = false;
    fetchSessionFeedbackResponses({ limit: 1 })
      .then((res) => { if (!cancelled) { setData(res); setError(null); } })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : t("err.loadSession"));
          setData({ responses: [], total: 0, sessions: [], summary: null });
        }
      });
    return () => { cancelled = true; };
  }, []);

  if (!data) {
    return (
      <Box className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
      </Box>
    );
  }
  if (error) {
    return (
      <Box className="border border-danger/40 bg-danger/10 px-3 py-2">
        <Text as="p" className="text-[13px] text-danger">{error}</Text>
      </Box>
    );
  }
  if (data.total === 0) {
    return (
      <Box className="border border-dashed border-line-strong bg-surface px-4 py-10 text-center">
        <MessageSquare className="mx-auto size-8 text-text-3" />
        <Text as="p" className="mt-2 text-[13px] font-semibold text-ink">{t("noSessionFeedback")}</Text>
        <Text as="p" className="mx-auto mt-1 max-w-md text-[12px] text-text-2">
          {t("noSessionFeedbackBody")}
        </Text>
      </Box>
    );
  }

  const sessions = [...(data.sessions ?? [])];
  if (sort === "lowest") sessions.sort((a, b) => (a.overall ?? 6) - (b.overall ?? 6));

  return (
    <Box className="space-y-3" data-testid="session-feedback-responses">
      <Box className="flex flex-wrap items-center justify-between gap-2">
        <Text as="p" className="text-[13px] text-text-2">
          {t("sessionsRated", { count: sessions.length })}
          {" · "}
          {t("responses", { count: data.total })}
          {" · "}
          <Text as="span" className="text-text-3">{t("namedSession")}</Text>
        </Text>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="h-8 w-[190px] text-[12px]" aria-label={t("sortSessions")}>
            <SelectValue>{sort === "lowest" ? t("sortLowest") : t("sortRecent")}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="recent">{t("sortRecent")}</SelectItem>
            <SelectItem value="lowest">{t("sortLowest")}</SelectItem>
          </SelectContent>
        </Select>
      </Box>

      <Box as="ul" className="space-y-2">
        {sessions.map((x) => (
          <SessionFeedbackRow
            key={x.id}
            session={x}
            open={open === x.id}
            onToggle={() => setOpen((o) => (o === x.id ? null : x.id))}
          />
        ))}
      </Box>
    </Box>
  );
}

function SessionFeedbackRow({ session: x, open, onToggle }) {
  const t = useTranslations("adminEngage.surveys");
  const locale = useLocale();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || rows) return;
    fetchSessionFeedbackResponses({ sessionId: x.id, limit: 100 })
      .then((res) => setRows(res.responses ?? []))
      .catch((err) => setError(err instanceof ApiError ? err.message : t("err.loadSession")));
  }, [open, rows, x.id]);

  const panelId = `session-feedback-${x.id}`;
  return (
    <Box as="li" className="border border-line bg-surface">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full cursor-pointer flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5 text-start hover:bg-surface-2/60"
      >
        <Box className="min-w-0 flex-1">
          <Text as="p" className="truncate text-[13.5px] font-bold text-ink">{x.title}</Text>
          <Text as="p" className="truncate text-[11.5px] text-text-2">
            {[x.date ? formatDate(x.date, locale) : null, x.trainer].filter(Boolean).join(" · ")}
          </Text>
        </Box>
        <Box className="flex items-center gap-4">
          <Box className="text-end">
            <Text as="p" className="text-[10.5px] uppercase tracking-wide text-text-3">{t("rate.overall")}</Text>
            <Text as="p" className="text-[15px] font-bold text-ink">{x.overall == null ? "\u2014" : `${x.overall} / 5`}</Text>
          </Box>
          <Text as="span" className="hidden text-[11.5px] text-text-2 md:inline">
            {t("rate.content")} {x.content ?? "\u2014"} · {t("rate.trainer")} {x.trainer_rating ?? "\u2014"} · {t("rate.delivery")} {x.delivery ?? "\u2014"}
          </Text>
          <Text as="span" className="chip chip-idle text-[11px]">{t("responses", { count: x.responses })}</Text>
          <ChevronDown aria-hidden className={cn("size-4 text-text-3 transition-transform", open && "rotate-180")} />
        </Box>
      </button>

      {open && (
        <Box id={panelId} className="border-t border-line">
          {error ? (
            <Text as="p" className="px-3 py-2 text-[13px] text-danger">{error}</Text>
          ) : !rows ? (
            <Box className="space-y-2 p-3"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></Box>
          ) : (
            rows.map((r) => (
              <Box key={r.id} className="border-b border-line px-3 py-2.5 last:border-0">
                <Box className="flex flex-wrap items-center justify-between gap-2">
                  <Text as="p" className="truncate text-[13px] font-bold text-ink">
                    {r.learner_name}
                    <Text as="span" className="ml-2 font-normal text-text-3">{r.department || "\u2014"}</Text>
                  </Text>
                  <Text as="p" className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-3">
                    {formatDate(r.submitted_at, locale)}
                  </Text>
                </Box>
                <Box className="mt-1.5 grid gap-2 sm:grid-cols-3">
                  {[[t("rate.content"), r.ratings.content], [t("rate.trainer"), r.ratings.trainer], [t("rate.delivery"), r.ratings.delivery]].map(([label, v]) => (
                    <Box key={label}>
                      <Text as="p" className="text-[12px] text-text-2">{label}</Text>
                      <RatingValue value={v} />
                    </Box>
                  ))}
                </Box>
                <Text as="p" className={cn("mt-1.5 text-[13px]", r.comment ? "text-ink" : "text-text-3")}>
                  {r.comment || t("noComment")}
                </Text>
              </Box>
            ))
          )}
        </Box>
      )}
    </Box>
  );
}

function ResponsesTab() {
  const t = useTranslations("adminEngage.surveys");
  const [data, setData] = useState(null);
  const [courseId, setCourseId] = useState("all");
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setData(null);
      try {
        const res = await fetchSurveyResponses({
          courseId: courseId === "all" ? undefined : Number(courseId),
        });
        if (!cancelled) {
          setData(res);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : t("err.loadAnswers"));
          setData({ responses: [], total: 0 });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  /**
   * The course filter is built from the responses already on screen rather
   * than from a second query, so it can never offer a course with nothing
   * behind it — the rule the KPI tiles follow (§10.3.1.8). When a filter is
   * active the list is one course, so the full set is kept from the unfiltered
   * load.
   */
  const [courses, setCourses] = useState([]);
  useEffect(() => {
    if (courseId === "all" && data?.responses) {
      const seen = new Map();
      for (const r of data.responses) seen.set(r.course_id, r.course_name);
      setCourses([...seen].map(([id, name]) => ({ id, name })));
    }
  }, [courseId, data]);

  if (!data) {
    return (
      <Box className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </Box>
    );
  }

  if (error) {
    return (
      <Box className="border border-danger/40 bg-danger/10 px-3 py-2">
        <Text as="p" className="text-[13px] text-danger">{error}</Text>
      </Box>
    );
  }

  if (data.total === 0 && courseId === "all") {
    return (
      <Box className="border border-dashed border-line-strong bg-surface px-4 py-10 text-center">
        <MessageSquare className="mx-auto size-8 text-text-3" />
        <Text as="p" className="mt-2 text-[13px] font-semibold text-ink">
          {t("noFeedback")}
        </Text>
        <Text as="p" className="mx-auto mt-1 max-w-md text-[12px] text-text-2">
          {t("noFeedbackBody")}
        </Text>
      </Box>
    );
  }

  return (
    <Box className="space-y-3">
      <Box className="flex flex-wrap items-center justify-between gap-2">
        <Text as="p" className="text-[13px] text-text-2">
          {t("answersCount", { count: data.total })}
          {" · "}
          <Text as="span" className="text-text-3">
            {t("namedAdmin")}
          </Text>
        </Text>
        {courses.length > 1 && (
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger className="h-8 w-[240px] text-[12px]">
              <SelectValue>
                {courseId === "all"
                  ? t("allCourses")
                  : (courses.find((c) => String(c.id) === courseId)?.name ??
                    t("allCourses"))}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("allCourses")}</SelectItem>
              {courses.map((c) => (
                <SelectItem key={c.id} value={String(c.id)}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Box>

      {data.responses.map((r) => (
        <ResponseCard key={r.id} response={r} />
      ))}
    </Box>
  );
}

function ResponseCard({ response }) {
  const t = useTranslations("adminEngage.surveys");
  const locale = useLocale();
  return (
    <Box className="border border-line bg-surface">
      <Box className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2 px-3 py-2">
        <Box className="min-w-0">
          <Text as="p" className="truncate text-[13px] font-bold text-ink">
            {response.learner_name}
            <Text as="span" className="ml-2 font-normal text-text-3">
              {response.department || "—"}
            </Text>
          </Text>
          <Text as="p" className="truncate text-[11px] text-text-2">
            {response.course_name}
            {response.template_name ? ` · ${response.template_name}` : ""}
          </Text>
        </Box>
        <Text as="p" className="font-mono text-[10px] uppercase tracking-[0.12em] text-text-3">
          {formatDate(response.submitted_at, locale)}
        </Text>
      </Box>

      <Box className="divide-y divide-line">
        {response.answers.map((a) => (
          <Box key={a.question_id} className="px-3 py-2">
            <Text as="p" className="text-[12px] text-text-2">{a.prompt}</Text>
            <Box className="mt-0.5">
              {a.question_type === "rating" ? (
                <RatingValue value={a.answer} />
              ) : (
                <Text
                  as="p"
                  className={cn(
                    "text-[13px]",
                    a.answer === null ? "text-text-3" : "font-semibold text-ink",
                  )}
                >
                  {a.answer === null ? t("notAnswered") : String(a.answer)}
                </Text>
              )}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function RatingValue({ value }) {
  const t = useTranslations("adminEngage.surveys");
  if (value === null || value === undefined) {
    return <Text as="p" className="text-[13px] text-text-3">{t("notAnswered")}</Text>;
  }
  return (
    <Box className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            "size-3.5",
            n <= Number(value) ? "fill-accent-blue text-accent-blue" : "text-line-strong",
          )}
        />
      ))}
      <Text as="span" className="ml-1 text-[12px] font-semibold text-ink">
        {value}/5
      </Text>
    </Box>
  );
}

/** The API sends real ISO here, so `new Date()` is safe — unlike a raw
 *  Postgres timestamp, which carries a space and a `+00` it rejects. */
function formatDate(iso, locale) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(locale === "en" ? undefined : locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
