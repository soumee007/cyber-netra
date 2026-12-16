"use client";

import React, { useState } from "react";
import { GraduationCap } from "lucide-react";

const TRACKS = [
  {
    level: "LEVEL 01 · BEGINNER",
    title: "Digital Survival & Coercion Defence",
    topics: ["OTP & UPI safety", "Fake authority calls", "Safe password hygiene", "Spot fake job & scholarship links"],
  },
  {
    level: "LEVEL 02 · FOUNDATION",
    title: "Cybersecurity Fundamentals",
    topics: ["TCP/IP & DNS basics", "Windows/Linux permissions", "TLS & security headers", "Digital identity protection"],
  },
  {
    level: "LEVEL 03 · INTERMEDIATE",
    title: "Practical Cyber Defence",
    topics: ["Python security scripting", "Log analysis & triage", "Threat modelling", "Dependency auditing"],
  },
  {
    level: "LEVEL 04 · ADVANCED & RESEARCH",
    title: "Cyber Innovation Lab",
    topics: ["Deepfake forensics concepts", "Prompt-injection defence", "Privacy-preserving threat intel", "MITRE ATT&CK mapping"],
  },
];

export default function StudentAcademyPage() {
  const [quizAnswer, setQuizAnswer] = useState("");
  const [quizFeedback, setQuizFeedback] = useState<string | null>(null);

  const checkQuiz = () => {
    if (quizAnswer === "verify_official") {
      setQuizFeedback("Correct! Always pause and verify through an independent official channel before sharing OTPs or transferring funds.");
    } else if (quizAnswer) {
      setQuizFeedback("Incorrect — artificial urgency and secrecy demands are hallmark social-engineering indicators.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-cyan-400" /> Student Cyber Academy
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Progressive defensive cybersecurity learning pathway from beginner digital survival to security research.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {TRACKS.map((trk) => (
          <div key={trk.level} className="glass-panel rounded-2xl p-5 space-y-2">
            <div className="text-[11px] font-mono text-cyan-300">{trk.level}</div>
            <div className="text-base font-bold text-white">{trk.title}</div>
            <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
              {trk.topics.map((tp) => (
                <li key={tp}>{tp}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h2 className="text-sm font-semibold text-white">Quick Coercion-Awareness Check</h2>
        <p className="text-xs text-slate-300">
          You receive an urgent video call claiming to be a government officer demanding immediate payment and secrecy. What is the safest first step?
        </p>
        <div className="space-y-2 text-xs text-slate-200">
          <label className="flex items-center gap-2">
            <input type="radio" name="quiz" value="pay_now" onChange={(e) => setQuizAnswer(e.target.value)} />
            Transfer money immediately to avoid arrest
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="quiz" value="verify_official" onChange={(e) => setQuizAnswer(e.target.value)} />
            Pause, disconnect, and verify via official helpline (1930 / official government portal)
          </label>
        </div>
        <button type="button" onClick={checkQuiz} className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950">
          Check Answer
        </button>
        {quizFeedback && <div className="text-xs text-cyan-300 pt-1">{quizFeedback}</div>}
      </div>
    </div>
  );
}
