"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Globe, Lock } from "lucide-react";
import { useAuth } from "@/components/AuthContext";
import { apiRequest } from "@/lib/api";

type URLhausMatch = {
  id: string;
  urlhaus_reference: string | null;
  url_status: string;
  date_added: string;
  threat: string;
  tags: string[];
};

type URLhausCheckResult = {
  hostname: string;
  provider: string;
  feed_status: string;
  query_executed: boolean;
  match_status: string;
  match_count: number | null;
  matches: URLhausMatch[];
  message: string;
};

function normalizeDomainInput(value: string): string | null {
  let domain = value.trim().replace(/\.$/, "").toLowerCase();
  try {
    const parsed = new URL(`http://${domain}`);
    if (parsed.username || parsed.password || parsed.port || parsed.pathname !== "/" || parsed.search || parsed.hash) {
      return null;
    }
    domain = parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
  const labels = domain.split(".");
  const labelPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  const topLevelDomain = labels[labels.length - 1] || "";
  const validTopLevelDomain = /^[a-z]{2,63}$/.test(topLevelDomain) || /^xn--[a-z0-9-]{2,59}$/.test(topLevelDomain);

  if (
    domain.length > 253 ||
    labels.length < 2 ||
    labels.some((label) => !label || label.length > 63 || !labelPattern.test(label)) ||
    !validTopLevelDomain
  ) {
    return null;
  }
  return domain;
}

export default function ThreatsAndDarkWebPage() {
  const { token } = useAuth();
  const [mapData, setMapData] = useState<any>(null);
  const [indicators, setIndicators] = useState<any[]>([]);
  const [domain, setDomain] = useState("");
  const [ownershipConfirmed, setOwnershipConfirmed] = useState(false);
  const [watchResult, setWatchResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [shareHostnameConfirmed, setShareHostnameConfirmed] = useState(false);
  const [urlResult, setUrlResult] = useState<URLhausCheckResult | null>(null);
  const [urlCheckError, setUrlCheckError] = useState<string | null>(null);
  const [urlCheckLoading, setUrlCheckLoading] = useState(false);

  const load = useCallback(() => {
    apiRequest("/api/v1/threats/global-map")
      .then((data) => {
        setMapData(data);
        setFeedError(null);
      })
      .catch((reason) => setFeedError(reason instanceof Error ? reason.message : "Threat feed could not be loaded."));
    if (token) {
      setHistoryLoading(true);
      apiRequest<{ indicators: any[] }>("/api/v1/threats/indicators", {}, token)
        .then((r) => {
          setIndicators(r.indicators || []);
          setHistoryError(null);
        })
        .catch((reason) => setHistoryError(reason instanceof Error ? reason.message : "Exposure history could not be loaded."))
        .finally(() => setHistoryLoading(false));
    } else {
      setIndicators([]);
      setHistoryLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDomainWatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWatchResult(null);
    const normalizedDomain = normalizeDomainInput(domain);
    if (!normalizedDomain) {
      setError("Enter a valid owned domain such as example.com—not a country, URL, IP address, or threat-feed description.");
      return;
    }
    try {
      const res = await apiRequest(
        "/api/v1/threats/darkweb/domain-watch",
        {
          method: "POST",
          body: JSON.stringify({ domain: normalizedDomain, ownership_confirmed: ownershipConfirmed }),
        },
        token
      );
      setWatchResult(res);
      setDomain(normalizedDomain);
      load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The domain exposure check failed.");
    }
  };

  const handleUrlReputation = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlCheckError(null);
    setUrlResult(null);
    if (!token) {
      setUrlCheckError("Sign in before checking a URL hostname.");
      return;
    }

    setUrlCheckLoading(true);
    try {
      const result = await apiRequest<URLhausCheckResult>(
        "/api/v1/threats/url-reputation",
        {
          method: "POST",
          body: JSON.stringify({ url: urlInput, share_hostname_confirmed: shareHostnameConfirmed }),
        },
        token
      );
      setUrlResult(result);
    } catch (reason) {
      setUrlCheckError(reason instanceof Error ? reason.message : "The URL reputation check failed.");
    } finally {
      setUrlCheckLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-6">
        <h1 className="text-xl font-bold text-white flex items-center gap-2">
          <Globe className="h-5 w-5 text-cyan-400" /> Threat Intelligence &amp; Lawful Dark-Web Exposure Watch
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Clearly distinguishes Public Web, Deep Web (login-protected portals), and Dark Web. Never accesses illegal markets or displays plaintext passwords.
        </p>
      </div>

      {error && <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>}
      {feedError && <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">Threat feed unavailable: {feedError}</div>}
      {historyError && <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">Exposure history unavailable: {historyError}</div>}
      {urlCheckError && <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{urlCheckError}</div>}

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={handleDomainWatch} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Lock className="h-4 w-4 text-violet-400" /> Verified Domain Exposure Check
          </h2>
          <input
            type="text"
            required
            value={domain}
            maxLength={253}
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => {
              setDomain(e.target.value);
              setWatchResult(null);
            }}
            placeholder="yourdomain.com"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs text-white"
          />
          <label className="flex items-start gap-2 text-[11px] text-slate-300">
            <input type="checkbox" required checked={ownershipConfirmed} onChange={(e) => setOwnershipConfirmed(e.target.checked)} className="mt-0.5" />
            I confirm verified ownership or written authorisation for this domain.
          </label>
          <button type="submit" className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950">
            Register Exposure Check
          </button>

          {watchResult && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-1.5">
              <div className="font-mono text-amber-300">{watchResult.feed_status}</div>
              <div className="text-slate-300">{watchResult.message}</div>
              {watchResult.query_executed && (
                <div className="border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                  HIBP returned {watchResult.breach_count} breach name(s). No email addresses or credentials are displayed.
                  {watchResult.breach_names?.length > 0 && (
                    <ul className="mt-1 list-disc pl-4 text-slate-300">
                      {watchResult.breach_names.map((name: string) => <li key={name}>{name}</li>)}
                    </ul>
                  )}
                  {watchResult.breach_count === 0 && <p className="mt-1">No breach names were returned for this domain in this query.</p>}
                </div>
              )}
              {!watchResult.query_executed && (
                <div className="border-t border-slate-800 pt-2 text-[11px] text-amber-200/80">
                  No exposure result is available until the HIBP integration is configured and a live query succeeds.
                </div>
              )}
              <div className="text-[11px] text-slate-400 pt-1">
                <strong>Deep Web:</strong> {watchResult.web_layer_distinction.deep_web}
              </div>
            </div>
          )}
        </form>

        <div className="glass-panel rounded-2xl p-5 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Threat Feed Mode: {mapData?.feed_mode || "DEMO_ONLY"}</h2>
            <p className="mt-1 text-[10px] leading-4 text-amber-200/75">
              {mapData?.disclaimer || "Demo scenarios only. These events are separate from domain exposure results and are not live threat intelligence."}
            </p>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {mapData?.events?.map((ev: any) => (
              <div key={ev.id} className="rounded-xl bg-slate-900/75 border border-slate-800 p-3 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-cyan-300">{ev.country} · {ev.event_type}</span>
                  <span className="font-mono text-amber-300">{ev.status}</span>
                </div>
                <p className="text-slate-400 mt-1">{ev.description}</p>
              </div>
            ))}
          </div>
        </div>

        <form onSubmit={handleUrlReputation} className="glass-panel rounded-2xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-white">URLhaus Host Reputation</h2>
          <p className="text-[11px] leading-5 text-slate-400">
            Checks the hostname against URLhaus&apos;s malware URL database. The submitted URL&apos;s path, query, and fragment are never sent; no connection is made to the supplied host.
          </p>
          <input
            type="url"
            required
            maxLength={2048}
            value={urlInput}
            onChange={(event) => {
              setUrlInput(event.target.value);
              setUrlResult(null);
            }}
            placeholder="https://your-public-domain.com/path?private=value"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2 text-xs text-white"
          />
          <label className="flex items-start gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              required
              checked={shareHostnameConfirmed}
              onChange={(event) => setShareHostnameConfirmed(event.target.checked)}
              className="mt-0.5"
            />
            I consent to send only this public hostname to URLhaus. Cyber NETRA records the hostname in audit history, and the provider may log the query.
          </label>
          <button
            type="submit"
            disabled={urlCheckLoading}
            className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50"
          >
            {urlCheckLoading ? "Checking…" : "Check Host Reputation"}
          </button>
          {urlResult && (
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs space-y-2">
              <div className="flex justify-between gap-2">
                <span className="font-mono text-cyan-200">{urlResult.hostname}</span>
                <span className={urlResult.match_status === "HOST_MATCH_REVIEW_REQUIRED" ? "font-mono text-amber-300" : "font-mono text-slate-300"}>
                  {urlResult.feed_status} · {urlResult.match_status}
                </span>
              </div>
              <p className="text-slate-300">{urlResult.message}</p>
              {urlResult.match_count !== null && <p className="text-slate-400">Matching host records: {urlResult.match_count}</p>}
              {urlResult.matches.map((match, index) => (
                <div key={match.id || index} className="rounded-lg border border-slate-800 p-2 text-[11px] text-slate-400">
                  <div>{match.threat} · {match.url_status} · added {match.date_added || "date unavailable"}</div>
                  {match.tags.length > 0 && <div>Tags: {match.tags.join(", ")}</div>}
                  {match.urlhaus_reference && (
                    <a href={match.urlhaus_reference} target="_blank" rel="noreferrer" className="text-cyan-300 hover:underline">
                      View URLhaus record
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-2">
        <h2 className="text-sm font-semibold text-white">Your Registered Exposure Checks</h2>
        {historyLoading && <p className="text-xs text-slate-400">Loading valid domain-check history…</p>}
        {!historyLoading && !historyError && indicators.length === 0 && (
          <p className="text-xs text-slate-400">No valid domain checks are saved for this account. Invalid legacy entries are hidden, not deleted.</p>
        )}
        {indicators.length > 0 && indicators.map((ind) => (
            <div key={ind.id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 text-xs flex justify-between">
              <span className="text-white">{ind.indicator_value}</span>
              <span className="font-mono text-amber-300">{ind.source_status}</span>
            </div>
        ))}
      </div>
    </div>
  );
}
