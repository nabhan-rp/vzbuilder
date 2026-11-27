'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Globe,
  RefreshCw,
  Server,
  Webhook,
  XCircle,
} from 'lucide-react';
import type {
  Language,
  ServiceHealthItem,
  ServiceHealthSnapshot,
  ServiceHealthStatus,
} from '@/lib/types';

interface ServiceHealthViewProps {
  lang: Language;
}

function StatusCell({
  status,
  lang,
}: {
  status: ServiceHealthStatus;
  lang: Language;
}) {
  const isId = lang === 'id';
  if (status === 'operational') {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>{isId ? 'Operasional' : 'Operational'}</span>
      </span>
    );
  }
  if (status === 'degraded') {
    return (
      <span className="inline-flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        <span>Degraded</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-red-700 dark:text-red-400 whitespace-nowrap">
      <XCircle className="w-3.5 h-3.5 shrink-0" />
      <span>{isId ? 'Gangguan' : 'Outage'}</span>
    </span>
  );
}

function HealthTableSection({
  title,
  subtitle,
  icon: Icon,
  items,
  lang,
}: {
  title: string;
  subtitle: string;
  icon: typeof Globe;
  items: ServiceHealthItem[];
  lang: Language;
}) {
  const isId = lang === 'id';
  return (
    <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              {title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {subtitle}
            </p>
          </div>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
          {items.filter((i) => i.status === 'operational').length}/{items.length}{' '}
          {isId ? 'sehat' : 'healthy'}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0F1218] text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-5">{isId ? 'Komponen' : 'Component'}</th>
              <th className="py-2.5 px-4">{isId ? 'Target' : 'Target'}</th>
              <th className="py-2.5 px-4">{isId ? 'Status' : 'Status'}</th>
              <th className="py-2.5 px-4">{isId ? 'Detail Diagnostik' : 'Diagnostic Detail'}</th>
              <th className="py-2.5 px-5 text-right">{isId ? 'Latensi' : 'Latency'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#1E232E] text-xs">
            {items.map((item) => (
              <tr
                key={item.id}
                className="hover:bg-slate-50/70 dark:hover:bg-[#171B24] transition-colors"
              >
                <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                  {item.name}
                </td>
                <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {item.target}
                </td>
                <td className="py-3 px-4">
                  <StatusCell status={item.status} lang={lang} />
                </td>
                <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                  <div>{item.detail}</div>
                  {item.records && item.records.length > 0 && (
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {item.records.join(' · ')}
                    </div>
                  )}
                </td>
                <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                  {item.latencyMs} ms
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function ServiceHealthView({ lang }: ServiceHealthViewProps) {
  const isId = lang === 'id';
  const [snapshot, setSnapshot] = useState<ServiceHealthSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHealth = useCallback(async (isInitial: boolean) => {
    if (!isInitial) {
      setRefreshing(true);
    }
    try {
      const res = await fetch('/api/health/services', {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as ServiceHealthSnapshot;
      setSnapshot(data);
      setError(null);
    } catch {
      setError(
        isId
          ? 'Gagal mengambil status layanan real-time. Coba klik Refresh Sekarang.'
          : 'Failed to load real-time service health. Click Refresh Now to retry.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchHealth(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchHealth]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      void fetchHealth(false);
    }, 30_000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchHealth]);

  const overallLabel =
    snapshot?.overallStatus === 'operational'
      ? isId
        ? 'Semua Layanan Operasional'
        : 'All Systems Operational'
      : snapshot?.overallStatus === 'degraded'
        ? isId
          ? 'Sebagian Layanan Degraded'
          : 'Partial Service Degradation'
        : isId
          ? 'Terdeteksi Gangguan Layanan'
          : 'Service Outage Detected';

  const checkedTime = snapshot
    ? new Date(snapshot.checkedAt).toLocaleTimeString(isId ? 'id-ID' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '—';

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-mono text-blue-600 dark:text-blue-400">
            <Activity className="w-4 h-4 shrink-0" />
            <span>Service Health · Real-Time Probe</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {isId ? 'Status Kesehatan Infrastruktur & API' : 'Infrastructure & API Service Health'}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {isId
              ? 'Pemantauan langsung DNS wildcard subdomain, ketersediaan Cloudflare Worker portal ekosistem vz.gay, dan kesiapan endpoint API inti.'
              : 'Real-time monitoring of wildcard subdomain DNS zones, vz.gay portal Worker availability, and core API endpoints.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            aria-pressed={autoRefresh}
            className={`px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              autoRefresh
                ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300'
            }`}
          >
            {isId
              ? `Auto-Refresh 30d: ${autoRefresh ? 'Aktif' : 'Nonaktif'}`
              : `Auto-Refresh 30s: ${autoRefresh ? 'On' : 'Off'}`}
          </button>

          <button
            type="button"
            disabled={refreshing || loading}
            onClick={() => void fetchHealth(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{isId ? 'Refresh Sekarang' : 'Refresh Now'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchHealth(false)}
            className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold whitespace-nowrap cursor-pointer"
          >
            {isId ? 'Coba Lagi' : 'Retry'}
          </button>
        </div>
      )}

      {/* 4-Column KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isId ? 'Status Keseluruhan' : 'Overall Status'}
          </div>
          <div className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
            {loading ? (
              <span className="text-slate-400">{isId ? 'Memeriksa...' : 'Checking...'}</span>
            ) : snapshot ? (
              <StatusCell status={snapshot.overallStatus} lang={lang} />
            ) : (
              '—'
            )}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {loading ? '—' : overallLabel}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isId ? 'Komponen Operasional' : 'Operational Checks'}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {snapshot ? `${snapshot.summary.operational}/${snapshot.summary.total}` : '—'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isId ? 'Degraded / Gangguan' : 'Degraded / Outage'}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {snapshot ? snapshot.summary.degraded + snapshot.summary.outage : '—'}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isId ? 'Rata-rata Latensi · Pembaruan' : 'Avg Latency · Last Check'}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            {snapshot ? `${snapshot.summary.avgLatencyMs} ms` : '—'}
          </div>
          <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {checkedTime}
          </div>
        </div>
      </div>

      {/* Loading Skeletons or 3 Health Tables */}
      {loading && !snapshot ? (
        <div className="space-y-4">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3"
            >
              <div className="h-4 w-48 rounded bg-slate-200 dark:bg-[#1E2330] animate-pulse" />
              <div className="h-10 rounded bg-slate-100 dark:bg-[#1A1F2B] animate-pulse" />
              <div className="h-10 rounded bg-slate-100 dark:bg-[#1A1F2B] animate-pulse" />
            </div>
          ))}
        </div>
      ) : snapshot ? (
        <div className="space-y-5">
          <HealthTableSection
            title={isId ? 'Subdomain Wildcard DNS' : 'Wildcard Subdomain DNS'}
            subtitle={
              isId
                ? 'Resolusi DNS-over-HTTPS (Cloudflare 1.1.1.1) untuk keempat zona wildcard klien'
                : 'Cloudflare DNS-over-HTTPS resolution across all four client wildcard zones'
            }
            icon={Globe}
            items={snapshot.wildcardDns}
            lang={lang}
          />

          <HealthTableSection
            title={isId ? 'Worker & Portal Availability' : 'Worker & Portal Availability'}
            subtitle={
              isId
                ? 'Ketersediaan HTTP langsung pada tiga host portal utama ekosistem vz.gay'
                : 'Live HTTP availability across the three canonical vz.gay portal Workers'
            }
            icon={Server}
            items={snapshot.workers}
            lang={lang}
          />

          <HealthTableSection
            title={isId ? 'Core API Endpoints' : 'Core API Endpoints'}
            subtitle={
              isId
                ? 'Kesiapan endpoint internal workspace, guard subdomain, auto-posting, dan legal consent'
                : 'Readiness of internal workspace, subdomain guard, auto-posting, and legal consent APIs'
            }
            icon={Webhook}
            items={snapshot.apiEndpoints}
            lang={lang}
          />
        </div>
      ) : null}
    </div>
  );
}
