'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { sanitizeSlug } from '@/lib/domainRules';
import type {
  BuilderAccountMode,
  Language,
  ServiceType,
  SubdomainAvailabilityResult,
  WildcardRootDomain,
} from '@/lib/types';

interface SubdomainAvailabilityStatusProps {
  lang: Language;
  slug: string;
  rootDomain: WildcardRootDomain;
  service: ServiceType;
  accountMode: BuilderAccountMode;
  excludeHostname?: string;
  onSelectSuggestion?: (suggestedSlug: string) => void;
  onStateChange?: (state: {
    checking: boolean;
    result: SubdomainAvailabilityResult | null;
  }) => void;
}

export function SubdomainAvailabilityStatus({
  lang,
  slug,
  rootDomain,
  service,
  accountMode,
  excludeHostname,
  onSelectSuggestion,
  onStateChange,
}: SubdomainAvailabilityStatusProps) {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<SubdomainAvailabilityResult | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const requestCounterRef = useRef(0);
  const onStateChangeRef = useRef(onStateChange);

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  const rawTrimmed = slug.trim();
  const normalized = sanitizeSlug(rawTrimmed);
  const shouldQuery = rawTrimmed.startsWith('_') || normalized.length >= 3;

  const runCheck = useCallback(async () => {
    if (!shouldQuery) {
      setResult(null);
      setNetworkError(null);
      setChecking(false);
      onStateChangeRef.current?.({ checking: false, result: null });
      return;
    }

    const reqId = ++requestCounterRef.current;
    setChecking(true);
    setNetworkError(null);
    onStateChangeRef.current?.({ checking: true, result: null });

    try {
      const qs = new URLSearchParams({
        slug: rawTrimmed,
        rootDomain,
        service,
        accountMode,
      });
      if (excludeHostname) {
        qs.set('excludeHostname', excludeHostname);
      }
      const res = await fetch(`/api/subdomains/check?${qs.toString()}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (reqId !== requestCounterRef.current) return;
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        setNetworkError(errData.error ?? 'Gagal memeriksa ketersediaan subdomain.');
        setChecking(false);
        onStateChangeRef.current?.({ checking: false, result: null });
        return;
      }
      const data = (await res.json()) as SubdomainAvailabilityResult;
      if (reqId !== requestCounterRef.current) return;
      setResult(data);
      setChecking(false);
      onStateChangeRef.current?.({ checking: false, result: data });
    } catch {
      if (reqId !== requestCounterRef.current) return;
      setNetworkError(
        lang === 'id'
          ? 'Gagal menghubungi API checker subdomain.'
          : 'Failed to reach subdomain checker API.'
      );
      setChecking(false);
      onStateChangeRef.current?.({ checking: false, result: null });
    }
  }, [shouldQuery, rawTrimmed, rootDomain, service, accountMode, excludeHostname, lang]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void runCheck();
    }, 420);
    return () => clearTimeout(timer);
  }, [runCheck]);

  if (!shouldQuery) return null;

  const isId = lang === 'id';

  const statusTone =
    !result
      ? 'border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]'
      : result.status === 'available'
        ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20'
        : result.status === 'warning'
          ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25'
          : 'border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/25';

  return (
    <div
      data-testid="subdomain-live-status"
      className={`p-3 rounded-lg border space-y-2 transition-colors ${statusTone}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 text-xs font-semibold">
          {checking ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="text-slate-700 dark:text-slate-200 truncate">
                {isId
                  ? 'Memeriksa Reserved Guard, Database, DNS & HTTP...'
                  : 'Checking Reserved Guard, Database, DNS & HTTP...'}
              </span>
            </>
          ) : networkError ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="text-amber-800 dark:text-amber-300 truncate">{networkError}</span>
            </>
          ) : result?.status === 'available' ? (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-emerald-800 dark:text-emerald-300">
                {isId ? 'Tersedia' : 'Available'}
              </span>
            </>
          ) : result?.status === 'warning' ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="text-amber-800 dark:text-amber-300">
                {isId ? 'Peringatan Timeout Probe' : 'Probe Timeout Warning'}
              </span>
            </>
          ) : result?.status === 'reserved' ? (
            <>
              <ShieldAlert className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
              <span className="text-red-800 dark:text-red-300">
                {isId ? 'Dicadangkan Sistem (Guard)' : 'Reserved by System'}
              </span>
            </>
          ) : (
            <>
              <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
              <span className="text-red-800 dark:text-red-300">
                {isId ? 'Sudah Digunakan / Tidak Valid' : 'Already Taken / Invalid'}
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => void runCheck()}
          disabled={checking}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2330] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
          <span>{isId ? 'Cek Live' : 'Re-check'}</span>
        </button>
      </div>

      {result && !checking && (
        <>
          <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
            {result.message}
          </p>

          {/* Clean unboxed technical diagnostic metadata line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] tabular-nums text-slate-600 dark:text-slate-400">
            <span>DB: {result.internalTaken ? 'Taken' : 'OK'}</span>
            <span aria-hidden="true">·</span>
            <span>Guard: {result.status === 'reserved' ? 'Blocked' : 'Pass'}</span>
            {result.dns.checked && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  DNS:{' '}
                  {result.dns.timedOut
                    ? 'Timeout'
                    : result.dns.matchesWildcardBaseline
                      ? `Wildcard (${result.dns.latencyMs}ms)`
                      : result.dns.hasRecords
                        ? `Active (${result.dns.latencyMs}ms)`
                        : `NX (${result.dns.latencyMs}ms)`}
                </span>
              </>
            )}
            {result.http.checked && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  HTTP:{' '}
                  {result.http.timedOut
                    ? 'Timeout'
                    : result.http.statusCode
                      ? `${result.http.statusCode} (${result.http.bodyBytes}B · ${result.http.latencyMs}ms)`
                      : `No Resp (${result.http.latencyMs}ms)`}
                </span>
              </>
            )}
          </div>

          {result.suggestions.length > 0 && onSelectSuggestion && (
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-slate-600 dark:text-slate-400">
                {isId ? 'Saran alternatif:' : 'Suggestions:'}
              </span>
              {result.suggestions.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => onSelectSuggestion(suggestion)}
                  className="px-2 py-0.5 rounded-md border border-slate-300 dark:border-[#343C4F] bg-white dark:bg-[#13161C] font-mono text-[11px] text-blue-700 dark:text-blue-300 hover:border-blue-500 cursor-pointer"
                >
                  {suggestion}.{rootDomain}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
