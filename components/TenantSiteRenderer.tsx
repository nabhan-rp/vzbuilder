'use client';

import { useEffect, useState, useSyncExternalStore, type MouseEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  Hash,
  Rss,
  ShoppingBag,
  ShoppingCart,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildSandboxedAdSrcDoc,
  buildSandboxedCodeSrcDoc,
} from '@/lib/codeValidator';
import { sanitizeHref, sanitizeMediaImageUrl } from '@/lib/domainRules';
import { getContrastTextHex } from '@/lib/creativeTemplates';
import {
  parseSafeMarkdownBlocks,
  type InlineMarkdownToken,
} from '@/lib/safeMarkdown';
import {
  buildVisitorThemeStorageKey,
  DEFAULT_MOBILE_BOTTOM_DECK,
  isValidVisitorThemePreference,
  resolveEffectiveHeaderNavLinks,
  resolveEffectiveVisitorSurfaceDark,
  resolveInitialVisitorThemePreference,
  resolveInternalPageNavigationTarget,
} from '@/lib/sitePagesEngine';
import {
  DEFAULT_ADVANCED_DESIGN,
  resolveBlogSettings,
  resolveBuilderSettings,
  resolveBusinessSettings,
  resolveSiteCreationMode,
} from '@/lib/templates';
import {
  extractMarkdownAutoToc,
  formatAcademicCitation,
  registerCustomFontInBrowser,
  resolveSiteFontStack,
} from '@/lib/vzDeskAndJomokertoEngine';
import { StorefrontCheckoutDrawer } from './StorefrontCheckoutDrawer';
import {
  renderOptionalInteractiveBlock,
  SitePublicOptInWidgets,
} from './SiteInteractiveAddonsRenderer';
import {
  CustomHeaderBlockView,
  FileConverterBlockView,
  PageDirectoryBlockView,
  SiteCustomFooterView,
  SiteFloatingThemeSwitcher,
  SiteMobileBottomDeck,
  SiteNavigationHeader,
  SiteSearchBlockView,
  SiteThemeSwitcherBlock,
} from './SiteNavigationAndConverterBlocks';
import type {
  AdSlotPlacement,
  AnalyticsEventRecord,
  BlogPost,
  MarketplaceProduct,
  SiteBlock,
  SiteProject,
  VisitorThemePreference,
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
  initialPostSlug?: string;
  initialPageSlug?: string | null;
  forcedViewport?: 'desktop' | 'tablet' | 'mobile';
  onActivePageChange?: (slug: string | null) => void;
  onExitPreview?: () => void;
}

function renderInlineMarkdownNodes(tokens: InlineMarkdownToken[]) {
  return tokens.map((tok, i) => {
    switch (tok.type) {
      case 'text':
        return <span key={i}>{tok.text}</span>;
      case 'bold':
        return (
          <strong key={i} className="font-semibold">
            {tok.text}
          </strong>
        );
      case 'italic':
        return (
          <em key={i} className="italic">
            {tok.text}
          </em>
        );
      case 'strike':
        return (
          <del key={i} className="line-through opacity-75">
            {tok.text}
          </del>
        );
      case 'code':
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800/80 font-mono text-[0.88em]"
          >
            {tok.text}
          </code>
        );
      case 'link': {
        const isExternal = /^https?:\/\//i.test(tok.href);
        return (
          <a
            key={i}
            href={tok.href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="underline decoration-current/60 underline-offset-2 hover:opacity-80"
          >
            {tok.label}
          </a>
        );
      }
      case 'image':
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={tok.src}
            alt={tok.alt}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="my-3 block max-w-full max-h-[480px] rounded-xl border border-slate-200/80 dark:border-slate-700/60 object-contain"
          />
        );
    }
  });
}

function SimpleSafeMarkdown({
  text,
  dropCap = false,
}: {
  text: string;
  dropCap?: boolean;
}) {
  const blocks = parseSafeMarkdownBlocks(text);
  const firstParagraphIndex = blocks.findIndex((b) => b.type === 'paragraph');

  return (
    <div className="space-y-4 text-sm sm:text-base leading-relaxed">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            if (block.level === 1) {
              return (
                <h2 key={idx} className="font-display text-xl font-bold pt-3">
                  {renderInlineMarkdownNodes(block.tokens)}
                </h2>
              );
            }
            if (block.level === 2) {
              return (
                <h3 key={idx} className="font-display text-lg font-bold pt-3">
                  {renderInlineMarkdownNodes(block.tokens)}
                </h3>
              );
            }
            return (
              <h4 key={idx} className="font-display text-base font-semibold pt-2">
                {renderInlineMarkdownNodes(block.tokens)}
              </h4>
            );
          }
          case 'image':
            return (
              <figure key={idx} className="my-4 space-y-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={block.src}
                  alt={block.alt}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[520px] rounded-xl border border-slate-200/80 dark:border-slate-700/60 object-contain bg-slate-50 dark:bg-slate-900/40"
                />
                {block.alt && block.alt !== 'Media' && (
                  <figcaption className="text-xs opacity-70">{block.alt}</figcaption>
                )}
              </figure>
            );
          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="pl-4 py-1 border-l-3 border-current/40 italic opacity-90"
              >
                {renderInlineMarkdownNodes(block.tokens)}
              </blockquote>
            );
          case 'unordered_list':
            return (
              <ul key={idx} className="space-y-1.5 pl-4 list-disc">
                {block.items.map((item, li) => (
                  <li key={li}>{renderInlineMarkdownNodes(item)}</li>
                ))}
              </ul>
            );
          case 'ordered_list':
            return (
              <ol key={idx} className="space-y-1.5 pl-5 list-decimal">
                {block.items.map((item, li) => (
                  <li key={li}>{renderInlineMarkdownNodes(item.tokens)}</li>
                ))}
              </ol>
            );
          case 'code':
            return (
              <pre
                key={idx}
                className="p-3.5 rounded-xl bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed"
              >
                <code>{block.code}</code>
              </pre>
            );
          case 'table':
            return (
              <div key={idx} className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700/60">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700/60 bg-slate-50/70 dark:bg-slate-800/40">
                      {block.headers.map((cell, ci) => (
                        <th key={ci} className="px-3 py-2 font-semibold">
                          {renderInlineMarkdownNodes(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, ri) => (
                      <tr key={ri} className="border-b last:border-b-0 border-slate-200/70 dark:border-slate-700/40">
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-2">
                            {renderInlineMarkdownNodes(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'hr':
            return <hr key={idx} className="border-slate-200 dark:border-slate-700/60 my-4" />;
          case 'paragraph': {
            const applyDropCap = dropCap && idx === firstParagraphIndex;
            return (
              <p
                key={idx}
                className={
                  applyDropCap
                    ? 'first-letter:float-left first-letter:mr-2.5 first-letter:font-display first-letter:text-4xl first-letter:font-bold first-letter:leading-none'
                    : undefined
                }
              >
                {renderInlineMarkdownNodes(block.tokens)}
              </p>
            );
          }
        }
      })}
    </div>
  );
}

export function TenantSiteRenderer({
  site,
  compactFrame = false,
  initialPostSlug,
  initialPageSlug,
  forcedViewport,
  onActivePageChange,
  onExitPreview,
}: TenantSiteRendererProps) {
  const publishedPosts = site.posts.filter((p) => p.status === 'published');
  const activeProducts = site.products.filter((p) => p.status === 'active');
  const allSitePages = site.pages ?? [];

  const [activePost, setActivePost] = useState<BlogPost | null>(() => {
    if (!initialPostSlug) return null;
    return (
      site.posts.find(
        (p) =>
          p.status === 'published' &&
          p.slug.toLowerCase() === initialPostSlug.toLowerCase()
      ) ?? null
    );
  });
  const [internalPageSlug, setInternalPageSlug] = useState<string | null>(
    () => (initialPageSlug ? initialPageSlug.trim().replace(/^\/+|\/+$/g, '') : null)
  );
  const [prevInitialPageSlug, setPrevInitialPageSlug] = useState<string | null | undefined>(
    initialPageSlug
  );
  if (initialPageSlug !== prevInitialPageSlug) {
    setPrevInitialPageSlug(initialPageSlug);
    setInternalPageSlug(
      initialPageSlug ? initialPageSlug.trim().replace(/^\/+|\/+$/g, '') : null
    );
  }
  const activePageSlug = internalPageSlug;
  const activeSubPage = activePageSlug
    ? allSitePages.find((p) => p.slug.toLowerCase() === activePageSlug.toLowerCase()) ?? null
    : null;

  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [cart, setCart] = useState<
    Array<{ product: MarketplaceProduct; qty: number }>
  >([]);
  const [cartOpen, setCartOpen] = useState(false);

  // Strictly resolve ONLY the active service's isolated template settings
  const builderCfg = site.service === 'builder' ? resolveBuilderSettings(site) : null;
  const businessCfg = site.service === 'business' ? resolveBusinessSettings(site) : null;
  const blogCfg = site.service === 'blog' ? resolveBlogSettings(site) : null;

  const activeLayoutStyle: string =
    site.service === 'builder'
      ? (builderCfg?.layoutStyle ?? 'classic_stack')
      : site.service === 'business'
        ? (businessCfg?.layoutStyle ?? 'classic_stack')
        : (blogCfg?.layoutStyle ?? 'classic_stack');

  const isElementor =
    activeLayoutStyle === 'elementor_bands' ||
    activeLayoutStyle === 'elementor_store' ||
    activeLayoutStyle === 'elementor_magazine';
  const isNuxt =
    activeLayoutStyle === 'nuxt_bento' ||
    activeLayoutStyle === 'nuxt_showcase' ||
    activeLayoutStyle === 'nuxt_devblog';
  const isPhpPortal3Col =
    activeLayoutStyle === 'php_classic_portal' ||
    activeLayoutStyle === 'marketplace_portal' ||
    activeLayoutStyle === 'php_portal_berita';
  const isPhpCatalog2Col = activeLayoutStyle === 'php_katalog_klasik';
  const isPhpBoxed = isPhpPortal3Col || isPhpCatalog2Col;
  const isDocsSidebar =
    activeLayoutStyle === 'docs_sidebar' || activeLayoutStyle === 'docs_handbook';
  const isBroadsheet = activeLayoutStyle === 'koran_broadsheet';
  const isEditorialPaper =
    activeLayoutStyle === 'editorial_monograph' ||
    activeLayoutStyle === 'editorial_boutique' ||
    isBroadsheet;
  const isNeoBrutalist =
    activeLayoutStyle === 'neo_brutalist' ||
    activeLayoutStyle === 'neo_brutalist_drop' ||
    activeLayoutStyle === 'neo_brutalist_zine';
  const isRetro =
    activeLayoutStyle === 'retro_terminal' ||
    activeLayoutStyle === 'retro_mart' ||
    activeLayoutStyle === 'retro_weblog';
  const isSplitScreen =
    activeLayoutStyle === 'split_viewport' ||
    activeLayoutStyle === 'split_lookbook' ||
    activeLayoutStyle === 'split_journal';

  const ownerBaselineIsDark = isNuxt ? true : site.theme.surfaceMode === 'dark';
  const ownerBaselineSurfaceMode: 'light' | 'dark' = ownerBaselineIsDark ? 'dark' : 'light';

  const [visitorThemeOverride, setVisitorThemeOverride] = useState<{
    hostname: string;
    preference: VisitorThemePreference;
  } | null>(null);

  const storedVisitorPreference = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === 'undefined') return () => {};
      window.addEventListener('storage', onStoreChange);
      return () => window.removeEventListener('storage', onStoreChange);
    },
    () => {
      if (typeof window === 'undefined') return null;
      try {
        const raw = window.localStorage.getItem(buildVisitorThemeStorageKey(site.hostname));
        return isValidVisitorThemePreference(raw) ? raw : null;
      } catch {
        return null;
      }
    },
    () => null
  );

  const systemPrefersDark = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {};
      }
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onStoreChange);
        return () => mql.removeEventListener('change', onStoreChange);
      }
      return () => {};
    },
    () => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return ownerBaselineIsDark;
      }
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    },
    () => ownerBaselineIsDark
  );

  const activeStoredOrClickedPref: VisitorThemePreference | null =
    visitorThemeOverride && visitorThemeOverride.hostname === site.hostname
      ? visitorThemeOverride.preference
      : storedVisitorPreference;

  const effectiveVisitorThemePreference: VisitorThemePreference =
    resolveInitialVisitorThemePreference(
      site,
      activeStoredOrClickedPref,
      ownerBaselineSurfaceMode
    );

  const handleVisitorThemeChange = (next: VisitorThemePreference) => {
    setVisitorThemeOverride({ hostname: site.hostname, preference: next });
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(buildVisitorThemeStorageKey(site.hostname), next);
      } catch {
        // ignore storage quota errors
      }
    }
  };

  const isDark = resolveEffectiveVisitorSurfaceDark(
    effectiveVisitorThemePreference,
    systemPrefersDark
  );
  const isVisitorThemeFlipped = isDark !== ownerBaselineIsDark;

  const accent = /^#[0-9a-fA-F]{6}$/.test(site.theme.accentHex)
    ? site.theme.accentHex
    : '#2563EB';

  const radiusClass = isNeoBrutalist || isRetro || isBroadsheet || isPhpBoxed
    ? 'rounded-none'
    : site.theme.borderRadius === 'sharp'
      ? 'rounded-md'
      : site.theme.borderRadius === 'soft'
        ? 'rounded-2xl'
        : 'rounded-xl';

  const fontClass =
    isRetro || site.theme.fontStyle === 'mono'
      ? 'font-mono'
      : isEditorialPaper || site.theme.fontStyle === 'editorial'
        ? 'tracking-normal'
        : 'tracking-tight';

  const containerWidthClass =
    isElementor || isNuxt || isPhpBoxed || isDocsSidebar || isSplitScreen
      ? 'max-w-6xl'
      : builderCfg?.containerWidth === 'compact'
        ? 'max-w-3xl'
        : builderCfg?.containerWidth === 'wide'
          ? 'max-w-6xl'
          : 'max-w-5xl';

  const showHeaderRss =
    site.rssEnabled && (blogCfg ? blogCfg.showRssButton : true);

  const accentTextColor = getContrastTextHex(accent);

  const primaryCtaStyle =
    builderCfg?.ctaStyle === 'outline'
      ? {
          color: accent,
          borderColor: accent,
          backgroundColor: 'transparent',
        }
      : {
          backgroundColor: accent,
          color: accentTextColor,
        };
  const primaryCtaBorderClass = isNeoBrutalist
    ? isDark
      ? 'border-2 border-slate-100 shadow-[3px_3px_0_0_#E2E8F0]'
      : 'border-2 border-slate-950 shadow-[3px_3px_0_0_#0F172A]'
    : builderCfg?.ctaStyle === 'outline'
      ? 'border-2'
      : '';

  const advDesign = {
    ...DEFAULT_ADVANCED_DESIGN,
    ...(site.advancedDesign ?? {}),
  };
  const showSiteHeader = advDesign.showSiteHeader !== false;
  const showSiteFooter = advDesign.showSiteFooter !== false;
  const creationMode = resolveSiteCreationMode(site);
  const hasCustomCodeContent = Boolean(
    site.customCode?.enabled &&
      (site.customCode.html.trim() ||
        site.customCode.css.trim() ||
        site.customCode.js.trim())
  );
  const isPureCodeFullPage =
    !activePost &&
    Boolean(site.customCode?.enabled && site.customCode?.fullPageMode);
  // Prevent split-brain contrast when a visitor switches between Light & Dark mode
  // on a site that configured single-mode custom hex overrides.
  const customBg =
    !isVisitorThemeFlipped &&
    advDesign.customBgHex &&
    /^#[0-9a-fA-F]{6}$/.test(advDesign.customBgHex)
      ? advDesign.customBgHex
      : undefined;
  const customText =
    !isVisitorThemeFlipped &&
    advDesign.customTextHex &&
    /^#[0-9a-fA-F]{6}$/.test(advDesign.customTextHex)
      ? advDesign.customTextHex
      : undefined;
  const customSurface =
    !isVisitorThemeFlipped
      ? (advDesign.customCardHex && /^#[0-9a-fA-F]{6}$/.test(advDesign.customCardHex)
          ? advDesign.customCardHex
          : undefined) ||
        (advDesign.customSurfaceHex && /^#[0-9a-fA-F]{6}$/.test(advDesign.customSurfaceHex)
          ? advDesign.customSurfaceHex
          : undefined)
      : undefined;
  const customHeaderBg =
    !isVisitorThemeFlipped &&
    advDesign.customHeaderHex &&
    /^#[0-9a-fA-F]{6}$/.test(advDesign.customHeaderHex)
      ? advDesign.customHeaderHex
      : undefined;
  const customFontsList = advDesign.customFonts ?? [];
  const bodyFontStack = advDesign.bodyFontId
    ? resolveSiteFontStack(advDesign.bodyFontId, customFontsList)
    : undefined;

  useEffect(() => {
    for (const font of customFontsList) {
      void registerCustomFontInBrowser(font);
    }
  }, [customFontsList]);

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
        ? 'py-12 space-y-14'
        : 'py-8 space-y-10';

  const cardSurfaceClass = isNeoBrutalist
    ? isDark
      ? 'bg-[#12151E] border-2 border-slate-100 shadow-[4px_4px_0_0_#E2E8F0]'
      : 'bg-white border-2 border-slate-950 shadow-[4px_4px_0_0_#0F172A]'
    : isNuxt
      ? isDark
        ? 'bg-white/[0.03] border border-white/10 backdrop-blur-sm'
        : 'bg-white border border-slate-200 shadow-sm'
      : isRetro
        ? isDark
          ? 'bg-[#0C110E] border border-emerald-500/35'
          : 'bg-white border border-slate-900'
        : isEditorialPaper
          ? isDark
            ? 'bg-[#171614] border border-stone-700/70'
            : 'bg-[#FFFDF9] border border-stone-300/80'
          : isPhpBoxed
            ? isDark
              ? 'bg-[#141821] border border-slate-700'
              : 'bg-white border border-slate-300'
            : isDark
              ? 'bg-[#13161C] border border-[#232732]'
              : 'bg-white border border-slate-200';

  const mutedTextClass = isDark
    ? 'text-slate-300'
    : isEditorialPaper
      ? 'text-stone-600'
      : 'text-slate-600';

  const rootBgClass = isNuxt
    ? isDark
      ? 'bg-[#090D16] text-slate-100'
      : 'bg-[#F8FAFC] text-slate-900'
    : isNeoBrutalist
      ? isDark
        ? 'bg-[#0C0E14] text-slate-100'
        : 'bg-[#FAF7F0] text-slate-950'
      : isEditorialPaper
        ? isDark
          ? 'bg-[#12110F] text-stone-100'
          : 'bg-[#FBF9F5] text-stone-900'
        : isRetro
          ? isDark
            ? 'bg-[#070B08] text-emerald-100'
            : 'bg-[#F4F4EE] text-slate-950'
          : isPhpBoxed
            ? isDark
              ? 'bg-[#080B12] text-slate-100'
              : 'bg-[#E5E9F0] text-slate-900'
            : isDark
              ? 'bg-[#0B0D11] text-slate-100'
              : 'bg-[#FAFAFA] text-slate-900';

  const productCategories = Array.from(
    new Set(activeProducts.map((p) => p.category).filter(Boolean))
  );
  const postTags = Array.from(
    new Set(publishedPosts.flatMap((p) => p.tags).filter(Boolean))
  );

  const effectiveFilter =
    selectedFilter === 'all' ||
    (site.service === 'business' && productCategories.includes(selectedFilter)) ||
    (site.service === 'blog' && postTags.includes(selectedFilter))
      ? selectedFilter
      : 'all';

  const filteredProducts =
    effectiveFilter === 'all'
      ? activeProducts
      : activeProducts.filter((p) => p.category === effectiveFilter);

  const filteredPosts =
    effectiveFilter === 'all'
      ? publishedPosts
      : publishedPosts.filter((p) => p.tags.includes(effectiveFilter));

  const trackFirstParty = (
    eventType: AnalyticsEventRecord['eventType'],
    path = '/'
  ) => {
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
      (s) =>
        s.enabled &&
        s.provider === 'external' &&
        s.placement === placement &&
        s.codeHtml.trim()
    );
    if (slots.length === 0) return null;
    return (
      <div className="space-y-3">
        {slots.map((slot) => (
          <div
            key={slot.id}
            className={`overflow-hidden ${radiusClass} ${cardSurfaceClass}`}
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
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, qty: i.qty + 1 } : i
        );
      }
      return [...prev, { product, qty: 1 }];
    });
    if (activeLayoutStyle !== 'marketplace_portal') {
      setCartOpen(true);
    }
    trackFirstParty('cart_add', `/product/${product.sku.toLowerCase()}`);
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, qty: Math.max(0, item.qty + delta) }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  };

  const cartTotal = cart.reduce(
    (sum, item) => sum + item.product.priceIdr * item.qty,
    0
  );
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);
  const activeCanvasBlocks = activeSubPage ? activeSubPage.blocks : site.blocks;
  const visibleBlocks = activeCanvasBlocks.filter((b) => b.visible);
  const primaryDisplayHost =
    site.customDomains?.find((d) => d.isPrimary && d.status === 'verified')
      ?.hostname ?? site.hostname;

  const navigateToPageSlug = (slug: string | null) => {
    setActivePost(null);
    setInternalPageSlug(slug);
    onActivePageChange?.(slug);
    trackFirstParty('pageview', slug ? `/${slug}` : '/');

    if (!compactFrame && typeof window !== 'undefined') {
      try {
        const currentPath = window.location.pathname;
        if (currentPath.startsWith('/preview/')) {
          const basePreview = `/preview/${encodeURIComponent(site.hostname)}`;
          const nextUrl = slug ? `${basePreview}/${encodeURIComponent(slug)}` : basePreview;
          window.history.pushState({ pageSlug: slug }, '', nextUrl);
        } else {
          const nextUrl = slug ? `/${encodeURIComponent(slug)}` : '/';
          window.history.pushState({ pageSlug: slug }, '', nextUrl);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch {
        // ignore sandboxed history restrictions
      }
    }
  };

  const handleNavigateHref = (href: string, e: MouseEvent<HTMLAnchorElement>) => {
    const target = resolveInternalPageNavigationTarget(href, allSitePages);
    if (target) {
      e.preventDefault();
      navigateToPageSlug(target.kind === 'home' ? null : target.slug);
    }
  };

  const effectiveHeaderLinks = resolveEffectiveHeaderNavLinks(site);
  const mobileDeckCfg = advDesign.mobileBottomDeck ?? DEFAULT_MOBILE_BOTTOM_DECK;
  const hasMobileDeckActive = Boolean(mobileDeckCfg.enabled && forcedViewport !== 'desktop');

  const openPost = (post: BlogPost) => {
    setActivePost(post);
    trackFirstParty('article_read', `/post/${post.slug}`);
  };

  const handleNavigatePostSlug = (postSlug: string) => {
    const found = publishedPosts.find(
      (p) => p.slug.toLowerCase() === postSlug.toLowerCase()
    );
    if (found) {
      setInternalPageSlug(null);
      openPost(found);
    }
  };

  // ===========================================================================
  // REUSABLE BLOCK RENDERER (Adapts structurally to activeLayoutStyle)
  // ===========================================================================

  const renderSingleBlock = (block: SiteBlock, blockIdx: number) => {
    const sectionPrefix =
      builderCfg?.showSectionIndex && block.type !== 'hero'
        ? `${String(blockIdx).padStart(2, '0')} · `
        : '';

    const blockAnchorId =
      block.type === 'blog_feed'
        ? 'blog-feed'
        : block.type === 'catalog'
          ? 'catalog'
          : `sec-${block.id}`;

    // 1. HERO BLOCK
    if (block.type === 'hero') {
      const isCenteredHero =
        isBroadsheet ||
        isNuxt ||
        (builderCfg
          ? builderCfg.heroVariant === 'centered'
          : block.alignment === 'center');
      const isEditorialHero =
        isEditorialPaper || builderCfg?.heroVariant === 'editorial';
      const heroImage = sanitizeMediaImageUrl(block.imageUrl);
      const isSplitHero =
        (isElementor || builderCfg?.heroVariant === 'split') &&
        Boolean(heroImage);

      if (isBroadsheet) {
        return (
          <section
            key={block.id}
            id={blockAnchorId}
            className="py-5 border-b-2 border-stone-900 dark:border-stone-200 text-center space-y-2"
          >
            {block.eyebrow && (
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] opacity-75">
                {block.eyebrow}
              </p>
            )}
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-balance leading-tight">
              {block.heading}
            </h1>
            {block.subheading && (
              <p className={`max-w-2xl mx-auto text-sm sm:text-base ${mutedTextClass}`}>
                {block.subheading}
              </p>
            )}
          </section>
        );
      }

      if (isRetro) {
        return (
          <section
            key={block.id}
            id={blockAnchorId}
            className={`p-5 ${cardSurfaceClass} ${radiusClass} font-mono space-y-3`}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/20 text-xs">
              <span style={{ color: accent }}>
                {block.eyebrow || `~/index/${primaryDisplayHost}`}
              </span>
              <span className="opacity-60">HTTP/200 · READY</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold leading-snug">
              {block.heading}
            </h1>
            {block.subheading && (
              <p className={`text-xs sm:text-sm leading-relaxed ${mutedTextClass}`}>
                {block.subheading}
              </p>
            )}
            {block.ctaLabel && (
              <div className="pt-1 flex flex-wrap gap-2">
                <a
                  href={sanitizeHref(block.ctaHref)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold border"
                  style={{ borderColor: accent, color: accent }}
                >
                  <span>&gt; {block.ctaLabel}</span>
                </a>
              </div>
            )}
          </section>
        );
      }

      return (
        <section
          key={block.id}
          id={blockAnchorId}
          className={`${
            isPhpBoxed
              ? `p-6 ${cardSurfaceClass}`
              : isNeoBrutalist
                ? `p-6 sm:p-8 ${cardSurfaceClass}`
                : isNuxt
                  ? 'py-10 sm:py-14'
                  : 'py-6 sm:py-10'
          } ${isCenteredHero && !isSplitHero ? 'text-center max-w-3xl mx-auto' : ''} ${
            isEditorialHero && !isPhpBoxed && !isNeoBrutalist
              ? 'border-t-2 pt-7'
              : ''
          }`}
          style={
            isEditorialHero && !isPhpBoxed && !isNeoBrutalist
              ? { borderColor: accent }
              : undefined
          }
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
                  className="font-mono text-xs font-semibold mb-3"
                  style={{ color: accent }}
                >
                  {block.eyebrow}
                </p>
              )}
              <h1
                className={`font-display ${
                  isNuxt || isElementor
                    ? 'text-3xl sm:text-5xl'
                    : 'text-2xl sm:text-4xl'
                } font-bold text-balance leading-[1.12] ${fontClass}`}
              >
                {block.heading}
              </h1>
              {block.subheading && (
                <p
                  className={`mt-4 text-sm sm:text-base leading-relaxed ${mutedTextClass} ${
                    isCenteredHero && !isSplitHero
                      ? 'mx-auto max-w-2xl'
                      : 'max-w-2xl'
                  }`}
                >
                  {block.subheading}
                </p>
              )}
              {(block.ctaLabel || block.secondaryCtaLabel) && (
                <div
                  className={`mt-6 flex flex-wrap items-center gap-3 ${
                    isCenteredHero && !isSplitHero ? 'justify-center' : ''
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
                          ? 'border-white/15 text-slate-200 hover:bg-white/5'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{block.secondaryCtaLabel}</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            {heroImage && (
              <div
                className={`${isSplitHero ? 'md:col-span-5' : 'mt-8'} overflow-hidden ${radiusClass} ${cardSurfaceClass}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={heroImage}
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

    // 2. BLOG FEED BLOCK
    if (block.type === 'blog_feed') {
      const feedLayout = blogCfg?.feedLayout ?? 'grid';
      const showReadTime = blogCfg ? blogCfg.showReadingTime : true;
      const showAuthor = blogCfg ? blogCfg.showAuthorMeta : true;
      const showTags = blogCfg ? blogCfg.showTags : true;

      const renderPostCard = (
        post: BlogPost,
        opts?: { isLead?: boolean; bentoSpanClass?: string }
      ) => {
        const isLead = Boolean(opts?.isLead);
        const spanClass = opts?.bentoSpanClass ?? (isLead ? 'md:col-span-2' : '');
        return (
          <article
            key={post.id}
            style={customSurface ? { backgroundColor: customSurface } : undefined}
            className={`p-5 ${radiusClass} ${cardSurfaceClass} flex flex-col justify-between ${spanClass}`}
          >
            <div>
              {sanitizeMediaImageUrl(post.imageUrl) && (
                <div className="mb-4 -mx-5 -mt-5 overflow-hidden border-b border-current/10">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sanitizeMediaImageUrl(post.imageUrl)!}
                    alt={post.title}
                    referrerPolicy="no-referrer"
                    className={`w-full ${isLead ? 'h-56' : 'h-40'} object-cover`}
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono opacity-70 mb-2">
                <span>{(post.publishedAt ?? post.updatedAt).slice(0, 10)}</span>
                {showReadTime && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      ~{estimateReadMinutes(post)} mnt
                    </span>
                  </>
                )}
                {showAuthor && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{post.authorName}</span>
                  </>
                )}
              </div>
              <h3
                className={`font-display ${
                  isLead ? 'text-xl sm:text-2xl' : 'text-lg'
                } font-semibold leading-snug`}
              >
                {post.title}
              </h3>
              <p className={`mt-2 text-sm leading-relaxed ${mutedTextClass}`}>
                {post.excerpt}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-current/10 flex items-center justify-between text-xs gap-2">
              <span className="opacity-65 truncate font-mono">
                {showTags ? post.tags.join(' · ') : ''}
              </span>
              <button
                type="button"
                onClick={() => openPost(post)}
                className="inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 cursor-pointer hover:underline"
                style={{ color: accent }}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Baca</span>
              </button>
            </div>
          </article>
        );
      };

      return (
        <section key={block.id} id="blog-feed" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              {(block.eyebrow || sectionPrefix) && (
                <p className="font-mono text-xs mb-1" style={{ color: accent }}>
                  {sectionPrefix}
                  {block.eyebrow ?? ''}
                </p>
              )}
              <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
              {block.subheading && (
                <p className={`mt-1 text-sm ${mutedTextClass}`}>
                  {block.subheading}
                </p>
              )}
            </div>
            {effectiveFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedFilter('all')}
                className="text-xs font-mono underline cursor-pointer self-start sm:self-auto"
                style={{ color: accent }}
              >
                Reset filter #{effectiveFilter}
              </button>
            )}
          </div>

          {filteredPosts.length === 0 ? (
            <div className={`p-6 ${radiusClass} ${cardSurfaceClass} text-sm ${mutedTextClass}`}>
              {publishedPosts.length === 0
                ? 'Belum ada artikel yang terbit. Jadwalkan atau tulis artikel di Go-Blog Studio.'
                : `Tidak ada artikel pada topik "${effectiveFilter}".`}
            </div>
          ) : activeLayoutStyle === 'retro_weblog' ? (
            <div className={`${cardSurfaceClass} ${radiusClass} divide-y divide-current/15 font-mono`}>
              <div className="px-4 py-2 text-[11px] uppercase tracking-wider opacity-70 flex items-center justify-between">
                <span>TANGGAL · JUDUL ARTIKEL</span>
                <span>BACA</span>
              </div>
              {filteredPosts.map((post) => (
                <div
                  key={post.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-current/5 transition-colors"
                >
                  <div className="min-w-0 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3">
                    <span className="text-xs opacity-65 shrink-0 tabular-nums">
                      {(post.publishedAt ?? post.updatedAt).slice(0, 10)}
                    </span>
                    <button
                      type="button"
                      onClick={() => openPost(post)}
                      className="text-left text-sm font-semibold hover:underline cursor-pointer truncate"
                    >
                      {post.title}
                    </button>
                    {showTags && post.tags.length > 0 && (
                      <span className="text-[11px] opacity-55 truncate">
                        [{post.tags.slice(0, 2).join(', ')}]
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openPost(post)}
                    className="text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer hover:underline self-start sm:self-auto"
                    style={{ color: accent }}
                  >
                    [baca &rarr;]
                  </button>
                </div>
              ))}
            </div>
          ) : isBroadsheet ? (
            <div className="space-y-6">
              {/* Tier 1: Front-Page Lead Story */}
              {filteredPosts[0] && (
                <article className="pb-6 border-b border-stone-400/70 dark:border-stone-700 grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  <div
                    className={
                      sanitizeMediaImageUrl(filteredPosts[0].imageUrl)
                        ? 'md:col-span-7'
                        : 'md:col-span-12'
                    }
                  >
                    <p className="font-mono text-[11px] uppercase tracking-widest opacity-70 mb-2">
                      TAJUK UTAMA · {(filteredPosts[0].publishedAt ?? filteredPosts[0].updatedAt).slice(0, 10)}
                      {showAuthor ? ` · ${filteredPosts[0].authorName}` : ''}
                    </p>
                    <h3 className="font-display text-2xl sm:text-4xl font-bold leading-tight text-balance">
                      {filteredPosts[0].title}
                    </h3>
                    <p className={`mt-3 text-sm sm:text-base leading-relaxed ${mutedTextClass}`}>
                      {filteredPosts[0].excerpt}
                    </p>
                    <button
                      type="button"
                      onClick={() => openPost(filteredPosts[0])}
                      className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer hover:underline"
                      style={{ color: accent }}
                    >
                      <span>Baca Laporan Lengkap</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {sanitizeMediaImageUrl(filteredPosts[0].imageUrl) && (
                    <div className="md:col-span-5 border border-stone-400/70 dark:border-stone-700">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sanitizeMediaImageUrl(filteredPosts[0].imageUrl)!}
                        alt={filteredPosts[0].title}
                        referrerPolicy="no-referrer"
                        className="w-full h-56 object-cover"
                      />
                    </div>
                  )}
                </article>
              )}

              {/* Tier 2: Newspaper Columns */}
              {filteredPosts.length > 1 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:divide-x divide-stone-300 dark:divide-stone-700">
                  {filteredPosts.slice(1).map((post) => (
                    <article
                      key={post.id}
                      className="md:pl-5 first:md:pl-0 flex flex-col justify-between space-y-3"
                    >
                      <div>
                        <p className="font-mono text-[11px] opacity-65 mb-1">
                          {(post.publishedAt ?? post.updatedAt).slice(0, 10)}
                          {showReadTime ? ` · ~${estimateReadMinutes(post)} mnt` : ''}
                        </p>
                        <h4 className="font-display text-lg font-bold leading-snug">
                          {post.title}
                        </h4>
                        <p className={`mt-1.5 text-sm leading-relaxed ${mutedTextClass}`}>
                          {post.excerpt}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openPost(post)}
                        className="self-start text-xs font-semibold underline cursor-pointer"
                        style={{ color: accent }}
                      >
                        Lanjutkan membaca
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : isNuxt ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              {filteredPosts.map((post, idx) =>
                renderPostCard(post, {
                  isLead: idx === 0,
                  bentoSpanClass:
                    idx === 0
                      ? 'md:col-span-7'
                      : idx === 1
                        ? 'md:col-span-5'
                        : 'md:col-span-6',
                })
              )}
            </div>
          ) : feedLayout === 'list' || isPhpPortal3Col || isDocsSidebar || isSplitScreen ? (
            <div className="space-y-4">
              {filteredPosts.map((post) => renderPostCard(post))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filteredPosts.map((post, idx) =>
                renderPostCard(post, {
                  isLead: feedLayout === 'magazine' && idx === 0,
                })
              )}
            </div>
          )}
        </section>
      );
    }

    // 3. CATALOG BLOCK (VZ Business Marketplace)
    if (block.type === 'catalog') {
      const catalogCols = businessCfg?.catalogColumns ?? 3;
      const showStock = businessCfg ? businessCfg.showStockCount : true;
      const showSku = businessCfg ? businessCfg.showSku : true;
      const buyLabel = businessCfg?.buyButtonLabel || 'Tambah ke Keranjang';
      const promoBanner = businessCfg?.promoBanner?.trim() || '';
      const gridColsClass =
        compactFrame ||
        catalogCols === 2 ||
        activeLayoutStyle === 'marketplace_portal' ||
        activeLayoutStyle === 'editorial_boutique' ||
        activeLayoutStyle === 'split_lookbook'
          ? 'sm:grid-cols-2'
          : 'md:grid-cols-3';

      return (
        <section key={block.id} id="catalog" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              {(block.eyebrow || sectionPrefix) && (
                <p className="font-mono text-xs mb-1" style={{ color: accent }}>
                  {sectionPrefix}
                  {block.eyebrow ?? ''}
                </p>
              )}
              <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
              {block.subheading && (
                <p className={`mt-1 text-sm ${mutedTextClass}`}>
                  {block.subheading}
                </p>
              )}
            </div>
            {effectiveFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedFilter('all')}
                className="text-xs font-mono underline cursor-pointer self-start sm:self-auto"
                style={{ color: accent }}
              >
                Semua kategori ({activeProducts.length})
              </button>
            )}
          </div>

          {promoBanner && (
            <div
              className={`px-4 py-2.5 border text-xs font-semibold ${radiusClass}`}
              style={{
                borderColor: accent,
                color: isDark ? '#F8FAFC' : '#0F172A',
                backgroundColor: isDark
                  ? 'rgba(255,255,255,0.05)'
                  : 'rgba(15,23,42,0.04)',
              }}
            >
              {promoBanner}
            </div>
          )}

          {activeLayoutStyle === 'retro_mart' && productCategories.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
              <button
                type="button"
                onClick={() => setSelectedFilter('all')}
                className={`px-2.5 py-1 border cursor-pointer ${
                  effectiveFilter === 'all' ? 'font-bold' : 'opacity-70'
                }`}
                style={
                  effectiveFilter === 'all'
                    ? { borderColor: accent, color: accent }
                    : undefined
                }
              >
                [SEMUA:{activeProducts.length}]
              </button>
              {productCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedFilter(cat)}
                  className={`px-2.5 py-1 border cursor-pointer ${
                    effectiveFilter === cat ? 'font-bold' : 'opacity-70'
                  }`}
                  style={
                    effectiveFilter === cat
                      ? { borderColor: accent, color: accent }
                      : undefined
                  }
                >
                  [{cat}]
                </button>
              ))}
            </div>
          )}

          {filteredProducts.length === 0 ? (
            <div className={`p-6 ${radiusClass} ${cardSurfaceClass} text-sm ${mutedTextClass}`}>
              {activeProducts.length === 0
                ? 'Belum ada produk aktif. Tambahkan produk di VZ Business Studio atau melalui Auto-Post.'
                : `Belum ada produk dalam kategori "${effectiveFilter}".`}
            </div>
          ) : activeLayoutStyle === 'retro_mart' ? (
            <div className={`${cardSurfaceClass} ${radiusClass} overflow-x-auto font-mono`}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-current/25 opacity-75">
                    {showSku && <th className="py-2.5 px-3">SKU</th>}
                    <th className="py-2.5 px-3">PRODUK</th>
                    <th className="py-2.5 px-3 hidden sm:table-cell">KATEGORI</th>
                    {showStock && <th className="py-2.5 px-3 text-right">STOK</th>}
                    <th className="py-2.5 px-3 text-right">HARGA</th>
                    <th className="py-2.5 px-3 text-right">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-current/15">
                  {filteredProducts.map((product) => (
                    <tr key={product.id} className="hover:bg-current/5">
                      {showSku && (
                        <td className="py-2.5 px-3 opacity-70 whitespace-nowrap">
                          {product.sku}
                        </td>
                      )}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold">{product.name}</div>
                        <div className="text-[11px] opacity-65 line-clamp-1">
                          {product.summary}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 hidden sm:table-cell opacity-75 whitespace-nowrap">
                        {product.category}
                      </td>
                      {showStock && (
                        <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                          {product.stock}
                        </td>
                      )}
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap">
                        Rp {product.priceIdr.toLocaleString('id-ID')}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => addToCart(product)}
                          className="px-2.5 py-1 border font-bold cursor-pointer hover:opacity-85"
                          style={{ borderColor: accent, color: accent }}
                        >
                          {buyLabel}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 ${
                isNuxt ? 'md:grid-cols-12 gap-4' : `${gridColsClass} gap-5`
              }`}
            >
              {filteredProducts.map((product, idx) => (
                <div
                  key={product.id}
                  style={customSurface ? { backgroundColor: customSurface } : undefined}
                  className={`p-5 ${radiusClass} ${cardSurfaceClass} flex flex-col justify-between ${
                    isNuxt
                      ? idx === 0
                        ? 'md:col-span-7'
                        : idx === 1
                          ? 'md:col-span-5'
                          : 'md:col-span-6'
                      : ''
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
                          className={`w-full ${
                            activeLayoutStyle === 'editorial_boutique'
                              ? 'h-56'
                              : 'h-40'
                          } object-cover`}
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
                    <p className={`mt-2 text-xs sm:text-sm leading-relaxed ${mutedTextClass}`}>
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
                      className={`w-full py-2 px-4 inline-flex items-center justify-center gap-2 text-xs font-semibold ${primaryCtaBorderClass} ${radiusClass} cursor-pointer transition-opacity hover:opacity-90`}
                      style={{ backgroundColor: accent, color: accentTextColor }}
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

    // 4. FEATURES / PRICING / TESTIMONIALS
    if (
      block.type === 'features' ||
      block.type === 'pricing' ||
      block.type === 'testimonials'
    ) {
      const items = block.items ?? [];
      return (
        <section key={block.id} id={blockAnchorId} className="space-y-5">
          <div>
            {(block.eyebrow || sectionPrefix) && (
              <p className="font-mono text-xs mb-1" style={{ color: accent }}>
                {sectionPrefix}
                {block.eyebrow ?? ''}
              </p>
            )}
            <h2 className="font-display text-2xl font-bold">{block.heading}</h2>
            {block.subheading && (
              <p className={`mt-1 text-sm ${mutedTextClass}`}>
                {block.subheading}
              </p>
            )}
          </div>
          <div
            className={
              isNuxt && items.length >= 3
                ? 'grid grid-cols-1 md:grid-cols-12 gap-4'
                : `grid grid-cols-1 ${
                    items.length === 2 || isPhpPortal3Col || isSplitScreen || isDocsSidebar
                      ? 'md:grid-cols-2'
                      : 'md:grid-cols-3'
                  } gap-5`
            }
          >
            {items.map((item, idx) => {
              const nuxtBentoCol =
                isNuxt && items.length >= 3
                  ? idx === 0
                    ? 'md:col-span-7'
                    : idx === 1
                      ? 'md:col-span-5'
                      : items.length === 4 && idx === 2
                        ? 'md:col-span-5'
                        : items.length === 4 && idx === 3
                          ? 'md:col-span-7'
                          : 'md:col-span-12'
                  : '';
              return (
                <div
                  key={item.id}
                  style={customSurface ? { backgroundColor: customSurface } : undefined}
                  className={`p-5 ${radiusClass} ${cardSurfaceClass} ${nuxtBentoCol}`}
                >
                  {item.meta && (
                    <p
                      className="font-mono text-xs font-semibold mb-2 tabular-nums"
                      style={{ color: accent }}
                    >
                      {item.meta}
                    </p>
                  )}
                  <h3 className="font-display text-base font-semibold">
                    {item.title}
                  </h3>
                  <p className={`mt-2 text-sm leading-relaxed ${mutedTextClass}`}>
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      );
    }

    // 5. FAQ
    if (block.type === 'faq') {
      return (
        <section key={block.id} id={blockAnchorId} className="space-y-4">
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
                style={customSurface ? { backgroundColor: customSurface } : undefined}
                className={`p-5 ${radiusClass} ${cardSurfaceClass}`}
              >
                <h3 className="font-display text-sm sm:text-base font-semibold">
                  {item.title}
                </h3>
                <p className={`mt-2 text-sm leading-relaxed ${mutedTextClass}`}>
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      );
    }

    // 6. CTA
    if (block.type === 'cta') {
      return (
        <section
          key={block.id}
          id={blockAnchorId}
          style={
            isElementor
              ? { backgroundColor: accent, color: accentTextColor }
              : customSurface
                ? { backgroundColor: customSurface }
                : undefined
          }
          className={`p-7 sm:p-9 ${radiusClass} text-center ${
            isElementor ? '' : cardSurfaceClass
          }`}
        >
          {(block.eyebrow || sectionPrefix) && (
            <p
              className="font-mono text-xs mb-2 opacity-85"
              style={{ color: isElementor ? accentTextColor : accent }}
            >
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
                isElementor ? 'opacity-90' : mutedTextClass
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
                style={
                  isElementor
                    ? accentTextColor === '#090D16'
                      ? { backgroundColor: '#090D16', color: '#FFFFFF' }
                      : { backgroundColor: '#FFFFFF', color: accent }
                    : primaryCtaStyle
                }
              >
                <span>{block.ctaLabel}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </section>
      );
    }

    // 6B. OPTIONAL INTERACTIVE BLOCKS (Flipbook 3D, Interactive Quiz, Booking & Lightbox, Calendar & Multi-CDN Downloads, Member Card Studio, Hybrid Pin Map)
    if (
      block.type === 'flipbook' ||
      block.type === 'quiz' ||
      block.type === 'booking' ||
      block.type === 'calendar_downloads' ||
      block.type === 'member_card' ||
      block.type === 'hybrid_map'
    ) {
      return renderOptionalInteractiveBlock({
        block,
        site,
        accent,
        accentTextColor,
        isDark,
        radiusClass,
        cardSurfaceClass,
        mutedTextClass,
        customSurface,
        sectionPrefix,
      });
    }

    // 6C. MULTI-PAGE & NAVIGATION + VZ CONVERTER UTILITY BLOCKS
    if (block.type === 'custom_header') {
      return (
        <CustomHeaderBlockView
          key={block.id}
          block={block}
          site={site}
          activePageSlug={activePageSlug}
          primaryDisplayHost={primaryDisplayHost}
          accent={accent}
          accentTextColor={accentTextColor}
          isDark={isDark}
          radiusClass={radiusClass}
          forcedViewport={forcedViewport}
          onNavigateHref={handleNavigateHref}
          onNavigatePost={handleNavigatePostSlug}
          visitorThemePreference={effectiveVisitorThemePreference}
          onChangeVisitorTheme={handleVisitorThemeChange}
        />
      );
    }

    if (block.type === 'custom_footer') {
      return (
        <SiteCustomFooterView
          key={block.id}
          site={site}
          columns={block.footerColumns ?? advDesign.footerColumns ?? []}
          customFooterText={block.body || advDesign.customFooterText}
          heading={block.heading}
          subheading={block.subheading}
          accent={accent}
          isDark={isDark}
          isEditorialPaper={isEditorialPaper}
          containerWidthClass="w-full"
          customSurface={customSurface}
          onNavigateHref={handleNavigateHref}
          isInlineBlock
        />
      );
    }

    if (block.type === 'page_directory') {
      return (
        <PageDirectoryBlockView
          key={block.id}
          block={block}
          site={site}
          accent={accent}
          radiusClass={radiusClass}
          cardSurfaceClass={cardSurfaceClass}
          mutedTextClass={mutedTextClass}
          customSurface={customSurface}
          onNavigateHref={handleNavigateHref}
        />
      );
    }

    if (block.type === 'file_converter') {
      return (
        <FileConverterBlockView
          key={block.id}
          block={block}
          accent={accent}
          accentTextColor={accentTextColor}
          isDark={isDark}
          radiusClass={radiusClass}
          cardSurfaceClass={cardSurfaceClass}
          mutedTextClass={mutedTextClass}
          customSurface={customSurface}
        />
      );
    }

    if (block.type === 'site_search') {
      return (
        <SiteSearchBlockView
          key={block.id}
          block={block}
          site={site}
          accent={accent}
          accentTextColor={accentTextColor}
          radiusClass={radiusClass}
          cardSurfaceClass={cardSurfaceClass}
          mutedTextClass={mutedTextClass}
          customSurface={customSurface}
          onNavigateHref={handleNavigateHref}
          onNavigatePost={handleNavigatePostSlug}
        />
      );
    }

    if (block.type === 'theme_switcher') {
      return (
        <SiteThemeSwitcherBlock
          key={block.id}
          block={block}
          site={site}
          primaryDisplayHost={primaryDisplayHost}
          preference={effectiveVisitorThemePreference}
          systemPrefersDark={systemPrefersDark}
          onChangePreference={handleVisitorThemeChange}
          isDark={isDark}
          accent={accent}
          accentTextColor={accentTextColor}
          radiusClass={radiusClass}
          cardBorderClass=""
          cardBgClass={cardSurfaceClass}
          mutedTextClass={mutedTextClass}
        />
      );
    }

    // 7. RICHTEXT
    return (
      <section
        key={block.id}
        id={blockAnchorId}
        style={customSurface ? { backgroundColor: customSurface } : undefined}
        className={`p-6 ${radiusClass} ${cardSurfaceClass}`}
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
        {block.body && (
          <SimpleSafeMarkdown text={block.body} dropCap={isEditorialPaper} />
        )}
      </section>
    );
  };

  // ===========================================================================
  // ARTICLE READER VIEW
  // ===========================================================================
  const renderArticleView = (post: BlogPost) => (
    <article
      style={customSurface ? { backgroundColor: customSurface } : undefined}
      className={`p-6 sm:p-8 ${radiusClass} ${cardSurfaceClass}`}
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
            <span>{post.authorName}</span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span>{(post.publishedAt ?? post.updatedAt).slice(0, 10)}</span>
        {(!blogCfg || blogCfg.showReadingTime) && (
          <>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              ~{estimateReadMinutes(post)} mnt baca
            </span>
          </>
        )}
      </div>
      <h1 className="font-display text-2xl sm:text-3xl font-bold text-balance mb-4">
        {post.title}
      </h1>
      <p className="text-sm sm:text-base opacity-80 mb-6 pb-6 border-b border-current/10">
        {post.excerpt}
      </p>
      {sanitizeMediaImageUrl(post.imageUrl) && (
        <div className={`mb-6 overflow-hidden border border-current/10 ${radiusClass}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={sanitizeMediaImageUrl(post.imageUrl)!}
            alt={post.title}
            referrerPolicy="no-referrer"
            className="w-full max-h-[380px] object-cover"
          />
        </div>
      )}
      {post.autoTocEnabled !== false &&
        extractMarkdownAutoToc(post.content).length >= 2 && (
          <div className="mb-6 p-4 rounded-xl border border-current/15 bg-current/[0.03] space-y-2 text-xs">
            <div className="font-mono text-[11px] font-bold uppercase tracking-wider opacity-75">
              Daftar Isi Otomatis (Auto-TOC)
            </div>
            <ul className="space-y-1 font-mono text-xs">
              {extractMarkdownAutoToc(post.content).map((item, idx) => (
                <li
                  key={`${item.anchorId}-${idx}`}
                  style={{ paddingLeft: `${Math.max(0, item.level - 1) * 12}px` }}
                >
                  <span style={{ color: accent }}>{idx + 1}.</span> {item.text}
                </li>
              ))}
            </ul>
          </div>
        )}
      <SimpleSafeMarkdown text={post.content} dropCap={isBroadsheet} />
      {post.citations && post.citations.length > 0 && (
        <div className="mt-8 pt-6 border-t border-current/15 space-y-2.5 text-xs">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider opacity-80">
            Referensi &amp; Sitasi Akademik ({post.citationStyle || 'APA'})
          </div>
          <ol className="space-y-1.5 list-decimal pl-4">
            {post.citations.map((cit, i) => (
              <li key={cit.id} className="leading-relaxed opacity-85">
                {formatAcademicCitation(cit, post.citationStyle || 'APA', i + 1)}
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  );

  // ===========================================================================
  // CUSTOM CODE + ADS TAIL
  // ===========================================================================
  const renderTailExtras = () => (
    <>
      {renderAdsForPlacement('in_content')}
      {renderAdsForPlacement('post_footer')}
      {(() => {
        const overrides = site.customCode?.fileOverrides ?? {};
        const extraHtml = Object.entries(overrides)
          .filter(([k]) => k.endsWith('.html'))
          .map(([, v]) => v)
          .join('\n');
        const extraCss = Object.entries(overrides)
          .filter(([k]) => k.endsWith('.css'))
          .map(([, v]) => v)
          .join('\n');
        const extraJs = Object.entries(overrides)
          .filter(([k]) => k.endsWith('.js'))
          .map(([, v]) => v)
          .join('\n');
        const mergedHtml = [site.customCode?.html ?? '', extraHtml].filter(Boolean).join('\n');
        const mergedCss = [site.customCode?.css ?? '', extraCss].filter(Boolean).join('\n');
        const mergedJs = [site.customCode?.js ?? '', extraJs].filter(Boolean).join('\n');
        if (!site.customCode?.enabled || (!mergedHtml.trim() && !mergedCss.trim() && !mergedJs.trim())) {
          return null;
        }
        return (
          <section
            aria-label="Komponen Kode Kustom Terisolasi"
            className={`overflow-hidden ${radiusClass} ${cardSurfaceClass}`}
            style={customSurface ? { backgroundColor: customSurface } : undefined}
          >
            <iframe
              title={`Kode Kustom ${site.name}`}
              sandbox="allow-scripts"
              srcDoc={buildSandboxedCodeSrcDoc({
                html: mergedHtml,
                css: mergedCss,
                js: mergedJs,
                channelId: `tenant_${site.id}`,
                surfaceMode: isDark ? 'dark' : 'light',
                accentHex: accent,
              })}
              style={{ height: `${site.customCode.sandboxHeightPx || 320}px` }}
              className="w-full block bg-transparent"
            />
          </section>
        );
      })()}
      <SitePublicOptInWidgets
        site={site}
        accent={accent}
        accentTextColor={accentTextColor}
        radiusClass={radiusClass}
        cardSurfaceClass={cardSurfaceClass}
        mutedTextClass={mutedTextClass}
        customSurface={customSurface}
      />
      {renderAdsForPlacement('bottom_banner')}
    </>
  );

  // ===========================================================================
  // SIDEBAR WIDGETS (For PHP 2-3 Col, Docs Sidebar, Split-Screen)
  // ===========================================================================
  const renderCategoryOrNavSidebar = (title: string) => (
    <aside className={`p-4 ${cardSurfaceClass} ${radiusClass} space-y-3`}>
      <div className="pb-2 border-b border-current/15 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
        {site.service === 'business' ? (
          <FolderOpen className="w-3.5 h-3.5" style={{ color: accent }} />
        ) : site.service === 'blog' ? (
          <Tag className="w-3.5 h-3.5" style={{ color: accent }} />
        ) : (
          <Hash className="w-3.5 h-3.5" style={{ color: accent }} />
        )}
        <span>{title}</span>
      </div>

      {site.service === 'business' ? (
        <div className="space-y-1 text-xs">
          <button
            type="button"
            onClick={() => setSelectedFilter('all')}
            className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between cursor-pointer transition-colors ${
              effectiveFilter === 'all' ? 'font-bold bg-current/10' : 'hover:bg-current/5'
            }`}
          >
            <span>Semua Produk</span>
            <span className="font-mono tabular-nums opacity-70">{activeProducts.length}</span>
          </button>
          {productCategories.map((cat) => {
            const count = activeProducts.filter((p) => p.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedFilter(cat)}
                className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between cursor-pointer transition-colors ${
                  effectiveFilter === cat ? 'font-bold bg-current/10' : 'hover:bg-current/5'
                }`}
              >
                <span className="truncate">{cat}</span>
                <span className="font-mono tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      ) : activeLayoutStyle === 'docs_handbook' ? (
        <div className="space-y-1 text-xs">
          <button
            type="button"
            onClick={() => setActivePost(null)}
            className={`w-full text-left px-2.5 py-1.5 cursor-pointer ${
              !activePost ? 'font-bold bg-current/10' : 'hover:bg-current/5'
            }`}
          >
            Ringkasan Indeks
          </button>
          {publishedPosts.map((post, idx) => (
            <button
              key={post.id}
              type="button"
              onClick={() => openPost(post)}
              className={`w-full text-left px-2.5 py-1.5 flex items-start gap-2 cursor-pointer ${
                activePost?.id === post.id ? 'font-bold bg-current/10' : 'hover:bg-current/5'
              }`}
            >
              <span className="font-mono text-[10px] opacity-60 pt-0.5 tabular-nums">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="line-clamp-2">{post.title}</span>
            </button>
          ))}
        </div>
      ) : site.service === 'blog' ? (
        <div className="space-y-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setSelectedFilter('all');
              setActivePost(null);
            }}
            className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between cursor-pointer ${
              effectiveFilter === 'all' ? 'font-bold bg-current/10' : 'hover:bg-current/5'
            }`}
          >
            <span>Semua Topik</span>
            <span className="font-mono tabular-nums opacity-70">{publishedPosts.length}</span>
          </button>
          {postTags.map((tag) => {
            const count = publishedPosts.filter((p) => p.tags.includes(tag)).length;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setSelectedFilter(tag);
                  setActivePost(null);
                }}
                className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between cursor-pointer ${
                  effectiveFilter === tag ? 'font-bold bg-current/10' : 'hover:bg-current/5'
                }`}
              >
                <span className="truncate">#{tag}</span>
                <span className="font-mono tabular-nums opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <nav aria-label="Daftar seksi halaman" className="space-y-1 text-xs">
          {visibleBlocks.map((blk, idx) => (
            <a
              key={blk.id}
              href={`#sec-${blk.id}`}
              className="flex items-start gap-2 px-2.5 py-1.5 hover:bg-current/5 transition-colors"
            >
              <span className="font-mono text-[10px] opacity-60 pt-0.5 tabular-nums">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span className="truncate">{blk.heading}</span>
            </a>
          ))}
        </nav>
      )}
    </aside>
  );

  const renderRightPortalWidgets = () => (
    <aside className="space-y-4">
      {site.service === 'business' ? (
        <div className={`p-4 ${cardSurfaceClass} ${radiusClass} space-y-3`}>
          <div className="pb-2 border-b border-current/15 flex items-center justify-between text-xs font-bold uppercase tracking-wider">
            <span className="inline-flex items-center gap-1.5">
              <ShoppingCart className="w-3.5 h-3.5" style={{ color: accent }} />
              <span>Keranjang Live</span>
            </span>
            <span className="font-mono tabular-nums">{cartCount} item</span>
          </div>
          {cart.length === 0 ? (
            <p className={`text-xs ${mutedTextClass}`}>
              Klik tombol tambah pada produk untuk langsung menghitung subtotal QRIS di sini.
            </p>
          ) : (
            <div className="space-y-2 text-xs">
              {cart.map((item) => (
                <div
                  key={item.product.id}
                  className="flex items-start justify-between gap-2 pb-2 border-b border-current/10"
                >
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{item.product.name}</p>
                    <p className="font-mono text-[11px] opacity-70 tabular-nums">
                      {item.qty} × Rp {item.product.priceIdr.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(item.product.id)}
                    aria-label={`Hapus ${item.product.name}`}
                    className="p-1 text-red-500 hover:bg-red-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="pt-1 flex items-center justify-between text-xs font-bold">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums">
              Rp {cartTotal.toLocaleString('id-ID')}
            </span>
          </div>
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => {
              setCartOpen(true);
            }}
            className="w-full py-2 px-3 text-xs font-semibold disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: accent, color: accentTextColor }}
          >
            Lanjut Checkout
          </button>
        </div>
      ) : site.service === 'blog' ? (
        <div className={`p-4 ${cardSurfaceClass} ${radiusClass} space-y-3`}>
          <div className="pb-2 border-b border-current/15 text-xs font-bold uppercase tracking-wider">
            Terbaru & Populer
          </div>
          {publishedPosts.length === 0 ? (
            <p className={`text-xs ${mutedTextClass}`}>Belum ada tulisan terbit.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {publishedPosts.slice(0, 5).map((post, idx) => (
                <button
                  key={post.id}
                  type="button"
                  onClick={() => openPost(post)}
                  className="w-full text-left flex items-start gap-2 hover:underline cursor-pointer"
                >
                  <span className="font-mono text-[11px] font-bold opacity-60 tabular-nums">
                    {idx + 1}.
                  </span>
                  <span className="line-clamp-2 font-medium">{post.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <div className={`p-4 ${cardSurfaceClass} ${radiusClass} space-y-2 text-xs`}>
        <div className="pb-2 border-b border-current/15 font-bold uppercase tracking-wider">
          Info Situs
        </div>
        <p className="font-semibold">{site.name}</p>
        <p className={`leading-relaxed ${mutedTextClass}`}>
          {site.seoDescription || `Portal resmi ${primaryDisplayHost}.`}
        </p>
        <p className="font-mono text-[11px] truncate" style={{ color: accent }}>
          https://{primaryDisplayHost}
        </p>
      </div>
    </aside>
  );

  // ===========================================================================
  // HEADER RENDERER (Supports Hamburger 3-bars, Kebab 3-dots, Dropdown & Hybrid)
  // ===========================================================================
  const renderStandardHeader = () => {
    if (!showSiteHeader) return null;
    const headerClassName = isNuxt
      ? 'sticky top-0 z-30 border-b border-white/10 bg-[#090D16]/85 backdrop-blur-md'
      : isNeoBrutalist
        ? isDark
          ? 'border-b-2 border-slate-100 bg-[#12151E]'
          : 'border-b-2 border-slate-950 bg-white'
        : isBroadsheet
          ? 'border-b-2 border-stone-900 dark:border-stone-200 bg-[#FBF9F5] dark:bg-[#12110F]'
          : isEditorialPaper
            ? 'border-b border-stone-300 dark:border-stone-800 bg-[#FBF9F5] dark:bg-[#12110F]'
            : isRetro
              ? isDark
                ? 'border-b border-emerald-500/40 bg-[#070B08] font-mono'
                : 'border-b-2 border-slate-900 bg-[#F4F4EE] font-mono'
              : isDark
                ? 'border-b border-[#232732] bg-[#13161C]'
                : 'border-b border-slate-200 bg-white';

    return (
      <>
        <SiteNavigationHeader
          site={site}
          activePageSlug={activePageSlug}
          links={effectiveHeaderLinks}
          navStyle={advDesign.headerNavStyle ?? 'hybrid_responsive'}
          mobileTriggerStyle={advDesign.mobileTriggerStyle ?? 'hamburger'}
          headerCta={advDesign.headerCta}
          primaryDisplayHost={primaryDisplayHost}
          accent={accent}
          accentTextColor={accentTextColor}
          isDark={isDark}
          radiusClass={radiusClass}
          containerWidthClass={containerWidthClass}
          headerClassName={headerClassName}
          customHeaderBg={customHeaderBg}
          showHeaderRss={showHeaderRss}
          showHeaderSearch={Boolean(advDesign.showHeaderSearch)}
          showHeaderThemeSwitcher={Boolean(advDesign.showHeaderThemeSwitcher)}
          headerThemeSwitcherStyle={advDesign.headerThemeSwitcherStyle ?? 'cycle'}
          visitorThemePreference={effectiveVisitorThemePreference}
          onChangeVisitorTheme={handleVisitorThemeChange}
          cartCount={cartCount}
          onOpenCart={() => setCartOpen(true)}
          onExitPreview={onExitPreview}
          onNavigateHref={handleNavigateHref}
          onNavigatePost={handleNavigatePostSlug}
          forcedViewport={forcedViewport}
        />
        {activeSubPage && !activePost && (
          <div
            data-testid="active-subpage-breadcrumb"
            className={`border-b text-xs ${
              isDark
                ? 'border-white/10 bg-white/[0.02] text-slate-300'
                : 'border-slate-200/80 bg-slate-50/70 text-slate-600'
            }`}
          >
            <div
              className={`${containerWidthClass} mx-auto px-5 py-2 flex items-center justify-between gap-3`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <a
                  href="/"
                  onClick={(e) => handleNavigateHref('/', e)}
                  className="hover:underline font-medium shrink-0"
                >
                  Beranda
                </a>
                <ChevronRight className="w-3.5 h-3.5 opacity-50 shrink-0" />
                <span className="font-semibold text-current truncate">
                  {activeSubPage.title}
                </span>
              </div>
              <span className="font-mono text-[11px] opacity-65 shrink-0">
                /{activeSubPage.slug}
              </span>
            </div>
          </div>
        )}
      </>
    );
  };

  const renderBlankCanvasNotice = () => (
    <section
      aria-label="Kanvas Kosong DIY"
      className={`py-16 px-6 text-center border border-dashed ${radiusClass} ${
        isDark
          ? 'border-white/15 bg-white/[0.02] text-slate-300'
          : 'border-slate-300 bg-white/70 text-slate-600'
      }`}
    >
      <p className="font-mono text-xs mb-2" style={{ color: accent }}>
        {primaryDisplayHost} · Mode DIY (0 Blok)
      </p>
      <h1 className="font-display text-2xl font-bold text-current">
        {site.name}
      </h1>
      <p className={`mt-2 text-sm max-w-md mx-auto ${mutedTextClass}`}>
        Kanvas ini dimulai dari 0 tanpa template bawaan. Tambahkan blok visual,
        artikel, produk, atau kode HTML/CSS/JS Anda dari Studio.
      </p>
    </section>
  );

  // ===========================================================================
  // MAIN SHELL COMPOSITION
  // ===========================================================================
  return (
    <div
      data-layout-style={activeLayoutStyle}
      data-creation-mode={creationMode}
      style={{
        ...(customBg ? { backgroundColor: customBg } : {}),
        ...(customText ? { color: customText } : {}),
        ...(bodyFontStack ? { fontFamily: bodyFontStack } : {}),
        ...(isNuxt && !customBg && !isPureCodeFullPage
          ? {
              backgroundImage: `radial-gradient(ellipse 70% 40% at 50% -10%, ${accent}24, transparent 70%)`,
            }
          : {}),
      }}
      className={`${rootBgClass} ${fontScaleClass} ${
        compactFrame ? 'min-h-[600px]' : 'min-h-screen'
      } flex flex-col overflow-x-clip`}
    >
      {/* Floating Return-to-Studio Escape Hatch when header is hidden in Preview */}
      {onExitPreview && !showSiteHeader && (
        <div className="fixed top-3 left-3 z-40">
          <button
            type="button"
            onClick={onExitPreview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900/90 text-white text-xs font-semibold shadow-sm hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Studio</span>
          </button>
        </div>
      )}

      {/* 0. PURE HTML/CSS/JS FULL-PAGE DIY SHELL */}
      {isPureCodeFullPage ? (
        <>
          {renderStandardHeader()}
          <main className="flex-1 flex flex-col w-full">
            {hasCustomCodeContent ? (
              <iframe
                title={`Kanvas DIY ${site.name}`}
                sandbox="allow-scripts"
                srcDoc={buildSandboxedCodeSrcDoc({
                  html: [
                    site.customCode?.html ?? '',
                    ...Object.entries(site.customCode?.fileOverrides ?? {})
                      .filter(([k]) => k.endsWith('.html'))
                      .map(([, v]) => v),
                  ]
                    .filter(Boolean)
                    .join('\n'),
                  css: [
                    site.customCode?.css ?? '',
                    ...Object.entries(site.customCode?.fileOverrides ?? {})
                      .filter(([k]) => k.endsWith('.css'))
                      .map(([, v]) => v),
                  ]
                    .filter(Boolean)
                    .join('\n'),
                  js: [
                    site.customCode?.js ?? '',
                    ...Object.entries(site.customCode?.fileOverrides ?? {})
                      .filter(([k]) => k.endsWith('.js'))
                      .map(([, v]) => v),
                  ]
                    .filter(Boolean)
                    .join('\n'),
                  channelId: `tenant_diy_${site.id}`,
                  surfaceMode: isDark ? 'dark' : 'light',
                  accentHex: accent,
                })}
                className={`w-full flex-1 block border-0 bg-transparent ${
                  compactFrame ? 'min-h-[560px]' : 'min-h-screen'
                }`}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center p-8">
                <div className="max-w-md text-center space-y-2">
                  <p className="font-mono text-xs" style={{ color: accent }}>
                    {primaryDisplayHost} · Pure HTML/CSS/JS DIY
                  </p>
                  <h1 className="font-display text-2xl font-bold">{site.name}</h1>
                  <p className={`text-sm ${mutedTextClass}`}>
                    Kanvas kode kosong penuh siap diisi. Tulis HTML, CSS, dan
                    JavaScript Anda di tab Kode Kustom pada Studio.
                  </p>
                </div>
              </div>
            )}
          </main>
        </>
      ) : isSplitScreen ? (
        <div
          className={`flex-1 grid grid-cols-1 ${
            compactFrame ? '2xl:grid-cols-12' : 'lg:grid-cols-12'
          }`}
        >
          <aside
            className={`${
              compactFrame
                ? '2xl:col-span-4 border-b 2xl:border-b-0 2xl:border-r 2xl:sticky 2xl:top-0 2xl:self-start'
                : 'lg:col-span-4 border-b lg:border-b-0 lg:border-r lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto'
            } p-6 sm:p-8 flex flex-col justify-between gap-6 ${
              isDark
                ? 'bg-[#11151E] border-[#232732]'
                : 'bg-white border-slate-200'
            }`}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-2">
                {onExitPreview && (
                  <button
                    type="button"
                    onClick={onExitPreview}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border ${radiusClass} cursor-pointer ${
                      isDark
                        ? 'border-white/15 text-slate-200'
                        : 'border-slate-300 text-slate-700'
                    }`}
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Studio</span>
                  </button>
                )}
                <span className="font-mono text-[11px] truncate" style={{ color: accent }}>
                  {primaryDisplayHost}
                </span>
              </div>

              <div>
                <h1 className="font-display text-2xl font-bold leading-tight">
                  {site.name}
                </h1>
                {site.seoDescription && (
                  <p className={`mt-2 text-xs sm:text-sm leading-relaxed ${mutedTextClass}`}>
                    {site.seoDescription}
                  </p>
                )}
              </div>

              {renderCategoryOrNavSidebar(
                site.service === 'business'
                  ? 'Kategori Produk'
                  : site.service === 'blog'
                    ? 'Topik Tulisan'
                    : 'Navigasi Seksi'
              )}
            </div>

            <div className="pt-4 border-t border-current/10 flex flex-wrap items-center justify-between gap-2 text-xs">
              {showHeaderRss && (
                <a
                  href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium hover:underline"
                >
                  <Rss className="w-3.5 h-3.5" />
                  <span>RSS 2.0</span>
                </a>
              )}
              {site.service === 'business' && (
                <button
                  type="button"
                  onClick={() => setCartOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold ${radiusClass} cursor-pointer`}
                  style={{ backgroundColor: accent, color: accentTextColor }}
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  <span className="tabular-nums">Keranjang ({cartCount})</span>
                </button>
              )}
            </div>
          </aside>

          <main
            className={`${
              compactFrame ? '2xl:col-span-8' : 'lg:col-span-8'
            } min-w-0 px-5 sm:px-8 ${spacingClass}`}
          >
            {renderAdsForPlacement('header_banner')}
            {activePost
              ? renderArticleView(activePost)
              : visibleBlocks.map((block, idx) => renderSingleBlock(block, idx))}
            {renderTailExtras()}
          </main>
        </div>
      ) : isPhpBoxed ? (
        /* 2. PHP CLASSIC BOXED PORTAL SHELL (2-COL & 3-COL) */
        <div className="flex-1 py-4 sm:py-6 px-3 sm:px-5">
          <div
            className={`${containerWidthClass} mx-auto border ${
              isDark
                ? 'border-slate-700 bg-[#0E121B]'
                : 'border-slate-300 bg-[#F8FAFC] shadow-sm'
            }`}
          >
            {/* Classic Portal Top Banner */}
            {showSiteHeader && (
              <header
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: accent, color: accentTextColor }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  {onExitPreview && (
                    <button
                      type="button"
                      onClick={onExitPreview}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-black/25 hover:bg-black/35 text-white cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Studio</span>
                    </button>
                  )}
                  <div className="min-w-0">
                    <div className="font-display text-lg font-bold truncate">
                      {site.name}
                    </div>
                    <div className="font-mono text-[11px] opacity-85 truncate">
                      https://{primaryDisplayHost}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  {showHeaderRss && (
                    <a
                      href={`/api/tenant/${encodeURIComponent(site.hostname)}?format=rss`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 font-medium"
                    >
                      <Rss className="w-3.5 h-3.5" />
                      <span>RSS</span>
                    </a>
                  )}
                  {site.service === 'business' && (
                    <button
                      type="button"
                      onClick={() => setCartOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-slate-900 font-bold cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span className="tabular-nums">Keranjang ({cartCount})</span>
                    </button>
                  )}
                </div>
              </header>
            )}

            {/* Classic Horizontal Sub-Navbar */}
            <nav
              aria-label="Navigasi Portal"
              className={`px-5 py-2 border-b text-xs font-semibold flex flex-wrap items-center gap-4 ${
                isDark
                  ? 'border-slate-700 bg-[#141925] text-slate-200'
                  : 'border-slate-300 bg-slate-100 text-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActivePost(null);
                  setSelectedFilter('all');
                }}
                className="hover:underline cursor-pointer"
              >
                Beranda
              </button>
              {site.service === 'business' && (
                <a href="#catalog" className="hover:underline">
                  Katalog Produk ({activeProducts.length})
                </a>
              )}
              {site.service === 'blog' && (
                <a href="#blog-feed" className="hover:underline">
                  Artikel ({publishedPosts.length})
                </a>
              )}
              {advDesign.customNavLinks.map((lnk, idx) => (
                <a
                  key={lnk.id || `${lnk.label}-${idx}`}
                  href={sanitizeHref(lnk.href)}
                  className="hover:underline"
                >
                  {lnk.label}
                </a>
              ))}
            </nav>

            {/* 2-Column or 3-Column Portal Grid */}
            <main
              className={`p-4 sm:p-5 grid grid-cols-1 ${
                compactFrame ? '2xl:grid-cols-12' : 'lg:grid-cols-12'
              } gap-5 items-start`}
            >
              <div
                className={`${
                  compactFrame ? '2xl:col-span-3' : 'lg:col-span-3'
                } min-w-0 space-y-4`}
              >
                {renderCategoryOrNavSidebar(
                  site.service === 'business'
                    ? 'Kategori Toko'
                    : site.service === 'blog'
                      ? 'Rubrik & Topik'
                      : 'Menu Direktori'
                )}
              </div>

              <div
                className={`${
                  compactFrame
                    ? isPhpPortal3Col
                      ? '2xl:col-span-6'
                      : '2xl:col-span-9'
                    : isPhpPortal3Col
                      ? 'lg:col-span-6'
                      : 'lg:col-span-9'
                } min-w-0 space-y-6`}
              >
                {renderAdsForPlacement('header_banner')}
                {activePost
                  ? renderArticleView(activePost)
                  : visibleBlocks.map((block, idx) => renderSingleBlock(block, idx))}
                {renderTailExtras()}
              </div>

              {isPhpPortal3Col && (
                <div
                  className={`${
                    compactFrame ? '2xl:col-span-3' : 'lg:col-span-3'
                  } min-w-0`}
                >
                  {renderRightPortalWidgets()}
                </div>
              )}
            </main>
          </div>
        </div>
      ) : isDocsSidebar ? (
        /* 3. DOCS / HANDBOOK STICKY LEFT SIDEBAR SHELL */
        <>
          {renderStandardHeader()}
          <main
            className={`flex-1 ${containerWidthClass} w-full mx-auto px-5 py-8 grid grid-cols-1 ${
              compactFrame ? '2xl:grid-cols-12' : 'lg:grid-cols-12'
            } gap-8 items-start`}
          >
            <div
              className={`${
                compactFrame
                  ? '2xl:col-span-3 2xl:sticky 2xl:top-6'
                  : 'lg:col-span-3 lg:sticky lg:top-6'
              } min-w-0`}
            >
              {renderCategoryOrNavSidebar(
                site.service === 'blog' ? 'Daftar Bab & Artikel' : 'Daftar Isi Halaman'
              )}
            </div>
            <div
              className={`${
                compactFrame ? '2xl:col-span-9' : 'lg:col-span-9'
              } min-w-0 space-y-8 max-w-3xl`}
            >
              {renderAdsForPlacement('header_banner')}
              {activePost
                ? renderArticleView(activePost)
                : visibleBlocks.map((block, idx) => renderSingleBlock(block, idx))}
              {renderTailExtras()}
            </div>
          </main>
        </>
      ) : isElementor ? (
        /* 4. ELEMENTOR FULL-BLEED ALTERNATING BANDS SHELL */
        <>
          {renderStandardHeader()}
          <main className="flex-1 w-full">
            {renderAdsForPlacement('header_banner')}
            {activePost ? (
              <div className={`${containerWidthClass} mx-auto px-5 py-10`}>
                {renderArticleView(activePost)}
              </div>
            ) : (
              visibleBlocks.map((block, idx) => {
                const isAltBand = idx % 2 === 1;
                return (
                  <div
                    key={block.id}
                    className={`w-full border-b ${
                      isDark
                        ? isAltBand
                          ? 'bg-[#121620] border-[#1F2534]'
                          : 'bg-[#0B0D11] border-[#1B202C]'
                        : isAltBand
                          ? 'bg-slate-100/80 border-slate-200/80'
                          : 'bg-white border-slate-200/70'
                    }`}
                  >
                    <div className={`${containerWidthClass} mx-auto px-5 py-10 sm:py-12`}>
                      {renderSingleBlock(block, idx)}
                    </div>
                  </div>
                );
              })
            )}
            <div className={`${containerWidthClass} mx-auto px-5 py-6 space-y-6`}>
              {renderTailExtras()}
            </div>
          </main>
        </>
      ) : (
        /* 5. CLASSIC / NUXT BENTO / BROADSHEET / NEO-BRUTALIST / RETRO / EDITORIAL SHELL */
        <>
          {renderStandardHeader()}
          <main
            className={`flex-1 ${containerWidthClass} w-full mx-auto px-5 ${spacingClass}`}
          >
            {renderAdsForPlacement('header_banner')}
            {activePost
              ? renderArticleView(activePost)
              : visibleBlocks.length === 0 && !hasCustomCodeContent
                ? renderBlankCanvasNotice()
                : visibleBlocks.map((block, idx) => renderSingleBlock(block, idx))}
            {renderTailExtras()}
          </main>
        </>
      )}

      {/* Minimal Floating Cart Trigger when Header is Hidden on Business Storefront */}
      {site.service === 'business' && !showSiteHeader && cartCount > 0 && (
        <div className="fixed bottom-4 right-4 z-40">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold shadow-md ${radiusClass} cursor-pointer`}
            style={{ backgroundColor: accent, color: accentTextColor }}
          >
            <ShoppingCart className="w-4 h-4" />
            <span className="tabular-nums">Keranjang ({cartCount})</span>
          </button>
        </div>
      )}

      {/* Tenant Footer (Multi-Column Custom Footer + Sitemap & RSS) */}
      {showSiteFooter && (
        <SiteCustomFooterView
          site={site}
          columns={advDesign.footerColumns ?? []}
          customFooterText={advDesign.customFooterText}
          accent={accent}
          isDark={isDark}
          isEditorialPaper={isEditorialPaper}
          containerWidthClass={containerWidthClass}
          customSurface={customSurface}
          onNavigateHref={handleNavigateHref}
          hasMobileDeckPadding={hasMobileDeckActive}
        />
      )}

      {/* PWA-Style Mobile Bottom Bar / Deck Navigation */}
      <SiteMobileBottomDeck
        site={site}
        config={mobileDeckCfg}
        activePageSlug={activePageSlug}
        accent={accent}
        accentTextColor={accentTextColor}
        isDark={isDark}
        forcedViewport={forcedViewport}
        compactFrame={compactFrame}
        onNavigateHref={handleNavigateHref}
      />

      {/* Optional Floating Corner Theme Switcher (Light / Dark / System) */}
      {Boolean(advDesign.showFloatingThemeSwitcher) && (
        <SiteFloatingThemeSwitcher
          position={advDesign.floatingThemeSwitcherPosition ?? 'bottom_right'}
          styleVariant={advDesign.floatingThemeSwitcherStyle ?? 'segmented'}
          preference={effectiveVisitorThemePreference}
          onChangePreference={handleVisitorThemeChange}
          isDark={isDark}
          accent={accent}
          accentTextColor={accentTextColor}
          radiusClass={radiusClass}
          hasMobileBottomDeck={hasMobileDeckActive}
        />
      )}

      {/* Storefront Interactive Cart & Merchant Payment Checkout Drawer (VZ Business *.jajanan.online) */}
      {cartOpen && (
        <StorefrontCheckoutDrawer
          site={site}
          isDark={isDark}
          accent={accent}
          accentTextColor={accentTextColor}
          radiusClass={radiusClass}
          cart={cart}
          onClose={() => setCartOpen(false)}
          onUpdateQty={updateCartQty}
          onRemoveItem={removeFromCart}
          onClearCart={() => setCart([])}
        />
      )}
    </div>
  );
}
