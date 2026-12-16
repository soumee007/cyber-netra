"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Swords } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

export default function AdversaryMindLabPage() {
  const { token } = useAuth();
  const [challenges, setChallenges] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [reports, setReports] = useState<Record<string, any>>({});

  const load = () => {
    if (!token) return;
    apiRequest<{ challenges: any[] }>("/api/v1/lab/challenges", {}, token)
      .then((r) => setChallenges(r.challenges || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [token]);

  const submitAnswer = async (id: string) => {
    const res = await apiRequest<any>(
      "/api/v1/lab/challenges/attempt",
      {
        method: "POST",
        body: JSON.stringify({ challenge_id: id, submitted_answer: answers[id] || "" }),
      },
      token
    );
    setReports((prev) => ({ ...prev, [id]: res }));
    load();
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Swords className="h-5 w-5 text-cyan-400" /> AdversaryMind — Authorised Defensive Lab
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Controlled defensive CTF scenarios and purple-team detection reports mapped to MITRE ATT&amp;CK and OWASP Top 10:2025.
        </p>
      </div>

      <div className="space-y-4">
        {challenges.map((c) => (
          <div key={c.id} className="glass-panel rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  {c.title}
                  {c.solved && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                </div>
                <div className="text-[11px] font-mono text-cyan-300 mt-0.5">
                  {c.difficulty} · {c.mitre_mapping}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-300">{c.scenario}</p>
            <div className="text-[11px] text-slate-400">Hint: {c.hint}</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={answers[c.id] || ""}
                onChange={(e) => setAnswers((p) => ({ ...p, [c.id]: e.target.value }))}
                placeholder="Enter defensive control or risk category..."
                className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => submitAnswer(c.id)}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950"
              >
                Verify &amp; Generate Report
              </button>
            </div>
            {reports[c.id] && (
              <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1">
                <div className={reports[c.id].solved ? "text-emerald-300 font-semibold" : "text-amber-300 font-semibold"}>
                  Status: {reports[c.id].detection_report.detection_status}
                </div>
                <div className="text-slate-300">Remediation: {reports[c.id].detection_report.remediation}</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
