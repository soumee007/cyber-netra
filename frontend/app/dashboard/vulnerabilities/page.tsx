"use client";

import React, { useEffect, useState } from "react";
import { Download, Search, ShieldAlert } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

export default function VulnerabilitiesPage() {
  const { token } = useAuth();
  const [vulns, setVulns] = useState<any[]>([]);
  const [cveQuery, setCveQuery] = useState("CVE-2024-3094");
  const [cveResult, setCveResult] = useState<any>(null);
  const [kevStatus, setKevStatus] = useState<any>(null);

  const [asset, setAsset] = useState("");
  const [cveId, setCveId] = useState("");
  const [evidence, setEvidence] = useState("");
  const [severity, setSeverity] = useState("medium");
  const [fix, setFix] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadVulns = () => {
    if (!token) return;
    apiRequest<{ vulnerabilities: any[] }>("/api/v1/vulnerabilities", {}, token)
      .then((res) => setVulns(res.vulnerabilities || []))
      .catch(() => {});
    apiRequest("/api/v1/vulnerabilities/feeds/cisa-kev", {}, token)
      .then(setKevStatus)
      .catch(() => {});
  };

  useEffect(() => {
    loadVulns();
  }, [token]);

  const handleCveLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest(`/api/v1/vulnerabilities/cve/${encodeURIComponent(cveQuery)}`, {}, token);
      setCveResult(res);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest(
        "/api/v1/vulnerabilities",
        {
          method: "POST",
          body: JSON.stringify({
            cve_id: cveId || undefined,
            affected_asset: asset,
            evidence,
            severity,
            recommended_fix: fix,
          }),
        },
        token
      );
      setAsset("");
      setCveId("");
      setEvidence("");
      setFix("");
      loadVulns();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const exportCsv = () => {
    const header = "CVE,Asset,Severity,Confidence,Status,Fix\n";
    const rows = vulns
      .map((v) => `"${v.cve_id || ""}","${v.affected_asset}","${v.severity}","${v.confidence}","${v.verification_status}","${v.recommended_fix.replace(/"/g, '""')}"`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cyber_netra_vulnerabilities.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-cyan-400" /> Vulnerability Centre
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            NVD CVE 2.0 &amp; CISA KEV adapters. Findings require exact asset evidence and never assume vulnerability from software name alone.
          </p>
        </div>
        <button type="button" onClick={exportCsv} className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/40 px-3.5 py-2 text-xs text-cyan-200">
          <Download className="h-3.5 w-3.5" /> Export CSV
        </button>
      </div>

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">CVE Lookup (NVD Adapter)</h2>
          <form onSubmit={handleCveLookup} className="flex gap-2">
            <input
              type="text"
              value={cveQuery}
              onChange={(e) => setCveQuery(e.target.value)}
              placeholder="CVE-2024-3094"
              className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <button type="submit" className="inline-flex items-center gap-1 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950">
              <Search className="h-3.5 w-3.5" /> Lookup
            </button>
          </form>
          {cveResult && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="font-mono text-cyan-300">{cveResult.cve_id}</span>
                <span className="font-mono text-amber-300">{cveResult.feed_status}</span>
              </div>
              <p className="text-slate-300">{cveResult.description || cveResult.message}</p>
            </div>
          )}
          {kevStatus && (
            <div className="text-[11px] text-slate-400">
              CISA KEV Adapter Status: <span className="font-mono text-amber-300">{kevStatus.feed_status}</span> — {kevStatus.message}
            </div>
          )}
        </div>

        <form onSubmit={handleAddFinding} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Record Verified Asset Finding</h2>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" required value={asset} onChange={(e) => setAsset(e.target.value)} placeholder="Affected asset & exact version" className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
            <input type="text" value={cveId} onChange={(e) => setCveId(e.target.value)} placeholder="CVE ID (optional)" className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
          </div>
          <input type="text" required value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Evidence (e.g., installed build/config output)" className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
          <div className="grid grid-cols-3 gap-2">
            <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <input type="text" required value={fix} onChange={(e) => setFix(e.target.value)} placeholder="Recommended remediation" className="col-span-2 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
          </div>
          <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white">Save Finding</button>
        </form>
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Findings Ledger</h2>
        {vulns.length === 0 ? (
          <div className="text-xs text-slate-400">No vulnerability findings logged yet.</div>
        ) : (
          <div className="space-y-2">
            {vulns.map((v) => (
              <div key={v.id} className="rounded-xl bg-slate-900/75 border border-slate-800 p-3 text-xs flex flex-wrap justify-between gap-2">
                <div>
                  <div className="font-semibold text-white">
                    {v.affected_asset} {v.cve_id ? `(${v.cve_id})` : ""}
                  </div>
                  <div className="text-slate-400 mt-0.5">Evidence: {v.evidence} · Fix: {v.recommended_fix}</div>
                </div>
                <span className="uppercase font-mono text-amber-300">{v.severity} · {v.verification_status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
