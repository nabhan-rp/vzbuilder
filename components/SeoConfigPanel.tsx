'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  EyeOff,
  Globe,
  RotateCcw,
  Save,
  Search,
  Share2,
} from 'lucide-react';
import {
  buildTenantSeoMetadata,
  renderSocialMetaHeadTags,
  sanitizeCanonicalUrl,
} from '@/lib/seoEngine';
import type {
  Language,
  SeoOgType,
  SeoTwitterCardType,
  SiteMediaAsset,
  SiteProject,
  SiteSeoConfig,
} from '@/lib/types';
import { SocialSharePreviewCard } from './SocialSharePreviewCard';

interface SeoConfigPanelProps {
  lang: Language;
  site: SiteProject;
  siteMedia: SiteMediaAsset[];
  readOnly?: boolean;
  onChangeSite: (nextSite: SiteProject) => void;
  onSaveNow: (siteToSave: SiteProject) => Promise<boolean> | void;
  onNotify: (message: string) => void;
}

export function SeoConfigPanel({
  lang,
  site,
  siteMedia,
  readOnly = false,
  onChangeSite,
  onSaveNow,
  onNotify,
}: SeoConfigPanelProps) {
  const [saving, setSaving] = useState(false);
  const [showHeadCode, setShowHeadCode] = useState(false);
  const [copiedMeta, setCopiedMeta] = useState(false);

  const seoConfig: SiteSeoConfig = site.seoConfig ?? {};
  const defaultCanonical = `https://${site.hostname}/`;
  const rawCanonicalInput = seoConfig.canonicalUrl ?? '';
  const canonicalIsInvalid =
    rawCanonicalInput.trim().length > 0 && !sanitizeCanonicalUrl(rawCanonicalInput);

  const imageAssets = useMemo(
    () =>
      siteMedia.filter(
        (m) => !m.deletedAt && (m.assetKind === 'image' || m.mimeType.startsWith('image/'))
      ),
    [siteMedia]
  );

  const resolvedSeo = useMemo(() => buildTenantSeoMetadata(site), [site]);
  const renderedHeadSnippet = useMemo(
    () => renderSocialMetaHeadTags(resolvedSeo),
    [resolvedSeo]
  );

  const updateSeoConfig = (patch: Partial<SiteSeoConfig>) => {
    const nextConfig: SiteSeoConfig = {
      ...seoConfig,
      ...patch,
    };
    const nextSite: SiteProject = {
      ...site,
      seoConfig: nextConfig,
      ...(patch.ogImageUrl !== undefined
        ? {
            advancedDesign: {
              fontScale: site.advancedDesign?.fontScale ?? 'normal',
              sectionSpacing: site.advancedDesign?.sectionSpacing ?? 'comfortable',
              customNavLinks: site.advancedDesign?.customNavLinks ?? [],
              customFooterText: site.advancedDesign?.customFooterText ?? '',
              ...site.advancedDesign,
              ogImageUrl: patch.ogImageUrl,
            },
          }
        : {}),
    };
    onChangeSite(nextSite);
  };

  const handleSave = async () => {
    if (readOnly) {
      onNotify(
        lang === 'id'
          ? 'Mode Baca-Saja: perubahan SEO tidak dapat disimpan.'
          : 'View-Only Mode: SEO changes cannot be saved.'
      );
      return;
    }
    if (canonicalIsInvalid) {
      onNotify(
        lang === 'id'
          ? 'Canonical URL tidak valid. Gunakan format https://domain-anda.com/.'
          : 'Invalid Canonical URL. Please enter a valid https:// URL.'
      );
      return;
    }
    setSaving(true);
    try {
      await onSaveNow(site);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyHeadTags = async () => {
    try {
      await navigator.clipboard.writeText(renderedHeadSnippet);
      setCopiedMeta(true);
      setTimeout(() => setCopiedMeta(false), 1800);
    } catch {
      onNotify(lang === 'id' ? 'Gagal menyalin tag meta.' : 'Failed to copy meta tags.');
    }
  };

  const titleCount = (site.seoTitle || '').length;
  const descCount = (site.seoDescription || '').length;
  const ogImageValue = seoConfig.ogImageUrl ?? site.advancedDesign?.ogImageUrl ?? '';

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Header & Save CTA */}
      <div className="p-4 sm:p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Konfigurasi SEO & Open Graph'
                : 'SEO & Open Graph Configuration'}
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {lang === 'id'
              ? 'Atur meta title, meta description, canonical URL, dan tag Open Graph kustom yang langsung tercermin di renderer situs publik & pratinjau.'
              : 'Configure meta titles, descriptions, canonical URLs, and custom Open Graph tags reflected directly in the rendered site metadata.'}
          </p>
        </div>

        <button
          type="button"
          disabled={saving || readOnly || canonicalIsInvalid}
          onClick={() => void handleSave()}
          className="inline-flex items-center justify-center gap-2 px-4 min-h-[44px] sm:min-h-[38px] rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>
            {saving
              ? lang === 'id'
                ? 'Menyimpan...'
                : 'Saving...'
              : lang === 'id'
                ? 'Simpan Pengaturan SEO'
                : 'Save SEO Settings'}
          </span>
        </button>
      </div>

      {/* Section 1: Core Search Engine Meta Tags */}
      <div className="p-4 sm:p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{lang === 'id' ? 'Metadata Mesin Pencari' : 'Search Engine Metadata'}</span>
          </h3>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {site.hostname}
          </span>
        </div>

        {/* Meta Title */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="seo-meta-title"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {lang === 'id' ? 'Meta Title (<title>)' : 'Meta Title (<title>)'}
            </label>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                titleCount > 65
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {titleCount} / 60
            </span>
          </div>
          <input
            id="seo-meta-title"
            type="text"
            maxLength={140}
            value={site.seoTitle}
            onChange={(e) => onChangeSite({ ...site, seoTitle: e.target.value })}
            placeholder={`${site.name} · ${site.hostname}`}
            className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm sm:text-xs text-slate-900 dark:text-white"
          />
        </div>

        {/* Meta Description */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label
              htmlFor="seo-meta-desc"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {lang === 'id' ? 'Meta Description' : 'Meta Description'}
            </label>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                descCount > 165
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {descCount} / 160
            </span>
          </div>
          <textarea
            id="seo-meta-desc"
            rows={3}
            maxLength={260}
            value={site.seoDescription}
            onChange={(e) => onChangeSite({ ...site, seoDescription: e.target.value })}
            placeholder={
              lang === 'id'
                ? 'Ringkasan 1–2 kalimat yang jelas mengenai isi situs Anda untuk Google dan media sosial.'
                : 'Clear 1–2 sentence summary of your site for Google and social media cards.'
            }
            className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm sm:text-xs text-slate-900 dark:text-white"
          />
        </div>

        {/* Canonical URL + Keywords */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="seo-canonical-url"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {lang === 'id' ? 'Canonical URL (<link rel="canonical">)' : 'Canonical URL'}
              </label>
              {rawCanonicalInput && (
                <button
                  type="button"
                  onClick={() => updateSeoConfig({ canonicalUrl: '' })}
                  className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{lang === 'id' ? 'Reset Default' : 'Reset Default'}</span>
                </button>
              )}
            </div>
            <input
              id="seo-canonical-url"
              type="url"
              value={rawCanonicalInput}
              onChange={(e) => updateSeoConfig({ canonicalUrl: e.target.value })}
              placeholder={defaultCanonical}
              className={`w-full px-3 py-2.5 sm:py-2 rounded-lg border font-mono text-xs bg-[#FAFAFA] dark:bg-[#0B0D11] text-slate-900 dark:text-white ${
                canonicalIsInvalid
                  ? 'border-red-500 focus:ring-red-500'
                  : 'border-slate-200 dark:border-[#2A303E]'
              }`}
            />
            {canonicalIsInvalid ? (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>
                  {lang === 'id'
                    ? 'Harus berupa URL HTTPS yang valid (contoh: https://domain.com/).'
                    : 'Must be a valid absolute HTTPS URL (e.g. https://domain.com/).'}
                </span>
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'id'
                  ? `Aktif: ${resolvedSeo.canonicalUrl}`
                  : `Effective: ${resolvedSeo.canonicalUrl}`}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="seo-keywords"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              {lang === 'id'
                ? 'Kata Kunci Meta (pisahkan dengan koma)'
                : 'Meta Keywords (comma-separated)'}
            </label>
            <input
              id="seo-keywords"
              type="text"
              maxLength={240}
              value={seoConfig.keywords ?? ''}
              onChange={(e) => updateSeoConfig({ keywords: e.target.value })}
              placeholder="web builder, blog indonesia, umkm"
              className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm sm:text-xs text-slate-900 dark:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Maksimal 12 kata kunci yang relevan dengan topik situs.'
                : 'Up to 12 concise keywords describing your site.'}
            </p>
          </div>
        </div>

        {/* Robots Indexing Toggle */}
        <label className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(seoConfig.noIndex)}
            onChange={(e) => updateSeoConfig({ noIndex: e.target.checked })}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <EyeOff className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {lang === 'id'
                  ? 'Sembunyikan situs dari mesin pencari (noindex, nofollow)'
                  : 'Discourage search engine indexing (noindex, nofollow)'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {lang === 'id'
                ? 'Aktifkan jika situs ini hanya untuk keperluan internal atau kampanye tertutup.'
                : 'Enable if this site is meant for private campaigns or internal links only.'}
            </p>
          </div>
        </label>
      </div>

      {/* Section 2: Custom Open Graph & Twitter Card Tags */}
      <div className="p-4 sm:p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Share2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? 'Tag Open Graph (og:*) & Twitter / X Card Kustom'
                : 'Custom Open Graph (og:*) & Twitter / X Card Tags'}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Kosongkan bidang opsional agar otomatis mewarisi Meta Title dan Meta Description utama.'
              : 'Leave optional override fields blank to automatically inherit your primary Meta Title and Meta Description.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="seo-og-title"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              Custom og:title
            </label>
            <input
              id="seo-og-title"
              type="text"
              maxLength={140}
              value={seoConfig.ogTitle ?? ''}
              onChange={(e) => updateSeoConfig({ ogTitle: e.target.value })}
              placeholder={site.seoTitle || site.name}
              className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm sm:text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="seo-og-sitename"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              og:site_name
            </label>
            <input
              id="seo-og-sitename"
              type="text"
              maxLength={80}
              value={seoConfig.ogSiteName ?? ''}
              onChange={(e) => updateSeoConfig({ ogSiteName: e.target.value })}
              placeholder={site.name}
              className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm sm:text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="seo-og-desc"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
          >
            Custom og:description
          </label>
          <textarea
            id="seo-og-desc"
            rows={2}
            maxLength={260}
            value={seoConfig.ogDescription ?? ''}
            onChange={(e) => updateSeoConfig({ ogDescription: e.target.value })}
            placeholder={site.seoDescription || resolvedSeo.description}
            className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-sm sm:text-xs text-slate-900 dark:text-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="seo-og-type"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              og:type
            </label>
            <select
              id="seo-og-type"
              value={seoConfig.ogType ?? 'website'}
              onChange={(e) => updateSeoConfig({ ogType: e.target.value as SeoOgType })}
              className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
            >
              <option value="website">website</option>
              <option value="article">article</option>
              <option value="product">product</option>
              <option value="profile">profile</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="seo-twitter-card"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              twitter:card
            </label>
            <select
              id="seo-twitter-card"
              value={seoConfig.twitterCard ?? 'summary_large_image'}
              onChange={(e) =>
                updateSeoConfig({ twitterCard: e.target.value as SeoTwitterCardType })
              }
              className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
            >
              <option value="summary_large_image">summary_large_image</option>
              <option value="summary">summary</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="seo-twitter-handle"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              twitter:site (@handle)
            </label>
            <input
              id="seo-twitter-handle"
              type="text"
              maxLength={32}
              value={seoConfig.twitterHandle ?? ''}
              onChange={(e) => updateSeoConfig({ twitterHandle: e.target.value })}
              placeholder="@brandanda"
              className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Custom OG Image URL + Asset Picker */}
        <div className="space-y-1.5">
          <label
            htmlFor="seo-og-image"
            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
          >
            Custom og:image URL (1200×630)
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <input
              id="seo-og-image"
              type="url"
              value={ogImageValue}
              onChange={(e) => updateSeoConfig({ ogImageUrl: e.target.value })}
              placeholder={`https://${site.hostname}/api/og?host=${site.hostname}`}
              className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white"
            />
            {imageAssets.length > 0 && (
              <select
                aria-label={lang === 'id' ? 'Pilih gambar OG dari aset' : 'Pick OG image from assets'}
                value=""
                onChange={(e) => {
                  if (e.target.value) updateSeoConfig({ ogImageUrl: e.target.value });
                }}
                className="w-full px-3 py-2.5 sm:py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="">
                  {lang === 'id'
                    ? 'Pilih gambar og:image dari Manajer Aset...'
                    : 'Pick og:image from Asset Manager...'}
                </option>
                {imageAssets.map((asset) => (
                  <option key={asset.id} value={asset.url}>
                    {asset.filename}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Generated <head> Tags Inspector */}
        <div className="pt-2 border-t border-slate-200 dark:border-[#232732]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowHeadCode((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>
                {showHeadCode
                  ? lang === 'id'
                    ? 'Sembunyikan Output Tag <head>'
                    : 'Hide Generated <head> Tags'
                  : lang === 'id'
                    ? 'Inspeksi Output Tag <head> Terpasang'
                    : 'Inspect Rendered <head> Metadata Tags'}
              </span>
            </button>
            {showHeadCode && (
              <button
                type="button"
                onClick={() => void handleCopyHeadTags()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] cursor-pointer"
              >
                {copiedMeta ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedMeta ? 'Disalin' : 'Salin HTML'}</span>
              </button>
            )}
          </div>
          {showHeadCode && (
            <pre className="mt-2.5 p-3 rounded-lg bg-slate-950 text-slate-200 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-60">
              {renderedHeadSnippet}
            </pre>
          )}
        </div>
      </div>

      {/* Section 3: Live Social Share & Google SERP Preview */}
      <SocialSharePreviewCard
        lang={lang}
        site={site}
        siteMedia={siteMedia}
        onChangeSite={onChangeSite}
      />
    </div>
  );
}
