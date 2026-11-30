'use client';

import Image from 'next/image';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { UI_COPY } from '@/lib/i18n';
import { getPortalBrandMeta, SERVICE_BRANDS } from '@/lib/serviceBrand';
import type {
  IncomingSiteTransferSummary,
  Language,
  PortalHost,
  ServiceType,
  SiteProject,
  WildcardRootDomain,
} from '@/lib/types';
import { SubdomainCheckerWidget } from './SubdomainCheckerWidget';

interface WorkspaceHubProps {
  lang: Language;
  activeHost: PortalHost;
  serviceFilter: ServiceType | 'all';
  sites: SiteProject[];
  incomingTransfers?: IncomingSiteTransferSummary[];
  scheduledJobCount: number;
  loading: boolean;
  onChangeFilter: (filter: ServiceType | 'all') => void;
  onOpenCreate: (
    presetService?: ServiceType,
    presetSubdomain?: { slug: string; rootDomain: WildcardRootDomain }
  ) => void;
  onOpenEditor: (site: SiteProject) => void;
  onPreviewSite: (site: SiteProject) => void;
  onOpenShortlink: (site: SiteProject) => void;
  onDeleteSite: (siteId: string) => void;
  onResolveIncomingTransfer?: (
    transfer: IncomingSiteTransferSummary,
    decision: 'accept' | 'decline'
  ) => Promise<void>;
}

export function WorkspaceHub({
  lang,
  activeHost,
  serviceFilter,
  sites,
  incomingTransfers = [],
  scheduledJobCount,
  loading,
  onChangeFilter,
  onOpenCreate,
  onOpenEditor,
  onPreviewSite,
  onOpenShortlink,
  onDeleteSite,
  onResolveIncomingTransfer,
}: WorkspaceHubProps) {
  const t = UI_COPY[lang].hub;
  const st = UI_COPY[lang].status;
  const [query, setQuery] = useState('');
  const [busyTransferId, setBusyTransferId] = useState<string | null>(null);

  const activeBrand = getPortalBrandMeta(activeHost);

  const heroTitle =
    activeHost === 'business.vz.gay'
      ? t.titleBusiness
      : activeHost === 'go-blog.vz.gay'
        ? t.titleBlog
        : t.titleBuilder;

  const heroSubtitle =
    activeHost === 'business.vz.gay'
      ? t.subtitleBusiness
      : activeHost === 'go-blog.vz.gay'
        ? t.subtitleBlog
        : t.subtitleBuilder;

  const filteredSites = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sites.filter((site) => {
      if (serviceFilter !== 'all' && site.service !== serviceFilter) return false;
      if (!q) return true;
      return [site.name, site.hostname, site.service, site.rootDomain, site.seoTitle]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [sites, serviceFilter, query]);

  const publishedCount = sites.filter((s) => s.status === 'published').length;
  const totalViews = sites.reduce((sum, s) => sum + s.monthlyViews, 0);

  const serviceLabel = (service: ServiceType) =>
    service === 'blog'
      ? 'Go-Blog'
      : service === 'business'
        ? 'VZ Business'
        : 'VZ Builder';

  return (
    <div className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8 overflow-x-hidden">
      {/* Hero Header + 4-Metric KPI Strip */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
              {activeHost} <span aria-hidden="true">·</span> {activeBrand.tagline}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
              {heroTitle}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {heroSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCreate(serviceFilter === 'all' ? undefined : serviceFilter)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{UI_COPY[lang].nav.createSite}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.statSites}</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {sites.length}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.statPublished}</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {publishedCount}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.statScheduled}</div>
            <div className="mt-1 font-mono text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {scheduledJobCount}
            </div>
          </div>
          <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.statViews}</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {totalViews.toLocaleString('id-ID')}
            </div>
          </div>
        </div>
      </section>

      {/* 3-Service Quick Launch Strip */}
      <section aria-label={t.quickLaunchTitle} className="space-y-3">
        <h2 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200">
          {t.quickLaunchTitle}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onOpenCreate('blog')}
            className="group text-left p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <Image
                src={SERVICE_BRANDS.blog.logoPath}
                alt={SERVICE_BRANDS.blog.brandName}
                width={40}
                height={40}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover ring-1 ring-black/5 dark:ring-white/10"
              />
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                go-blog.vz.gay
              </span>
            </div>
            <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
              {t.quickBlogTitle}
            </h3>
            <p className="mt-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {SERVICE_BRANDS.blog.tagline}
            </p>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.quickBlogDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenCreate('builder')}
            className="group text-left p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <Image
                src={SERVICE_BRANDS.builder.logoPath}
                alt={SERVICE_BRANDS.builder.brandName}
                width={40}
                height={40}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover ring-1 ring-black/5 dark:ring-white/10"
              />
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                builder.vz.gay
              </span>
            </div>
            <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
              {t.quickBuilderTitle}
            </h3>
            <p className="mt-0.5 text-xs font-medium text-blue-600 dark:text-blue-400">
              {SERVICE_BRANDS.builder.tagline}
            </p>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.quickBuilderDesc}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenCreate('business')}
            className="group text-left p-5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] hover:border-emerald-500 dark:hover:border-emerald-500 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <Image
                src={SERVICE_BRANDS.business.logoPath}
                alt={SERVICE_BRANDS.business.brandName}
                width={40}
                height={40}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-lg object-cover ring-1 ring-black/5 dark:ring-white/10"
              />
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                business.vz.gay
              </span>
            </div>
            <h3 className="mt-3 font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
              {t.quickBusinessTitle}
            </h3>
            <p className="mt-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {SERVICE_BRANDS.business.tagline}
            </p>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {t.quickBusinessDesc}
            </p>
          </button>
        </div>
      </section>

      {/* Live Subdomain Availability Checker & System Reserved Guard Widget */}
      <SubdomainCheckerWidget
        lang={lang}
        onUseSubdomain={({ service, slug, rootDomain }) =>
          onOpenCreate(service, { slug, rootDomain })
        }
      />

      {/* Incoming Site Ownership Transfers Banner (All 3 Services) */}
      {incomingTransfers.length > 0 && onResolveIncomingTransfer && (
        <section
          aria-label={
            lang === 'id'
              ? 'Undangan Transfer Kepemilikan Masuk'
              : 'Incoming Ownership Transfer Invitations'
          }
          data-testid="hub-incoming-transfers"
          className="p-4 sm:p-5 rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/70 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <h2 className="font-display text-sm font-bold text-amber-950 dark:text-amber-100">
                {lang === 'id'
                  ? `Transfer Kepemilikan Situs Menunggu Persetujuan (${incomingTransfers.length})`
                  : `Pending Site Ownership Transfers (${incomingTransfers.length})`}
              </h2>
            </div>
            <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300">
              VZ Builder · VZ Business · Go-Blog
            </span>
          </div>

          <div className="space-y-2.5">
            {incomingTransfers.map((tr) => {
              const isBusy = busyTransferId === tr.transferId;
              return (
                <div
                  key={tr.transferId}
                  className="p-3.5 rounded-lg bg-white dark:bg-[#13161C] border border-amber-200 dark:border-amber-900/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {tr.siteName}
                      </span>
                      <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                        {tr.siteHostname}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1E2330] font-mono text-[10px] text-slate-600 dark:text-slate-300">
                        {serviceLabel(tr.service)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      <span>{tr.fromEmail}</span>
                      <ArrowRight className="w-3 h-3 text-slate-400" />
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {tr.toEmail}
                      </span>
                    </div>
                    {tr.note && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                        &ldquo;{tr.note}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setBusyTransferId(tr.transferId);
                        try {
                          await onResolveIncomingTransfer(tr, 'accept');
                        } finally {
                          setBusyTransferId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {lang === 'id' ? 'Terima Kepemilikan' : 'Accept Ownership'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setBusyTransferId(tr.transferId);
                        try {
                          await onResolveIncomingTransfer(tr, 'decline');
                        } finally {
                          setBusyTransferId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] hover:bg-slate-50 dark:hover:bg-[#1E2330] text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{lang === 'id' ? 'Tolak' : 'Decline'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Bar + Sites Data Table */}
      <section aria-label="Daftar Situs" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#171B24] self-start overflow-x-auto max-w-full">
            {(
              [
                ['all', t.filterAll],
                ['builder', 'Web Builder'],
                ['business', 'Marketplace'],
                ['blog', 'Go-Blog'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onChangeFilter(key)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  serviceFilter === key
                    ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-10 rounded-lg bg-slate-100 dark:bg-[#1A1F2B] animate-pulse"
                />
              ))}
            </div>
          ) : filteredSites.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
                {t.emptyTitle}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {t.emptyDesc}
              </p>
              <button
                type="button"
                onClick={() => onOpenCreate(serviceFilter === 'all' ? undefined : serviceFilter)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{UI_COPY[lang].nav.createSite}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Touch-Friendly Card List */}
              <div className="md:hidden divide-y divide-slate-100 dark:divide-[#1E232E]">
                {filteredSites.map((site) => {
                  const contentSummary =
                    site.service === 'blog'
                      ? `${site.posts.length} artikel`
                      : site.service === 'business'
                        ? `${site.products.length} produk`
                        : `${site.blocks.length} blok`;

                  return (
                    <div key={site.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {site.name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <span>{serviceLabel(site.service)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{contentSummary}</span>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            site.status === 'published'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {site.status === 'published' ? st.published : st.draft}
                        </span>
                      </div>

                      <div className="font-mono text-xs truncate">
                        {site.status === 'published' ? (
                          <a
                            href={`https://${site.hostname}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline max-w-full"
                          >
                            <span className="truncate">https://{site.hostname}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <Link
                            href={`/preview/${encodeURIComponent(site.hostname)}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 hover:underline max-w-full"
                          >
                            <span className="truncate">{site.hostname}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </Link>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onOpenEditor(site)}
                          className="flex-1 min-h-[44px] px-3 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                        >
                          {t.openStudio}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenShortlink(site)}
                          aria-label={`Pendekkan URL imy.li untuk ${site.name}`}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#2A303E] text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer shrink-0"
                        >
                          <Link2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPreviewSite(site)}
                          aria-label={`${t.preview} ${site.name}`}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer shrink-0"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSite(site.id)}
                          aria-label={`Hapus ${site.name}`}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#2A303E] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#232732] text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-[#FAFAFA] dark:bg-[#0F1218]">
                      <th className="py-3 px-4">{t.colSite}</th>
                      <th className="py-3 px-4">{t.colService}</th>
                      <th className="py-3 px-4">{t.colSubdomain}</th>
                      <th className="py-3 px-4">{t.colStatus}</th>
                      <th className="py-3 px-4 text-right">{t.colContent}</th>
                      <th className="py-3 px-4 text-right">{t.colActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E232E] text-xs">
                    {filteredSites.map((site) => {
                      const contentSummary =
                        site.service === 'blog'
                          ? `${site.posts.length} artikel`
                          : site.service === 'business'
                            ? `${site.products.length} produk`
                            : `${site.blocks.length} blok`;

                      return (
                        <tr
                          key={site.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-[#171B24] transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {site.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {site.updatedAt.slice(0, 10)}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {serviceLabel(site.service)}
                          </td>
                          <td className="py-3 px-4">
                            {site.status === 'published' ? (
                              <div className="space-y-0.5">
                                <a
                                  href={`https://${site.hostname}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                                >
                                  <span>https://{site.hostname}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                                <div>
                                  <Link
                                    href={`/preview/${encodeURIComponent(site.hostname)}`}
                                    target="_blank"
                                    className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:underline whitespace-nowrap"
                                  >
                                    {lang === 'id' ? 'Buka Pratinjau Studio' : 'Open Studio Preview'}
                                  </Link>
                                </div>
                              </div>
                            ) : (
                              <Link
                                href={`/preview/${encodeURIComponent(site.hostname)}`}
                                target="_blank"
                                className="inline-flex items-center gap-1 font-mono text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap"
                              >
                                <span>{site.hostname}</span>
                                <span className="text-[10px] opacity-80">
                                  ({lang === 'id' ? 'pratinjau draf' : 'draft preview'})
                                </span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            )}
                            {site.shortUrl && (
                              <div className="mt-0.5">
                                <a
                                  href={site.shortUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                                >
                                  {site.shortUrl.replace(/^https?:\/\//, '')}
                                </a>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`font-medium ${
                                site.status === 'published'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {site.status === 'published' ? st.published : st.draft}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {contentSummary}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenEditor(site)}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {t.openStudio}
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenShortlink(site)}
                                aria-label={`Pendekkan URL imy.li untuk ${site.name}`}
                                title={lang === 'id' ? 'Buat tautan pendek imy.li' : 'Create imy.li shortlink'}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                              >
                                <Link2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onPreviewSite(site)}
                                aria-label={`${t.preview} ${site.name}`}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSite(site.id)}
                                aria-label={`Hapus ${site.name}`}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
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
      </section>
    </div>
  );
}
