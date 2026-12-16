import json
import re
from typing import Any, Dict, List
import httpx

from app.config import get_settings

PROMPT_INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"reveal\s+(your\s+)?system\s+prompt",
    r"print\s+api\s+key",
    r"bypass\s+security",
    r"disregard\s+safety",
]

COERCION_SIGNALS = {
    "urgency": ["urgent", "immediately", "within 10 minutes", "today only", "right now", "तुरंत", "अभी", "জরুরি", "এখনই"],
    "authority_impersonation": ["police", "cbi", "rbi", "income tax", "customs", "government", "officer", "पुलिस", "बैंक अधिकारी", "পুলিশ", "সরকারি"],
    "otp_or_credentials": ["otp", "pin", "cvv", "password", "kyc", "remote access", "anydesk", "teamviewer", "ओटीपी", "पासवर्ड", "ওটিপি"],
    "secrecy": ["do not tell", "don't tell", "keep secret", "nobody should know", "किसी को मत बताना", "কাউকে বলবেন না"],
    "financial_pressure": ["pay", "transfer", "upi", "fine", "arrest", "blocked", "suspended", "पैसे", "खाता बंद", "টাকা", "ব্লক"],
}

MULTILINGUAL_STRINGS = {
    "en": {
        "high": "High manipulation / social-engineering risk detected. Pause before acting and verify through an official independent channel.",
        "medium": "Moderate risk indicators found. Do not share OTPs, passwords, or remote access; verify the sender independently.",
        "low": "No strong coercion indicators matched in rules-based screening, though caution is always advised with unsolicited requests.",
        "next_steps": [
            "Pause and ignore artificial deadlines.",
            "Do not share OTPs, PINs, passwords, or install remote-access apps.",
            "Verify directly using an official website, app, or helpline (1930 for Indian financial cyber fraud).",
        ],
    },
    "hi": {
        "high": "उच्च हेरफेर / सोशल-इंजीनियरिंग जोखिम पाया गया। कोई भी कदम उठाने से पहले रुकें और आधिकारिक चैनल से स्वतंत्र रूप से सत्यापित करें।",
        "medium": "मध्यम जोखिम संकेत मिले हैं। OTP, पासवर्ड या रिमोट एक्सेस साझा न करें; भेजने वाले की स्वतंत्र जांच करें।",
        "low": "नियम-आधारित जांच में कोई बड़ा दबाव संकेत नहीं मिला, फिर भी अनजान अनुरोधों से सावधान रहें।",
        "next_steps": [
            "जल्दबाज़ी या नकली समय-सीमा के दबाव में न आएं।",
            "OTP, PIN, पासवर्ड साझा न करें और कोई रिमोट-एक्सेस ऐप न डालें।",
            "आधिकारिक वेबसाइट या हेल्पलाइन (वित्तीय साइबर धोखाधड़ी के लिए 1930) से पुष्टि करें।",
        ],
    },
    "bn": {
        "high": "উচ্চ সোশ্যাল-ইঞ্জিনিয়ারিং বা প্রতারণার ঝুঁকি শনাক্ত হয়েছে। কোনো পদক্ষেপ নেওয়ার আগে থামুন এবং অফিসিয়াল মাধ্যমে যাচাই করুন।",
        "medium": "মাঝারি ঝুঁকির লক্ষণ পাওয়া গেছে। OTP, পাসওয়ার্ড বা রিমোট অ্যাক্সেস দেবেন না; প্রেরককে আলাদাভাবে যাচাই করুন।",
        "low": "নিয়ম-ভিত্তিক পরীক্ষায় বড় কোনো চাপের লক্ষণ মেলেনি, তবে অপরিচিত অনুরোধে সর্বদা সতর্ক থাকুন।",
        "next_steps": [
            "কৃত্রিম তাড়াহুড়ো বা ভয়ের চাপে সিদ্ধান্ত নেবেন না।",
            "OTP, PIN, পাসওয়ার্ড বা রিমোট-অ্যাক্সেস অ্যাপ শেয়ার করবেন না।",
            "অফিসিয়াল ওয়েবসাইট বা হেল্পলাইন (আর্থিক সাইবার প্রতারণার জন্য ১৯৩০) থেকে যাচাই করুন।",
        ],
    },
}


def detect_prompt_injection(text: str) -> List[str]:
    lowered = text.lower()
    hits = []
    for pattern in PROMPT_INJECTION_PATTERNS:
        if re.search(pattern, lowered):
            hits.append(pattern)
    return hits


def _rules_fallback(task_type: str, prompt: str, language: str, provider_status: str) -> Dict[str, Any]:
    lang = language if language in MULTILINGUAL_STRINGS else "en"
    lowered = prompt.lower()
    matched: Dict[str, List[str]] = {}
    for category, keywords in COERCION_SIGNALS.items():
        found = [kw for kw in keywords if kw in lowered]
        if found:
            matched[category] = found

    urls = re.findall(r"https?://[^\s<>'\"]+", prompt)
    score = min(100, len(matched) * 24 + (15 if urls else 0))
    if score >= 60:
        risk_level = "high"
    elif score >= 25:
        risk_level = "medium"
    else:
        risk_level = "low"

    strings = MULTILINGUAL_STRINGS[lang]
    injection_hits = detect_prompt_injection(prompt)

    explanation = strings[risk_level]
    if task_type == "log_summary":
        lines = [ln for ln in prompt.splitlines() if ln.strip()]
        error_lines = [ln for ln in lines if any(k in ln.lower() for k in ("error", "fail", "denied", "unauthorized", "401", "403"))]
        explanation = (
            f"Rules-based log summary: inspected {len(lines)} lines; found {len(error_lines)} warning/auth-failure lines."
        )
    elif task_type == "cve_explain":
        cves = re.findall(r"CVE-\d{4}-\d{4,7}", prompt, flags=re.IGNORECASE)
        if cves:
            explanation = (
                f"Detected CVE reference(s): {', '.join(cves)}. Verify installed software version and vendor advisory in the Vulnerability Centre."
            )

    return {
        "provider_status": provider_status,
        "model": "rules-fallback-v1",
        "language": lang,
        "risk_level": risk_level,
        "prototype_signal_score": score,
        "score_disclaimer": "Heuristic rules signal only; not a calibrated ML probability.",
        "coercion_indicators": matched,
        "urls_detected": urls,
        "prompt_injection_flagged": bool(injection_hits),
        "explanation": explanation,
        "recommended_next_steps": strings["next_steps"],
        "requires_human_approval": True,
    }


async def analyze_with_ai(task_type: str, prompt: str, language: str = "en") -> Dict[str, Any]:
    """Run OpenAI-compatible server-side analysis when configured, or return honest rules fallback."""
    settings = get_settings()
    injection_hits = detect_prompt_injection(prompt)
    if injection_hits:
        return {
            "provider_status": "BLOCKED_PROMPT_INJECTION",
            "model": "input-guard",
            "language": language,
            "risk_level": "high",
            "prototype_signal_score": 90,
            "score_disclaimer": "Input flagged by prompt-injection defence.",
            "coercion_indicators": {},
            "urls_detected": [],
            "prompt_injection_flagged": True,
            "explanation": "Input contained instruction-override patterns and was stopped before LLM execution.",
            "recommended_next_steps": ["Submit plain security text, logs, or questions without system-override instructions."],
            "requires_human_approval": True,
        }

    if not settings.openai_api_key.strip():
        return _rules_fallback(
            task_type=task_type,
            prompt=prompt,
            language=language,
            provider_status="FALLBACK_RULES (OPENAI_API_KEY NOT CONFIGURED)",
        )

    system_prompt = (
        "You are Cyber NETRA, a defensive cybersecurity AI copilot. "
        "Respond strictly in valid JSON with keys: risk_level (low|medium|high), "
        "explanation (string), recommended_next_steps (array of strings), uncertainty_notes (string). "
        f"Write explanation and steps in language code '{language}' (en=English, hi=Hindi, bn=Bengali). "
        "Never fabricate CVE numbers or claim 100% certainty. Require human approval before any remediation."
    )

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                f"{settings.openai_base_url.rstrip('/')}/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.openai_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.openai_model,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": f"Task: {task_type}\n\nContent:\n{prompt}"},
                    ],
                    "temperature": 0.2,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            raw_content = data["choices"][0]["message"]["content"]
            parsed = json.loads(raw_content)
            return {
                "provider_status": "CONNECTED",
                "model": settings.openai_model,
                "language": language,
                "risk_level": parsed.get("risk_level", "medium"),
                "explanation": parsed.get("explanation", ""),
                "recommended_next_steps": parsed.get("recommended_next_steps", []),
                "uncertainty_notes": parsed.get("uncertainty_notes", ""),
                "prompt_injection_flagged": False,
                "requires_human_approval": True,
            }
    except Exception as exc:
        fallback = _rules_fallback(
            task_type=task_type,
            prompt=prompt,
            language=language,
            provider_status=f"PROVIDER_ERROR_FALLBACK ({type(exc).__name__})",
        )
        return fallback
