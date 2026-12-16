"use client";

import React, { useEffect, useState } from "react";
import { FileText, Plus } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

export default function ReportsPage() {
  const { token } = useAuth();
  const [reports, setReports] = useState<any[]>([]);

  const load = () => {
    if (!token) return;
    apiRequest<{ reports: any[] }>("/api/v1/cybersos/reports", {}, token)
      .then((r) => setReports(r.reports || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [token]);

  const generateReport = async () => {
    await apiRequest("/api/v1/cybersos/reports/generate", { method: "POST" }, token);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="h-5 w-5 text-cyan-400" /> Security Reports
          </h1>
          <p className="text-xs text-slate-400 mt-1">Database-backed posture summaries mapped to NIST CSF 2.0, OWASP, CVSS 4.0, and MITRE ATT&amp;CK.</p>
        </div>
        <button type="button" onClick={generateReport} className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950">
          <Plus className="h-4 w-4" /> Generate Snapshot Report
        </button>
      </div>

      {reports.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400">No reports generated yet.</div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="glass-panel rounded-2xl p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="font-semibold text-white">{r.title}</span>
                <span className="text-slate-400">{new Date(r.created_at).toLocaleString()}</span>
              </div>
              <pre className="rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-cyan-200 overflow-x-auto">
                {JSON.stringify(r.content, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
