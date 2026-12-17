"use client";

import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { FormEvent, useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bell,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Copy,
  FileCheck2,
  Globe2,
  Hand,
  Link2,
  LockKeyhole,
  LoaderCircle,
  Menu,
  MessageSquareText,
  Network,
  Orbit,
  PhoneCall,
  RefreshCw,
  ScanSearch,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { apiRequest, getApiBase } from "@/lib/api";
import type { GlobeEventNode } from "@/components/3d/CyberEarth";
import RecoveryHero from "@/components/recovery/RecoveryHero";
import { dashboardModules } from "@/lib/dashboardModules";

const CyberEarth = dynamic(() => import("@/components/3d/CyberEarth"), {
  ssr: false,
  loading: () => <div className="trustrail-earth-loading" role="status">Loading 3D Earth…</div>,
});
const CyberLogo = dynamic(() => import("@/components/3d/CyberCrimeLogo"), {
  ssr: false,
  loading: () => <div className="trustrail-earth-loading" role="status">Loading 3D cyber defence emblem…</div>,
});

type View = "overview" | "world" | "verify" | "signals" | "reports";
type BackendStatus = "checking" | "connected" | "offline";
type ThreatEvent = {
  id: string;
  region: string;
  country: string;
  event_type: string;
  severity: string;
  status: string;
  description: string;
};
type ThreatFeed = {
  feed_mode: string;
  disclaimer: string;
  events: ThreatEvent[];
};
type BackendHealth = { status: string; app: string; ai_provider_configured: boolean };
type RiskResult = {
  score: number;
  level: "Low" | "Elevated" | "High";
  findings: string[];
  advice: string[];
};

const sampleMessage =
  "URGENT: Your account will be blocked in 30 minutes. Share the OTP sent to your phone and transfer the refundable verification fee now. Do not tell anyone.";

const navItems: { id: View; label: string; icon: typeof Activity }[] = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "world", label: "3D cyber world", icon: Orbit },
  { id: "verify", label: "Verify a request", icon: ScanSearch },
  { id: "signals", label: "Community signals", icon: Globe2 },
  { id: "reports", label: "My safety checks", icon: FileCheck2 },
];

const worldLocations: (GlobeEventNode & { path?: string })[] = [
  { id: "village", region: "South Asia", country: "India", lat: 22.57, lng: 88.36, event_type: "GramShield Village", severity: "info", status: "AVAILABLE", description: "Opens Citizen Safety with English, Hindi, and Bengali guidance and message analysis. No rural community network or field telemetry is connected.", path: "/dashboard/citizens" },
  { id: "citizens", region: "South Asia", country: "India", lat: 28.61, lng: 77.2, event_type: "Citizen Protection City", severity: "info", status: "AVAILABLE", description: "CyberSOS provides an existing authenticated route for incident guidance and protection cases.", path: "/dashboard/cybersos" },
  { id: "students", region: "South Asia", country: "India", lat: 12.97, lng: 77.59, event_type: "Student Cyber Academy", severity: "info", status: "AVAILABLE", description: "The existing Academy module provides a platform page for student learning.", path: "/dashboard/academy" },
  { id: "business", region: "South Asia", country: "India", lat: 19.07, lng: 72.87, event_type: "Business District", severity: "info", status: "AVAILABLE", description: "Opens the authorized posture-assessment module for user-provided configuration samples. No company tenant, domain, or payment system is connected.", path: "/dashboard/security-modules#posture-audit" },
  { id: "enterprise", region: "North America", country: "United States", lat: 40.71, lng: -74.01, event_type: "Enterprise Security Tower", severity: "info", status: "AVAILABLE", description: "The existing admin dashboard is role-restricted. It does not imply an enterprise or SIEM integration is active.", path: "/dashboard/admin" },
  { id: "government", region: "North America", country: "United States", lat: 38.9, lng: -77.04, event_type: "Government Cyber Command", severity: "info", status: "AVAILABLE", description: "Opens the defensive posture registry for authorized review. This is not a government service; no public-sector system, affiliation, or telemetry is connected.", path: "/dashboard/security-modules" },
  { id: "research", region: "North America", country: "United States", lat: 37.42, lng: -122.08, event_type: "Research Astra Campus", severity: "info", status: "AVAILABLE", description: "The existing security lab provides defensive, authorised research exercises.", path: "/dashboard/lab" },
  { id: "darktrace", region: "Europe", country: "United Kingdom", lat: 51.51, lng: -0.13, event_type: "DarkTrace Intelligence Centre", severity: "info", status: "AVAILABLE", description: "Threat intelligence and owned-domain exposure pages are available; lawful external provider feeds may remain unconfigured.", path: "/dashboard/threats" },
  { id: "forensics", region: "East Asia", country: "Japan", lat: 35.68, lng: 139.69, event_type: "Digital Forensics Laboratory", severity: "info", status: "AVAILABLE", description: "Cyber NETRA provides an existing authenticated media-safety and victim-support page.", path: "/dashboard/netra" },
  { id: "cloud", region: "Europe", country: "Germany", lat: 52.52, lng: 13.4, event_type: "Cloud Defence Centre", severity: "info", status: "CONCEPT", description: "Cloud posture integrations are not connected in this prototype." },
  { id: "space", region: "South Asia", country: "India", lat: 28.57, lng: 77.21, event_type: "Space Security Laboratory", severity: "info", status: "AVAILABLE", description: "Opens the isolated defensive research lab and its learning exercises. No satellite, spacecraft, or operational space infrastructure is connected.", path: "/dashboard/lab" },
  { id: "global", region: "Europe", country: "France", lat: 48.86, lng: 2.35, event_type: "Global Cyber Command", severity: "info", status: "AVAILABLE", description: "The authenticated platform overview is available. It is not a multi-organisation SOC or global intelligence feed.", path: "/dashboard" },
];

function assessMessage(message: string): RiskResult {
  const text = message.toLowerCase();
  const checks: [RegExp, string, number][] = [
    [/\b(urgent|immediately|right now|within \d+ minutes?|today only|act fast|last warning)\b/i, "Pressure to act immediately", 22],
    [/\b(otp|one.time password|verification code|pin|password|passcode)\b/i, "Requests a secret code or credential", 30],
    [/\b(send|transfer|pay|payment|fee|deposit|refund|upi|bank|account)\b/i, "Requests money or payment details", 22],
    [/\b(don't tell|do not tell|keep.{0,12}secret|tell nobody|confidential)\b/i, "Asks you to keep the request secret", 18],
    [/\b(blocked|suspend|arrest|police|legal action|penalty|fine)\b/i, "Uses a threat or fear of consequences", 16],
    [/\b(click|open|visit|http|www\.|\.com|\.in)\b/i, "Includes a link or directs you to a website", 10],
    [/\b(remote access|screen share|install this app|anydesk|teamviewer)\b/i, "Requests remote access to your device", 24],
  ];
  const matches = checks.filter(([pattern]) => pattern.test(text));
  const findings = matches.map(([, finding]) => finding);
  const score = Math.min(98, matches.reduce((total, [, , points]) => total + points, 4));
  const level: RiskResult["level"] = score >= 55 ? "High" : score >= 25 ? "Elevated" : "Low";

  const advice = [
    "Pause. Do not share an OTP, password, PIN, or recovery code with anyone.",
    "Contact the person or organisation using a number or website you find independently.",
    "Do not use links or phone numbers included in the suspicious message.",
  ];
  if (/\b(otp|one.time password|verification code|pin|password|passcode)\b/i.test(text)) {
    advice.unshift("Never disclose a one-time code—even if the caller claims to be your bank or the government.");
  }
  if (/\b(pay|payment|fee|deposit|refund|upi|bank|transfer)\b/i.test(text)) {
    advice.push("If you already sent money in India, call 1930 promptly and report at cybercrime.gov.in.");
  }
  return { score, level, findings, advice: [...new Set(advice)] };
}

export default function Home() {
  const [activeView, setActiveView] = useState<View>("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<RiskResult | null>(null);
  const [toast, setToast] = useState("");
  const [reported, setReported] = useState<string[]>([]);
  const [autoClearMessage, setAutoClearMessage] = useState(false);
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking");
  const [selectedLocationId, setSelectedLocationId] = useState("village");
  const [threeDEnabled, setThreeDEnabled] = useState(true);
  const [threatFeed, setThreatFeed] = useState<ThreatFeed | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [feedLoading, setFeedLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const selectedLocation = worldLocations.find((location) => location.id === selectedLocationId) ?? worldLocations[0];

  const refreshLiveData = useCallback(async () => {
    setFeedLoading(true);
    const [healthResult, feedResult] = await Promise.allSettled([
      apiRequest<BackendHealth>("/health"),
      apiRequest<ThreatFeed>("/api/v1/threats/global-map"),
    ]);

    if (healthResult.status === "fulfilled" && healthResult.value.status === "healthy") {
      setBackendStatus("connected");
    } else {
      setBackendStatus("offline");
    }

    if (feedResult.status === "fulfilled") {
      setThreatFeed(feedResult.value);
      setFeedError(null);
      setLastUpdated(new Date().toISOString());
    } else {
      setFeedError(feedResult.reason instanceof Error ? feedResult.reason.message : "Threat feed request failed.");
    }
    setFeedLoading(false);
  }, []);

  useEffect(() => {
    void refreshLiveData();
    const intervalId = window.setInterval(() => void refreshLiveData(), 60_000);
    return () => window.clearInterval(intervalId);
  }, [refreshLiveData]);

  useEffect(() => {
    const requestedView = new URLSearchParams(window.location.search).get("view");
    const matchedView = navItems.find((item) => item.id === requestedView);
    if (matchedView) setActiveView(matchedView.id);
  }, []);

  const notify = (text: string) => {
    setToast(text);
    window.setTimeout(() => setToast(""), 3200);
  };

  const runCheck = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!message.trim()) {
      notify("Paste a message or request to check first.");
      return;
    }
    setResult(assessMessage(message));
    if (autoClearMessage) setMessage("");
  };

  const createReport = () => {
    if (!result) return;
    setReported((previous) => [`Check ${previous.length + 1} · ${result.level} risk · just now`, ...previous]);
    notify("Safety check saved on this device.");
  };

  const copyVerificationScript = async () => {
    const script = "I can't verify this request right now. I'll contact you using a number or channel I already trust.";
    try {
      await navigator.clipboard.writeText(script);
      notify("Verification message copied.");
    } catch {
      notify("Clipboard access is unavailable. You can use the suggested wording shown here.");
    }
  };

  return (
    <div className="trustrail-shell">
      <aside className={`trustrail-sidebar ${mobileNavOpen ? "trustrail-sidebar-open" : ""}`}>
        <div className="trustrail-brand">
          <div className="trustrail-brand-mark"><Image src="/cyber-netra/images/vajra-netra-emblem.png" alt="" width={2048} height={832} priority className="h-full w-full rounded-lg object-cover" /></div>
          <div>
          <div className="trustrail-brand-name">CYBER<span> NETRA</span></div>
          <div className="trustrail-brand-caption">SEE EVERY THREAT · SECURE EVERY CONNECTION</div>
          </div>
          <button className="trustrail-close-nav" aria-label="Close menu" onClick={() => setMobileNavOpen(false)}><X size={18} /></button>
        </div>

        <div className="trustrail-profile">
          <div className="trustrail-avatar">S</div>
          <div className="trustrail-profile-copy"><strong>Safety workspace</strong><small>Personal protection</small></div>
          <ChevronDown size={15} className="text-slate-400" />
        </div>

        <div className="trustrail-nav-label">YOUR SPACE</div>
        <nav className="trustrail-nav" aria-label="Main navigation">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => { setActiveView(id); setMobileNavOpen(false); }} className={`trustrail-nav-item ${activeView === id ? "is-active" : ""}`}>
              <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
              {id === "reports" && reported.length > 0 && <span className="trustrail-nav-count">{reported.length}</span>}
            </button>
          ))}
        </nav>

        <Link href="/login" className="trustrail-platform-link"><Shield size={15} /> Sign in to full platform <ArrowUpRight size={13} /></Link>

        <div className="trustrail-sidebar-bottom">
          <div className="trustrail-help-card">
            <div className="trustrail-help-icon"><Hand size={17} /></div>
            <strong>Need help right now?</strong>
            <p>If money was transferred in India, call the national cyber fraud helpline.</p>
            <a href="tel:1930"><PhoneCall size={14} /> Call 1930</a>
          </div>
          <div className="trustrail-user">
            <div className="trustrail-user-avatar">SM</div>
            <div><strong>My account</strong><small>Private by default</small></div>
            <button aria-label="Help and settings" onClick={() => notify("Your checks stay in this browser in this prototype.")}><CircleHelp size={17} /></button>
          </div>
        </div>
      </aside>

      {mobileNavOpen && <button className="trustrail-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}

      <main className="trustrail-main">
        <header className="trustrail-topbar">
          <button className="trustrail-menu-button" aria-label="Open menu" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
          <div className="trustrail-breadcrumb">Workspace <span>/</span> {navItems.find((item) => item.id === activeView)?.label}</div>
          <div className="trustrail-top-actions">
            <div className={`trustrail-api-status api-status-${backendStatus}`} role="status">
              <span /> {backendStatus === "checking" ? "CHECKING API" : backendStatus === "connected" ? "BACKEND CONNECTED" : "BACKEND OFFLINE"}
            </div>
            <button className="trustrail-icon-button" aria-label="Notifications" onClick={() => notify("You're all caught up.")}><Bell size={17} /></button>
            <div className="trustrail-top-avatar">S</div>
          </div>
        </header>

        <div className="trustrail-content">
          {activeView === "overview" && (
            <>
              <section className="trustrail-welcome">
                <div>
                  <div className="trustrail-eyebrow"><Sparkles size={14} /> YOUR PERSONAL TRUST LAYER</div>
                  <h1>Pause. Verify.<br /><span>Then trust.</span></h1>
                  <p>When a message feels urgent, take a breath. Check the signs and find a safer next step—before you share, send, or click.</p>
                  <button className="trustrail-primary-button" onClick={() => { setActiveView("verify"); document.getElementById("message-checker")?.focus(); }}>
                    Check a message <ArrowRight size={16} />
                  </button>
                </div>
                <CyberLogo />
              </section>

              <section className="trustrail-stat-row" aria-label="Prototype indicators">
                <div className="trustrail-stat"><div className="trustrail-stat-icon stat-lilac"><ScanSearch size={17} /></div><div><small>YOUR CHECKS</small><strong>{reported.length.toString().padStart(2, "0")} <span>saved locally</span></strong></div><ArrowUpRight size={15} className="trustrail-stat-arrow" /></div>
                <div className="trustrail-stat"><div className="trustrail-stat-icon stat-peach"><ShieldAlert size={17} /></div><div><small>THREAT FEED EVENTS</small><strong>{threatFeed ? String(threatFeed.events.length).padStart(2, "0") : "—"} <span>{threatFeed?.feed_mode ?? "awaiting API"}</span></strong></div><ArrowDownRight size={15} className="trustrail-stat-arrow" /></div>
                <div className="trustrail-stat"><div className="trustrail-stat-icon stat-mint"><Server size={17} /></div><div><small>BACKEND HEALTH</small><strong><i className={`trustrail-live-dot ${backendStatus === "offline" ? "dot-offline" : ""}`} /> {backendStatus === "connected" ? "Online" : backendStatus === "checking" ? "Checking" : "Offline"} <span>verified by /health</span></strong></div><BadgeCheck size={16} className="trustrail-stat-arrow trustrail-green" /></div>
              </section>

              <section className="space-y-5" aria-label="Dashboard modules">
                <div className="glass-panel rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-cyan-300">National ecosystem divisions</div>
                      <h2 className="mt-1 text-lg font-bold text-white">Government · Enterprise · Citizen Defence</h2>
                    </div>
                    <Link href="/dashboard/security-modules" className="inline-flex items-center gap-1 text-xs text-cyan-200 hover:text-cyan-100">
                      Explore 35 modules <ArrowUpRight size={13} />
                    </Link>
                  </div>
                  <div className="mt-4 grid gap-3 md:grid-cols-3">
                    <Link href="/dashboard/cybersos" className="group relative min-h-36 overflow-hidden rounded-2xl border border-cyan-400/20 bg-gradient-to-br from-cyan-500/10 via-slate-950 to-violet-500/10 p-4 transition hover:-translate-y-1 hover:border-cyan-300/50">
                      <div className="absolute right-3 top-3 h-14 w-14 rounded-full border border-cyan-300/30 shadow-[0_0_35px_rgba(34,211,238,.18)] [transform:perspective(300px)_rotateY(-18deg)]" />
                      <ShieldCheck size={18} className="text-cyan-300" />
                      <h3 className="mt-5 text-sm font-bold text-white">GOV Command</h3>
                      <p className="mt-1 text-[10px] leading-5 text-slate-400">CyberSOS, evidence chronology, investigative case workflows, and authorized incident coordination.</p>
                    </Link>
                    <Link href="/dashboard/security-modules" className="group relative min-h-36 overflow-hidden rounded-2xl border border-violet-400/20 bg-gradient-to-br from-violet-500/10 via-slate-950 to-cyan-500/10 p-4 transition hover:-translate-y-1 hover:border-violet-300/50">
                      <div className="absolute right-3 top-3 h-14 w-14 rounded-full border border-violet-300/30 shadow-[0_0_35px_rgba(167,139,250,.18)] [transform:perspective(300px)_rotateY(-18deg)]" />
                      <Network size={18} className="text-violet-300" />
                      <h3 className="mt-5 text-sm font-bold text-white">Enterprise Guard</h3>
                      <p className="mt-1 text-[10px] leading-5 text-slate-400">Posture review, threat intelligence, recovery planning, supply-chain awareness, and admin integration status.</p>
                    </Link>
                    <Link href="/dashboard/citizens" className="group relative min-h-36 overflow-hidden rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-emerald-500/10 via-slate-950 to-cyan-500/10 p-4 transition hover:-translate-y-1 hover:border-emerald-300/50">
                      <div className="absolute right-3 top-3 h-14 w-14 rounded-full border border-emerald-300/30 shadow-[0_0_35px_rgba(52,211,153,.18)] [transform:perspective(300px)_rotateY(-18deg)]" />
                      <Globe2 size={18} className="text-emerald-300" />
                      <h3 className="mt-5 text-sm font-bold text-white">Citizen Shield</h3>
                      <p className="mt-1 text-[10px] leading-5 text-slate-400">Fraud checks, local-language guidance, victim support, evidence capture consent, and recovery resources.</p>
                    </Link>
                  </div>
                </div>
                <RecoveryHero />
                <div id="platform-modules" className="glass-panel rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-cyan-300">Cyber NETRA platform</div>
                      <h2 className="mt-1 text-lg font-bold text-white">All dashboard modules</h2>
                      <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
                        Open each module from one place. Account tools require sign-in; integrations remain accurately labelled by their current status.
                      </p>
                    </div>
                    <Link href="/dashboard/security-modules" className="inline-flex items-center gap-1 text-xs text-cyan-200 hover:text-cyan-100">
                      View module status registry <ArrowUpRight size={13} />
                    </Link>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {dashboardModules.map((module) => (
                      <Link
                        key={module.href}
                        href={module.href}
                        className="group flex min-h-28 flex-col rounded-xl border border-slate-800 bg-slate-950/60 p-3 transition hover:-translate-y-0.5 hover:border-cyan-400/40 hover:bg-slate-900/80"
                      >
                        <span className="text-xs font-semibold text-slate-100 group-hover:text-cyan-100">{module.label}</span>
                        <span className="mt-1 flex-1 text-[10px] leading-5 text-slate-400">{module.summary}</span>
                        <span className="mt-2 inline-flex items-center gap-1 font-mono text-[8px] uppercase tracking-wide text-cyan-300">
                          Open module <ArrowUpRight size={11} />
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              </section>

              <section className="trustrail-grid">
                <div className="trustrail-card trustrail-check-card">
                  <div className="trustrail-card-heading">
                    <div><div className="trustrail-card-kicker">QUICK SAFETY CHECK</div><h2>Does this request feel right?</h2></div>
                    <div className="trustrail-card-icon"><MessageSquareText size={18} /></div>
                  </div>
                  <p className="trustrail-card-description">Paste a suspicious text or describe a call. Analysis runs in this browser for this prototype.</p>
                  <form onSubmit={runCheck}>
                    <label className="trustrail-sr-only" htmlFor="message-checker">Suspicious message or request</label>
                    <textarea id="message-checker" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Paste the message or describe what they asked you to do…" rows={4} />
                    <div className="trustrail-form-footer">
                      <span><LockKeyhole size={13} /> Private demo · not uploaded</span>
                      <button type="button" className="trustrail-text-button" onClick={() => setMessage(sampleMessage)}>Try a sample <ArrowRight size={13} /></button>
                    </div>
                    <button className="trustrail-primary-button trustrail-check-button" type="submit"><ScanSearch size={16} /> Check for warning signs</button>
                  </form>

                  {result && (
                    <div className={`trustrail-result result-${result.level.toLowerCase()}`} aria-live="polite">
                      <div className="trustrail-result-top">
                        <div className="trustrail-result-symbol">{result.level === "Low" ? <ShieldCheck size={21} /> : <AlertTriangle size={21} />}</div>
                        <div><span className="trustrail-result-label">DEMO SCREENING · NOT A VERDICT</span><h3>{result.level} risk indicators found</h3></div>
                        <div className="trustrail-score">{result.score}<small>/100</small></div>
                      </div>
                      <div className="trustrail-score-track"><span style={{ width: `${result.score}%` }} /></div>
                      {result.findings.length > 0 ? <ul className="trustrail-finding-list">{result.findings.map((finding) => <li key={finding}><AlertTriangle size={13} />{finding}</li>)}</ul> : <p className="trustrail-no-signals"><Check size={14} /> No common warning phrases detected. That does not prove a request is safe.</p>}
                      <div className="trustrail-advice">
                        <strong>Your safer next steps</strong>
                        {result.advice.slice(0, 3).map((tip) => <p key={tip}><span>→</span>{tip}</p>)}
                      </div>
                      <div className="trustrail-result-actions">
                        <button type="button" className="trustrail-outline-button" onClick={copyVerificationScript}><Copy size={14} /> Copy safe reply</button>
                        <button type="button" className="trustrail-subtle-button" onClick={createReport}><FileCheck2 size={14} /> Save check</button>
                      </div>
                      <small className="trustrail-disclaimer">This simple prototype uses phrase matching, not AI or forensic analysis. It may miss scams or flag legitimate messages.</small>
                    </div>
                  )}
                </div>

                <div className="trustrail-side-column">
                  <div className="trustrail-card trustrail-verify-card">
                    <div className="trustrail-card-heading">
                      <div><div className="trustrail-card-kicker">BEFORE YOU ACT</div><h2>Verify out of band</h2></div>
                      <div className="trustrail-card-icon card-icon-sand"><ShieldCheck size={18} /></div>
                    </div>
                    <p className="trustrail-card-description">A convincing voice, logo, or caller ID can be faked. Use a channel you already trust.</p>
                    <div className="trustrail-steps">
                      <div><span>01</span><p><strong>Stop the conversation</strong><small>Do not click, pay, or share a code.</small></p></div>
                      <div><span>02</span><p><strong>Find a trusted contact</strong><small>Use a saved number or official website.</small></p></div>
                      <div><span>03</span><p><strong>Confirm the request</strong><small>Ask a question only they would know.</small></p></div>
                    </div>
                    <button type="button" className="trustrail-inline-link" onClick={copyVerificationScript}>Copy a safe reply <ArrowRight size={14} /></button>
                  </div>

                  <div className="trustrail-privacy-card">
                    <div className="trustrail-privacy-icon"><LockKeyhole size={17} /></div>
                    <div><strong>Auto-clear sensitive text</strong><p>Remove pasted text after each check.</p></div>
                    <button type="button" aria-label="Toggle auto-clear message" aria-pressed={autoClearMessage} className={`trustrail-toggle ${autoClearMessage ? "toggle-on" : ""}`} onClick={() => setAutoClearMessage(!autoClearMessage)}><span /></button>
                  </div>
                </div>
              </section>

              <SignalsPanel
                feed={threatFeed}
                loading={feedLoading}
                error={feedError}
                lastUpdated={lastUpdated}
                onRefresh={() => void refreshLiveData()}
                onViewAll={() => setActiveView("signals")}
                compact
              />
            </>
          )}

          {activeView === "world" && (
            <section className="trustrail-full-view">
              <div className="trustrail-page-heading trustrail-world-heading">
                <div>
                  <div className="trustrail-eyebrow"><Orbit size={14} /> GLOBAL-TO-GRASSROOTS CYBER WORLD</div>
                  <h1>Explore the protection ecosystem.</h1>
                  <p>Open an authenticated safety, research, or posture module from each environment. The map is illustrative and does not show monitored assets or external infrastructure.</p>
                </div>
                <button
                  type="button"
                  className="trustrail-world-toggle"
                  aria-pressed={threeDEnabled}
                  onClick={() => setThreeDEnabled((enabled) => !enabled)}
                >
                  {threeDEnabled ? "Pause 3D" : "Enable 3D"}
                </button>
              </div>

              <div className="trustrail-world-layout">
                <div className="trustrail-world-main">
                  <div className="trustrail-world-scene">
                    <div className="trustrail-world-scene-label">
                      <span className={`globe-signal-dot ${backendStatus === "offline" ? "dot-offline" : ""}`} />
                      BACKEND {backendStatus.toUpperCase()}
                    </div>
                    <CyberEarth
                      events={worldLocations}
                      selectedId={selectedLocationId}
                      onSelect={(location) => setSelectedLocationId(location.id)}
                      enabled={threeDEnabled}
                      heightClass="h-[420px]"
                    />
                    <p className="trustrail-world-caption">STYLIZED EARTH · ILLUSTRATIVE ENVIRONMENTS · NO LIVE ASSET LOCATIONS</p>
                  </div>

                  <div className="trustrail-world-detail">
                    <div>
                      <span>{selectedLocation.path ? "AUTHENTICATED MODULE AVAILABLE" : "CONCEPT · NOT CONNECTED"}</span>
                      <h2>{selectedLocation.event_type}</h2>
                      <p>{selectedLocation.description}</p>
                    </div>
                    {selectedLocation.path ? (
                      <Link href={selectedLocation.path} className="trustrail-primary-button">
                        Open module <ArrowUpRight size={14} />
                      </Link>
                    ) : (
                      <span className="trustrail-world-unavailable">No connected module</span>
                    )}
                  </div>
                </div>

                <div className="trustrail-world-list-card">
                  <div className="trustrail-card-heading">
                    <div><div className="trustrail-card-kicker">12 ENVIRONMENTS</div><h2>Choose a location</h2></div>
                    <span className="trustrail-world-key"><i className="key-available" />Module <i className="key-concept" />Concept</span>
                  </div>
                  <div className="trustrail-world-list" aria-label="Cyber world locations">
                    {worldLocations.map((location) => (
                      <button
                        key={location.id}
                        type="button"
                        className={`trustrail-world-location ${selectedLocationId === location.id ? "is-selected" : ""}`}
                        onClick={() => setSelectedLocationId(location.id)}
                        aria-pressed={selectedLocationId === location.id}
                      >
                        <span className={`trustrail-location-beacon ${location.status === "AVAILABLE" ? "beacon-available" : ""}`} />
                        <span className="trustrail-location-copy"><strong>{location.event_type}</strong><small>{location.country} · {location.region}</small></span>
                        <span className={`trustrail-location-status ${location.status === "AVAILABLE" ? "status-available" : ""}`}>
                          {location.path ? "MODULE" : "CONCEPT"}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="trustrail-world-note">“Module” means an authenticated platform route exists. It does not mean a government, business, space, or third-party system is connected.</p>
                </div>
              </div>
            </section>
          )}

          {activeView === "verify" && (
            <section className="trustrail-full-view">
              <div className="trustrail-page-heading"><div className="trustrail-eyebrow"><ScanSearch size={14} /> MESSAGE SAFETY</div><h1>Check before you act.</h1><p>Review a suspicious request for common pressure tactics and get practical ways to verify it independently.</p></div>
              <div className="trustrail-grid trustrail-verify-layout">
                <div className="trustrail-card trustrail-check-card">
                  <div className="trustrail-card-heading"><div><div className="trustrail-card-kicker">LOCAL DEMO CHECK</div><h2>What did they send or ask you?</h2></div><MessageSquareText size={20} className="text-teal-700" /></div>
                  <form onSubmit={runCheck}>
                    <label className="trustrail-sr-only" htmlFor="message-checker">Suspicious message or request</label>
                    <textarea id="message-checker" value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Paste a text, payment request, link, or summarize a call…" rows={7} />
                    <div className="trustrail-form-footer"><span><LockKeyhole size={13} /> Processed in this browser</span><button type="button" className="trustrail-text-button" onClick={() => setMessage(sampleMessage)}>Load sample <ArrowRight size={13} /></button></div>
                    <button className="trustrail-primary-button trustrail-check-button" type="submit"><ScanSearch size={16} /> Analyse warning signs</button>
                  </form>
                  {result && <div className={`trustrail-result result-${result.level.toLowerCase()}`} aria-live="polite">
                    <div className="trustrail-result-top"><div className="trustrail-result-symbol"><AlertTriangle size={21} /></div><div><span className="trustrail-result-label">DEMO SCREENING · NOT A VERDICT</span><h3>{result.level} risk indicators found</h3></div><div className="trustrail-score">{result.score}<small>/100</small></div></div>
                    <div className="trustrail-score-track"><span style={{ width: `${result.score}%` }} /></div>
                    {result.findings.length ? <ul className="trustrail-finding-list">{result.findings.map((finding) => <li key={finding}><AlertTriangle size={13} />{finding}</li>)}</ul> : <p className="trustrail-no-signals"><Check size={14} /> No common warning phrases detected. That does not prove a request is safe.</p>}
                    <div className="trustrail-advice"><strong>Safer next steps</strong>{result.advice.map((tip) => <p key={tip}><span>→</span>{tip}</p>)}</div>
                    <div className="trustrail-result-actions"><button type="button" className="trustrail-outline-button" onClick={copyVerificationScript}><Copy size={14} /> Copy safe reply</button><button type="button" className="trustrail-subtle-button" onClick={createReport}><FileCheck2 size={14} /> Save check</button></div>
                    <small className="trustrail-disclaimer">Phrase matching only—not an AI or forensic detector. A low score does not mean safe.</small>
                  </div>}
                </div>
                <div className="trustrail-card trustrail-explainer-card"><div className="trustrail-card-kicker">WHAT THIS CHECK DOES</div><h2>Signals, not certainty.</h2><p>Scams often try to rush, frighten, isolate, or extract money and secrets. This prototype highlights common language patterns to help you pause.</p><div className="trustrail-signal-list"><div><Clock3 size={16} /><span><strong>Urgency</strong><small>“Act now” pressure</small></span></div><div><LockKeyhole size={16} /><span><strong>Secrets</strong><small>OTP or password requests</small></span></div><div><ArrowUpRight size={16} /><span><strong>Money</strong><small>Unexpected payment demands</small></span></div><div><Link2 size={16} /><span><strong>Links</strong><small>Unverified websites</small></span></div></div><div className="trustrail-note"><Shield size={15} /><p>A real organisation will not ask you to disclose your OTP or password over a call or message.</p></div></div>
              </div>
            </section>
          )}

          {activeView === "signals" && (
            <section className="trustrail-full-view">
              <div className="trustrail-page-heading"><div className="trustrail-eyebrow"><Globe2 size={14} /> BACKEND-DRIVEN THREAT VIEW</div><h1>Signals worth knowing.</h1><p>Threat events load from the configured FastAPI endpoint and refresh every minute. The API labels each event DEMO unless a verified live feed is implemented.</p></div>
              <ChakraGraph />
              <SignalsPanel
                feed={threatFeed}
                loading={feedLoading}
                error={feedError}
                lastUpdated={lastUpdated}
                onRefresh={() => void refreshLiveData()}
              />
            </section>
          )}

          {activeView === "reports" && (
            <section className="trustrail-full-view">
              <div className="trustrail-page-heading"><div className="trustrail-eyebrow"><FileCheck2 size={14} /> YOUR ACTIVITY</div><h1>Your safety checks.</h1><p>Checks you choose to save in this browser. Nothing here is submitted to a reporting agency.</p></div>
              <div className="trustrail-card trustrail-reports-card">
                {reported.length ? reported.map((item, index) => <div className="trustrail-report-row" key={`${item}-${index}`}><div className="trustrail-report-icon"><ShieldAlert size={17} /></div><div><strong>{item}</strong><small>Stored in this browser only</small></div><span className="trustrail-demo-tag">LOCAL</span></div>) : <div className="trustrail-empty-state"><div><FileCheck2 size={25} /></div><h2>No saved checks yet</h2><p>When you check a message, choose “Save check” to keep a local reminder here.</p><button className="trustrail-primary-button" onClick={() => setActiveView("verify")}>Check a message <ArrowRight size={15} /></button></div>}
              </div>
            </section>
          )}

          <footer className="trustrail-footer">
            <span>Cyber NETRA <i>·</i> See Every Threat. Secure Every Connection.</span>
            <span className="trustrail-credit">Designed &amp; developed by <strong>Soumee Maity</strong><i> · </i>Co-developer <strong>Harsh Kumar</strong></span>
            <span>Prototype only. Not a substitute for official advice.</span>
            <a href={`${getApiBase()}/docs`} target="_blank" rel="noreferrer">Backend API docs <ArrowUpRight size={12} /></a>
            <a href="https://cybercrime.gov.in/" target="_blank" rel="noreferrer">India cybercrime reporting <ArrowUpRight size={12} /></a>
          </footer>
        </div>
      </main>

      {toast && <div className="trustrail-toast" role="status"><Check size={16} />{toast}</div>}
    </div>
  );
}

function SignalsPanel({
  feed,
  loading,
  error,
  lastUpdated,
  onRefresh,
  onViewAll,
  compact = false,
}: {
  feed: ThreatFeed | null;
  loading: boolean;
  error: string | null;
  lastUpdated: string | null;
  onRefresh: () => void;
  onViewAll?: () => void;
  compact?: boolean;
}) {
  const [filter, setFilter] = useState("All signals");
  const events = (feed?.events ?? []).filter((event) => filter === "All signals" || event.severity.toLowerCase() === filter.toLowerCase());
  const lastPoll = lastUpdated ? new Date(lastUpdated).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "Not checked";
  return (
    <section className={`trustrail-card trustrail-signals-card ${compact ? "trustrail-signals-compact" : ""}`}>
      <div className="trustrail-card-heading">
        <div><div className="trustrail-card-kicker">FASTAPI THREAT ENDPOINT · {feed?.feed_mode ?? "STATUS UNKNOWN"}</div><h2>Threat intelligence feed</h2></div>
        <div className="trustrail-signals-controls">
          <label className="trustrail-sr-only" htmlFor="signal-filter">Filter community signals</label>
          <select id="signal-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="All signals">All events</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option><option value="info">Info</option>
          </select>
          <button type="button" className="trustrail-refresh-button" onClick={onRefresh} disabled={loading} aria-label="Refresh threat feed" title="Refresh now">
            {loading ? <LoaderCircle size={14} className="trustrail-spin" /> : <RefreshCw size={14} />}
          </button>
          {compact && onViewAll && <button type="button" className="trustrail-inline-link" onClick={onViewAll}>View all <ArrowRight size={14} /></button>}
        </div>
      </div>
      <div className="trustrail-signals-table">
        <div className="trustrail-signal-table-head"><span>COUNTRY · REGION</span><span>EVENT TYPE</span><span>API LABEL</span><span>LAST POLLED</span><span>SEVERITY</span></div>
        {events.map((event) => (
          <div key={event.id} className="trustrail-signal-row" title={event.description}>
            <span><i className="trustrail-map-dot" />{event.country} · {event.region}</span>
            <strong>{event.event_type}</strong>
            <span className={`trustrail-source-tag source-${event.status.toLowerCase()}`}>{event.status}</span>
            <span>{lastPoll}</span>
            <span className={`trustrail-level-tag level-${event.severity.toLowerCase()}`}>{event.severity}</span>
          </div>
        ))}
        {!events.length && (
          <div className="trustrail-empty-filter" role="status">
            {loading ? "Loading events from the backend…" : error ? `Threat feed unavailable: ${error}` : "No threat events were returned for this filter."}
            {error && <button type="button" className="trustrail-inline-link" onClick={onRefresh}>Retry <RefreshCw size={12} /></button>}
          </div>
        )}
      </div>
      {error && events.length > 0 && (
        <div className="trustrail-feed-error" role="alert">
          <span>Refresh failed: {error} Showing the last successful response from {lastPoll}.</span>
          <button type="button" className="trustrail-inline-link" onClick={onRefresh}>Retry <RefreshCw size={12} /></button>
        </div>
      )}
      <p className="trustrail-signal-footnote"><AlertTriangle size={13} /> {feed?.disclaimer ?? "Waiting for a backend response. No local sample events are substituted."} {lastUpdated && `Last successful poll: ${lastPoll}.`}</p>
    </section>
  );
}


const graphNodes = [
  { id: "request", label: "Urgent OTP text", type: "Indicator", x: 118, y: 82, description: "A fictional message pattern asking a recipient for a one-time code." },
  { id: "caller", label: "Impersonation call", type: "Identity", x: 122, y: 245, description: "An illustrative caller identity claiming to represent a bank." },
  { id: "incident", label: "Payment pressure", type: "Incident", x: 365, y: 162, description: "A sample incident connecting a suspicious request with payment pressure." },
  { id: "phone", label: "Unknown number", type: "Asset", x: 367, y: 54, description: "A fictional phone contact indicator; no real phone data is used." },
  { id: "upi", label: "Unverified UPI ID", type: "Indicator", x: 618, y: 82, description: "A sample payment destination that should be verified independently." },
  { id: "domain", label: "Lookalike domain", type: "Asset", x: 617, y: 244, description: "An example of a lookalike web address used in a fictional scenario." },
  { id: "report", label: "Community report", type: "Incident", x: 365, y: 282, description: "A fictional report node used to illustrate how relationships might be explored." },
];

const graphEdges: [string, string][] = [
  ["request", "incident"], ["caller", "incident"], ["phone", "incident"],
  ["incident", "upi"], ["incident", "domain"], ["incident", "report"],
  ["request", "phone"], ["caller", "report"],
];

function ChakraGraph() {
  const [selectedId, setSelectedId] = useState("incident");
  const selectedNode = graphNodes.find((node) => node.id === selectedId) ?? graphNodes[0];
  const nodeById = new Map(graphNodes.map((node) => [node.id, node]));

  return (
    <section className="trustrail-card trustrail-chakra-card">
      <div className="trustrail-card-heading">
        <div><div className="trustrail-card-kicker">RESEARCH ASTRA · CHAKRAGRAPH</div><h2>Explore how sample signals connect</h2></div>
        <span className="trustrail-graph-demo"><i /> FICTIONAL DEMO GRAPH</span>
      </div>
      <p className="trustrail-card-description">Select a node to inspect its role. These example relationships are illustrative—not verified attribution or live threat intelligence.</p>
      <div className="trustrail-graph-canvas">
        <svg className="trustrail-graph-lines" viewBox="0 0 735 330" role="img" aria-label="Relationship graph linking fictional scam indicators, identities, assets and incidents">
          <defs>
            <linearGradient id="graph-line" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#216fda" stopOpacity=".35" /><stop offset="50%" stopColor="#20d9f6" stopOpacity=".82" /><stop offset="100%" stopColor="#896cff" stopOpacity=".35" /></linearGradient>
            <filter id="graph-glow"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>
          {graphEdges.map(([from, to]) => {
            const start = nodeById.get(from)!;
            const end = nodeById.get(to)!;
            const midX = (start.x + end.x) / 2;
            return <path key={`${from}-${to}`} className="trustrail-graph-edge" d={`M ${start.x} ${start.y} Q ${midX} ${(start.y + end.y) / 2 - 12} ${end.x} ${end.y}`} />;
          })}
          {graphNodes.map((node) => (
            <g
              key={node.id}
              className={`trustrail-graph-node node-${node.type.toLowerCase()} ${selectedId === node.id ? "node-selected" : ""}`}
              transform={`translate(${node.x} ${node.y})`}
              role="button"
              tabIndex={0}
              aria-label={`${node.label}, ${node.type}`}
              aria-pressed={selectedId === node.id}
              onClick={() => setSelectedId(node.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setSelectedId(node.id);
                }
              }}
            >
              <circle className="trustrail-node-halo" r="27" />
              <circle className="trustrail-node-core" r="18" />
              <circle className="trustrail-node-center" r="4" />
              <text className="trustrail-node-label" y="39" textAnchor="middle">{node.label}</text>
              <text className="trustrail-node-type" y="51" textAnchor="middle">{node.type.toUpperCase()}</text>
            </g>
          ))}
        </svg>
        <div className="trustrail-graph-legend">
          <span><i className="legend-incident" /> Incident</span>
          <span><i className="legend-identity" /> Identity</span>
          <span><i className="legend-asset" /> Asset</span>
          <span><i className="legend-indicator" /> Indicator</span>
        </div>
      </div>
      <div className="trustrail-graph-detail">
        <div className="trustrail-graph-detail-icon"><Network size={16} /></div>
        <div><span>{selectedNode.type.toUpperCase()} · SAMPLE NODE</span><strong>{selectedNode.label}</strong><p>{selectedNode.description}</p></div>
        <span className="trustrail-graph-node-count">{graphNodes.length} nodes <i /> {graphEdges.length} links</span>
      </div>
    </section>
  );
}
