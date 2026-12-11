'use client';

import Image from 'next/image';
import {
  Activity,
  Clock,
  Download,
  ExternalLink,
  FileCode2,
  FolderOpen,
  Globe,
  History,
  Layers,
  Moon,
  PenLine,
  Plus,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Store,
  Sun,
  Trash2,
} from 'lucide-react';
import { resolveVzAccountPortalUrl } from '@/lib/auth0Helpers';
import { UI_COPY } from '@/lib/i18n';
import { getPortalBrandMeta } from '@/lib/serviceBrand';
import type {
  ActiveWorkspaceView,
  Language,
  PortalHost,
  ServiceType,
  ThemeMode,
} from '@/lib/types';

interface SidebarProps {
  lang: Language;
  theme?: ThemeMode;
  activeHost: PortalHost;
  activeView: ActiveWorkspaceView;
  serviceFilter: ServiceType | 'all';
  counts: {
    all: number;
    builder: number;
    business: number;
    blog: number;
    scheduledJobs: number;
    auditLogs: number;
    mediaAssets: number;
    trashedItems: number;
    abuseReports: number;
  };
  isOwner: boolean;
  desktopHidden?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectHub: (filter: ServiceType | 'all') => void;
  onSelectView: (view: ActiveWorkspaceView) => void;
  onOpenCreateSite: (presetService?: ServiceType) => void;
  onOpenAuth: () => void;
  onToggleLang?: () => void;
  onToggleTheme?: () => void;
  isPwaInstalled?: boolean;
  onOpenInstallPwa?: () => void;
}

export function Sidebar({
  lang,
  theme = 'light',
  activeHost,
  activeView,
  serviceFilter,
  counts,
  isOwner,
  desktopHidden = false,
  mobileOpen,
  onCloseMobile,
  onSelectHub,
  onSelectView,
  onOpenCreateSite,
  onOpenAuth,
  onToggleLang,
  onToggleTheme,
  isPwaInstalled = false,
  onOpenInstallPwa,
}: SidebarProps) {
  const t = UI_COPY[lang].nav;

  const brandMeta = getPortalBrandMeta(activeHost);
  const brandName = brandMeta.brandName;

  const navItemClass = (active: boolean) =>
    `w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
      active
        ? 'bg-blue-600/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] hover:text-slate-900 dark:hover:text-white'
    }`;

  const content = (
    <div className="h-full flex flex-col bg-white dark:bg-[#13161C] border-r border-slate-200 dark:border-[#232732]">
      {/* Brand Lockup */}
      <div className="p-4 border-b border-slate-200 dark:border-[#232732]">
        <button
          type="button"
          onClick={() => {
            onSelectHub('all');
            onCloseMobile();
          }}
          className="w-full flex items-center gap-3 text-left cursor-pointer"
        >
          <Image
            src={brandMeta.logoPath}
            alt={brandMeta.brandName}
            width={36}
            height={36}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover shrink-0 ring-1 ring-black/5 dark:ring-white/10"
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              {brandName}
            </div>
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {activeHost}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            onOpenCreateSite(
              serviceFilter === 'all' ? undefined : serviceFilter
            );
            onCloseMobile();
          }}
          className="mt-4 w-full py-2 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-[#1E2432] dark:hover:bg-[#272F40] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.createSite}</span>
        </button>
      </div>

      {/* Navigation Sections */}
      <nav
        aria-label="VZ Builder workspace navigation"
        className="flex-1 overflow-y-auto p-3 space-y-5"
      >
        <div>
          <p className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            {t.workspace}
          </p>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectHub('all');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'hub' && serviceFilter === 'all')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Layers className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.hubAll}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {counts.all}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectHub('builder');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'hub' && serviceFilter === 'builder')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Globe className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.serviceBuilder}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {counts.builder}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectHub('business');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'hub' && serviceFilter === 'business')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Store className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.serviceBusiness}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {counts.business}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectHub('blog');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'hub' && serviceFilter === 'blog')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <PenLine className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.serviceBlog}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {counts.blog}
              </span>
            </button>
          </div>
        </div>

        <div>
          <p className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            {t.automation}
          </p>
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectView('assets');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'assets')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <FolderOpen className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.assets}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {counts.mediaAssets}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView('autopost');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'autopost')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Clock className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.autopost}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {counts.scheduledJobs}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView('audit');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'audit')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <History className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.auditLog}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {counts.auditLogs}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView('trash');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'trash')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Trash2 className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.trash}</span>
              </span>
              {counts.trashedItems > 0 && (
                <span className="font-mono text-[11px] tabular-nums px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-red-300">
                  {counts.trashedItems}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView('health');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'health')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Activity className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.health}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView('legal');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'legal')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Scale className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.legal}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSelectView('changelog');
                onCloseMobile();
              }}
              className={navItemClass(activeView === 'changelog')}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <FileCode2 className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.changelog}</span>
              </span>
            </button>
          </div>
        </div>

        {isOwner && (
          <div>
            <p className="px-3 mb-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              {t.ownerSection}
            </p>
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  onSelectView('moderation');
                  onCloseMobile();
                }}
                className={navItemClass(activeView === 'moderation')}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span className="truncate">{t.moderation}</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums opacity-75">
                  {counts.abuseReports}
                </span>
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* Bottom Ecosystem Links & Mobile Quick Toggles */}
      <div className="p-3 border-t border-slate-200 dark:border-[#232732] space-y-1.5">
        {(onToggleLang || onToggleTheme) && (
          <div className="lg:hidden grid grid-cols-2 gap-1.5 pb-1">
            {onToggleLang && (
              <button
                type="button"
                onClick={onToggleLang}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] cursor-pointer"
              >
                {lang === 'id' ? 'Bahasa: ID' : 'Lang: EN'}
              </button>
            )}
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
                <span>
                  {theme === 'dark'
                    ? UI_COPY[lang].topBar.themeLight
                    : UI_COPY[lang].topBar.themeDark}
                </span>
              </button>
            )}
          </div>
        )}
        {!isPwaInstalled && onOpenInstallPwa ? (
          <button
            type="button"
            onClick={() => {
              onOpenInstallPwa();
              onCloseMobile();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {lang === 'id' ? 'Install Aplikasi (PWA)' : 'Install App (PWA)'}
              </span>
            </span>
            <Smartphone className="w-3.5 h-3.5 opacity-75 shrink-0" />
          </button>
        ) : isPwaInstalled ? (
          <div className="px-3 py-1.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>PWA Standalone Active</span>
          </div>
        ) : null}
        <a
          href="https://vz.gay"
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] transition-colors"
        >
          <span>{t.portalVz}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
        <a
          href={resolveVzAccountPortalUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors"
        >
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{lang === 'id' ? 'Akun VZ' : 'VZ Account'}</span>
          </span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
        <button
          type="button"
          onClick={() => {
            onOpenAuth();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          <span>{t.ssoAccount}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {!desktopHidden && (
        <aside className="hidden lg:block w-[260px] shrink-0 h-screen sticky top-0">
          {content}
        </aside>
      )}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[270px] h-full">{content}</div>
          <button
            type="button"
            aria-label="Tutup navigasi"
            onClick={onCloseMobile}
            className="flex-1 bg-black/40 cursor-pointer"
          />
        </div>
      )}
    </>
  );
}
