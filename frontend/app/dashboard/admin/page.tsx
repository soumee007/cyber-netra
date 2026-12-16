"use client";

import React, { useEffect, useState } from "react";
import { Settings } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

type Integration = {
  provider_key: string;
  display_name: string;
  env_var: string;
  status: string;
};

type AuditEntry = {
  id: string;
  action: string;
  resource_type: string;
  created_at: string;
};

type IntegrationHealth = {
  status: string;
  detail?: string;
  checked_at?: string;
};

export default function AdminIntegrationsPage() {
  const { token, user } = useAuth();
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [healthResults, setHealthResults] = useState<Record<string, IntegrationHealth>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checkingProvider, setCheckingProvider] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const [integrationResponse, auditResponse] = await Promise.all([
          apiRequest<{ integrations: Integration[] }>("/api/v1/admin/integrations", {}, token),
          apiRequest<{ audit_logs: AuditEntry[] }>("/api/v1/admin/audit-logs", {}, token),
        ]);
        if (active) {
          setIntegrations(integrationResponse.integrations);
          setAuditLogs(auditResponse.audit_logs);
        }
      } catch (error) {
        if (active) {
          setLoadError(error instanceof Error ? error.message : "Could not load integrations and audit history.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [token]);

  const checkHealth = async (key: string) => {
    setCheckingProvider(key);
    try {
      const res = await apiRequest<IntegrationHealth>(
        `/api/v1/admin/integrations/${key}/health-check`,
        { method: "POST" },
        token
      );
      setHealthResults((p) => ({ ...p, [key]: res }));
    } catch (error) {
      setHealthResults((p) => ({
        ...p,
        [key]: {
          status: "Error",
          detail: error instanceof Error ? error.message : "Provider health check failed.",
        },
      }));
    } finally {
      setCheckingProvider(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Settings className="h-5 w-5 text-cyan-400" /> API Integrations &amp; Audit Trail
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Secrets stay server-side. “Configured (Unverified)” means a setting exists; “Connected” appears only after a provider health check succeeds.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {integrations.map((intg) => {
          const check = healthResults[intg.provider_key];
          const statusText = check?.status || intg.status;
          return (
            <div key={intg.provider_key} className="glass-panel rounded-2xl p-4 space-y-2 text-xs">
              <div className="font-semibold text-white">{intg.display_name}</div>
              <div className="font-mono text-[11px] text-slate-400">{intg.env_var}</div>
              <div className="flex items-center justify-between pt-1">
                <span
                  className={`font-mono px-2 py-0.5 rounded text-[10px] ${
                    statusText === "Connected"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : statusText === "Error"
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {statusText}
                </span>
                {(user?.role === "admin" || user?.role === "enterprise_analyst") && (
                  <button
                    type="button"
                    onClick={() => checkHealth(intg.provider_key)}
                    disabled={checkingProvider === intg.provider_key}
                    className="text-cyan-300 hover:underline"
                  >
                    {checkingProvider === intg.provider_key ? "Checking…" : "Health Check"}
                  </button>
                )}
              </div>
              {check?.detail && <div className="text-[11px] text-slate-400">{check.detail}</div>}
              {statusText === "Missing" && (
                <div className="text-[11px] leading-5 text-amber-200/80">
                  Set {intg.env_var} in the backend environment, then restart the API. Never put provider secrets in frontend settings.
                </div>
              )}
              {statusText === "Configured (Unverified)" && (
                <div className="text-[11px] leading-5 text-slate-400">
                  Enabled but not yet verified. Run a health check to confirm provider connectivity.
                </div>
              )}
            </div>
          );
        })}
      </div>

      {loadError && <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{loadError}</div>}
      {loading && <div role="status" className="text-xs text-slate-400">Loading integrations and audit history…</div>}
      {!loading && !loadError && integrations.length === 0 && (
        <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 text-xs text-slate-400">
          No integration status was returned by the backend.
        </div>
      )}
      <div className="text-[11px] text-slate-500">
        CISA KEV uses its public official catalogue and does not require an API key. Other providers remain unavailable until their server-side credentials are configured and verified.
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-2">
        <h2 className="text-sm font-semibold text-white">Audit Logs</h2>
        <div className="space-y-1.5 max-h-72 overflow-y-auto">
          {!loading && auditLogs.length === 0 && <p className="text-xs text-slate-500">No audit entries are available for this account yet.</p>}
          {auditLogs.map((lg) => (
            <div key={lg.id} className="rounded-lg bg-slate-900/75 border border-slate-800 px-3 py-2 text-xs flex flex-wrap justify-between gap-2">
              <span className="font-mono text-cyan-300">{lg.action}</span>
              <span className="text-slate-400">{lg.resource_type} · {new Date(lg.created_at).toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
