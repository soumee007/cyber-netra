"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Lock, Mail, KeyRound } from "lucide-react";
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
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md glass-panel rounded-2xl p-8 space-y-6">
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
          </form>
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
