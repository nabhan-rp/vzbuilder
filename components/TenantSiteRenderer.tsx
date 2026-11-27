'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ExternalLink,
  Rss,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildSandboxedAdSrcDoc,
  buildSandboxedCodeSrcDoc,
} from '@/lib/codeValidator';
import { sanitizeHref, sanitizeMediaImageUrl } from '@/lib/domainRules';
import {
  DEFAULT_ADVANCED_DESIGN,
  resolveBlogSettings,
  resolveBuilderSettings,
  resolveBusinessSettings,
} from '@/lib/templates';
import type {
  AdSlotPlacement,
  AnalyticsEventRecord,
  BlogPost,
  MarketplaceProduct,
  SiteProject,
} from '@/lib/types';

function estimateReadMinutes(post: BlogPost): number {
  const words = `${post.title} ${post.excerpt} ${post.content}`
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

interface TenantSiteRendererProps {
  site: SiteProject;
  compactFrame?: boolean;
  onExitPreview?: () => void;
}

function SimpleSafeMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-3 text-sm sm:text-base leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="font-display text-base font-semibold pt-2">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="font-display text-lg font-bold pt-3">
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (trimmed.startsWith('- ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span aria-hidden="true" className="opacity-60">
                •
              </span>
              <span>{trimmed.slice(2)}</span>
            </div>
          );
        }
        return <p key={idx}>{trimmed}</p>;
      })}
    </div>
  );
}

export function TenantSiteRenderer({
  site,
  compactFrame = false,
  onExitPreview,
}: TenantSiteRendererProps) {
  const [activePost, setActivePost] = useState<BlogPost | null>(null);
  const [cart, setCart] = useState<Array<{ product: MarketplaceProduct; qty: number }>>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutDone, setCheckoutDone] = useState(false);

  const isDark = site.theme.surfaceMode === 'dark';
  const accent = /^#[0-9a-fA-F]{6}$/.test(site.theme.accentHex)
    ? site.theme.accentHex
    : '#2563EB';
  const radiusClass =
    site.theme.borderRadius === 'sharp'
      ? 'rounded-md'
      : site.theme.borderRadius === 'soft'
        ? 'rounded-2xl'
        : 'rounded-xl';

  const fontClass =
    site.theme.fontStyle === 'mono'
      ? 'font-mono'
      : site.theme.fontStyle === 'editorial'
        ? 'tracking-normal'
        : 'tracking-tight';

  // Strictly resolve ONLY the active service's isolated template settings
  const builderCfg = site.service === 'builder' ? resolveBuilderSettings(site) : null;
  const businessCfg = site.service === 'business' ? resolveBusinessSettings(site) : null;
  const blogCfg = site.service === 'blog' ? resolveBlogSettings(site) : null;

  const containerWidthClass =
    builderCfg?.containerWidth === 'compact'
      ? 'max-w-3xl'
      : builderCfg?.containerWidth === 'wide'
        ? 'max-w-6xl'
        : 'max-w-5xl';

  const showHeaderRss =
    site.rssEnabled && (blogCfg ? blogCfg.showRssButton : true);

  const primaryCtaStyle =
    builderCfg?.ctaStyle === 'outline'
      ? {
          color: accent,
          borderColor: accent,
          backgroundColor: 'transparent',
        }
      : {
          backgroundColor: accent,
          color: '#FFFFFF',
        };
  const primaryCtaBorderClass =
    builderCfg?.ctaStyle === 'outline' ? 'border-2' : '';

  const publishedPosts = site.posts.filter((p) => p.status === 'published');
  const activeProducts = site.products.filter((p) => p.status === 'active');

  const advDesign = {
    ...DEFAULT_ADVANCED_DESIGN,
    ...(site.advancedDesign ?? {}),
  };
  const customBg =
    advDesign.customBgHex && /^#[0-9a-fA-F]{6}$/.test(advDesign.customBgHex)
      ? advDesign.customBgHex
      : undefined;
  const customText =
    advDesign.customTextHex && /^#[0-9a-fA-F]{6}$/.test(advDesign.customTextHex)
      ? advDesign.customTextHex
      : undefined;
  const customSurface =
    advDesign.customSurfaceHex && /^#[0-9a-fA-F]{6}$/.test(advDesign.customSurfaceHex)
      ? advDesign.customSurfaceHex
      : undefined;

  const fontScaleClass =
    advDesign.fontScale === 'compact'
      ? 'text-[13px]'
      : advDesign.fontScale === 'relaxed'
        ? 'text-[17px]'
        : '';

  const spacingClass =
    advDesign.sectionSpacing === 'compact'
      ? 'py-6 space-y-8'
      : advDesign.sectionSpacing === 'airy'
        ? 'py-14 space-y-16'
        : 'py-10 space-y-12';

  const trackFirstParty = (eventType: AnalyticsEventRecord['eventType'], path = '/') => {
    if (compactFrame) return;
    if (site.analyticsConfig?.enabled === false) return;
    try {
      void fetch('/api/analytics/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteId: site.id,
          path,
          eventType,
        }),
        keepalive: true,
      });
    } catch {
      // ignore offline beacon failures
    }
  };

  const renderAdsForPlacement = (placement: AdSlotPlacement) => {
    if (!site.adsConfig?.enabled) return null;
    const slots = (site.adsConfig.slots ?? []).filter(
      (s) => s.enabled && s.provider === 'external' && s.placement === placement && s.codeHtml.trim()
    );
    if (slots.length === 0) return null;
    return (
      <div className="space-y-3">
        {slots.map((slot) => (
          <div
            key={slot.id}
            className={`overflow-hidden border ${radiusClass} ${
              isDark ? 'border-[#232732] bg-[#13161C]' : 'border-slate-200 bg-white'
            }`}
          >
            <iframe
              title={slot.label}
              sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
              srcDoc={buildSandboxedAdSrcDoc(slot.codeHtml, slot.maxHeightPx)}
              style={{ height: `${slot.maxHeightPx}px` }}
              className="w-full block bg-transparent"
            />
          </div>
        ))}
      </div>
    );
  };

  const addToCart = (product: MarketplaceProduct) => {
    setCheckoutDone(false);
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [...prev, { product, qty: 1 }];
    });
    setCartOpen(true);
    trackFirstParty('cart_add', `/product/${product.sku.toLowerCase()}`);
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.product.priceIdr * item.qty, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const visibleBlocks = site.blocks.filter((b) => b.visible);

  return (
    <div
      style={{
        ...(customBg ? { backgroundColor: customBg } : {}),
        ...(customText ? { color: customText } : {}),
      }}
      className={`${
        isDark ? 'bg-[#0B0D11] text-slate-100' : 'bg-[#FAFAFA] text-slate-900'
      } ${fontScaleClass} ${compactFrame ? 'min-h-[600px]' : 'min-h-screen'} flex flex-col`}
    >
      {/* Tenant Site Top Navigation */}
      <header
        className={`border-b ${
          isDark
            ? 'border-[#232732] bg-[#13161C]'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className={`${containerWidthClass} mx-auto px-5 py-4 flex items-center justify-between gap-4`}>
          <div className="flex items-center gap-3 min-w-0">
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border ${radiusClass} transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isDark
                    ? 'border-[#2D3342] text-slate-200 hover:bg-[#1C202B]'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Studio</span>
              </button>
            )}
            <span className="font-display font-bold text-base truncate">
              {site.name}
            </span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {advDesign.customNavLinks.length > 0 && (
              <nav aria-label="Navigasi situs" className="hidden md:flex items-center gap-3 text-xs font-medium">
                {advDesign.customNavLinks.map((lnk, idx) => (
                  <a
                    key={lnk.id || `${lnk.label}-${idx}`}
                    href={sanitizeHref(lnk.href)}
                    className="hover:underline opacity-85 hover:opacity-100"
                  >
                    {lnk.label}
                  </a>
                ))}
              </nav>
            )}
            <span
              className="hidden sm:inline font-mono text-xs truncate max-w-[240px]"
              style={{ color: accent }}
            >
              https://{site.customDomains?.find((d) => d.isPrimary && d.status === 'verified')?.hostname ?? site.hostname}
            </span>
            {showHeaderRss && (
              <a
                href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Rss className="w-3.5 h-3.5" />
                <span>RSS</span>
              </a>
            )}
            {site.service === 'business' && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white ${radiusClass} whitespace-nowrap shrink-0 cursor-pointer`}
                style={{ backgroundColor: accent }}
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span className="tabular-nums">Keranjang ({cartCount})</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex-1 ${containerWidthClass} w-full mx-auto px-5 ${spacingClass}`}>
        {renderAdsForPlacement('header_banner')}
        {activePost ? (
          <article
            className={`p-6 sm:p-8 border ${radiusClass} ${
              isDark
                ? 'bg-[#13161C] border-[#232732]'
                : 'bg-white border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setActivePost(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium mb-6 cursor-pointer hover:underline"
              style={{ color: accent }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke daftar artikel</span>
            </button>
            <div className="flex flex-wrap items-center gap-2 text-xs opacity-70 mb-3 font-mono">
              {(!blogCfg || blogCfg.showAuthorMeta) && (
                <>
                  <span>{activePost.authorName}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{(activePost.publishedAt ?? activePost.updatedAt).slice(0, 10)}</span>
              {(!blogCfg || blogCfg.showReadingTime) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">~{estimateReadMinutes(activePost)} mnt baca</span>
                </>
              )}
              {(!blogCfg || blogCfg.showAuthorMeta) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activePost.source === 'cron_autopost'
                      ? 'Auto-Post Cron'
                      : activePost.source === 'webhook'
                        ? 'Webhook'
                        : 'Manual'}
                  </span>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-balance mb-4">
              {activePost.title}
            </h1>
            <p className="text-sm sm:text-base opacity-80 mb-6 pb-6 border-b border-current/10">
              {activePost.excerpt}
            </p>
            {sanitizeMediaImageUrl(activePost.imageUrl) && (
              <div className={`mb-6 overflow-hidden border border-current/10 ${radiusClass}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sanitizeMediaImageUrl(activePost.imageUrl)!}
                  alt={activePost.title}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[380px] object-cover"
                />
              </div>
            )}
            <SimpleSafeMarkdown text={activePost.content} />
          </article>
        ) : (
          visibleBlocks.map((block, blockIdx) => {
            const sectionPrefix =
              builderCfg?.showSectionIndex && block.type !== 'hero'
                ? `${String(blockIdx).padStart(2, '0')} · `
                : '';

            if (block.type === 'hero') {
              const isCenteredHero =
                builderCfg
                  ? builderCfg.heroVariant === 'centered'
                  : block.alignment === 'center';
              const isEditorialHero = builderCfg?.heroVariant === 'editorial';
              const isSplitHero =
                builderCfg?.heroVariant === 'split' &&
                Boolean(sanitizeMediaImageUrl(block.imageUrl));

              return (
                <section
                  key={block.id}
                  className={`py-8 sm:py-12 ${
                    isCenteredHero ? 'text-center max-w-3xl mx-auto' : ''
                  } ${
                    isEditorialHero
                      ? 'border-t-2 pt-8'
                      : ''
                  }`}
                  style={isEditorialHero ? { borderColor: accent } : undefined}
                >
                  <div
                    className={
                      isSplitHero
                        ? 'grid grid-cols-1 md:grid-cols-12 gap-8 items-center'
                        : ''
                    }
                  >
                    <div className={isSplitHero ? 'md:col-span-7' : ''}>
                      {block.eyebrow && (
                        <p
                          className="font-mono text-xs font-medium mb-3"
                          style={{ color: accent }}
                        >
                          {block.eyebrow}
                        </p>
                      )}
                      <h1
                        className={`font-display text-3xl sm:text-4xl font-bold text-balance leading-tight ${fontClass}`}
                      >
                        {block.heading}
                      </h1>
                      {block.subheading && (
                        <p
                          className={`mt-4 text-base sm:text-lg leading-relaxed ${
                            isDark ? 'text-slate-300' : 'text-slate-600'
                          } ${isCenteredHero ? 'mx-auto max-w-2xl' : 'max-w-2xl'}`}
                        >
                          {block.subheading}
                        </p>
                      )}
                      {(block.ctaLabel || block.secondaryCtaLabel) && (
                        <div
                          className={`mt-6 flex flex-wrap items-center gap-3 ${
                            isCenteredHero ? 'justify-center' : ''
                          }`}
                        >
                          {block.ctaLabel && (
                            <a
                              href={sanitizeHref(block.ctaHref)}
                              className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold ${primaryCtaBorderClass} ${radiusClass} transition-opacity hover:opacity-90 whitespace-nowrap shrink-0`}
                              style={primaryCtaStyle}
                            >
                              <span>{block.ctaLabel}</span>
                            </a>
                          )}
                          {block.secondaryCtaLabel && (
                            <a
                              href={sanitizeHref(
                                site.rssEnabled
                                  ? `/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`
                                  : '#catalog'
                              )}
                              className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium border ${radiusClass} whitespace-nowrap shrink-0 ${
                                isDark
                                  ? 'border-[#2D3342] text-slate-200 hover:bg-[#1A1F2B]'
                                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span>{block.secondaryCtaLabel}</span>
                            </a>
                          )}
                        </div>
                      )}
                    </div>

                    {sanitizeMediaImageUrl(block.imageUrl) && (
                      <div
                        className={`${
                          isSplitHero ? 'md:col-span-5' : 'mt-8'
                        } overflow-hidden border ${radiusClass} ${
                          isDark ? 'border-[#232732]' : 'border-slate-200'
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={sanitizeMediaImageUrl(block.imageUrl)!}
                          alt={block.heading}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-[420px] object-cover"
                        />
                      </div>
                    )}
                  </div>
                </section>
              );
            }

            if (block.type === 'blog_feed') {
              const feedLayout = blogCfg?.feedLayout ?? 'grid';
              const showReadTime = blogCfg ? blogCfg.showReadingTime : true;
              const showAuthor = blogCfg ? blogCfg.showAuthorMeta : true;
              const showTags = blogCfg ? blogCfg.showTags : true;

              const renderPostCard = (post: BlogPost, isLeadMagazine = false) => (
                <article
                  key={post.id}
                  className={`p-5 border ${radiusClass} flex flex-col justify-between ${
                    isLeadMagazine ? 'md:col-span-2 sm:p-6' : ''
                  } ${
                    isDark
                      ? 'bg-[#13161C] border-[#232732]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    {sanitizeMediaImageUrl(post.imageUrl) && (
                      <div className="mb-4 -mx-5 -mt-5 overflow-hidden border-b border-current/10">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={sanitizeMediaImageUrl(post.imageUrl)!}
                          alt={post.title}
                          referrerPolicy="no-referrer"
                          className={`w-full ${isLeadMagazine ? 'h-56' : 'h-40'} object-cover`}
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono opacity-65 mb-2">
                      <span>{(post.publishedAt ?? post.updatedAt).slice(0, 10)}</span>
                      {showReadTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">~{estimateReadMinutes(post)} mnt</span>
                        </>
                      )}
                      {showAuthor && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{post.authorName}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {post.source === 'cron_autopost'
                              ? 'Auto-Post'
                              : post.source === 'webhook'
                                ? 'Webhook'
                                : 'Editorial'}
                          </span>
                        </>
                      )}
                    </div>
                    <h3
                      className={`font-display ${
                        isLeadMagazine ? 'text-xl sm:text-2xl' : 'text-lg'
                      } font-semibold leading-snug`}
                    >
                      {post.title}
                    </h3>
                    <p
                      className={`mt-2 text-sm leading-relaxed ${
                        isDark ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {post.excerpt}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-current/10 flex items-center justify-between text-xs gap-2">
                    <span className="opacity-65 truncate">
                      {showTags ? post.tags.join(' · ') : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePost(post);
                        trackFirstParty('article_read', `/post/${post.slug}`);
                      }}
                      className="inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:underline"
                      style={{ color: accent }}
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Baca</span>
                    </button>
                  </div>
                </article>
              );

              return (
                <section key={block.id} id="blog-feed" className="space-y-5">
                  <div>
                    {(block.eyebrow || sectionPrefix) && (
                      <p className="font-mono text-xs mb-1" style={{ color: accent }}>
                        {sectionPrefix}
                        {block.eyebrow ?? ''}
                      </p>
                    )}
                    <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
                    {block.subheading && (
                      <p className={`mt-1 text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        {block.subheading}
                      </p>
                    )}
                  </div>

                  {publishedPosts.length === 0 ? (
                    <div
                      className={`p-6 border ${radiusClass} text-sm ${
                        isDark
                          ? 'bg-[#13161C] border-[#232732] text-slate-400'
                          : 'bg-white border-slate-200 text-slate-500'
                      }`}
                    >
                      Belum ada artikel yang terbit. Jadwalkan atau tulis artikel di Go-Blog Studio.
                    </div>
                  ) : feedLayout === 'list' ? (
                    <div className="space-y-4">
                      {publishedPosts.map((post) => renderPostCard(post, false))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      {publishedPosts.map((post, idx) =>
                        renderPostCard(post, feedLayout === 'magazine' && idx === 0)
                      )}
                    </div>
                  )}
                </section>
              );
            }

            if (block.type === 'catalog') {
              const catalogCols = businessCfg?.catalogColumns ?? 3;
              const showStock = businessCfg ? businessCfg.showStockCount : true;
              const showSku = businessCfg ? businessCfg.showSku : true;
              const buyLabel = businessCfg?.buyButtonLabel || 'Tambah ke Keranjang';
              const promoBanner = businessCfg?.promoBanner?.trim() || '';
              const gridColsClass =
                compactFrame || catalogCols === 2
                  ? 'sm:grid-cols-2'
                  : 'md:grid-cols-3';

              return (
                <section key={block.id} id="catalog" className="space-y-5">
                  <div>
                    {(block.eyebrow || sectionPrefix) && (
                      <p className="font-mono text-xs mb-1" style={{ color: accent }}>
                        {sectionPrefix}
                        {block.eyebrow ?? ''}
                      </p>
                    )}
                    <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
                    {block.subheading && (
                      <p className={`mt-1 text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                        {block.subheading}
                      </p>
                    )}
                  </div>

                  {promoBanner && (
                    <div
                      className={`px-4 py-2.5 border text-xs font-medium ${radiusClass}`}
                      style={{
                        borderColor: accent,
                        color: isDark ? '#F8FAFC' : '#0F172A',
                        backgroundColor: isDark
                          ? 'rgba(255,255,255,0.04)'
                          : 'rgba(15,23,42,0.03)',
                      }}
                    >
                      {promoBanner}
                    </div>
                  )}

                  {activeProducts.length === 0 ? (
                    <div
                      className={`p-6 border ${radiusClass} text-sm ${
                        isDark
                          ? 'bg-[#13161C] border-[#232732] text-slate-400'
                          : 'bg-white border-slate-200 text-slate-500'
                      }`}
                    >
                      Belum ada produk aktif. Tambahkan produk di VZ Business Studio atau melalui Auto-Post.
                    </div>
                  ) : (
                    <div className={`grid grid-cols-1 ${gridColsClass} gap-5`}>
                      {activeProducts.map((product) => (
                        <div
                          key={product.id}
                          className={`p-5 border ${radiusClass} flex flex-col justify-between ${
                            isDark
                              ? 'bg-[#13161C] border-[#232732]'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <div>
                            {sanitizeMediaImageUrl(product.imageUrl) && (
                              <div className="mb-4 -mx-5 -mt-5 overflow-hidden border-b border-current/10">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={sanitizeMediaImageUrl(product.imageUrl)!}
                                  alt={product.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-40 object-cover"
                                />
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2 text-xs font-mono opacity-65 mb-2">
                              <span>{product.category}</span>
                              {showStock && (
                                <span className="tabular-nums">Stok {product.stock}</span>
                              )}
                            </div>
                            <h3 className="font-display text-base font-semibold leading-snug">
                              {product.name}
                            </h3>
                            <p
                              className={`mt-2 text-xs sm:text-sm leading-relaxed ${
                                isDark ? 'text-slate-300' : 'text-slate-600'
                              }`}
                            >
                              {product.summary}
                            </p>
                          </div>
                          <div className="mt-5 pt-4 border-t border-current/10 space-y-3">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-mono text-base font-bold tabular-nums">
                                Rp {product.priceIdr.toLocaleString('id-ID')}
                              </span>
                              {showSku && (
                                <span className="font-mono text-[11px] opacity-60">
                                  {product.sku}
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => addToCart(product)}
                              className={`w-full py-2 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white ${radiusClass} cursor-pointer transition-opacity hover:opacity-90`}
                              style={{ backgroundColor: accent }}
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>{buyLabel}</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            }

            if (block.type === 'features' || block.type === 'pricing' || block.type === 'testimonials') {
              return (
                <section key={block.id} id={block.type} className="space-y-5">
                  <div>
                    {(block.eyebrow || sectionPrefix) && (
                      <p className="font-mono text-xs mb-1" style={{ color: accent }}>
                        {sectionPrefix}
                        {block.eyebrow ?? ''}
                      </p>
                    )}
                      <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
                      {block.subheading && (
                        <p className={`mt-1 text-sm ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                          {block.subheading}
                        </p>
                      )}
                    </div>
                    <div
                      className={`grid grid-cols-1 ${
                        (block.items?.length ?? 0) === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'
                      } gap-5`}
                    >
                      {(block.items ?? []).map((item) => (
                        <div
                          key={item.id}
                          className={`p-5 border ${radiusClass} ${
                            isDark
                              ? 'bg-[#13161C] border-[#232732]'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          {item.meta && (
                            <p
                              className="font-mono text-xs font-semibold mb-2 tabular-nums"
                              style={{ color: accent }}
                            >
                              {item.meta}
                            </p>
                          )}
                          <h3 className="font-display text-base font-semibold">{item.title}</h3>
                          <p
                            className={`mt-2 text-sm leading-relaxed ${
                              isDark ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            {item.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }

              if (block.type === 'faq') {
                return (
                  <section key={block.id} id="faq" className="space-y-4">
                    <div>
                      {(block.eyebrow || sectionPrefix) && (
                        <p className="font-mono text-xs mb-1" style={{ color: accent }}>
                          {sectionPrefix}
                          {block.eyebrow ?? ''}
                        </p>
                      )}
                      <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
                    </div>
                    <div className="space-y-3">
                      {(block.items ?? []).map((item) => (
                        <div
                          key={item.id}
                          className={`p-5 border ${radiusClass} ${
                            isDark
                              ? 'bg-[#13161C] border-[#232732]'
                              : 'bg-white border-slate-200'
                          }`}
                        >
                          <h3 className="font-display text-sm sm:text-base font-semibold">
                            {item.title}
                          </h3>
                          <p
                            className={`mt-2 text-sm leading-relaxed ${
                              isDark ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            {item.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }

              if (block.type === 'cta') {
                return (
                  <section
                    key={block.id}
                    id="cta"
                    className={`p-8 border ${radiusClass} text-center ${
                      isDark
                        ? 'bg-[#13161C] border-[#232732]'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    {(block.eyebrow || sectionPrefix) && (
                      <p className="font-mono text-xs mb-2" style={{ color: accent }}>
                        {sectionPrefix}
                        {block.eyebrow ?? ''}
                      </p>
                    )}
                    <h2 className="font-display text-2xl font-bold text-balance">
                      {block.heading}
                    </h2>
                    {block.subheading && (
                      <p
                        className={`mt-2 text-sm max-w-xl mx-auto ${
                          isDark ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {block.subheading}
                      </p>
                    )}
                    {block.ctaLabel && (
                      <div className="mt-5">
                        <a
                          href={sanitizeHref(block.ctaHref)}
                          className={`inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold ${primaryCtaBorderClass} ${radiusClass}`}
                          style={primaryCtaStyle}
                        >
                          <span>{block.ctaLabel}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                  </section>
                );
              }

              return (
                <section
                  key={block.id}
                  className={`p-6 border ${radiusClass} ${
                    isDark
                      ? 'bg-[#13161C] border-[#232732]'
                      : 'bg-white border-slate-200'
                  }`}
                >
                  {(block.eyebrow || sectionPrefix) && (
                    <p className="font-mono text-xs mb-1" style={{ color: accent }}>
                      {sectionPrefix}
                      {block.eyebrow ?? ''}
                    </p>
                  )}
                  <h2 className="font-display text-xl font-bold mb-3">{block.heading}</h2>
                  {sanitizeMediaImageUrl(block.imageUrl) && (
                    <div className={`mb-4 overflow-hidden border border-current/10 ${radiusClass}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sanitizeMediaImageUrl(block.imageUrl)!}
                        alt={block.heading}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-[340px] object-cover"
                      />
                    </div>
                  )}
                  {block.body && <SimpleSafeMarkdown text={block.body} />}
                </section>
              );
            })
        )}

        {renderAdsForPlacement('in_content')}
        {renderAdsForPlacement('post_footer')}

        {/* Sandboxed Custom Code Section (if enabled by site owner) */}
        {site.customCode?.enabled &&
          (site.customCode.html.trim() ||
            site.customCode.css.trim() ||
            site.customCode.js.trim()) && (
            <section
              aria-label="Komponen Kode Kustom Terisolasi"
              className={`overflow-hidden border ${radiusClass} ${
                isDark ? 'border-[#232732] bg-[#13161C]' : 'border-slate-200 bg-white'
              }`}
              style={customSurface ? { backgroundColor: customSurface } : undefined}
            >
              <iframe
                title={`Kode Kustom ${site.name}`}
                sandbox="allow-scripts"
                srcDoc={buildSandboxedCodeSrcDoc({
                  html: site.customCode.html,
                  css: site.customCode.css,
                  js: site.customCode.js,
                  channelId: `tenant_${site.id}`,
                })}
                style={{ height: `${site.customCode.sandboxHeightPx || 320}px` }}
                className="w-full block bg-transparent"
              />
            </section>
          )}

        {renderAdsForPlacement('bottom_banner')}
      </main>

      {/* Tenant Footer */}
      <footer
        style={customSurface ? { backgroundColor: customSurface } : undefined}
        className={`border-t mt-12 ${
          isDark
            ? 'border-[#232732] bg-[#13161C] text-slate-400'
            : 'border-slate-200 bg-white text-slate-500'
        }`}
      >
        <div className={`${containerWidthClass} mx-auto px-5 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs`}>
          <div>
            <span className="font-semibold text-current">
              {advDesign.customFooterText || site.name}
            </span>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span className="font-mono">{site.hostname}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span>Ditenagai oleh VZ Builder (vz.gay)</span>
            <span aria-hidden="true">·</span>
            <a
              href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=sitemap`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              Sitemap XML
            </a>
            {site.rssEnabled && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  RSS 2.0
                </a>
              </>
            )}
          </div>
        </div>
      </footer>

      {/* Storefront Interactive Cart Drawer (VZ Business *.jajanan.online) */}
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Keranjang Belanja"
        >
          <div
            className={`w-full max-w-md h-full flex flex-col p-6 border-l ${
              isDark
                ? 'bg-[#13161C] border-[#232732] text-slate-100'
                : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className="flex items-center justify-between pb-4 border-b border-current/10">
              <h3 className="font-display text-lg font-bold">Keranjang Pesanan</h3>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Tutup keranjang"
                className="p-1.5 rounded-lg hover:bg-current/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {cart.length === 0 ? (
                <p className="text-sm opacity-70">Keranjang masih kosong.</p>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="flex items-start justify-between gap-3 pb-3 border-b border-current/10"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{item.product.name}</p>
                      <p className="text-xs font-mono opacity-70 tabular-nums mt-0.5">
                        {item.qty} × Rp {item.product.priceIdr.toLocaleString('id-ID')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.product.id)}
                      aria-label={`Hapus ${item.product.name}`}
                      className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
              {checkoutDone && (
                <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs leading-relaxed">
                  Pesanan simulasi berhasil dicatat. Pada produksi <span className="font-mono">{site.hostname}</span>, invoice QRIS dinamis diterbitkan otomatis melalui gateway VZ Business.
                </div>
              )}
            </div>
            <div className="pt-4 border-t border-current/10 space-y-3">
              <div className="flex items-center justify-between text-sm font-semibold">
                <span>Total Pembayaran</span>
                <span className="font-mono tabular-nums">
                  Rp {cartTotal.toLocaleString('id-ID')}
                </span>
              </div>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => {
                  setCheckoutDone(true);
                  setCart([]);
                }}
                className={`w-full py-2.5 px-4 text-sm font-semibold text-white ${radiusClass} disabled:opacity-40 cursor-pointer`}
                style={{ backgroundColor: accent }}
              >
                Lanjut Checkout QRIS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
