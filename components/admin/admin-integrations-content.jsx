"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Ban, Check, Copy, Eye, Link2, Plus, UserCheck, XCircle } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiClient, SERVER_URL } from "@/lib/api-client";
import { useAppFormatter } from "@/lib/use-app-formatter";
import { cn } from "@/lib/utils";
import { toInstant } from "@/lib/dates";

/**
 * Admin > Integrations (xAPI receive, 0090). Three tabs: the connections
 * (a credential per tool, secret shown once), every statement received, and
 * the statements Spectra could not match to a person, which the admin matches
 * or discards. Spectra never creates an account from a statement.
 */
const OUTCOME_CHIP = {
  matched: "chip-complete",
  unmatched: "chip-warning",
  ignored: "chip-idle",
  discarded: "chip-idle",
};

/** A square icon action with a name (§10.3.1.2): title for the eye, aria-label for a screen reader. */
function IconAction({ icon: Icon, label, onClick, danger = false }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn(
        "inline-flex size-7 cursor-pointer items-center justify-center rounded-md border border-line bg-surface text-text-2 transition-colors",
        danger ? "hover:border-danger hover:bg-danger hover:text-white" : "hover:border-accent-blue hover:bg-accent-blue hover:text-white",
      )}
    >
      <Icon className="size-3.5" />
    </button>
  );
}

function CopyRow({ label, value, testId }) {
  const t = useTranslations("integrations.admin.created");
  const [done, setDone] = useState(false);
  return (
    <Box className="space-y-1">
      <Text as="p" className="text-xs font-semibold text-text-2">{label}</Text>
      <Box className="flex items-center gap-2">
        <code data-testid={testId} className="min-w-0 flex-1 truncate rounded-md border border-line bg-surface-2 px-3 py-2 font-mono text-xs">{value}</code>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={async () => {
            try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ }
          }}
        >
          {done ? <Check className="size-4" /> : <Copy className="size-4" />}
          {done ? t("copied") : t("copy")}
        </Button>
      </Box>
    </Box>
  );
}

function CreateDialog({ open, onOpenChange, onCreated }) {
  const t = useTranslations("integrations.admin");
  const [name, setName] = useState("");
  const [hours, setHours] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [created, setCreated] = useState(null);

  useEffect(() => {
    if (open) { setName(""); setHours(""); setError(null); setCreated(null); }
  }, [open]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const body = { name: name.trim() };
      if (hours !== "") body.default_hours = Number(hours);
      const res = await apiClient("/api/admin/integrations/connections", { method: "POST", body });
      setCreated(res.connection);
      onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const base = `${SERVER_URL}/api/xapi`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{created ? t("created.title") : t("create.title")}</DialogTitle>
        </DialogHeader>
        {created ? (
          <Box className="space-y-4">
            <Text as="p" role="alert" className="rounded-md bg-warning/10 px-3 py-2 text-sm text-warning">{t("created.warning")}</Text>
            <CopyRow label={t("created.endpoint")} value={`${base}/`} testId="xapi-endpoint" />
            <CopyRow label={t("created.tokenUrl")} value={`${base}/oauth/token`} testId="xapi-token-url" />
            <CopyRow label={t("created.clientId")} value={created.clientId} testId="xapi-client-id" />
            <CopyRow label={t("created.secret")} value={created.secret} testId="xapi-secret" />
            <Text as="p" className="text-xs text-text-2">{t("created.linkedin")}</Text>
            <DialogFooter>
              <Button type="button" onClick={() => onOpenChange(false)}>{t("created.done")}</Button>
            </DialogFooter>
          </Box>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Box className="space-y-1.5">
              <Label htmlFor="xapi-name">{t("create.name")}</Label>
              <Input id="xapi-name" value={name} maxLength={80} required placeholder={t("create.namePlaceholder")} onChange={(e) => setName(e.target.value)} />
            </Box>
            <Box className="space-y-1.5">
              <Label htmlFor="xapi-hours">{t("create.defaultHours")}</Label>
              <Input id="xapi-hours" type="number" min="0" max="999" step="0.25" value={hours} onChange={(e) => setHours(e.target.value)} />
              <Text as="p" className="text-xs text-text-3">{t("create.defaultHoursHint")}</Text>
            </Box>
            {error && <Text as="p" role="alert" className="text-sm text-danger">{error}</Text>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
              <Button type="submit" disabled={busy || !name.trim()}>{busy ? t("create.creating") : t("create.submit")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDialog({ open, title, body, confirm, onConfirm, onOpenChange, danger }) {
  const t = useTranslations("integrations.admin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog open={open} onOpenChange={(o) => { setError(null); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <Text as="p" className="text-sm text-text-2">{body}</Text>
        {error && <Text as="p" role="alert" className="text-sm text-danger">{error}</Text>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button
            type="button"
            variant={danger ? "destructive" : "default"}
            disabled={busy}
            onClick={async () => {
              setBusy(true); setError(null);
              try { await onConfirm(); onOpenChange(false); } catch (e) { setError(e.message); } finally { setBusy(false); }
            }}
          >
            {confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MatchDialog({ statement, onOpenChange, onDone }) {
  const t = useTranslations("integrations.admin");
  const [people, setPeople] = useState(null);
  const [error, setError] = useState(null);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!statement) return;
    setQ(""); setPick(null); setError(null);
    apiClient("/api/admin/users/people")
      .then((r) => setPeople((r.people ?? []).filter((p) => p.is_active)))
      .catch(() => { setPeople([]); setError(t("peopleError")); });
  }, [statement, t]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (people ?? []).filter((p) => !s || `${p.first_name} ${p.last_name} ${p.email}`.toLowerCase().includes(s)).slice(0, 8);
  }, [people, q]);

  return (
    <Dialog open={Boolean(statement)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{t("matchTitle")}</DialogTitle></DialogHeader>
        <Text as="p" className="text-sm text-text-2">{t("matchBody", { email: statement?.actorEmail ?? "" })}</Text>
        <Input aria-label={t("matchSearch")} placeholder={t("matchSearch")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Box className="max-h-64 space-y-1 overflow-y-auto" role="listbox" aria-label={t("matchSearch")}>
          {people === null && <Skeleton className="h-9 w-full" />}
          {people !== null && shown.length === 0 && !error && <Text as="p" className="px-2 py-3 text-sm text-text-3">{t("noPeople")}</Text>}
          {shown.map((p) => (
            <button
              type="button"
              key={p.id}
              role="option"
              aria-selected={pick === p.id}
              onClick={() => setPick(p.id)}
              className={cn("flex w-full flex-col rounded-md px-3 py-2 text-start text-sm hover:bg-surface-2", pick === p.id && "bg-accent-tint ring-1 ring-accent-blue")}
            >
              <span className="font-medium">{p.first_name} {p.last_name}</span>
              <span className="text-xs text-text-3">{p.email}</span>
            </button>
          ))}
        </Box>
        {error && <Text as="p" role="alert" className="text-sm text-danger">{error}</Text>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
          <Button
            type="button"
            disabled={!pick || busy}
            onClick={async () => {
              setBusy(true); setError(null);
              try {
                await apiClient(`/api/admin/integrations/statements/${statement.id}/match`, { method: "POST", body: { user_id: pick } });
                onOpenChange(false); onDone();
              } catch (e) { setError(e.message); } finally { setBusy(false); }
            }}
          >
            {t("matchConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatementDialog({ id, onOpenChange }) {
  const t = useTranslations("integrations.admin");
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!id) return;
    setData(null); setError(null);
    apiClient(`/api/admin/integrations/statements/${id}`).then((r) => setData(r.statement)).catch((e) => setError(e.message));
  }, [id]);
  return (
    <Dialog open={Boolean(id)} onOpenChange={onOpenChange}>
      <DialogContent className="min-w-0 sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("detailTitle")}</DialogTitle></DialogHeader>
        {error && <Text as="p" role="alert" className="text-sm text-danger">{error}</Text>}
        {!data && !error && <Skeleton className="h-40 w-full" />}
        {data && (
          <Box className="min-w-0 space-y-2">
            <Text as="p" className="text-xs text-text-3">{data.storedInR2 ? t("detailStored") : t("detailPending")}</Text>
            <pre data-testid="xapi-raw" className="max-h-96 overflow-auto rounded-md border border-line bg-surface-2 p-3 font-mono text-xs">{JSON.stringify(data.raw, null, 2)}</pre>
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StatementsTable({ rows, unmatched, onMatch, onDiscard, onView }) {
  const t = useTranslations("integrations.admin");
  const format = useAppFormatter();
  return (
    <Box className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-surface-2 text-xs text-text-2">
          <tr>
            <th className="px-3 py-2 text-start font-semibold">{t("col.received")}</th>
            <th className="px-3 py-2 text-start font-semibold">{t("col.connection")}</th>
            <th className="px-3 py-2 text-start font-semibold">{t("col.verb")}</th>
            <th className="px-3 py-2 text-start font-semibold">{t("col.activity")}</th>
            <th className="px-3 py-2 text-start font-semibold">{t("col.learner")}</th>
            <th className="px-3 py-2 text-start font-semibold">{t("col.outcome")}</th>
            <th className="px-3 py-2 text-end font-semibold">{t("col.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} data-testid="xapi-statement-row" className="border-t border-line align-top">
              <td className="whitespace-nowrap px-3 py-2 text-text-2">{format.dateTime(toInstant(s.receivedAt) ?? new Date(NaN), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
              <td className="px-3 py-2">{s.connection}</td>
              <td className="px-3 py-2 font-mono text-xs">{s.verb}</td>
              <td className="max-w-[18rem] px-3 py-2"><span className="line-clamp-2">{s.activityName ?? s.activityId}</span></td>
              <td className="px-3 py-2">{s.learner ?? <span className="text-text-3">{s.actorEmail ?? "-"}</span>}</td>
              <td className="px-3 py-2">
                <span className={cn("chip", OUTCOME_CHIP[s.outcome])}>{t(`outcomes.${s.outcome}`)}</span>
                {s.completed && <Text as="span" className="ms-2 text-xs text-success">{t("completion")}</Text>}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-end">
                <Box className="inline-flex gap-1.5">
                  <IconAction icon={Eye} label={t("view")} onClick={() => onView(s)} />
                  {unmatched && <IconAction icon={UserCheck} label={t("match")} onClick={() => onMatch(s)} />}
                  {unmatched && <IconAction icon={XCircle} label={t("discard")} danger onClick={() => onDiscard(s)} />}
                </Box>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Box>
  );
}

export function AdminIntegrationsContent() {
  const t = useTranslations("integrations.admin");
  const format = useAppFormatter();
  const [tab, setTab] = useState("connections");
  const [connections, setConnections] = useState(null);
  const [received, setReceived] = useState(null);
  const [unmatched, setUnmatched] = useState(null);
  const [outcome, setOutcome] = useState("");
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState(null);
  const [matching, setMatching] = useState(null);
  const [discarding, setDiscarding] = useState(null);
  const [viewing, setViewing] = useState(null);

  async function loadConnections() {
    try { setConnections((await apiClient("/api/admin/integrations/connections")).connections); setError(null); }
    catch (e) { setError(e.message); setConnections([]); }
  }
  async function loadReceived() {
    try { setReceived(await apiClient(`/api/admin/integrations/statements?limit=100${outcome ? `&outcome=${outcome}` : ""}`)); }
    catch (e) { setError(e.message); setReceived({ statements: [], total: 0 }); }
  }
  async function loadUnmatched() {
    try { setUnmatched(await apiClient("/api/admin/integrations/statements?outcome=unmatched&limit=100")); }
    catch (e) { setError(e.message); setUnmatched({ statements: [], total: 0 }); }
  }
  function refreshAll() { loadConnections(); loadReceived(); loadUnmatched(); }

  useEffect(() => { loadConnections(); loadUnmatched(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadReceived(); }, [outcome]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!connections) {
    return (
      <Box className="space-y-3">
        <Skeleton className="h-10 w-80" />
        {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}
      </Box>
    );
  }

  const unmatchedCount = unmatched?.total ?? 0;
  return (
    <Box className="space-y-4">
      {error && (
        <Card className="flex-row items-center justify-between gap-3 border-danger/30 p-4">
          <Text as="p" role="alert" className="text-sm text-danger">{t("loadError", { message: error })}</Text>
          <Button size="sm" variant="outline" onClick={() => { setError(null); refreshAll(); }}>{t("retry")}</Button>
        </Card>
      )}
      <Tabs value={tab} onValueChange={setTab} className="gap-4">
        <Box className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="h-10 p-1">
            <TabsTrigger value="connections" className="h-8 px-3 text-[13px]">{t("tabs.connections")}</TabsTrigger>
            <TabsTrigger value="received" className="h-8 px-3 text-[13px]">{t("tabs.received")}</TabsTrigger>
            <TabsTrigger value="unmatched" className="h-8 gap-2 px-3 text-[13px]">
              {t("tabs.unmatched")}
              {unmatchedCount > 0 && <Text as="span" className="rounded-full bg-warning/15 px-1.5 font-mono text-[10.5px] font-bold text-warning">{unmatchedCount}</Text>}
            </TabsTrigger>
          </TabsList>
          {tab === "connections" && (
            <Button onClick={() => setCreating(true)}><Plus className="size-4" />{t("newConnection")}</Button>
          )}
        </Box>

        <TabsContent value="connections">
          <Card className="gap-0 overflow-hidden py-0">
            {connections.length === 0 ? (
              <Box className="flex flex-col items-center gap-2 p-10 text-center">
                <Link2 className="size-8 text-text-3" aria-hidden />
                <Text as="p" className="max-w-md text-sm text-text-2">{t("connectionsEmpty")}</Text>
              </Box>
            ) : (
              <Box className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-surface-2 text-xs text-text-2">
                    <tr>
                      {["name", "clientId", "defaultHours", "statements", "lastUsed", "status", "createdBy"].map((c) => (
                        <th key={c} className="px-3 py-2 text-start font-semibold">{t(`col.${c}`)}</th>
                      ))}
                      <th className="px-3 py-2 text-end font-semibold">{t("col.actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {connections.map((c) => (
                      <tr key={c.id} data-testid="xapi-connection-row" className="border-t border-line">
                        <td className="px-3 py-2 font-medium">{c.name}</td>
                        <td className="px-3 py-2 font-mono text-xs">{c.clientId}</td>
                        <td className="px-3 py-2">{c.defaultHours ?? "-"}</td>
                        <td className="px-3 py-2 font-mono">{c.statements}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-text-2">{c.lastUsedAt ? format.dateTime(toInstant(c.lastUsedAt) ?? new Date(NaN), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : t("never")}</td>
                        <td className="px-3 py-2"><span className={cn("chip", c.revokedAt ? "chip-idle" : "chip-complete")}>{c.revokedAt ? t("revoked") : t("active")}</span></td>
                        <td className="px-3 py-2 text-text-2">{c.createdBy ?? "-"}</td>
                        <td className="px-3 py-2 text-end">
                          {!c.revokedAt && <IconAction icon={Ban} label={t("revoke")} danger onClick={() => setRevoking(c)} />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Box>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="received" className="space-y-3">
          <Box className="flex items-center gap-2">
            <Label htmlFor="xapi-outcome" className="text-xs text-text-2">{t("filter.label")}</Label>
            <select id="xapi-outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} className="h-9 rounded-md border border-line bg-surface px-2 text-sm">
              <option value="">{t("filter.all")}</option>
              {["matched", "unmatched", "ignored", "discarded"].map((o) => <option key={o} value={o}>{t(`outcomes.${o}`)}</option>)}
            </select>
          </Box>
          <Card className="gap-0 overflow-hidden py-0">
            {!received ? <Skeleton className="h-24 w-full" /> : received.statements.length === 0 ? (
              <Text as="p" className="p-8 text-center text-sm text-text-2">{t("receivedEmpty")}</Text>
            ) : (
              <>
                <StatementsTable rows={received.statements} onView={(r) => setViewing(r.id)} />
                <Text as="p" className="border-t border-line px-3 py-2 text-xs text-text-3">{t("showing", { shown: received.statements.length, total: received.total })}</Text>
              </>
            )}
          </Card>
        </TabsContent>

        <TabsContent value="unmatched" className="space-y-3">
          <Text as="p" className="text-sm text-text-2">{t("unmatchedIntro")}</Text>
          <Card className="gap-0 overflow-hidden py-0">
            {!unmatched ? <Skeleton className="h-24 w-full" /> : unmatched.statements.length === 0 ? (
              <Text as="p" className="p-8 text-center text-sm text-text-2">{t("unmatchedEmpty")}</Text>
            ) : (
              <StatementsTable rows={unmatched.statements} unmatched onMatch={setMatching} onDiscard={setDiscarding} onView={(r) => setViewing(r.id)} />
            )}
          </Card>
        </TabsContent>
      </Tabs>

      <CreateDialog open={creating} onOpenChange={setCreating} onCreated={loadConnections} />
      <ConfirmDialog
        open={Boolean(revoking)}
        title={t("revokeTitle", { name: revoking?.name ?? "" })}
        body={t("revokeBody")}
        confirm={t("revokeConfirm")}
        danger
        onOpenChange={(o) => { if (!o) setRevoking(null); }}
        onConfirm={async () => { await apiClient(`/api/admin/integrations/connections/${revoking.id}/revoke`, { method: "POST" }); loadConnections(); }}
      />
      <ConfirmDialog
        open={Boolean(discarding)}
        title={t("discardTitle")}
        body={t("discardBody")}
        confirm={t("discard")}
        onOpenChange={(o) => { if (!o) setDiscarding(null); }}
        onConfirm={async () => { await apiClient(`/api/admin/integrations/statements/${discarding.id}/discard`, { method: "POST" }); loadUnmatched(); loadReceived(); }}
      />
      <StatementDialog id={viewing} onOpenChange={(o) => { if (!o) setViewing(null); }} />
      <MatchDialog statement={matching} onOpenChange={(o) => { if (!o) setMatching(null); }} onDone={() => { loadUnmatched(); loadReceived(); }} />
    </Box>
  );
}
