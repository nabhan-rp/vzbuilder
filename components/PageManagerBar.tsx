'use client';

import { useState } from 'react';
import {
  Check,
  Copy,
  FilePlus2,
  Home,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  createNewSiteSubPage,
  ensureUniquePageSlug,
  sanitizePageSlug,
} from '@/lib/sitePagesEngine';
import type {
  Language,
  NavMenuIconName,
  SiteProject,
  SiteSubPage,
} from '@/lib/types';
import { NavMenuIcon } from './SiteNavigationAndConverterBlocks';

const ICON_OPTIONS: Array<{ value: NavMenuIconName; label: string }> = [
  { value: 'file', label: 'Halaman' },
  { value: 'wand', label: 'Converter / Alat' },
  { value: 'grid', label: 'Layanan / Grid' },
  { value: 'layers', label: 'Produk / Paket' },
  { value: 'mail', label: 'Kontak' },
  { value: 'compass', label: 'Jelajah' },
  { value: 'book', label: 'Panduan' },
  { value: 'sparkles', label: 'Fitur' },
  { value: 'globe', label: 'Global' },
  { value: 'bag', label: 'Toko' },
];

export function PageManagerBar({
  lang,
  site,
  activePageId,
  onSelectPageId,
  onChangePages,
  onNotify,
  readOnly = false,
}: {
  lang: Language;
  site: SiteProject;
  activePageId: 'home' | string;
  onSelectPageId: (pageId: 'home' | string) => void;
  onChangePages: (nextPages: SiteSubPage[]) => void;
  onNotify: (message: string) => void;
  readOnly?: boolean;
}) {
  const pages = site.pages ?? [];
  const activePage =
    activePageId === 'home' ? null : pages.find((p) => p.id === activePageId) ?? null;

  const [showCreator, setShowCreator] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPreset, setNewPreset] = useState<'standard' | 'about' | 'contact' | 'converter' | 'blank'>('standard');

  const handleCreatePage = () => {
    if (readOnly) return;
    const cleanTitle = newTitle.trim() || 'Halaman Baru';
    const created = createNewSiteSubPage({
      title: cleanTitle,
      slug: newSlug.trim() || cleanTitle,
      description: newDesc.trim(),
      preset: newPreset === 'standard' ? undefined : newPreset,
      hostname: site.hostname,
      existingPages: pages,
    });
    const nextPages = [...pages, created];
    onChangePages(nextPages);
    onSelectPageId(created.id);
    setNewTitle('');
    setNewSlug('');
    setNewDesc('');
    setNewPreset('standard');
    setShowCreator(false);
    onNotify(`Halaman /${created.slug} dibuat dan otomatis sinkron ke Virtual File Tree.`);
  };

  const updateActivePage = (patch: Partial<SiteSubPage>) => {
    if (!activePage || readOnly) return;
    const nextPages = pages.map((p) =>
      p.id === activePage.id
        ? { ...p, ...patch, updatedAt: new Date().toISOString() }
        : p
    );
    onChangePages(nextPages);
  };

  const handleDuplicateActivePage = () => {
    if (!activePage || readOnly) return;
    const dupSlug = ensureUniquePageSlug(`${activePage.slug}-salinan`, pages);
    const stamp = Date.now().toString(36);
    const cloned: SiteSubPage = {
      ...activePage,
      id: `page_${stamp}`,
      slug: dupSlug,
      title: `${activePage.title} (Salinan)`,
      blocks: activePage.blocks.map((blk, i) => ({
        ...blk,
        id: `blk_${stamp}_${i}`,
      })),
      updatedAt: new Date().toISOString(),
    };
    onChangePages([...pages, cloned]);
    onSelectPageId(cloned.id);
    setShowSettings(false);
    onNotify(`Halaman /${cloned.slug} berhasil diduplikasi.`);
  };

  const handleDeleteActivePage = () => {
    if (!activePage || readOnly) return;
    const nextPages = pages.filter((p) => p.id !== activePage.id);
    onChangePages(nextPages);
    onSelectPageId('home');
    setShowSettings(false);
    onNotify(`Halaman /${activePage.slug} dihapus.`);
  };

  return (
    <div className="border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#11141B] px-3 sm:px-4 py-2 shrink-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Page Switcher Tabs */}
        <div
          role="tablist"
          aria-label="Manajer Halaman Multi-Slug"
          className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activePageId === 'home'}
            onClick={() => {
              onSelectPageId('home');
              setShowSettings(false);
            }}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              activePageId === 'home'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-[#191D27] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#232836]'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>Beranda</span>
            <span className="font-mono text-[10px] opacity-75">/</span>
          </button>

          {pages.map((page) => {
            const isSelected = activePageId === page.id;
            return (
              <button
                key={page.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectPageId(page.id);
                  setShowCreator(false);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-[#191D27] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#232836]'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    page.status === 'published' ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <NavMenuIcon name={page.iconName} className="w-3.5 h-3.5 shrink-0 opacity-85" />
                <span className="max-w-[110px] truncate">{page.title}</span>
                <span className="font-mono text-[10px] opacity-75">/{page.slug}</span>
              </button>
            );
          })}
        </div>

        {/* Actions: Page Settings & Create New /$page */}
        <div className="flex items-center gap-1.5 shrink-0">
          {activePage && !readOnly && (
            <button
              type="button"
              onClick={() => {
                setShowCreator(false);
                setShowSettings((v) => !v);
              }}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                showSettings
                  ? 'border-blue-600 bg-blue-600/10 text-blue-600 dark:text-blue-400'
                  : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:border-blue-500'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{lang === 'id' ? 'Atur /$page' : 'Page Settings'}</span>
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              data-testid="open-create-page-btn"
              onClick={() => {
                setShowSettings(false);
                setShowCreator((v) => !v);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>{lang === 'id' ? '+ Halaman /$page' : '+ New /$page'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Creator Form */}
      {showCreator && !readOnly && (
        <div
          data-testid="create-subpage-panel"
          className="p-3 rounded-xl border border-blue-500/35 bg-blue-50/50 dark:bg-blue-950/20 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Buat Halaman Multi-Slug Baru (/$page)'
                : 'Create New Multi-Slug Page (/$page)'}
            </span>
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => {
                setNewTitle(e.target.value);
                if (!newSlug) {
                  // preview auto-slug in placeholder
                }
              }}
              placeholder="Judul (mis. PNG ke WebP / Tentang)"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] px-2">
              <span className="font-mono text-xs text-slate-400">/</span>
              <input
                type="text"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder={sanitizePageSlug(newTitle || 'tentang-kami')}
                className="w-full py-1.5 pl-1 bg-transparent font-mono text-xs text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <select
              value={newPreset}
              onChange={(e) =>
                setNewPreset(
                  e.target.value as 'standard' | 'about' | 'contact' | 'converter' | 'blank'
                )
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            >
              <option value="standard">Preset: Halaman Standar</option>
              <option value="converter">Preset: VZ Converter &amp; FAQ</option>
              <option value="about">Preset: Profil / Tentang Kami</option>
              <option value="contact">Preset: Kontak &amp; CTA</option>
              <option value="blank">Preset: Kanvas Kosong (0 Blok)</option>
            </select>
            <button
              type="button"
              data-testid="confirm-create-page-btn"
              onClick={handleCreatePage}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Buat Halaman</span>
            </button>
          </div>
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Deskripsi SEO singkat halaman ini (opsional, tampil di Google & sosial media)"
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
          />
        </div>
      )}

      {/* Active Sub-Page Settings Drawer */}
      {showSettings && activePage && !readOnly && (
        <div className="p-3 rounded-xl border border-slate-200 dark:border-[#2A303E] bg-slate-50 dark:bg-[#151923] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Pengaturan Halaman <span className="font-mono text-blue-600 dark:text-blue-400">/{activePage.slug}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleDuplicateActivePage}
                className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>Duplikasi</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteActivePage}
                className="px-2 py-1 rounded-md border border-red-200 dark:border-red-900/50 text-[11px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Hapus</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={activePage.title}
              onChange={(e) => updateActivePage({ title: e.target.value })}
              placeholder="Judul Halaman"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
            <div className="flex items-center rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] px-2">
              <span className="font-mono text-xs text-slate-400">/</span>
              <input
                type="text"
                value={activePage.slug}
                onBlur={(e) =>
                  updateActivePage({
                    slug: ensureUniquePageSlug(e.target.value, pages, activePage.id),
                  })
                }
                onChange={(e) =>
                  updateActivePage({
                    slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                  })
                }
                className="w-full py-1.5 pl-1 bg-transparent font-mono text-xs text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
            <select
              value={activePage.status}
              onChange={(e) =>
                updateActivePage({ status: e.target.value === 'draft' ? 'draft' : 'published' })
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            >
              <option value="published">Status: Terbit (Published)</option>
              <option value="draft">Status: Draf (Tersembunyi)</option>
            </select>
            <select
              value={activePage.iconName ?? 'file'}
              onChange={(e) => updateActivePage({ iconName: e.target.value as NavMenuIconName })}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            >
              {ICON_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  Ikon: {opt.label}
                </option>
              ))}
            </select>
          </div>

          <input
            type="text"
            value={activePage.description ?? ''}
            onChange={(e) => updateActivePage({ description: e.target.value })}
            placeholder="Meta Description SEO halaman..."
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
          />

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={activePage.showInHeader !== false}
                onChange={(e) => updateActivePage({ showInHeader: e.target.checked })}
              />
              <span>Tampil otomatis di Header</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={activePage.showInFooter !== false}
                onChange={(e) => updateActivePage({ showInFooter: e.target.checked })}
              />
              <span>Tampil di Footer</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(activePage.showInMobileBar)}
                onChange={(e) => updateActivePage({ showInMobileBar: e.target.checked })}
              />
              <span>Sematkan di Mobile Bottom Deck</span>
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
