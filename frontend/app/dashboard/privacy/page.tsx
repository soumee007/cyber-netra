"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Lock } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

export default function PrivacyAndMfaPage() {
  const { user, token, refreshProfile } = useAuth();
  const [consents, setConsents] = useState<Record<string, boolean>>({});
  const [sessions, setSessions] = useState<any[]>([]);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauth_uri: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    if (!token) return;
    apiRequest<{ consents: Record<string, boolean> }>("/api/v1/cybersos/consents", {}, token)
      .then((r) => setConsents(r.consents || {}))
      .catch(() => {});
    apiRequest<{ sessions: any[] }>("/api/v1/auth/sessions", {}, token)
      .then((r) => setSessions(r.sessions || []))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [token]);

  const toggleConsent = async (key: string, nextVal: boolean) => {
    await apiRequest(
      "/api/v1/cybersos/consents",
      { method: "PUT", body: JSON.stringify({ consent_key: key, granted: nextVal }) },
      token
    );
    setConsents((p) => ({ ...p, [key]: nextVal }));
  };

  const initMfa = async () => {
    setError(null);
    const res = await apiRequest<any>("/api/v1/auth/mfa/setup", { method: "POST" }, token);
    setMfaSetup(res);
  };

  const verifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/api/v1/auth/mfa/verify", { method: "POST", body: JSON.stringify({ code: mfaCode }) }, token);
      setNotice("TOTP MFA enabled successfully.");
      setMfaSetup(null);
      await refreshProfile();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const logoutAll = async () => {
    await apiRequest("/api/v1/auth/logout-all", { method: "POST" }, token);
    setNotice("All active sessions revoked.");
    load();
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Lock className="h-5 w-5 text-cyan-400" /> Privacy Centre, MFA &amp; Session Management
        </h1>
        <p className="text-xs text-slate-400 mt-1">Manage granular consent scopes, TOTP multi-factor authentication, and active JWT sessions.</p>
      </div>

      {notice && <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">{notice}</div>}
      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Granular Consent Controls</h2>
          {Object.entries(consents).map(([key, val]) => (
            <label key={key} className="flex items-center justify-between rounded-xl bg-slate-900/75 border border-slate-800 p-3 text-xs">
              <span className="font-mono text-slate-200">{key}</span>
              <input type="checkbox" checked={val} onChange={(e) => toggleConsent(key, e.target.checked)} />
            </label>
          ))}
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-violet-400" /> Multi-Factor Authentication (TOTP)
          </h2>
          <div className="text-xs text-slate-300">
            Status: <span className={user?.mfa_enabled ? "text-emerald-300 font-semibold" : "text-amber-300"}>{user?.mfa_enabled ? "Enabled" : "Not Enabled"}</span>
          </div>
          {!mfaSetup ? (
            <button type="button" onClick={initMfa} className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white">
              {user?.mfa_enabled ? "Rotate MFA Secret" : "Setup Authenticator MFA"}
            </button>
          ) : (
            <form onSubmit={verifyMfa} className="space-y-2.5 text-xs">
              <div className="rounded-xl bg-slate-950 p-3 font-mono text-[11px] text-cyan-300 break-all">
                Secret: {mfaSetup.secret}
              </div>
              <input
                type="text"
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                placeholder="Enter 6-digit authenticator code"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
              />
              <button type="submit" className="rounded-xl bg-cyan-500 px-4 py-2 font-semibold text-slate-950">
                Verify &amp; Enable MFA
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Session History</h2>
          <button type="button" onClick={logoutAll} className="rounded-xl border border-rose-400/40 px-3 py-1.5 text-xs text-rose-300">
            Revoke All Sessions
          </button>
        </div>
        <div className="space-y-2">
          {sessions.map((s) => (
            <div key={s.id} className="rounded-xl bg-slate-900/75 border border-slate-800 p-3 text-xs flex flex-wrap justify-between gap-2">
              <span className="text-slate-300 truncate max-w-md">{s.user_agent || "Browser/API client"} ({s.ip_address})</span>
              <span className={s.revoked ? "text-rose-400 font-mono" : "text-emerald-300 font-mono"}>
                {s.revoked ? "REVOKED" : "ACTIVE"}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
