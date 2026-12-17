"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Camera, CameraOff, Download, Eye, FileWarning, Lock, ShieldAlert, Trash2, Upload } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest, getApiBase } from "@/lib/api";

export default function VajraNetraPage() {
  const { token } = useAuth();

  // Deepfake scanner state
  const [mediaKind, setMediaKind] = useState<"image" | "video" | "audio">("image");
  const [scanResult, setScanResult] = useState<any>(null);
  const [scans, setScans] = useState<any[]>([]);
  const [scanning, setScanning] = useState(false);

  // Victim protection, Evidence Vault & Takedown state
  const [protectionData, setProtectionData] = useState<any>({ incidents: [], evidence_vault: [], takedown_requests: [] });
  const [incTitle, setIncTitle] = useState("");
  const [incPlatform, setIncPlatform] = useState("");
  const [incUrl, setIncUrl] = useState("");
  const [incDesc, setIncDesc] = useState("");

  const [vaultConsent, setVaultConsent] = useState(false);
  const [vaultIncidentId, setVaultIncidentId] = useState("");
  const [takedownIncidentId, setTakedownIncidentId] = useState("");
  const [takedownPlatform, setTakedownPlatform] = useState("");
  const [takedownUrl, setTakedownUrl] = useState("");
  const [templateType, setTemplateType] = useState("ncii_abuse_report");

  // Consented Privacy Camera state
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraConsent, setCameraConsent] = useState(false);
  const streamRef = useRef<MediaStream | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = () => {
    if (!token) return;
    apiRequest<{ scans: any[] }>("/api/v1/deepfake/scans", {}, token)
      .then((res) => setScans(res.scans || []))
      .catch(() => {});
    apiRequest<any>("/api/v1/protection/incidents", {}, token)
      .then((res) => {
        setProtectionData(res);
        if (res.incidents?.length && !takedownIncidentId) {
          setTakedownIncidentId(res.incidents[0].id);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
    return () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, [token]);

  const handleMediaAnalyze = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem("mediaFile") as HTMLInputElement;
    if (!fileInput?.files?.[0]) return;
    setError(null);
    setScanning(true);
    try {
      const fd = new FormData();
      fd.append("file", fileInput.files[0]);
      const res = await apiRequest(`/api/v1/deepfake/${mediaKind}/analyze`, { method: "POST", body: fd }, token);
      setScanResult(res);
      loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setScanning(false);
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest(
        "/api/v1/protection/incidents",
        {
          method: "POST",
          body: JSON.stringify({
            title: incTitle,
            incident_type: "non_consensual_media",
            platform_name: incPlatform || undefined,
            reported_url: incUrl || undefined,
            description: incDesc,
          }),
        },
        token
      );
      setIncTitle("");
      setIncPlatform("");
      setIncUrl("");
      setIncDesc("");
      setNotice("Protection incident documented privately.");
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleVaultUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!vaultConsent) {
      setError("Explicit consent checkbox is required before storing evidence in the encrypted vault.");
      return;
    }
    const form = e.currentTarget;
    const fileInput = form.elements.namedItem("vaultFile") as HTMLInputElement;
    if (!fileInput?.files?.[0]) return;
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", fileInput.files[0]);
      fd.append("consent_confirmed", "true");
      if (vaultIncidentId) fd.append("incident_id", vaultIncidentId);
      fd.append("retention_days", "90");
      await apiRequest("/api/v1/protection/evidence", { method: "POST", body: fd }, token);
      setNotice("Evidence encrypted and stored with SHA-256 hash. No public URL is created.");
      form.reset();
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDeleteVaultItem = async (id: string) => {
    try {
      await apiRequest(`/api/v1/protection/evidence/${id}`, { method: "DELETE" }, token);
      setNotice("Encrypted evidence permanently deleted from your vault.");
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleGenerateTakedown = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest(
        "/api/v1/protection/takedown-draft",
        {
          method: "POST",
          body: JSON.stringify({
            incident_id: takedownIncidentId,
            platform_name: takedownPlatform,
            reported_url: takedownUrl,
            template_type: templateType,
          }),
        },
        token
      );
      setNotice("Lawful takedown draft generated. Review and submit through the platform's official abuse channel or cybercrime.gov.in.");
      loadData();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const startConsentedCamera = async () => {
    if (!cameraConsent) {
      setError("Please tick explicit camera permission consent first.");
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraActive(true);
    } catch (err: any) {
      setError("Camera access denied or unavailable: " + err.message);
    }
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  const captureFrameForScreening = async () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0);
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      const fd = new FormData();
      fd.append("file", blob, "camera_capture.png");
      try {
        const res = await apiRequest("/api/v1/deepfake/image/analyze", { method: "POST", body: fd }, token);
        setScanResult(res);
        setNotice("Captured frame screened with your consent.");
        loadData();
      } catch (err: any) {
        setError(err.message);
      }
    }, "image/png");
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-5 rounded-2xl p-6">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <Eye className="h-5 w-5 shrink-0 text-cyan-400" />
            Cyber NETRA — Deepfake Defence &amp; Victim Protection Centre
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Detect synthetic media indicators honestly, preserve encrypted SHA-256 evidence, and prepare lawful takedown drafts. Cyber NETRA never deletes files on third-party servers directly—only platforms or legal authorities process external removal.
          </p>
        </div>
        <Image
          src="/cyber-netra/images/vajra-netra-emblem.png"
          alt="Cyber NETRA cyber intelligence emblem"
          width={2048}
          height={1024}
          priority
          className="h-14 w-28 shrink-0 rounded-lg object-contain sm:h-16 sm:w-32"
        />
      </div>

      {notice && <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">{notice}</div>}
      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

      {/* Deepfake Scanner + Consented Privacy Camera */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white">1. Media Forensic Screening</h2>
            <div className="flex gap-1.5">
              {(["image", "video", "audio"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setMediaKind(k)}
                  className={`rounded-lg px-3 py-1 text-xs capitalize ${
                    mediaKind === k ? "bg-cyan-500 text-slate-950 font-semibold" : "bg-slate-900 text-slate-300"
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleMediaAnalyze} className="space-y-3">
            <input
              name="mediaFile"
              type="file"
              required
              accept={mediaKind === "image" ? ".jpg,.jpeg,.png,.webp" : mediaKind === "video" ? ".mp4,.mov" : ".wav,.mp3"}
              className="w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-cyan-500/20 file:px-3 file:py-1.5 file:text-cyan-200"
            />
            <button
              type="submit"
              disabled={scanning}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white"
            >
              <Upload className="h-3.5 w-3.5" />
              {scanning ? "Screening..." : `Screen ${mediaKind.toUpperCase()}`}
            </button>
          </form>

          {scanResult && (
            <div className="rounded-xl border border-cyan-500/30 bg-slate-950/80 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{scanResult.original_filename}</span>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                  {scanResult.model_status}
                </span>
              </div>
              <div className="font-mono text-[11px] text-cyan-300 break-all">SHA-256: {scanResult.sha256_hash}</div>
              <p className="text-slate-300">{scanResult.limitations}</p>
              {scanResult.indicators?.length > 0 && (
                <ul className="list-disc pl-4 text-slate-300 space-y-1">
                  {scanResult.indicators.map((ind: any, idx: number) => (
                    <li key={idx}>{ind.detail}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Privacy Camera Interface */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Camera className="h-4 w-4 text-cyan-400" /> Privacy Camera (Optional)
            </h2>
            {cameraActive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/40 px-2.5 py-0.5 text-[10px] font-mono text-rose-300">
                ● CAMERA ACTIVE
              </span>
            )}
          </div>
          <label className="flex items-start gap-2 text-[11px] text-slate-300">
            <input type="checkbox" checked={cameraConsent} onChange={(e) => setCameraConsent(e.target.checked)} className="mt-0.5" />
            I explicitly consent to activating my browser camera for local evidence capture. Nothing is saved unless I click Screen.
          </label>
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-40 rounded-xl bg-slate-950 object-cover border border-slate-800" />
          <div className="flex flex-wrap gap-2">
            {!cameraActive ? (
              <button type="button" onClick={startConsentedCamera} className="rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950">
                Start Camera
              </button>
            ) : (
              <>
                <button type="button" onClick={captureFrameForScreening} className="rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-semibold text-white">
                  Capture &amp; Screen Frame
                </button>
                <button type="button" onClick={stopCamera} className="inline-flex items-center gap-1 rounded-xl border border-rose-400/50 px-3.5 py-2 text-xs text-rose-300">
                  <CameraOff className="h-3.5 w-3.5" /> Stop Camera
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Victim Protection Incident + Evidence Vault + Legal Takedown Assistant */}
      <div className="grid lg:grid-cols-3 gap-6">
        <form onSubmit={handleCreateIncident} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-400" /> 2. Victim Protection Incident
          </h2>
          <input
            type="text"
            required
            value={incTitle}
            onChange={(e) => setIncTitle(e.target.value)}
            placeholder="Incident title"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={incPlatform}
            onChange={(e) => setIncPlatform(e.target.value)}
            placeholder="Platform name (optional)"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={incUrl}
            onChange={(e) => setIncUrl(e.target.value)}
            placeholder="Reported URL (logged only, never fetched)"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <textarea
            rows={3}
            required
            value={incDesc}
            onChange={(e) => setIncDesc(e.target.value)}
            placeholder="Describe what happened..."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs text-white"
          />
          <button type="submit" className="w-full rounded-xl bg-violet-600 py-2 text-xs font-semibold text-white">
            Log Private Incident
          </button>
        </form>

        <form onSubmit={handleVaultUpload} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Lock className="h-4 w-4 text-cyan-400" /> 3. Encrypted Evidence Vault
          </h2>
          <select
            value={vaultIncidentId}
            onChange={(e) => setVaultIncidentId(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          >
            <option value="">Attach to incident (optional)</option>
            {protectionData.incidents?.map((inc: any) => (
              <option key={inc.id} value={inc.id}>
                {inc.title}
              </option>
            ))}
          </select>
          <input name="vaultFile" type="file" required className="w-full text-xs text-slate-300" />
          <label className="flex items-start gap-2 text-[11px] text-slate-300">
            <input type="checkbox" checked={vaultConsent} onChange={(e) => setVaultConsent(e.target.checked)} className="mt-0.5" />
            I confirm consent to encrypt and store this file privately with SHA-256 hashing. Only I can delete it.
          </label>
          <button type="submit" className="w-full rounded-xl bg-cyan-500 py-2 text-xs font-semibold text-slate-950">
            Store in Encrypted Vault
          </button>

          <div className="space-y-2 pt-2 border-t border-slate-800 max-h-40 overflow-y-auto">
            {protectionData.evidence_vault?.map((ev: any) => (
              <div key={ev.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/80 p-2 text-[11px]">
                <div className="min-w-0">
                  <div className="text-white truncate">{ev.original_filename}</div>
                  <div className="font-mono text-[10px] text-cyan-300 truncate">{ev.sha256_hash}</div>
                </div>
                <button type="button" onClick={() => handleDeleteVaultItem(ev.id)} className="text-rose-400 hover:text-rose-300" title="Delete evidence">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </form>

        <form onSubmit={handleGenerateTakedown} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <FileWarning className="h-4 w-4 text-emerald-400" /> 4. Legal Takedown Assistant
          </h2>
          <select
            required
            value={takedownIncidentId}
            onChange={(e) => setTakedownIncidentId(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          >
            <option value="">Select incident...</option>
            {protectionData.incidents?.map((inc: any) => (
              <option key={inc.id} value={inc.id}>
                {inc.title}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={takedownPlatform}
            onChange={(e) => setTakedownPlatform(e.target.value)}
            placeholder="Platform (e.g., Instagram, Telegram, Web host)"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            required
            value={takedownUrl}
            onChange={(e) => setTakedownUrl(e.target.value)}
            placeholder="Reported URL"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          />
          <select
            value={templateType}
            onChange={(e) => setTemplateType(e.target.value)}
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
          >
            <option value="ncii_abuse_report">NCII / Deepfake Abuse Report</option>
            <option value="dmca_copyright">DMCA Copyright (Only if you own copyright)</option>
          </select>
          <button type="submit" disabled={!takedownIncidentId} className="w-full rounded-xl bg-emerald-500 py-2 text-xs font-semibold text-slate-950 disabled:opacity-40">
            Generate Takedown Draft
          </button>
          <div className="text-[11px] text-slate-400">
            Official India portal:{" "}
            <a href="https://cybercrime.gov.in/" target="_blank" rel="noreferrer" className="text-cyan-300 underline">
              cybercrime.gov.in
            </a>{" "}
            · Helpline: <strong>1930</strong>
          </div>
        </form>
      </div>

      {/* Generated Takedown Drafts & Scan History */}
      {protectionData.takedown_requests?.length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">Generated Takedown Request Drafts</h2>
          {protectionData.takedown_requests.map((tr: any) => (
            <div key={tr.id} className="rounded-xl bg-slate-950/90 border border-slate-800 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-cyan-300">
                  {tr.platform_name} — {tr.reported_url}
                </span>
                <a
                  href={`${getApiBase()}/api/v1/protection/takedown-draft/${tr.id}/download`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                >
                  <Download className="h-3.5 w-3.5" /> View/Download Draft
                </a>
              </div>
              <pre className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap max-h-48 overflow-y-auto">{tr.draft_document}</pre>
            </div>
          ))}
        </div>
      )}

      {scans.length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-white">Recent Media Screening Records</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {scans.map((s) => (
              <div key={s.id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 text-xs">
                <div className="font-semibold text-white truncate">{s.original_filename}</div>
                <div className="text-[10px] font-mono text-amber-300 mt-1">{s.model_status}</div>
                <div className="text-[10px] font-mono text-slate-400 truncate mt-1">SHA-256: {s.sha256_hash}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
