"use client";

import { isLockedError } from "@/lib/due-date-extensions";
import { CourseLockedNotice } from "@/components/learner/more-time-dialog";
import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  ClipboardList,
  CheckCircle2,
  XCircle,
  Trophy,
  RotateCcw,
  Send,
  Clock,
  ArrowRight,
} from "lucide-react";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import {
  fetchAssessment,
  submitAssessmentAttempt,
  fetchAssessmentAttempts,
} from "@/services/api/learner/learner-api";
import { apiClient } from "@/lib/api-client";
import { courseBasePath, previewEndpoints } from "@/lib/course-preview";

/**
 * The answer a person has given, by question type. Kept in one map keyed by
 * question id; the value's shape depends on the type:
 *   mcq / truefalse  an option id
 *   multiselect      an array of option ids
 *   fillblank        the typed text
 *   matching         { [left item]: chosen right item }
 */
function isAnswered(question, value) {
  if (value === undefined || value === null) return false;
  switch (question.question_type) {
    case "multiselect":
      return Array.isArray(value) && value.length > 0;
    case "fillblank":
      return typeof value === "string" && value.trim().length > 0;
    case "matching": {
      const left = question.match_left || [];
      return left.length > 0 && left.every((item) => value[item]);
    }
    default:
      return true;
  }
}

/** The optional picture on a question, shown above the answers. */
function QuestionImage({ question, className }) {
  if (!question.image_url) return null;
  return (
    <Box className={cn("relative h-[280px] w-full overflow-hidden border border-line bg-surface-2", className)}>
      <Image
        src={question.image_url}
        alt=""
        fill
        sizes="(min-width: 768px) 640px, 100vw"
        unoptimized
        className="object-contain"
      />
    </Box>
  );
}

/** The author's note on a question, shown only once the attempt is submitted. */
function QuestionExplanation({ text, className }) {
  const t = useTranslations("lessons.assessment");
  if (!text) return null;
  return (
    <Box className={cn("border border-line bg-surface-2 px-3 py-2", className)}>
      <Text as="p" className="text-[12.5px] leading-relaxed text-text-2">
        <Text as="span" className="font-semibold text-ink">{t("why")} </Text>
        {text}
      </Text>
    </Box>
  );
}

/** The request body entry for one question (see AnswerDto on the server). */
function toAnswer(question, value) {
  const base = { question_id: question.id };
  switch (question.question_type) {
    case "multiselect":
      return { ...base, selected_option_ids: value.map(Number) };
    case "fillblank":
      return { ...base, answer: value.trim() };
    case "matching":
      return {
        ...base,
        pairs: (question.match_left || []).map((left) => ({ left, right: value[left] })),
      };
    default:
      return { ...base, selected_option_id: Number(value) };
  }
}

const selectCls =
  "w-full rounded-md border border-line bg-surface px-2 py-1.5 text-[13px] text-ink sm:w-56";

function QuestionInput({ question: q, value, onChange }) {
  const t = useTranslations("lessons.assessment");
  if (q.question_type === "fillblank") {
    return (
      <Box className="ms-10">
        <Label htmlFor={`q${q.id}-answer`} className="sr-only">{t("yourAnswerLabel")}</Label>
        <Input
          id={`q${q.id}-answer`}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t("typeAnswer")}
          maxLength={1000}
          autoComplete="off"
        />
      </Box>
    );
  }

  if (q.question_type === "matching") {
    const chosen = value || {};
    return (
      <Box className="ms-10 space-y-2">
        {(q.match_left || []).map((left, i) => (
          <Box key={left} className="flex flex-col gap-1.5 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
            <Label htmlFor={`q${q.id}-m${i}`} className="text-sm font-normal">{left}</Label>
            <select
              id={`q${q.id}-m${i}`}
              className={selectCls}
              value={chosen[left] ?? ""}
              onChange={(e) => onChange({ ...chosen, [left]: e.target.value })}
            >
              <option value="">{t("chooseMatch")}</option>
              {(q.match_right || []).map((right) => (
                <option key={right} value={right}>{right}</option>
              ))}
            </select>
          </Box>
        ))}
      </Box>
    );
  }

  if (q.question_type === "multiselect") {
    const selected = Array.isArray(value) ? value : [];
    return (
      <Box className="ms-10 space-y-2">
        <Text as="p" className="text-xs text-muted-foreground">{t("selectAll")}</Text>
        {q.options.map((opt) => {
          const checked = selected.includes(opt.id);
          return (
            <Box key={opt.id} className={`flex items-center gap-3 p-3 rounded-lg border transition-all hover:border-navy/20 hover:bg-paper-cream ${checked ? "border-navy/20 bg-paper-cream" : "border-border"}`}>
              <Checkbox
                id={`q${q.id}-o${opt.id}`}
                checked={checked}
                onCheckedChange={(on) =>
                  onChange(on ? [...selected, opt.id] : selected.filter((id) => id !== opt.id))
                }
              />
              <Label htmlFor={`q${q.id}-o${opt.id}`} className="text-sm cursor-pointer flex-1 font-normal">
                {opt.option_text}
              </Label>
            </Box>
          );
        })}
      </Box>
    );
  }

  return (
    <RadioGroup
      value={value ? String(value) : ""}
      onValueChange={(val) => onChange(Number(val))}
      className="space-y-2 ms-10"
    >
      {q.options.map((opt) => (
        <Box key={opt.id} className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all hover:border-navy/20 hover:bg-paper-cream ${String(value) === String(opt.id) ? "border-navy/20 bg-paper-cream" : "border-border"}`}>
          <RadioGroupItem value={String(opt.id)} id={`q${q.id}-o${opt.id}`} />
          <Label htmlFor={`q${q.id}-o${opt.id}`} className="text-sm cursor-pointer flex-1 font-normal">
            {opt.option_text}
          </Label>
        </Box>
      ))}
    </RadioGroup>
  );
}

/** Review line for the answer-based types, which have no options to list. */
function TextAnswerReview({ review }) {
  const t = useTranslations("lessons.assessment");
  if (review.question_type === "fillblank") {
    return (
      <Text as="p" className="text-sm text-ink/70">
        {t.rich("expectedAnswer", {
          answer: review.correct_answer,
          b: (chunks) => <span className="font-medium text-navy">{chunks}</span>,
        })}
      </Text>
    );
  }
  const pairs = String(review.correct_answer || "")
    .split(/[\n;]/)
    .map((entry) => entry.split("=").map((part) => part.trim()))
    .filter((parts) => parts.length >= 2 && parts[0] && parts[1]);
  return (
    <Box className="space-y-1">
      <Text as="p" className="text-xs text-muted-foreground">{t("correctMatches")}</Text>
      {pairs.map(([left, ...rest]) => (
        <Text as="p" key={left} className="text-sm text-ink/70">
          {left} <span className="text-muted-foreground">{t("matchTo")}</span> <span className="font-medium text-navy">{rest.join("=")}</span>
        </Text>
      ))}
    </Box>
  );
}

function LoadingSkeleton() {
  return (
    <Box className="space-y-4">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-28 w-full rounded-xl" />
      {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-xl" />)}
    </Box>
  );
}

function ResultView({ result, assessment, questions, optionMap, onRetake, courseId, preview = false }) {
  const t = useTranslations("lessons.assessment");
  const router = useRouter();
  const passed = result.is_passed;

  return (
    <Box className="space-y-5">
      {/* ── Result Hero ── */}
      <Card className={`overflow-hidden`}>
        <Box className={`h-2 ${passed ? "bg-navy" : "bg-navy"}`} />
        <CardContent className="p-6 text-center">
          <Box className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center mb-4 ${passed ? "bg-paper-cream" : "bg-error/10"}`}>
            {passed
              ? <Trophy className="h-10 w-10 text-navy" />
              : <XCircle className="h-10 w-10 text-error" />
            }
          </Box>
          <Text as="h2" className="text-2xl font-bold mb-1">
            {passed ? t("congratulations") : t("keepTrying")}
          </Text>
          <Text as="p" className="text-muted-foreground text-sm mb-4">
            {passed
              ? t("passedMessage")
              : t("failedMessage", { score: assessment.passing_score })
            }
          </Text>

          <Box className="flex items-center justify-center gap-6 mb-5">
            <Box className="text-center">
              <Text as="h3" className="text-3xl font-bold">{result.percentage}%</Text>
              <Text as="span" className="text-xs text-muted-foreground">{t("yourScore")}</Text>
            </Box>
            <Separator orientation="vertical" className="h-10" />
            <Box className="text-center">
              <Text as="h3" className="text-3xl font-bold">{result.score}/{result.total_questions}</Text>
              <Text as="span" className="text-xs text-muted-foreground">{t("correct")}</Text>
            </Box>
            <Separator orientation="vertical" className="h-10" />
            <Box className="text-center">
              <Text as="h3" className="text-3xl font-bold">{assessment.passing_score}%</Text>
              <Text as="span" className="text-xs text-muted-foreground">{t("passMark")}</Text>
            </Box>
          </Box>

          <Box className="flex items-center justify-center gap-3 flex-wrap">
            <Button variant="outline" size="sm" onClick={() => router.push(courseBasePath(courseId, preview))}>
              <ArrowLeft className="h-3.5 w-3.5 me-1.5 rtl:-scale-x-100" />
              {t("backToCourse")}
            </Button>
            <Button
              size="sm"
              onClick={onRetake}
              className="bg-navy hover:bg-navy-soft text-paper"
            >
              <RotateCcw className="h-3.5 w-3.5 me-1.5" />
              {t("retake")}
            </Button>
          </Box>
        </CardContent>
      </Card>

      {/* ── Answer Review (only on pass) ── */}
      {passed ? (
        <Box>
          <Text as="h3" className="text-base font-semibold mb-3">{t("answerReview")}</Text>
          <Box className="space-y-3">
            {result.questions_review.map((qr, idx) => {
              const question = questions.find((q) => q.id === qr.question_id);
              if (!question) return null;
              const selectedIds = qr.selected_option_ids?.length
                ? qr.selected_option_ids
                : qr.selected_option_id != null ? [qr.selected_option_id] : [];
              const correctIds = qr.correct_option_ids?.length
                ? qr.correct_option_ids
                : qr.correct_option_id != null ? [qr.correct_option_id] : [];

              return (
                <Card key={qr.question_id} className={`border-s-4 ${qr.is_correct ? "border-s-emerald-500" : "border-s-red-500"}`}>
                  <CardContent className="p-4">
                    <Box className="flex items-start gap-2 mb-3">
                      {qr.is_correct
                        ? <CheckCircle2 className="h-5 w-5 text-navy shrink-0 mt-0.5" />
                        : <XCircle className="h-5 w-5 text-error shrink-0 mt-0.5" />
                      }
                      <Text as="p" className="text-sm font-semibold">{t("questionNumber", { n: idx + 1 })} {question.question_text}</Text>
                    </Box>
                    <QuestionImage question={question} className="mb-3 ms-7 w-auto" />
                    {question.options.length === 0 ? (
                      <Box className="ms-7">
                        <TextAnswerReview review={qr} />
                      </Box>
                    ) : (
                    <Box className="space-y-1.5 ms-7">
                      {question.options.map((opt) => {
                        const isSelected = selectedIds.includes(opt.id);
                        const isCorrectOpt = correctIds.includes(opt.id);
                        return (
                          <Box
                            key={opt.id}
                            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
                              isCorrectOpt ? "bg-paper-cream text-navy font-medium" :
                              isSelected && !isCorrectOpt ? "bg-error/10 text-error" :
                              "bg-muted/30 text-muted-foreground"
                            }`}
                          >
                            {isCorrectOpt && <CheckCircle2 className="h-3.5 w-3.5 text-navy shrink-0" />}
                            {isSelected && !isCorrectOpt && <XCircle className="h-3.5 w-3.5 text-error shrink-0" />}
                            {!isCorrectOpt && !isSelected && <Box className="w-3.5 h-3.5 shrink-0" />}
                            {opt.option_text}
                            {isSelected && <Badge className="ms-auto text-[10px]">{isCorrectOpt ? t("yourAnswerCorrect") : t("yourAnswer")}</Badge>}
                          </Box>
                        );
                      })}
                    </Box>
                    )}
                    <QuestionExplanation text={qr.explanation} className="mt-3 ms-7" />
                  </CardContent>
                </Card>
              );
            })}
          </Box>
        </Box>
      ) : (
        <Card className="p-6 bg-paper-cream border-border">
          <Box className="flex flex-col items-center text-center gap-3">
            <Box className="w-14 h-14 rounded-full bg-paper-cream flex items-center justify-center">
              <RotateCcw className="h-7 w-7 text-ink/70" />
            </Box>
            <Text as="h3" className="text-base font-semibold text-ink/70">{t("dontGiveUp")}</Text>
            <Text as="p" className="text-sm text-ink/70 max-w-md">
              {t("rewatchHint")}
            </Text>
            <Box className="flex items-center gap-3 mt-2 flex-wrap justify-center">
              <Button variant="outline" size="sm" onClick={() => router.push(courseBasePath(courseId, preview))}>
                <ArrowLeft className="h-3.5 w-3.5 me-1.5 rtl:-scale-x-100" />
                {t("backToCourse")}
              </Button>
              <Button
                size="sm"
                onClick={onRetake}
                className="bg-navy hover:bg-navy-soft text-paper"
              >
                <RotateCcw className="h-3.5 w-3.5 me-1.5" />
                {t("retake")}
              </Button>
            </Box>
          </Box>
        </Card>
      )}
    </Box>
  );
}

/**
 * `preview` is the admin audit mode: the assessment is read from the admin
 * preview endpoint and graded by the preview-attempt route, which stores
 * nothing, so there is no attempt history either.
 */
export function AssessmentContent({ courseId, assessmentId, preview = false }) {
  const t = useTranslations("lessons.assessment");
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState(null);
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [optionMap, setOptionMap] = useState({});
  const [attempts, setAttempts] = useState([]);
  // The attempt begins only on "Start attempt" (learner audit: "Retake" used
  // to drop straight into attempt #4 with all questions open). Nothing is
  // recorded until submit, so this gate is the page's, not the API's.
  const [started, setStarted] = useState(false);
  // Due-date lock (0098): the API answers 403 COURSE_LOCKED_OVERDUE.
  const [dueLocked, setDueLocked] = useState(false);

  const loadData = () => {
    if (!user) return;
    setStarted(false);
    setData(null);
    setResult(null);
    setAnswers({});
    setError(null);
    (preview
      ? apiClient(previewEndpoints.assessment(assessmentId))
      : fetchAssessment({ assessmentId }))
      .then((d) => {
        setData(d);
        const map = {};
        d.questions.forEach((q) => q.options.forEach((o) => { map[o.id] = o; }));
        setOptionMap(map);
      })
      .catch((e) => {
        if (isLockedError(e)) setDueLocked(true);
        setError(e.message);
      });
    if (preview) {
      setAttempts([]);
    } else {
      fetchAssessmentAttempts({ assessmentId })
        .then((d) => setAttempts(d.attempts || []))
        .catch(() => {});
    }
  };

  useEffect(() => { loadData(); }, [user, user, assessmentId, preview]);

  const handleSubmit = async () => {
    const unanswered = data.questions.filter((q) => !isAnswered(q, answers[q.id]));
    if (unanswered.length > 0) {
      setError(t("answerAll", { count: unanswered.length }));
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const answerList = data.questions.map((q) => toAnswer(q, answers[q.id]));
      const res = preview
        ? await apiClient(previewEndpoints.assessmentAttempt(assessmentId), {
            method: "POST",
            body: { answers: answerList },
          })
        : await submitAssessmentAttempt({ assessmentId, answers: answerList });
      setResult(res.result);
      // Preview stores no attempt, so there is no history row to add.
      if (!preview) setAttempts((prev) => [{ id: Date.now(), percentage: res.result.percentage, is_passed: res.result.is_passed, submitted_at: new Date().toISOString() }, ...prev]);
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (!data && !error) return <LoadingSkeleton />;

  if (dueLocked && !data) return <CourseLockedNotice courseHref={`/my-courses/${courseId}`} />;

  if (error && !data) {
    return (
      <Card className="p-8 text-center">
        <Text as="p" className="text-error text-sm">{error}</Text>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => router.push(courseBasePath(courseId, preview))}>
          {t("backToCourse")}
        </Button>
      </Card>
    );
  }

  if (result) {
    return (
      <ResultView
        result={result}
        assessment={data.assessment}
        questions={data.questions}
        optionMap={optionMap}
        onRetake={loadData}
        courseId={courseId}
        preview={preview}
      />
    );
  }

  const { assessment, questions, attempt_count } = data;
  const answered = questions.filter((q) => isAnswered(q, answers[q.id])).length;
  const best = attempts.length ? Math.max(...attempts.map((a) => Number(a.percentage) || 0)) : null;
  // `is_passed` arrives as 1/0 from SQL and true/false from a fresh submit.
  const didPass = (a) => a.is_passed === true || Number(a.is_passed) === 1;
  const passedBefore = attempts.some(didPass);
  const nextAttempt = (attempt_count ?? attempts.length) + 1;

  /* ── Start screen ── what this attempt is, before it starts. */
  if (!started) {
    const facts = [
      { label: t("start.questions"), value: questions.length },
      { label: t("start.toPass"), value: `${assessment.passing_score}%` },
      { label: t("start.attempts"), value: attempts.length },
      { label: t("start.best"), value: best === null ? "\u2013" : `${best}%` },
    ];
    return (
      <Box className="mx-auto max-w-2xl space-y-4">
        <Button variant="ghost" size="sm" onClick={() => router.push(courseBasePath(courseId, preview))} className="w-fit -ms-1">
          <ArrowLeft className="h-4 w-4 me-1.5 rtl:-scale-x-100" />
          {t("backToCourse")}
        </Button>
        <Card className="gap-0 overflow-hidden p-0">
          <Box className="h-1.5 bg-accent-blue" />
          <Box className="p-6">
            <Box className="flex items-start gap-3">
              <Box className="tile-accent flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
                <ClipboardList className="h-5 w-5" />
              </Box>
              <Box className="min-w-0">
                <Text as="h1" className="text-xl font-semibold leading-snug text-ink">{assessment.title}</Text>
                {assessment.description && assessment.description.trim() !== assessment.title.trim() && (
                  <Text as="p" className="mt-1 text-sm text-text-2">{assessment.description}</Text>
                )}
              </Box>
            </Box>

            <Box as="dl" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {facts.map((f) => (
                <Box key={f.label} className="rounded-lg border border-line bg-surface-2 p-3">
                  <Text as="dd" className="text-lg font-bold tabular-nums text-ink">{f.value}</Text>
                  <Text as="dt" className="text-[12px] text-text-2">{f.label}</Text>
                </Box>
              ))}
            </Box>

            <Text as="p" className="mt-4 text-sm text-text-2">
              {passedBefore ? t("start.alreadyPassed") : attempts.length ? t("start.tryAgain", { score: assessment.passing_score }) : t("start.firstTime")}
            </Text>

            {attempts.length > 0 && (
              <Box className="mt-4">
                <Text as="p" className="mb-2 text-[12px] font-semibold text-text-2">{t("previousAttempts")}</Text>
                <Box as="ul" className="flex flex-wrap gap-2">
                  {attempts.map((att, i) => (
                    // The result in words as well as colour (audit AS2): a
                    // pass must never read like the fails beside it.
                    <Box as="li" key={att.id} className={cn("chip text-[11px] font-semibold", didPass(att) ? "chip-complete" : "chip-error")}>
                      #{attempts.length - i} · {att.percentage}% · {didPass(att) ? t("resultPassed") : t("resultNotPassed")}
                    </Box>
                  ))}
                </Box>
              </Box>
            )}

            <Box className="mt-6 flex flex-wrap gap-2">
              <Button onClick={() => { setStarted(true); window.scrollTo?.({ top: 0 }); }} className="min-h-11 bg-accent-blue px-5 text-white hover:brightness-110">
                {t("start.cta", { n: nextAttempt })}
                <ArrowRight className="ms-1.5 h-4 w-4 rtl:-scale-x-100" />
              </Button>
              <Button variant="outline" className="min-h-11" onClick={() => router.push(courseBasePath(courseId, preview))}>
                {t("backToCourse")}
              </Button>
            </Box>
          </Box>
        </Card>
      </Box>
    );
  }

  return (
    <Box className="space-y-5">
      {/* ── Progress bar ── sticky "n of N answered" for the whole attempt,
          in place of the old header card, so a long test always says how far
          along it is. */}
      <Box className="sticky top-0 z-30 -mx-4 -mt-4 mb-1 border-b border-line/60 glass px-4 py-2 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6">
        <Box className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => router.push(courseBasePath(courseId, preview))} className="w-fit shrink-0 px-2" aria-label={t("backToCourse")}>
            <ArrowLeft className="h-4 w-4 rtl:-scale-x-100" />
          </Button>
          <Box className="min-w-0 flex-1">
            <Box className="flex items-baseline justify-between gap-2">
              <Text as="h1" className="truncate text-[14px] font-semibold text-ink">
                {assessment.title} <Text as="span" className="text-[12px] font-normal text-text-3">· {t("attemptNumber", { n: nextAttempt })} · {t("passShort", { score: assessment.passing_score })}</Text>
              </Text>
              <Text as="span" className="shrink-0 text-[12px] font-semibold tabular-nums text-ink">
                {t("answeredProgress", { answered, total: questions.length })}
              </Text>
            </Box>
            <Box className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={answered} aria-valuemin={0} aria-valuemax={questions.length}>
              <Box className="h-full rounded-full bg-accent-blue transition-all" style={{ width: `${questions.length ? (answered / questions.length) * 100 : 0}%` }} />
            </Box>
          </Box>
        </Box>
      </Box>

      {/* ── Questions ── */}
      <Box className="space-y-4">
        {questions.map((q, idx) => (
          <Card key={q.id} className={`transition-all ${isAnswered(q, answers[q.id]) ? "border-navy/20 shadow-sm" : ""}`}>
            <CardContent className="p-5">
              <Box className="flex items-start gap-3 mb-4">
                <Box className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${isAnswered(q, answers[q.id]) ? "bg-navy text-white" : "bg-muted text-muted-foreground"}`}>
                  {idx + 1}
                </Box>
                <Text as="p" className="text-sm font-semibold leading-relaxed">{q.question_text}</Text>
              </Box>
              <QuestionImage question={q} className="mb-4" />
              <QuestionInput
                question={q}
                value={answers[q.id]}
                onChange={(val) => setAnswers((prev) => ({ ...prev, [q.id]: val }))}
              />
            </CardContent>
          </Card>
        ))}
      </Box>

      {/* ── Submit ── */}
      {error && (
        <Card className="p-3 border-error/30 bg-error/10">
          <Text as="p" className="text-sm text-error">{error}</Text>
        </Card>
      )}

      <Card className="p-4">
        <Box className="flex items-center justify-between gap-4 flex-wrap">
          <Text as="p" className="text-sm text-muted-foreground">
            {t("answeredProgress", { answered, total: questions.length })}
          </Text>
          <Button
            onClick={handleSubmit}
            disabled={submitting || answered < questions.length}
            className="bg-navy hover:bg-navy-soft text-paper"
          >
            <Send className="h-4 w-4 me-2" />
            {submitting ? t("submitting") : t("submit")}
          </Button>
        </Box>
      </Card>
    </Box>
  );
}
