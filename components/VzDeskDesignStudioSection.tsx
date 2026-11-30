'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Check,
  FileType,
  Palette,
  Pipette,
  Plus,
  RotateCcw,
  Trash2,
  Type,
  UploadCloud,
} from 'lucide-react';
import {
  BUILTIN_SITE_FONTS,
  cmykToRgba,
  DEFAULT_SITE_COLOR_SWATCHES,
  hexToRgba,
  normalizeHexColor,
  registerCustomFontInBrowser,
  resolveSiteFontStack,
  rgbaToCmyk,
  rgbaToCssString,
  rgbaToHex,
  validateAndBuildCustomFontRecord,
} from '@/lib/vzDeskAndJomokertoEngine';
import type {
  AdvancedDesignConfig,
  Language,
  SiteMediaAsset,
  SiteProject,
} from '@/lib/types';

interface VzDeskDesignStudioSectionProps {
  lang: Language;
  site: SiteProject;
  advDesign: AdvancedDesignConfig;
  actorEmail?: string;
  onApplySiteUpdate: (
    updated: SiteProject,
    toastMsg: string,
    targetTab?: 'canvas' | 'code' | 'templates'
  ) => void;
  onMediaUploaded?: (asset: SiteMediaAsset) => void;
}

type ColorTokenTarget =
  | 'accentHex'
  | 'customBgHex'
  | 'customSurfaceHex'
  | 'customHeaderHex'
  | 'customCardHex'
  | 'customTextHex'
  | 'secondaryAccentHex';

const COLOR_TARGETS: Array<{
  id: ColorTokenTarget;
  labelId: string;
  labelEn: string;
  defaultHex: string;
}> = [
  {
    id: 'accentHex',
    labelId: 'Warna Aksen Utama',
    labelEn: 'Primary Accent',
    defaultHex: '#2563EB',
  },
  {
    id: 'customBgHex',
    labelId: 'Latar Halaman (BG)',
    labelEn: 'Page Background',
    defaultHex: '#FAFAFA',
  },
  {
    id: 'customSurfaceHex',
    labelId: 'Kartu / Surface Utama',
    labelEn: 'Primary Surface',
    defaultHex: '#FFFFFF',
  },
  {
    id: 'customHeaderHex',
    labelId: 'Latar Header Situs',
    labelEn: 'Header Banner BG',
    defaultHex: '#FFFFFF',
  },
  {
    id: 'customCardHex',
    labelId: 'Kartu Produk / Artikel',
    labelEn: 'Product / Card Surface',
    defaultHex: '#FFFFFF',
  },
  {
    id: 'customTextHex',
    labelId: 'Teks Utama',
    labelEn: 'Primary Text',
    defaultHex: '#0F172A',
  },
  {
    id: 'secondaryAccentHex',
    labelId: 'Aksen Sekunder',
    labelEn: 'Secondary Accent',
    defaultHex: '#0EA5E9',
  },
];

export function VzDeskDesignStudioSection({
  lang,
  site,
  advDesign,
  actorEmail = 'owner@vz.gay',
  onApplySiteUpdate,
  onMediaUploaded,
}: VzDeskDesignStudioSectionProps) {
  const [activeTarget, setActiveTarget] = useState<ColorTokenTarget>('accentHex');
  const [colorModeTab, setColorModeTab] = useState<'rgba' | 'cmyk'>('rgba');
  const [alphaRatio, setAlphaRatio] = useState<number>(1);
  const [hexDraft, setHexDraft] = useState<string>(site.theme.accentHex || '#2563EB');
  const [fontUploadNotice, setFontUploadNotice] = useState<string | null>(null);
  const [fontUploadError, setFontUploadError] = useState<string | null>(null);
  const [uploadingFont, setUploadingFont] = useState(false);
  const fontInputRef = useRef<HTMLInputElement | null>(null);

  const customFonts = advDesign.customFonts ?? [];
  const customSwatches =
    advDesign.customSwatches && advDesign.customSwatches.length > 0
      ? advDesign.customSwatches
      : DEFAULT_SITE_COLOR_SWATCHES;

  // Register custom fonts in browser FontFace API whenever site customFonts change
  useEffect(() => {
    for (const font of customFonts) {
      void registerCustomFontInBrowser(font);
    }
  }, [customFonts]);

  const getTargetCurrentHex = (target: ColorTokenTarget): string => {
    if (target === 'accentHex') {
      return normalizeHexColor(site.theme.accentHex, '#2563EB');
    }
    const val = advDesign[target];
    const fallback =
      COLOR_TARGETS.find((t) => t.id === target)?.defaultHex ?? '#2563EB';
    return val && /^#[0-9A-Fa-f]{6}$/.test(val) ? val.toUpperCase() : fallback;
  };

  const currentHex = getTargetCurrentHex(activeTarget);
  const rgba = hexToRgba(currentHex, alphaRatio);
  const cmyk = rgbaToCmyk(rgba);

  const applyHexToActiveTarget = (nextHexRaw: string, toastLabel?: string) => {
    const normalized = normalizeHexColor(nextHexRaw, currentHex);
    setHexDraft(normalized);
    const targetMeta = COLOR_TARGETS.find((t) => t.id === activeTarget);
    const label =
      toastLabel ??
      (lang === 'id' ? targetMeta?.labelId : targetMeta?.labelEn) ??
      'Warna';

    if (activeTarget === 'accentHex') {
      onApplySiteUpdate(
        {
          ...site,
          theme: {
            ...site.theme,
            accentHex: normalized,
          },
        },
        `${label} diubah ke ${normalized}.`
      );
      return;
    }

    onApplySiteUpdate(
      {
        ...site,
        advancedDesign: {
          ...advDesign,
          [activeTarget]: normalized,
        },
      },
      `${label} diubah ke ${normalized}.`
    );
  };

  const clearTargetOverride = (target: ColorTokenTarget) => {
    if (target === 'accentHex') return;
    onApplySiteUpdate(
      {
        ...site,
        advancedDesign: {
          ...advDesign,
          [target]: '',
        },
      },
      lang === 'id'
        ? 'Override warna dikembalikan ke bawaan tema.'
        : 'Color override reset to theme default.'
    );
  };

  const handleEyeDropperPick = async () => {
    if (typeof window !== 'undefined' && 'EyeDropper' in window) {
      try {
        const EyeDropperCtor = (
          window as unknown as {
            EyeDropper: new () => { open: () => Promise<{ sRGBHex: string }> };
          }
        ).EyeDropper;
        const dropper = new EyeDropperCtor();
        const result = await dropper.open();
        if (result?.sRGBHex) {
          applyHexToActiveTarget(result.sRGBHex, 'EyeDropper Pipette');
        }
      } catch {
        // User canceled eyedropper
      }
    }
  };

  const handleSaveCurrentToSwatches = () => {
    const normalized = normalizeHexColor(currentHex);
    if (customSwatches.includes(normalized)) return;
    const nextSwatches = [normalized, ...customSwatches].slice(0, 18);
    onApplySiteUpdate(
      {
        ...site,
        advancedDesign: {
          ...advDesign,
          customSwatches: nextSwatches,
        },
      },
      lang === 'id'
        ? `Warna ${normalized} disimpan ke palet kustom situs.`
        : `Color ${normalized} saved to site custom palette.`
    );
  };

  const handleCustomFontFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingFont(true);
    setFontUploadError(null);
    setFontUploadNotice(null);

    try {
      const outcome = await validateAndBuildCustomFontRecord({
        file,
        siteId: site.id,
        ownerEmail: actorEmail,
        existingFonts: customFonts,
      });

      if (!outcome.ok || !outcome.fontRecord || !outcome.mediaAsset) {
        setFontUploadError(
          outcome.error ??
            (lang === 'id'
              ? 'Gagal memproses file font kustom.'
              : 'Failed to process custom font file.')
        );
        return;
      }

      await registerCustomFontInBrowser(outcome.fontRecord);

      const nextFonts = [...customFonts, outcome.fontRecord];
      onApplySiteUpdate(
        {
          ...site,
          advancedDesign: {
            ...advDesign,
            customFonts: nextFonts,
            headingFontId: outcome.fontRecord.id,
          },
        },
        lang === 'id'
          ? `Font "${outcome.fontRecord.familyName}" ditambahkan ke situs & folder /fonts di Aset & Media.`
          : `Font "${outcome.fontRecord.familyName}" added to site & /fonts in Assets & Media.`
      );

      // Register in Aset & Media library under /fonts
      onMediaUploaded?.(outcome.mediaAsset);

      setFontUploadNotice(
        lang === 'id'
          ? `Font "${outcome.fontRecord.familyName}" (${outcome.fontRecord.format.toUpperCase()} · SHA-256 #${outcome.fontRecord.sha256.slice(0, 8)}) berhasil dimuat ke kanvas & disimpan otomatis ke Manajer Aset & Media (/fonts/${outcome.fontRecord.filename}).`
          : `Font "${outcome.fontRecord.familyName}" loaded into canvas & saved to Asset Manager (/fonts/${outcome.fontRecord.filename}).`
      );
    } finally {
      setUploadingFont(false);
      if (fontInputRef.current) {
        fontInputRef.current.value = '';
      }
    }
  };

  const handleRemoveCustomFont = (fontId: string, familyName: string) => {
    const nextFonts = customFonts.filter((f) => f.id !== fontId);
    onApplySiteUpdate(
      {
        ...site,
        advancedDesign: {
          ...advDesign,
          customFonts: nextFonts,
          headingFontId:
            advDesign.headingFontId === fontId ? 'jakarta' : advDesign.headingFontId,
          bodyFontId:
            advDesign.bodyFontId === fontId ? 'jakarta' : advDesign.bodyFontId,
          monoFontId:
            advDesign.monoFontId === fontId ? 'mono' : advDesign.monoFontId,
        },
      },
      `Font kustom "${familyName}" dilepas dari situs ini.`
    );
  };

  const headingStack = resolveSiteFontStack(
    advDesign.headingFontId || 'jakarta',
    customFonts
  );
  const bodyStack = resolveSiteFontStack(
    advDesign.bodyFontId || 'jakarta',
    customFonts
  );
  const monoStack = resolveSiteFontStack(
    advDesign.monoFontId || 'mono',
    customFonts
  );

  return (
    <div className="space-y-5">
      {/* Part A: VZ Desk Advanced Color Studio (HEX + RGBA + CMYK + Wheel + EyeDropper + Swatches) */}
      <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'id'
                  ? 'Studio Pemilih Warna Lanjutan (HEX · RGBA · CMYK · Color Wheel · Pipette)'
                  : 'Advanced Color Picker Studio (HEX · RGBA · CMYK · Color Wheel · Pipette)'}
              </span>
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Pilih elemen situs di bawah, lalu atur warna lewat kode HEX, geser slider RGBA/Alpha, konversi CMYK, putar Color Wheel, atau ambil sampel warna layar.'
                : 'Select a site token below, then tune color via HEX input, RGBA/Alpha sliders, CMYK conversion, Color Wheel, or screen pipette.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] self-start">
            <button
              type="button"
              onClick={() => setColorModeTab('rgba')}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                colorModeTab === 'rgba'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              RGBA + Alpha
            </button>
            <button
              type="button"
              onClick={() => setColorModeTab('cmyk')}
              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                colorModeTab === 'cmyk'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              CMYK Print/Web
            </button>
          </div>
        </div>

        {/* Target Token Selector Pills */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {COLOR_TARGETS.map((target) => {
            const hexVal = getTargetCurrentHex(target.id);
            const isSelected = activeTarget === target.id;
            const hasOverride =
              target.id === 'accentHex' ? true : Boolean(advDesign[target.id]);
            return (
              <button
                key={target.id}
                type="button"
                onClick={() => {
                  setActiveTarget(target.id);
                  setHexDraft(getTargetCurrentHex(target.id));
                }}
                className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'border-blue-600 bg-blue-600/10 dark:bg-blue-500/15'
                    : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="w-4 h-4 rounded-md border border-black/15 shrink-0"
                    style={{ backgroundColor: hexVal }}
                  />
                  <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {hasOverride ? hexVal : 'Auto'}
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                  {lang === 'id' ? target.labelId : target.labelEn}
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Interactive Color Controls Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-1">
          {/* Left: Color Wheel + HEX Input + Pipette + Live Swatch Preview */}
          <div className="lg:col-span-5 p-3.5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
            <div className="flex items-center gap-3">
              <label className="relative cursor-pointer shrink-0" title="Buka Native Color Wheel">
                <input
                  type="color"
                  aria-label="Pemilih Warna Native Color Wheel"
                  value={currentHex}
                  onChange={(e) => applyHexToActiveTarget(e.target.value)}
                  className="w-12 h-12 rounded-xl border border-slate-200 dark:border-[#2A303E] cursor-pointer bg-transparent"
                />
              </label>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                  {lang === 'id' ? 'Kode Warna HEX & Wheel' : 'HEX Code & Color Wheel'}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    aria-label="Input kode warna HEX"
                    value={hexDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setHexDraft(val);
                      if (/^#?[0-9A-Fa-f]{6}$/.test(val.trim())) {
                        applyHexToActiveTarget(val.trim());
                      }
                    }}
                    placeholder="#2563EB"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleEyeDropperPick()}
                    title={
                      lang === 'id'
                        ? 'Ambil sampel warna dari layar (EyeDropper Pipette)'
                        : 'Sample color from screen (EyeDropper Pipette)'
                    }
                    className="p-2 rounded-lg border border-slate-200 dark:border-[#2A303E] hover:border-blue-500 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                  >
                    <Pipette className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-[#1E2330] text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <span>CSS: {rgbaToCssString(rgba)}</span>
              {activeTarget !== 'accentHex' && Boolean(advDesign[activeTarget]) && (
                <button
                  type="button"
                  onClick={() => clearTargetOverride(activeTarget)}
                  className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Auto</span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Sliders for RGBA + Alpha OR CMYK */}
          <div className="lg:col-span-7 p-3.5 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-2.5">
            {colorModeTab === 'rgba' ? (
              <div className="space-y-2">
                {(
                  [
                    ['R (Red)', rgba.r, 255, 'accent-red-600', (v: number) => applyHexToActiveTarget(rgbaToHex({ ...rgba, r: v }))],
                    ['G (Green)', rgba.g, 255, 'accent-emerald-600', (v: number) => applyHexToActiveTarget(rgbaToHex({ ...rgba, g: v }))],
                    ['B (Blue)', rgba.b, 255, 'accent-blue-600', (v: number) => applyHexToActiveTarget(rgbaToHex({ ...rgba, b: v }))],
                  ] as const
                ).map(([label, val, max, accentCls, onSlide]) => (
                  <div key={label} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <span className="col-span-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {label}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={max}
                      value={val}
                      onChange={(e) => onSlide(Number(e.target.value))}
                      className={`col-span-7 h-1.5 rounded-lg cursor-pointer ${accentCls}`}
                    />
                    <span className="col-span-2 text-right font-mono text-[11px] tabular-nums text-slate-800 dark:text-slate-200">
                      {val}
                    </span>
                  </div>
                ))}

                {/* Alpha Slider */}
                <div className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    Alpha (%)
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(alphaRatio * 100)}
                    onChange={(e) => setAlphaRatio(Number(e.target.value) / 100)}
                    className="col-span-7 h-1.5 rounded-lg cursor-pointer accent-slate-700"
                  />
                  <span className="col-span-2 text-right font-mono text-[11px] tabular-nums text-slate-800 dark:text-slate-200">
                    {Math.round(alphaRatio * 100)}%
                  </span>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {(
                  [
                    ['C (Cyan)', cmyk.c, 'accent-cyan-500', (v: number) => applyHexToActiveTarget(rgbaToHex(cmykToRgba({ ...cmyk, c: v }, alphaRatio)))],
                    ['M (Magenta)', cmyk.m, 'accent-pink-500', (v: number) => applyHexToActiveTarget(rgbaToHex(cmykToRgba({ ...cmyk, m: v }, alphaRatio)))],
                    ['Y (Yellow)', cmyk.y, 'accent-amber-500', (v: number) => applyHexToActiveTarget(rgbaToHex(cmykToRgba({ ...cmyk, y: v }, alphaRatio)))],
                    ['K (Key/Black)', cmyk.k, 'accent-slate-800', (v: number) => applyHexToActiveTarget(rgbaToHex(cmykToRgba({ ...cmyk, k: v }, alphaRatio)))],
                  ] as const
                ).map(([label, val, accentCls, onSlide]) => (
                  <div key={label} className="grid grid-cols-12 items-center gap-2 text-xs">
                    <span className="col-span-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {label}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={val}
                      onChange={(e) => onSlide(Number(e.target.value))}
                      className={`col-span-7 h-1.5 rounded-lg cursor-pointer ${accentCls}`}
                    />
                    <span className="col-span-2 text-right font-mono text-[11px] tabular-nums text-slate-800 dark:text-slate-200">
                      {val}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Custom Saved Swatches Palette */}
        <div className="pt-2 border-t border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mr-1">
              {lang === 'id' ? 'Palet Swatch Situs:' : 'Site Swatches:'}
            </span>
            {customSwatches.map((swatchHex) => {
              const isMatch = swatchHex.toUpperCase() === currentHex.toUpperCase();
              return (
                <button
                  key={swatchHex}
                  type="button"
                  onClick={() => applyHexToActiveTarget(swatchHex)}
                  title={`Gunakan warna ${swatchHex}`}
                  className={`w-6 h-6 rounded-md border transition-transform cursor-pointer flex items-center justify-center ${
                    isMatch
                      ? 'border-blue-600 scale-110 ring-2 ring-blue-500/40'
                      : 'border-black/20 hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatchHex }}
                >
                  {isMatch && (
                    <Check className="w-3 h-3 text-white drop-shadow" />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleSaveCurrentToSwatches}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] hover:border-blue-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Plus className="w-3 h-3 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? `Simpan ${currentHex} ke Palet`
                : `Save ${currentHex} to Swatches`}
            </span>
          </button>
        </div>
      </div>

      {/* Part B: VZ Desk 18 Built-In Fonts + Custom Font Upload (.woff2, .ttf, .otf -> Aset & Media /fonts/) */}
      <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Type className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {lang === 'id'
                  ? `Studio Tipografi — 18 Font Bawaan & Upload Custom Font (${customFonts.length} Kustom)`
                  : `Typography Studio — 18 Built-in Fonts & Custom Font Upload (${customFonts.length} Custom)`}
              </span>
            </h4>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Pilih kombinasi font terpisah untuk Judul, Isi Teks, dan Kode/Angka. Unggah file .woff2, .ttf, atau .otf milik Anda sendiri—otomatis masuk ke Manajer Aset & Media (/fonts/).'
                : 'Select separate fonts for Headings, Body Text, and Monospace. Upload your own .woff2, .ttf, or .otf font files—automatically stored in Assets & Media (/fonts/).'}
            </p>
          </div>

          <div>
            <input
              ref={fontInputRef}
              type="file"
              accept=".woff2,.ttf,.otf,font/woff2,font/ttf,font/otf"
              onChange={(e) => void handleCustomFontFileChange(e)}
              className="sr-only"
            />
            <button
              type="button"
              disabled={uploadingFont}
              onClick={() => fontInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>
                {uploadingFont
                  ? lang === 'id'
                    ? 'Memvalidasi Font...'
                    : 'Validating Font...'
                  : lang === 'id'
                    ? '+ Upload Custom Font (.WOFF2 / .TTF / .OTF)'
                    : '+ Upload Custom Font (.WOFF2 / .TTF / .OTF)'}
              </span>
            </button>
          </div>
        </div>

        {fontUploadNotice && (
          <div
            role="status"
            className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300"
          >
            {fontUploadNotice}
          </div>
        )}

        {fontUploadError && (
          <div
            role="alert"
            className="p-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
          >
            {fontUploadError}
          </div>
        )}

        {/* 3 Role Font Dropdowns (Heading, Body, Monospace) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              [
                'headingFontId',
                lang === 'id' ? 'Font Judul Utama (Heading)' : 'Heading Font',
                advDesign.headingFontId || 'jakarta',
              ],
              [
                'bodyFontId',
                lang === 'id' ? 'Font Isi Paragraf (Body)' : 'Body Copy Font',
                advDesign.bodyFontId || 'jakarta',
              ],
              [
                'monoFontId',
                lang === 'id' ? 'Font Kode / Harga / Angka' : 'Monospace / Price Font',
                advDesign.monoFontId || 'mono',
              ],
            ] as const
          ).map(([fieldKey, label, currentVal]) => (
            <div
              key={fieldKey}
              className="p-3 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-1.5"
            >
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {label}
              </label>
              <select
                aria-label={label}
                value={currentVal}
                onChange={(e) => {
                  const chosenId = e.target.value;
                  onApplySiteUpdate(
                    {
                      ...site,
                      advancedDesign: {
                        ...advDesign,
                        [fieldKey]: chosenId,
                      },
                    },
                    `${label} diperbarui.`
                  );
                }}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              >
                {customFonts.length > 0 && (
                  <optgroup
                    label={
                      lang === 'id'
                        ? '★ Custom Font Unggahan Situs (/fonts/)'
                        : '★ Uploaded Custom Fonts (/fonts/)'
                    }
                  >
                    {customFonts.map((cf) => (
                      <option key={cf.id} value={cf.id}>
                        ★ {cf.familyName} ({cf.format.toUpperCase()})
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup
                  label={
                    lang === 'id'
                      ? '18 Font Bawaan VZ Desk Studio'
                      : '18 Built-in VZ Desk Fonts'
                  }
                >
                  {BUILTIN_SITE_FONTS.map((bf) => (
                    <option key={bf.id} value={bf.id}>
                      {bf.label} — [{bf.category.toUpperCase()}]
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>
          ))}
        </div>

        {/* Live Font Specimen Preview Card */}
        <div className="p-4 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
            <span>PRATINJAU TIPOGRAFI LANGSUNG ({site.hostname})</span>
            <span>Heading · Body · Mono</span>
          </div>
          <div
            className="text-base sm:text-lg font-bold text-slate-900 dark:text-white"
            style={{ fontFamily: headingStack }}
          >
            {site.name} — Merancang Identitas Digital yang Berkarakter
          </div>
          <p
            className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed"
            style={{ fontFamily: bodyStack }}
          >
            Pratinjau paragraf isi menggunakan font pilihan Anda. Mendukung tanda baca lengkap, angka tabular, serta keterbacaan tinggi di layar desktop maupun ponsel.
          </p>
          <div
            className="text-[11px] text-blue-600 dark:text-blue-400 pt-1"
            style={{ fontFamily: monoStack }}
          >
            SKU-2026-001 · Rp 149.000 · SHA-256 Verified · 100% Edge Ready
          </div>
        </div>

        {/* Uploaded Custom Fonts List (Linked with /fonts in Aset & Media) */}
        {customFonts.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'id'
                ? `Daftar Custom Font Situs Ini (Tersimpan di Aset & Media → /fonts/)`
                : `Site Custom Fonts (Stored in Assets & Media → /fonts/)`}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {customFonts.map((cf) => (
                <div
                  key={cf.id}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileType className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-bold text-slate-900 dark:text-white truncate"
                        style={{ fontFamily: `'${cf.familyName}', sans-serif` }}
                      >
                        {cf.familyName}
                      </div>
                      <div className="font-mono text-[10px] text-slate-500 truncate">
                        /fonts/{cf.filename} · {cf.format.toUpperCase()} · #
                        {cf.sha256.slice(0, 8)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveCustomFont(cf.id, cf.familyName)}
                    aria-label={`Hapus font ${cf.familyName}`}
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
