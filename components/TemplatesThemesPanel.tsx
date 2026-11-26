'use client';

import { useState } from 'react';
import { Check, LayoutTemplate, Palette } from 'lucide-react';
import {
  applyTemplateToSite,
  SITE_TEMPLATES,
  SITE_THEME_PRESETS,
} from '@/lib/templates';
import type { Language, ServiceType, SiteProject } from '@/lib/types';

interface TemplatesThemesPanelProps {
  lang: Language;
  site: SiteProject;
  onApplySiteUpdate: (updated: SiteProject, toastMsg: string) => void;
}

export function TemplatesThemesPanel({
  lang,
  site,
  onApplySiteUpdate,
}: TemplatesThemesPanelProps) {
  const [filterService, setFilterService] = useState<ServiceType | 'all'>(site.service);

  const visibleTemplates =
    filterService === 'all'
      ? SITE_TEMPLATES
      : SITE_TEMPLATES.filter((t) => t.service === filterService);

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Section 1: Curated Templates */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <LayoutTemplate className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'id'
                  ? 'Koleksi Template Siap Pakai (3 Layanan)'
                  : 'Curated Ready-to-Use Templates (3 Services)'}
              </span>
            </h3>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {lang === 'id'
                ? 'Terapkan susunan blok & tema dalam satu klik. Artikel blog, produk katalog, dan alamat subdomain tetap aman.'
                : 'Apply a layout structure and theme in one click. Existing blog posts, catalog products, and subdomain stay intact.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26] self-start">
            {(
              [
                ['all', lang === 'id' ? 'Semua' : 'All'],
                ['builder', 'Web Builder'],
                ['business', 'Marketplace'],
                ['blog', 'Go-Blog'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterService(key)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  filterService === key
                    ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {visibleTemplates.map((tpl) => {
            const isActive = site.templateId === tpl.id;
            const serviceLabel =
              tpl.service === 'blog'
                ? 'Go-Blog'
                : tpl.service === 'business'
                  ? 'VZ Business'
                  : 'VZ Builder';

            return (
              <div
                key={tpl.id}
                className={`rounded-xl border p-4 flex flex-col justify-between transition-colors ${
                  isActive
                    ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C]'
                }`}
              >
                <div>
                  {/* Mini structural wireframe preview */}
                  <div
                    className={`h-24 rounded-lg border p-3 flex flex-col justify-between mb-3 ${
                      tpl.theme.surfaceMode === 'dark'
                        ? 'bg-[#0B0D11] border-[#232732]'
                        : 'bg-[#FAFAFA] border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="w-14 h-2 rounded-xs"
                        style={{ backgroundColor: tpl.theme.accentHex }}
                      />
                      <span
                        className={`text-[10px] font-mono ${
                          tpl.theme.surfaceMode === 'dark' ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {tpl.theme.fontStyle}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div
                        className={`w-3/4 h-2.5 rounded-xs ${
                          tpl.theme.surfaceMode === 'dark' ? 'bg-slate-200/80' : 'bg-slate-800/80'
                        }`}
                      />
                      <div
                        className={`w-1/2 h-1.5 rounded-xs ${
                          tpl.theme.surfaceMode === 'dark' ? 'bg-slate-500/70' : 'bg-slate-400/70'
                        }`}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[0, 1, 2].map((col) => (
                        <div
                          key={col}
                          className={`h-3 rounded-xs ${
                            tpl.theme.surfaceMode === 'dark' ? 'bg-[#1A1F2B]' : 'bg-slate-200/80'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {serviceLabel} · {tpl.category}
                  </div>
                  <h4 className="mt-1 font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {tpl.name}
                  </h4>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {tpl.tagline}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const updated = applyTemplateToSite(site, tpl.id);
                    onApplySiteUpdate(
                      updated,
                      lang === 'id'
                        ? `Template "${tpl.name}" diterapkan ke ${site.hostname}.`
                        : `Template "${tpl.name}" applied to ${site.hostname}.`
                    );
                  }}
                  className={`mt-4 w-full py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 dark:bg-[#232938] hover:bg-blue-600 text-white'
                  }`}
                >
                  {isActive && <Check className="w-3.5 h-3.5" />}
                  <span>
                    {isActive
                      ? lang === 'id'
                        ? 'Template Aktif (Terapkan Ulang)'
                        : 'Active Template (Re-apply)'
                      : lang === 'id'
                        ? 'Terapkan Template'
                        : 'Apply Template'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: Theme Presets & Typography / Radius Controls */}
      <section className="pt-6 border-t border-slate-200 dark:border-[#232732] space-y-4">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? 'Tema Visual, Tipografi & Bentuk Sudut'
                : 'Visual Themes, Typography & Corner Radius'}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Ubah suasana warna dan tipografi tanpa mengubah isi blok halaman Anda.'
              : 'Swap palette and typography instantly without modifying your block content.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SITE_THEME_PRESETS.map((preset) => {
            const matches =
              site.theme.accentHex.toLowerCase() === preset.theme.accentHex.toLowerCase() &&
              site.theme.surfaceMode === preset.theme.surfaceMode &&
              site.theme.fontStyle === preset.theme.fontStyle;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onApplySiteUpdate(
                    { ...site, theme: { ...preset.theme } },
                    lang === 'id'
                      ? `Tema "${preset.name}" diterapkan.`
                      : `Theme "${preset.name}" applied.`
                  )
                }
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  matches
                    ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] hover:border-slate-300 dark:hover:border-[#32394A]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {preset.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/15"
                      style={{ backgroundColor: preset.theme.accentHex }}
                    />
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {preset.theme.surfaceMode} · {preset.theme.fontStyle}
                    </span>
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {lang === 'id' ? 'Gaya Tipografi' : 'Typography Style'}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['modern', 'Modern'],
                  ['editorial', 'Editorial'],
                  ['mono', 'Mono'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    onApplySiteUpdate(
                      { ...site, theme: { ...site.theme, fontStyle: val } },
                      `Tipografi diubah ke ${label}.`
                    )
                  }
                  className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    site.theme.fontStyle === val
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {lang === 'id' ? 'Kelengkungan Sudut' : 'Corner Radius'}
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['sharp', lang === 'id' ? 'Tajam' : 'Sharp'],
                  ['medium', lang === 'id' ? 'Sedang' : 'Medium'],
                  ['soft', lang === 'id' ? 'Lembut' : 'Soft'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() =>
                    onApplySiteUpdate(
                      { ...site, theme: { ...site.theme, borderRadius: val } },
                      `Sudut tampilan diubah ke ${label}.`
                    )
                  }
                  className={`py-1.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    site.theme.borderRadius === val
                      ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
