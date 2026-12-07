"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, KeyRound, RefreshCw, TriangleAlert, Users } from "lucide-react";

import Box from "@/components/ui/box";
import Text from "@/components/ui/text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  disconnectOrgHris,
  getOrgHris,
  previewOrgHris,
  saveOrgHris,
  syncOrgHris,
} from "@/services/api/platform/platform-api";

/** Field names as the plan reports them, in words. */
const FIELD_LABELS = {
  first_name: "First name",
  last_name: "Last name",
  email: "Email",
  department: "Department",
  location: "Location",
  job_role: "Job role",
  employee_id: "Employee ID",
  manager: "Manager",
};

function formatWhen(value) {
  if (!value) return "Never";
  const t = Date.parse(String(value).replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00"));
  if (Number.isNaN(t)) return String(value);
  return new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** One labelled list in the preview, collapsed past a few rows. */
function PlanList({ title, tone = "default", items, render, testId }) {
  const [open, setOpen] = useState(false);
  if (!items || items.length === 0) return null;
  const shown = open ? items : items.slice(0, 5);
  return (
    <Box className="rounded-md border border-border p-3" data-testid={testId}>
      <Text as="p" className={tone === "warn" ? "text-sm font-semibold text-error" : "text-sm font-semibold text-ink"}>
        {title} ({items.length})
      </Text>
      <ul className="mt-2 space-y-1">
        {shown.map((item, i) => (
          <li key={i} className="text-xs text-ink/80">{render(item)}</li>
        ))}
      </ul>
      {items.length > 5 && (
        <button type="button" className="mt-2 text-xs font-medium text-navy underline" onClick={() => setOpen((v) => !v)}>
          {open ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </Box>
  );
}

/**
 * HR sync from the HRIS Hub for one organization (specs/hris-sync.md, 0092).
 *
 * Connect (Hub company id + that company's key; the Hub must accept them),
 * then Preview, then Confirm. The server recomputes the plan on confirm from a
 * fresh read of the Hub, so what is applied is never older than the click.
 * The key is write-only: the page only ever sees its last four characters.
 */
export function OrganizationHrisSync({ organizationId }) {
  const [state, setState] = useState(null);
  const [companyId, setCompanyId] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(null); // 'save' | 'preview' | 'sync' | 'remove'
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getOrgHris(organizationId);
      setState(data);
      setCompanyId(data.connection?.hub_company_id ?? "");
    } catch (e) {
      setError(e?.message || "Could not load the HR sync settings.");
    }
  }, [organizationId]);

  useEffect(() => { load(); }, [load]);

  const connection = state?.connection;
  const showForm = !connection || editing;

  async function save(e) {
    e.preventDefault();
    setBusy("save");
    setError(null);
    try {
      const data = await saveOrgHris(organizationId, {
        hub_company_id: companyId.trim(),
        ...(apiKey.trim() ? { api_key: apiKey.trim() } : {}),
      });
      setState(data);
      setApiKey("");
      setEditing(false);
      setPreview(null);
      setResult(null);
    } catch (err) {
      setError(err?.message || "The HRIS Hub did not accept this company and key.");
    } finally {
      setBusy(null);
    }
  }

  async function runPreview() {
    setBusy("preview");
    setError(null);
    setResult(null);
    try {
      setPreview(await previewOrgHris(organizationId));
    } catch (err) {
      setError(err?.message || "Could not read the HRIS Hub.");
    } finally {
      setBusy(null);
    }
  }

  async function runSync() {
    setConfirmOpen(false);
    setBusy("sync");
    setError(null);
    try {
      const data = await syncOrgHris(organizationId);
      setResult(data);
      setPreview(null);
      await load();
    } catch (err) {
      setError(err?.message || "The sync did not run.");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("remove");
    setError(null);
    try {
      await disconnectOrgHris(organizationId);
      setPreview(null);
      setResult(null);
      setApiKey("");
      setCompanyId("");
      await load();
    } catch (err) {
      setError(err?.message || "Could not remove the connection.");
    } finally {
      setBusy(null);
    }
  }

  if (!state && !error) return null;

  const counts = preview?.counts;
  const plan = preview?.plan;
  const nothingToDo = counts && counts.create + counts.update + counts.manager_changes === 0;

  return (
    <Card className="gap-0 overflow-hidden" data-testid="hris-sync">
      <Box className="flex flex-col gap-1 border-b px-4 py-4 sm:px-6">
        <Box className="flex items-center gap-2">
          <Users className="h-4 w-4 text-navy" />
          <Text as="h3" className="text-base font-bold">HR system (HRIS Hub)</Text>
          {connection && <Badge variant="secondary" className="bg-paper-cream text-navy">Connected</Badge>}
        </Box>
        <Text as="p" className="text-sm text-muted-foreground">
          Bring this organization&apos;s employees in from its HR system. Preview first: nothing changes until you confirm.
        </Text>
      </Box>

      <Box className="flex flex-col gap-4 px-4 py-4 sm:px-6">
        {state && !state.hub_configured && (
          <Text as="p" className="text-sm text-error">HR sync is not set up on this server (the Hub address is missing).</Text>
        )}

        {connection && !editing && (
          <Box className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Box className="text-sm">
              <Text as="p" className="font-semibold text-ink">
                {connection.hub_company_name || connection.hub_company_id}
                <span className="ml-2 font-normal text-ink/60">({connection.hub_company_id})</span>
              </Text>
              <Text as="p" className="text-xs text-ink/60">
                <KeyRound className="mr-1 inline h-3 w-3" />Key ending {connection.api_key_last4} · Last sync: {formatWhen(connection.last_synced_at)}
              </Text>
            </Box>
            <Box className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditing(true)} disabled={!!busy}>Change key</Button>
              <Button variant="outline" size="sm" onClick={remove} disabled={!!busy}>Disconnect</Button>
              <Button size="sm" onClick={runPreview} disabled={!!busy || !state.hub_configured}>
                <RefreshCw className={busy === "preview" ? "mr-1 h-4 w-4 animate-spin" : "mr-1 h-4 w-4"} />
                {busy === "preview" ? "Reading HR..." : "Preview sync"}
              </Button>
            </Box>
          </Box>
        )}

        {showForm && (
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Box className="flex flex-col gap-1">
              <Label htmlFor="hris-company">Hub company id</Label>
              <Input id="hris-company" value={companyId} onChange={(e) => setCompanyId(e.target.value)} placeholder="acme-ltd" required />
            </Box>
            <Box className="flex flex-col gap-1">
              <Label htmlFor="hris-key">API key</Label>
              <Input
                id="hris-key"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={connection ? `Leave blank to keep the key ending ${connection.api_key_last4}` : "hrk_..."}
                required={!connection}
              />
            </Box>
            <Box className="flex gap-2">
              {connection && (
                <Button type="button" variant="outline" onClick={() => { setEditing(false); setApiKey(""); setCompanyId(connection.hub_company_id); }}>
                  Cancel
                </Button>
              )}
              <Button type="submit" disabled={!!busy || !state?.hub_configured}>
                {busy === "save" ? "Checking..." : "Connect"}
              </Button>
            </Box>
          </form>
        )}

        {error && (
          <Box className="flex items-start gap-2 rounded-md border border-error/30 bg-error/10 p-3" role="alert">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-error" />
            <Text as="p" className="text-sm font-medium text-error">{error}</Text>
          </Box>
        )}

        {preview && (
          <Box className="flex flex-col gap-3" data-testid="hris-preview">
            <Box className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["New people", counts.create],
                ["Updated", counts.update],
                ["Manager changes", counts.manager_changes],
                ["Already up to date", counts.unchanged],
              ].map(([label, n]) => (
                <Box key={label} className="rounded-md bg-paper-cream p-3">
                  <Text as="p" className="text-xl font-bold text-navy">{n}</Text>
                  <Text as="p" className="text-xs text-ink/70">{label}</Text>
                </Box>
              ))}
            </Box>

            <PlanList testId="hris-create" title="Will be added (each gets a welcome email)" items={plan.create}
              render={(p) => `${p.name} · ${p.email}${p.department ? ` · ${p.department}` : ""}${p.location ? ` · ${p.location}` : ""}`} />
            <PlanList title="Will be updated" items={plan.update}
              render={(u) => (
                <>
                  <strong>{u.name}</strong>
                  {u.link && " (linked to HR by email)"}
                  {u.changes.length > 0 && `: ${u.changes.map((c) => `${FIELD_LABELS[c.field]} ${c.from ?? "(empty)"} → ${c.to ?? "(empty)"}`).join("; ")}`}
                  {u.kept.length > 0 && ` · Kept as changed in LMS: ${u.kept.map((f) => FIELD_LABELS[f]).join(", ")}`}
                  {u.notes.map((n) => ` · ${n}`)}
                </>
              )} />
            <PlanList title="Manager changes" items={plan.manager_changes}
              render={(m) => `${m.name}: ${m.from ?? "(none)"} → ${m.to ?? "(none)"}`} />
            <PlanList title="New departments" items={plan.new_departments} render={(n) => n} />
            <PlanList title="New locations" items={plan.new_locations} render={(n) => n} />
            <PlanList tone="warn" title="Left in HR, still active here (deactivate them yourself if needed)" items={plan.leavers}
              render={(p) => `${p.name} · ${p.email}`} />
            <PlanList title="Not started yet in HR (skipped until active)" items={plan.skipped_pending}
              render={(p) => `${p.name}${p.email ? ` · ${p.email}` : ""}`} />
            <PlanList tone="warn" title="No seat left (request more seats to add them)" items={plan.no_seat}
              render={(p) => `${p.name} · ${p.email}`} />
            <PlanList tone="warn" title="Cannot be added" items={plan.problems}
              render={(p) => `${p.name}${p.email ? ` · ${p.email}` : ""}: ${p.reason}`} />

            <Box className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPreview(null)} disabled={!!busy}>Close</Button>
              <Button onClick={() => setConfirmOpen(true)} disabled={!!busy || nothingToDo}>
                {nothingToDo ? "Nothing to sync" : "Confirm sync"}
              </Button>
            </Box>
          </Box>
        )}

        {busy === "sync" && <Text as="p" className="text-sm text-ink/70">Syncing...</Text>}

        {result && (
          <Box className="flex items-start gap-2 rounded-md border border-navy/20 bg-paper-cream p-3" data-testid="hris-result">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-navy" />
            <Box>
              <Text as="p" className="text-sm font-semibold text-ink">
                Sync done: {result.summary.created} added, {result.summary.updated} updated, {result.summary.welcome_emails_queued} welcome emails queued.
              </Text>
              {result.failed.length > 0 && (
                <ul className="mt-1 space-y-0.5">
                  {result.failed.map((f, i) => (
                    <li key={i} className="text-xs text-error">{f.name}{f.email ? ` · ${f.email}` : ""}: {f.reason}</li>
                  ))}
                </ul>
              )}
            </Box>
          </Box>
        )}
      </Box>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sync employees from HR?</AlertDialogTitle>
            <AlertDialogDescription>
              {counts ? `${counts.create} people will be added and emailed a welcome link to set their password. ${counts.update} will be updated.` : ""}
              {" "}Fields an Admin changed in the LMS are kept. Nobody is deactivated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={runSync}>Sync now</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
