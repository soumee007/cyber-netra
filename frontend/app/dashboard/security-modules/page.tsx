"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Network } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

type ModuleStatus = "PARTIAL" | "DEMO" | "PLANNED";
type PlatformModule = {
  name: string;
  area: string;
  status: ModuleStatus;
  summary: string;
  href?: string;
};

const platformModules: PlatformModule[] = [
  { name: "Cyber NETRA Sentinel", area: "Device protection", status: "PARTIAL", summary: "Consent-based Windows read-only agent and device assessment routes exist; other OS adapters remain incomplete.", href: "/dashboard/devices" },
  { name: "MICRO_GAP_HUNTER", area: "Windows security posture", status: "PARTIAL", summary: "Consent-based checks cover Defender, firewall, BitLocker, Secure Boot, TPM, RDP, SMBv1, update recency, startup/software inventory, and local TCP listeners. Remediation is approval-gated and OS operations require explicit user confirmation.", href: "/dashboard/devices" },
  { name: "Netra AI", area: "AI threat analysis", status: "PARTIAL", summary: "Multilingual copilot uses an OpenAI-compatible provider when configured, otherwise it reports a rules fallback.", href: "/dashboard/ai-copilot" },
  { name: "ChakraGraph", area: "Cyber relationship intelligence", status: "DEMO", summary: "The public Community Signals view contains fictional sample relationships, not live correlation or attribution.", href: "/?view=signals" },
  { name: "MayaShield", area: "Deepfake and impersonation", status: "PARTIAL", summary: "Media screening and victim-support flows are shared with Cyber NETRA; neural detection is not configured.", href: "/dashboard/netra" },
  { name: "DarkTrace Watch", area: "Lawful exposure monitoring", status: "PARTIAL", summary: "Official CISA KEV data is live and cached for 15 minutes; explicit-consent URLhaus host reputation and authorised HIBP domain checks are available when credentials are configured.", href: "/dashboard/threats" },
  { name: "CloudKavach", area: "Cloud posture", status: "DEMO", summary: "Reviews user-supplied configuration snapshots after authorisation confirmation; it does not connect to a cloud tenant.", href: "/dashboard/security-modules#posture-audit" },
  { name: "CodeRaksha", area: "Secure code and dependency scanning", status: "PLANNED", summary: "No dedicated repository, source-code, or dependency scanner is implemented yet." },
  { name: "Cyber NETRA RecoveryOS", area: "Disaster recovery and business continuity", status: "PARTIAL", summary: "Account-scoped recovery plans, backup metadata/hash comparisons, service objectives, synthetic drills, and audit exports; no live storage connection or failover.", href: "/dashboard/recovery" },
  { name: "CASEBRIDGE", area: "Cyber incident recovery navigator", status: "PARTIAL", summary: "User-reported case intake, recovery checklist tracking, locally hashed evidence references, official resource links, and a downloadable metadata package. It does not submit reports or recover funds.", href: "/dashboard/casebridge" },
  { name: "ZeroTrust Gate", area: "Identity and access", status: "PARTIAL", summary: "Authentication, TOTP MFA, role checks, sessions, and consent controls exist; continuous device-trust enforcement does not.", href: "/dashboard/privacy" },
  { name: "PaymentKavach", area: "Payment fraud prevention", status: "DEMO", summary: "Citizen message screening can flag common pressure language; no bank, UPI, or transaction verification is connected.", href: "/dashboard/citizens" },
  { name: "CyberSOS", area: "Incident response", status: "PARTIAL", summary: "Incident records, recovery guidance, official reporting resources, and account-scoped reports are available.", href: "/dashboard/cybersos" },
  { name: "BharatShield", area: "Citizen cybersecurity", status: "PARTIAL", summary: "English, Hindi, and Bengali citizen guidance and backend message analysis are available; it is not an official service.", href: "/dashboard/citizens" },
  { name: "Research Astra", area: "Authorised security research", status: "PARTIAL", summary: "Isolated learning challenges and authorised configuration checks are available; no live-target testing is performed.", href: "/dashboard/lab" },
  { name: "Cyber NETRA", area: "Media forensics and victim protection", status: "PARTIAL", summary: "Metadata screening, evidence hashing and vault, incident records, and takedown drafts exist; deepfake model inference is not configured.", href: "/dashboard/netra" },
  { name: "GramShield", area: "Rural digital protection", status: "PARTIAL", summary: "Low-bandwidth citizen guidance and local-language message analysis are available; analysis itself needs a server connection.", href: "/dashboard/citizens" },
  { name: "Cyber Academy", area: "Student security learning", status: "PARTIAL", summary: "A student learning route exists; formal assessments, certificates, and full learning paths are not complete.", href: "/dashboard/academy" },
  { name: "BusinessKavach", area: "Small-business security", status: "DEMO", summary: "The posture form evaluates submitted samples; it does not monitor a business domain or payment system.", href: "/dashboard/security-modules#posture-audit" },
  { name: "EnterpriseKavach", area: "Enterprise security", status: "PARTIAL", summary: "Organisation membership and admin integration views exist; there is no complete multi-tenant SOC, SIEM, or SOAR.", href: "/dashboard/admin" },
  { name: "Raksha Command", area: "Government and public services", status: "PLANNED", summary: "No government or public-infrastructure environment is connected; no official affiliation is claimed." },
  { name: "Cyber NETRA AI Defence Core", area: "Explainable AI and defensive planning", status: "PARTIAL", summary: "Human-reviewed copilot analysis and a multilingual rules fallback exist; provider status is not connected at last check.", href: "/dashboard/ai-copilot" },
  { name: "Bharat CyberWatch", area: "National threat early warning", status: "DEMO", summary: "Fictional district risk and recurring-scam trend visualizations; no government authority feed or official affiliation.", href: "/dashboard/threats" },
  { name: "Netrava ForensicX", area: "Digital evidence management", status: "PARTIAL", summary: "Evidence hashing, vault storage, incident chronology, and audit records exist; chain-of-custody and long-term legal validity need formal controls.", href: "/dashboard/casebridge" },
  { name: "CrimeLink Intelligence", area: "Authorised investigation graph", status: "DEMO", summary: "Relationship samples and evidence-linked associations are labelled separately from confirmed technical matches.", href: "/dashboard/cybersos" },
  { name: "CaseBridge AI", area: "Investigation workflow assistant", status: "PARTIAL", summary: "Complaint intake, casechecklists, incident timeline, official resources, and report drafts are available.", href: "/dashboard/casebridge" },
  { name: "CyberSOS Grid", area: "Emergency incident coordination", status: "PARTIAL", summary: "Incident status, recovery checklist, and authorised escalation planning are account-scoped; external responders are not connected.", href: "/dashboard/cybersos" },
  { name: "WebShield Sentinel", area: "Authorised website security", status: "PARTIAL", summary: "Configuration snapshots and defensive posture findings exist; active external scanning requires explicit ownership confirmation.", href: "/dashboard/security-modules#posture-audit" },
  { name: "AutoPatch AI", area: "Human-approved remediation", status: "PLANNED", summary: "Secure patch, regression-test, and reviewable pull-request workflow is not implemented.", href: undefined },
  { name: "API Fortress", area: "API security intelligence", status: "DEMO", summary: "Submitted API/auth/rate-limit configuration samples can be assessed; no API gateway is connected.", href: "/dashboard/security-modules#posture-audit" },
  { name: "AttackSurface 360", area: "Owned-domain attack surface", status: "PLANNED", summary: "Continuous domain, certificate, DNS, and exposed-service monitoring requires owned-domain verification and a production provider.", href: "/dashboard/threats" },
  { name: "EnterpriseGuard", area: "SME and enterprise monitoring", status: "PARTIAL", summary: "Role-based organisation dashboards and integration status exist; no live SIEM, server, or login telemetry is connected.", href: "/dashboard/admin" },
  { name: "ThreatPulse Bharat", area: "Defensive indicator exchange", status: "PARTIAL", summary: "Official CISA KEV and URLhaus reputation data can feed defensive workflows; no private-indicator exchange network exists.", href: "/dashboard/threats" },
  { name: "SupplyChain Shield", area: "Vendor and dependency risk", status: "DEMO", summary: "Submitted vendor and configuration metadata can be reviewed; dependency databases and supplier systems are not continuously connected.", href: "/dashboard/security-modules" },
  { name: "JanRaksha AI", area: "Citizen cyber-fraud prevention", status: "PARTIAL", summary: "Suspicious-message guidance, local-language content, official reporting resources, and safety checks are available.", href: "/dashboard/citizens" },
  { name: "Netrava Defense Camera", area: "Authorised digital evidence capture", status: "PARTIAL", summary: "User-consented privacy-camera and evidence vault workflows exist for victim-support use; no covert or persistent surveillance is performed.", href: "/dashboard/netra" },
  { name: "NetraPurpleX", area: "Ethical security validation", status: "DEMO", summary: "Isolated defensive lab challenges and posture snapshots are available; no unauthorised or destructive target testing is enabled.", href: "/dashboard/lab" },
];

const moduleStatusStyles: Record<ModuleStatus, string> = {
  PARTIAL: "border-cyan-400/25 bg-cyan-500/10 text-cyan-200",
  DEMO: "border-amber-400/25 bg-amber-500/10 text-amber-200",
  PLANNED: "border-slate-600 bg-slate-800/60 text-slate-300",
};

export default function SecurityModulesPage() {
  const { token } = useAuth();
  const [moduleName, setModuleName] = useState<"web" | "api" | "cloud" | "network">("web");
  const [targetLabel, setTargetLabel] = useState("staging.example.local");
  const [authConfirmed, setAuthConfirmed] = useState(false);
  const [sampleJson, setSampleJson] = useState('{"strict-transport-security": "max-age=31536000"}');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    try {
      const parsed = JSON.parse(sampleJson || "{}");
      const res = await apiRequest(
        "/api/v1/lab/authorised-posture-check",
        {
          method: "POST",
          body: JSON.stringify({
            module: moduleName,
            target_label: targetLabel,
            authorisation_confirmed: authConfirmed,
            headers_or_config_sample: parsed,
          }),
        },
        token
      );
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const presetSample = (mod: "web" | "api" | "cloud" | "network") => {
    setModuleName(mod);
    if (mod === "web") setSampleJson('{"strict-transport-security": "max-age=31536000"}');
    if (mod === "api") setSampleJson('{"rate_limiting_enabled": false, "auth_required": true}');
    if (mod === "cloud") setSampleJson('{"public_bucket": true, "mfa_enforced": false}');
    if (mod === "network") setSampleJson('{"open_ports": [443, 3389]}');
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Network className="h-5 w-5 text-cyan-400" /> Network, Web, API &amp; Cloud Security Posture
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Evaluates user-supplied configuration snapshots only after explicit ownership/authorisation confirmation.
        </p>
      </div>

      <section className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-cyan-300">Platform module registry</div>
            <h2 className="mt-1 text-sm font-semibold text-white">{platformModules.length} modules · implementation status</h2>
          </div>
          <span className="text-[10px] text-slate-400">Manually audited scope, not a live health metric</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[9px] text-slate-400">
          <span className="rounded border border-cyan-400/25 bg-cyan-500/10 px-2 py-1 text-cyan-200">PARTIAL · working route, limited scope</span>
          <span className="rounded border border-amber-400/25 bg-amber-500/10 px-2 py-1 text-amber-200">DEMO · sample or rules-only flow</span>
          <span className="rounded border border-slate-600 bg-slate-800/60 px-2 py-1 text-slate-300">PLANNED · no dedicated route yet</span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {platformModules.map((module) => (
            <article key={module.name} className="flex min-w-0 flex-col rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold text-white">{module.name}</h3>
                  <p className="mt-0.5 text-[9px] uppercase tracking-wide text-slate-500">{module.area}</p>
                </div>
                <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[8px] ${moduleStatusStyles[module.status]}`}>{module.status}</span>
              </div>
              <p className="mt-2 flex-1 text-[10px] leading-5 text-slate-400">{module.summary}</p>
              {module.href ? (
                <Link href={module.href} className="mt-3 inline-flex items-center gap-1 self-start text-[10px] font-medium text-cyan-300 hover:text-cyan-100">
                  Open existing route <ArrowUpRight size={12} />
                </Link>
              ) : (
                <span className="mt-3 self-start text-[10px] text-slate-500">No dedicated route yet</span>
              )}
            </article>
          ))}
        </div>
      </section>

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      <form id="posture-audit" onSubmit={handleRun} className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {(["network", "web", "api", "cloud"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => presetSample(m)}
              className={`rounded-xl px-4 py-1.5 text-xs uppercase font-semibold ${
                moduleName === m ? "bg-cyan-500 text-slate-950" : "bg-slate-900 text-slate-300"
              }`}
            >
              {m} Guardian
            </button>
          ))}
        </div>

        <input
          type="text"
          required
          value={targetLabel}
          onChange={(e) => setTargetLabel(e.target.value)}
          placeholder="Target asset or staging environment label"
          className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs text-white"
        />

        <textarea
          rows={4}
          value={sampleJson}
          onChange={(e) => setSampleJson(e.target.value)}
          className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs font-mono text-cyan-200"
        />

        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input type="checkbox" checked={authConfirmed} onChange={(e) => setAuthConfirmed(e.target.checked)} />
          I verify that I own or hold explicit written authorisation for this target.
        </label>

        <button type="submit" className="rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-5 py-2 text-xs font-semibold text-white">
          Run Authorised Posture Audit
        </button>
      </form>

      {result && (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="text-sm font-semibold text-white">
            Audit Result ({result.module.toUpperCase()} · {result.target_label})
          </div>
          {result.findings?.length === 0 ? (
            <div className="text-xs text-emerald-300">No configuration issues detected in the supplied sample.</div>
          ) : (
            result.findings.map((f: any, idx: number) => (
              <div key={idx} className="rounded-xl bg-slate-900/75 border border-slate-800 p-3 text-xs">
                <div className="font-semibold text-amber-300 uppercase">[{f.severity}] {f.title}</div>
                <div className="text-slate-300 mt-1">Fix: {f.remediation}</div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
