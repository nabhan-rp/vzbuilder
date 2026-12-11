'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Eye,
  Globe,
  History,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Redo2,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Store,
  Sun,
  Undo2,
} from 'lucide-react';
import { UI_COPY } from '@/lib/i18n';
import { resolveDraftButtonState } from '@/lib/pwaManifest';
import { PORTAL_BRANDS } from '@/lib/serviceBrand';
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
  savingDraft?: boolean;
  user: AuthSessionUser;
  editorSidebarCollapsed?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  currentVersionNumber?: number;
  onUndo?: () => void;
  onRedo?: () => void;
  onOpenVersionHistory?: () => void;
  onToggleEditorSidebar?: () => void;
  onOpenMobileMenu: () => void;
  onChangeHost: (host: PortalHost) => void;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onOpenAuth: () => void;
  onBackToHub: () => void;
  onSaveDraftActiveSite: () => void;
  onPublishActiveSite: () => void;
  onPreviewActiveSite: () => void;
  isPwaInstalled?: boolean;
  onOpenInstallPwa?: () => void;
}

const PORTAL_MENU_ITEMS: Array<{
  host: PortalHost;
  name: string;
  tagline: string;
  wildcards: string;
  Icon: typeof Globe;
}> = [
  {
    host: 'builder.vz.gay',
    name: PORTAL_BRANDS['builder.vz.gay'].brandName,
    tagline: PORTAL_BRANDS['builder.vz.gay'].tagline,
    wildcards: PORTAL_BRANDS['builder.vz.gay'].wildcardSummary,
    Icon: Globe,
  },
  {
    host: 'business.vz.gay',
    name: PORTAL_BRANDS['business.vz.gay'].brandName,
    tagline: PORTAL_BRANDS['business.vz.gay'].tagline,
    wildcards: PORTAL_BRANDS['business.vz.gay'].wildcardSummary,
    Icon: Store,
  },
  {
    host: 'go-blog.vz.gay',
    name: PORTAL_BRANDS['go-blog.vz.gay'].brandName,
    tagline: PORTAL_BRANDS['go-blog.vz.gay'].tagline,
    wildcards: PORTAL_BRANDS['go-blog.vz.gay'].wildcardSummary,
    Icon: PenLine,
  },
];

export function TopBar({
  lang,
  theme,
  activeHost,
  activeView,
  activeSite,
  savingSite,
  savingDraft = false,
  user,
  editorSidebarCollapsed = false,
  canUndo = false,
  canRedo = false,
  currentVersionNumber = 1,
  onUndo,
  onRedo,
  onOpenVersionHistory,
  onToggleEditorSidebar,
  onOpenMobileMenu,
  onChangeHost,
  onToggleLang,
  onToggleTheme,
  onOpenAuth,
  onBackToHub,
  onSaveDraftActiveSite,
  onPublishActiveSite,
  onPreviewActiveSite,
  isPwaInstalled = false,
  onOpenInstallPwa,
}: TopBarProps) {
  const t = UI_COPY[lang].topBar;
  const draftBtn = resolveDraftButtonState(activeSite?.status, savingDraft, lang);
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const viewLabel =
    activeView === 'editor' && activeSite
      ? activeSite.hostname
      : activeView === 'assets'
        ? UI_COPY[lang].nav.assets
        : activeView === 'autopost'
          ? UI_COPY[lang].nav.autopost
          : activeView === 'audit'
            ? UI_COPY[lang].nav.auditLog
            : activeView === 'trash'
              ? UI_COPY[lang].nav.trash
              : activeView === 'health'
                ? UI_COPY[lang].nav.health
                : activeView === 'legal'
                  ? UI_COPY[lang].nav.legal
                  : activeView === 'changelog'
                    ? UI_COPY[lang].nav.changelog
                    : activeView === 'moderation'
                      ? UI_COPY[lang].nav.moderation
                      : UI_COPY[lang].nav.hubAll;

  const isEditorView = activeView === 'editor' && Boolean(activeSite);

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] px-2 sm:px-4 flex items-center justify-between gap-2 sm:gap-4 max-w-full overflow-x-clip">
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 lg:min-w-0 lg:shrink relative z-20 bg-white dark:bg-[#13161C]">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] cursor-pointer shrink-0"
        >
          <Menu className="w-4 h-4" />
        </button>

        {activeView === 'editor' ? (
          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleEditorSidebar && (
              <button
                type="button"
                onClick={onToggleEditorSidebar}
                aria-label={
                  editorSidebarCollapsed
                    ? lang === 'id'
                      ? 'Tampilkan menu utama'
                      : 'Show main menu'
                    : lang === 'id'
                      ? 'Sembunyikan menu utama'
                      : 'Hide main menu'
                }
                aria-pressed={editorSidebarCollapsed}
                title={
                  editorSidebarCollapsed
                    ? lang === 'id'
                      ? 'Tampilkan menu utama (Ctrl+\\)'
                      : 'Show main menu (Ctrl+\\)'
                    : lang === 'id'
                      ? 'Sembunyikan menu utama (Ctrl+\\)'
                      : 'Hide main menu (Ctrl+\\)'
                }
                className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] cursor-pointer shrink-0 transition-colors"
              >
                {editorSidebarCollapsed ? (
                  <PanelLeftOpen className="w-4 h-4" />
                ) : (
                  <PanelLeftClose className="w-4 h-4" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHub}
              aria-label={t.backToHub}
              title={t.backToHub}
              data-testid="topbar-back-to-hub"
              className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto px-0 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-slate-50 dark:bg-[#1A1F2B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232938] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              <span className="hidden md:inline">{t.backToHub}</span>
              <span className="hidden sm:inline md:hidden">Hub</span>
            </button>
          </div>
        ) : (
          <div ref={dropdownRef} className="relative min-w-0">
            <button
              type="button"
              aria-label={t.hostSwitchAria}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-500 text-xs font-mono text-slate-800 dark:text-slate-100 whitespace-nowrap max-w-[160px] sm:max-w-none cursor-pointer"
            >
              <span className="truncate">{activeHost}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-500 shrink-0 transition-transform ${
                  menuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label={t.hostSwitchAria}
                className="fixed sm:absolute left-3 right-3 sm:left-0 sm:right-auto top-14 sm:top-auto sm:mt-2 sm:w-[360px] max-w-[calc(100vw-1.5rem)] max-h-[75vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] shadow-lg p-1.5 z-50"
              >
                <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Pindah ke Portal Subdomain Khusus'
                    : 'Switch Dedicated Portal Subdomain'}
                </div>
                {PORTAL_MENU_ITEMS.map(({ host, name, tagline, wildcards, Icon }) => {
                  const isCurrent = activeHost === host;
                  return (
                    <div
                      key={host}
                      className={`flex items-center gap-1 rounded-lg transition-colors ${
                        isCurrent
                          ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300'
                          : 'hover:bg-slate-100 dark:hover:bg-[#1A1F2B] text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onChangeHost(host);
                        }}
                        className="flex-1 flex items-start gap-2.5 px-2.5 py-2 text-left min-w-0 cursor-pointer"
                      >
                        <Icon className="w-4 h-4 mt-0.5 shrink-0 opacity-80" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold truncate">{name}</span>
                            {isCurrent && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </div>
                          <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                            {tagline}
                          </div>
                          <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400 truncate">
                            https://{host} <span className="text-slate-400">· {wildcards}</span>
                          </div>
                        </div>
                      </button>
                      <a
                        href={`https://${host}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Buka https://${host} di tab baru`}
                        aria-label={`Buka https://${host}`}
                        className="p-2 mr-1 rounded-md text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  );
                })}
                <div className="mt-1 pt-1 border-t border-slate-200 dark:border-[#232732] px-2.5 py-1.5 flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="whitespace-nowrap shrink-0">
                    {lang === 'id' ? 'Layanan VZ Lainnya' : 'More VZ Services'}
                  </span>
                  <div className="flex items-center gap-2.5 font-mono shrink-0">
                    <a
                      href="https://myaccount.vz.gay"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      myaccount.vz.gay
                    </a>
                    <a
                      href="https://mail.vz.gay"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      mail.vz.gay
                    </a>
                    <a
                      href="https://links.vz.gay"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      links.vz.gay
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <span className="text-slate-300 dark:text-slate-600 hidden xl:inline" aria-hidden="true">
          /
        </span>
        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate hidden xl:inline max-w-[180px] font-mono">
          {viewLabel}
        </span>
      </div>

      <div className="flex items-center justify-end gap-1 sm:gap-2 min-w-0 shrink-0 relative z-10">
        {isEditorView ? (
          <>
            {onUndo && onRedo && (
              <div
                className="inline-flex items-center rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] overflow-hidden shrink-0"
                role="group"
                data-testid="topbar-undo-redo-group"
                aria-label={lang === 'id' ? 'Urungkan & Ulangi' : 'Undo & Redo'}
              >
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={onUndo}
                  aria-label={lang === 'id' ? 'Urungkan (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
                  title={lang === 'id' ? 'Urungkan (Ctrl+Z)' : 'Undo (Ctrl+Z)'}
                  className="inline-flex items-center justify-center w-8 h-8 sm:w-auto sm:h-auto sm:px-2 sm:py-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!canRedo}
                  onClick={onRedo}
                  aria-label={lang === 'id' ? 'Ulangi (Ctrl+Y)' : 'Redo (Ctrl+Y)'}
                  title={lang === 'id' ? 'Ulangi (Ctrl+Y)' : 'Redo (Ctrl+Y)'}
                  className="inline-flex items-center justify-center w-8 h-8 sm:w-auto sm:h-auto sm:px-2 sm:py-1.5 border-l border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {onOpenVersionHistory && (
              <button
                type="button"
                onClick={onOpenVersionHistory}
                aria-label={lang === 'id' ? 'Riwayat Versi CoW' : 'CoW Version History'}
                title={lang === 'id' ? 'Buka Riwayat Versi CoW & Pemulihan' : 'Open CoW Version History & Restore'}
                className="hidden sm:inline-flex items-center justify-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <History className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="hidden xl:inline">
                  {lang === 'id' ? 'Riwayat' : 'History'}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  v{currentVersionNumber}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onPreviewActiveSite}
              aria-label={t.previewSite}
              title={t.previewSite}
              className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-2.5 lg:px-3 sm:py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eye className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden lg:inline">{t.previewSite}</span>
            </button>
            <button
              type="button"
              disabled={savingSite || savingDraft}
              onClick={onSaveDraftActiveSite}
              aria-label={draftBtn.label}
              title={draftBtn.title}
              data-testid="topbar-draft-button"
              data-draft-mode={draftBtn.mode}
              className={`inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-2.5 lg:px-3 sm:py-1.5 rounded-lg border disabled:opacity-60 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                draftBtn.mode === 'switch_to_draft'
                  ? 'border-orange-300 dark:border-orange-700/80 bg-orange-50 dark:bg-orange-950/35 hover:bg-orange-100 dark:hover:bg-orange-950/55 text-orange-800 dark:text-orange-300'
                  : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 text-amber-800 dark:text-amber-300'
              }`}
            >
              {draftBtn.mode === 'switch_to_draft' ? (
                <RotateCcw className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              ) : (
                <Save className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
              )}
              <span className="hidden md:inline">{draftBtn.label}</span>
              <span className="hidden sm:inline md:hidden">{draftBtn.shortLabel}</span>
            </button>
            <button
              type="button"
              disabled={savingSite || savingDraft}
              onClick={onPublishActiveSite}
              className="inline-flex items-center justify-center gap-1.5 h-9 sm:h-auto px-2.5 sm:px-3.5 sm:py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="sm:hidden">
                {savingSite ? '...' : lang === 'id' ? 'Terbit' : 'Publish'}
              </span>
              <span className="hidden sm:inline">
                {savingSite ? t.publishing : t.publish}
              </span>
            </button>
          </>
        ) : null}

        {!isPwaInstalled && onOpenInstallPwa && (
          <button
            type="button"
            onClick={onOpenInstallPwa}
            aria-label={t.installApp}
            title={
              lang === 'id'
                ? 'Install aplikasi PWA di Android, iOS, macOS, Windows, atau Linux'
                : 'Install PWA app on Android, iOS, macOS, Windows, or Linux'
            }
            data-testid="topbar-pwa-install"
            className={`${
              isEditorView ? 'hidden 2xl:inline-flex' : 'inline-flex'
            } items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800/70 bg-blue-50/80 dark:bg-blue-950/35 hover:bg-blue-100 dark:hover:bg-blue-950/55 text-xs font-semibold text-blue-700 dark:text-blue-300 whitespace-nowrap shrink-0 cursor-pointer transition-colors`}
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.installApp}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleLang}
          aria-label="Toggle language"
          className={`${
            isEditorView ? 'hidden sm:inline-flex' : 'inline-flex'
          } items-center justify-center px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-mono font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer`}
        >
          {lang.toUpperCase()}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
          className={`${
            isEditorView ? 'hidden sm:inline-flex' : 'inline-flex'
          } items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] cursor-pointer shrink-0`}
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={onOpenAuth}
          aria-label={user.isAuthenticated ? user.email || user.name : t.signIn}
          className={`${
            isEditorView ? 'hidden sm:inline-flex' : 'inline-flex'
          } items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer`}
        >
          {user.isAuthenticated && user.picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={user.picture}
              alt={user.name || 'Account'}
              referrerPolicy="no-referrer"
              className="w-4 h-4 rounded-full object-cover shrink-0"
            />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          )}
          <span className="hidden md:inline max-w-[140px] truncate">
            {user.isAuthenticated ? user.email || user.name : t.signIn}
          </span>
        </button>
      </div>
    </header>
  );
}
