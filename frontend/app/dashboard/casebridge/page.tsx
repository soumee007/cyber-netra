"use client";

import React, { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  Check,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  FilePlus2,
  Fingerprint,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

type CaseStatus = "open" | "in_progress" | "resolved";
type CaseAction = {
  id: string;
  step: string;
  status: "pending" | "completed";
  completed_at: string | null;
  note?: string | null;
};
type CaseTimelineEvent = {
  event: string;
  occurred_at: string;
  status?: string;
  action_id?: string;
};
type EvidenceReference = {
  id: string;
  filename: string;
  file_size_bytes: number;
  sha256_hash: string;
  note?: string | null;
  added_at: string;
};
type CaseBridgeCase = {
  id: string;
  title: string;
  incident_type: string;
  severity: string;
  status: CaseStatus;
  description: string;
  occurred_at: string | null;
  timeline: CaseTimelineEvent[];
  evidence: EvidenceReference[];
  actions: CaseAction[];
  created_at: string;
  updated_at: string;
  source: "USER_REPORTED";
};
type CaseBridgeDashboard = {
  total_cases: number;
  open_cases: number;
  in_progress_cases: number;
  resolved_cases: number;
  ai_classification: "NOT_CONFIGURED";
  external_submission: false;
};
type OfficialResource = { name: string; url: string; note: string };

const incidentTypes = [
  ["upi_fraud", "UPI / payment fraud"],
  ["banking_fraud", "Banking fraud"],
  ["investment_fraud", "Investment fraud"],
  ["account_takeover", "Account takeover"],
  ["phishing", "Phishing / malicious link"],
  ["identity_impersonation", "Identity impersonation"],
  ["deepfake_harassment", "Deepfake harassment"],
  ["cyberbullying", "Cyberbullying"],
  ["job_fraud", "Job fraud"],
  ["ransomware", "Ransomware"],
  ["data_exposure", "Personal data exposure"],
];

function formatDate(value: string | null | undefined): string {
  if (!value) return "Time not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Time not recorded" : date.toLocaleString();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function statusLabel(status: CaseStatus): string {
  return status.replace("_", " ");
}

export default function CaseBridgePage() {
  const { token } = useAuth();
  const [cases, setCases] = useState<CaseBridgeCase[]>([]);
  const [dashboard, setDashboard] = useState<CaseBridgeDashboard | null>(null);
  const [resources, setResources] = useState<OfficialResource[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [incidentType, setIncidentType] = useState("upi_fraud");
  const [severity, setSeverity] = useState("high");
  const [description, setDescription] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const evidenceFormRef = useRef<HTMLFormElement>(null);

  const refresh = useCallback(async (preferredCaseId?: string) => {
    if (!token) return;
    try {
      const [dashboardData, caseData, resourceData] = await Promise.all([
        apiRequest<CaseBridgeDashboard>("/api/v1/casebridge/dashboard", {}, token),
        apiRequest<{ cases: CaseBridgeCase[] }>("/api/v1/casebridge/cases", {}, token),
        apiRequest<{ resources: OfficialResource[] }>("/api/v1/casebridge/resources"),
      ]);
      setDashboard(dashboardData);
      setCases(caseData.cases);
      setResources(resourceData.resources);
      setSelectedCaseId((current) => {
        if (preferredCaseId && caseData.cases.some((item) => item.id === preferredCaseId)) return preferredCaseId;
        if (caseData.cases.some((item) => item.id === current)) return current;
        return caseData.cases[0]?.id ?? "";
      });
      setLoadError(null);
    } catch (reason) {
      setLoadError(reason instanceof Error ? reason.message : "CASEBRIDGE data could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectedCase = useMemo(
    () => cases.find((item) => item.id === selectedCaseId) ?? null,
    [cases, selectedCaseId]
  );

  const createCase = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const created = await apiRequest<CaseBridgeCase>(
        "/api/v1/casebridge/cases",
        {
          method: "POST",
          body: JSON.stringify({
            title,
            incident_type: incidentType,
            severity,
            description,
            occurred_at: occurredAt ? new Date(occurredAt).toISOString() : null,
          }),
        },
        token
      );
      setTitle("");
      setDescription("");
      setOccurredAt("");
      await refresh(created.id);
      setNotice("Case created. The record is marked as user-reported.");
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The case could not be created.");
    } finally {
      setBusy(false);
    }
  };

  const updateCase = async (operation: () => Promise<unknown>, successMessage: string) => {
    if (!token) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await operation();
      await refresh(selectedCaseId);
      setNotice(successMessage);
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The requested update could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = (status: CaseStatus) => {
    if (!selectedCase || status === selectedCase.status) return;
    void updateCase(
      () => apiRequest(
        `/api/v1/casebridge/cases/${selectedCase.id}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
        token
      ),
      "Case status updated."
    );
  };

  const toggleAction = (action: CaseAction) => {
    if (!selectedCase) return;
    const status = action.status === "completed" ? "pending" : "completed";
    void updateCase(
      () => apiRequest(
        `/api/v1/casebridge/cases/${selectedCase.id}/actions/${action.id}`,
        { method: "PATCH", body: JSON.stringify({ status }) },
        token
      ),
      status === "completed" ? "Recovery step marked complete." : "Recovery step reopened."
    );
  };

  const addEvidence = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = evidenceFormRef.current;
    const fileInput = form?.elements.namedItem("evidence-file");
    const noteInput = form?.elements.namedItem("evidence-note");
    const file = fileInput instanceof HTMLInputElement ? fileInput.files?.[0] : undefined;
    const note = noteInput instanceof HTMLInputElement ? noteInput.value : "";
    if (!token || !selectedCase || !file) {
      setActionError("Choose a local file before adding an evidence reference.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setActionError("Files must be 25 MB or smaller to calculate a local hash.");
      return;
    }
    if (!window.crypto?.subtle) {
      setActionError("This browser does not support secure local SHA-256 hashing.");
      return;
    }
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const digest = await window.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const sha256Hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      await apiRequest(
        `/api/v1/casebridge/cases/${selectedCase.id}/evidence`,
        {
          method: "POST",
          body: JSON.stringify({
            filename: file.name,
            file_size_bytes: file.size,
            sha256_hash: sha256Hash,
            note,
          }),
        },
        token
      );
      form?.reset();
      await refresh(selectedCase.id);
      setNotice("Evidence reference saved. File contents were not uploaded.");
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The evidence reference could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const downloadPackage = async () => {
    if (!token || !selectedCase) return;
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      const report = await apiRequest<Record<string, unknown>>(
        `/api/v1/casebridge/cases/${selectedCase.id}/export`,
        {},
        token
      );
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = `casebridge-${selectedCase.id}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
      setNotice("Case package downloaded. Review it before sharing or submitting it yourself.");
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : "The case package could not be downloaded.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-3xl border border-purple-400/25 bg-gradient-to-br from-purple-950/80 via-slate-950 to-slate-950 p-6 sm:p-8">
        <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-purple-600/15 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-3xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-purple-300/25 bg-purple-400/10 px-3 py-1 font-mono text-[10px] tracking-[0.18em] text-purple-200">
              <ShieldAlert className="h-3.5 w-3.5" /> INCIDENT-TO-RECOVERY WORKFLOW
            </div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">CASEBRIDGE</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Organize your incident notes, recovery steps, and evidence references in one private workspace.
              Guidance is general and does not replace professional or official advice.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-purple-300/25 bg-purple-400/10 px-3 py-2 text-xs text-purple-100 hover:bg-purple-400/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh records
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["ALL CASES", dashboard?.total_cases ?? 0],
          ["OPEN", dashboard?.open_cases ?? 0],
          ["IN PROGRESS", dashboard?.in_progress_cases ?? 0],
          ["RESOLVED", dashboard?.resolved_cases ?? 0],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-purple-400/15 bg-slate-950/70 p-4">
            <div className="font-mono text-[9px] tracking-[0.16em] text-slate-500">{label}</div>
            <div className="mt-2 text-2xl font-semibold text-purple-100">{value}</div>
          </div>
        ))}
      </div>

      {(loadError || actionError) && (
        <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          {actionError || `Unable to load CASEBRIDGE: ${loadError}`}
        </div>
      )}
      {notice && <div role="status" className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-3 text-xs text-emerald-200">{notice}</div>}

      <div className="grid gap-6 xl:grid-cols-[0.85fr_1.5fr]">
        <div className="space-y-6">
          <form onSubmit={createCase} className="rounded-2xl border border-purple-400/20 bg-slate-950/70 p-5">
            <div className="mb-4 flex items-center gap-2">
              <FilePlus2 className="h-4 w-4 text-purple-300" />
              <h2 className="text-sm font-semibold text-white">Create a case record</h2>
            </div>
            <p className="mb-4 text-[11px] leading-5 text-slate-400">
              Information is user-reported. Do not include passwords, one-time codes, or unnecessary sensitive data.
            </p>
            <div className="space-y-3">
              <input
                required
                minLength={3}
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Short case title"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-white outline-none focus:border-purple-400"
              />
              <select value={incidentType} onChange={(event) => setIncidentType(event.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-white">
                {incidentTypes.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select value={severity} onChange={(event) => setSeverity(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-white">
                  {["critical", "high", "medium", "low"].map((item) => <option value={item} key={item}>{item[0].toUpperCase() + item.slice(1)} priority</option>)}
                </select>
                <input
                  type="datetime-local"
                  value={occurredAt}
                  onChange={(event) => setOccurredAt(event.target.value)}
                  aria-label="When the incident happened"
                  className="min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-2 py-2.5 text-[10px] text-slate-300"
                />
              </div>
              <textarea
                required
                minLength={5}
                maxLength={4000}
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What happened? Include a brief timeline, avoiding secrets or access codes."
                className="w-full resize-y rounded-xl border border-slate-700 bg-slate-900 p-3 text-xs text-white outline-none focus:border-purple-400"
              />
              <button disabled={busy || !token} type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-purple-500 px-4 py-2.5 text-xs font-semibold text-white hover:bg-purple-400 disabled:cursor-not-allowed disabled:opacity-50">
                {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <FilePlus2 className="h-4 w-4" />}
                Create user-reported case
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-slate-800 bg-slate-950/70 p-5">
            <div className="mb-3 flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-purple-300" />
              <h2 className="text-sm font-semibold text-white">Your cases</h2>
            </div>
            {loading && <p className="text-xs text-slate-400">Loading account records…</p>}
            {!loading && cases.length === 0 && !loadError && (
              <p className="rounded-xl border border-dashed border-slate-700 p-4 text-xs leading-5 text-slate-400">
                No CASEBRIDGE cases yet. Create a record to get a tailored checklist and timeline.
              </p>
            )}
            <div className="space-y-2">
              {cases.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setSelectedCaseId(item.id); setActionError(null); setNotice(null); }}
                  className={`w-full rounded-xl border p-3 text-left transition ${selectedCaseId === item.id ? "border-purple-400/50 bg-purple-500/10" : "border-slate-800 bg-slate-900/60 hover:border-purple-400/30"}`}
                >
                  <span className="block truncate text-xs font-semibold text-white">{item.title}</span>
                  <span className="mt-1 flex justify-between gap-2 text-[10px] text-slate-400">
                    <span className="truncate">{item.incident_type.replaceAll("_", " ")}</span>
                    <span className="shrink-0 uppercase text-purple-200">{statusLabel(item.status)}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          {!selectedCase ? (
            <section className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/50 p-8 text-center">
              <div>
                <ClipboardList className="mx-auto h-8 w-8 text-purple-300/70" />
                <p className="mt-3 text-sm font-medium text-slate-300">Select or create a case</p>
                <p className="mt-1 text-xs text-slate-500">Your account-scoped case details appear here.</p>
              </div>
            </section>
          ) : (
            <>
              <section className="rounded-2xl border border-purple-400/20 bg-slate-950/70 p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-purple-300/25 bg-purple-400/10 px-2 py-1 font-mono text-[9px] text-purple-200">USER-REPORTED</span>
                      <span className="font-mono text-[9px] uppercase text-slate-500">{selectedCase.severity} priority · {selectedCase.incident_type.replaceAll("_", " ")}</span>
                    </div>
                    <h2 className="break-words text-lg font-bold text-white">{selectedCase.title}</h2>
                    <p className="mt-1 text-[10px] text-slate-500">Incident time: {formatDate(selectedCase.occurred_at)} · Record updated: {formatDate(selectedCase.updated_at)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Case status"
                      value={selectedCase.status}
                      disabled={busy}
                      onChange={(event) => updateStatus(event.target.value as CaseStatus)}
                      className="rounded-lg border border-purple-300/20 bg-slate-900 px-2.5 py-2 text-[10px] uppercase text-purple-100"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                    <button type="button" disabled={busy} onClick={() => void downloadPackage()} className="inline-flex items-center gap-1.5 rounded-lg border border-purple-300/25 bg-purple-400/10 px-3 py-2 text-[10px] text-purple-100 hover:bg-purple-400/20 disabled:opacity-50">
                      <ArrowDownToLine className="h-3.5 w-3.5" /> Export package
                    </button>
                  </div>
                </div>
                <p className="mt-4 whitespace-pre-wrap text-xs leading-6 text-slate-300">{selectedCase.description}</p>
              </section>

              <section className="rounded-2xl border border-slate-800 bg-slate-950/70 p-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">Recovery checklist</h3>
                    <p className="mt-1 text-[10px] text-slate-500">General guidance for you to review; it is not an AI classification.</p>
                  </div>
                  <CheckCircle2 className="h-4 w-4 text-purple-300" />
                </div>
                <div className="space-y-2">
                  {selectedCase.actions.map((action) => (
                    <button
                      key={action.id}
                      type="button"
                      disabled={busy}
                      onClick={() => toggleAction(action)}
                      className="flex w-full items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-left hover:border-purple-400/30 disabled:opacity-50"
                    >
                      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${action.status === "completed" ? "border-purple-400 bg-purple-500 text-white" : "border-slate-600 text-transparent"}`}>
                        <Check className="h-3 w-3" />
                      </span>
                      <span className={`text-xs leading-5 ${action.status === "completed" ? "text-slate-500 line-through" : "text-slate-200"}`}>{action.step}</span>
                    </button>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-800 bg-slate-950/70 p-5">
                <div className="mb-4 flex items-center gap-2">
                  <Fingerprint className="h-4 w-4 text-purple-300" />
                  <div>
                    <h3 className="text-sm font-semibold text-white">Evidence references</h3>
                    <p className="mt-1 text-[10px] text-slate-500">SHA-256 is calculated in your browser. The selected file is not uploaded.</p>
                  </div>
                </div>
                <form ref={evidenceFormRef} onSubmit={addEvidence} className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <input name="evidence-file" type="file" required disabled={busy} className="min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-[10px] text-slate-300 file:mr-2 file:rounded-md file:border-0 file:bg-purple-500/20 file:px-2 file:py-1 file:text-[10px] file:text-purple-100" />
                  <input name="evidence-note" maxLength={1000} placeholder="Optional note" disabled={busy} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-[10px] text-white placeholder:text-slate-600 sm:col-span-1" />
                  <button disabled={busy} type="submit" className="rounded-lg border border-purple-300/25 bg-purple-500/15 px-3 py-2 text-[10px] font-medium text-purple-100 hover:bg-purple-500/25 disabled:opacity-50 sm:col-span-2">
                    Hash locally &amp; save reference
                  </button>
                </form>
                <div className="mt-3 space-y-2">
                  {selectedCase.evidence.map((item) => (
                    <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                      <div className="flex flex-wrap justify-between gap-2 text-xs">
                        <span className="break-all font-medium text-slate-200">{item.filename}</span>
                        <span className="text-slate-500">{formatBytes(item.file_size_bytes)}</span>
                      </div>
                      <code className="mt-2 block break-all text-[9px] text-purple-200/80">{item.sha256_hash}</code>
                      {item.note && <p className="mt-1 text-[10px] text-slate-400">{item.note}</p>}
                    </div>
                  ))}
                  {selectedCase.evidence.length === 0 && <p className="text-[10px] text-slate-500">No evidence references saved.</p>}
                </div>
              </section>

              <section className="rounded-2xl border border-slate-800 bg-slate-950/70 p-5">
                <div className="mb-3 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-purple-300" />
                  <h3 className="text-sm font-semibold text-white">Case timeline</h3>
                </div>
                <ol className="space-y-3 border-l border-purple-400/20 pl-4">
                  {[...selectedCase.timeline].reverse().map((entry, index) => (
                    <li key={`${entry.occurred_at}-${index}`} className="relative">
                      <span className="absolute -left-[21px] top-1 h-2 w-2 rounded-full bg-purple-400 ring-4 ring-purple-500/10" />
                      <p className="text-xs text-slate-200">{entry.event.replaceAll("_", " ")}</p>
                      <p className="mt-1 text-[10px] text-slate-500">{formatDate(entry.occurred_at)}{entry.status ? ` · ${entry.status.replaceAll("_", " ")}` : ""}</p>
                    </li>
                  ))}
                </ol>
              </section>
            </>
          )}

          <section className="rounded-2xl border border-purple-400/20 bg-purple-950/15 p-5">
            <div className="mb-3 flex items-center gap-2">
              <ExternalLink className="h-4 w-4 text-purple-300" />
              <h3 className="text-sm font-semibold text-white">Official support resources</h3>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {resources.map((resource) => (
                <a key={resource.url} href={resource.url} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 hover:border-purple-400/35">
                  <span className="text-xs font-medium text-purple-100">{resource.name}</span>
                  <span className="mt-1 block text-[10px] leading-4 text-slate-400">{resource.note}</span>
                </a>
              ))}
            </div>
          </section>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-400/20 bg-amber-500/5 p-4 text-[10px] leading-5 text-amber-100/80">
        <div className="mb-1 flex items-center gap-2 font-semibold text-amber-100">
          <AlertTriangle className="h-3.5 w-3.5" /> Important boundaries
        </div>
        CASEBRIDGE stores case details and evidence metadata only. It does not upload evidence files, verify a hash as proof of authenticity or custody,
        classify incidents with AI, submit reports, contact banks, freeze transactions, or recover funds. For financial cyber fraud in India, contact
        your bank through a verified channel and call 1930 promptly.
      </div>
    </div>
  );
}
