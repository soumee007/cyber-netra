"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { apiRequest } from "@/lib/api";

const ROLES = [
  { value: "individual", label: "Individual (Personal Laptop / Citizen)" },
  { value: "student", label: "Student (Cyber Academy & Learning)" },
  { value: "researcher", label: "Security Researcher / Ethical Hacker" },
  { value: "developer", label: "Developer / Startup" },
  { value: "business", label: "Business / MSME" },
  { value: "enterprise_analyst", label: "Enterprise Security Analyst" },
];

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("individual");
  const [orgName, setOrgName] = useState("");
  const [language, setLanguage] = useState("en");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [verifyToken, setVerifyToken] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<any>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          role,
          preferred_language: language,
          organisation_name: orgName || undefined,
        }),
      });
      setVerifyToken(res.dev_verification_token || "CHECK_EMAIL");
    } catch (err: any) {
      setError(err.message || "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async () => {
    if (!verifyToken) return;
    setError(null);
    try {
      await apiRequest("/api/v1/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token: verifyToken }),
      });
      setVerified(true);
      setTimeout(() => router.push("/login"), 1200);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg glass-panel rounded-2xl p-8 space-y-5">
        <div className="text-center space-y-1">
          <Link href="/" className="inline-flex items-center gap-2 text-cyan-300 font-bold text-lg">
            <Image src="/cyber-netra/images/vajra-netra-emblem.png" alt="Cyber NETRA" width={2048} height={832} className="h-10 w-24 rounded-md object-cover" />
          </Link>
          <h1 className="text-2xl font-bold text-white">Create Your Cyber Defence Account</h1>
          <p className="text-xs text-slate-400">Role-based workspace for laptops, students, researchers, and teams.</p>
        </div>

        {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

        {!verifyToken ? (
          <form onSubmit={handleRegister} className="space-y-3.5">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Password (minimum 10 characters)</label>
              <input
                type="password"
                required
                minLength={10}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Workspace Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
                >
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Preferred Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="bn">বাংলা (Bengali)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Organisation / School (Optional)</label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 py-2.5 text-sm font-semibold text-white"
            >
              {loading ? "Creating Account..." : "Register"}
            </button>
            <div className="text-center text-xs text-slate-400">
              Already registered?{" "}
              <Link href="/login" className="text-cyan-300 hover:underline">
                Sign In
              </Link>
            </div>
          </form>
        ) : (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="h-10 w-10 text-cyan-400 mx-auto" />
            <p className="text-sm text-slate-200">
              Account created! Click below to confirm your email verification token.
            </p>
            <div className="rounded-lg bg-slate-950 border border-slate-800 p-2 text-xs font-mono text-cyan-300 break-all">
              {verifyToken}
            </div>
            {!verified ? (
              <button
                type="button"
                onClick={handleVerifyEmail}
                className="w-full rounded-xl bg-cyan-500 py-2.5 text-sm font-semibold text-slate-950"
              >
                Verify Email &amp; Continue to Login
              </button>
            ) : (
              <p className="text-xs text-emerald-300">Email verified! Redirecting to sign in...</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
