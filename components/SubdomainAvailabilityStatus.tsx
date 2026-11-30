'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { sanitizeSlug } from '@/lib/domainRules';
import { fetchSubdomainAvailabilityWithRetry } from '@/lib/subdomainClient';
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

interface SubdomainStatusErrorDetail {
  message: string;
  statusCode: number | null;
  errorCode: string;
  technicalReason: string;
  retried: boolean;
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
  const [networkError, setNetworkError] = useState<SubdomainStatusErrorDetail | null>(null);
  const requestCounterRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const onStateChangeRef = useRef(onStateChange);

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const rawTrimmed = slug.trim();
  const normalized = sanitizeSlug(rawTrimmed);
  const shouldQuery = rawTrimmed.startsWith('_') || normalized.length >= 3;

  const buildFallbackErrorResult = useCallback(
    (message: string): SubdomainAvailabilityResult => ({
      hostname: normalized ? `${normalized}.${rootDomain}` : '',
      normalizedSlug: normalized,
      rootDomain,
      status: 'warning',
      canProceed: false,
      reasonCode: 'PROBE_TIMEOUT_WARNING',
      message,
      internalTaken: false,
      wildcardDetected: false,
      dns: {
        checked: false,
        ok: false,
        timedOut: true,
        hasRecords: false,
        aRecords: [],
        aaaaRecords: [],
        cnameRecords: [],
        matchesWildcardBaseline: false,
        latencyMs: 0,
      },
      http: {
        checked: false,
        ok: false,
        timedOut: true,
        statusCode: null,
        hasContent: false,
        bodyBytes: 0,
        matchesWildcardBaseline: false,
        latencyMs: 0,
      },
      suggestions: [],
      checkedAt: new Date().toISOString(),
    }),
    [normalized, rootDomain]
  );

  const runCheck = useCallback(
    async (forceFresh: boolean = false) => {
      if (!shouldQuery) {
        abortControllerRef.current?.abort();
        setResult(null);
        setNetworkError(null);
        setChecking(false);
        onStateChangeRef.current?.({ checking: false, result: null });
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const reqId = ++requestCounterRef.current;
      setChecking(true);
      setNetworkError(null);
      onStateChangeRef.current?.({ checking: true, result: null });

      const qs = new URLSearchParams({
        slug: rawTrimmed,
        rootDomain,
        service,
        accountMode,
      });
      if (excludeHostname) {
        qs.set('excludeHostname', excludeHostname);
      }
      if (forceFresh) {
        qs.set('fresh', '1');
      }

      const response = await fetchSubdomainAvailabilityWithRetry({
        query: qs,
        lang,
        signal: controller.signal,
      });

      if (
        reqId !== requestCounterRef.current ||
        controller.signal.aborted ||
        (!response.ok && response.aborted)
      ) {
        return;
      }

      if (!response.ok) {
        const errDetail: SubdomainStatusErrorDetail = {
          message: response.errorMessage,
          statusCode: response.statusCode,
          errorCode: response.errorCode,
          technicalReason: response.technicalReason,
          retried: response.retried,
        };
        setNetworkError(errDetail);
        setResult(null);
        setChecking(false);
        onStateChangeRef.current?.({
          checking: false,
          result: buildFallbackErrorResult(errDetail.message),
        });
        return;
      }

      setResult(response.data);
      setChecking(false);
      onStateChangeRef.current?.({ checking: false, result: response.data });
    },
    [
      shouldQuery,
      rawTrimmed,
      rootDomain,
      service,
      accountMode,
      excludeHostname,
      lang,
      buildFallbackErrorResult,
    ]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void runCheck(false);
    }, 420);
    return () => clearTimeout(timer);
  }, [runCheck]);

  if (!shouldQuery) return null;

  const isId = lang === 'id';
  const inspectHostname = result?.hostname || (normalized ? `${normalized}.${rootDomain}` : '');

  const statusTone =
    !result && !networkError
      ? 'border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]'
      : networkError || result?.status === 'warning'
        ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25'
        : result?.status === 'available'
          ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20'
          : 'border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/25';

  return (
    <div
      data-testid="subdomain-live-status"
      className={`p-3 rounded-lg border space-y-2 transition-colors ${statusTone}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0 text-xs font-semibold">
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
              <span className="text-amber-800 dark:text-amber-300">{networkError.message}</span>
              {networkError.statusCode !== null && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-200/70 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200">
                  HTTP {networkError.statusCode}
                </span>
              )}
              {networkError.retried && (
                <span className="font-mono text-[10px] text-amber-700 dark:text-amber-300/90">
                  · {isId ? 'Auto-retry 1×' : 'Auto-retried 1×'}
                </span>
              )}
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
                {isId ? 'Verifikasi Timeout — Wajib Cek Ulang' : 'Probe Timeout — Re-check Required'}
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

        <div className="inline-flex items-center gap-1.5 shrink-0">
          {inspectHostname && !checking && (
            <a
              href={`https://${inspectHostname}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 whitespace-nowrap"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{isId ? 'Cek di Browser' : 'Open'}</span>
            </a>
          )}
          <button
            type="button"
            onClick={() => void runCheck(true)}
            disabled={checking}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2330] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
            <span>{isId ? 'Cek Ulang' : 'Re-check'}</span>
          </button>
        </div>
      </div>

      {networkError && !checking && (
        <p
          data-testid="subdomain-live-error-detail"
          className="text-[11px] font-mono text-amber-800/90 dark:text-amber-300/90 break-words"
        >
          {networkError.errorCode}
          {networkError.technicalReason ? ` — ${networkError.technicalReason}` : ''}
        </p>
      )}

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
                    : result.http.isVzUnclaimedPage
                      ? `${result.http.statusCode ?? 404} VZ Unclaimed (${result.http.latencyMs}ms)`
                      : result.http.statusCode
                        ? `${result.http.statusCode} (${result.http.bodyBytes}B · ${result.http.latencyMs}ms)`
                        : `No Resp (${result.http.latencyMs}ms)`}
                </span>
              </>
            )}
            {(result.dns.retried || result.http.retried) && (
              <>
                <span aria-hidden="true">·</span>
                <span>Retry 1×</span>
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
