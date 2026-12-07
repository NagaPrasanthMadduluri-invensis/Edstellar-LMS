"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, CheckCircle2, Lock, LockOpen, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import Text from "@/components/ui/text";
import Box from "@/components/ui/box";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api-client";
import { formatDay } from "@/lib/dates";
import { allPointsValid, changedRules, rulesPayload, validatePoints } from "@/lib/scoring";

/** Draft state is a map of key -> { points: string, enabled } so typing is never fought. */
function toDraft(scoring) {
  const rules = {};
  for (const r of scoring.rules) {
    rules[r.key] = { points: r.points === null ? "" : String(r.points), enabled: r.enabled };
  }
  return { gamificationEnabled: scoring.gamificationEnabled, rules };
}

function PanelSkeleton() {
  return (
    <Box className="space-y-4">
      <Skeleton className="h-20 rounded-xl" />
      <Skeleton className="h-96 rounded-xl" />
    </Box>
  );
}

export function ScoringRulesPanel({ onSaved }) {
  const t = useTranslations("adminInsights.scoring");
  const locale = useLocale();
  const dateLocale = locale === "en" ? "en-IN" : locale;
  const [scoring, setScoring] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [confirm, setConfirm] = useState(null); // "save" | "saveLock" | "reset" | "unlock"
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { tone: "ok" | "error", text }

  const accept = useCallback((next) => {
    setScoring(next);
    setDraft(toDraft(next));
    onSaved?.(next);
  }, [onSaved]);

  useEffect(() => {
    apiClient("/api/admin/scoring/rules")
      .then((d) => { setScoring(d.scoring); setDraft(toDraft(d.scoring)); })
      .catch((e) => setLoadError(e.message || t("loadError")));
  }, [t]);

  // The draft as rules (numbers where valid) for the diff and the payload.
  const draftRules = useMemo(() => {
    if (!scoring || !draft) return [];
    return scoring.rules.map((r) => {
      const d = draft.rules[r.key];
      const parsed = validatePoints(d.points);
      return { ...r, points: r.pointsEditable === false ? r.points : parsed.ok ? parsed.value : d.points, enabled: d.enabled };
    });
  }, [scoring, draft]);

  if (loadError) {
    return <Card className="p-8 text-center"><Text as="p" className="text-sm text-error">{loadError}</Text></Card>;
  }
  if (!scoring || !draft) return <PanelSkeleton />;

  const locked = scoring.locked;
  const changes = changedRules(scoring.rules, draftRules);
  const gamificationChanged = draft.gamificationEnabled !== scoring.gamificationEnabled;
  const dirty = changes.length > 0 || gamificationChanged;
  const valid = allPointsValid(draftRules);
  const lockedBy = scoring.lockedBy?.name;
  const lockedOn = scoring.lockedAt ? formatDay(scoring.lockedAt, dateLocale) : "";

  const setRule = (key, patch) =>
    setDraft((d) => ({ ...d, rules: { ...d.rules, [key]: { ...d.rules[key], ...patch } } }));

  async function run(kind) {
    setBusy(true);
    setMessage(null);
    try {
      if (kind === "reset") {
        const res = await apiClient("/api/admin/scoring/reset", { method: "POST" });
        accept(res.scoring);
        setMessage({ tone: "ok", text: t("toast.reset") });
      } else if (kind === "unlock") {
        const res = await apiClient("/api/admin/scoring/unlock", { method: "POST" });
        accept(res.scoring);
        setMessage({ tone: "ok", text: t("toast.unlocked") });
      } else {
        const res = await apiClient("/api/admin/scoring/rules", {
          method: "PUT",
          body: { gamificationEnabled: draft.gamificationEnabled, rules: rulesPayload(draftRules) },
        });
        accept(res.scoring);
        if (kind === "saveLock") {
          const locked = await apiClient("/api/admin/scoring/lock", { method: "POST" });
          accept(locked.scoring);
          setMessage({ tone: "ok", text: t("toast.locked") });
        } else {
          setMessage({ tone: "ok", text: res.changed?.length || res.gamificationChanged ? t("toast.saved") : t("toast.noChange") });
        }
      }
    } catch (e) {
      // A 409 (locked, or already locked) carries the server's own sentence.
      setMessage({ tone: "error", text: e.message || t("error.generic") });
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const confirmCopy = {
    save: [t("confirm.saveTitle"), t("confirm.saveBody")],
    saveLock: [t("confirm.saveLockTitle"), t("confirm.saveLockBody")],
    reset: [t("confirm.resetTitle"), t("confirm.resetBody")],
    unlock: [t("confirm.unlockTitle"), t("confirm.unlockBody")],
  }[confirm] ?? ["", ""];

  const versionLabel = scoring.version == null ? t("defaultsInForce") : t("version", { n: scoring.version });

  return (
    <Box className="space-y-5">
      {/* Master switch and header */}
      <Card className="gap-0 p-5">
        <Box className="flex flex-wrap items-start justify-between gap-4">
          <Box className="min-w-0 max-w-2xl">
            <Text as="h2" className="text-base font-bold">{t("title")}</Text>
            <Text as="p" className="mt-1 text-sm text-muted-foreground">{t("sub")}</Text>
            <Text as="p" className="mt-1 text-xs text-text-3">{versionLabel}</Text>
          </Box>
          <Box className="flex min-h-11 items-center gap-3 rounded-lg border border-line bg-surface-3 px-4 py-2">
            <Box>
              <Text as="p" className="text-sm font-semibold">{t("gamification.label")}</Text>
              <Text as="p" className="text-xs text-text-3">
                {draft.gamificationEnabled ? t("gamification.on") : t("gamification.off")}
              </Text>
            </Box>
            <Switch
              checked={draft.gamificationEnabled}
              disabled={locked || busy}
              aria-label={t("gamification.label")}
              onCheckedChange={(v) => setDraft((d) => ({ ...d, gamificationEnabled: v }))}
            />
          </Box>
        </Box>
        <Text as="p" className="mt-3 text-xs text-text-3">{t("gamification.hint")}</Text>
      </Card>

      {locked && (
        <Box role="status" className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-4">
          <Lock aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-navy" />
          <Box className="min-w-0 flex-1">
            <Text as="p" className="text-sm font-semibold">{t("locked.title")}</Text>
            <Text as="p" className="text-xs text-text-2">
              {lockedBy ? t("locked.body", { name: lockedBy, date: lockedOn }) : t("locked.bodyNoName", { date: lockedOn })}
            </Text>
          </Box>
          <Button
            variant="outline"
            className="h-11 shrink-0 gap-1.5 md:h-9"
            disabled={busy}
            onClick={() => setConfirm("unlock")}
          >
            <LockOpen aria-hidden className="h-4 w-4" />{t("btn.unlock")}
          </Button>
        </Box>
      )}

      {message && (
        <Box
          role={message.tone === "error" ? "alert" : "status"}
          className={cn(
            "flex items-start gap-2 rounded-xl border p-3 text-sm",
            message.tone === "error" ? "border-error/30 bg-error/10 text-error" : "border-line bg-surface-3 text-ink",
          )}
        >
          {message.tone === "error"
            ? <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
            : <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-success" />}
          <Text as="p">{message.text}</Text>
        </Box>
      )}

      <Card className="gap-0 overflow-hidden p-0">
        <Box className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="bg-muted/30">
              <tr>
                {["action", "earns", "default", "points", "enabled"].map((h, i) => (
                  <th
                    key={h}
                    className={cn(
                      "px-3 py-2.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground",
                      i === 0 && "ps-5",
                      i >= 2 ? "text-center" : "text-start",
                      i === 4 && "pe-5",
                    )}
                  >
                    {t(`col.${h}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scoring.rules.map((r) => {
                const d = draft.rules[r.key];
                const check = r.pointsEditable === false ? { ok: true } : validatePoints(d.points);
                const errId = `scoring-err-${r.key}`;
                return (
                  <tr key={r.key} className={cn("border-t border-line align-top", !d.enabled && "bg-muted/20")}>
                    <td className="py-3 ps-5 pe-3 font-semibold">
                      <Box className="flex flex-wrap items-center gap-2">
                        <Text as="span" className={cn(!d.enabled && "text-text-3")}>{r.activity}</Text>
                        {!d.enabled && (
                          <Badge className="border-line bg-surface-2 text-[10px] text-text-2">{t("ruleOff")}</Badge>
                        )}
                      </Box>
                    </td>
                    <td className="px-3 py-3 text-text-2">
                      {r.earnedBy}
                      {r.note && <Text as="p" className="mt-1 text-[11px] text-text-3">{r.note}</Text>}
                    </td>
                    <td className="px-3 py-3 text-center text-text-2">
                      {r.defaultPoints === null ? "-" : r.defaultPoints}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {r.pointsEditable === false ? (
                        <Text as="span" className="text-xs text-text-3">{r.pointsLabel || t("setPerPath")}</Text>
                      ) : (
                        <Box className="mx-auto w-24">
                          <Input
                            type="text"
                            inputMode="numeric"
                            value={d.points}
                            disabled={locked || busy}
                            aria-label={t("pointsAria", { activity: r.activity })}
                            aria-invalid={!check.ok}
                            aria-describedby={check.ok ? undefined : errId}
                            onChange={(e) => setRule(r.key, { points: e.target.value })}
                            className="h-11 text-center md:h-9"
                          />
                          {!check.ok && (
                            <Text as="p" id={errId} className="mt-1 text-[11px] text-error">{t(`error.${check.error}`)}</Text>
                          )}
                        </Box>
                      )}
                    </td>
                    <td className="py-3 pe-5 ps-3 text-center">
                      <Switch
                        checked={d.enabled}
                        disabled={locked || busy}
                        aria-label={t("enabledAria", { activity: r.activity })}
                        onCheckedChange={(v) => setRule(r.key, { enabled: v })}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Box>
      </Card>

      {/* Actions */}
      <Box className="flex flex-wrap items-center gap-2">
        <Button variant="outline" className="h-11 gap-1.5 md:h-9" disabled={locked || busy} onClick={() => setConfirm("reset")}>
          <RotateCcw aria-hidden className="h-4 w-4" />{t("btn.reset")}
        </Button>
        <Box className="ms-auto flex flex-wrap items-center gap-2">
          {dirty && <Text as="span" className="text-xs text-text-3">{t("unsaved")}</Text>}
          <Button
            variant="outline"
            className="h-11 gap-1.5 md:h-9"
            disabled={locked || busy || !valid}
            onClick={() => setConfirm("saveLock")}
          >
            <Lock aria-hidden className="h-4 w-4" />{t("btn.saveLock")}
          </Button>
          <Button className="h-11 md:h-9" disabled={locked || busy || !valid || !dirty} onClick={() => setConfirm("save")}>
            {busy ? t("btn.saving") : t("btn.save")}
          </Button>
        </Box>
      </Box>
      {!valid && <Text as="p" className="text-xs text-error">{t("error.invalid")}</Text>}

      <AlertDialog open={confirm !== null} onOpenChange={(o) => { if (!o && !busy) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmCopy[0]}</AlertDialogTitle>
            <AlertDialogDescription>{confirmCopy[1]}</AlertDialogDescription>
          </AlertDialogHeader>
          {(confirm === "save" || confirm === "saveLock") && (changes.length > 0 || gamificationChanged) && (
            <Box className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-line bg-surface-3 p-3">
              <Text as="p" className="text-[10px] font-bold uppercase tracking-widest text-text-3">{t("confirm.changes")}</Text>
              {gamificationChanged && (
                <Text as="p" className="text-xs">
                  {t("gamification.label")}: {draft.gamificationEnabled ? t("gamification.on") : t("gamification.off")}
                </Text>
              )}
              {changes.map((c) => (
                <Text as="p" key={c.key} className="text-xs">
                  {c.activity}:{" "}
                  {c.fromPoints !== c.toPoints && t("confirm.from", { from: c.fromPoints, to: c.toPoints })}
                  {c.fromEnabled !== c.toEnabled && ` ${c.toEnabled ? t("confirm.switchOn") : t("confirm.switchOff")}`}
                </Text>
              ))}
            </Box>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("btn.cancel")}</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => run(confirm)}>
              {busy ? t("btn.saving") : t("btn.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Box>
  );
}
