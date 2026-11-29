'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  CircleAlert,
  Globe,
  Image as ImageIcon,
  MessageCircle,
  Search,
  Share2,
  Sparkles,
} from 'lucide-react';
import {
  buildTenantSeoMetadata,
  evaluateSeoReadiness,
} from '@/lib/seoEngine';
import type { Language, SiteMediaAsset, SiteProject } from '@/lib/types';

interface SocialSharePreviewCardProps {
  lang: Language;
  site: SiteProject;
  siteMedia: SiteMediaAsset[];
  onChangeSite: (nextSite: SiteProject) => void;
}

type PreviewPlatform = 'whatsapp' | 'facebook' | 'google';

export function SocialSharePreviewCard({
  lang,
  site,
  siteMedia,
  onChangeSite,
}: SocialSharePreviewCardProps) {
  const [platform, setPlatform] = useState<PreviewPlatform>('whatsapp');
  const [selectedPostSlug, setSelectedPostSlug] = useState<string>('');

  const publishedPosts = site.posts.filter((p) => p.status === 'published');
  const imageAssets = siteMedia.filter(
    (m) => !m.deletedAt && (m.assetKind === 'image' || m.mimeType.startsWith('image/'))
  );

  // Use relative origin for live preview images inside the studio so local `/api/og` and `/api/site-icon` render immediately
  const originForPreview =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : `https://${site.hostname}`;

  const seo = buildTenantSeoMetadata(site, {
    postSlug: selectedPostSlug || undefined,
    origin: originForPreview,
  });
  const readiness = evaluateSeoReadiness(site);

  const currentFavicon = site.advancedDesign?.faviconUrl || '';
  const currentOgImage = site.seoConfig?.ogImageUrl || site.advancedDesign?.ogImageUrl || '';

  const updateBrandAsset = (patch: { faviconUrl?: string; ogImageUrl?: string }) => {
    onChangeSite({
      ...site,
      ...(patch.ogImageUrl !== undefined
        ? {
            seoConfig: {
              ...site.seoConfig,
              ogImageUrl: patch.ogImageUrl,
            },
          }
        : {}),
      advancedDesign: {
        fontScale: site.advancedDesign?.fontScale ?? 'normal',
        sectionSpacing: site.advancedDesign?.sectionSpacing ?? 'comfortable',
        customNavLinks: site.advancedDesign?.customNavLinks ?? [],
        customFooterText: site.advancedDesign?.customFooterText ?? '',
        ...site.advancedDesign,
        faviconUrl: patch.faviconUrl !== undefined ? patch.faviconUrl : currentFavicon,
        ogImageUrl: patch.ogImageUrl !== undefined ? patch.ogImageUrl : currentOgImage,
      },
    });
  };

  return (
    <div className="p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5">
      {/* Header + SEO Score */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Share2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? 'Logo/Favicon & Kartu Share Sosial Media (WA, Telegram, LINE, IG, FB)'
                : 'Favicon/Logo & Social Share Cards (WA, Telegram, LINE, IG, FB)'}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Atur ikon situs dan gambar sampul OpenGraph. Jika dikosongkan, sistem otomatis mengambil gambar artikel/produk atau membuat kartu PNG 1200×630 secara otomatis.'
              : 'Configure site icon and OpenGraph cover image. When blank, we automatically use your article/product cover or generate a crisp 1200×630 PNG card.'}
          </p>
        </div>

        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span className="text-[11px] text-slate-500 dark:text-slate-400">SEO Score</span>
          <span className="font-mono text-xs font-bold tabular-nums text-slate-900 dark:text-white">
            {readiness.score}/100
          </span>
        </div>
      </div>

      {/* Favicon & OG Image Inputs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {lang === 'id'
              ? 'Favicon / Avatar Logo Situs (URL HTTPS atau Aset)'
              : 'Site Favicon / Logo Avatar (HTTPS URL or Asset)'}
          </label>
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={seo.favicon.url}
              alt={site.name}
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-[#2A303E] object-cover shrink-0 bg-slate-100 dark:bg-[#1B202C]"
            />
            <input
              type="url"
              value={currentFavicon}
              onChange={(e) => updateBrandAsset({ faviconUrl: e.target.value })}
              placeholder={`Otomatis: /api/site-icon?host=${site.hostname}`}
              className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white"
            />
          </div>
          {imageAssets.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) updateBrandAsset({ faviconUrl: e.target.value });
              }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px] text-slate-600 dark:text-slate-300"
            >
              <option value="">
                {lang === 'id'
                  ? 'Pilih Favicon dari Manajer Aset...'
                  : 'Pick Favicon from Asset Manager...'}
              </option>
              {imageAssets.map((asset) => (
                <option key={asset.id} value={asset.url}>
                  {asset.filename}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {lang === 'id'
              ? 'Gambar Pratinjau Sosial (og:image 1200×630)'
              : 'Social Share Cover Image (og:image 1200×630)'}
          </label>
          <input
            type="url"
            value={currentOgImage}
            onChange={(e) => updateBrandAsset({ ogImageUrl: e.target.value })}
            placeholder={`Otomatis: gambar artikel/blok atau kartu PNG ${site.hostname}`}
            className="w-full min-w-0 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white"
          />
          {imageAssets.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) updateBrandAsset({ ogImageUrl: e.target.value });
              }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px] text-slate-600 dark:text-slate-300"
            >
              <option value="">
                {lang === 'id'
                  ? 'Pilih Gambar OG dari Manajer Aset...'
                  : 'Pick OG Image from Asset Manager...'}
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

      {/* Preview Target Controls (Homepage vs Specific Blog Post + Platform Switcher) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-[#232732]">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11]">
          {(
            [
              ['whatsapp', MessageCircle, 'WA / Telegram'],
              ['facebook', ImageIcon, 'FB / LINE / IG'],
              ['google', Search, 'Google Search'],
            ] as const
          ).map(([key, Icon, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPlatform(key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                platform === key
                  ? 'bg-white dark:bg-[#1A1F2B] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {publishedPosts.length > 0 && (
          <select
            aria-label="Pilih halaman atau artikel untuk pratinjau share"
            value={selectedPostSlug}
            onChange={(e) => setSelectedPostSlug(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] text-slate-700 dark:text-slate-200 max-w-full"
          >
            <option value="">
              {lang === 'id' ? 'Beranda Situs (/)' : 'Site Homepage (/)'}
            </option>
            {publishedPosts.map((post) => (
              <option key={post.id} value={post.slug}>
                /post/{post.slug} — {post.title.slice(0, 36)}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Live Social Share Preview Canvas */}
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732]">
        {platform === 'whatsapp' && (
          <div className="max-w-sm rounded-xl overflow-hidden bg-[#E7FFDB] dark:bg-[#133529] border border-emerald-200 dark:border-emerald-900/60 p-2 space-y-2 shadow-xs">
            <div className="rounded-lg overflow-hidden bg-white dark:bg-[#13161C] border border-black/5 dark:border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={seo.ogImage.url}
                alt={seo.ogImage.alt}
                className="w-full aspect-[1200/630] object-cover bg-slate-900"
              />
              <div className="p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={seo.favicon.url}
                    alt=""
                    className="w-3.5 h-3.5 rounded-sm object-cover"
                  />
                  <span className="truncate">{site.hostname}</span>
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                  {seo.ogTitle}
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-snug">
                  {seo.ogDescription}
                </p>
              </div>
            </div>
            <div className="px-1 text-[11px] text-blue-700 dark:text-blue-300 underline break-all font-mono">
              {seo.canonicalUrl}
            </div>
          </div>
        )}

        {platform === 'facebook' && (
          <div className="max-w-md rounded-xl overflow-hidden bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#2A303E] shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={seo.ogImage.url}
              alt={seo.ogImage.alt}
              className="w-full aspect-[1200/630] object-cover bg-slate-900"
            />
            <div className="p-3.5 bg-slate-50 dark:bg-[#171B24] border-t border-slate-200 dark:border-[#232732] space-y-1">
              <div className="text-[10px] uppercase tracking-wider font-mono text-slate-500 dark:text-slate-400">
                {site.hostname}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                {seo.ogTitle}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                {seo.ogDescription}
              </p>
            </div>
          </div>
        )}

        {platform === 'google' && (
          <div className="max-w-xl rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#2A303E] p-4 space-y-1.5">
            <div className="flex items-center gap-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={seo.favicon.url}
                alt={site.name}
                className="w-6 h-6 rounded-full border border-slate-200 dark:border-[#2A303E] object-cover shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                  {seo.siteName}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {seo.canonicalUrl}
                </div>
              </div>
            </div>
            <div className="text-base font-semibold text-blue-700 dark:text-blue-400 leading-snug">
              {seo.title}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {seo.description}
            </p>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <Globe className="w-3.5 h-3.5 shrink-0" />
          <span>
            {lang === 'id' ? 'Sumber gambar OG aktif:' : 'Active OG image source:'}{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {seo.ogImage.source === 'post_cover'
                ? 'Gambar Sampul Artikel'
                : seo.ogImage.source === 'custom_og'
                  ? 'OG Image Kustom'
                  : seo.ogImage.source === 'site_content'
                    ? 'Gambar Konten Situs/Produk'
                    : 'Kartu PNG Otomatis (/api/og)'}
            </strong>
          </span>
        </div>
      </div>

      {/* SEO Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {readiness.checks.map((item) => (
          <div
            key={item.key}
            className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]"
          >
            {item.passed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <CircleAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {lang === 'id' ? item.labelId : item.labelEn}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                {lang === 'id' ? item.hintId : item.hintEn}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
