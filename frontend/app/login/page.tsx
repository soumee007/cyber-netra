"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Lock, Mail, KeyRound, ShieldCheck } from "lucide-react";
import { apiRequest } from "@/lib/api";
import { useAuth } from "@/components/AuthContext";

export default function LoginPage() {
  const router = useRouter();
  const { loginWithTokens } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [showMfa, setShowMfa] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [resetMode, setResetMode] = useState(false);
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [otpMode, setOtpMode] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID || "";
  const [authMethods, setAuthMethods] = useState<{ google: boolean; email_otp: boolean } | null>(null);

  useEffect(() => {
    apiRequest<{ google: boolean; email_otp: boolean }>("/api/v1/auth/methods")
      .then(setAuthMethods)
      .catch(() => setAuthMethods({ google: false, email_otp: false }));
  }, []);

  const handleGoogleLogin = useCallback(async (credential: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<any>("/api/v1/auth/google", {
        method: "POST",
        body: JSON.stringify({ credential }),
      });
      loginWithTokens(res.access_token, res.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Google sign-in failed.");
    } finally {
      setLoading(false);
    }
  }, [loginWithTokens, router]);

  useEffect(() => {
    if (!googleClientId || document.querySelector('script[data-cyber-netra-google]')) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.dataset.cyberNetraGoogle = "true";
    script.onload = () => {
      const google = (window as typeof window & {
        google?: {
          accounts?: {
            id?: {
              initialize: (config: { client_id: string; callback: (response: { credential: string }) => void }) => void;
              renderButton: (element: HTMLElement, config: Record<string, unknown>) => void;
            };
          };
        };
      }).google;
      const container = document.getElementById("cyber-netra-google-signin");
      if (google?.accounts?.id && container) {
        google.accounts.id.initialize({
          client_id: googleClientId,
          callback: (response) => void handleGoogleLogin(response.credential),
        });
        google.accounts.id.renderButton(container, {
          theme: "filled_black",
          size: "large",
          shape: "pill",
          text: "continue_with",
          width: 320,
        });
      }
    };
    document.head.appendChild(script);
  }, [googleClientId, handleGoogleLogin]);

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>("/api/v1/auth/login/otp/request", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setOtpSent(true);
      setResetNotice(res.message);
    } catch (err: any) {
      setError(err.message || "Could not send a sign-in code.");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<any>("/api/v1/auth/login/otp/verify", {
        method: "POST",
        body: JSON.stringify({ email, code: otpCode }),
      });
      loginWithTokens(res.access_token, res.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Invalid sign-in code.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<any>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password, mfa_code: mfaCode || undefined }),
      });
      loginWithTokens(res.access_token, res.user);
      router.push("/dashboard");
    } catch (err: any) {
      const msg = err.message || "Login failed.";
      if (msg.toLowerCase().includes("mfa")) setShowMfa(true);
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest<any>("/api/v1/auth/password-reset/request", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setResetNotice(
        res.dev_reset_token
          ? `Dev recovery token generated: ${res.dev_reset_token}`
          : res.message
      );
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest("/api/v1/auth/password-reset/confirm", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, new_password: newPassword }),
      });
      setResetNotice("Password updated successfully. You may now sign in.");
      setResetMode(false);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden px-4 py-12">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-400/10 bg-cyan-400/[0.025] shadow-[0_0_120px_rgba(34,211,238,.08),inset_0_0_80px_rgba(139,92,246,.05)]" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full border border-violet-400/10 [transform:translate(-50%,-50%)_rotateX(68deg)]" />
      <div className="relative w-full max-w-md glass-panel rounded-2xl p-8 space-y-6 shadow-[0_25px_80px_rgba(2,132,199,.12)]">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2 text-cyan-300 font-bold text-lg">
            <Image src="/cyber-netra/images/vajra-netra-emblem.png" alt="Cyber NETRA" width={2048} height={832} className="h-10 w-24 rounded-md object-cover" />
          </Link>
          <h1 className="text-2xl font-bold text-white">
            {resetMode ? "Account Recovery" : "Sign in to Security Centre"}
          </h1>
          <p className="text-xs text-slate-400">
            Protected by bcrypt hashing, JWT sessions, rate limiting, and optional TOTP MFA.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>
        )}
        {resetNotice && (
          <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-3 text-xs text-cyan-200 break-all">
            {resetNotice}
          </div>
        )}

        {!resetMode ? (
          <div className="space-y-4">
            {googleClientId && (
              <div className="space-y-2">
                <div id="cyber-netra-google-signin" className="flex justify-center" />
                <div className="flex items-center gap-3 text-[10px] text-slate-500">
                  <div className="h-px flex-1 bg-slate-800" />
                  OR
                  <div className="h-px flex-1 bg-slate-800" />
                </div>
              </div>
            )}
            {!googleClientId && (
              <div className="rounded-2xl border border-slate-700/80 bg-slate-950/70 p-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-700 bg-white text-lg font-bold text-slate-900 shadow-lg">G</div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white">Continue with Google</div>
                    <div className="mt-0.5 text-[10px] text-slate-500">Provider setup pending</div>
                  </div>
                  <span className="rounded-full border border-slate-700 px-2 py-1 text-[9px] text-slate-400">NOT READY</span>
                </div>
              </div>
            )}
            {otpMode ? (
              <form onSubmit={otpSent ? verifyOtp : requestOtp} className="space-y-3">
                <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-[11px] text-cyan-100">
                  <ShieldCheck className="mr-1 inline h-3.5 w-3.5" /> Email OTP sign-in adds a 10-minute, one-time code.
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Gmail or account email"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
                />
                {otpSent && (
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="6-digit OTP"
                    className="w-full rounded-xl bg-slate-950 border border-cyan-500/40 px-3.5 py-2.5 text-center text-lg tracking-[0.4em] text-white"
                  />
                )}
                <button type="submit" disabled={loading} className="w-full rounded-xl border border-cyan-400/50 py-2.5 text-xs font-semibold text-cyan-200 disabled:opacity-50">
                  {loading ? "Processing..." : otpSent ? "Verify & Sign In" : "Send Email OTP"}
                </button>
                <button type="button" onClick={() => { setOtpMode(false); setOtpSent(false); setOtpCode(""); }} className="w-full text-xs text-slate-400 hover:text-white">
                  Use password sign-in
                </button>
              </form>
            ) : (
              <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Email Address</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  placeholder="you@example.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Password</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-9 pr-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  placeholder="••••••••••••"
                />
              </div>
            </div>

            {showMfa && (
              <div>
                <label className="block text-xs text-cyan-300 mb-1">Authenticator MFA Code (6 digits)</label>
                <div className="relative">
                  <KeyRound className="h-4 w-4 text-cyan-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-cyan-500/50 pl-9 pr-3 py-2.5 text-sm text-white focus:outline-none"
                    placeholder="123456"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
            >
              {loading ? "Authenticating..." : "Sign In"}
            </button>

            <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
              <button type="button" onClick={() => setResetMode(true)} className="hover:text-cyan-300">
                Forgot password?
              </button>
              <Link href="/register" className="text-cyan-300 hover:underline">
                Create account
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setOtpMode(true)}
              disabled={authMethods?.email_otp === false}
              className="w-full rounded-xl border border-cyan-400/40 py-2.5 text-xs font-semibold text-cyan-200 disabled:cursor-not-allowed disabled:border-slate-700 disabled:text-slate-500"
            >
              {authMethods?.email_otp === false ? "Email OTP — SMTP setup pending" : "Sign in with Email OTP"}
            </button>
          </form>
          )}
          </div>
        ) : (
          <div className="space-y-4">
            <form onSubmit={handleRequestReset} className="space-y-3">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Account email"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
              />
              <button type="submit" className="w-full rounded-xl border border-cyan-400/50 py-2 text-xs font-semibold text-cyan-200">
                Request Recovery Token
              </button>
            </form>
            <form onSubmit={handleConfirmReset} className="space-y-3 border-t border-slate-800 pt-3">
              <input
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Recovery token"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
              />
              <input
                type="password"
                required
                minLength={10}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 10 chars)"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
              />
              <button type="submit" className="w-full rounded-xl bg-cyan-500 py-2 text-xs font-semibold text-slate-950">
                Confirm New Password
              </button>
            </form>
            <button type="button" onClick={() => setResetMode(false)} className="text-xs text-slate-400 hover:text-white">
              Back to Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
