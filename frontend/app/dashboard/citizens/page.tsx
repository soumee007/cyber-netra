"use client";

import React, { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, BadgeCheck, BookOpenCheck, LockKeyhole, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";
import type { LangCode } from "@/lib/i18n";

type CitizenCopy = {
  title: string;
  subtitle: string;
  language: string;
  messageLabel: string;
  placeholder: string;
  sample: string;
  consent: string;
  analyze: string;
  analyzing: string;
  privacy: string;
  safetyTitle: string;
  safetySteps: string[];
  resourcesTitle: string;
  loadingResources: string;
  resourceError: string;
  noResources: string;
  invalidInput: string;
  analysisTitle: string;
  risk: string;
  noSignals: string;
  indicators: string;
  detectedLinks: string;
  nextSteps: string;
  uncertain: string;
  notVerdict: string;
};

const citizenCopy: Record<LangCode, CitizenCopy> = {
  en: {
    title: "BharatShield & GramShield",
    subtitle: "Local-language scam guidance and citizen safety, built for clear, low-bandwidth use.",
    language: "Analysis language",
    messageLabel: "Suspicious message or request",
    placeholder: "Paste a suspicious text or describe a call. Remove private details first.",
    sample: "URGENT: Your government subsidy will be cancelled today. Send your OTP and pay a refundable verification fee now.",
    consent: "I have removed passwords, OTPs, account numbers, Aadhaar numbers, and other private details. I consent to send this text to the analysis service.",
    analyze: "Check warning signs",
    analyzing: "Checking…",
    privacy: "Submitted text is recorded in your account’s analysis history and may be sent to the configured AI provider. Never submit secrets, private intimate media, or information you do not want processed.",
    safetyTitle: "Simple steps to stay safer",
    safetySteps: [
      "Pause when a message creates urgency, fear, secrecy, or asks for money.",
      "Never share an OTP, PIN, password, or remote-access code.",
      "Verify schemes, jobs, banks, and officials through a contact or website you find independently.",
      "If money was lost in India, contact your bank and call 1930 promptly.",
    ],
    resourcesTitle: "Official help and reporting",
    loadingResources: "Loading verified resources from the backend…",
    resourceError: "Official resources could not be loaded from the backend.",
    noResources: "No resources were returned by the backend.",
    invalidInput: "Enter a message and confirm the privacy notice before analysis.",
    analysisTitle: "Analysis guidance",
    risk: "Risk indicators",
    noSignals: "No common warning indicators matched. This does not prove the message is safe.",
    indicators: "Signals found",
    detectedLinks: "Links present in the submitted text (not opened or checked)",
    nextSteps: "Safer next steps",
    uncertain: "Uncertainty",
    notVerdict: "Screening aid only—not proof of fraud, identity, or intent.",
  },
  hi: {
    title: "भारतशील्ड और ग्रामशील्ड",
    subtitle: "सरल, कम-बैंडविड्थ उपयोग के लिए स्थानीय भाषा में धोखाधड़ी से बचाव और नागरिक सुरक्षा।",
    language: "विश्लेषण की भाषा",
    messageLabel: "संदिग्ध संदेश या अनुरोध",
    placeholder: "संदिग्ध संदेश लिखें या कॉल का वर्णन करें। पहले निजी जानकारी हटाएं।",
    sample: "तुरंत: आपकी सरकारी सब्सिडी आज रद्द हो जाएगी। अभी OTP भेजें और वापस मिलने वाली सत्यापन फीस भरें।",
    consent: "मैंने पासवर्ड, OTP, खाता संख्या, आधार संख्या और अन्य निजी जानकारी हटा दी है। मैं इस संदेश को विश्लेषण सेवा को भेजने की सहमति देता/देती हूं।",
    analyze: "खतरे के संकेत जांचें",
    analyzing: "जांच हो रही है…",
    privacy: "भेजा गया पाठ आपके खाते के विश्लेषण इतिहास में दर्ज होगा और कॉन्फ़िगर किए गए AI प्रदाता को भेजा जा सकता है। गोपनीय जानकारी न भेजें।",
    safetyTitle: "सुरक्षा के आसान कदम",
    safetySteps: [
      "जल्दबाज़ी, डर, गोपनीयता या पैसे मांगने वाले संदेश पर रुकें।",
      "OTP, PIN, पासवर्ड या रिमोट-एक्सेस कोड साझा न करें।",
      "योजना, नौकरी, बैंक या अधिकारी की जानकारी स्वतंत्र रूप से मिले आधिकारिक माध्यम से जांचें।",
      "भारत में पैसे का नुकसान हुआ हो तो बैंक से संपर्क करें और जल्द 1930 पर कॉल करें।",
    ],
    resourcesTitle: "आधिकारिक सहायता और रिपोर्ट",
    loadingResources: "बैकएंड से सत्यापित संसाधन लोड हो रहे हैं…",
    resourceError: "बैकएंड से आधिकारिक संसाधन लोड नहीं हो सके।",
    noResources: "बैकएंड से कोई संसाधन नहीं मिला।",
    invalidInput: "संदेश लिखें और विश्लेषण से पहले गोपनीयता सूचना की पुष्टि करें।",
    analysisTitle: "विश्लेषण मार्गदर्शन",
    risk: "जोखिम संकेत",
    noSignals: "सामान्य चेतावनी संकेत नहीं मिले। इससे संदेश सुरक्षित साबित नहीं होता।",
    indicators: "मिले संकेत",
    detectedLinks: "संदेश में मौजूद लिंक (खोले या जांचे नहीं गए)",
    nextSteps: "सुरक्षित अगले कदम",
    uncertain: "अनिश्चितता",
    notVerdict: "यह केवल जांच में सहायता है—धोखाधड़ी, पहचान या इरादे का प्रमाण नहीं।",
  },
  bn: {
    title: "ভারতশিল্ড ও গ্রামশিল্ড",
    subtitle: "সহজ ও কম-ব্যান্ডউইথ ব্যবহারের জন্য স্থানীয় ভাষায় প্রতারণা-সচেতনতা ও নাগরিক সুরক্ষা।",
    language: "বিশ্লেষণের ভাষা",
    messageLabel: "সন্দেহজনক বার্তা বা অনুরোধ",
    placeholder: "সন্দেহজনক বার্তা দিন বা কলের বিবরণ লিখুন। আগে ব্যক্তিগত তথ্য মুছে দিন।",
    sample: "জরুরি: আজই আপনার সরকারি ভর্তুকি বাতিল হবে। এখনই OTP পাঠান এবং ফেরতযোগ্য যাচাইকরণ ফি দিন।",
    consent: "আমি পাসওয়ার্ড, OTP, অ্যাকাউন্ট নম্বর, আধার নম্বর এবং অন্য ব্যক্তিগত তথ্য সরিয়েছি। এই লেখা বিশ্লেষণ পরিষেবায় পাঠাতে সম্মতি দিচ্ছি।",
    analyze: "সতর্কতার লক্ষণ পরীক্ষা করুন",
    analyzing: "পরীক্ষা চলছে…",
    privacy: "পাঠানো লেখা আপনার অ্যাকাউন্টের বিশ্লেষণ ইতিহাসে সংরক্ষিত হবে এবং কনফিগার করা AI প্রদানকারীর কাছে যেতে পারে। গোপন তথ্য দেবেন না।",
    safetyTitle: "নিরাপদ থাকার সহজ উপায়",
    safetySteps: [
      "তাড়াহুড়ো, ভয়, গোপনীয়তা বা টাকা চাওয়া হলে থামুন।",
      "OTP, PIN, পাসওয়ার্ড বা রিমোট-অ্যাক্সেস কোড শেয়ার করবেন না।",
      "সরকারি প্রকল্প, চাকরি, ব্যাংক বা কর্মকর্তাকে স্বাধীনভাবে পাওয়া অফিসিয়াল মাধ্যমে যাচাই করুন।",
      "ভারতে টাকা হারালে দ্রুত ব্যাংকে জানান এবং ১৯৩০ নম্বরে কল করুন।",
    ],
    resourcesTitle: "অফিসিয়াল সাহায্য ও রিপোর্ট",
    loadingResources: "ব্যাকএন্ড থেকে যাচাইকৃত সম্পদ লোড হচ্ছে…",
    resourceError: "ব্যাকএন্ড থেকে অফিসিয়াল সম্পদ লোড করা যায়নি।",
    noResources: "ব্যাকএন্ড কোনো সম্পদ ফেরত দেয়নি।",
    invalidInput: "বার্তা লিখুন এবং বিশ্লেষণের আগে গোপনীয়তা বিজ্ঞপ্তিতে সম্মতি দিন।",
    analysisTitle: "বিশ্লেষণ নির্দেশনা",
    risk: "ঝুঁকির লক্ষণ",
    noSignals: "সাধারণ সতর্কতার লক্ষণ মেলেনি। এতে বার্তাটি নিরাপদ প্রমাণ হয় না।",
    indicators: "পাওয়া সংকেত",
    detectedLinks: "বার্তায় থাকা লিংক (খোলা বা যাচাই করা হয়নি)",
    nextSteps: "নিরাপদ পরবর্তী পদক্ষেপ",
    uncertain: "অনিশ্চয়তা",
    notVerdict: "এটি কেবল সহায়ক স্ক্রিনিং—প্রতারণা, পরিচয় বা উদ্দেশ্যের প্রমাণ নয়।",
  },
};

type AnalysisResult = {
  provider_status: string;
  model: string;
  risk_level: "low" | "medium" | "high";
  explanation: string;
  coercion_indicators?: Record<string, string[]>;
  urls_detected?: string[];
  recommended_next_steps?: string[];
  uncertainty_notes?: string;
  score_disclaimer?: string;
  prototype_signal_score?: number;
};

type OfficialResource = { name: string; url: string; note: string };

export default function CitizenSafetyPage() {
  const { token, language: accountLanguage, setLanguage } = useAuth();
  const [language, setAnalysisLanguage] = useState<LangCode>(accountLanguage);
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resources, setResources] = useState<OfficialResource[]>([]);
  const [resourcesLoading, setResourcesLoading] = useState(true);
  const [resourcesError, setResourcesError] = useState<string | null>(null);
  const copy = citizenCopy[language];

  useEffect(() => {
    let active = true;
    apiRequest<{ resources: OfficialResource[] }>("/api/v1/cybersos/resources")
      .then((response) => {
        if (active) setResources(response.resources);
      })
      .catch((reason: unknown) => {
        if (active) setResourcesError(reason instanceof Error ? reason.message : copy.resourceError);
      })
      .finally(() => {
        if (active) setResourcesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [copy.resourceError]);

  const analyzeMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setResult(null);
    if (!message.trim() || !consent) {
      setError(copy.invalidInput);
      return;
    }

    setLoading(true);
    try {
      const response = await apiRequest<AnalysisResult>(
        "/api/v1/ai/analyze",
        {
          method: "POST",
          body: JSON.stringify({ task_type: "message_analysis", prompt: message, language }),
        },
        token
      );
      setResult(response);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Analysis request failed.");
    } finally {
      setLoading(false);
    }
  };

  const loadSample = () => {
    setMessage(copy.sample);
    setConsent(false);
    setResult(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      <section className="glass-panel rounded-2xl p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-2 text-cyan-300"><ShieldCheck size={21} /></div>
          <div>
            <h1 className="text-xl font-bold text-white">{copy.title}</h1>
            <p className="mt-1 text-xs leading-6 text-slate-400">{copy.subtitle}</p>
            <p className="mt-2 text-[11px] text-cyan-200/80">
              English · हिन्दी · বাংলা <span className="text-slate-500">|</span> Offline safety guidance; message analysis needs a backend connection.
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-12">
        <form onSubmit={analyzeMessage} className="glass-panel space-y-4 rounded-2xl p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">{copy.messageLabel}</h2>
            <label className="flex items-center gap-2 text-[11px] text-slate-400">
              {copy.language}
              <select
                value={language}
                onChange={(event) => {
                  const nextLanguage = event.target.value as LangCode;
                  setAnalysisLanguage(nextLanguage);
                  setLanguage(nextLanguage);
                }}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी</option>
                <option value="bn">বাংলা</option>
              </select>
            </label>
          </div>

          <textarea
            required
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder={copy.placeholder}
            rows={6}
            className="w-full resize-y rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm text-slate-100 placeholder:text-slate-600"
          />

          <button type="button" onClick={loadSample} className="text-xs font-medium text-cyan-300 hover:text-cyan-100">
            Load a clearly marked example
          </button>

          <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-500/5 p-3">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="space-y-2">
              <p className="text-[11px] leading-5 text-amber-100/80">{copy.privacy}</p>
              <label className="flex items-start gap-2 text-[11px] leading-5 text-slate-300">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" />
                <span>{copy.consent}</span>
              </label>
            </div>
          </div>

          {error && <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}

          <button
            type="submit"
            disabled={loading || !consent || !message.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <AlertTriangle size={15} /> {loading ? copy.analyzing : copy.analyze}
          </button>
        </form>

        <section className="glass-panel rounded-2xl p-5 xl:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white"><BookOpenCheck size={16} className="text-cyan-300" /> {copy.safetyTitle}</h2>
          <ol className="mt-4 grid gap-3">
            {copy.safetySteps.map((step, index) => (
              <li key={step} className="flex gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-cyan-500/10 font-mono text-[10px] text-cyan-200">{String(index + 1).padStart(2, "0")}</span>
                <span className="text-xs leading-5 text-slate-300">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {result && (
        <section className="glass-panel space-y-4 rounded-2xl p-5" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">{copy.analysisTitle}</h2>
            <span className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-2.5 py-1 font-mono text-[10px] text-violet-200">{result.provider_status}</span>
          </div>
          <div className={`rounded-xl border p-4 ${result.risk_level === "high" ? "border-rose-500/30 bg-rose-500/5" : result.risk_level === "medium" ? "border-amber-500/30 bg-amber-500/5" : "border-emerald-500/30 bg-emerald-500/5"}`}>
            <div className="flex items-center gap-2 text-sm font-semibold text-white"><BadgeCheck size={17} /> {copy.risk}: {result.risk_level.toUpperCase()}</div>
            <p className="mt-2 text-xs leading-6 text-slate-300">{result.explanation}</p>
            {result.prototype_signal_score !== undefined && result.score_disclaimer && (
              <p className="mt-2 text-[10px] text-amber-200">{result.prototype_signal_score}/100 · {result.score_disclaimer}</p>
            )}
          </div>

          {Object.keys(result.coercion_indicators ?? {}).length > 0 ? (
            <div>
              <h3 className="text-xs font-semibold text-slate-200">{copy.indicators}</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {Object.entries(result.coercion_indicators ?? {}).flatMap(([category, matches]) =>
                  matches.map((match) => <span key={`${category}-${match}`} className="rounded-lg border border-amber-400/20 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-100">{category.replaceAll("_", " ")} · {match}</span>)
                )}
              </div>
            </div>
          ) : <p className="text-xs text-slate-400">{copy.noSignals}</p>}

          {!!result.urls_detected?.length && (
            <div className="space-y-1">
              <h3 className="text-xs font-semibold text-slate-200">{copy.detectedLinks}</h3>
              {result.urls_detected.map((url) => <p key={url} className="break-all font-mono text-[10px] text-amber-200">{url}</p>)}
            </div>
          )}

          {!!result.recommended_next_steps?.length && (
            <div>
              <h3 className="text-xs font-semibold text-slate-200">{copy.nextSteps}</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5 text-slate-300">
                {result.recommended_next_steps.map((step) => <li key={step}>{step}</li>)}
              </ul>
            </div>
          )}
          {result.uncertainty_notes && <p className="text-xs text-slate-400">{copy.uncertain}: {result.uncertainty_notes}</p>}
          <p className="border-t border-slate-800 pt-3 text-[10px] text-slate-500">{copy.notVerdict} · Model: {result.model}</p>
        </section>
      )}

      <section className="glass-panel rounded-2xl p-5">
        <h2 className="text-sm font-semibold text-white">{copy.resourcesTitle}</h2>
        {resourcesLoading ? <p className="mt-3 text-xs text-slate-400">{copy.loadingResources}</p> : null}
        {resourcesError ? <p role="alert" className="mt-3 text-xs text-rose-300">{copy.resourceError} {resourcesError}</p> : null}
        {!resourcesLoading && !resourcesError && resources.length === 0 ? <p className="mt-3 text-xs text-slate-400">{copy.noResources}</p> : null}
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {resources.map((resource) => (
            <a key={resource.name} href={resource.url} target={resource.url.startsWith("http") ? "_blank" : undefined} rel={resource.url.startsWith("http") ? "noreferrer" : undefined} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 hover:border-cyan-500/40">
              <span className="flex items-start justify-between gap-2 text-xs font-semibold text-cyan-200">{resource.name}<ArrowUpRight size={13} className="shrink-0" /></span>
              <span className="mt-1 block text-[10px] leading-5 text-slate-400">{resource.note}</span>
            </a>
          ))}
        </div>
      </section>

      <p className="text-center text-[10px] text-slate-500">
        Not an official government service. For local emergency response, contact your bank, trusted local support, and official authorities.
        {" "}<Link href="/dashboard/cybersos" className="text-cyan-300 hover:underline">Open CyberSOS</Link>
      </p>
    </div>
  );
}
