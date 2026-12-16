"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";
import RecoveryTwin from "./RecoveryTwin";

type RecoverySummary = {
  backup_count: number;
  recovery_plan_count: number;
  critical_service_count: number;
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

type RecoveryOverview = {
  dashboard: RecoverySummary;
  services: RecoveryService[];
  backups: RecoveryBackup[];
};

export default function RecoveryHero() {
  const { token, loading: authLoading } = useAuth();
  const [data, setData] = useState<RecoveryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!token) {
      setLoading(false);
      setData(null);
      setError(null);
      setUpdatedAt(null);
      return;
    }

    let active = true;
    const refresh = async () => {
      try {
        const [dashboard, services, backups] = await Promise.all([
          apiRequest<RecoverySummary & { readiness: string }>("/api/v1/recovery/dashboard", {}, token),
          apiRequest<{ services: RecoveryService[] }>("/api/v1/recovery/services", {}, token),
          apiRequest<{ backups: RecoveryBackup[] }>("/api/v1/recovery/backups", {}, token),
        ]);
        if (!active) return;
        setData({ dashboard, services: services.services, backups: backups.backups });
        setUpdatedAt(new Date().toISOString());
        setError(null);
      } catch (reason: unknown) {
        if (!active) return;
        setError(reason instanceof Error ? reason.message : "RecoveryOS data could not be refreshed.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void refresh();
    const intervalId = window.setInterval(() => void refresh(), 30_000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [authLoading, token]);

  return (
    <section className="trustrail-hero-art recovery-hero" aria-label="Cyber NETRA RecoveryOS live overview">
      <div className="w-full space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-cyan-300">Recovery operations</div>
            <h2 className="mt-1 text-sm font-semibold text-white">Cyber NETRA RecoveryOS</h2>
          </div>
          {data && (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/25 bg-emerald-500/10 px-2 py-1 font-mono text-[8px] text-emerald-200">
              <RefreshCw size={10} /> {error ? "LAST SYNC STALE" : "LIVE ACCOUNT DATA"}
            </span>
          )}
        </div>

        {authLoading && <p className="text-xs text-slate-400">Checking signed-in account…</p>}
        {!authLoading && !token && (
          <>
            <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-4">
              <p className="text-xs text-slate-300">Sign in to load your private recovery inventory.</p>
              <Link href="/login" className="mt-3 inline-flex items-center gap-1 text-xs text-cyan-200 hover:text-cyan-100">
                Sign in to Cyber NETRA <ArrowUpRight size={13} />
              </Link>
            </div>
            <RecoveryTwin
              services={[]}
              backups={[]}
              emptyLabel="SIGN IN REQUIRED"
              emptyMessage="Sign in to load your private service and backup records into the live recovery twin."
            />
          </>
        )}
        {token && loading && <p className="text-xs text-slate-400">Loading account recovery records…</p>}
        {error && (
          <p role="alert" className="rounded-lg border border-amber-400/25 bg-amber-500/5 p-3 text-xs text-amber-100">
            RecoveryOS refresh issue: {error}
          </p>
        )}
        {data && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[
                ["BACKUPS", data.dashboard.backup_count],
                ["SERVICES", data.dashboard.critical_service_count],
                ["PLANS", data.dashboard.recovery_plan_count],
              ].map(([label, count]) => (
                <div key={label} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                  <div className="font-mono text-[8px] text-slate-500">{label}</div>
                  <div className="mt-1 text-lg font-semibold text-cyan-200">{count}</div>
                </div>
              ))}
            </div>
            <RecoveryTwin services={data.services} backups={data.backups} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[9px] text-slate-500">
                Updated {updatedAt ? new Date(updatedAt).toLocaleTimeString() : "—"} · metadata only; no live infrastructure connection
              </span>
              <Link href="/dashboard/recovery" className="inline-flex items-center gap-1 text-xs text-cyan-200 hover:text-cyan-100">
                Open full RecoveryOS <ArrowUpRight size={13} />
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
