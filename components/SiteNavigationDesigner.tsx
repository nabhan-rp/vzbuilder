'use client';

import {
  ChevronDown,
  Menu,
  MoreVertical,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_HEADER_CTA,
  DEFAULT_MOBILE_BOTTOM_DECK,
} from '@/lib/sitePagesEngine';
import type {
  AdvancedDesignConfig,
  CustomNavLink,
  FloatingThemeSwitcherPosition,
  HeaderNavStyle,
  Language,
  MobileBottomDeckStyle,
  MobileNavTriggerStyle,
  NavMenuIconName,
  SiteFooterColumn,
  SiteProject,
  ThemeSwitcherDefaultMode,
  ThemeSwitcherUiStyle,
} from '@/lib/types';

const NAV_ICON_CHOICES: Array<{ value: NavMenuIconName; label: string }> = [
  { value: 'home', label: 'Beranda' },
  { value: 'file', label: 'Halaman' },
  { value: 'wand', label: 'Alat/Converter' },
  { value: 'grid', label: 'Layanan' },
  { value: 'book', label: 'Artikel' },
  { value: 'bag', label: 'Toko' },
  { value: 'mail', label: 'Kontak' },
  { value: 'compass', label: 'Jelajah' },
  { value: 'layers', label: 'Fitur' },
  { value: 'globe', label: 'Web' },
];

function makeUniqueDesignerId(prefix: string, existingIds: readonly string[]): string {
  const taken = new Set(existingIds);
  let idx = existingIds.length + 1;
  while (taken.has(`${prefix}_${idx}`)) {
    idx += 1;
  }
  return `${prefix}_${idx}`;
}

export function SiteNavigationDesigner({
  lang,
  site,
  advDesign,
  onUpdateDesign,
}: {
  lang: Language;
  site: SiteProject;
  advDesign: AdvancedDesignConfig;
  onUpdateDesign: (patch: Partial<AdvancedDesignConfig>, msg: string) => void;
}) {
  const pages = site.pages ?? [];
  const headerNavStyle: HeaderNavStyle = advDesign.headerNavStyle ?? 'hybrid_responsive';
  const mobileTriggerStyle: MobileNavTriggerStyle = advDesign.mobileTriggerStyle ?? 'hamburger';
  const headerCta = advDesign.headerCta ?? DEFAULT_HEADER_CTA;
  const mobileDeck = advDesign.mobileBottomDeck ?? DEFAULT_MOBILE_BOTTOM_DECK;
  const footerColumns: SiteFooterColumn[] = advDesign.footerColumns ?? [];

  const updateNavLinks = (nextLinks: CustomNavLink[], msg = 'Menu navigasi diperbarui.') => {
    onUpdateDesign({ customNavLinks: nextLinks }, msg);
  };

  const addTopLevelLink = (label = 'Halaman', href = '/tentang') => {
    if (advDesign.customNavLinks.length >= 10) return;
    updateNavLinks(
      [
        ...advDesign.customNavLinks,
        {
          id: makeUniqueDesignerId(
            'nav',
            advDesign.customNavLinks.map((item) => item.id)
          ),
          label,
          href,
          iconName: 'file',
        },
      ],
      'Tautan menu header ditambahkan.'
    );
  };

  const addChildSubLink = (parentIdx: number) => {
    const next = advDesign.customNavLinks.map((lnk, idx) => {
      if (idx !== parentIdx) return lnk;
      const children = lnk.children ?? [];
      if (children.length >= 8) return lnk;
      return {
        ...lnk,
        children: [
          ...children,
          {
            id: makeUniqueDesignerId(
              'sub',
              children.map((item) => item.id)
            ),
            label: 'Sub-menu',
            href: '#fitur',
            iconName: 'file' as NavMenuIconName,
          },
        ],
      };
    });
    updateNavLinks(next, 'Sub-menu dropdown ditambahkan.');
  };

  const updateFooterColumns = (nextCols: SiteFooterColumn[], msg = 'Kolom footer diperbarui.') => {
    onUpdateDesign({ footerColumns: nextCols }, msg);
  };

  return (
    <div className="space-y-5 pt-3 border-t border-slate-200 dark:border-[#232732]">
      {/* 1. Header Trigger & Menu Style Selector */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Menu className="w-3.5 h-3.5 text-blue-600" />
            <span>{lang === 'id' ? 'Gaya Navigasi Header' : 'Header Navigation Style'}</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['hybrid_responsive', 'Hibrida (Baris + Mobile)'],
                ['inline_dropdown', 'Baris & Dropdown'],
                ['hamburger', 'Hamburger (Garis 3)'],
                ['kebab_dots', 'Kebab (Titik 3)'],
              ] as Array<[HeaderNavStyle, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() =>
                  onUpdateDesign({ headerNavStyle: val }, `Gaya menu diubah ke ${label}.`)
                }
                className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold text-left cursor-pointer transition-colors ${
                  headerNavStyle === val
                    ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-300 hover:border-blue-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2">
          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <MoreVertical className="w-3.5 h-3.5 text-blue-600" />
            <span>{lang === 'id' ? 'Tombol Pemicu Menu Mobile' : 'Mobile Menu Trigger Button'}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['hamburger', 'Garis 3'],
                ['kebab_dots', 'Titik 3'],
                ['both', 'Keduanya'],
              ] as Array<[MobileNavTriggerStyle, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() =>
                  onUpdateDesign({ mobileTriggerStyle: val }, `Pemicu mobile: ${label}.`)
                }
                className={`px-2 py-2 rounded-lg border text-[11px] font-semibold text-center cursor-pointer transition-colors ${
                  mobileTriggerStyle === val
                    ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-300 hover:border-blue-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Optional Header CTA Button */}
          <div className="pt-2 border-t border-slate-200 dark:border-[#232732] space-y-1.5">
            <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={headerCta.enabled}
                onChange={(e) =>
                  onUpdateDesign(
                    { headerCta: { ...headerCta, enabled: e.target.checked } },
                    'Tombol CTA header diperbarui.'
                  )
                }
              />
              <span>Tampilkan Tombol CTA di Header</span>
            </label>
            {headerCta.enabled && (
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={headerCta.label}
                  placeholder="Label Tombol"
                  onChange={(e) =>
                    onUpdateDesign(
                      { headerCta: { ...headerCta, label: e.target.value } },
                      'CTA header diperbarui.'
                    )
                  }
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs"
                />
                <input
                  type="text"
                  value={headerCta.href}
                  placeholder="/kontak atau https://..."
                  onChange={(e) =>
                    onUpdateDesign(
                      { headerCta: { ...headerCta, href: e.target.value } },
                      'URL CTA header diperbarui.'
                    )
                  }
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs"
                />
              </div>
            )}
          </div>

          {/* Independent Header Search Icon Toggle (Subdomain Internal Search) */}
          <div className="pt-2 border-t border-slate-200 dark:border-[#232732]">
            <label className="inline-flex items-start gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(advDesign.showHeaderSearch)}
                onChange={(e) =>
                  onUpdateDesign(
                    { showHeaderSearch: e.target.checked },
                    e.target.checked
                      ? `Ikon pencarian internal (${site.hostname}) diaktifkan di Header.`
                      : 'Ikon pencarian internal di Header dinonaktifkan.'
                  )
                }
                className="mt-0.5"
              />
              <span>
                Tampilkan Ikon Cari di Header Situs (mengindeks halaman, artikel, &amp; produk di{' '}
                <span className="font-mono">{site.hostname}</span>)
              </span>
            </label>
          </div>

          {/* Visitor Theme Switcher (Light / Dark / System) — Header + Floating Corner + Default Mode */}
          <div className="pt-2 border-t border-slate-200 dark:border-[#232732] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                Pengalih Tema Pengunjung (Light / Dark / System)
              </span>
              <select
                value={advDesign.visitorThemeDefaultMode ?? 'site_default'}
                onChange={(e) =>
                  onUpdateDesign(
                    {
                      visitorThemeDefaultMode: e.target.value as ThemeSwitcherDefaultMode,
                    },
                    e.target.value === 'system'
                      ? 'Tema awal pengunjung diatur mengikuti sistem OS (prefers-color-scheme).'
                      : `Tema awal pengunjung diatur mengikuti tema bawaan situs (${site.theme.surfaceMode}).`
                  )
                }
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px] text-slate-800 dark:text-slate-200"
              >
                <option value="site_default">
                  Default Awal: Tema Pemilik ({site.theme.surfaceMode.toUpperCase()})
                </option>
                <option value="system">
                  Default Awal: Ikuti Sistem OS Pengunjung
                </option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="p-2 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-1.5">
                <label className="inline-flex items-start gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(advDesign.showHeaderThemeSwitcher)}
                    onChange={(e) =>
                      onUpdateDesign(
                        { showHeaderThemeSwitcher: e.target.checked },
                        e.target.checked
                          ? `Tombol pengalih tema di Header (${site.hostname}) diaktifkan.`
                          : 'Tombol pengalih tema di Header dinonaktifkan.'
                      )
                    }
                    className="mt-0.5"
                  />
                  <span>Tombol Tema di Header</span>
                </label>
                {advDesign.showHeaderThemeSwitcher && (
                  <select
                    value={advDesign.headerThemeSwitcherStyle ?? 'cycle'}
                    onChange={(e) =>
                      onUpdateDesign(
                        {
                          headerThemeSwitcherStyle: e.target.value as ThemeSwitcherUiStyle,
                        },
                        'Gaya tombol tema Header diperbarui.'
                      )
                    }
                    className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] text-slate-800 dark:text-slate-200"
                  >
                    <option value="cycle">Gaya: Tombol Siklus 1-Klik</option>
                    <option value="segmented">Gaya: Segmented 3-Tombol</option>
                    <option value="dropdown">Gaya: Dropdown Ringkas</option>
                  </select>
                )}
              </div>

              <div className="p-2 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-1.5">
                <label className="inline-flex items-start gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(advDesign.showFloatingThemeSwitcher)}
                    onChange={(e) =>
                      onUpdateDesign(
                        { showFloatingThemeSwitcher: e.target.checked },
                        e.target.checked
                          ? `Tombol pengalih tema mengambang di pojok layar (${site.hostname}) diaktifkan.`
                          : 'Tombol pengalih tema mengambang dinonaktifkan.'
                      )
                    }
                    className="mt-0.5"
                  />
                  <span>Tombol Mengambang di Pojok Layar</span>
                </label>
                {advDesign.showFloatingThemeSwitcher && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={advDesign.floatingThemeSwitcherPosition ?? 'bottom_right'}
                      onChange={(e) =>
                        onUpdateDesign(
                          {
                            floatingThemeSwitcherPosition: e.target
                              .value as FloatingThemeSwitcherPosition,
                          },
                          'Posisi tombol tema mengambang diperbarui.'
                        )
                      }
                      className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] text-slate-800 dark:text-slate-200"
                    >
                      <option value="bottom_right">Kanan Bawah</option>
                      <option value="bottom_left">Kiri Bawah</option>
                    </select>
                    <select
                      value={advDesign.floatingThemeSwitcherStyle ?? 'cycle'}
                      onChange={(e) =>
                        onUpdateDesign(
                          {
                            floatingThemeSwitcherStyle: e.target.value as ThemeSwitcherUiStyle,
                          },
                          'Gaya tombol tema mengambang diperbarui.'
                        )
                      }
                      className="w-full px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] text-slate-800 dark:text-slate-200"
                    >
                      <option value="cycle">Siklus 1-Klik</option>
                      <option value="segmented">Segmented</option>
                      <option value="dropdown">Dropdown</option>
                    </select>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Nested Dropdown Menu Header Links */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {lang === 'id'
                ? `Menu Header & Sub-Menu Dropdown (${advDesign.customNavLinks.length}/10)`
                : `Header Menu & Nested Dropdowns (${advDesign.customNavLinks.length}/10)`}
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Mendukung tautan internal `/$page`, `#anchor`, eksternal `https://`, serta sub-menu bertingkat.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {pages.slice(0, 3).map((pg) => (
              <button
                key={pg.id}
                type="button"
                onClick={() => addTopLevelLink(pg.title, `/${pg.slug}`)}
                className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-mono text-slate-600 dark:text-slate-300 hover:border-blue-500 cursor-pointer"
              >
                +/{pg.slug}
              </button>
            ))}
            {advDesign.customNavLinks.length < 10 && (
              <button
                type="button"
                onClick={() => addTopLevelLink('Menu Baru', '/')}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Menu</span>
              </button>
            )}
          </div>
        </div>

        {advDesign.customNavLinks.length > 0 && (
          <div className="space-y-2">
            {advDesign.customNavLinks.map((lnk, idx) => (
              <div
                key={lnk.id || idx}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={lnk.label}
                    placeholder="Label"
                    onChange={(e) => {
                      const next = advDesign.customNavLinks.map((item, i) =>
                        i === idx ? { ...item, label: e.target.value } : item
                      );
                      updateNavLinks(next);
                    }}
                    className="w-32 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={lnk.href}
                    placeholder="/tentang, #fitur, atau https://..."
                    onChange={(e) => {
                      const next = advDesign.customNavLinks.map((item, i) =>
                        i === idx ? { ...item, href: e.target.value } : item
                      );
                      updateNavLinks(next);
                    }}
                    className="flex-1 min-w-[140px] px-2 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 px-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(lnk.openInNewTab)}
                      onChange={(e) => {
                        const next = advDesign.customNavLinks.map((item, i) =>
                          i === idx ? { ...item, openInNewTab: e.target.checked } : item
                        );
                        updateNavLinks(next);
                      }}
                    />
                    <span>Tab Baru</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => addChildSubLink(idx)}
                    className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronDown className="w-3 h-3" />
                    <span>+ Sub-menu</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Hapus menu"
                    onClick={() => {
                      updateNavLinks(
                        advDesign.customNavLinks.filter((_, i) => i !== idx),
                        'Tautan menu dihapus.'
                      );
                    }}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Nested Children */}
                {lnk.children && lnk.children.length > 0 && (
                  <div className="pl-4 border-l-2 border-blue-500/30 space-y-1.5">
                    {lnk.children.map((child, cIdx) => (
                      <div key={child.id || cIdx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={child.label}
                          placeholder="Label Sub-menu"
                          onChange={(e) => {
                            const next = advDesign.customNavLinks.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    children: (item.children ?? []).map((c, ci) =>
                                      ci === cIdx ? { ...c, label: e.target.value } : c
                                    ),
                                  }
                                : item
                            );
                            updateNavLinks(next);
                          }}
                          className="w-32 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs"
                        />
                        <input
                          type="text"
                          value={child.href}
                          placeholder="/docx-ke-pdf"
                          onChange={(e) => {
                            const next = advDesign.customNavLinks.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    children: (item.children ?? []).map((c, ci) =>
                                      ci === cIdx ? { ...c, href: e.target.value } : c
                                    ),
                                  }
                                : item
                            );
                            updateNavLinks(next);
                          }}
                          className="flex-1 min-w-0 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = advDesign.customNavLinks.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    children: (item.children ?? []).filter((_, ci) => ci !== cIdx),
                                  }
                                : item
                            );
                            updateNavLinks(next, 'Sub-menu dihapus.');
                          }}
                          className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Mobile Bottom Bar / Deck Navigation (PWA-Style) */}
      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-600" />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Mobile Bottom Bar / Deck Navigation (Gaya PWA)
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Menampilkan bilah tombol cepat di bawah layar mobile seperti navigasi aplikasi PWA.
              </p>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={mobileDeck.enabled}
              onChange={(e) =>
                onUpdateDesign(
                  { mobileBottomDeck: { ...mobileDeck, enabled: e.target.checked } },
                  e.target.checked
                    ? 'Mobile Bottom Deck diaktifkan.'
                    : 'Mobile Bottom Deck dinonaktifkan.'
                )
              }
            />
            <span>{mobileDeck.enabled ? 'Aktif' : 'Nonaktif'}</span>
          </label>
        </div>

        {mobileDeck.enabled && (
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#232732]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                {(
                  [
                    ['docked_bar', 'Bilah Menempel Bawah'],
                    ['floating_pill', 'Deck Melayang (Glass)'],
                  ] as Array<[MobileBottomDeckStyle, string]>
                ).map(([styleVal, lbl]) => (
                  <button
                    key={styleVal}
                    type="button"
                    onClick={() =>
                      onUpdateDesign(
                        { mobileBottomDeck: { ...mobileDeck, style: styleVal } },
                        `Gaya Mobile Deck: ${lbl}`
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      mobileDeck.style === styleVal
                        ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 text-[11px] ml-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mobileDeck.showLabels}
                    onChange={(e) =>
                      onUpdateDesign(
                        { mobileBottomDeck: { ...mobileDeck, showLabels: e.target.checked } },
                        'Label teks Mobile Deck diperbarui.'
                      )
                    }
                  />
                  <span>Tampilkan Label</span>
                </label>
              </div>

              {mobileDeck.items.length < 5 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateDesign(
                      {
                        mobileBottomDeck: {
                          ...mobileDeck,
                          items: [
                            ...mobileDeck.items,
                            {
                              id: makeUniqueDesignerId(
                                'dk',
                                mobileDeck.items.map((item) => item.id)
                              ),
                              label: mobileDeck.items.length === 0 ? 'Beranda' : 'Menu',
                              href: mobileDeck.items.length === 0 ? '/' : '/tentang',
                              iconName: mobileDeck.items.length === 0 ? 'home' : 'file',
                            },
                          ],
                        },
                      },
                      'Item Mobile Bottom Deck ditambahkan.'
                    )
                  }
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  + Tambah Tombol ({mobileDeck.items.length}/5)
                </button>
              )}
            </div>

            {mobileDeck.items.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Kosongkan untuk mengisi otomatis dari Beranda (`/`) + halaman `/$page` Anda, atau klik <strong>+ Tambah Tombol</strong> untuk menyusun manual.
              </p>
            ) : (
              <div className="space-y-1.5">
                {mobileDeck.items.map((item, idx) => (
                  <div key={item.id || idx} className="flex flex-wrap items-center gap-1.5">
                    <select
                      value={item.iconName ?? 'file'}
                      onChange={(e) => {
                        const nextItems = mobileDeck.items.map((it, i) =>
                          i === idx ? { ...it, iconName: e.target.value as NavMenuIconName } : it
                        );
                        onUpdateDesign(
                          { mobileBottomDeck: { ...mobileDeck, items: nextItems } },
                          'Ikon Mobile Deck diperbarui.'
                        );
                      }}
                      className="px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs"
                    >
                      {NAV_ICON_CHOICES.map((ic) => (
                        <option key={ic.value} value={ic.value}>
                          {ic.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={item.label}
                      placeholder="Label"
                      onChange={(e) => {
                        const nextItems = mobileDeck.items.map((it, i) =>
                          i === idx ? { ...it, label: e.target.value } : it
                        );
                        onUpdateDesign(
                          { mobileBottomDeck: { ...mobileDeck, items: nextItems } },
                          'Item Mobile Deck diperbarui.'
                        );
                      }}
                      className="w-28 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs"
                    />
                    <input
                      type="text"
                      value={item.href}
                      placeholder="/ atau /tentang"
                      onChange={(e) => {
                        const nextItems = mobileDeck.items.map((it, i) =>
                          i === idx ? { ...it, href: e.target.value } : it
                        );
                        onUpdateDesign(
                          { mobileBottomDeck: { ...mobileDeck, items: nextItems } },
                          'Item Mobile Deck diperbarui.'
                        );
                      }}
                      className="flex-1 min-w-[120px] px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextItems = mobileDeck.items.filter((_, i) => i !== idx);
                        onUpdateDesign(
                          { mobileBottomDeck: { ...mobileDeck, items: nextItems } },
                          'Item Mobile Deck dihapus.'
                        );
                      }}
                      className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. Multi-Column Custom Footer Builder */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Kolom Menu Footer Kustom ({footerColumns.length}/3)
            </span>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Jika kosong, footer otomatis menampilkan daftar halaman `/$page` situs Anda.
            </p>
          </div>
          {footerColumns.length < 3 && (
            <button
              type="button"
              onClick={() =>
                updateFooterColumns(
                  [
                    ...footerColumns,
                    {
                      id: makeUniqueDesignerId(
                        'fcol',
                        footerColumns.map((col) => col.id)
                      ),
                      title: `Kolom ${footerColumns.length + 1}`,
                      links: [{ id: 'fl_1', label: 'Beranda', href: '/' }],
                    },
                  ],
                  'Kolom footer ditambahkan.'
                )
              }
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              + Tambah Kolom Footer
            </button>
          )}
        </div>

        {footerColumns.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {footerColumns.map((col, colIdx) => (
              <div
                key={col.id || colIdx}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={col.title}
                    placeholder="Judul Kolom"
                    onChange={(e) => {
                      const next = footerColumns.map((c, i) =>
                        i === colIdx ? { ...c, title: e.target.value } : c
                      );
                      updateFooterColumns(next);
                    }}
                    className="flex-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateFooterColumns(
                        footerColumns.filter((_, i) => i !== colIdx),
                        'Kolom footer dihapus.'
                      )
                    }
                    className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1">
                  {col.links.map((lnk, lIdx) => (
                    <div key={lnk.id || lIdx} className="flex items-center gap-1">
                      <input
                        type="text"
                        value={lnk.label}
                        placeholder="Label"
                        onChange={(e) => {
                          const next = footerColumns.map((c, i) =>
                            i === colIdx
                              ? {
                                  ...c,
                                  links: c.links.map((it, li) =>
                                    li === lIdx ? { ...it, label: e.target.value } : it
                                  ),
                                }
                              : c
                          );
                          updateFooterColumns(next);
                        }}
                        className="w-24 px-1.5 py-1 rounded border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px]"
                      />
                      <input
                        type="text"
                        value={lnk.href}
                        placeholder="/tentang"
                        onChange={(e) => {
                          const next = footerColumns.map((c, i) =>
                            i === colIdx
                              ? {
                                  ...c,
                                  links: c.links.map((it, li) =>
                                    li === lIdx ? { ...it, href: e.target.value } : it
                                  ),
                                }
                              : c
                          );
                          updateFooterColumns(next);
                        }}
                        className="flex-1 min-w-0 px-1.5 py-1 rounded border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = footerColumns.map((c, i) =>
                            i === colIdx
                              ? { ...c, links: c.links.filter((_, li) => li !== lIdx) }
                              : c
                          );
                          updateFooterColumns(next);
                        }}
                        className="text-red-500 px-1 text-xs cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                {col.links.length < 8 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = footerColumns.map((c, i) =>
                        i === colIdx
                          ? {
                              ...c,
                              links: [
                                ...c.links,
                                {
                                  id: makeUniqueDesignerId(
                                    'fl',
                                    c.links.map((item) => item.id)
                                  ),
                                  label: 'Tautan',
                                  href: '/',
                                },
                              ],
                            }
                          : c
                      );
                      updateFooterColumns(next);
                    }}
                    className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    + Tambah Tautan
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
