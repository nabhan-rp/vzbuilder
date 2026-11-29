'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileText,
  Globe,
  History,
  LayoutTemplate,
  RefreshCw,
  Search,
  Send,
  Settings,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  filterAuditLogs,
  normalizeAuditLogForDisplay,
  type AuditLogCategory,
  type NormalizedAuditLogItem,
} from '@/lib/auditLog';
import type { AutoPostLog, Language, SiteProject } from '@/lib/types';

interface AuditLogViewProps {
  lang: Language;
  logs: AutoPostLog[];
  sites: SiteProject[];
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onLogsRefreshed?: (logs: AutoPostLog[]) => void;
  onOpenSiteEditor?: (siteId: string) => void;
}

const CATEGORY_TABS: Array<{
  key: AuditLogCategory;
  labelId: string;
  labelEn: string;
}> = [
  { key: 'all', labelId: 'Semua', labelEn: 'All' },
  { key: 'publish', labelId: 'Publikasi', labelEn: 'Publish' },
  { key: 'content', labelId: 'Konten', labelEn: 'Content' },
  { key: 'design', labelId: 'Template', labelEn: 'Template' },
  { key: 'seo', labelId: 'SEO', labelEn: 'SEO' },
  { key: 'automation', labelId: 'Otomasi', labelEn: 'Automation' },
  { key: 'site', labelId: 'Situs', labelEn: 'Site' },
];

function formatAuditTimestamp(iso: string): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso.slice(0, 19).replace('T', ' ');
  const d = new Date(parsed);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function ActionIcon({ category }: { category: NormalizedAuditLogItem['category'] }) {
  switch (category) {
    case 'publish':
      return <Send className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />;
    case 'content':
      return <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />;
    case 'design':
      return <LayoutTemplate className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />;
    case 'seo':
      return <Search className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />;
    case 'automation':
      return <Zap className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />;
    case 'site':
    default:
      return <Settings className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />;
  }
}

export function AuditLogView({
  lang,
  logs,
  sites,
  getAuthHeaders,
  onLogsRefreshed,
  onOpenSiteEditor,
}: AuditLogViewProps) {
  const [category, setCategory] = useState<AuditLogCategory>('all');
  const [siteFilter, setSiteFilter] = useState<string>('');
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const siteNameLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sites) {
      map.set(s.id, s.name);
    }
    return map;
  }, [sites]);

  const activeSiteIds = useMemo(() => new Set(sites.map((s) => s.id)), [sites]);

  const normalizedItems = useMemo(
    () =>
      logs
        .map((entry) => normalizeAuditLogForDisplay(entry, lang, siteNameLookup))
        .sort((a, b) => Date.parse(b.executedAt || '0') - Date.parse(a.executedAt || '0')),
    [logs, lang, siteNameLookup]
  );

  const filteredItems = useMemo(
    () =>
      filterAuditLogs(normalizedItems, {
        category,
        siteId: siteFilter,
        query,
      }),
    [normalizedItems, category, siteFilter, query]
  );

  const publishCount = normalizedItems.filter((i) => i.category === 'publish').length;
  const contentCount = normalizedItems.filter((i) => i.category === 'content').length;
  const designSeoCount = normalizedItems.filter(
    (i) => i.category === 'design' || i.category === 'seo'
  ).length;

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const headers = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/audit-logs', {
        headers,
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { logs?: AutoPostLog[] };
        if (Array.isArray(data.logs) && onLogsRefreshed) {
          onLogsRefreshed(data.logs);
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-2xl">
          <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
            {lang === 'id' ? 'Riwayat Aktivitas Ruang Kerja' : 'Workspace Activity Trail'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <History className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Audit Log</span>
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'id'
              ? 'Pantau seluruh tindakan terbaru pada situs Anda — publikasi, pembuatan artikel, perubahan template, konfigurasi SEO, hingga eksekusi auto-posting.'
              : 'Track recent actions across your sites — site publications, created posts, template changes, SEO updates, and scheduled auto-post executions.'}
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing}
          onClick={() => void handleRefresh()}
          className="inline-flex items-center justify-center gap-2 px-3.5 min-h-[44px] sm:min-h-[38px] rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] hover:bg-slate-50 dark:hover:bg-[#1A1F2B] text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{lang === 'id' ? 'Muat Ulang Log' : 'Refresh Logs'}</span>
        </button>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Total Aktivitas' : 'Total Events'}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {normalizedItems.length}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Publikasi & Draf' : 'Publish & Drafts'}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {publishCount}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Artikel & Produk' : 'Posts & Products'}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            {contentCount}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id' ? 'Template & SEO' : 'Template & SEO'}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {designSeoCount}
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#171B24] overflow-x-auto max-w-full">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setCategory(tab.key)}
              className={`px-3 py-2 sm:py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                category === tab.key
                  ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {lang === 'id' ? tab.labelId : tab.labelEn}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {sites.length > 0 && (
            <select
              aria-label={lang === 'id' ? 'Filter menurut situs' : 'Filter by site'}
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-700 dark:text-slate-200 min-h-[40px] sm:min-h-0"
            >
              <option value="">
                {lang === 'id' ? 'Semua Situs' : 'All Sites'}
              </option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.hostname})
                </option>
              ))}
            </select>
          )}

          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'id' ? 'Cari aksi, situs, atau pesan...' : 'Search action, site, or details...'
              }
              aria-label={lang === 'id' ? 'Cari audit log' : 'Search audit logs'}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 min-h-[40px] sm:min-h-0"
            />
          </div>
        </div>
      </div>

      {/* Audit Log List (Mobile Cards + Desktop Table) */}
      <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <History className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'id' ? 'Belum ada catatan aktivitas yang cocok' : 'No matching audit events yet'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {lang === 'id'
                ? 'Setiap publikasi situs, artikel baru, perubahan template, atau pengaturan SEO akan tercatat otomatis di sini.'
                : 'Site publications, created posts, template changes, and SEO updates are recorded here automatically.'}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card Layout */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-[#1E232E]">
              {filteredItems.map((item) => {
                const canOpen = Boolean(onOpenSiteEditor && activeSiteIds.has(item.siteId));
                return (
                  <div key={item.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ActionIcon category={item.category} />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {item.actionLabel}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatAuditTimestamp(item.executedAt)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {item.message}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <div className="min-w-0 flex items-center gap-1.5 font-mono truncate">
                        <Globe className="w-3 h-3 shrink-0" />
                        <span className="truncate">{item.siteHostname}</span>
                      </div>
                      {canOpen && (
                        <button
                          type="button"
                          onClick={() => onOpenSiteEditor?.(item.siteId)}
                          className="text-blue-600 dark:text-blue-400 font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {lang === 'id' ? 'Buka Editor' : 'Open Studio'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Data Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#232732] text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-[#FAFAFA] dark:bg-[#0F1218]">
                    <th className="py-3 px-4">{lang === 'id' ? 'Waktu' : 'Timestamp'}</th>
                    <th className="py-3 px-4">{lang === 'id' ? 'Aksi' : 'Action'}</th>
                    <th className="py-3 px-4">{lang === 'id' ? 'Situs' : 'Site'}</th>
                    <th className="py-3 px-4">{lang === 'id' ? 'Detail Perubahan' : 'Details'}</th>
                    <th className="py-3 px-4">{lang === 'id' ? 'Aktor / Sumber' : 'Actor / Source'}</th>
                    <th className="py-3 px-4 text-right">{lang === 'id' ? 'Status' : 'Outcome'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1E232E] text-xs">
                  {filteredItems.map((item) => {
                    const canOpen = Boolean(onOpenSiteEditor && activeSiteIds.has(item.siteId));
                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-[#171B24] transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                          {formatAuditTimestamp(item.executedAt)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                            <ActionIcon category={item.category} />
                            <span>{item.actionLabel}</span>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {canOpen ? (
                            <button
                              type="button"
                              onClick={() => onOpenSiteEditor?.(item.siteId)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-medium text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400">
                                {item.siteName}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {item.siteHostname}
                              </div>
                            </button>
                          ) : (
                            <div>
                              <div className="font-medium text-slate-800 dark:text-slate-200">
                                {item.siteName}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {item.siteHostname}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300 max-w-md">
                          <p className="leading-snug">{item.message}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {item.actorEmail}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              item.outcome === 'error'
                                ? 'text-red-600 dark:text-red-400'
                                : item.outcome === 'skipped'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {item.outcome === 'error' ? (
                              <XCircle className="w-3.5 h-3.5" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {item.outcome === 'error'
                                ? lang === 'id'
                                  ? 'Gagal'
                                  : 'Error'
                                : item.outcome === 'skipped'
                                  ? lang === 'id'
                                    ? 'Dilewati'
                                    : 'Skipped'
                                  : lang === 'id'
                                    ? 'Berhasil'
                                    : 'Success'}
                            </span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
