"use client";

import React, { useEffect, useState } from "react";
import { Activity, ExternalLink, PhoneCall } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

export default function CyberSOSPage() {
  const { token } = useAuth();
  const [incidents, setIncidents] = useState<any[]>([]);
  const [resources, setResources] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("financial_fraud");
  const [severity, setSeverity] = useState("high");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    apiRequest<{ resources: any[] }>("/api/v1/cybersos/resources").then((r) => setResources(r.resources || [])).catch(() => {});
    if (token) {
      apiRequest<{ incidents: any[] }>("/api/v1/cybersos/incidents", {}, token)
        .then((r) => setIncidents(r.incidents || []))
        .catch(() => {});
    }
  };

  useEffect(() => {
    load();
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest(
        "/api/v1/cybersos/incidents",
        {
          method: "POST",
          body: JSON.stringify({ title, category, severity, description }),
        },
        token
      );
      setTitle("");
      setDescription("");
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Activity className="h-5 w-5 text-amber-300" /> CyberSOS — Incident Response &amp; Recovery Centre
          </h1>
          <p className="text-xs text-amber-100/90 mt-1">
            If financial fraud or an unauthorised transfer has occurred, call <strong>1930</strong> and contact your bank immediately. Cyber NETRA does not automate banking or government actions.
          </p>
        </div>
        <a href="tel:1930" className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950">
          <PhoneCall className="h-4 w-4" /> Call 1930 (India)
        </a>
      </div>

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={handleSubmit} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Log Incident &amp; Generate Recovery Checklist</h2>
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Incident title" className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white" />
          <div className="grid grid-cols-2 gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white">
              <option value="financial_fraud">Financial / UPI Fraud</option>
              <option value="impersonation">Voice / Authority Impersonation</option>
              <option value="account_compromise">Account Compromise</option>
              <option value="phishing">Phishing / Malicious Link</option>
            </select>
            <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white">
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <textarea rows={4} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe timeline and indicators..." className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs text-white" />
          <button type="submit" className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950">
            Create Incident Record
          </button>
        </form>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Official Reporting Channels</h2>
          <div className="space-y-2.5">
            {resources.map((r) => (
              <a key={r.name} href={r.url} target="_blank" rel="noreferrer" className="block rounded-xl bg-slate-900/75 border border-slate-800 p-3 hover:border-cyan-400/40">
                <div className="flex items-center justify-between text-xs font-semibold text-cyan-300">
                  <span>{r.name}</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{r.note}</p>
              </a>
            ))}
          </div>
        </div>
      </div>

      {incidents.length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Your CyberSOS Incident Timeline</h2>
          {incidents.map((inc) => (
            <div key={inc.id} className="rounded-xl bg-slate-900/75 border border-slate-800 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="font-bold text-white">{inc.title}</span>
                <span className="font-mono uppercase text-amber-300">{inc.severity} · {inc.status}</span>
              </div>
              <p className="text-slate-300">{inc.description}</p>
              <ul className="list-disc pl-5 text-slate-400 space-y-0.5">
                {inc.recovery_checklist?.map((c: any, idx: number) => (
                  <li key={idx}>{c.step}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
