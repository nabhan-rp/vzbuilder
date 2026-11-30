'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { WILDCARD_DOMAINS } from '@/lib/domainRules';
import { fetchSubdomainAvailabilityWithRetry } from '@/lib/subdomainClient';
import type {
  Language,
  ServiceType,
  SubdomainAvailabilityResult,
  WildcardRootDomain,
} from '@/lib/types';

interface SubdomainCheckerWidgetProps {
  lang: Language;
  onUseSubdomain: (preset: {
    service: ServiceType;
    slug: string;
    rootDomain: WildcardRootDomain;
  }) => void;
}

interface SubdomainWidgetErrorState {
  message: string;
  statusCode: number | null;
  errorCode: string;
  technicalReason: string;
  retried: boolean;
}

function inferServiceForRootDomain(rootDomain: WildcardRootDomain): ServiceType {
  if (rootDomain === 'kaca.blog') return 'blog';
  if (rootDomain === 'jajanan.online') return 'business';
  return 'builder';
}

export function SubdomainCheckerWidget({
  lang,
  onUseSubdomain,
}: SubdomainCheckerWidgetProps) {
  const isId = lang === 'id';
  const [slugInput, setSlugInput] = useState('');
  const [rootDomain, setRootDomain] = useState<WildcardRootDomain>('kaca.blog');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<SubdomainAvailabilityResult | null>(null);
  const [errorState, setErrorState] = useState<SubdomainWidgetErrorState | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const runProbe = async (
    targetSlug: string,
    targetRoot: WildcardRootDomain,
    forceFresh: boolean = false
  ) => {
    const trimmed = targetSlug.trim();
    if (!trimmed) {
      setErrorState({
        message: isId
          ? 'Masukkan nama subdomain yang ingin diperiksa.'
          : 'Enter a subdomain slug to check.',
        statusCode: null,
        errorCode: 'EMPTY_SLUG',
        technicalReason: '',
        retried: false,
      });
      setResult(null);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setChecking(true);
    setErrorState(null);
    try {
      const qs = new URLSearchParams({
        slug: trimmed,
        rootDomain: targetRoot,
      });
      if (forceFresh) {
        qs.set('fresh', '1');
      }

      const response = await fetchSubdomainAvailabilityWithRetry({
        query: qs,
        lang,
        signal: controller.signal,
      });

      if (controller.signal.aborted || (!response.ok && response.aborted)) {
        return;
      }

      if (!response.ok) {
        setErrorState({
          message: response.errorMessage,
          statusCode: response.statusCode,
          errorCode: response.errorCode,
          technicalReason: response.technicalReason,
          retried: response.retried,
        });
        setResult(null);
        return;
      }

      setResult(response.data);
    } finally {
      if (abortControllerRef.current === controller) {
        setChecking(false);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runProbe(slugInput, rootDomain, false);
  };

  return (
    <section
      aria-label={isId ? 'Cek Ketersediaan Subdomain' : 'Subdomain Availability Checker'}
      className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            {isId
              ? 'Cek Ketersediaan Subdomain & Guard Sistem'
              : 'Subdomain Availability Checker & System Guard'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isId
              ? 'Verifikasi anti-flapping lintas Database Internal, Guard Reserved, DNS-over-HTTPS, dan HTTP 404/Unclaimed dengan retry otomatis 1×.'
              : 'Anti-flapping verification across Internal DB, Reserved Guard, DNS-over-HTTPS, and HTTP 404/Unclaimed detection with 1× auto-retry.'}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>DNS + HTTP Smart + Retry 1×</span>
        </span>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={slugInput}
            onChange={(e) => setSlugInput(e.target.value)}
            placeholder={
              isId
                ? 'Coba ketik misal: kopi-nusantara, admin, atau demo...'
                : 'Try typing e.g. kopi-nusantara, admin, or demo...'
            }
            aria-label={isId ? 'Nama subdomain yang dicek' : 'Subdomain slug to check'}
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <select
          aria-label={isId ? 'Pilih domain wildcard' : 'Select wildcard domain'}
          value={rootDomain}
          onChange={(e) => setRootDomain(e.target.value as WildcardRootDomain)}
          className="sm:w-48 px-3 py-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          {WILDCARD_DOMAINS.map((domain) => (
            <option key={domain} value={domain}>
              .{domain}
            </option>
          ))}
        </select>

        <button
          type="submit"
          disabled={checking}
          className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {checking ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{isId ? 'Memeriksa...' : 'Checking...'}</span>
            </>
          ) : (
            <span>{isId ? 'Cek Ketersediaan' : 'Check Availability'}</span>
          )}
        </button>
      </form>

      {errorState && (
        <div
          role="alert"
          data-testid="hub-checker-error"
          className="p-3.5 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-red-700 dark:text-red-300">
              <span>{errorState.message}</span>
              {errorState.statusCode !== null && (
                <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-200">
                  HTTP {errorState.statusCode}
                </span>
              )}
              {errorState.retried && (
                <span className="font-mono text-[11px] text-red-600/90 dark:text-red-300/90">
                  · {isId ? 'Auto-retry 1×' : 'Auto-retried 1×'}
                </span>
              )}
            </div>
            {(errorState.technicalReason || errorState.errorCode !== 'EMPTY_SLUG') && (
              <p className="text-[11px] font-mono text-red-600/90 dark:text-red-300/80 break-words">
                {errorState.errorCode}
                {errorState.technicalReason ? ` — ${errorState.technicalReason}` : ''}
              </p>
            )}
          </div>
          {slugInput.trim().length > 0 && (
            <button
              type="button"
              disabled={checking}
              onClick={() => void runProbe(slugInput, rootDomain, true)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-[#13161C] hover:bg-red-50 dark:hover:bg-red-950/40 text-red-700 dark:text-red-200 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
              <span>{isId ? 'Cek Ulang' : 'Re-check'}</span>
            </button>
          )}
        </div>
      )}

      {result && (
        <div
          data-testid="hub-checker-result"
          className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-4"
        >
          {/* Decision Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              {result.status === 'available' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : result.status === 'warning' ? (
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              ) : result.status === 'reserved' ? (
                <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-white break-all">
                    {result.hostname || `${slugInput}.${rootDomain}`}
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      result.status === 'available'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : result.status === 'warning'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {result.status === 'available'
                      ? isId
                        ? 'Tersedia'
                        : 'Available'
                      : result.status === 'warning'
                        ? isId
                          ? 'Timeout — Wajib Cek Ulang'
                          : 'Timeout — Re-check Required'
                        : result.status === 'reserved'
                          ? isId
                            ? 'Dicadangkan Sistem'
                            : 'System Reserved'
                          : result.status === 'taken'
                            ? isId
                              ? 'Sudah Digunakan'
                              : 'Already Taken'
                            : isId
                              ? 'Format Tidak Valid'
                              : 'Invalid Format'}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {result.message}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {result.hostname && (
                <a
                  href={`https://${result.hostname}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] hover:border-blue-500 text-slate-700 dark:text-slate-200 text-xs font-medium whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isId ? 'Buka di Browser' : 'Open in Browser'}</span>
                </a>
              )}

              {result.status === 'warning' && (
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void runProbe(slugInput, rootDomain, true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                  <span>{isId ? 'Cek Ulang' : 'Re-check'}</span>
                </button>
              )}

              {result.canProceed && result.normalizedSlug && (
                <button
                  type="button"
                  onClick={() =>
                    onUseSubdomain({
                      service: inferServiceForRootDomain(result.rootDomain),
                      slug: result.normalizedSlug,
                      rootDomain: result.rootDomain,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{isId ? 'Gunakan & Buat Situs' : 'Use & Create Site'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 4-Signal Diagnostic Grid (clean hairline separators, no nested bordered cards) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-slate-100 dark:border-[#1E232E] text-xs">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Database Internal
              </div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                {result.internalTaken ? 'Terdaftar' : 'Kosong'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Guard Reserved Sistem
              </div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-white">
                {result.status === 'reserved'
                  ? `Diblokir (${result.reservedMatchRule ?? 'guard'})`
                  : 'Lolos'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                DNS Lookup (DoH)
              </div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {!result.dns.checked
                  ? 'Dilewati'
                  : result.dns.timedOut
                    ? `Timeout · ${result.dns.latencyMs} ms`
                    : result.dns.matchesWildcardBaseline
                      ? `Baseline Wildcard · ${result.dns.latencyMs} ms`
                      : result.dns.hasRecords
                        ? `Record Aktif · ${result.dns.latencyMs} ms`
                        : `Kosong (NX) · ${result.dns.latencyMs} ms`}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                HTTP Header &amp; Smart Probe
              </div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                {!result.http.checked
                  ? 'Dilewati'
                  : result.http.timedOut
                    ? `Timeout${result.http.retried ? ' (Retry 1×)' : ''} · ${result.http.latencyMs} ms`
                    : result.http.isVzUnclaimedPage
                      ? `HTTP ${result.http.statusCode ?? 404} · VZ Unclaimed · ${result.http.latencyMs} ms`
                      : result.http.statusCode
                        ? `HTTP ${result.http.statusCode} · ${result.http.bodyBytes} B · ${result.http.latencyMs} ms`
                        : `Tanpa Respons · ${result.http.latencyMs} ms`}
              </div>
            </div>
          </div>

          {result.suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {isId ? 'Coba alternatif tersedia:' : 'Try alternative slugs:'}
              </span>
              {result.suggestions.map((alt) => (
                <button
                  key={alt}
                  type="button"
                  onClick={() => {
                    setSlugInput(alt);
                    void runProbe(alt, rootDomain, false);
                  }}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] hover:border-blue-500 font-mono text-xs text-blue-700 dark:text-blue-300 cursor-pointer"
                >
                  {alt}.{rootDomain}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
