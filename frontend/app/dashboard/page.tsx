"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowUpRight, Bot, Eye, Laptop, ShieldAlert, ShieldCheck } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";
import RecoveryTwin from "@/components/recovery/RecoveryTwin";

type RecoveryDashboard = {
  readiness: "not_measured" | "records_available";
  backup_count: number;
  backup_hash_match_count: number;
  backup_unverified_count: number;
  stale_backup_count: number;
  recovery_plan_count: number;
  critical_service_count: number;
  approval_required_task_count: number;
  active_simulation_count: number;
  live_integrations_connected: false;
};

type RecoveryService = {
  id: string;
  name: string;
  priority: string;
  dependencies: string[];
};

type RecoveryBackup = {
  id: string;
  name: string;
  verification_status: string;
};

export default function DashboardOverviewPage() {
  const { user, token } = useAuth();
  const [overview, setOverview] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<{
    dashboard: RecoveryDashboard;
    services: RecoveryService[];
    backups: RecoveryBackup[];
  } | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    apiRequest("/api/v1/cybersos/dashboard-overview", {}, token)
      .then(setOverview)
      .catch((err) => setError(err.message));
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const refresh = () => {
      Promise.all([
        apiRequest<RecoveryDashboard>("/api/v1/recovery/dashboard", {}, token),
        apiRequest<{ services: RecoveryService[] }>("/api/v1/recovery/services", {}, token),
        apiRequest<{ backups: RecoveryBackup[] }>("/api/v1/recovery/backups", {}, token),
      ])
        .then(([dashboard, services, backups]) => {
          if (!active) return;
          setRecovery({ dashboard, services: services.services, backups: backups.backups });
          setRecoveryError(null);
        })
        .catch((reason: unknown) => {
          if (!active) return;
          setRecoveryError(reason instanceof Error ? reason.message : "RecoveryOS overview could not be loaded.");
        });
    };
    refresh();
    const intervalId = window.setInterval(refresh, 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [token]);

  const metrics = overview?.metrics || {
    registered_devices: 0,
    open_vulnerabilities: 0,
    cybersos_incidents: 0,
    netra_media_scans: 0,
    protection_cases: 0,
    ai_analyses: 0,
  };

  const chartData = [
    { name: "Devices", count: metrics.registered_devices },
    { name: "Open CVEs", count: metrics.open_vulnerabilities },
    { name: "NETRA Scans", count: metrics.netra_media_scans },
    { name: "CyberSOS", count: metrics.cybersos_incidents },
    { name: "AI Runs", count: metrics.ai_analyses },
  ];

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Welcome, {user?.full_name}</h1>
          <p className="text-xs text-slate-400 mt-1">
            Role: <span className="text-cyan-300 font-mono">{user?.role}</span> · MFA:{" "}
            <span className={user?.mfa_enabled ? "text-emerald-300" : "text-amber-300"}>
              {user?.mfa_enabled ? "Enabled" : "Not Enabled"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/devices" className="rounded-xl bg-cyan-500/15 border border-cyan-400/40 px-4 py-2 text-xs text-cyan-200">
            Scan Device
          </Link>
          <Link href="/dashboard/netra" className="rounded-xl bg-violet-500/20 border border-violet-400/40 px-4 py-2 text-xs text-violet-200">
            Open Cyber NETRA
          </Link>
        </div>
      </div>

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[
          { label: "Registered Devices", value: metrics.registered_devices, icon: Laptop, href: "/dashboard/devices" },
          { label: "Open Vulnerabilities", value: metrics.open_vulnerabilities, icon: ShieldAlert, href: "/dashboard/vulnerabilities" },
          { label: "Cyber NETRA Scans", value: metrics.netra_media_scans, icon: Eye, href: "/dashboard/netra" },
          { label: "Victim Protection Cases", value: metrics.protection_cases, icon: ShieldCheck, href: "/dashboard/netra" },
          { label: "CyberSOS Incidents", value: metrics.cybersos_incidents, icon: AlertCircle, href: "/dashboard/cybersos" },
          { label: "AI Copilot Analyses", value: metrics.ai_analyses, icon: Bot, href: "/dashboard/ai-copilot" },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="glass-card rounded-2xl p-5 hover:border-cyan-400/50 transition">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">{card.label}</span>
                <Icon className="h-4 w-4 text-cyan-300" />
              </div>
              <div className="mt-2 text-3xl font-bold text-white">{card.value}</div>
            </Link>
          );
        })}
      </div>

      <section className="glass-panel space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-cyan-300">Business continuity · disaster recovery</div>
            <h2 className="mt-1 text-lg font-bold text-white">Cyber NETRA RecoveryOS</h2>
            <p className="mt-1 text-[10px] text-slate-400">Account recovery records refresh every 30 seconds · no live failover or restore actions.</p>
          </div>
          <Link href="/dashboard/recovery" className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 text-[10px] font-medium text-cyan-100 hover:bg-cyan-500/20">
            Open RecoveryOS <ArrowUpRight size={13} />
          </Link>
        </div>
        {recoveryError && <p role="alert" className="rounded-lg border border-amber-400/25 bg-amber-500/5 p-3 text-[10px] text-amber-100">RecoveryOS summary unavailable: {recoveryError}</p>}
        {!recovery && !recoveryError && <p className="text-[10px] text-slate-400">Loading account recovery inventory…</p>}
        {recovery && (
          <div className="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
            <RecoveryTwin services={recovery.services} backups={recovery.backups} />
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "BACKUP RECORDS", value: recovery.dashboard.backup_count, note: `${recovery.dashboard.backup_hash_match_count} submitted hash matches` },
                  { label: "RECOVERY PLANS", value: recovery.dashboard.recovery_plan_count, note: "Account-scoped records" },
                  { label: "CRITICAL SERVICES", value: recovery.dashboard.critical_service_count, note: "Owner-provided metadata" },
                  { label: "APPROVAL TASKS", value: recovery.dashboard.approval_required_task_count, note: "No in-app approver workflow" },
                ].map((item) => (
                  <div key={item.label} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                    <div className="font-mono text-[8px] tracking-wide text-slate-500">{item.label}</div>
                    <div className="mt-1 text-xl font-semibold text-cyan-200">{item.value}</div>
                    <div className="text-[9px] text-slate-500">{item.note}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-amber-400/20 bg-amber-500/5 p-4">
                <div className="text-[10px] font-semibold text-amber-100">
                  {recovery.dashboard.readiness === "not_measured" ? "READINESS NOT MEASURED" : "RECOVERY RECORDS AVAILABLE"}
                </div>
                <p className="mt-2 text-[9px] leading-5 text-slate-400">
                  {recovery.dashboard.backup_unverified_count} unverified backup records · {recovery.dashboard.stale_backup_count} records older than 7 days.
                  {" "}User-entered RTO/RPO values are targets; submitted hash matches do not prove a successful restore.
                </p>
                <p className="mt-2 font-mono text-[8px] text-slate-500">LIVE INFRASTRUCTURE: NOT CONNECTED</p>
              </div>
            </div>
          </div>
        )}
      </section>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-white mb-4">Database-Backed Activity Distribution</h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: "#0f172a", borderColor: "#22d3ee" }} />
                <Bar dataKey="count" fill="#22d3ee" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {overview?.empty_state_note || "All counts reflect real database records for your account."}
          </p>
        </div>

        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Recent CyberSOS Incidents</h2>
          {overview?.recent_activity?.length ? (
            overview.recent_activity.map((item: any) => (
              <div key={item.id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{item.title}</span>
                  <span className="uppercase font-mono text-amber-300">{item.severity}</span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Status: {item.status}</div>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-xs text-slate-400">
              No incidents recorded yet. Honest empty state — register a device, scan media, or log an incident to see live records.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
