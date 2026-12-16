"use client";

import React, { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Activity,
  Archive,
  ArrowDownToLine,
  BadgeCheck,
  Boxes,
  CircleAlert,
  Clock3,
  FileCheck2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Workflow,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";
import RecoveryTwin from "@/components/recovery/RecoveryTwin";

type RecoveryTab = "overview" | "backups" | "planner" | "continuity" | "simulations" | "audit";
type RecoveryTask = {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "completed";
  requires_approval: boolean;
  approval_confirmed?: boolean;
};
type RecoveryPlan = {
  id: string;
  title: string;
  incident_category: string;
  incident_reference: string | null;
  business_impact: string;
  affected_systems: string[];
  priority: string;
  rto_minutes: number;
  rpo_minutes: number;
  status: string;
  tasks: RecoveryTask[];
  created_at: string;
};
type RecoveryBackup = {
  id: string;
  name: string;
  location_label: string;
  backup_at: string;
  size_bytes: number;
  owner_team: string;
  encrypted: boolean;
  retention_days: number;
  verification_status: string;
  last_verification_at: string | null;
};
type CriticalService = {
  id: string;
  name: string;
  priority: string;
  owner_team: string;
  rto_minutes: number;
  rpo_minutes: number;
  dependencies: string[];
  alternative_procedure: string;
  review_date: string | null;
};
type RecoverySimulation = {
  id: string;
  scenario_key: string;
  title: string;
  status: string;
  progress: number;
  steps: string[];
  timeline: { event: string; occurred_at: string }[];
};
type SimulationScenario = { key: string; title: string; steps: string[] };
type RecoveryAuditEvent = {
  id: string;
  action: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
};
type RecoveryReport = { id: string; sha256_hash: string; created_at: string };
type DashboardStats = {
  readiness: "not_measured" | "records_available";
  backup_count: number;
  backup_hash_match_count: number;
  backup_unverified_count: number;
  stale_backup_count: number;
  recovery_plan_count: number;
  critical_service_count: number;
  approval_required_task_count: number;
  active_simulation_count: number;
  live_integrations_connected: false;
};
type RecoveryData = {
  dashboard: DashboardStats;
  plans: RecoveryPlan[];
  backups: RecoveryBackup[];
  services: CriticalService[];
  simulations: RecoverySimulation[];
  scenarios: SimulationScenario[];
  audit: RecoveryAuditEvent[];
  reports: RecoveryReport[];
};
type ReportResponse = {
  id: string;
  created_at: string;
  sha256_hash: string;
  report: {
    generated_at: string;
    scope: string;
    plans: RecoveryPlan[];
    backups: RecoveryBackup[];
    critical_services: CriticalService[];
    simulations: RecoverySimulation[];
    approvals: { id: string; plan_id: string; task_id: string; decision: string; created_at: string }[];
  };
};

const TABS: { id: RecoveryTab; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Recovery Overview", icon: Activity },
  { id: "backups", label: "Backup Guardian", icon: Archive },
  { id: "planner", label: "Recovery Planner", icon: Workflow },
  { id: "continuity", label: "Business Continuity", icon: ShieldCheck },
  { id: "simulations", label: "Simulation Lab", icon: Boxes },
  { id: "audit", label: "Evidence & Audit", icon: FileCheck2 },
];

const INCIDENT_CATEGORIES = [
  ["ransomware", "Ransomware"],
  ["data_loss", "Accidental data loss"],
  ["cloud_outage", "Cloud service outage"],
  ["database_failure", "Database failure"],
  ["credential_compromise", "Credential compromise"],
  ["other", "Other incident"],
];

function formatDuration(minutes: number): string {
  if (minutes === 0) return "Not set";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(1)} ${units[unitIndex]}`;
}

function formatDate(value: string | null): string {
  if (!value) return "Not recorded";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "Invalid date" : parsed.toLocaleString();
}

function dateTimeInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function csvCell(value: unknown): string {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export default function RecoveryOSPage() {
  const { token } = useAuth();
  const [data, setData] = useState<RecoveryData | null>(null);
  const [tab, setTab] = useState<RecoveryTab>("overview");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [backupDate, setBackupDate] = useState("");
  const [verificationBackupId, setVerificationBackupId] = useState("");

  useEffect(() => {
    setBackupDate(dateTimeInputValue(new Date(Date.now() - 60 * 60 * 1000)));
  }, []);

  const refresh = useCallback(async () => {
    if (!token) return;
    const [dashboard, plans, backups, services, simulations, scenarios, audit, reports] = await Promise.all([
      apiRequest<DashboardStats>("/api/v1/recovery/dashboard", {}, token),
      apiRequest<{ plans: RecoveryPlan[] }>("/api/v1/recovery/plans", {}, token),
      apiRequest<{ backups: RecoveryBackup[] }>("/api/v1/recovery/backups", {}, token),
      apiRequest<{ services: CriticalService[] }>("/api/v1/recovery/services", {}, token),
      apiRequest<{ simulations: RecoverySimulation[] }>("/api/v1/recovery/simulations", {}, token),
      apiRequest<{ scenarios: SimulationScenario[] }>("/api/v1/recovery/simulations/scenarios", {}, token),
      apiRequest<{ events: RecoveryAuditEvent[] }>("/api/v1/recovery/audit", {}, token),
      apiRequest<{ reports: RecoveryReport[] }>("/api/v1/recovery/reports", {}, token),
    ]);
    setData({
      dashboard,
      plans: plans.plans,
      backups: backups.backups,
      services: services.services,
      simulations: simulations.simulations,
      scenarios: scenarios.scenarios,
      audit: audit.events,
      reports: reports.reports,
    });
  }, [token]);

  useEffect(() => {
    setLoading(true);
    refresh()
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "RecoveryOS data could not be loaded."))
      .finally(() => setLoading(false));
  }, [refresh]);

  const perform = async (successMessage: string, operation: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await operation();
      await refresh();
      setNotice(successMessage);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "RecoveryOS request failed.");
    } finally {
      setBusy(false);
    }
  };

  const deleteBackup = (backup: RecoveryBackup) => {
    if (!window.confirm(`Delete the metadata record "${backup.name}" and its hash-comparison history? This does not delete the underlying backup.`)) return;
    void perform("Backup metadata record deleted. The underlying backup was not changed.", () => apiRequest(
      `/api/v1/recovery/backups/${backup.id}`,
      { method: "DELETE" },
      token
    ));
  };

  const deleteReport = (report: RecoveryReport) => {
    if (!window.confirm("Delete this account-scoped export snapshot? Its audit event will be retained.")) return;
    void perform("Export snapshot deleted; its audit event remains.", () => apiRequest(
      `/api/v1/recovery/reports/${report.id}`,
      { method: "DELETE" },
      token
    ));
  };

  const saveBackup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform("Backup metadata saved as UNVERIFIED.", () => apiRequest(
      "/api/v1/recovery/backups",
      {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          location_label: form.get("location_label"),
          backup_at: new Date(backupDate).toISOString(),
          size_bytes: Number(form.get("size_bytes")),
          owner_team: form.get("owner_team"),
          encrypted: form.get("encrypted") === "on",
          retention_days: Number(form.get("retention_days")),
        }),
      },
      token
    ));
    event.currentTarget.reset();
  };

  const verifyBackup = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform("Hash comparison recorded. This did not test a restore.", () => apiRequest(
      `/api/v1/recovery/backups/${verificationBackupId}/verify`,
      {
        method: "POST",
        body: JSON.stringify({
          method: form.get("method"),
          expected_sha256: form.get("expected_sha256"),
          observed_sha256: form.get("observed_sha256"),
          note: form.get("note") || null,
        }),
      },
      token
    ));
  };

  const createPlan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const systems = String(form.get("affected_systems") ?? "")
      .split(",")
      .map((system) => system.trim())
      .filter(Boolean);
    void perform("Rules-based recovery draft saved. Review it with the incident lead.", () => apiRequest(
      "/api/v1/recovery/plans",
      {
        method: "POST",
        body: JSON.stringify({
          title: form.get("title"),
          incident_category: form.get("incident_category"),
          incident_reference: form.get("incident_reference") || null,
          business_impact: form.get("business_impact"),
          affected_systems: systems,
          priority: form.get("priority"),
          rto_minutes: Number(form.get("rto_minutes")),
          rpo_minutes: Number(form.get("rpo_minutes")),
        }),
      },
      token
    ));
    event.currentTarget.reset();
  };

  const updatePlan = (event: FormEvent<HTMLFormElement>, planId: string) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform("Recovery plan updated.", () => apiRequest(
      `/api/v1/recovery/plans/${planId}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          title: form.get("title"),
          business_impact: form.get("business_impact"),
          priority: form.get("priority"),
          rto_minutes: Number(form.get("rto_minutes")),
          rpo_minutes: Number(form.get("rpo_minutes")),
        }),
      },
      token
    ));
  };

  const updateTask = (plan: RecoveryPlan, task: RecoveryTask) => {
    const nextStatus = task.status === "completed" ? "pending" : "completed";
    const approvalConfirmed = !task.requires_approval || nextStatus === "pending" ||
      window.confirm("Confirm that the required human approval was obtained and this checklist task was completed manually?");
    if (!approvalConfirmed) return;
    void perform("Checklist progress saved. No infrastructure action was performed.", () => apiRequest(
      `/api/v1/recovery/plans/${plan.id}/tasks/${task.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus, approval_confirmed: approvalConfirmed }),
      },
      token
    ));
  };

  const createService = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const dependencies = String(form.get("dependencies") ?? "")
      .split(",")
      .map((dependency) => dependency.trim())
      .filter(Boolean);
    void perform("Critical service metadata saved.", () => apiRequest(
      "/api/v1/recovery/services",
      {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          priority: form.get("priority"),
          owner_team: form.get("owner_team"),
          rto_minutes: Number(form.get("rto_minutes")),
          rpo_minutes: Number(form.get("rpo_minutes")),
          dependencies,
          alternative_procedure: form.get("alternative_procedure"),
        }),
      },
      token
    ));
    event.currentTarget.reset();
  };

  const createSimulation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void perform("Synthetic tabletop created.", () => apiRequest(
      "/api/v1/recovery/simulations",
      { method: "POST", body: JSON.stringify({ scenario_key: form.get("scenario_key") }) },
      token
    ));
  };

  const simulationAction = (simulation: RecoverySimulation, action: "start" | "pause" | "advance" | "reset" | "finish") => {
    void perform("Synthetic simulation state saved.", () => apiRequest(
      `/api/v1/recovery/simulations/${simulation.id}/${action}`,
      { method: "POST" },
      token
    ));
  };

  const exportReport = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const exported = await apiRequest<ReportResponse>(
        "/api/v1/recovery/reports/export",
        { method: "POST" },
        token
      );
      const rows: unknown[][] = [
        ["Cyber NETRA RecoveryOS account export"],
        ["Report SHA-256", exported.sha256_hash],
        ["Scope", exported.report.scope],
        ["Generated at", exported.report.generated_at],
        ["Record type", "Record ID", "Details"],
        ...exported.report.plans.map((record) => ["Recovery plan", record.id, record]),
        ...exported.report.backups.map((record) => ["Backup metadata", record.id, record]),
        ...exported.report.critical_services.map((record) => ["Critical service", record.id, record]),
        ...exported.report.simulations.map((record) => ["Synthetic simulation", record.id, record]),
        ...exported.report.approvals.map((record) => ["Approval confirmation", record.id, record]),
      ];
      const csv = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `cyber-netra-recoveryos-${exported.id}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      await refresh();
      setNotice(`Account-scoped CSV exported. SHA-256: ${exported.sha256_hash}`);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Report export failed.");
    } finally {
      setBusy(false);
    }
  };

  const inputClass = "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-600";
  const primaryButton = "inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-xs font-semibold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50";

  if (loading) {
    return <div className="glass-panel rounded-2xl p-8 text-center text-sm text-cyan-200">Loading account recovery records…</div>;
  }

  return (
    <div className="space-y-5">
      <header className="glass-panel overflow-hidden rounded-2xl border border-cyan-400/15">
        <div className="grid gap-5 p-5 lg:grid-cols-[1fr_auto] lg:items-end lg:p-7">
          <div>
            <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-cyan-300">Business continuity · disaster recovery</div>
            <h1 className="mt-2 text-2xl font-bold tracking-wide text-white">Cyber NETRA RecoveryOS</h1>
            <p className="mt-1 text-sm text-cyan-100/80">When Cyber Attacks Happen, Recovery Begins.</p>
            <p className="mt-3 max-w-3xl text-xs leading-5 text-slate-400">
              Build recovery plans and track user-entered records. This workspace never connects to or restores infrastructure.
            </p>
          </div>
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/5 px-4 py-3 text-[10px] leading-5 text-amber-100/80">
            <span className="font-mono font-semibold text-amber-200">NO LIVE FAILOVER</span>
            <br />Recommendations are rules-based. Approvals and recovery actions remain with your authorised operators.
          </div>
        </div>
        {data && (
          <div className="grid grid-cols-2 border-t border-slate-800 sm:grid-cols-4">
            {[
              { label: "BACKUP RECORDS", value: data.dashboard.backup_count, note: `${data.dashboard.backup_hash_match_count} submitted hash matches` },
              { label: "RECOVERY PLANS", value: data.dashboard.recovery_plan_count, note: "Account-scoped records" },
              { label: "CRITICAL SERVICES", value: data.dashboard.critical_service_count, note: "User-registered metadata" },
              { label: "APPROVAL TASKS", value: data.dashboard.approval_required_task_count, note: "User-confirmed; no approver workflow" },
            ].map((item) => (
              <div key={item.label} className="border-slate-800 p-4 odd:border-r even:border-r sm:border-r">
                <div className="font-mono text-[8px] tracking-wide text-slate-500">{item.label}</div>
                <div className="mt-1 text-xl font-semibold text-cyan-200">{item.value}</div>
                <div className="text-[9px] text-slate-500">{item.note}</div>
              </div>
            ))}
          </div>
        )}
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}
      {notice && <div role="status" className="break-all rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-emerald-200">{notice}</div>}

      {!data ? (
        <div className="glass-panel rounded-2xl p-6 text-sm text-slate-300">Recovery records are unavailable. Check the backend connection and retry.</div>
      ) : (
        <>
          <nav aria-label="RecoveryOS sections" className="flex gap-2 overflow-x-auto pb-1">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-pressed={tab === id}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-[10px] font-medium transition ${
                  tab === id ? "border-cyan-400/40 bg-cyan-500/10 text-cyan-100" : "border-slate-800 bg-slate-950/60 text-slate-400 hover:text-white"
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </nav>

          {tab === "overview" && (
            <div className="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
              <RecoveryTwin services={data.services} backups={data.backups} />
              <section className="glass-panel rounded-2xl p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white"><CircleAlert size={16} className="text-amber-300" /> Readiness snapshot</div>
                <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  <div className="font-mono text-[9px] text-slate-500">OVERALL READINESS</div>
                  <div className="mt-1 text-lg font-semibold text-amber-200">
                    {data.dashboard.readiness === "not_measured" ? "NOT MEASURED" : "RECORDS AVAILABLE"}
                  </div>
                  <p className="mt-2 text-[10px] leading-5 text-slate-400">
                    No readiness percentage is inferred from metadata. Backup records do not prove a successful restore.
                  </p>
                </div>
                <ul className="mt-4 space-y-3 text-[11px]">
                  <li className="flex justify-between gap-3"><span className="text-slate-400">Backups older than 7 days</span><strong className="text-amber-200">{data.dashboard.stale_backup_count}</strong></li>
                  <li className="flex justify-between gap-3"><span className="text-slate-400">Unverified backup records</span><strong className="text-amber-200">{data.dashboard.backup_unverified_count}</strong></li>
                  <li className="flex justify-between gap-3"><span className="text-slate-400">Live integrations</span><strong className="text-slate-300">NOT CONNECTED</strong></li>
                </ul>
                <button type="button" onClick={() => setTab("planner")} className={`${primaryButton} mt-5 w-full`}>
                  <Plus size={14} /> Create a recovery plan
                </button>
              </section>
            </div>
          )}

          {tab === "backups" && (
            <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
              <form onSubmit={saveBackup} className="glass-panel space-y-3 rounded-2xl p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white"><Archive size={16} className="text-cyan-300" /> Register backup metadata</div>
                <p className="text-[10px] leading-5 text-slate-400">Records are not connected to a storage service. New entries always start as UNVERIFIED. Retention days are informational; expiry is not automatic.</p>
                <input name="name" required minLength={2} maxLength={120} placeholder="Backup name" className={inputClass} />
                <input name="location_label" required minLength={2} maxLength={200} placeholder="Location label (not a credential or secret)" className={inputClass} />
                <input type="datetime-local" value={backupDate} onChange={(event) => setBackupDate(event.target.value)} required className={inputClass} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <input name="size_bytes" type="number" min="0" required placeholder="Size in bytes" className={inputClass} />
                  <input name="retention_days" type="number" min="1" max="3650" required placeholder="Retention (days)" className={inputClass} />
                </div>
                <input name="owner_team" required minLength={2} maxLength={120} placeholder="Responsible team" className={inputClass} />
                <label className="flex items-center gap-2 text-[10px] text-slate-300"><input name="encrypted" type="checkbox" /> Encryption is configured (self-reported)</label>
                <button disabled={busy} className={primaryButton}><Plus size={14} /> Save backup record</button>
              </form>

              <div className="glass-panel space-y-4 rounded-2xl p-5">
                <div>
                  <h2 className="text-sm font-semibold text-white">Backup inventory</h2>
                  {data.backups.length === 0 ? <p className="mt-2 text-xs text-slate-400">No backup records yet. Add a metadata record; it will remain unverified until a hash comparison is submitted.</p> : (
                    <div className="mt-3 space-y-2">
                      {data.backups.map((backup) => (
                        <article key={backup.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div><h3 className="text-xs font-semibold text-white">{backup.name}</h3><p className="mt-1 text-[10px] text-slate-400">{backup.location_label} · {formatBytes(backup.size_bytes)}</p></div>
                            <div className="flex items-center gap-2"><span className="rounded border border-amber-400/25 bg-amber-500/10 px-2 py-1 font-mono text-[8px] text-amber-200">{backup.verification_status.toUpperCase()}</span><button type="button" onClick={() => deleteBackup(backup)} disabled={busy} aria-label={`Delete ${backup.name} metadata`} className="rounded p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 size={13} /></button></div>
                          </div>
                          <p className="mt-2 text-[9px] text-slate-500">Recorded {formatDate(backup.backup_at)} · Owner: {backup.owner_team} · Retention: {backup.retention_days} days</p>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
                <form onSubmit={verifyBackup} className="space-y-3 border-t border-slate-800 pt-4">
                  <h3 className="text-xs font-semibold text-white">Record a SHA-256 comparison</h3>
                  <select value={verificationBackupId} onChange={(event) => setVerificationBackupId(event.target.value)} required className={inputClass}>
                    <option value="">Select a backup record</option>
                    {data.backups.map((backup) => <option key={backup.id} value={backup.id}>{backup.name}</option>)}
                  </select>
                  <input name="method" required minLength={3} maxLength={120} placeholder="Method used (e.g. independently computed SHA-256)" className={inputClass} />
                  <input name="expected_sha256" required pattern="[a-fA-F0-9]{64}" minLength={64} maxLength={64} placeholder="Expected SHA-256 (64 hex characters)" className={inputClass} />
                  <input name="observed_sha256" required pattern="[a-fA-F0-9]{64}" minLength={64} maxLength={64} placeholder="Observed SHA-256 (64 hex characters)" className={inputClass} />
                  <input name="note" maxLength={500} placeholder="Optional check note" className={inputClass} />
                  <p className="text-[9px] leading-4 text-amber-200/80">A matching user-submitted hash is not an independent storage check or restore test.</p>
                  <button disabled={busy || data.backups.length === 0} className={primaryButton}><BadgeCheck size={14} /> Record comparison</button>
                </form>
              </div>
            </div>
          )}

          {tab === "planner" && (
            <div className="grid gap-5 xl:grid-cols-[0.85fr_1.15fr]">
              <form onSubmit={createPlan} className="glass-panel space-y-3 rounded-2xl p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white"><Workflow size={16} className="text-violet-300" /> Rules-based recovery planner</div>
                <p className="text-[10px] leading-5 text-amber-200/80">Not an AI model. The checklist is a deterministic draft and must be reviewed by your incident lead.</p>
                <input name="title" required minLength={3} maxLength={120} placeholder="Plan title" className={inputClass} />
                <select name="incident_category" required className={inputClass}>
                  {INCIDENT_CATEGORIES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
                <input name="incident_reference" maxLength={80} placeholder="Incident reference (optional)" className={inputClass} />
                <textarea name="business_impact" required minLength={5} maxLength={2000} rows={3} placeholder="Describe the business impact" className={inputClass} />
                <input name="affected_systems" maxLength={1200} placeholder="Affected systems, comma-separated" className={inputClass} />
                <div className="grid gap-3 sm:grid-cols-3">
                  <select name="priority" className={inputClass}><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
                  <input name="rto_minutes" type="number" min="0" max="525600" required placeholder="RTO minutes" className={inputClass} />
                  <input name="rpo_minutes" type="number" min="0" max="525600" required placeholder="RPO minutes" className={inputClass} />
                </div>
                <button disabled={busy} className={primaryButton}><Plus size={14} /> Draft recovery checklist</button>
              </form>

              <div className="space-y-4">
                {data.plans.length === 0 && <div className="glass-panel rounded-2xl p-5 text-xs text-slate-400">No recovery plans yet. Create a draft to receive a rules-based checklist.</div>}
                {data.plans.map((plan) => (
                  <article key={plan.id} className="glass-panel space-y-4 rounded-2xl p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div><h2 className="text-sm font-semibold text-white">{plan.title}</h2><p className="mt-1 text-[10px] text-slate-400">{plan.incident_category.replaceAll("_", " ")} · {plan.priority.toUpperCase()} · {plan.incident_reference || "No incident reference"}</p></div>
                      <span className="rounded border border-cyan-400/25 bg-cyan-500/10 px-2 py-1 font-mono text-[9px] text-cyan-100">{plan.status.toUpperCase()}</span>
                    </div>
                    <div className="grid gap-2 text-[10px] text-slate-400 sm:grid-cols-2">
                      <span>RTO target: {formatDuration(plan.rto_minutes)} · RPO target: {formatDuration(plan.rpo_minutes)}</span>
                      <span>Affected: {plan.affected_systems.join(", ") || "Not recorded"}</span>
                    </div>
                    <p className="text-[10px] leading-5 text-slate-400">{plan.business_impact}</p>
                    <details className="rounded-xl border border-slate-800 bg-slate-950/40 p-3">
                      <summary className="cursor-pointer text-[10px] font-medium text-cyan-200">Edit recovery plan</summary>
                      <form onSubmit={(event) => updatePlan(event, plan.id)} className="mt-3 space-y-2">
                        <input name="title" required minLength={3} maxLength={120} defaultValue={plan.title} className={inputClass} />
                        <textarea name="business_impact" required minLength={5} maxLength={2000} defaultValue={plan.business_impact} rows={2} className={inputClass} />
                        <div className="grid gap-2 sm:grid-cols-3">
                          <select name="priority" defaultValue={plan.priority} className={inputClass}><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
                          <input name="rto_minutes" type="number" min="0" max="525600" defaultValue={plan.rto_minutes} required className={inputClass} />
                          <input name="rpo_minutes" type="number" min="0" max="525600" defaultValue={plan.rpo_minutes} required className={inputClass} />
                        </div>
                        <button disabled={busy} className={primaryButton}>Save plan</button>
                      </form>
                    </details>
                    <div className="space-y-2">
                      {plan.tasks.map((task) => (
                        <div key={task.id} className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/50 p-2.5">
                          <button
                            type="button"
                            onClick={() => updateTask(plan, task)}
                            disabled={busy}
                            aria-label={`${task.status === "completed" ? "Reopen" : "Complete"} task: ${task.title}`}
                            className={`mt-0.5 h-4 w-4 shrink-0 rounded border ${task.status === "completed" ? "border-emerald-400 bg-emerald-500/30" : "border-slate-600"}`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className={`text-[10px] ${task.status === "completed" ? "text-emerald-200 line-through" : "text-slate-200"}`}>{task.title}</p>
                            {task.requires_approval && <p className="mt-1 text-[8px] uppercase tracking-wide text-amber-200">Human approval required before completion</p>}
                          </div>
                          <span className="font-mono text-[8px] text-slate-500">{task.status}</span>
                        </div>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          {tab === "continuity" && (
            <div className="grid gap-5 xl:grid-cols-[0.85fr_1.15fr]">
              <form onSubmit={createService} className="glass-panel space-y-3 rounded-2xl p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-white"><ShieldCheck size={16} className="text-cyan-300" /> Register critical service</div>
                <input name="name" required minLength={2} maxLength={120} placeholder="Service name" className={inputClass} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <select name="priority" className={inputClass}><option value="critical">Critical</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select>
                  <input name="owner_team" required minLength={2} maxLength={120} placeholder="Responsible team" className={inputClass} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-[9px] text-slate-400">RTO target (minutes)<input name="rto_minutes" type="number" min="0" max="525600" required className={inputClass} /></label>
                  <label className="space-y-1 text-[9px] text-slate-400">RPO target (minutes)<input name="rpo_minutes" type="number" min="0" max="525600" required className={inputClass} /></label>
                </div>
                <input name="dependencies" maxLength={1200} placeholder="Dependencies, comma-separated" className={inputClass} />
                <textarea name="alternative_procedure" required minLength={5} maxLength={2000} rows={3} placeholder="Documented alternative procedure" className={inputClass} />
                <button disabled={busy} className={primaryButton}><Plus size={14} /> Save service record</button>
              </form>
              <section className="glass-panel rounded-2xl p-5">
                <h2 className="text-sm font-semibold text-white">Business continuity inventory</h2>
                <p className="mt-1 text-[10px] leading-5 text-slate-400">RTO/RPO values are owner-provided targets—not measured recovery performance.</p>
                {data.services.length === 0 ? <p className="mt-4 text-xs text-slate-400">No critical services registered.</p> : (
                  <div className="mt-4 space-y-3">
                    {data.services.map((service) => (
                      <article key={service.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div><h3 className="text-xs font-semibold text-white">{service.name}</h3><p className="mt-1 text-[9px] text-slate-400">{service.owner_team} · {service.priority.toUpperCase()}</p></div>
                          <span className="font-mono text-[8px] text-cyan-200">RTO {formatDuration(service.rto_minutes)} · RPO {formatDuration(service.rpo_minutes)}</span>
                        </div>
                        <p className="mt-2 text-[10px] text-slate-400">Dependencies: {service.dependencies.join(", ") || "None recorded"}</p>
                        <p className="mt-1 text-[10px] leading-5 text-slate-500">Fallback: {service.alternative_procedure}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {tab === "simulations" && (
            <div className="space-y-5">
              <section className="glass-panel flex flex-wrap items-end justify-between gap-4 rounded-2xl p-5">
                <div>
                  <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-amber-200">SYNTHETIC SCENARIOS ONLY</div>
                  <h2 className="mt-1 text-sm font-semibold text-white">Recovery Simulation Lab</h2>
                  <p className="mt-1 max-w-2xl text-[10px] leading-5 text-slate-400">Tabletop controls only. No attacks are executed, no infrastructure is modified, and completed drills do not prove operational recovery.</p>
                </div>
                <form onSubmit={createSimulation} className="flex flex-wrap gap-2">
                  <select name="scenario_key" required className={`${inputClass} min-w-48`}>
                    {data.scenarios.map((scenario) => <option key={scenario.key} value={scenario.key}>{scenario.title}</option>)}
                  </select>
                  <button disabled={busy} className={primaryButton}><Plus size={14} /> New tabletop</button>
                </form>
              </section>
              {data.simulations.length === 0 ? <div className="glass-panel rounded-2xl p-5 text-xs text-slate-400">No synthetic drills created.</div> : (
                <div className="grid gap-4 lg:grid-cols-2">
                  {data.simulations.map((simulation) => (
                    <article key={simulation.id} className="glass-panel space-y-4 rounded-2xl p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div><h3 className="text-sm font-semibold text-white">{simulation.title}</h3><p className="mt-1 text-[9px] text-slate-500">{simulation.scenario_key.replaceAll("_", " ")}</p></div>
                        <span className="rounded border border-violet-400/25 bg-violet-500/10 px-2 py-1 font-mono text-[8px] text-violet-200">{simulation.status.toUpperCase()}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full bg-cyan-400 transition-all" style={{ width: `${simulation.steps.length ? (simulation.progress / simulation.steps.length) * 100 : 0}%` }} />
                      </div>
                      <p className="text-[9px] text-slate-400">{simulation.progress} / {simulation.steps.length} tabletop steps recorded</p>
                      <div className="flex flex-wrap gap-2">
                        {(simulation.status === "ready" || simulation.status === "paused") && <button type="button" onClick={() => simulationAction(simulation, "start")} disabled={busy} className={primaryButton}><Play size={12} /> {simulation.status === "paused" ? "Resume" : "Start"}</button>}
                        {simulation.status === "running" && <>
                          <button type="button" onClick={() => simulationAction(simulation, "advance")} disabled={busy || simulation.progress >= simulation.steps.length} className={primaryButton}><Clock3 size={12} /> Record next step</button>
                          <button type="button" onClick={() => simulationAction(simulation, "pause")} disabled={busy} className="rounded-lg border border-slate-700 px-3 py-2 text-[10px] text-slate-300"><Pause size={12} className="mr-1 inline" />Pause</button>
                        </>}
                        {(simulation.status === "running" || simulation.status === "paused") && <button type="button" onClick={() => simulationAction(simulation, "finish")} disabled={busy} className="rounded-lg border border-emerald-400/30 px-3 py-2 text-[10px] text-emerald-200">Finish tabletop</button>}
                        {simulation.status !== "completed" && <button type="button" onClick={() => simulationAction(simulation, "reset")} disabled={busy} className="rounded-lg border border-slate-700 px-3 py-2 text-[10px] text-slate-400"><RotateCcw size={12} className="mr-1 inline" />Reset</button>}
                      </div>
                      <ol className="space-y-2 border-l border-slate-700 pl-3">
                        {simulation.timeline.map((event, index) => <li key={`${event.occurred_at}-${index}`} className="text-[9px] text-slate-300"><span className="text-slate-500">{formatDate(event.occurred_at)} · </span>{event.event}</li>)}
                      </ol>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "audit" && (
            <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
              <section className="glass-panel rounded-2xl p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div><h2 className="text-sm font-semibold text-white">Recovery activity audit</h2><p className="mt-1 text-[10px] text-slate-400">Account-scoped records; entries describe actions in this module.</p></div>
                  <button type="button" onClick={() => void exportReport()} disabled={busy} className={primaryButton}><ArrowDownToLine size={13} /> Export CSV</button>
                </div>
                {data.audit.length === 0 ? <p className="mt-4 text-xs text-slate-400">No RecoveryOS audit activity yet.</p> : (
                  <div className="mt-4 max-h-[34rem] space-y-2 overflow-y-auto">
                    {data.audit.map((event) => (
                      <article key={event.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                        <div className="flex flex-wrap justify-between gap-2"><span className="font-mono text-[9px] text-cyan-200">{event.action}</span><span className="text-[8px] text-slate-500">{formatDate(event.created_at)}</span></div>
                        <p className="mt-1 break-all text-[9px] text-slate-500">{event.resource_id || "Account event"} · {JSON.stringify(event.details)}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
              <section className="glass-panel rounded-2xl p-5">
                <h2 className="text-sm font-semibold text-white">Export evidence hashes</h2>
                <p className="mt-1 text-[10px] leading-5 text-slate-400">SHA-256 identifies the exact account-scoped metadata snapshot exported. It is not a signature or proof that a backup can be restored.</p>
                {data.reports.length === 0 ? <p className="mt-4 text-xs text-slate-400">No report snapshots exported.</p> : (
                  <div className="mt-4 space-y-2">
                    {data.reports.map((report) => (
                      <article key={report.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                        <div className="flex items-start justify-between gap-2"><p className="break-all font-mono text-[9px] text-cyan-200">{report.sha256_hash}</p><button type="button" onClick={() => deleteReport(report)} disabled={busy} aria-label="Delete export snapshot" className="rounded p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"><Trash2 size={13} /></button></div>
                        <p className="mt-1 text-[8px] text-slate-500">{formatDate(report.created_at)}</p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
