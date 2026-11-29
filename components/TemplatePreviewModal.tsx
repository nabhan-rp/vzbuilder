'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Monitor,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { getLayoutStyleLabel } from '@/lib/creativeTemplates';
import {
  buildTemplatePreviewSite,
  type BuildTemplatePreviewSiteOptions,
  type SiteTemplateDefinition,
} from '@/lib/templates';
import type { Language } from '@/lib/types';
import { TenantSiteRenderer } from './TenantSiteRenderer';

export function TemplateWireframePreview({
  tpl,
  compact = false,
}: {
  tpl: SiteTemplateDefinition;
  compact?: boolean;
}) {
  const layoutStyle = tpl.defaultSettings.layoutStyle ?? 'classic_stack';
  const isDark = tpl.theme.surfaceMode === 'dark' || layoutStyle.startsWith('nuxt_');
  const surfaceClass = isDark
    ? 'bg-[#0B0D11] border-[#232732]'
    : 'bg-[#FAFAFA] border-slate-200';
  const primaryBar = isDark ? 'bg-slate-200/80' : 'bg-slate-800/80';
  const mutedBar = isDark ? 'bg-slate-500/65' : 'bg-slate-400/65';
  const cardTile = isDark ? 'bg-[#1A1F2B]' : 'bg-slate-200/85';
  const accent = tpl.theme.accentHex;
  const heightClass = compact ? 'h-20 mb-2' : 'h-28 mb-3';

  // 1. Nuxt Dark Bento Wireframe
  if (layoutStyle.startsWith('nuxt_')) {
    return (
      <div
        className={`${heightClass} rounded-lg border border-white/10 bg-[#090D16] p-2.5 flex flex-col justify-between overflow-hidden`}
        style={{
          backgroundImage: `radial-gradient(ellipse 80% 50% at 50% 0%, ${accent}33, transparent 70%)`,
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="h-1.5 w-14 rounded-xs" style={{ backgroundColor: accent }} />
          <span className="text-[10px] font-mono text-slate-400">Nuxt Bento</span>
        </div>
        <div className="grid grid-cols-12 gap-1.5 flex-1 mt-2">
          <div className="col-span-7 rounded-sm bg-white/10 border border-white/10 p-1.5 flex flex-col justify-end gap-1">
            <span className="h-1.5 w-3/4 bg-slate-200/80 rounded-xs" />
            <span className="h-1 w-1/2 bg-slate-400/60 rounded-xs" />
          </div>
          <div className="col-span-5 grid grid-rows-2 gap-1.5">
            <div className="rounded-sm bg-white/10 border border-white/10" />
            <div className="rounded-sm bg-white/10 border border-white/10" />
          </div>
        </div>
      </div>
    );
  }

  // 2. Elementor Full-Bleed Alternating Bands Wireframe
  if (layoutStyle.startsWith('elementor_')) {
    return (
      <div className={`${heightClass} rounded-lg border overflow-hidden flex flex-col ${surfaceClass}`}>
        <div className="px-2.5 py-1.5 flex items-center justify-between bg-white dark:bg-[#13161C]">
          <span className="h-1.5 w-16 rounded-xs" style={{ backgroundColor: accent }} />
          <span className="text-[10px] font-mono text-slate-500">Elementor</span>
        </div>
        <div className="px-2.5 py-1.5 bg-slate-100 dark:bg-[#191E2A] grid grid-cols-12 gap-2 items-center flex-1">
          <div className="col-span-7 space-y-1">
            <div className={`h-2 w-4/5 rounded-xs ${primaryBar}`} />
            <div className={`h-1.5 w-3/5 rounded-xs ${mutedBar}`} />
          </div>
          <div className={`col-span-5 h-6 rounded-xs ${cardTile}`} />
        </div>
        <div className="px-2.5 py-1 flex items-center justify-center" style={{ backgroundColor: accent }}>
          <span className="h-1.5 w-16 bg-white/90 rounded-xs" />
        </div>
      </div>
    );
  }

  // 3. PHP Classic 2-Col / 3-Col Boxed Portal Wireframe
  if (
    layoutStyle === 'php_classic_portal' ||
    layoutStyle === 'marketplace_portal' ||
    layoutStyle === 'php_portal_berita' ||
    layoutStyle === 'php_katalog_klasik'
  ) {
    const is3Col = layoutStyle !== 'php_katalog_klasik';
    return (
      <div className={`${heightClass} rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-200/70 dark:bg-[#080B12] p-1.5 flex flex-col`}>
        <div className="flex-1 border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#11151E] flex flex-col overflow-hidden">
          <div className="h-3.5 px-2 flex items-center justify-between" style={{ backgroundColor: accent }}>
            <span className="h-1 w-10 bg-white/90" />
            <span className="text-[9px] font-mono text-white/95">
              {is3Col ? 'PHP 3-Col' : 'PHP 2-Col'}
            </span>
          </div>
          <div className="flex-1 p-1.5 grid grid-cols-12 gap-1.5">
            <div className={`col-span-3 p-1 space-y-1 ${cardTile}`}>
              <div className={`h-1 w-full ${primaryBar}`} />
              <div className={`h-1 w-4/5 ${mutedBar}`} />
            </div>
            <div className={`${is3Col ? 'col-span-6' : 'col-span-9'} space-y-1`}>
              <div className={`h-1.5 w-3/4 ${primaryBar}`} />
              <div className="grid grid-cols-2 gap-1">
                <div className={`h-5 ${cardTile}`} />
                <div className={`h-5 ${cardTile}`} />
              </div>
            </div>
            {is3Col && (
              <div className={`col-span-3 p-1 flex flex-col justify-between ${cardTile}`}>
                <div className={`h-1 w-full ${primaryBar}`} />
                <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. Koran Broadsheet Newspaper Wireframe
  if (layoutStyle === 'koran_broadsheet') {
    return (
      <div className={`${heightClass} rounded-lg border border-stone-300 bg-[#FBF9F5] p-2.5 flex flex-col justify-between`}>
        <div className="border-b-2 border-stone-900 pb-1 flex items-center justify-between">
          <span className="text-[10px] font-serif font-bold tracking-widest text-stone-900">
            HARIAN EDITION
          </span>
          <span className="text-[9px] font-mono text-stone-500">Broadsheet</span>
        </div>
        <div className="grid grid-cols-12 gap-2 flex-1 pt-1.5">
          <div className="col-span-7 space-y-1 border-r border-stone-300 pr-1.5">
            <div className="h-2 w-full bg-stone-900/85" />
            <div className="h-1.5 w-4/5 bg-stone-500/70" />
          </div>
          <div className="col-span-5 space-y-1">
            <div className="h-4 bg-stone-300/80" />
            <div className="h-1 w-4/5 bg-stone-600/70" />
          </div>
        </div>
      </div>
    );
  }

  // 5. Docs / Handbook Sticky Left Sidebar Wireframe
  if (layoutStyle === 'docs_sidebar' || layoutStyle === 'docs_handbook') {
    return (
      <div className={`${heightClass} rounded-lg border p-2.5 flex flex-col ${surfaceClass}`}>
        <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-[#232732]">
          <span className="h-1.5 w-12 rounded-xs" style={{ backgroundColor: accent }} />
          <span className="text-[10px] font-mono text-slate-500">Docs Sidebar</span>
        </div>
        <div className="grid grid-cols-12 gap-2 flex-1 pt-1.5">
          <div className="col-span-4 border-r border-slate-200 dark:border-[#232732] pr-1.5 space-y-1">
            <div className="h-1.5 w-4/5 rounded-xs" style={{ backgroundColor: accent }} />
            <div className={`h-1 w-full rounded-xs ${mutedBar}`} />
            <div className={`h-1 w-3/4 rounded-xs ${mutedBar}`} />
          </div>
          <div className="col-span-8 space-y-1">
            <div className={`h-2 w-3/4 rounded-xs ${primaryBar}`} />
            <div className={`h-1 w-full rounded-xs ${mutedBar}`} />
            <div className={`h-3 w-full rounded-xs ${cardTile}`} />
          </div>
        </div>
      </div>
    );
  }

  // 6. Neo-Brutalist Wireframe
  if (layoutStyle.startsWith('neo_brutalist')) {
    return (
      <div className={`${heightClass} rounded-lg border-2 border-slate-950 bg-[#FAF7F0] p-2 flex flex-col justify-between`}>
        <div className="flex items-center justify-between">
          <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold text-white" style={{ backgroundColor: accent }}>
            BRUTALIST
          </span>
          <span className="h-2 w-8 border-2 border-slate-950 bg-white" />
        </div>
        <div className="grid grid-cols-2 gap-2 mt-1">
          <div className="h-9 bg-white border-2 border-slate-950 shadow-[2px_2px_0_0_#0F172A] p-1 space-y-1">
            <div className="h-1.5 w-3/4 bg-slate-950" />
            <div className="h-1 w-1/2 bg-slate-500" />
          </div>
          <div className="h-9 bg-white border-2 border-slate-950 shadow-[2px_2px_0_0_#0F172A] p-1 space-y-1">
            <div className="h-1.5 w-3/4 bg-slate-950" />
            <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
          </div>
        </div>
      </div>
    );
  }

  // 7. Retro Terminal / Price-List / Weblog Wireframe
  if (layoutStyle.startsWith('retro_')) {
    return (
      <div className={`${heightClass} rounded-lg border border-emerald-500/40 bg-[#070B08] p-2.5 flex flex-col justify-between font-mono`}>
        <div className="flex items-center justify-between text-[9px]" style={{ color: accent }}>
          <span>$ index --list</span>
          <span className="opacity-70">RETRO 1.0</span>
        </div>
        <div className="space-y-1 border-t border-emerald-500/25 pt-1">
          {[0, 1].map((r) => (
            <div key={r} className="flex items-center justify-between gap-2 text-[9px] text-emerald-200/80">
              <span className="h-1.5 w-2/3 bg-emerald-400/50" />
              <span className="h-1.5 w-8" style={{ backgroundColor: accent }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 8. Split-Screen Sticky Wireframe
  if (layoutStyle.startsWith('split_')) {
    return (
      <div className={`${heightClass} rounded-lg border overflow-hidden grid grid-cols-12 ${surfaceClass}`}>
        <div className="col-span-5 bg-white dark:bg-[#11151E] border-r border-slate-200 dark:border-[#232732] p-2 flex flex-col justify-between">
          <div className="space-y-1">
            <span className="block h-1.5 w-8 rounded-xs" style={{ backgroundColor: accent }} />
            <div className={`h-2 w-4/5 rounded-xs ${primaryBar}`} />
          </div>
          <div className="space-y-1">
            <div className={`h-1 w-full rounded-xs ${mutedBar}`} />
          </div>
        </div>
        <div className="col-span-7 p-2 flex flex-col justify-between">
          <span className="text-[9px] font-mono text-slate-500 self-end">Split Sticky</span>
          <div className="space-y-1">
            <div className={`h-4 rounded-xs ${cardTile}`} />
            <div className={`h-4 rounded-xs ${cardTile}`} />
          </div>
        </div>
      </div>
    );
  }

  // 9. Editorial Monograph / Boutique Wireframe
  if (layoutStyle === 'editorial_monograph' || layoutStyle === 'editorial_boutique') {
    return (
      <div className={`${heightClass} rounded-lg border border-stone-300 bg-[#FBF9F5] p-2.5 flex flex-col justify-between`}>
        <div className="border-t-2 pt-1 flex items-center justify-between" style={{ borderColor: accent }}>
          <span className="h-1.5 w-16 bg-stone-900/80" />
          <span className="text-[9px] font-mono text-stone-500">Editorial</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="h-8 bg-[#FFFDF9] border border-stone-300 p-1.5 flex flex-col justify-end">
            <span className="h-1.5 w-3/4 bg-stone-800/75" />
          </div>
          <div className="h-8 bg-[#FFFDF9] border border-stone-300 p-1.5 flex flex-col justify-end">
            <span className="h-1.5 w-2/3 bg-stone-800/75" />
          </div>
        </div>
      </div>
    );
  }

  // Default Service Wireframes (Classic templates)
  if (tpl.service === 'business') {
    const cols = tpl.defaultSettings.catalogColumns;
    return (
      <div className={`${heightClass} rounded-lg border p-2.5 flex flex-col justify-between ${surfaceClass}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="h-1.5 w-20 rounded-xs" style={{ backgroundColor: accent }} />
          <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {cols} col · {tpl.defaultSettings.showSku ? 'SKU' : 'Clean'}
          </span>
        </div>
        <div className={`grid ${cols === 2 ? 'grid-cols-2' : 'grid-cols-3'} gap-1.5`}>
          {Array.from({ length: cols }).map((_, idx) => (
            <div key={idx} className={`h-6 rounded-xs p-1 flex flex-col justify-end ${cardTile}`}>
              <span className="h-1.5 w-full rounded-xs opacity-85" style={{ backgroundColor: accent }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tpl.service === 'blog') {
    const layout = tpl.defaultSettings.feedLayout;
    return (
      <div className={`${heightClass} rounded-lg border p-2.5 flex flex-col justify-between ${surfaceClass}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="h-1.5 w-16 rounded-xs" style={{ backgroundColor: accent }} />
          <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            {layout} · {tpl.theme.fontStyle}
          </span>
        </div>
        {layout === 'list' ? (
          <div className="space-y-1">
            {[0, 1].map((row) => (
              <div key={row} className={`h-3.5 rounded-xs px-1.5 flex items-center justify-between ${cardTile}`}>
                <span className={`h-1.5 w-3/5 rounded-xs ${primaryBar}`} />
                <span className={`h-1 w-8 rounded-xs ${mutedBar}`} />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            {[0, 1].map((cell) => (
              <div key={cell} className={`h-6 rounded-xs p-1 flex flex-col justify-center gap-1 ${cardTile}`}>
                <span className={`h-1.5 w-4/5 rounded-xs ${primaryBar}`} />
                <span className={`h-1 w-1/2 rounded-xs ${mutedBar}`} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // VZ Web Builder classic wireframe
  const centered = tpl.defaultSettings.heroVariant === 'centered';
  return (
    <div className={`${heightClass} rounded-lg border p-2.5 flex flex-col justify-between ${surfaceClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="h-1.5 w-14 rounded-xs" style={{ backgroundColor: accent }} />
        <span className={`text-[10px] font-mono ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
          {tpl.defaultSettings.heroVariant} · {tpl.defaultSettings.containerWidth}
        </span>
      </div>
      <div className={`space-y-1 ${centered ? 'flex flex-col items-center' : ''}`}>
        <div className={`w-3/4 h-2 rounded-xs ${primaryBar}`} />
        <div className={`w-1/2 h-1.5 rounded-xs ${mutedBar}`} />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((col) => (
          <div key={col} className={`h-3.5 rounded-xs ${cardTile}`} />
        ))}
      </div>
    </div>
  );
}

export function summarizeTemplateDefaults(
  tpl: SiteTemplateDefinition,
  lang: Language
): string {
  const layoutLabel = getLayoutStyleLabel(
    tpl.service,
    tpl.defaultSettings.layoutStyle,
    lang
  );
  if (tpl.service === 'builder') {
    const s = tpl.defaultSettings;
    return [layoutLabel, s.heroVariant, s.containerWidth].join(' · ');
  }
  if (tpl.service === 'business') {
    const s = tpl.defaultSettings;
    return [
      layoutLabel,
      `${s.catalogColumns} ${lang === 'id' ? 'kolom' : 'cols'}`,
      s.showSku ? 'SKU' : 'Clean',
    ].join(' · ');
  }
  const s = tpl.defaultSettings;
  return [
    layoutLabel,
    s.feedLayout,
    s.showRssButton ? 'RSS' : 'No RSS',
  ].join(' · ');
}

interface TemplatePreviewModalProps {
  isOpen: boolean;
  lang: Language;
  template: SiteTemplateDefinition | null;
  templatesList: readonly SiteTemplateDefinition[];
  activeSelectedId?: string;
  previewOptions?: BuildTemplatePreviewSiteOptions;
  primaryCtaLabel?: string;
  onChangePreviewTemplate: (nextTemplate: SiteTemplateDefinition) => void;
  onSelectTemplate: (chosenTemplate: SiteTemplateDefinition) => void;
  onClose: () => void;
}

/**
 * Interactive Wix / Desty Page / Site.pro style Full-Screen Template Live Preview Modal.
 * Renders the real template blocks, typography, theme colors, and service layout engine
 * with instant Desktop (100%) / Mobile (375px) viewport switching and Prev/Next browsing.
 */
export function TemplatePreviewModal({
  isOpen,
  lang,
  template,
  templatesList,
  activeSelectedId,
  previewOptions,
  primaryCtaLabel,
  onChangePreviewTemplate,
  onSelectTemplate,
  onClose,
}: TemplatePreviewModalProps) {
  const [viewportMode, setViewportMode] = useState<'desktop' | 'mobile'>('desktop');

  const currentIndex = useMemo(() => {
    if (!template) return -1;
    return templatesList.findIndex((item) => item.id === template.id);
  }, [template, templatesList]);

  useEffect(() => {
    if (!isOpen || !template) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      } else if (event.key === 'ArrowLeft' && templatesList.length > 1 && currentIndex >= 0) {
        const prevIdx = (currentIndex - 1 + templatesList.length) % templatesList.length;
        onChangePreviewTemplate(templatesList[prevIdx]);
      } else if (event.key === 'ArrowRight' && templatesList.length > 1 && currentIndex >= 0) {
        const nextIdx = (currentIndex + 1) % templatesList.length;
        onChangePreviewTemplate(templatesList[nextIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, template, templatesList, currentIndex, onChangePreviewTemplate, onClose]);

  const demoSite = useMemo(() => {
    if (!template) return null;
    return buildTemplatePreviewSite(template, previewOptions);
  }, [template, previewOptions]);

  if (!isOpen || !template || !demoSite) return null;

  const isCurrentlySelected = activeSelectedId === template.id;
  const totalCount = templatesList.length;
  const displayIndex = currentIndex >= 0 ? currentIndex + 1 : 1;

  const handlePrev = () => {
    if (totalCount <= 1) return;
    const prevIdx = (currentIndex - 1 + totalCount) % totalCount;
    onChangePreviewTemplate(templatesList[prevIdx]);
  };

  const handleNext = () => {
    if (totalCount <= 1) return;
    const nextIdx = (currentIndex + 1) % totalCount;
    onChangePreviewTemplate(templatesList[nextIdx]);
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 flex flex-col p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'id'
          ? `Pratinjau Interaktif Template ${template.name}`
          : `Interactive Template Preview ${template.name}`
      }
    >
      <div className="flex-1 w-full max-w-[1440px] mx-auto rounded-xl bg-white dark:bg-[#11141B] border border-slate-200 dark:border-[#252A36] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Interactive Preview Control Bar */}
        <div className="px-3 sm:px-5 py-2.5 sm:py-3 border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          {/* Left: Template Info & Prev/Next Switcher */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handlePrev}
                disabled={totalCount <= 1}
                aria-label={lang === 'id' ? 'Template sebelumnya' : 'Previous template'}
                title={lang === 'id' ? 'Template Sebelumnya (←)' : 'Previous Template (←)'}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E2330] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 px-1 whitespace-nowrap">
                {displayIndex} / {totalCount}
              </span>
              <button
                type="button"
                onClick={handleNext}
                disabled={totalCount <= 1}
                aria-label={lang === 'id' ? 'Template berikutnya' : 'Next template'}
                title={lang === 'id' ? 'Template Berikutnya (→)' : 'Next Template (→)'}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E2330] disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: template.theme.accentHex }}
                  aria-hidden="true"
                />
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {template.name}
                </h3>
              </div>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {template.category} · {summarizeTemplateDefaults(template, lang)}
              </p>
            </div>
          </div>

          {/* Center: Desktop vs Mobile Viewport Toggle */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11] border border-slate-200/80 dark:border-[#232732] shrink-0"
            role="group"
            aria-label={lang === 'id' ? 'Ukuran Layar Pratinjau' : 'Preview Viewport Size'}
          >
            <button
              type="button"
              onClick={() => setViewportMode('desktop')}
              aria-pressed={viewportMode === 'desktop'}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                viewportMode === 'desktop'
                  ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Desktop</span>
            </button>
            <button
              type="button"
              onClick={() => setViewportMode('mobile')}
              aria-pressed={viewportMode === 'mobile'}
              className={`px-2.5 py-1 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                viewportMode === 'mobile'
                  ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Mobile (375px)</span>
            </button>
          </div>

          {/* Right: Use This Template CTA + Close */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTemplate(template)}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isCurrentlySelected ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>
                {primaryCtaLabel ??
                  (isCurrentlySelected
                    ? lang === 'id'
                      ? 'Sedang Dipilih (Pakai)'
                      : 'Selected (Use Template)'
                    : lang === 'id'
                      ? 'Pakai Template Ini'
                      : 'Use This Template')}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'id' ? 'Tutup pratinjau template' : 'Close template preview'}
              className="p-2 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-bar with tagline & interactive hint */}
        <div className="px-4 py-2 border-b border-slate-200/80 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0D1017] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 shrink-0">
          <span className="truncate">{template.tagline}</span>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5 shrink-0">
            <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? `Pratinjau Interaktif (${demoSite.blocks.length} blok bawaan) — Gulir ke bawah untuk melihat seluruh seksi`
                : `Interactive Live Preview (${demoSite.blocks.length} starter blocks) — Scroll to explore all sections`}
            </span>
          </span>
        </div>

        {/* Interactive Rendered Site Viewport */}
        <div className="flex-1 overflow-y-auto bg-slate-100/80 dark:bg-[#080A0F] p-2 sm:p-4 flex justify-center">
          <div
            className={`w-full transition-all duration-200 ${
              viewportMode === 'mobile'
                ? 'max-w-[390px] rounded-2xl border-4 border-slate-800 dark:border-slate-700 shadow-2xl overflow-y-auto max-h-full bg-white dark:bg-[#0B0D11]'
                : 'max-w-full rounded-xl border border-slate-200/80 dark:border-[#232732] overflow-x-hidden bg-white dark:bg-[#0B0D11]'
            }`}
          >
            <TenantSiteRenderer site={demoSite} compactFrame />
          </div>
        </div>
      </div>
    </div>
  );
}
