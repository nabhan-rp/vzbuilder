'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  MousePointerClick,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  DEFAULT_ANALYTICS_CONFIG,
  isValidCloudflareBeaconToken,
  isValidGa4Id,
  type AnalyticsSummary,
} from '@/lib/analyticsEngine';
import type { Language, SiteAnalyticsConfig, SiteProject } from '@/lib/types';

interface SiteAnalyticsPanelProps {
  lang: Language;
  site: SiteProject;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onUpdateAnalyticsConfig: (nextConfig: SiteAnalyticsConfig) => void;
  onSaveNow: () => void;
  onNotify: (message: string) => void;
}

export function SiteAnalyticsPanel({
  lang,
  site,
  getAuthHeaders,
  onUpdateAnalyticsConfig,
  onSaveNow,
  onNotify,
}: SiteAnalyticsPanelProps) {
  const [range, setRange] = useState<7 | 30 | 90>(7);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState(false);
  const getAuthHeadersRef = useRef(getAuthHeaders);
  useEffect(() => {
    getAuthHeadersRef.current = getAuthHeaders;
  }, [getAuthHeaders]);

  const cfg: SiteAnalyticsConfig = {
    ...DEFAULT_ANALYTICS_CONFIG,
    ...(site.analyticsConfig ?? {}),
  };

  const fetchAnalytics = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const authHeaders = getAuthHeadersRef.current
          ? await getAuthHeadersRef.current()
          : {};
        const res = await fetch(
          `/api/analytics?siteId=${encodeURIComponent(site.id)}&range=${range}`,
          { cache: 'no-store', headers: authHeaders }
        );
        if (res.ok) {
          const data = (await res.json()) as { summary?: AnalyticsSummary };
          if (data.summary) setSummary(data.summary);
        }
      } finally {
        setLoading(false);
      }
    },
    [site.id, range]
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const authHeaders = getAuthHeadersRef.current
          ? await getAuthHeadersRef.current()
          : {};
        const res = await fetch(
          `/api/analytics?siteId=${encodeURIComponent(site.id)}&range=${range}`,
          { cache: 'no-store', headers: authHeaders }
        );
        const data = res.ok
          ? ((await res.json()) as { summary?: AnalyticsSummary })
          : null;
        if (!active) return;
        if (data?.summary) setSummary(data.summary);
        setLoading(false);
      } catch {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [site.id, range]);

  const handleRecordTestVisit = async () => {
    setSimulating(true);
    try {
      const authHeaders = getAuthHeadersRef.current
        ? await getAuthHeadersRef.current()
        : {};
      const testEvent =
        site.service === 'business'
          ? 'cart_add'
          : site.service === 'blog'
            ? 'article_read'
            : 'cta_click';
      await fetch('/api/analytics/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          siteId: site.id,
          path: '/',
          referrer: 'vz.gay',
          device: 'desktop',
          eventType: 'pageview',
        }),
      });
      await fetch('/api/analytics/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          siteId: site.id,
          path: site.service === 'business' ? '/#catalog' : site.service === 'blog' ? '/#blog-feed' : '/#pricing',
          referrer: 'direct',
          device: 'mobile',
          eventType: testEvent,
        }),
      });
      await fetchAnalytics();
      onNotify(
        lang === 'id'
          ? '1 kunjungan & 1 interaksi uji dicatat (bebas cookie).'
          : 'Recorded 1 test pageview & 1 interaction (cookie-free).'
      );
    } finally {
      setSimulating(false);
    }
  };

  const ga4Valid = isValidGa4Id(cfg.ga4MeasurementId);
  const cfValid = isValidCloudflareBeaconToken(cfg.cloudflareBeaconToken);

  const maxDailyCount = summary
    ? Math.max(1, ...summary.dailySeries.map((d) => d.pageviews + d.interactions))
    : 1;

  const visibleSeries = summary
    ? range === 7
      ? summary.dailySeries
      : summary.dailySeries.slice(-14)
    : [];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? `Analytics Lanjutan Bebas Cookie (${site.hostname})`
                : `Advanced Cookie-Free Analytics (${site.hostname})`}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Mesin analitik first-party tanpa cookie pelacak (patuh privasi), ditambah konektor opsional GA4, Cloudflare Web Analytics, dan Umami.'
              : 'Privacy-first cookie-free first-party analytics plus optional GA4, Cloudflare Web Analytics, and Umami connectors.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26]">
            {([7, 30, 90] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium cursor-pointer tabular-nums ${
                  range === r
                    ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {r}H
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={simulating}
            onClick={() => void handleRecordTestVisit()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1E2330] cursor-pointer"
          >
            {simulating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <PlusCircle className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            )}
            <span>{lang === 'id' ? 'Catat Kunjungan Uji' : 'Record Test Visit'}</span>
          </button>

          <a
            href={`/api/analytics?siteId=${encodeURIComponent(site.id)}&range=${range}&format=csv`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </a>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'id' ? `Pageviews (${range} Hari)` : `Pageviews (${range}d)`}
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : (summary?.totalPageviews ?? 0).toLocaleString('id-ID')}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Interaksi & Konversi' : 'Interactions'}
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            {loading ? '—' : (summary?.totalInteractions ?? 0).toLocaleString('id-ID')}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Rasio Interaksi' : 'Interaction Rate'}
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {loading ? '—' : `${summary?.conversionRatePct ?? 0}%`}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Akumulasi Kunjungan Bln' : 'Monthly Views'}
          </div>
          <div className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {site.monthlyViews.toLocaleString('id-ID')}
          </div>
        </div>
      </div>

      {/* Daily Traffic Chart */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Tren Harian Pageview & Interaksi (First-Party)'
                : 'Daily Pageviews & Interactions Trend'}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => void fetchAnalytics()}
            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-blue-600 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh</span>
          </button>
        </div>

        <div className="h-44 flex items-end gap-2 pt-4">
          {visibleSeries.map((day) => {
            const total = day.pageviews + day.interactions;
            const pct = Math.max(6, Math.round((total / maxDailyCount) * 100));
            return (
              <div
                key={day.date}
                className="flex-1 flex flex-col items-center gap-1.5 min-w-0"
                title={`${day.date}: ${day.pageviews} views, ${day.interactions} interaksi`}
              >
                <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                  {total}
                </span>
                <div className="w-full max-w-[36px] h-28 bg-slate-100 dark:bg-[#1A1F2B] rounded-md flex flex-col justify-end overflow-hidden">
                  <div
                    className="w-full bg-blue-600 dark:bg-blue-500 rounded-t-xs transition-all"
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] text-slate-400 tabular-nums truncate">
                  {day.date.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Breakdown Grid: Top Paths, Top Referrers, Devices & Events */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{lang === 'id' ? 'Halaman Teratas' : 'Top Pages'}</span>
          </h4>
          {summary && summary.topPaths.length > 0 ? (
            <div className="space-y-2 text-xs">
              {summary.topPaths.map((p) => (
                <div key={p.path} className="flex items-center justify-between gap-2 font-mono">
                  <span className="truncate text-slate-700 dark:text-slate-300">{p.path}</span>
                  <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {p.views}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">Belum ada data halaman.</p>
          )}
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Sumber Referrer' : 'Top Referrers'}
          </h4>
          {summary && summary.topReferrers.length > 0 ? (
            <div className="space-y-2 text-xs">
              {summary.topReferrers.map((r) => (
                <div key={r.referrer} className="flex items-center justify-between gap-2 font-mono">
                  <span className="truncate text-slate-700 dark:text-slate-300">{r.referrer}</span>
                  <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {r.visits}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">Belum ada data referrer.</p>
          )}
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <MousePointerClick className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{lang === 'id' ? 'Perangkat & Event' : 'Devices & Events'}</span>
          </h4>
          {summary ? (
            <div className="space-y-2 text-xs font-mono">
              <div className="flex justify-between">
                <span className="text-slate-500">Desktop / Mobile / Tablet</span>
                <span className="tabular-nums text-slate-900 dark:text-white">
                  {summary.devices.desktop} / {summary.devices.mobile} /{' '}
                  {summary.devices.tablet}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-[#232732] space-y-1">
                {Object.entries(summary.eventBreakdown).map(([evt, count]) => (
                  <div key={evt} className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">{evt}</span>
                    <span className="tabular-nums font-semibold text-slate-900 dark:text-white">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* External Connectors: GA4, Cloudflare Web Analytics, Umami */}
      <div className="p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {lang === 'id'
                  ? 'Konektor Analitik Eksternal & Pengaturan First-Party'
                  : 'External Analytics Connectors & First-Party Settings'}
              </span>
            </h4>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Validasi format ID secara otomatis agar tidak salah menempelkan kode pelacak.'
                : 'Automatic format validation ensures tracker IDs are valid before publishing.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSaveNow}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            {lang === 'id' ? 'Simpan Pengaturan Analytics' : 'Save Analytics Settings'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732]">
          <div>
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'id'
                ? 'Pencatatan First-Party Bebas Cookie (Bawaan VZ)'
                : 'Built-in Cookie-Free First-Party Tracking'}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Tanpa cookie banner mengganggu, tidak menyimpan alamat IP pengunjung.'
                : 'No intrusive cookie banners; stores zero personal visitor IP data.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={cfg.enabled}
            onClick={() =>
              onUpdateAnalyticsConfig({
                ...cfg,
                enabled: !cfg.enabled,
              })
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              cfg.enabled
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-300 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
            }`}
          >
            {cfg.enabled ? (lang === 'id' ? 'Aktif' : 'On') : lang === 'id' ? 'Mati' : 'Off'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="analytics-ga4"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Google Analytics 4 (Measurement ID)
            </label>
            <input
              id="analytics-ga4"
              type="text"
              placeholder="G-XXXXXXXXXX"
              value={cfg.ga4MeasurementId}
              onChange={(e) =>
                onUpdateAnalyticsConfig({
                  ...cfg,
                  ga4MeasurementId: e.target.value.toUpperCase(),
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white"
            />
            {cfg.ga4MeasurementId && (
              <p
                className={`mt-1 text-[11px] font-mono ${
                  ga4Valid ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {ga4Valid ? (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Format GA4 valid
                  </span>
                ) : (
                  'Format harus G- diikuti 6–15 karakter alfanumerik.'
                )}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="analytics-cf"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Cloudflare Web Analytics Beacon Token
            </label>
            <input
              id="analytics-cf"
              type="text"
              placeholder="32-character hex token"
              value={cfg.cloudflareBeaconToken}
              onChange={(e) =>
                onUpdateAnalyticsConfig({
                  ...cfg,
                  cloudflareBeaconToken: e.target.value.trim(),
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white"
            />
            {cfg.cloudflareBeaconToken && (
              <p
                className={`mt-1 text-[11px] font-mono ${
                  cfValid ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                }`}
              >
                {cfValid
                  ? 'Token Cloudflare Web Analytics valid.'
                  : 'Token harus berupa 24–64 karakter hex.'}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="analytics-umami-id"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Umami Website ID (Opsional)
            </label>
            <input
              id="analytics-umami-id"
              type="text"
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={cfg.umamiWebsiteId}
              onChange={(e) =>
                onUpdateAnalyticsConfig({
                  ...cfg,
                  umamiWebsiteId: e.target.value.trim(),
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="analytics-umami-url"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Umami Script URL (HTTPS)
            </label>
            <input
              id="analytics-umami-url"
              type="url"
              placeholder="https://analytics.domainanda.com/script.js"
              value={cfg.umamiScriptUrl}
              onChange={(e) =>
                onUpdateAnalyticsConfig({
                  ...cfg,
                  umamiScriptUrl: e.target.value.trim(),
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
