'use client';

import {
  ArrowLeft,
  Eye,
  Menu,
  Moon,
  Send,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { PORTAL_HOSTS } from '@/lib/domainRules';
import { UI_COPY } from '@/lib/i18n';
import type {
  ActiveWorkspaceView,
  AuthSessionUser,
  Language,
  PortalHost,
  SiteProject,
  ThemeMode,
} from '@/lib/types';

interface TopBarProps {
  lang: Language;
  theme: ThemeMode;
  activeHost: PortalHost;
  activeView: ActiveWorkspaceView;
  activeSite: SiteProject | null;
  savingSite: boolean;
  user: AuthSessionUser;
  onOpenMobileMenu: () => void;
  onChangeHost: (host: PortalHost) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onBackToHub: () => void;
  onPublishActiveSite: () => void;
  onPreviewActiveSite: () => void;
}

export function TopBar({
  lang,
  theme,
  activeHost,
  activeView,
  activeSite,
  savingSite,
  user,
  onOpenMobileMenu,
  onChangeHost,
  onToggleLang,
  onToggleTheme,
  onOpenAuth,
  onBackToHub,
  onPublishActiveSite,
  onPreviewActiveSite,
}: TopBarProps) {
  const t = UI_COPY[lang].topBar;

  const viewLabel =
    activeView === 'editor' && activeSite
      ? activeSite.hostname
      : activeView === 'autopost'
        ? UI_COPY[lang].nav.autopost
        : activeView === 'legal'
          ? UI_COPY[lang].nav.legal
          : activeView === 'changelog'
            ? UI_COPY[lang].nav.changelog
            : UI_COPY[lang].nav.hubAll;

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-[#232732] bg-white/95 dark:bg-[#13161C]/95 backdrop-blur-xs px-4 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] cursor-pointer"
        >
          <Menu className="w-4 h-4" />
        </button>

        {activeView === 'editor' ? (
          <button
            type="button"
            onClick={onBackToHub}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{t.backToHub}</span>
          </button>
        ) : (
          <select
            aria-label={t.hostSwitchAria}
            value={activeHost}
            onChange={(e) => onChangeHost(e.target.value as PortalHost)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 cursor-pointer"
          >
            {PORTAL_HOSTS.map((host) => (
              <option key={host} value={host}>
                {host}
              </option>
            ))}
          </select>
        )}

        <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
          /
        </span>
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate hidden sm:inline font-mono">
          {viewLabel}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {activeView === 'editor' && activeSite ? (
          <>
            <button
              type="button"
              onClick={onPreviewActiveSite}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.previewSite}</span>
            </button>
            <button
              type="button"
              disabled={savingSite}
              onClick={onPublishActiveSite}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{savingSite ? t.publishing : t.publish}</span>
            </button>
          </>
        ) : null}

        <button
          type="button"
          onClick={onToggleLang}
          aria-label="Toggle language"
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-mono font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          {lang.toUpperCase()}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
          className="p-2 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] cursor-pointer"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span className="hidden md:inline max-w-[130px] truncate">
            {user.isAuthenticated ? user.email : t.signIn}
          </span>
        </button>
      </div>
    </header>
  );
}
