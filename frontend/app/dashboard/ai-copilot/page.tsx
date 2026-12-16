"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Bot } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";
import type { MascotState } from "@/components/3d/VajraMascot";

const VajraMascot = dynamic(() => import("@/components/3d/VajraMascot"), { ssr: false });

export default function AICopilotPage() {
  const { token, language, enable3D } = useAuth();
  const [taskType, setTaskType] = useState("message_analysis");
  const [prompt, setPrompt] = useState("");
  const [lang, setLang] = useState<string>(language);
  const [mascotState, setMascotState] = useState<MascotState>("idle");
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = () => {
    if (!token) return;
    apiRequest<{ history: any[] }>("/api/v1/ai/history", {}, token)
      .then((r) => setHistory(r.history || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, [token]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMascotState("thinking");
    try {
      const res = await apiRequest(
        "/api/v1/ai/analyze",
        {
          method: "POST",
          body: JSON.stringify({ task_type: taskType, prompt, language: lang }),
        },
        token
      );
      setResult(res);
      setMascotState(res.risk_level === "high" ? "alert" : "speaking");
      loadHistory();
    } catch (err: any) {
      setMascotState("alert");
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-4">
          <VajraMascot state={mascotState} enabled={enable3D} heightClass="h-52" />
        </div>
        <form onSubmit={handleAnalyze} className="lg:col-span-8 space-y-3">
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Bot className="h-5 w-5 text-cyan-400" /> Cyber NETRA AI Security Copilot
          </h1>
          <p className="text-xs text-slate-400">
            Supports OpenAI-compatible APIs on the backend. When no key is configured, runs a transparent rules-based fallback and states that clearly.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <select value={taskType} onChange={(e) => setTaskType(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white">
              <option value="message_analysis">Suspicious Message / Coercion Check</option>
              <option value="log_summary">Security Log Summary</option>
              <option value="cve_explain">CVE &amp; Vulnerability Explanation</option>
              <option value="chat">General Cyber Safety Q&amp;A</option>
            </select>
            <select value={lang} onChange={(e) => setLang(e.target.value)} className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white">
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="bn">বাংলা (Bengali)</option>
            </select>
          </div>
          <textarea
            rows={4}
            required
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Example: URGENT! This is a government investigation. Send your OTP immediately. Do not tell anyone."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs text-white"
          />
          <button type="submit" className="rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-2 text-xs font-semibold text-white">
            Run Analysis
          </button>
        </form>
      </div>

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      {result && (
        <div className="glass-panel rounded-2xl p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-white text-sm">Analysis Explanation</span>
            <span className="rounded bg-violet-500/20 border border-violet-400/30 px-2.5 py-0.5 font-mono text-[10px] text-violet-200">
              {result.provider_status}
            </span>
          </div>
          <p className="text-slate-200 text-sm">{result.explanation}</p>
          {result.score_disclaimer && <p className="text-[11px] text-amber-300">{result.score_disclaimer}</p>}
          {result.recommended_next_steps?.length > 0 && (
            <ul className="list-disc pl-5 text-slate-300 space-y-1">
              {result.recommended_next_steps.map((s: string, i: number) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">Recent Copilot History</h2>
          {history.map((h) => (
            <div key={h.id} className="rounded-xl bg-slate-900/75 border border-slate-800 p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-cyan-300 font-mono">{h.task_type} ({h.language})</span>
                <span className="text-slate-400 font-mono">{h.provider_status}</span>
              </div>
              <div className="text-slate-300 mt-1 truncate">{h.input_summary}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
