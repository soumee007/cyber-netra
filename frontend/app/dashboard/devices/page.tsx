"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Laptop, ShieldCheck, Upload } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest, getApiBase } from "@/lib/api";

type CheckStatus = "passed" | "needs_attention" | "unsupported" | "unknown" | "informational";
type FindingSeverity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "INFORMATIONAL";

type DeviceCheck = {
  check_id: string;
  title: string;
  status: CheckStatus;
  detail: string;
  recommendation: string;
  severity?: FindingSeverity;
  confidence?: number;
  evidence?: string;
  affected_component?: string;
  potential_impact?: string;
  remediation?: string;
  verification_status?: "verified" | "unverified" | "not_applicable";
  timestamp?: string;
};

type DeviceAssessment = {
  id: string;
  data_source: string;
  permission_status: string;
  summary_passed: number;
  summary_attention: number;
  summary_unsupported: number;
  checks: DeviceCheck[];
  scanned_at: string;
};

type Device = {
  id: string;
  device_name: string;
  manufacturer: string;
  model_name?: string | null;
  os_family: string;
  os_version?: string | null;
  agent_id: string;
  latest_assessment: DeviceAssessment | null;
};

type AgentReport = {
  data_source?: string;
  permission_status?: string;
  os_info?: Record<string, unknown>;
  checks?: DeviceCheck[];
  installed_software?: Record<string, unknown>[];
  startup_apps?: Record<string, unknown>[];
};

export default function DevicesPage() {
  const { token } = useAuth();
  const [devices, setDevices] = useState<Device[]>([]);
  const [deviceName, setDeviceName] = useState("");
  const [manufacturer, setManufacturer] = useState("Dell");
  const [modelName, setModelName] = useState("");
  const [osFamily, setOsFamily] = useState("Windows");
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [jsonInput, setJsonInput] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDevices = useCallback(() => {
    if (!token) return;
    apiRequest<{ devices: Device[] }>("/api/v1/devices", {}, token)
      .then((res) => {
        setDevices(res.devices || []);
        if (res.devices.length > 0) {
          setSelectedDeviceId((current) => current || res.devices[0].id);
        }
      })
      .catch((error) => setError(error instanceof Error ? error.message : "Could not load registered devices."));
  }, [token]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest(
        "/api/v1/devices",
        {
          method: "POST",
          body: JSON.stringify({
            device_name: deviceName,
            manufacturer,
            model_name: modelName || undefined,
            os_family: osFamily,
            permission_granted: permissionGranted,
          }),
        },
        token
      );
      setDeviceName("");
      setModelName("");
      setNotice("Device registered. Download and run the read-only PowerShell agent to submit real posture data.");
      loadDevices();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register the device.");
    }
  };

  const handleDownloadAgent = async () => {
    try {
      const res = await fetch(`${getApiBase()}/api/v1/devices/agent/windows-script`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error(`Could not download the Windows agent (HTTP ${res.status}).`);
      }
      const text = await res.text();
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "cyber_netra_device_guardian.ps1";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not download the Windows agent.");
    }
  };

  const handleSubmitAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const parsed: AgentReport = JSON.parse(jsonInput.replace(/^\uFEFF/, ""));
      if (parsed.permission_status !== "granted") {
        throw new Error("The report must confirm that you granted permission for this local assessment.");
      }
      if (!parsed.data_source || !parsed.checks?.length) {
        throw new Error("The report must include its data source and at least one collected check.");
      }
      await apiRequest(
        "/api/v1/devices/assessments",
        {
          method: "POST",
          body: JSON.stringify({
            device_id: selectedDeviceId,
            data_source: parsed.data_source,
            permission_status: parsed.permission_status,
            os_info: parsed.os_info || {},
            checks: parsed.checks,
            installed_software: parsed.installed_software || [],
            startup_apps: parsed.startup_apps || [],
          }),
        },
        token
      );
      setNotice("Device assessment stored in database.");
      setJsonInput("");
      loadDevices();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid report JSON or upload error.");
    }
  };

  const latestChecks = devices.flatMap((device) => device.latest_assessment?.checks ?? []);
  const attentionFindings = latestChecks.filter((check) => check.status === "needs_attention");
  const highRiskFindings = attentionFindings.filter((check) => check.severity === "CRITICAL" || check.severity === "HIGH");

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Laptop className="h-5 w-5 text-cyan-400" />
            Windows Micro Gap Hunter · Device Guardian
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Consent-based Windows checks cover Defender, firewall, BitLocker, Secure Boot, TPM, RDP, SMBv1, hotfix recency, startup metadata, installed software, and local TCP listeners. No remote scanning or automatic changes.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadAgent}
          className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
        >
          <Download className="h-4 w-4" /> Download Windows Agent (.ps1)
        </button>
      </div>

      {notice && <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">{notice}</div>}
      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      {latestChecks.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Collected checks", value: latestChecks.length },
            { label: "Reported attention findings", value: attentionFindings.length },
            { label: "High / critical findings", value: highRiskFindings.length },
          ].map((metric) => (
            <div key={metric.label} className="glass-panel rounded-xl p-4">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">{metric.label}</div>
              <div className="mt-1 text-xl font-semibold text-white">{metric.value}</div>
            </div>
          ))}
          <div className="sm:col-span-3 text-[11px] text-slate-500">
            These are evidence counts, not a calibrated overall security score. Informational inventory is not counted as a vulnerability.
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={handleRegister} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">1. Register Your Device</h2>
          <input
            type="text"
            required
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            placeholder="Device label (e.g., My Dell Inspiron 15)"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
            >
              {["Dell", "HP", "Lenovo", "ASUS", "Acer", "MSI", "Apple", "Other"].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={osFamily}
              onChange={(e) => setOsFamily(e.target.value)}
              className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="Windows">Windows 10/11 (Active Agent)</option>
              <option value="macOS">macOS (Future Adapter)</option>
              <option value="Linux">Linux (Future Adapter)</option>
            </select>
          </div>
          <input
            type="text"
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
            placeholder="Model (optional, e.g., XPS 13 / ThinkPad T14)"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs text-white"
          />
          <label className="flex items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={permissionGranted} onChange={(e) => setPermissionGranted(e.target.checked)} />
            I grant explicit read-only assessment permission for this device. This is unchecked by default.
          </label>
          <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white">
            Register Device
          </button>
        </form>

        <form onSubmit={handleSubmitAssessment} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Upload className="h-4 w-4 text-cyan-400" /> 2. Upload Local Agent JSON Report
          </h2>
          <select
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          >
            <option value="">Select registered device...</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.device_name} ({d.manufacturer} · {d.os_family})
              </option>
            ))}
          </select>
          <textarea
            rows={5}
            required
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder="Paste cyber_netra_device_assessment.json from the local agent. It must include permission_status: granted."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs font-mono text-slate-200"
          />
          <button type="submit" disabled={!selectedDeviceId} className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-40">
            Ingest Assessment
          </button>
        </form>
      </div>

      <div className="space-y-4">
        <h2 className="text-sm font-semibold text-white">Registered Devices &amp; Latest Posture Checks</h2>
        {devices.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400">
            No devices registered yet. A website cannot inspect your laptop directly; register your device and run the local read-only PowerShell script.
          </div>
        ) : (
          devices.map((d) => (
            <div key={d.id} className="glass-panel rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-base font-semibold text-white">{d.device_name}</div>
                  <div className="text-xs text-slate-400">
                    {d.manufacturer} {d.model_name || ""} · {d.os_family} {d.os_version || ""} · Agent ID:{" "}
                    <span className="font-mono text-cyan-300">{d.agent_id}</span>
                  </div>
                </div>
                {d.latest_assessment && (
                  <div className="flex gap-2 text-xs font-mono">
                    <span className="rounded bg-emerald-500/20 px-2 py-1 text-emerald-300">
                      Passed: {d.latest_assessment.summary_passed}
                    </span>
                    <span className="rounded bg-amber-500/20 px-2 py-1 text-amber-300">
                      Attention: {d.latest_assessment.summary_attention}
                    </span>
                  </div>
                )}
              </div>

              {d.latest_assessment ? (
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="text-[11px] text-slate-400">
                    Source: {d.latest_assessment.data_source} · Permission: {d.latest_assessment.permission_status} · Scanned:{" "}
                    {new Date(d.latest_assessment.scanned_at).toLocaleString()}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {d.latest_assessment.checks?.map((chk) => (
                      <div key={chk.check_id} className="rounded-xl bg-slate-900/75 border border-slate-800 p-3">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-white flex items-center gap-1.5">
                            <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" /> {chk.title}
                          </span>
                          <div className="flex items-center gap-2">
                            {chk.severity && <span className="font-mono text-[9px] text-violet-200">{chk.severity}</span>}
                            <span
                              className={`uppercase font-mono text-[10px] ${
                                chk.status === "passed"
                                  ? "text-emerald-300"
                                  : chk.status === "needs_attention"
                                    ? "text-amber-300"
                                    : "text-slate-400"
                              }`}
                            >
                              {chk.status.replaceAll("_", " ")}
                            </span>
                          </div>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">{chk.evidence || chk.detail}</div>
                        {chk.potential_impact && <div className="mt-1 text-[11px] text-amber-200/80">Potential impact: {chk.potential_impact}</div>}
                        {(chk.confidence !== undefined || chk.verification_status) && (
                          <div className="mt-1 text-[10px] text-slate-500">
                            {chk.confidence !== undefined && `Confidence: ${Math.round(chk.confidence * 100)}%`}
                            {chk.confidence !== undefined && chk.verification_status && " · "}
                            {chk.verification_status && `Verification: ${chk.verification_status}`}
                          </div>
                        )}
                        <div className="mt-1 text-[11px] text-cyan-300/90">{chk.remediation || chk.recommendation}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-400">No local assessment uploaded yet.</div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
