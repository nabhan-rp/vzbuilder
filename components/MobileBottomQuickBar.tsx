'use client';

import {
  Clock,
  Code2,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Layers,
  LayoutTemplate,
  Menu,
  Plus,
  Settings,
  ShoppingBag,
} from 'lucide-react';
import type {
  ActiveWorkspaceView,
  Language,
  SiteProject,
} from '@/lib/types';

export type QuickBarStudioTab =
  | 'canvas'
  | 'templates'
  | 'seo'
  | 'code'
  | 'media'
  | 'posts'
  | 'products'
  | 'addons'
  | 'analytics'
  | 'ads'
  | 'settings';

interface MobileBottomQuickBarProps {
  lang: Language;
  activeView: ActiveWorkspaceView;
  activeSite: SiteProject | null;
  activeStudioTab: QuickBarStudioTab;
  isPwaInstalled: boolean;
  onSelectHub: () => void;
  onSelectAssets: () => void;
  onSelectAutoPost: () => void;
  onOpenCreateSite: () => void;
  onOpenInstallPwa: () => void;
  onOpenMobileMenu: () => void;
  onSelectStudioTab: (tab: QuickBarStudioTab) => void;
  onPreviewActiveSite: () => void;
}

export function MobileBottomQuickBar({
  lang,
  activeView,
  activeSite,
  activeStudioTab,
  isPwaInstalled,
  onSelectHub,
  onSelectAssets,
  onSelectAutoPost,
  onOpenCreateSite,
  onOpenInstallPwa,
  onOpenMobileMenu,
  onSelectStudioTab,
  onPreviewActiveSite,
}: MobileBottomQuickBarProps) {
  const isEditorMode = activeView === 'editor' && Boolean(activeSite);

  const contentTab: QuickBarStudioTab =
    activeSite?.service === 'blog'
      ? 'posts'
      : activeSite?.service === 'business'
        ? 'products'
        : 'media';

  const contentLabel =
    activeSite?.service === 'blog'
      ? lang === 'id'
        ? 'Artikel'
        : 'Posts'
      : activeSite?.service === 'business'
        ? lang === 'id'
          ? 'Produk'
          : 'Products'
        : lang === 'id'
          ? 'Media'
          : 'Media';

  const ContentIcon =
    activeSite?.service === 'blog'
      ? FileText
      : activeSite?.service === 'business'
        ? ShoppingBag
        : FolderOpen;

  const itemClass = (active: boolean) =>
    `flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 px-1 py-1.5 rounded-lg text-[10px] font-semibold transition-colors cursor-pointer touch-manipulation ${
      active
        ? 'text-blue-600 dark:text-blue-400 bg-blue-50/90 dark:bg-blue-950/40'
        : 'text-slate-600 dark:text-slate-400 active:bg-slate-100 dark:active:bg-[#1A1F2B]'
    }`;

  return (
    <nav
      aria-label={
        isEditorMode
          ? lang === 'id'
            ? 'Navigasi cepat editor mobile'
            : 'Mobile editor quick navigation'
          : lang === 'id'
            ? 'Navigasi cepat portal mobile'
            : 'Mobile workspace quick navigation'
      }
      data-testid="mobile-bottom-quick-bar"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200 dark:border-[#232732] bg-white/95 dark:bg-[#11131C]/95 backdrop-blur-md px-1.5 pt-1 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.08)]"
    >
      {isEditorMode ? (
        <div className="flex items-center justify-between gap-0.5">
          <button
            type="button"
            onClick={() => onSelectStudioTab('canvas')}
            aria-current={activeStudioTab === 'canvas' ? 'page' : undefined}
            className={itemClass(activeStudioTab === 'canvas')}
          >
            <LayoutTemplate className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">Visual</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStudioTab('code')}
            aria-current={activeStudioTab === 'code' ? 'page' : undefined}
            className={itemClass(activeStudioTab === 'code')}
          >
            <Code2 className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">{lang === 'id' ? 'Kode' : 'Code'}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStudioTab(contentTab)}
            aria-current={activeStudioTab === contentTab ? 'page' : undefined}
            className={itemClass(activeStudioTab === contentTab)}
          >
            <ContentIcon className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">{contentLabel}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectStudioTab('settings')}
            aria-current={activeStudioTab === 'settings' ? 'page' : undefined}
            className={itemClass(activeStudioTab === 'settings')}
          >
            <Settings className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">Domain</span>
          </button>

          <button
            type="button"
            onClick={onPreviewActiveSite}
            className={itemClass(false)}
          >
            <Eye className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">{lang === 'id' ? 'Pratinjau' : 'Preview'}</span>
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-0.5">
          <button
            type="button"
            onClick={onSelectHub}
            aria-current={activeView === 'hub' ? 'page' : undefined}
            className={itemClass(activeView === 'hub')}
          >
            <Layers className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">{lang === 'id' ? 'Situs' : 'Sites'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCreateSite}
            className={itemClass(false)}
          >
            <Plus className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">{lang === 'id' ? 'Buat' : 'New'}</span>
          </button>

          <button
            type="button"
            onClick={onSelectAssets}
            aria-current={activeView === 'assets' ? 'page' : undefined}
            className={itemClass(activeView === 'assets')}
          >
            <FolderOpen className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">{lang === 'id' ? 'Aset' : 'Assets'}</span>
          </button>

          <button
            type="button"
            onClick={onSelectAutoPost}
            aria-current={activeView === 'autopost' ? 'page' : undefined}
            className={itemClass(activeView === 'autopost')}
          >
            <Clock className="w-[18px] h-[18px]" />
            <span className="truncate max-w-full">AutoPost</span>
          </button>

          {!isPwaInstalled ? (
            <button
              type="button"
              onClick={onOpenInstallPwa}
              className={itemClass(false)}
            >
              <Download className="w-[18px] h-[18px]" />
              <span className="truncate max-w-full">Install</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className={itemClass(false)}
            >
              <Menu className="w-[18px] h-[18px]" />
              <span className="truncate max-w-full">Menu</span>
            </button>
          )}
        </div>
      )}
    </nav>
  );
}
