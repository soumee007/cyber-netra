"use client";

import React, { useEffect, useState } from "react";
import { Copy, KeyRound, Lock, ShieldCheck, ShieldOff } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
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
  const [setupLoading, setSetupLoading] = useState(false);
  const [disableLoading, setDisableLoading] = useState(false);
  const [copied, setCopied] = useState(false);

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
    setSetupLoading(true);
    try {
      const res = await apiRequest<any>("/api/v1/auth/mfa/setup", { method: "POST" }, token);
      setMfaSetup(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSetupLoading(false);
    }
  };

  const copySecret = async () => {
    if (!mfaSetup) return;
    await navigator.clipboard.writeText(mfaSetup.secret);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const disableMfa = async () => {
    setError(null);
    setDisableLoading(true);
    try {
      await apiRequest("/api/v1/auth/mfa/disable", { method: "POST" }, token);
      setNotice("TOTP MFA disabled.");
      setMfaSetup(null);
      await refreshProfile();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDisableLoading(false);
    }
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

        <div className="relative overflow-hidden rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/[0.08] via-slate-950 to-violet-500/[0.08] p-5 shadow-[0_20px_60px_rgba(34,211,238,.08)]">
          <div className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full border border-cyan-300/10 shadow-[0_0_70px_rgba(34,211,238,.12)] [transform:perspective(500px)_rotateX(58deg)]" />
          <div className="relative flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-violet-400" /> Multi-Factor Authentication
            </h2>
            <span className={`rounded-full border px-2 py-1 font-mono text-[9px] ${
              user?.mfa_enabled
                ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                : "border-amber-400/30 bg-amber-500/10 text-amber-300"
            }`}>
              {user?.mfa_enabled ? "ACTIVE" : "NOT ENABLED"}
            </span>
          </div>

          <div className="relative mt-4 flex items-center gap-4">
            <div className={`flex h-24 w-24 shrink-0 items-center justify-center rounded-full border ${
              user?.mfa_enabled
                ? "border-emerald-300/40 bg-emerald-500/10 shadow-[0_0_45px_rgba(52,211,153,.18)]"
                : "border-cyan-300/25 bg-cyan-500/[0.06] shadow-[0_0_45px_rgba(34,211,238,.12)]"
            } [transform:perspective(280px)_rotateY(-8deg)]`}>
              {user?.mfa_enabled ? (
                <ShieldCheck className="h-10 w-10 text-emerald-300" />
              ) : (
                <ShieldOff className="h-10 w-10 text-cyan-300" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white">
                {user?.mfa_enabled ? "MFA protection active" : "Protect this account"}
              </div>
              <p className="mt-1 text-[11px] leading-5 text-slate-400">
                TOTP requires a 6-digit code from an authenticator app on every password sign-in.
              </p>
              <div className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-slate-500">
                TOTP · 30-second codes · offline authenticator
              </div>
            </div>
          </div>

          {!mfaSetup ? (
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={initMfa}
                disabled={setupLoading}
                className="rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {setupLoading ? "Generating secure key…" : user?.mfa_enabled ? "Rotate MFA Key" : "Setup Authenticator MFA"}
              </button>
              {user?.mfa_enabled && (
                <button
                  type="button"
                  onClick={disableMfa}
                  disabled={disableLoading}
                  className="rounded-xl border border-rose-400/40 px-4 py-2 text-xs font-semibold text-rose-300 disabled:opacity-50"
                >
                  {disableLoading ? "Disabling…" : "Disable MFA"}
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={verifyMfa} className="mt-5 grid gap-4 sm:grid-cols-[150px_1fr]">
              <div className="flex items-center justify-center rounded-2xl border border-slate-700 bg-white p-2">
                <QRCodeSVG value={mfaSetup.otpauth_uri} size={134} level="M" includeMargin />
              </div>
              <div className="space-y-2.5 text-xs">
                <p className="text-[11px] leading-5 text-slate-400">
                  Scan this QR with Google Authenticator, Microsoft Authenticator, or another TOTP app.
                </p>
                <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 p-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-[10px] text-cyan-300">{mfaSetup.secret}</code>
                  <button type="button" onClick={copySecret} className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2 py-1 text-[10px] text-slate-300">
                    <Copy className="h-3 w-3" /> {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="w-full rounded-xl bg-slate-950 border border-cyan-500/40 px-3 py-2 text-center text-lg tracking-[0.35em] text-white"
                />
                <button type="submit" className="w-full rounded-xl bg-cyan-500 px-4 py-2 font-semibold text-slate-950">
                  Verify &amp; Activate MFA
                </button>
              </div>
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
