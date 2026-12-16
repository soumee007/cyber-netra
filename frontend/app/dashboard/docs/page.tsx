"use client";

import React from "react";
import { BookOpen } from "lucide-react";

export default function DocumentationPage() {
  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6 space-y-2">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-cyan-400" /> Cyber NETRA — Architecture, Standards &amp; Limitations
        </h1>
        <p className="text-xs text-slate-300">
          Transparent engineering documentation covering security boundaries, model availability, and standards alignment.
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6 text-xs">
        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <h2 className="text-sm font-bold text-cyan-300">Recognised Standards Alignment</h2>
          <ul className="list-disc pl-5 text-slate-300 space-y-1.5">
            <li><strong>NIST CSF 2.0:</strong> Govern, Identify, Protect, Detect, Respond, Recover workflows.</li>
            <li><strong>MITRE ATT&amp;CK:</strong> AdversaryMind Lab maps defensive detection challenges to adversary tactics.</li>
            <li><strong>OWASP Top 10:2025:</strong> Authorised Web/API posture checks cover access control, headers, and misconfiguration.</li>
            <li><strong>CVSS 4.0 &amp; NVD/CISA KEV:</strong> Structured vulnerability metadata adapters.</li>
          </ul>
        </div>

        <div className="glass-panel rounded-2xl p-5 space-y-2">
          <h2 className="text-sm font-bold text-amber-300">Honest Limitations &amp; Boundaries</h2>
          <ul className="list-disc pl-5 text-slate-300 space-y-1.5">
            <li><strong>No Third-Party Server Deletion:</strong> Cyber NETRA prepares evidence hashes and takedown drafts; only hosting platforms or legal authorities can remove external content.</li>
            <li><strong>Local Agent Required:</strong> Browsers cannot inspect your Windows laptop directly; run the read-only PowerShell script with explicit consent.</li>
            <li><strong>External Models &amp; Feeds:</strong> Deepfake neural inference shows <code>MODEL NOT CONFIGURED</code> and NVD/OpenAI show honest fallback/missing states until keys/models are configured.</li>
            <li><strong>No False Affiliations:</strong> Independent research prototype; not affiliated with Google, Microsoft, NASA, ISRO, DRDO, or government agencies.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
