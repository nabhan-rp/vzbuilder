import {
  BLOG_LAYOUT_STYLES,
  BUILDER_LAYOUT_STYLES,
  BUSINESS_LAYOUT_STYLES,
  EXTRA_BLOG_TEMPLATES,
  EXTRA_BUILDER_TEMPLATES,
  EXTRA_BUSINESS_TEMPLATES,
} from './creativeTemplates';
import {
  CANONICAL_TEMPLATE_CATEGORIES,
  EXPANDED_BLOG_TEMPLATES,
  EXPANDED_BUILDER_TEMPLATES,
  EXPANDED_BUSINESS_TEMPLATES,
  normalizeTemplateCategory,
} from './expandedTemplates';
import {
  DEFAULT_HEADER_CTA,
  DEFAULT_MOBILE_BOTTOM_DECK,
  sanitizeFooterColumns,
  sanitizeHeaderCta,
  sanitizeHeaderNavStyle,
  sanitizeMobileBottomDeck,
  sanitizeMobileTriggerStyle,
  sanitizeNavLinks,
} from './sitePagesEngine';
import type {
  AdvancedDesignConfig,
  BlogLayoutStyle,
  BlogTemplateSettings,
  BuilderLayoutStyle,
  BuilderTemplateSettings,
  BusinessLayoutStyle,
  BusinessTemplateSettings,
  CustomCodeConfig,
  ServiceType,
  SiteAdSlot,
  SiteAdsConfig,
  SiteBlock,
  SiteCreationMode,
  SiteProject,
  SiteThemeConfig,
  TemplateStyleFamily,
} from './types';

export interface SiteThemePreset {
  id: string;
  service: ServiceType;
  name: string;
  description: string;
  theme: SiteThemeConfig;
}

export interface SiteTemplateBase {
  id: string;
  service: ServiceType;
  name: string;
  category: string;
  styleFamily?: TemplateStyleFamily;
  tagline: string;
  theme: SiteThemeConfig;
  buildBlocks: (siteName: string, hostname: string) => SiteBlock[];
}

export interface BuilderSiteTemplate extends SiteTemplateBase {
  service: 'builder';
  defaultSettings: BuilderTemplateSettings;
}

export interface BusinessSiteTemplate extends SiteTemplateBase {
  service: 'business';
  defaultSettings: BusinessTemplateSettings;
}

export interface BlogSiteTemplate extends SiteTemplateBase {
  service: 'blog';
  defaultSettings: BlogTemplateSettings;
}

export type SiteTemplateDefinition =
  | BuilderSiteTemplate
  | BusinessSiteTemplate
  | BlogSiteTemplate;

export const DEFAULT_BUILDER_SETTINGS: BuilderTemplateSettings = {
  layoutStyle: 'classic_stack',
  containerWidth: 'standard',
  heroVariant: 'split',
  showSectionIndex: false,
  ctaStyle: 'solid',
};

export const DEFAULT_BUSINESS_SETTINGS: BusinessTemplateSettings = {
  layoutStyle: 'classic_stack',
  catalogColumns: 3,
  showStockCount: true,
  showSku: true,
  buyButtonLabel: 'Tambah ke Keranjang',
  promoBanner: '',
};

export const DEFAULT_BLOG_SETTINGS: BlogTemplateSettings = {
  layoutStyle: 'classic_stack',
  feedLayout: 'grid',
  showReadingTime: true,
  showAuthorMeta: true,
  showTags: true,
  showRssButton: true,
};

function isValidBuilderLayoutStyle(val: unknown): val is BuilderLayoutStyle {
  return (
    typeof val === 'string' &&
    (BUILDER_LAYOUT_STYLES as readonly string[]).includes(val)
  );
}

function isValidBusinessLayoutStyle(val: unknown): val is BusinessLayoutStyle {
  return (
    typeof val === 'string' &&
    (BUSINESS_LAYOUT_STYLES as readonly string[]).includes(val)
  );
}

function isValidBlogLayoutStyle(val: unknown): val is BlogLayoutStyle {
  return (
    typeof val === 'string' &&
    (BLOG_LAYOUT_STYLES as readonly string[]).includes(val)
  );
}

export function sanitizeBuilderSettings(
  input: Partial<BuilderTemplateSettings> | undefined,
  fallback: BuilderTemplateSettings = DEFAULT_BUILDER_SETTINGS
): BuilderTemplateSettings {
  return {
    layoutStyle: isValidBuilderLayoutStyle(input?.layoutStyle)
      ? input.layoutStyle
      : (fallback.layoutStyle ?? 'classic_stack'),
    containerWidth:
      input?.containerWidth === 'compact' ||
      input?.containerWidth === 'standard' ||
      input?.containerWidth === 'wide'
        ? input.containerWidth
        : fallback.containerWidth,
    heroVariant:
      input?.heroVariant === 'split' ||
      input?.heroVariant === 'centered' ||
      input?.heroVariant === 'editorial'
        ? input.heroVariant
        : fallback.heroVariant,
    showSectionIndex:
      typeof input?.showSectionIndex === 'boolean'
        ? input.showSectionIndex
        : fallback.showSectionIndex,
    ctaStyle:
      input?.ctaStyle === 'solid' || input?.ctaStyle === 'outline'
        ? input.ctaStyle
        : fallback.ctaStyle,
  };
}

export function sanitizeBusinessSettings(
  input: Partial<BusinessTemplateSettings> | undefined,
  fallback: BusinessTemplateSettings = DEFAULT_BUSINESS_SETTINGS
): BusinessTemplateSettings {
  const buyLabel =
    typeof input?.buyButtonLabel === 'string' && input.buyButtonLabel.trim().length > 0
      ? input.buyButtonLabel.trim().slice(0, 40)
      : fallback.buyButtonLabel;
  const promo =
    typeof input?.promoBanner === 'string'
      ? input.promoBanner.trim().slice(0, 140)
      : fallback.promoBanner;
  return {
    layoutStyle: isValidBusinessLayoutStyle(input?.layoutStyle)
      ? input.layoutStyle
      : (fallback.layoutStyle ?? 'classic_stack'),
    catalogColumns:
      input?.catalogColumns === 2 || input?.catalogColumns === 3
        ? input.catalogColumns
        : fallback.catalogColumns,
    showStockCount:
      typeof input?.showStockCount === 'boolean'
        ? input.showStockCount
        : fallback.showStockCount,
    showSku:
      typeof input?.showSku === 'boolean' ? input.showSku : fallback.showSku,
    buyButtonLabel: buyLabel,
    promoBanner: promo,
  };
}

export function sanitizeBlogSettings(
  input: Partial<BlogTemplateSettings> | undefined,
  fallback: BlogTemplateSettings = DEFAULT_BLOG_SETTINGS
): BlogTemplateSettings {
  return {
    layoutStyle: isValidBlogLayoutStyle(input?.layoutStyle)
      ? input.layoutStyle
      : (fallback.layoutStyle ?? 'classic_stack'),
    feedLayout:
      input?.feedLayout === 'grid' ||
      input?.feedLayout === 'list' ||
      input?.feedLayout === 'magazine'
        ? input.feedLayout
        : fallback.feedLayout,
    showReadingTime:
      typeof input?.showReadingTime === 'boolean'
        ? input.showReadingTime
        : fallback.showReadingTime,
    showAuthorMeta:
      typeof input?.showAuthorMeta === 'boolean'
        ? input.showAuthorMeta
        : fallback.showAuthorMeta,
    showTags:
      typeof input?.showTags === 'boolean' ? input.showTags : fallback.showTags,
    showRssButton:
      typeof input?.showRssButton === 'boolean'
        ? input.showRssButton
        : fallback.showRssButton,
  };
}

export function resolveBuilderSettings(site: SiteProject): BuilderTemplateSettings {
  return sanitizeBuilderSettings(site.builderSettings, DEFAULT_BUILDER_SETTINGS);
}

export function resolveBusinessSettings(site: SiteProject): BusinessTemplateSettings {
  return sanitizeBusinessSettings(site.businessSettings, DEFAULT_BUSINESS_SETTINGS);
}

export function resolveBlogSettings(site: SiteProject): BlogTemplateSettings {
  return sanitizeBlogSettings(site.blogSettings, DEFAULT_BLOG_SETTINGS);
}

export const DEFAULT_ADVANCED_DESIGN: AdvancedDesignConfig = {
  customBgHex: '',
  customSurfaceHex: '',
  customTextHex: '',
  secondaryAccentHex: '',
  customHeaderHex: '',
  customCardHex: '',
  customSwatches: [
    '#2563EB',
    '#059669',
    '#D97706',
    '#DC2626',
    '#7C3AED',
    '#0F172A',
    '#1E293B',
    '#FAFAFA',
  ],
  headingFontId: 'jakarta',
  bodyFontId: 'jakarta',
  monoFontId: 'mono',
  customFonts: [],
  fontScale: 'normal',
  sectionSpacing: 'comfortable',
  customFooterText: '',
  faviconUrl: '',
  ogImageUrl: '',
  customNavLinks: [],
  headerNavStyle: 'hybrid_responsive',
  mobileTriggerStyle: 'hamburger',
  headerCta: { ...DEFAULT_HEADER_CTA },
  mobileBottomDeck: { ...DEFAULT_MOBILE_BOTTOM_DECK },
  footerColumns: [],
  showHeaderSearch: false,
  showHeaderThemeSwitcher: false,
  headerThemeSwitcherStyle: 'cycle',
  showFloatingThemeSwitcher: false,
  floatingThemeSwitcherPosition: 'bottom_right',
  floatingThemeSwitcherStyle: 'segmented',
  visitorThemeDefaultMode: 'site_default',
  showSiteHeader: true,
  showSiteFooter: true,
};

function sanitizeHexColor(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : '';
}

function sanitizeSafeAssetOrHref(val: unknown, allowRelative = true): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, 240);
  if (!trimmed) return '';
  if (allowRelative && (trimmed.startsWith('/') || trimmed.startsWith('#'))) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

export function sanitizeAdvancedDesign(
  input: Partial<AdvancedDesignConfig> | undefined,
  fallback: AdvancedDesignConfig = DEFAULT_ADVANCED_DESIGN
): AdvancedDesignConfig {
  if (!input) return { ...fallback };
  const rawLinks = Array.isArray(input.customNavLinks)
    ? sanitizeNavLinks(input.customNavLinks, 10, 0)
    : fallback.customNavLinks;

  const rawSwatches = Array.isArray(input.customSwatches)
    ? input.customSwatches
        .map((s) => sanitizeHexColor(s))
        .filter((s) => s.length > 0)
        .slice(0, 24)
    : (fallback.customSwatches ?? []);

  const rawCustomFonts = Array.isArray(input.customFonts)
    ? input.customFonts
        .filter(
          (f) =>
            f &&
            typeof f.id === 'string' &&
            typeof f.familyName === 'string' &&
            typeof f.dataUrl === 'string'
        )
        .slice(0, 12)
    : (fallback.customFonts ?? []);

  return {
    customBgHex:
      input.customBgHex !== undefined
        ? sanitizeHexColor(input.customBgHex)
        : fallback.customBgHex,
    customSurfaceHex:
      input.customSurfaceHex !== undefined
        ? sanitizeHexColor(input.customSurfaceHex)
        : fallback.customSurfaceHex,
    customTextHex:
      input.customTextHex !== undefined
        ? sanitizeHexColor(input.customTextHex)
        : fallback.customTextHex,
    secondaryAccentHex:
      input.secondaryAccentHex !== undefined
        ? sanitizeHexColor(input.secondaryAccentHex)
        : fallback.secondaryAccentHex,
    customHeaderHex:
      input.customHeaderHex !== undefined
        ? sanitizeHexColor(input.customHeaderHex)
        : (fallback.customHeaderHex ?? ''),
    customCardHex:
      input.customCardHex !== undefined
        ? sanitizeHexColor(input.customCardHex)
        : (fallback.customCardHex ?? ''),
    customSwatches: rawSwatches.length > 0 ? rawSwatches : (fallback.customSwatches ?? []),
    headingFontId:
      typeof input.headingFontId === 'string' && input.headingFontId.trim()
        ? input.headingFontId.trim().slice(0, 64)
        : (fallback.headingFontId ?? 'jakarta'),
    bodyFontId:
      typeof input.bodyFontId === 'string' && input.bodyFontId.trim()
        ? input.bodyFontId.trim().slice(0, 64)
        : (fallback.bodyFontId ?? 'jakarta'),
    monoFontId:
      typeof input.monoFontId === 'string' && input.monoFontId.trim()
        ? input.monoFontId.trim().slice(0, 64)
        : (fallback.monoFontId ?? 'mono'),
    customFonts: rawCustomFonts,
    fontScale:
      input.fontScale === 'compact' ||
      input.fontScale === 'normal' ||
      input.fontScale === 'relaxed'
        ? input.fontScale
        : fallback.fontScale,
    sectionSpacing:
      input.sectionSpacing === 'compact' ||
      input.sectionSpacing === 'comfortable' ||
      input.sectionSpacing === 'airy'
        ? input.sectionSpacing
        : fallback.sectionSpacing,
    customFooterText:
      typeof input.customFooterText === 'string'
        ? input.customFooterText.trim().slice(0, 180)
        : fallback.customFooterText,
    faviconUrl:
      input.faviconUrl !== undefined
        ? sanitizeSafeAssetOrHref(input.faviconUrl, true)
        : fallback.faviconUrl,
    ogImageUrl:
      input.ogImageUrl !== undefined
        ? sanitizeSafeAssetOrHref(input.ogImageUrl, true)
        : fallback.ogImageUrl,
    customNavLinks: rawLinks,
    headerNavStyle:
      input.headerNavStyle !== undefined
        ? sanitizeHeaderNavStyle(input.headerNavStyle, fallback.headerNavStyle ?? 'hybrid_responsive')
        : (fallback.headerNavStyle ?? 'hybrid_responsive'),
    mobileTriggerStyle:
      input.mobileTriggerStyle !== undefined
        ? sanitizeMobileTriggerStyle(input.mobileTriggerStyle, fallback.mobileTriggerStyle ?? 'hamburger')
        : (fallback.mobileTriggerStyle ?? 'hamburger'),
    headerCta:
      input.headerCta !== undefined
        ? sanitizeHeaderCta(input.headerCta, fallback.headerCta ?? DEFAULT_HEADER_CTA)
        : (fallback.headerCta ?? { ...DEFAULT_HEADER_CTA }),
    mobileBottomDeck:
      input.mobileBottomDeck !== undefined
        ? sanitizeMobileBottomDeck(
            input.mobileBottomDeck,
            fallback.mobileBottomDeck ?? DEFAULT_MOBILE_BOTTOM_DECK
          )
        : (fallback.mobileBottomDeck ?? { ...DEFAULT_MOBILE_BOTTOM_DECK }),
    footerColumns:
      input.footerColumns !== undefined
        ? sanitizeFooterColumns(input.footerColumns)
        : (fallback.footerColumns ?? []),
    showHeaderSearch:
      typeof input.showHeaderSearch === 'boolean'
        ? input.showHeaderSearch
        : Boolean(fallback.showHeaderSearch),
    showHeaderThemeSwitcher:
      typeof input.showHeaderThemeSwitcher === 'boolean'
        ? input.showHeaderThemeSwitcher
        : Boolean(fallback.showHeaderThemeSwitcher),
    headerThemeSwitcherStyle:
      input.headerThemeSwitcherStyle === 'segmented' ||
      input.headerThemeSwitcherStyle === 'dropdown' ||
      input.headerThemeSwitcherStyle === 'cycle'
        ? input.headerThemeSwitcherStyle
        : (fallback.headerThemeSwitcherStyle ?? 'cycle'),
    showFloatingThemeSwitcher:
      typeof input.showFloatingThemeSwitcher === 'boolean'
        ? input.showFloatingThemeSwitcher
        : Boolean(fallback.showFloatingThemeSwitcher),
    floatingThemeSwitcherPosition:
      input.floatingThemeSwitcherPosition === 'bottom_left' ||
      input.floatingThemeSwitcherPosition === 'bottom_right'
        ? input.floatingThemeSwitcherPosition
        : (fallback.floatingThemeSwitcherPosition ?? 'bottom_right'),
    floatingThemeSwitcherStyle:
      input.floatingThemeSwitcherStyle === 'segmented' ||
      input.floatingThemeSwitcherStyle === 'dropdown' ||
      input.floatingThemeSwitcherStyle === 'cycle'
        ? input.floatingThemeSwitcherStyle
        : (fallback.floatingThemeSwitcherStyle ?? 'segmented'),
    visitorThemeDefaultMode:
      input.visitorThemeDefaultMode === 'system' ||
      input.visitorThemeDefaultMode === 'site_default'
        ? input.visitorThemeDefaultMode
        : (fallback.visitorThemeDefaultMode ?? 'site_default'),
    showSiteHeader:
      typeof input.showSiteHeader === 'boolean'
        ? input.showSiteHeader
        : (fallback.showSiteHeader ?? true),
    showSiteFooter:
      typeof input.showSiteFooter === 'boolean'
        ? input.showSiteFooter
        : (fallback.showSiteFooter ?? true),
  };
}

export const DEFAULT_CUSTOM_CODE: CustomCodeConfig = {
  enabled: false,
  html: '',
  css: '',
  js: '',
  headMeta: '',
  sandboxHeightPx: 320,
  fullPageMode: false,
  editMode: 'visual_blocks',
  fileOverrides: {},
  customHtmlPlacement: 'after_blocks',
};

/**
 * Single Source of Truth for immutable system configuration paths.
 * Locks the entire top-level `config/` directory (case-insensitive) and any
 * `site.manifest.*` or `.vz-system*` manifest variants across VirtualFS,
 * ZIP/GitHub import, manual file creation/rename, and server-side persistence.
 */
export function isProtectedSystemConfigPath(rawPath: string): boolean {
  const normalized = rawPath
    .replace(/\\/g, '/')
    .trim()
    .replace(/^(?:\.\/|\/)+/, '')
    .toLowerCase();
  if (!normalized) return false;

  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) return false;

  // 1. Entire top-level `config/` directory (any depth, any capitalization)
  if (segments[0] === 'config') {
    return true;
  }

  // 2. Any system manifest file regardless of folder (`site.manifest.jsonl.txt`, `site.manifest.json`, `.vz-system*`)
  const filename = segments[segments.length - 1];
  if (
    filename === 'site.manifest' ||
    filename.startsWith('site.manifest.') ||
    filename.startsWith('.vz-system')
  ) {
    return true;
  }

  return false;
}

export function sanitizeCustomCode(
  input: Partial<CustomCodeConfig> | undefined,
  fallback: CustomCodeConfig = DEFAULT_CUSTOM_CODE
): CustomCodeConfig {
  if (!input) return { ...fallback };
  const rawOverrides =
    input.fileOverrides && typeof input.fileOverrides === 'object'
      ? input.fileOverrides
      : fallback.fileOverrides ?? {};
  const cleanOverrides: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(rawOverrides).slice(0, 32)) {
    const cleanKey = rawKey
      .trim()
      .replace(/^\/+/, '')
      .replace(/\.\.+/g, '')
      .replace(/[^a-zA-Z0-9_./-]/g, '')
      .slice(0, 96);
    if (!cleanKey || typeof rawVal !== 'string' || isProtectedSystemConfigPath(cleanKey)) {
      continue;
    }
    cleanOverrides[cleanKey] = rawVal.slice(0, 30_000);
  }
  const fullPageMode =
    typeof input.fullPageMode === 'boolean'
      ? input.fullPageMode
      : (fallback.fullPageMode ?? false);
  const editMode =
    input.editMode === 'visual_blocks' ||
    input.editMode === 'hybrid_tree' ||
    input.editMode === 'pure_code'
      ? input.editMode
      : fullPageMode
        ? 'pure_code'
        : fallback.editMode ?? (input.enabled ? 'hybrid_tree' : 'visual_blocks');

  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : fallback.enabled,
    html: typeof input.html === 'string' ? input.html.slice(0, 30_000) : fallback.html,
    css: typeof input.css === 'string' ? input.css.slice(0, 20_000) : fallback.css,
    js: typeof input.js === 'string' ? input.js.slice(0, 20_000) : fallback.js,
    headMeta:
      typeof input.headMeta === 'string'
        ? input.headMeta.slice(0, 10_000)
        : fallback.headMeta,
    sandboxHeightPx:
      typeof input.sandboxHeightPx === 'number' && Number.isFinite(input.sandboxHeightPx)
        ? Math.max(120, Math.min(1600, Math.floor(input.sandboxHeightPx)))
        : fallback.sandboxHeightPx,
    fullPageMode,
    editMode,
    fileOverrides: cleanOverrides,
    customHtmlPlacement:
      input.customHtmlPlacement === 'before_blocks' ||
      input.customHtmlPlacement === 'after_blocks'
        ? input.customHtmlPlacement
        : (fallback.customHtmlPlacement ?? 'after_blocks'),
  };
}

export const DEFAULT_ADS_CONFIG: SiteAdsConfig = {
  enabled: false,
  externalProviderName: 'External Ad Tag',
  vzAdsWaitlistEnabled: false,
  slots: [],
};

const ALLOWED_AD_PLACEMENTS = new Set([
  'header_banner',
  'in_content',
  'post_footer',
  'bottom_banner',
]);

export function sanitizeAdsConfig(
  input: Partial<SiteAdsConfig> | undefined,
  fallback: SiteAdsConfig = DEFAULT_ADS_CONFIG
): SiteAdsConfig {
  if (!input) return { ...fallback };
  const rawSlots = Array.isArray(input.slots)
    ? input.slots
        .slice(0, 8)
        .map((slot, idx): SiteAdSlot => {
          const placement = ALLOWED_AD_PLACEMENTS.has(slot.placement)
            ? slot.placement
            : 'in_content';
          const provider =
            slot.provider === 'vz_ads_coming_soon' ? 'vz_ads_coming_soon' : 'external';
          return {
            id:
              typeof slot.id === 'string' && slot.id.trim()
                ? slot.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
                : `ad_${idx + 1}`,
            label:
              typeof slot.label === 'string' && slot.label.trim()
                ? slot.label.trim().slice(0, 60)
                : `Slot Iklan ${idx + 1}`,
            placement,
            provider,
            enabled: Boolean(slot.enabled),
            codeHtml:
              typeof slot.codeHtml === 'string' ? slot.codeHtml.slice(0, 12_000) : '',
            maxHeightPx:
              typeof slot.maxHeightPx === 'number' && Number.isFinite(slot.maxHeightPx)
                ? Math.max(60, Math.min(600, Math.floor(slot.maxHeightPx)))
                : 120,
          };
        })
    : fallback.slots;

  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : fallback.enabled,
    externalProviderName:
      typeof input.externalProviderName === 'string' && input.externalProviderName.trim()
        ? input.externalProviderName.trim().slice(0, 64)
        : fallback.externalProviderName,
    vzAdsWaitlistEnabled:
      typeof input.vzAdsWaitlistEnabled === 'boolean'
        ? input.vzAdsWaitlistEnabled
        : fallback.vzAdsWaitlistEnabled,
    slots: rawSlots,
  };
}

// =============================================================================
// ISOLATED PER-SERVICE THEME PRESETS (5 per service, zero cross-service sharing)
// =============================================================================

export const BUILDER_THEME_PRESETS: readonly SiteThemePreset[] = [
  {
    id: 'builder-studio-cobalt',
    service: 'builder',
    name: 'Studio Cobalt',
    description: 'Biru tegas di latar putih bersih untuk agensi, SaaS, dan profil jasa.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
  },
  {
    id: 'builder-midnight-slate',
    service: 'builder',
    name: 'Midnight Terminal',
    description: 'Kanvas gelap kontras tinggi dengan tipografi mono untuk portofolio developer.',
    theme: {
      accentHex: '#38BDF8',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
  },
  {
    id: 'builder-violet-event',
    service: 'builder',
    name: 'Indigo Komunitas',
    description: 'Aksen ungu elegan dan sudut lembut untuk event, kelas, dan bio link.',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
  },
  {
    id: 'builder-architect-graphite',
    service: 'builder',
    name: 'Architectural Graphite',
    description: 'Monokrom arsitektural berbingkai tajam untuk studio visual & interior.',
    theme: {
      accentHex: '#1E293B',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
  },
  {
    id: 'builder-obsidian-launch',
    service: 'builder',
    name: 'Obsidian Launch',
    description: 'Mode gelap modern beraksen zamrud untuk peluncuran produk digital.',
    theme: {
      accentHex: '#10B981',
      surfaceMode: 'dark',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
  },
];

export const BUSINESS_THEME_PRESETS: readonly SiteThemePreset[] = [
  {
    id: 'biz-emerald-market',
    service: 'business',
    name: 'Emerald Storefront',
    description: 'Hijau tepercaya dengan keterbacaan harga tinggi untuk etalase & QRIS.',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
  },
  {
    id: 'biz-amber-kuliner',
    service: 'business',
    name: 'Roastery Amber',
    description: 'Nuansa hangat karamel & kopi yang menggugah selera untuk toko F&B.',
    theme: {
      accentHex: '#B45309',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
  },
  {
    id: 'biz-cyber-digital',
    service: 'business',
    name: 'Digital Vault Dark',
    description: 'Tema gelap modern untuk toko lisensi, software, dan gadget.',
    theme: {
      accentHex: '#3B82F6',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
  },
  {
    id: 'biz-rose-boutique',
    service: 'business',
    name: 'Atelier Rose',
    description: 'Sentuhan lembut elegan untuk butik fashion, florist, dan skincare.',
    theme: {
      accentHex: '#BE185D',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
  },
  {
    id: 'biz-slate-wholesale',
    service: 'business',
    name: 'Wholesale Steel',
    description: 'Tampilan rapi bergaya katalog B2B untuk grosir & pemesanan partai.',
    theme: {
      accentHex: '#334155',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
  },
];

export const BLOG_THEME_PRESETS: readonly SiteThemePreset[] = [
  {
    id: 'blog-editorial-paper',
    service: 'blog',
    name: 'Editorial Paper',
    description: 'Nuansa kertas baca klasik dengan aksen merah bata untuk majalah & esai.',
    theme: {
      accentHex: '#B45309',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
  },
  {
    id: 'blog-mono-docs',
    service: 'blog',
    name: 'Docs Mono Dark',
    description: 'Tema gelap berorientasi teks & catatan teknis untuk engineering blog.',
    theme: {
      accentHex: '#38BDF8',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
  },
  {
    id: 'blog-calm-journal',
    service: 'blog',
    name: 'Calm Ink Light',
    description: 'Tenang, lega, dan bebas distraksi untuk jurnal pribadi & catatan harian.',
    theme: {
      accentHex: '#334155',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
  },
  {
    id: 'blog-cobalt-digest',
    service: 'blog',
    name: 'Cobalt Newsletter',
    description: 'Biru jurnalisme modern untuk buletin mingguan & changelog produk.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
  },
  {
    id: 'blog-forest-travel',
    service: 'blog',
    name: 'Botanical Essay',
    description: 'Hijau rimba segar untuk cerita perjalanan, kuliner, dan kurasi buku.',
    theme: {
      accentHex: '#047857',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
  },
];

export const SERVICE_THEME_PRESETS: Record<ServiceType, readonly SiteThemePreset[]> = {
  builder: BUILDER_THEME_PRESETS,
  business: BUSINESS_THEME_PRESETS,
  blog: BLOG_THEME_PRESETS,
};

export const SITE_THEME_PRESETS: readonly SiteThemePreset[] = [
  ...BUILDER_THEME_PRESETS,
  ...BUSINESS_THEME_PRESETS,
  ...BLOG_THEME_PRESETS,
];

export function getThemePresetsForService(
  service: ServiceType
): readonly SiteThemePreset[] {
  return SERVICE_THEME_PRESETS[service];
}

function makeBlockId(prefix: string, idx: number): string {
  return `blk_${prefix}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

// =============================================================================
// VZ WEB BUILDER TEMPLATES (8 Curated Templates — builder.vz.gay)
// =============================================================================

export const BUILDER_TEMPLATES: readonly BuilderSiteTemplate[] = (
  [
  {
    id: 'builder-agency-launch',
    service: 'builder',
    name: 'Studio & Agensi Kreatif',
    category: 'Agensi & Jasa',
    tagline: 'Landing page tajam untuk agensi desain, konsultan digital, dan jasa kreatif.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      containerWidth: 'standard',
      heroVariant: 'split',
      showSectionIndex: true,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Studio Digital`,
        heading: `${siteName} — Desain & Produk Web yang Terukur`,
        subheading:
          'Kami membantu tim dan UMKM membangun identitas web cepat, rapi, dan siap menerima pengunjung dari seluruh perangkat.',
        ctaLabel: 'Lihat Paket Layanan',
        ctaHref: '#pricing',
        secondaryCtaLabel: 'Diskusi Proyek',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Kapabilitas Inti',
        heading: 'Fokus pada Kecepatan & Kejelasan Pesan',
        items: [
          {
            id: 'ag_1',
            title: 'Arsitektur Landing Page',
            description: 'Struktur pesan teruji untuk konversi pengunjung menjadi prospek.',
            meta: '01 · Strategi',
          },
          {
            id: 'ag_2',
            title: 'Sistem Desain Modular',
            description: 'Komponen konsisten yang mudah diperbarui tanpa menyentuh kode.',
            meta: '02 · Desain',
          },
          {
            id: 'ag_3',
            title: 'Performa Edge CDN',
            description: 'Halaman ringan dengan gambar terkompresi WebP/AVIF dan SEO otomatis.',
            meta: '03 · Performa',
          },
        ],
      },
      {
        id: makeBlockId('price', 3),
        type: 'pricing',
        visible: true,
        eyebrow: 'Transparansi Harga',
        heading: 'Paket Kemitraan Fleksibel',
        items: [
          {
            id: 'pr_1',
            title: 'Starter Page',
            description: '1 halaman penuh, optimasi SEO dasar, dan revisi 2 kali.',
            meta: 'Rp 1.500.000',
          },
          {
            id: 'pr_2',
            title: 'Growth Studio',
            description: 'Multi-seksi lengkap, integrasi analitik, dan aset visual kustom.',
            meta: 'Rp 3.900.000',
          },
          {
            id: 'pr_3',
            title: 'Retainer Bulanan',
            description: 'Pembaruan konten rutin, eksperimen CTA, dan dukungan prioritas.',
            meta: 'Rp 6.500.000/bln',
          },
        ],
      },
      {
        id: makeBlockId('cta', 4),
        type: 'cta',
        visible: true,
        eyebrow: 'Mulai Sekarang',
        heading: 'Jadwalkan Sesi Konsultasi 20 Menit',
        subheading: 'Ceritakan target proyek Anda dan dapatkan estimasi pengerjaan di hari yang sama.',
        ctaLabel: 'Hubungi Tim Kami',
        ctaHref: '#pricing',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'builder-dev-portfolio',
    service: 'builder',
    name: 'Portofolio Kreator & Developer',
    category: 'Portofolio',
    tagline: 'Tampilan gelap minimal bergaya terminal untuk engineer, penulis, dan maker.',
    theme: {
      accentHex: '#38BDF8',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      containerWidth: 'compact',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'outline',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `~/ ${hostname}`,
        heading: `${siteName} — Membangun Perangkat Lunak Ringkas & Cepat`,
        subheading:
          'Arsip karya pilihan, eksperimen open-source, dan catatan teknis seputar Cloudflare Workers, Next.js, dan sistem terdistribusi.',
        ctaLabel: 'Jelajahi Karya',
        ctaHref: '#features',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Proyek Pilihan',
        heading: 'Karya yang Sedang Berjalan di Produksi',
        items: [
          {
            id: 'dv_1',
            title: 'Edge Router & Proxy',
            description: 'Routing multi-tenant nol-latensi berbasis Cloudflare Workers + KV.',
            meta: 'TypeScript · Edge',
          },
          {
            id: 'dv_2',
            title: 'Media Optimizer CLI',
            description: 'Kompresi otomatis WebP & AVIF untuk memangkas ukuran aset hingga 75%.',
            meta: 'WebAssembly · R2',
          },
          {
            id: 'dv_3',
            title: 'Shortlink Gateway',
            description: 'Pemendek tautan cepat dengan analitik ringan dan API publik.',
            meta: 'Workers · D1',
          },
        ],
      },
      {
        id: makeBlockId('rich', 3),
        type: 'richtext',
        visible: true,
        eyebrow: 'Tentang Saya',
        heading: 'Prinsip Kerja & Ketersediaan',
        body: '## Terbuka untuk Kolaborasi\n\nSaya fokus membangun aplikasi web berkinerja tinggi dengan antarmuka bersih.\n\n- Audit performa & arsitektur frontend\n- Pengembangan MVP SaaS siap produksi\n- Konsultasi migrasi ke Cloudflare Edge',
      },
    ],
  },
  {
    id: 'builder-event-community',
    service: 'builder',
    name: 'Komunitas, Event & Bio Hub',
    category: 'Komunitas & Event',
    tagline: 'Cocok untuk acara meetup, komunitas hobi, dan halaman profil tautan terpusat.',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    defaultSettings: {
      containerWidth: 'standard',
      heroVariant: 'centered',
      showSectionIndex: false,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Komunitas Terbuka`,
        heading: `${siteName} — Bertemu, Berbagi & Berkarya Bersama`,
        subheading:
          'Agenda rutin mingguan, sesi diskusi terbuka, dan direktori sumber daya yang dikurasi langsung oleh anggota.',
        ctaLabel: 'Lihat Agenda & FAQ',
        ctaHref: '#faq',
        alignment: 'center',
      },
      {
        id: makeBlockId('testi', 2),
        type: 'testimonials',
        visible: true,
        eyebrow: 'Cerita Anggota',
        heading: 'Dampak Nyata dari Sesi Rutin',
        items: [
          {
            id: 'ev_1',
            title: 'Raka Pratama',
            description: 'Sesi bedah proyek hari Sabtu sangat membantu saya merilis situs pertama.',
            meta: 'Anggota sejak 2025',
          },
          {
            id: 'ev_2',
            title: 'Nadia Kusuma',
            description: 'Jaringannya suportif, materinya praktis, dan semua arsip bisa diakses ulang.',
            meta: 'Desainer Produk',
          },
        ],
      },
      {
        id: makeBlockId('faq', 3),
        type: 'faq',
        visible: true,
        eyebrow: 'Pertanyaan Umum',
        heading: 'Cara Bergabung dengan Komunitas',
        items: [
          {
            id: 'fq_1',
            title: 'Apakah keanggotaan gratis?',
            description: 'Ya, seluruh sesi diskusi daring dan dokumentasi terbuka untuk umum tanpa biaya.',
          },
          {
            id: 'fq_2',
            title: 'Bagaimana cara mendaftar menjadi pembicara?',
            description: 'Kirimkan ringkasan topik 1 paragraf melalui tautan pendaftaran di bawah ini.',
          },
        ],
      },
    ],
  },
  {
    id: 'builder-saas-product',
    service: 'builder',
    name: 'Peluncuran Produk SaaS & Aplikasi',
    category: 'SaaS & Produk',
    tagline: 'Halaman peluncuran aplikasi dengan sorotan fitur, testimoni, dan paket langganan.',
    theme: {
      accentHex: '#10B981',
      surfaceMode: 'dark',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      containerWidth: 'wide',
      heroVariant: 'split',
      showSectionIndex: false,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Rilis v2.0`,
        heading: `${siteName} — Otomasi Alur Kerja Tim dalam Satu Dasbor`,
        subheading:
          'Pangkas pekerjaan berulang hingga 60% dengan sinkronisasi real-time, webhook instan, dan laporan yang selalu mutakhir.',
        ctaLabel: 'Coba Gratis 14 Hari',
        ctaHref: '#pricing',
        secondaryCtaLabel: 'Lihat Fitur',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Mengapa Tim Beralih',
        heading: 'Dibangun untuk Kecepatan Eksekusi Harian',
        items: [
          {
            id: 'ss_1',
            title: 'Sinkronisasi Real-Time',
            description: 'Perubahan status proyek terlihat seluruh tim tanpa refresh manual.',
            meta: 'Latency < 80ms',
          },
          {
            id: 'ss_2',
            title: 'Integrasi API & Webhook',
            description: 'Hubungkan Slack, Telegram, atau pipeline internal dalam 3 menit.',
            meta: 'REST & Webhook',
          },
          {
            id: 'ss_3',
            title: 'Kontrol Akses Berperan',
            description: 'Atur hak akses admin, editor, dan peninjau dengan audit log lengkap.',
            meta: 'SSO Ready',
          },
        ],
      },
      {
        id: makeBlockId('price', 3),
        type: 'pricing',
        visible: true,
        eyebrow: 'Langganan',
        heading: 'Mulai Gratis, Tingkatkan Sesuai Skala',
        items: [
          {
            id: 'sp_1',
            title: 'Gratis',
            description: 'Hingga 3 proyek aktif, 2 anggota tim, dan ekspor CSV.',
            meta: 'Rp 0 / bln',
          },
          {
            id: 'sp_2',
            title: 'Pro Tim',
            description: 'Proyek tanpa batas, otomasi webhook, dan dukungan prioritas.',
            meta: 'Rp 149.000 / bln',
          },
          {
            id: 'sp_3',
            title: 'Enterprise',
            description: 'SSO kustom, SLA 99,9%, dan pendampingan onboarding.',
            meta: 'Hubungi Sales',
          },
        ],
      },
      {
        id: makeBlockId('faq', 4),
        type: 'faq',
        visible: true,
        eyebrow: 'FAQ Produk',
        heading: 'Pertanyaan Seputar Uji Coba',
        items: [
          {
            id: 'sf_1',
            title: 'Apakah uji coba 14 hari butuh kartu kredit?',
            description: 'Tidak perlu. Anda langsung mendapatkan akses penuh dan bisa berhenti kapan saja.',
          },
          {
            id: 'sf_2',
            title: 'Apakah data dapat diekspor keluar?',
            description: 'Ya, seluruh data dapat diekspor dalam format JSON dan CSV kapan pun dibutuhkan.',
          },
        ],
      },
    ],
  },
  {
    id: 'builder-link-bio',
    service: 'builder',
    name: 'Halaman Profil & Tautan Bio',
    category: 'Profil & Bio',
    tagline: 'Halaman ringkas terpusat untuk semua tautan sosial, karya, dan kontak cepat.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    defaultSettings: {
      containerWidth: 'compact',
      heroVariant: 'centered',
      showSectionIndex: false,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `@${hostname.split('.')[0]}`,
        heading: siteName,
        subheading:
          'Kreator digital, penulis catatan singkat, dan pembangun produk web mandiri. Semua tautan penting ada di sini.',
        ctaLabel: 'Kirim Pesan Langsung',
        ctaHref: '#cta',
        alignment: 'center',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Tautan Utama',
        heading: 'Pilih Tujuan Anda',
        items: [
          {
            id: 'lb_1',
            title: 'Karya & Studi Kasus Terbaru',
            description: 'Lihat kumpulan proyek pilihan yang dirilis tahun ini.',
            meta: 'Portofolio',
          },
          {
            id: 'lb_2',
            title: 'Template & Sumber Daya Gratis',
            description: 'Koleksi starter kit, preset, dan panduan praktis siap pakai.',
            meta: 'Unduh',
          },
          {
            id: 'lb_3',
            title: 'Jadwal Sesi 1-on-1',
            description: 'Diskusi singkat 30 menit untuk ulasan produk atau kolaborasi.',
            meta: 'Booking',
          },
        ],
      },
      {
        id: makeBlockId('cta', 3),
        type: 'cta',
        visible: true,
        eyebrow: 'Kolaborasi & Endorsement',
        heading: 'Ingin Bekerja Sama?',
        subheading: 'Kirim brief singkat proyek atau undangan acara melalui email resmi.',
        ctaLabel: 'Buka Kontak',
        ctaHref: '#features',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'builder-clinic-consultant',
    service: 'builder',
    name: 'Konsultan, Klinik & Jasa Profesional',
    category: 'Konsultan & Jasa',
    tagline: 'Tampilan kredibel dan menenangkan untuk praktik dokter, psikolog, hukum, atau pajak.',
    theme: {
      accentHex: '#0284C7',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
    defaultSettings: {
      containerWidth: 'standard',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Layanan Profesional`,
        heading: `${siteName} — Pendampingan Terstruktur & Rahasia Terjaga`,
        subheading:
          'Jadwalkan sesi konsultasi tatap muka atau daring dengan tenaga berpengalaman serta transparansi biaya sejak awal.',
        ctaLabel: 'Jadwalkan Konsultasi',
        ctaHref: '#cta',
        secondaryCtaLabel: 'Lihat Bidang Layanan',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Bidang Layanan',
        heading: 'Fokus Pendampingan Kami',
        items: [
          {
            id: 'cl_1',
            title: 'Asesmen Awal Komprehensif',
            description: 'Pemetaan kebutuhan menyeluruh sebelum menentukan langkah lanjutan.',
            meta: '45 Menit',
          },
          {
            id: 'cl_2',
            title: 'Sesi Daring & Tatap Muka',
            description: 'Jadwal fleksibel hari kerja dan akhir pekan sesuai kenyamanan Anda.',
            meta: 'Hybrid',
          },
          {
            id: 'cl_3',
            title: 'Ringkasan Tertulis & Tindak Lanjut',
            description: 'Setiap sesi dilengkapi ringkasan rekomendasi yang jelas dan mudah dipahami.',
            meta: 'Dokumentasi',
          },
        ],
      },
      {
        id: makeBlockId('faq', 3),
        type: 'faq',
        visible: true,
        eyebrow: 'Informasi Praktik',
        heading: 'Jam Operasional & Kerahasiaan',
        items: [
          {
            id: 'cf_1',
            title: 'Apakah informasi klien dijaga kerahasiaannya?',
            description: 'Seluruh berkas dan percakapan dilindungi standar etika profesi dan enkripsi.',
          },
          {
            id: 'cf_2',
            title: 'Bagaimana cara menjadwal ulang janji temu?',
            description: 'Perubahan jadwal dapat dilakukan maksimal 12 jam sebelum sesi berlangsung.',
          },
        ],
      },
      {
        id: makeBlockId('cta', 4),
        type: 'cta',
        visible: true,
        eyebrow: 'Reservasi',
        heading: 'Siap Memilih Jadwal Sesi Anda?',
        subheading: 'Admin kami siap membantu mencocokkan slot waktu terbaik dalam 1×24 jam.',
        ctaLabel: 'Buat Janji Temu',
        ctaHref: '#features',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'builder-course-workshop',
    service: 'builder',
    name: 'Kelas Online, Bootcamp & Workshop',
    category: 'Edukasi & Kelas',
    tagline: 'Struktur silabus, jadwal cohort, testimoni alumni, dan pendaftaran peserta.',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      containerWidth: 'standard',
      heroVariant: 'split',
      showSectionIndex: true,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Pendaftaran Batch Baru`,
        heading: `${siteName} — Belajar Praktis dari Studi Kasus Nyata`,
        subheading:
          'Program intensif 4 minggu bersama mentor praktisi, lengkap dengan sesi live review, rekaman seumur hidup, dan proyek portofolio.',
        ctaLabel: 'Daftar Batch Ini',
        ctaHref: '#pricing',
        secondaryCtaLabel: 'Lihat Kurikulum',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Kurikulum Terstruktur',
        heading: 'Apa yang Akan Anda Bangun',
        items: [
          {
            id: 'cw_1',
            title: 'Minggu 1–2: Fondasi & Arsitektur',
            description: 'Memahami pola kerja standar industri dari nol hingga prototipe.',
            meta: 'Modul 01–04',
          },
          {
            id: 'cw_2',
            title: 'Minggu 3: Proyek Mandiri',
            description: 'Membangun aplikasi atau karya nyata dengan umpan balik langsung mentor.',
            meta: 'Studi Kasus',
          },
          {
            id: 'cw_3',
            title: 'Minggu 4: Rilis & Demo Day',
            description: 'Presentasi karya akhir dan penyiapan portofolio siap dilamar.',
            meta: 'Sertifikat',
          },
        ],
      },
      {
        id: makeBlockId('testi', 3),
        type: 'testimonials',
        visible: true,
        eyebrow: 'Suara Alumni',
        heading: 'Pengalaman Peserta Batch Sebelumnya',
        items: [
          {
            id: 'ct_1',
            title: 'Bagas Mahendra',
            description: 'Materinya langsung bisa dipraktikkan di kantor dan review tugasnya sangat detail.',
            meta: 'Alumni Batch 03',
          },
          {
            id: 'ct_2',
            title: 'Sinta Dewi',
            description: 'Dari nol sampai punya 2 proyek live dalam sebulan. Mentornya responsif.',
            meta: 'Alumni Batch 04',
          },
        ],
      },
      {
        id: makeBlockId('price', 4),
        type: 'pricing',
        visible: true,
        eyebrow: 'Investasi Belajar',
        heading: 'Pilih Jalur Peserta',
        items: [
          {
            id: 'cp_1',
            title: 'Self-Paced',
            description: 'Akses seluruh rekaman video, modul PDF, dan forum komunitas.',
            meta: 'Rp 299.000',
          },
          {
            id: 'cp_2',
            title: 'Live Cohort + Review',
            description: '8 sesi live interaktif, bedah proyek mingguan, dan sertifikat kelulusan.',
            meta: 'Rp 799.000',
          },
        ],
      },
    ],
  },
  {
    id: 'builder-architecture-studio',
    service: 'builder',
    name: 'Studio Arsitektur, Interior & Fotografi',
    category: 'Kreatif & Visual',
    tagline: 'Estetika editorial lebar bergaris tajam untuk memamerkan karya ruang & visual.',
    theme: {
      accentHex: '#1E293B',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      containerWidth: 'wide',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'outline',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Studio Visual & Ruang`,
        heading: `${siteName} — Merancang Ruang yang Tenang & Fungsional`,
        subheading:
          'Karya arsitektur hunian tropis, tata interior komersial, dan dokumentasi visual yang mengutamakan cahaya alami serta kejujuran material.',
        ctaLabel: 'Lihat Karya Terpilih',
        ctaHref: '#features',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Karya Terpilih 2024–2026',
        heading: 'Indeks Proyek Studio',
        items: [
          {
            id: 'ar_1',
            title: 'Rumah Teduh Bintaro',
            description: 'Hunian dua lantai dengan taman dalam dan ventilasi silang alami.',
            meta: 'Residensial · 240 m²',
          },
          {
            id: 'ar_2',
            title: 'Kedai Ruang Utara',
            description: 'Renovasi ruang kopi berbahan batu alam, kayu jati, dan baja ekspos.',
            meta: 'Komersial · 110 m²',
          },
          {
            id: 'ar_3',
            title: 'Galeri Mini Kemang',
            description: 'Ruang pamer modular dengan pencahayaan terarah untuk pameran bergilir.',
            meta: 'Kultural · 180 m²',
          },
        ],
      },
      {
        id: makeBlockId('richtext', 3),
        type: 'richtext',
        visible: true,
        eyebrow: 'Pendekatan Studio',
        heading: 'Dari Sketsa Awal Hingga Serah Terima',
        body: '## Proses Kolaboratif\n\nSetiap proyek dimulai dari riset tapak, arah matahari, dan kebiasaan penghuni.\n\n- Survei lokasi & studi kelayakan ruang\n- Pengembangan konsep 3D & pemilihan material\n- Gambar kerja lengkap & supervisi berkala di lapangan',
      },
      {
        id: makeBlockId('cta', 4),
        type: 'cta',
        visible: true,
        eyebrow: 'Komisi Proyek Baru',
        heading: 'Diskusikan Rencana Ruang Anda',
        subheading: 'Tersedia slot pengerjaan baru untuk kuartal mendatang di Jabodetabek, Bandung, dan Bali.',
        ctaLabel: 'Kirim Brief Proyek',
        ctaHref: '#features',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'builder-video-podcast',
    service: 'builder',
    name: 'Kreator Video, Podcast & Media Hub',
    category: 'Media & Kreator',
    tagline: 'Halaman resmi saluran YouTube, podcast mingguan, jadwal siaran, dan paket sponsor.',
    theme: {
      accentHex: '#E11D48',
      surfaceMode: 'dark',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      containerWidth: 'wide',
      heroVariant: 'split',
      showSectionIndex: false,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Episode Baru Setiap Pekan`,
        heading: `${siteName} — Obrolan Jujur, Dokumenter & Podcast`,
        subheading:
          'Dengarkan episode terbaru, jelajahi catatan tautan tiap episode, dan temukan paket kolaborasi sponsor untuk brand Anda.',
        ctaLabel: 'Lihat Paket Sponsor',
        ctaHref: '#pricing',
        secondaryCtaLabel: 'Arsip Episode',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Episode Pilihan',
        heading: 'Sorotan Tayangan Terpopuler',
        items: [
          {
            id: 'vp_1',
            title: 'EP 42 · Membangun Studio Mandiri dari Nol',
            description: 'Bincang lengkap seputar perangkat audio, alur sunting, dan konsistensi rilis.',
            meta: '48 Menit · Audio & Video',
          },
          {
            id: 'vp_2',
            title: 'EP 41 · Di Balik Produksi Dokumenter Kota',
            description: 'Cerita lapangan, riset narasumber, dan manajemen tim produksi kecil.',
            meta: '36 Menit · Dokumenter',
          },
          {
            id: 'vp_3',
            title: 'EP 40 · Monetisasi Kreator Tanpa Kehilangan Suara',
            description: 'Strategi sponsor berulang, keanggotaan pembaca, dan produk pendamping.',
            meta: '52 Menit · Bedah Kasus',
          },
        ],
      },
      {
        id: makeBlockId('price', 3),
        type: 'pricing',
        visible: true,
        eyebrow: 'Media Kit & Sponsor',
        heading: 'Slot Kolaborasi Brand',
        items: [
          {
            id: 'vpp_1',
            title: 'Mid-Roll Mention',
            description: 'Segmen pembacaan 60 detik di tengah episode + tautan di deskripsi.',
            meta: 'Rp 2.500.000 / ep',
          },
          {
            id: 'vpp_2',
            title: 'Episode Khusus Sponsor',
            description: 'Integrasi penuh pembukaan, segmen demo, dan penempatan banner situs.',
            meta: 'Rp 6.000.000 / ep',
          },
        ],
      },
    ],
  },
  {
    id: 'builder-mobile-app',
    service: 'builder',
    name: 'Showcase Aplikasi Mobile & Utilitas',
    category: 'Aplikasi & Mobile',
    tagline: 'Landing page tajam untuk aplikasi iOS/Android dengan sorotan fitur, keamanan & rilis.',
    theme: {
      accentHex: '#0EA5E9',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    defaultSettings: {
      containerWidth: 'standard',
      heroVariant: 'centered',
      showSectionIndex: false,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Tersedia di iOS & Android`,
        heading: `${siteName} — Catat, Pantau & Selesaikan Lebih Cepat`,
        subheading:
          'Aplikasi ringan bebas iklan dengan sinkronisasi lintas perangkat, mode luring penuh, dan privasi terenkripsi.',
        ctaLabel: 'Unduh Sekarang',
        ctaHref: '#cta',
        secondaryCtaLabel: 'Lihat Fitur',
        alignment: 'center',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Keunggulan Utama',
        heading: 'Dirancang untuk Pemakaian Harian Tanpa Hambatan',
        items: [
          {
            id: 'ma_1',
            title: 'Mode Luring Otomatis',
            description: 'Tetap lancar dibuka di kereta atau pesawat, tersinkronisasi saat daring.',
            meta: 'Offline-First',
          },
          {
            id: 'ma_2',
            title: 'Widget Layar Beranda',
            description: 'Pantau target harian dalam sekali pandang tanpa membuka aplikasi penuh.',
            meta: 'iOS & Android',
          },
          {
            id: 'ma_3',
            title: 'Privasi Data Utama',
            description: 'Tanpa pelacak pihak ketiga; seluruh cadangan terenkripsi ujung ke ujung.',
            meta: 'Zero Tracker',
          },
        ],
      },
      {
        id: makeBlockId('faq', 3),
        type: 'faq',
        visible: true,
        eyebrow: 'Tanya Jawab',
        heading: 'Informasi Unduhan & Sinkronisasi',
        items: [
          {
            id: 'maf_1',
            title: 'Apakah fitur dasar gratis selamanya?',
            description: 'Ya, seluruh fitur pencatatan inti gratis tanpa batas waktu.',
          },
          {
            id: 'maf_2',
            title: 'Apakah bisa ekspor data ke CSV/JSON?',
            description: 'Tentu, menu ekspor penuh tersedia di pengaturan akun kapan saja.',
          },
        ],
      },
    ],
  },
  {
    id: 'builder-nonprofit-ngo',
    service: 'builder',
    name: 'Organisasi Sosial, Yayasan & Inisiatif',
    category: 'Sosial & Yayasan',
    tagline: 'Halaman transparan untuk laporan dampak, program lapangan, dan ajakan relawan.',
    theme: {
      accentHex: '#047857',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
    defaultSettings: {
      containerWidth: 'standard',
      heroVariant: 'editorial',
      showSectionIndex: true,
      ctaStyle: 'solid',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Inisiatif Terbuka & Transparan`,
        heading: `${siteName} — Bergerak Bersama untuk Dampak Nyata`,
        subheading:
          'Kami menyalurkan dukungan pendidikan, literasi digital, dan ketahanan pangan komunitas dengan laporan publik berkala.',
        ctaLabel: 'Gabung Relawan',
        ctaHref: '#cta',
        secondaryCtaLabel: 'Lihat Program',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Pilar Program',
        heading: 'Fokus Kegiatan Tahun Ini',
        items: [
          {
            id: 'ng_1',
            title: 'Ruang Baca & Literasi Anak',
            description: 'Pengadaan 1.200 buku cerita dan sudut baca aktif di 14 desa binaan.',
            meta: 'Pendidikan',
          },
          {
            id: 'ng_2',
            title: 'Pelatihan Keterampilan Digital',
            description: 'Kelas praktis pemasaran daring dan pembukuan untuk pelaku usaha kecil.',
            meta: 'Pemberdayaan',
          },
          {
            id: 'ng_3',
            title: 'Laporan Dana Terbuka',
            description: 'Ringkasan penyaluran bulanan dapat diaudit dan diunduh oleh seluruh donatur.',
            meta: 'Transparansi',
          },
        ],
      },
      {
        id: makeBlockId('cta', 3),
        type: 'cta',
        visible: true,
        eyebrow: 'Ambil Bagian',
        heading: 'Jadilah Relawan atau Mitra Program',
        subheading: 'Kontribusi waktu, keahlian, maupun dukungan logistik sangat berarti bagi komunitas.',
        ctaLabel: 'Daftar Relawan',
        ctaHref: '#features',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'builder-wedding-rsvp',
    service: 'builder',
    name: 'Undangan Digital, Acara & RSVP',
    category: 'Undangan & Acara',
    tagline: 'Tata letak elegan bergaya editorial untuk undangan pernikahan, peluncuran, atau gala.',
    theme: {
      accentHex: '#9D174D',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
    defaultSettings: {
      containerWidth: 'compact',
      heroVariant: 'centered',
      showSectionIndex: false,
      ctaStyle: 'outline',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Undangan Resmi`,
        heading: `${siteName} — Merayakan Hari Bahagia Bersama`,
        subheading:
          'Dengan penuh rasa syukur, kami mengundang Bapak/Ibu/Sahabat untuk hadir dan berbagi kebahagiaan pada rangkaian acara kami.',
        ctaLabel: 'Lihat Susunan Acara',
        ctaHref: '#features',
        alignment: 'center',
      },
      {
        id: makeBlockId('feat', 2),
        type: 'features',
        visible: true,
        eyebrow: 'Rangkaian Acara',
        heading: 'Waktu & Lokasi Pelaksanaan',
        items: [
          {
            id: 'wd_1',
            title: 'Sesi Pembukaan & Akad',
            description: 'Sabtu, 19 Desember 2026 · Pukul 09.00 – 10.30 WIB di Pendopo Taman.',
            meta: '09.00 WIB',
          },
          {
            id: 'wd_2',
            title: 'Ramah Tamah & Jamuan',
            description: 'Sabtu, 19 Desember 2026 · Pukul 11.30 – 14.30 WIB di Aula Utama.',
            meta: '11.30 WIB',
          },
          {
            id: 'wd_3',
            title: 'Panduan Parkir & Akses',
            description: 'Tersedia layanan valet dan penjemputan dari gerbang utara area taman.',
            meta: 'Lokasi',
          },
        ],
      },
      {
        id: makeBlockId('cta', 3),
        type: 'cta',
        visible: true,
        eyebrow: 'Konfirmasi Kehadiran',
        heading: 'Mohon Konfirmasi Kehadiran Anda',
        subheading: 'Bantu kami menyiapkan tempat duduk dan jamuan terbaik bagi keluarga Anda.',
        ctaLabel: 'Konfirmasi RSVP',
        ctaHref: '#features',
        alignment: 'center',
      },
    ],
  },
  ...EXTRA_BUILDER_TEMPLATES,
  ...EXPANDED_BUILDER_TEMPLATES,
] as readonly BuilderSiteTemplate[]
).map((tpl) => ({
  ...tpl,
  category: normalizeTemplateCategory('builder', tpl.category),
}));

// =============================================================================
// VZ BUSINESS MARKETPLACE TEMPLATES (8 Curated Templates — business.vz.gay)
// =============================================================================

export const BUSINESS_TEMPLATES: readonly BusinessSiteTemplate[] = (
  [
  {
    id: 'biz-kuliner-store',
    service: 'business',
    name: 'Etalase Kuliner & Kopi UMKM',
    category: 'Kuliner & F&B',
    tagline: 'Katalog produk responsif + keranjang QRIS untuk kopi, bakery, dan kuliner lokal.',
    theme: {
      accentHex: '#B45309',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
    defaultSettings: {
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Tambah ke Keranjang',
      promoBanner: 'Gratis ongkir area kota min. belanja Rp100.000 · Pembayaran QRIS instan',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Etalase Resmi`,
        heading: `${siteName} — Segar Setiap Hari, Pesan Langsung dari Dapur`,
        subheading:
          'Pilih menu favorit Anda langsung dari katalog di bawah dan selesaikan transaksi cepat melalui QRIS tanpa potongan perantara.',
        ctaLabel: 'Belanja Sekarang',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Menu & Katalog Aktif',
        heading: 'Produk Tersedia Hari Ini',
        subheading: 'Stok diperbarui langsung dari studio VZ Business.',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 3),
        type: 'features',
        visible: true,
        eyebrow: 'Jaminan Mutu',
        heading: 'Kenapa Pesan Langsung di Toko Kami',
        items: [
          {
            id: 'ku_1',
            title: 'Diproses Segar Harian',
            description: 'Pesanan dikirim di hari yang sama setelah konfirmasi pembayaran.',
            meta: 'Fresh Batch',
          },
          {
            id: 'ku_2',
            title: 'Pembayaran QRIS Instan',
            description: 'Dukung seluruh e-wallet dan m-banking Indonesia tanpa biaya tambahan.',
            meta: 'QRIS Dinamis',
          },
          {
            id: 'ku_3',
            title: 'Harga Resmi Tanpa Markup',
            description: 'Lebih hemat dibandingkan memesan melalui aplikasi pihak ketiga.',
            meta: 'Harga Langsung',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-digital-goods',
    service: 'business',
    name: 'Toko Produk Digital & Lisensi',
    category: 'Produk Digital',
    tagline: 'Etalase modern untuk jual preset, e-book, UI kit, atau template produktivitas.',
    theme: {
      accentHex: '#3B82F6',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      catalogColumns: 2,
      showStockCount: false,
      showSku: true,
      buyButtonLabel: 'Beli Lisensi Instan',
      promoBanner: 'Unduhan otomatis setelah konfirmasi QRIS · Termasuk pembaruan minor gratis',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Digital Storefront`,
        heading: `${siteName} — Aset Digital Siap Pakai untuk Kreator`,
        subheading:
          'Unduh instan setelah pembayaran terverifikasi. Termasuk pembaruan versi minor gratis dan lisensi penggunaan komersial.',
        ctaLabel: 'Lihat Katalog Digital',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Produk Digital',
        heading: 'Koleksi Template & Lisensi',
        subheading: 'Setiap pembelian disertai tautan unduhan cepat dan catatan rilis.',
        alignment: 'left',
      },
      {
        id: makeBlockId('faq', 3),
        type: 'faq',
        visible: true,
        eyebrow: 'Lisensi & Pengiriman',
        heading: 'Informasi Pembelian Produk Digital',
        items: [
          {
            id: 'dg_1',
            title: 'Bagaimana cara mendapatkan file setelah membayar?',
            description: 'Tautan unduhan otomatis dikirim ke email Anda segera setelah QRIS terverifikasi.',
          },
          {
            id: 'dg_2',
            title: 'Apakah boleh digunakan untuk proyek klien?',
            description: 'Ya, lisensi standar mencakup penggunaan pribadi dan proyek klien komersial.',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-boutique-fashion',
    service: 'business',
    name: 'Butik & Gaya Hidup Minimalis',
    category: 'Fashion & Gaya Hidup',
    tagline: 'Tata letak lapang beraksen hangat untuk brand lokal, aksesori, dan kerajinan.',
    theme: {
      accentHex: '#BE185D',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
    defaultSettings: {
      catalogColumns: 3,
      showStockCount: true,
      showSku: false,
      buyButtonLabel: 'Masukkan Tas Belanja',
      promoBanner: 'Koleksi Kapsul Terbatas · Tukar ukuran gratis dalam 7 hari',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Koleksi Musim Ini`,
        heading: `${siteName} — Dibuat Terbatas, Dipakai Bertahun-tahun`,
        subheading:
          'Koleksi kapsul produksi lokal dalam jumlah terbatas dengan bahan pilihan dan pengemasan ramah lingkungan.',
        ctaLabel: 'Eksplorasi Koleksi',
        ctaHref: '#catalog',
        alignment: 'center',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Katalog Butik',
        heading: 'Edisi Tersedia',
        subheading: 'Stok diperbarui otomatis untuk setiap ukuran dan warna.',
        alignment: 'left',
      },
      {
        id: makeBlockId('cta', 3),
        type: 'cta',
        visible: true,
        eyebrow: 'Pesanan Khusus & Grosir',
        heading: 'Butuh Paket Kado atau Kerja Sama Stokis?',
        subheading: 'Hubungi tim butik kami untuk penawaran khusus pembelian rombongan.',
        ctaLabel: 'Hubungi Butik',
        ctaHref: '#catalog',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'biz-tech-gadgets',
    service: 'business',
    name: 'Toko Gadget, Aksesori & Elektronik',
    category: 'Elektronik',
    tagline: 'Katalog presisi dengan kode SKU, stok real-time, dan info garansi resmi.',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Pesan Unit Sekarang',
      promoBanner: 'Garansi resmi 12 bulan · Cek nomor seri & SKU langsung di katalog',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Authorized Gear`,
        heading: `${siteName} — Perangkat Pilihan Bergaransi Resmi`,
        subheading:
          'Keyboard mekanikal, charger GaN, hub USB-C, dan aksesori kerja yang sudah melalui uji kualitas sebelum dikirim.',
        ctaLabel: 'Lihat Katalog Unit',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Stok Gudang Hari Ini',
        heading: 'Unit & Aksesori Siap Kirim',
        subheading: 'Kode SKU tercantum jelas untuk verifikasi varian & garansi.',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 3),
        type: 'features',
        visible: true,
        eyebrow: 'Standar Pengiriman',
        heading: 'Aman Sampai Tujuan',
        items: [
          {
            id: 'tg_1',
            title: 'Segel Pabrik & QC Cek',
            description: 'Setiap unit diverifikasi nomor serinya sebelum dikemas.',
            meta: '100% Original',
          },
          {
            id: 'tg_2',
            title: 'Kemas Kardus + Bubble Ganda',
            description: 'Perlindungan benturan standar ekspedisi seluruh Indonesia.',
            meta: 'Asuransi Aktif',
          },
          {
            id: 'tg_3',
            title: 'Klaim Garansi Dibantu Penuh',
            description: 'Cukup simpan nomor invoice & SKU untuk proses penggantian cepat.',
            meta: '12 Bulan',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-florist-hampers',
    service: 'business',
    name: 'Toko Bunga, Kado & Hampers Musiman',
    category: 'Kado & Hampers',
    tagline: 'Etalase 2 kolom yang lapang untuk rangkaian bunga, bingkisan, dan kado korporat.',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
    defaultSettings: {
      catalogColumns: 2,
      showStockCount: true,
      showSku: false,
      buyButtonLabel: 'Pesan & Tulis Kartu',
      promoBanner: 'Pengiriman Same-Day tersedia untuk pesanan sebelum pukul 14.00 WIB',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Studio Bunga & Kado`,
        heading: `${siteName} — Rangkaian Segar & Hampers Penuh Makna`,
        subheading:
          'Dirangkai manual setiap pagi dengan bunga segar pilihan dan kartu ucapan personal yang ditulis sesuai pesan Anda.',
        ctaLabel: 'Pilih Rangkaian',
        ctaHref: '#catalog',
        alignment: 'center',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Pilihan Populer',
        heading: 'Buket & Paket Hampers Tersedia',
        subheading: 'Setiap paket sudah termasuk kartu ucapan dan kotak pelindung.',
        alignment: 'left',
      },
      {
        id: makeBlockId('testi', 3),
        type: 'testimonials',
        visible: true,
        eyebrow: 'Ulasan Pembeli',
        heading: 'Dipercaya untuk Momen Penting',
        items: [
          {
            id: 'fh_1',
            title: 'Dina Larasati',
            description: 'Bunganya masih sangat segar saat sampai dan pengemasannya elegan.',
            meta: 'Pesanan Same-Day',
          },
          {
            id: 'fh_2',
            title: 'Tim HR Nusantara',
            description: 'Pesan 35 box hampers akhir tahun, semua terkirim rapi tepat waktu.',
            meta: 'Klien Korporat',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-beauty-skincare',
    service: 'business',
    name: 'Brand Skincare, Parfum & Perawatan',
    category: 'Kecantikan',
    tagline: 'Etalase bersih berfokus pada manfaat bahan aktif, testimoni, dan paket bundling.',
    theme: {
      accentHex: '#BE185D',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'soft',
    },
    defaultSettings: {
      catalogColumns: 3,
      showStockCount: false,
      showSku: false,
      buyButtonLabel: 'Tambah ke Keranjang',
      promoBanner: 'BPOM terdaftar · Gratis pouch travel untuk pembelian paket bundling',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Official Store`,
        heading: `${siteName} — Formula Lembut untuk Rutinitas Harian`,
        subheading:
          'Dikembangkan dengan bahan aktif teruji dermatologis, tanpa pewangi berlebih, dan aman dipakai setiap hari di iklim tropis.',
        ctaLabel: 'Lihat Produk',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Rangkaian Perawatan',
        heading: 'Produk & Paket Bundling',
        subheading: 'Pilih satuan atau paket hemat untuk perawatan pagi & malam.',
        alignment: 'left',
      },
      {
        id: makeBlockId('faq', 3),
        type: 'faq',
        visible: true,
        eyebrow: 'Panduan Pemakaian',
        heading: 'Pertanyaan Seputar Formula',
        items: [
          {
            id: 'bs_1',
            title: 'Apakah cocok untuk kulit sensitif?',
            description: 'Formula kami bebas alkohol keras dan telah melewati uji iritasi ringan.',
          },
          {
            id: 'bs_2',
            title: 'Bagaimana urutan pemakaian yang disarankan?',
            description: 'Mulai dari pembersih lembut, serum hidrasi, lalu pelembap dan tabir surya di pagi hari.',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-service-booking',
    service: 'business',
    name: 'Paket Jasa, Foto & Reservasi Studio',
    category: 'Jasa & Booking',
    tagline: 'Jual paket pemotretan, sewa studio, atau jasa kreatif langsung lewat checkout QRIS.',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      catalogColumns: 2,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Amankan Slot Booking',
      promoBanner: 'DP aman via QRIS · Konfirmasi jadwal langsung setelah pembayaran',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Booking Langsung`,
        heading: `${siteName} — Pilih Paket Jasa & Kunci Jadwal Anda`,
        subheading:
          'Harga transparan tanpa biaya tersembunyi. Pilih paket yang sesuai, bayar tanda jadi via QRIS, dan jadwal otomatis terkunci.',
        ctaLabel: 'Lihat Paket Booking',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Paket Tersedia',
        heading: 'Katalog Layanan & Slot Studio',
        subheading: 'Angka stok menunjukkan kuota slot yang tersisa minggu ini.',
        alignment: 'left',
      },
      {
        id: makeBlockId('cta', 3),
        type: 'cta',
        visible: true,
        eyebrow: 'Butuh Paket Kustom?',
        heading: 'Produksi Skala Besar atau Proyek Multi-Hari?',
        subheading: 'Tim produksi kami siap menyiapkan penawaran khusus sesuai daftar kebutuhan Anda.',
        ctaLabel: 'Minta Penawaran',
        ctaHref: '#catalog',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'biz-wholesale-reseller',
    service: 'business',
    name: 'Katalog Grosir, Pre-Order & Reseller',
    category: 'Grosir & B2B',
    tagline: 'Katalog padat bergaya B2B dengan SKU, stok gudang, dan alur pemesanan partai.',
    theme: {
      accentHex: '#334155',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Tambah ke Order Grosir',
      promoBanner: 'Harga bertingkat untuk mitra reseller · Minimum order fleksibel',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Portal Grosir & Mitra`,
        heading: `${siteName} — Suplai Stabil & Harga Pabrik Langsung`,
        subheading:
          'Pantau ketersediaan stok harian per SKU dan ajukan pesanan grosir atau pre-order langsung dari katalog resmi kami.',
        ctaLabel: 'Buka Daftar Harga Grosir',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Katalog B2B & SKU',
        heading: 'Daftar Produk Siap Distribusi',
        subheading: 'Gunakan kode SKU saat menghubungi admin untuk pengiriman kargo.',
        alignment: 'left',
      },
      {
        id: makeBlockId('feat', 3),
        type: 'features',
        visible: true,
        eyebrow: 'Keuntungan Mitra',
        heading: 'Dukungan Penuh untuk Reseller',
        items: [
          {
            id: 'ws_1',
            title: 'Stok Terpantau Real-Time',
            description: 'Tidak perlu menunggu balasan manual untuk mengecek ketersediaan.',
            meta: 'Sinkron Gudang',
          },
          {
            id: 'ws_2',
            title: 'Invoice & Faktur Rapi',
            description: 'Setiap pesanan tercatat lengkap dengan kode SKU dan rincian jumlah.',
            meta: 'Siap Pembukuan',
          },
          {
            id: 'ws_3',
            title: 'Pengiriman Kargo Nasional',
            description: 'Bekerja sama dengan ekspedisi darat, laut, dan udara ke seluruh kota.',
            meta: 'Kargo Cepat',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-bookstore-stationery',
    service: 'business',
    name: 'Toko Buku Independen & Alat Tulis',
    category: 'Buku & Alat Tulis',
    tagline: 'Etalase hangat untuk penerbit indie, buku kurasi, jurnal tulis, dan stationery.',
    theme: {
      accentHex: '#9A3412',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
    defaultSettings: {
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Tambah ke Keranjang',
      promoBanner: 'Gratis pembatas buku edisi ilustrator lokal setiap pembelian 2 buku',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Toko Buku Independen`,
        heading: `${siteName} — Kurasi Bacaan Pilihan & Alat Tulis Berkualitas`,
        subheading:
          'Temukan terbitan sastra, esai desain, buku catatan kertas bebas tembus, dan pena pilihan yang dikirim rapi berlapis pelindung.',
        ctaLabel: 'Jelajahi Rak Buku',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Rak Pilihan Minggu Ini',
        heading: 'Judul & Alat Tulis Tersedia',
        subheading: 'Stok buku edisi cetak terbatas diperbarui otomatis.',
        alignment: 'left',
      },
      {
        id: makeBlockId('faq', 3),
        type: 'faq',
        visible: true,
        eyebrow: 'Pengemasan & Pre-Order',
        heading: 'Standar Pengiriman Toko Buku',
        items: [
          {
            id: 'bk_1',
            title: 'Bagaimana keamanan sudut buku saat pengiriman?',
            description: 'Setiap paket dilapisi karton pelindung sudut dan kertas kraft tahan lembap.',
          },
          {
            id: 'bk_2',
            title: 'Apakah tersedia layanan bungkus kado?',
            description: 'Ya, tuliskan catatan kartu ucapan saat konfirmasi pesanan QRIS.',
          },
        ],
      },
    ],
  },
  {
    id: 'biz-auto-parts',
    service: 'business',
    name: 'Otomotif, Suku Cadang & Detailing',
    category: 'Otomotif & Hobi',
    tagline: 'Etalase presisi berfokus SKU untuk sparepart, pelumas, dan perawatan kendaraan.',
    theme: {
      accentHex: '#DC2626',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Pesan Suku Cadang',
      promoBanner: 'Jaminan produk original · Cocokkan kode SKU sebelum checkout QRIS',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Garage Supply`,
        heading: `${siteName} — Suku Cadang Asli & Produk Perawatan Berkualitas`,
        subheading:
          'Filter, kampas, pelumas sintetis, dan cairan detailing dengan kode SKU terverifikasi dan pengiriman cepat dari gudang.',
        ctaLabel: 'Buka Katalog Part',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Stok Bengkel & Gudang',
        heading: 'Daftar Suku Cadang & Care Kit',
        subheading: 'Gunakan kode SKU untuk memastikan kecocokan tipe kendaraan.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'biz-outdoor-hobby',
    service: 'business',
    name: 'Perlengkapan Outdoor, Camping & Sepeda',
    category: 'Outdoor & Olahraga',
    tagline: 'Katalog tangguh untuk gear pendakian, tenda ultralight, dan aksesori sepeda.',
    theme: {
      accentHex: '#15803D',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      catalogColumns: 3,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Tambah Gear ke Tas',
      promoBanner: 'Garansi jahitan 1 tahun · Pengiriman kilat sebelum jadwal trip akhir pekan',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Trail & Camp Gear`,
        heading: `${siteName} — Peralatan Ringan untuk Petualangan Terbuka`,
        subheading:
          'Tas carrier, jaket tahan angin, lampu kemah, dan aksesori sepeda yang diuji langsung di jalur Nusantara.',
        ctaLabel: 'Lihat Katalog Gear',
        ctaHref: '#catalog',
        alignment: 'left',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Koleksi Lapangan',
        heading: 'Perlengkapan Siap Berangkat',
        subheading: 'Semua item dilengkapi informasi berat, stok, dan pembayaran QRIS instan.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'biz-subscription-box',
    service: 'business',
    name: 'Paket Langganan, Hampers & Curated Box',
    category: 'Hampers & Langganan',
    tagline: 'Etalase kurasi untuk paket hadiah korporat, snack box bulanan, dan hampers musiman.',
    theme: {
      accentHex: '#7C3AED',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
    defaultSettings: {
      catalogColumns: 2,
      showStockCount: true,
      showSku: false,
      buyButtonLabel: 'Pilih Paket Box',
      promoBanner: 'Tersedia pemesanan hampers korporat & kartu ucapan kustom gratis',
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Curated Gift & Box`,
        heading: `${siteName} — Bingkisan Terkurasi yang Berkesan`,
        subheading:
          'Pilih paket hampers siap kirim atau paket langganan bulanan dengan isi produk artisan lokal pilihan.',
        ctaLabel: 'Lihat Paket Tersedia',
        ctaHref: '#catalog',
        alignment: 'center',
      },
      {
        id: makeBlockId('cat', 2),
        type: 'catalog',
        visible: true,
        eyebrow: 'Edisi Kurasi',
        heading: 'Pilihan Paket Box & Hampers',
        subheading: 'Bisa kirim ke banyak alamat sekaligus dengan invoice terpisah.',
        alignment: 'left',
      },
    ],
  },
  ...EXTRA_BUSINESS_TEMPLATES,
  ...EXPANDED_BUSINESS_TEMPLATES,
] as readonly BusinessSiteTemplate[]
).map((tpl) => ({
  ...tpl,
  category: normalizeTemplateCategory('business', tpl.category),
}));

// =============================================================================
// GO-BLOG TEMPLATES (8 Curated Templates — go-blog.vz.gay)
// =============================================================================

export const BLOG_TEMPLATES: readonly BlogSiteTemplate[] = (
  [
  {
    id: 'blog-editorial-magazine',
    service: 'blog',
    name: 'Majalah & Publikasi Editorial',
    category: 'Editorial & Opini',
    tagline: 'Layout majalah dengan artikel sorotan utama, waktu baca, dan RSS 2.0 penuh.',
    theme: {
      accentHex: '#B45309',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      feedLayout: 'magazine',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Publikasi Go-Blog`,
        heading: `${siteName} — Esai, Analisis & Catatan Mendalam`,
        subheading:
          'Ruang baca independen tanpa iklan pop-up. Terhubung dengan RSS 2.0 dan penjadwalan auto-posting harian.',
        ctaLabel: 'Mulai Membaca',
        ctaHref: '#blog-feed',
        secondaryCtaLabel: 'Berlangganan RSS',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Edisi Terbaru',
        heading: 'Artikel Pilihan Redaksi',
        subheading: 'Artikel pertama tampil sebagai sorotan utama majalah diikuti grid edisi terbaru.',
        alignment: 'left',
      },
      {
        id: makeBlockId('cta', 3),
        type: 'cta',
        visible: true,
        eyebrow: 'Umpan Terbuka',
        heading: 'Ikuti Tulisan Baru Lewat Pembaca RSS Favorit Anda',
        subheading: 'Salin tautan RSS 2.0 di pojok kanan atas untuk menerima artikel terbaru secara otomatis.',
        ctaLabel: 'Baca Arsip',
        ctaHref: '#blog-feed',
        alignment: 'center',
      },
    ],
  },
  {
    id: 'blog-tech-notes',
    service: 'blog',
    name: 'Dokumentasi & Tech Blog',
    category: 'Teknologi & Tutorial',
    tagline: 'Blog teknis mode gelap dengan daftar rapi, tag topik, dan dukungan auto-post.',
    theme: {
      accentHex: '#38BDF8',
      surfaceMode: 'dark',
      fontStyle: 'mono',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      feedLayout: 'list',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Engineering Notes`,
        heading: `${siteName} — Catatan Rekayasa & Panduan Praktis`,
        subheading:
          'Dokumentasi arsitektur, tutorial langkah demi langkah, dan post-mortem teknis yang diterbitkan rutin.',
        ctaLabel: 'Buka Daftar Artikel',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Catatan Terkini',
        heading: 'Arsip Tutorial & Riset',
        subheading: 'Terbit otomatis via Go-Blog Studio dan Webhook CI/CD.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-personal-journal',
    service: 'blog',
    name: 'Jurnal Pribadi Minimalis',
    category: 'Jurnal Pribadi',
    tagline: 'Fokus murni pada teks tanpa distraksi meta, cocok untuk refleksi dan catatan harian.',
    theme: {
      accentHex: '#334155',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'soft',
    },
    defaultSettings: {
      feedLayout: 'list',
      showReadingTime: false,
      showAuthorMeta: false,
      showTags: false,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: hostname,
        heading: siteName,
        subheading:
          'Kumpulan catatan singkat tentang perjalanan, buku yang baru selesai dibaca, dan ide-ide harian.',
        ctaLabel: 'Baca Catatan',
        ctaHref: '#blog-feed',
        alignment: 'center',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Linimasa Tulisan',
        heading: 'Catatan Terbaru',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-newsletter-digest',
    service: 'blog',
    name: 'Buletin Mingguan & Newsletter',
    category: 'Buletin & Opini',
    tagline: 'Format digest terstruktur untuk edisi mingguan, rangkuman berita, dan kurasi tautan.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      feedLayout: 'magazine',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: false,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Terbit Setiap Minggu Pagi`,
        heading: `${siteName} — Satu Edisi Ringkas Setiap Pekan`,
        subheading:
          'Kurasi gagasan terpenting seputar industri, teknologi, dan produktivitas yang bisa selesai dibaca sambil minum kopi.',
        ctaLabel: 'Baca Edisi Terbaru',
        ctaHref: '#blog-feed',
        secondaryCtaLabel: 'Feed RSS',
        alignment: 'center',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Arsip Edisi',
        heading: 'Edisi Buletin Terbitan Terbaru',
        subheading: 'Diterbitkan tepat waktu setiap minggu melalui penjadwal otomatis Go-Blog.',
        alignment: 'left',
      },
      {
        id: makeBlockId('richtext', 3),
        type: 'richtext',
        visible: true,
        eyebrow: 'Tentang Buletin',
        heading: 'Format Setiap Edisi',
        body: '## Ringkas & Langsung ke Inti\n\nSetiap edisi disusun agar mudah dipindai dalam 4 menit:\n\n- 1 bahasan utama mendalam\n- 3 tautan bacaan pilihan pekan ini\n- 1 alat atau buku rekomendasi redaksi',
      },
    ],
  },
  {
    id: 'blog-product-changelog',
    service: 'blog',
    name: 'Rilis Produk & Catatan Pembaruan',
    category: 'Produk & Rilis',
    tagline: 'Halaman changelog kronologis berlabel tag untuk tim produk, aplikasi, dan API.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      feedLayout: 'list',
      showReadingTime: false,
      showAuthorMeta: false,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Changelog Resmi`,
        heading: `${siteName} — Pembaruan Fitur & Perbaikan Berkala`,
        subheading:
          'Pantau setiap rilis versi baru, peningkatan performa, dan catatan perubahan API secara kronologis.',
        ctaLabel: 'Lihat Rilis Terbaru',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Riwayat Versi',
        heading: 'Catatan Rilis',
        subheading: 'Terhubung otomatis dengan webhook rilis dan umpan RSS 2.0.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-research-academic',
    service: 'blog',
    name: 'Catatan Riset, Studi Kasus & Esai',
    category: 'Riset & Kajian',
    tagline: 'Tata letak bacaan panjang yang teratur untuk peneliti, akademisi, dan analis.',
    theme: {
      accentHex: '#1E293B',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      feedLayout: 'list',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Repositori Kajian`,
        heading: `${siteName} — Kertas Kerja, Data & Telaah Pustaka`,
        subheading:
          'Publikasi terbuka hasil riset lapangan, studi kasus metodologi, dan ringkasan literatur untuk pembaca umum maupun peneliti.',
        ctaLabel: 'Telusuri Publikasi',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Indeks Publikasi',
        heading: 'Kajian & Esai Terbaru',
        subheading: 'Dilengkapi estimasi waktu baca, nama penulis, dan klasifikasi tag topik.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-review-curation',
    service: 'blog',
    name: 'Ulasan Produk, Buku & Kurasi',
    category: 'Ulasan & Kurasi',
    tagline: 'Grid 2 kolom rapi untuk ulasan gadget, resensi buku, film, dan daftar rekomendasi.',
    theme: {
      accentHex: '#047857',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    defaultSettings: {
      feedLayout: 'grid',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: false,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Kurasi & Ulasan Jujur`,
        heading: `${siteName} — Diuji Langsung Sebelum Direkomendasikan`,
        subheading:
          'Resensi mendalam atas buku, perangkat kerja, dan aplikasi pilihan yang benar-benar dipakai sehari-hari.',
        ctaLabel: 'Lihat Semua Ulasan',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Ulasan Terbaru',
        heading: 'Pilihan & Resensi Redaksi',
        subheading: 'Gunakan tag topik di tiap kartu untuk menelusuri kategori ulasan.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-travel-culinary',
    service: 'blog',
    name: 'Cerita Perjalanan, Kuliner & Foto Esai',
    category: 'Travel & Kuliner',
    tagline: 'Layout majalah visual dengan foto sampul lebar untuk kisah kota, kopi, dan rasa.',
    theme: {
      accentHex: '#047857',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
    defaultSettings: {
      feedLayout: 'magazine',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Jurnal Perjalanan & Rasa`,
        heading: `${siteName} — Menyusuri Sudut Kota & Dapur Lokal`,
        subheading:
          'Catatan perjalanan pelan, rekomendasi warung tersembunyi, dan foto esai dari berbagai rute di Nusantara.',
        ctaLabel: 'Mulai Menjelajah',
        ctaHref: '#blog-feed',
        secondaryCtaLabel: 'Ikuti RSS',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Kisah Terbaru',
        heading: 'Rute, Kedai & Catatan Lapangan',
        subheading: 'Unggah foto terkompresi WebP/AVIF di tiap artikel agar tampil ringan & tajam.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-community-news',
    service: 'blog',
    name: 'Portal Berita Komunitas & Kampus',
    category: 'Berita & Media',
    tagline: 'Format majalah multi-kolom berlabel tag untuk liputan komunitas, kampus, dan daerah.',
    theme: {
      accentHex: '#DC2626',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      feedLayout: 'magazine',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Redaksi Komunitas`,
        heading: `${siteName} — Kabar Terkini, Liputan & Agenda Warga`,
        subheading:
          'Warta independen terverifikasi yang diterbitkan berkala bersama tim kontributor dan umpan RSS 2.0 terbuka.',
        ctaLabel: 'Baca Berita Utama',
        ctaHref: '#blog-feed',
        secondaryCtaLabel: 'Langganan RSS',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Berita Utama & Terbaru',
        heading: 'Meja Redaksi Hari Ini',
        subheading: 'Artikel utama tampil lebar diikuti ringkasan berita terbaru.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-finance-business',
    service: 'blog',
    name: 'Analisis Ekonomi, Bisnis & Investasi',
    category: 'Bisnis & Ekonomi',
    tagline: 'Gaya editorial tegas dengan tipografi rapi untuk ulasan pasar, UMKM, dan laporan kuartal.',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      feedLayout: 'list',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Analisis & Ringkasan Pasar`,
        heading: `${siteName} — Membaca Data Bisnis dengan Jernih`,
        subheading:
          'Bedah laporan keuangan, tren bisnis digital, dan strategi pengelolaan arus kas dalam bahasa yang ringkas.',
        ctaLabel: 'Baca Analisis Terbaru',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Publikasi Analisis',
        heading: 'Laporan & Catatan Ekonomi',
        subheading: 'Terbit rutin setiap Senin dan Kamis melalui penjadwal Go-Blog.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-photo-story',
    service: 'blog',
    name: 'Galeri Cerita & Foto Jurnalistik',
    category: 'Visual & Fotografi',
    tagline: 'Mode gelap berbingkai tajam yang menonjolkan foto sampul dan narasi singkat.',
    theme: {
      accentHex: '#F59E0B',
      surfaceMode: 'dark',
      fontStyle: 'editorial',
      borderRadius: 'sharp',
    },
    defaultSettings: {
      feedLayout: 'grid',
      showReadingTime: false,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Photo Essay Archive`,
        heading: `${siteName} — Cerita dalam Bingkai & Cahaya`,
        subheading:
          'Seri foto dokumenter jalanan, potret manusia, dan catatan di balik lensa dalam format gambar ringan WebP/AVIF.',
        ctaLabel: 'Lihat Seri Foto',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Seri Terbaru',
        heading: 'Arsip Foto Esai',
        subheading: 'Setiap entri mendukung foto sampul beresolusi optimal dari pustaka aset reusable.',
        alignment: 'left',
      },
    ],
  },
  {
    id: 'blog-knowledge-wiki',
    service: 'blog',
    name: 'Basis Pengetahuan, Wiki & Panduan',
    category: 'Dokumentasi & Wiki',
    tagline: 'Indeks panduan bersih berlabel kategori untuk pusat bantuan, SOP, dan tutorial.',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'light',
      fontStyle: 'mono',
      borderRadius: 'medium',
    },
    defaultSettings: {
      feedLayout: 'list',
      showReadingTime: true,
      showAuthorMeta: false,
      showTags: true,
      showRssButton: false,
    },
    buildBlocks: (siteName, hostname) => [
      {
        id: makeBlockId('hero', 1),
        type: 'hero',
        visible: true,
        eyebrow: `${hostname} · Pusat Pengetahuan`,
        heading: `${siteName} — Panduan, Referensi & Dokumentasi`,
        subheading:
          'Kumpulan dokumentasi langkah demi langkah, jawaban teknis, dan standar kerja yang mudah ditelusuri.',
        ctaLabel: 'Telusuri Panduan',
        ctaHref: '#blog-feed',
        alignment: 'left',
      },
      {
        id: makeBlockId('feed', 2),
        type: 'blog_feed',
        visible: true,
        eyebrow: 'Indeks Artikel Bantuan',
        heading: 'Daftar Panduan & SOP',
        subheading: 'Susun artikel menggunakan mode Markdown/HTML untuk tabel dan potongan kode.',
        alignment: 'left',
      },
    ],
  },
  ...EXTRA_BLOG_TEMPLATES,
  ...EXPANDED_BLOG_TEMPLATES,
] as readonly BlogSiteTemplate[]
).map((tpl) => ({
  ...tpl,
  category: normalizeTemplateCategory('blog', tpl.category),
}));

// =============================================================================
// ISOLATED SERVICE REGISTRY & HELPERS (120 Total: 40 per service)
// =============================================================================

export const SERVICE_TEMPLATES: {
  builder: readonly BuilderSiteTemplate[];
  business: readonly BusinessSiteTemplate[];
  blog: readonly BlogSiteTemplate[];
} = {
  builder: BUILDER_TEMPLATES,
  business: BUSINESS_TEMPLATES,
  blog: BLOG_TEMPLATES,
};

export const SITE_TEMPLATES: readonly SiteTemplateDefinition[] = [
  ...BUILDER_TEMPLATES,
  ...BUSINESS_TEMPLATES,
  ...BLOG_TEMPLATES,
];

export function getTemplatesForService(
  service: ServiceType
): readonly SiteTemplateDefinition[] {
  return SERVICE_TEMPLATES[service];
}

export function getTemplateCategoriesForService(service: ServiceType): string[] {
  const counts = getTemplateCategoryCounts(SERVICE_TEMPLATES[service]);
  const ordered: string[] = [];
  for (const canonical of CANONICAL_TEMPLATE_CATEGORIES[service]) {
    if ((counts[canonical] ?? 0) > 0) {
      ordered.push(canonical);
    }
  }
  for (const key of Object.keys(counts)) {
    if (!ordered.includes(key)) {
      ordered.push(key);
    }
  }
  return ordered;
}

export function getTemplateCategoryCounts(
  templates: readonly SiteTemplateDefinition[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const tpl of templates) {
    counts[tpl.category] = (counts[tpl.category] ?? 0) + 1;
  }
  return counts;
}

export const TEMPLATE_PAGE_SIZE_OPTIONS = [5, 10, 15, 20] as const;

export interface TemplatePaginationOptions {
  page?: number;
  pageSize?: number;
  showAll?: boolean;
}

export interface TemplatePaginationResult<T> {
  items: T[];
  totalItems: number;
  page: number;
  pageSize: number;
  totalPages: number;
  showAll: boolean;
  startIndex: number;
  endIndex: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export function paginateTemplatesCatalog<T>(
  templates: readonly T[],
  options: TemplatePaginationOptions = {}
): TemplatePaginationResult<T> {
  const totalItems = templates.length;
  const showAll = Boolean(options.showAll);
  const safePageSize = Math.max(5, Math.floor(options.pageSize ?? 5));
  if (showAll) {
    return {
      items: [...templates],
      totalItems,
      page: 1,
      pageSize: totalItems || safePageSize,
      totalPages: 1,
      showAll: true,
      startIndex: totalItems > 0 ? 1 : 0,
      endIndex: totalItems,
      hasNextPage: false,
      hasPrevPage: false,
    };
  }
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const safePage = Math.max(1, Math.min(totalPages, Math.floor(options.page ?? 1)));
  const offset = (safePage - 1) * safePageSize;
  const items = templates.slice(offset, offset + safePageSize);
  return {
    items,
    totalItems,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
    showAll: false,
    startIndex: totalItems > 0 ? offset + 1 : 0,
    endIndex: Math.min(totalItems, offset + items.length),
    hasNextPage: safePage < totalPages,
    hasPrevPage: safePage > 1,
  };
}

export function findTemplateForService(
  service: ServiceType,
  templateId: string | undefined | null
): SiteTemplateDefinition | null {
  if (!templateId) return null;
  return (
    SERVICE_TEMPLATES[service].find((tpl) => tpl.id === templateId) ?? null
  );
}

export type TemplateApplyMode = 'style_only' | 'replace_blocks';

/**
 * Strictly applies a template ONLY when template.service === site.service.
 * Cross-service template IDs are rejected (site is returned unchanged) and only
 * the active service's isolated template settings are written.
 *
 * When `options.mode === 'style_only'`, theme + layoutStyle + service settings
 * are applied while preserving existing `site.blocks`, `site.posts`, and `site.products`.
 */
export function resolveSiteCreationMode(
  site: Pick<SiteProject, 'creationMode' | 'templateId' | 'customCode'>
): SiteCreationMode {
  if (
    site.creationMode === 'scratch_blocks' ||
    site.creationMode === 'scratch_code' ||
    site.creationMode === 'template'
  ) {
    return site.creationMode;
  }
  if (site.customCode?.enabled && site.customCode?.fullPageMode) {
    return 'scratch_code';
  }
  return 'template';
}

export function applyTemplateToSite(
  site: SiteProject,
  templateId: string,
  options?: { mode?: TemplateApplyMode }
): SiteProject {
  const tpl = findTemplateForService(site.service, templateId);
  if (!tpl) return site;

  const mode: TemplateApplyMode = options?.mode ?? 'replace_blocks';
  const prevAdv = sanitizeAdvancedDesign(site.advancedDesign, DEFAULT_ADVANCED_DESIGN);
  const prevCode = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);

  const baseUpdated: SiteProject = {
    ...site,
    creationMode: 'template',
    templateId: tpl.id,
    theme: { ...tpl.theme },
    advancedDesign: {
      ...prevAdv,
      showSiteHeader: true,
      showSiteFooter: true,
    },
    customCode:
      prevCode.fullPageMode || prevCode.editMode === 'pure_code'
        ? { ...prevCode, fullPageMode: false, editMode: 'visual_blocks' }
        : site.customCode
          ? {
              ...prevCode,
              editMode: prevCode.enabled ? 'hybrid_tree' : 'visual_blocks',
            }
          : undefined,
    blocks:
      mode === 'style_only' && site.blocks.length > 0
        ? site.blocks
        : tpl.buildBlocks(site.name, site.hostname),
    updatedAt: new Date().toISOString(),
  };

  if (tpl.service === 'builder') {
    return {
      ...baseUpdated,
      builderSettings: sanitizeBuilderSettings(tpl.defaultSettings),
      businessSettings: undefined,
      blogSettings: undefined,
    };
  }

  if (tpl.service === 'business') {
    return {
      ...baseUpdated,
      businessSettings: sanitizeBusinessSettings(tpl.defaultSettings),
      builderSettings: undefined,
      blogSettings: undefined,
    };
  }

  return {
    ...baseUpdated,
    blogSettings: sanitizeBlogSettings(tpl.defaultSettings),
    builderSettings: undefined,
    businessSettings: undefined,
  };
}

/**
 * Detaches a site from any active template and puts it cleanly into DIY
 * Start-from-Scratch mode (`scratch_blocks` or `scratch_code`) while safely
 * preserving posts, products, custom domains, analytics, and SEO metadata.
 */
export function detachTemplateToScratch(
  site: SiteProject,
  variant: 'scratch_blocks' | 'scratch_code',
  options?: { clearBlocks?: boolean; hideChrome?: boolean }
): SiteProject {
  const clearBlocks = options?.clearBlocks ?? true;
  const hideChrome = options?.hideChrome ?? variant === 'scratch_code';
  const prevAdv = sanitizeAdvancedDesign(site.advancedDesign, DEFAULT_ADVANCED_DESIGN);
  const prevCode = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);

  const baseUpdated: SiteProject = {
    ...site,
    creationMode: variant,
    templateId: undefined,
    theme: {
      accentHex: site.theme.accentHex || (site.service === 'business' ? '#0F766E' : '#2563EB'),
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    advancedDesign: {
      ...prevAdv,
      showSiteHeader: hideChrome ? false : true,
      showSiteFooter: hideChrome ? false : true,
    },
    customCode:
      variant === 'scratch_code'
        ? {
            ...prevCode,
            enabled: true,
            fullPageMode: true,
            editMode: 'pure_code',
          }
        : {
            ...prevCode,
            fullPageMode: false,
            editMode: 'visual_blocks',
          },
    blocks: clearBlocks ? [] : site.blocks,
    updatedAt: new Date().toISOString(),
  };

  if (site.service === 'builder') {
    return {
      ...baseUpdated,
      builderSettings: { ...DEFAULT_BUILDER_SETTINGS, layoutStyle: 'classic_stack' },
      businessSettings: undefined,
      blogSettings: undefined,
    };
  }
  if (site.service === 'business') {
    return {
      ...baseUpdated,
      businessSettings: { ...DEFAULT_BUSINESS_SETTINGS, layoutStyle: 'classic_stack' },
      builderSettings: undefined,
      blogSettings: undefined,
    };
  }
  return {
    ...baseUpdated,
    blogSettings: { ...DEFAULT_BLOG_SETTINGS, layoutStyle: 'classic_stack' },
    builderSettings: undefined,
    businessSettings: undefined,
  };
}

export function reorderBlocks(
  blocks: SiteBlock[],
  fromIndex: number,
  toIndex: number
): SiteBlock[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex >= blocks.length ||
    fromIndex === toIndex
  ) {
    return blocks;
  }
  const copy = [...blocks];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function duplicateBlockAt(
  blocks: SiteBlock[],
  index: number
): { blocks: SiteBlock[]; duplicatedId: string | null } {
  const target = blocks[index];
  if (!target) return { blocks, duplicatedId: null };
  const duplicatedId = `blk_${target.type}_${Math.random().toString(36).slice(2, 8)}`;
  const cloned: SiteBlock = {
    ...target,
    id: duplicatedId,
    heading: `${target.heading} (Salinan)`,
    items: target.items
      ? target.items.map((item, idx) => ({
          ...item,
          id: `${item.id}_copy_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        }))
      : undefined,
  };
  const next = [...blocks];
  next.splice(index + 1, 0, cloned);
  return { blocks: next, duplicatedId };
}

export interface TemplateCatalogFilterOptions {
  query?: string;
  category?: string;
  styleFamily?: 'all' | TemplateStyleFamily;
}

/**
 * Pure filtering helper for the 20-per-service template gallery across CreateSiteModal
 * and TemplatesThemesPanel. Combines styleFamily, category, and free-text query
 * matching (name, category, tagline, template ID, and layoutStyle).
 */
export function filterTemplatesCatalog(
  templates: readonly SiteTemplateDefinition[],
  options: TemplateCatalogFilterOptions = {}
): SiteTemplateDefinition[] {
  const normalizedQuery = (options.query ?? '').trim().toLowerCase();
  const category = options.category && options.category.trim() ? options.category.trim() : 'all';
  const styleFamily = options.styleFamily ?? 'all';

  return templates.filter((tpl) => {
    const tplFamily = tpl.styleFamily ?? 'standard';
    if (styleFamily !== 'all' && tplFamily !== styleFamily) {
      return false;
    }
    if (category !== 'all' && tpl.category !== category) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const layoutStyle = String(tpl.defaultSettings.layoutStyle ?? 'classic_stack').toLowerCase();
    const haystack = [
      tpl.id,
      tpl.name,
      tpl.category,
      tpl.tagline,
      tplFamily,
      layoutStyle,
      tpl.theme.surfaceMode,
      tpl.theme.fontStyle,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  });
}

export interface BuildTemplatePreviewSiteOptions {
  siteName?: string;
  slug?: string;
  rootDomain?: SiteProject['rootDomain'];
  existingSite?: SiteProject | null;
}

/**
 * Builds a complete, isolated demo SiteProject snapshot for any of the 60 templates
 * (20 Web Builder, 20 VZ Business Marketplace, 20 Go-Blog) so users can inspect
 * a full interactive Desktop & Mobile live preview before selecting or applying a template.
 */
export function buildTemplatePreviewSite(
  template: SiteTemplateDefinition,
  options: BuildTemplatePreviewSiteOptions = {}
): SiteProject {
  const defaultDomain: SiteProject['rootDomain'] =
    template.service === 'blog'
      ? 'kaca.blog'
      : template.service === 'business'
        ? 'jajanan.online'
        : 'orgz.top';
  const rootDomain = options.rootDomain ?? options.existingSite?.rootDomain ?? defaultDomain;
  const slug =
    (options.slug && options.slug.trim()) ||
    options.existingSite?.slug ||
    template.id.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
  const hostname = `${slug}.${rootDomain}`;
  const siteName =
    (options.siteName && options.siteName.trim()) ||
    options.existingSite?.name ||
    template.name;
  const nowIso = '2026-11-28T10:00:00.000Z';

  const demoPosts: SiteProject['posts'] =
    options.existingSite && options.existingSite.posts.length > 0
      ? options.existingSite.posts
      : template.service === 'blog'
        ? [
            {
              id: 'preview_post_1',
              slug: 'arsitektur-edge-modern-dan-publikasi-cepat',
              title: `Mengenal Gaya ${template.name} untuk Publikasi Independen`,
              excerpt:
                'Panduan menyusun artikel terstruktur, tipografi nyaman dibaca, serta distribusi RSS otomatis di ekosistem Go-Blog.',
              content:
                '## Bab 1: Tipografi & Ritme Baca\n\nTemplate ini dirancang agar pembaca fokus pada gagasan utama tanpa gangguan visual.\n\n- Dukungan Markdown & HTML penuh\n- Pembuatan RSS 2.0 dan Sitemap XML otomatis\n- Penjadwalan artikel terintegrasi Cloudflare Cron',
              authorName: 'Redaksi Go-Blog',
              tags: [template.category.toLowerCase(), 'editorial', 'go-blog'],
              status: 'published',
              publishedAt: nowIso,
              scheduledAt: null,
              source: 'manual',
              updatedAt: nowIso,
            },
            {
              id: 'preview_post_2',
              slug: 'catatan-lapangan-dan-riset-produk',
              title: 'Catatan Lapangan: Merancang Publikasi Digital yang Tahan Lama',
              excerpt:
                'Mengapa struktur artikel yang bersih dan metadata OpenGraph yang rapi meningkatkan keterbacaan di berbagai perangkat.',
              content:
                'Artikel kedua dalam pratinjau template ini memperlihatkan bagaimana daftar tulisan, waktu baca, dan baris tag bekerja secara harmonis di layar desktop maupun ponsel.',
              authorName: 'Tim Riset',
              tags: ['desain', 'riset'],
              status: 'published',
              publishedAt: '2026-11-27T09:30:00.000Z',
              scheduledAt: null,
              source: 'manual',
              updatedAt: '2026-11-27T09:30:00.000Z',
            },
            {
              id: 'preview_post_3',
              slug: 'otomatisasi-jadwal-terbit-mingguan',
              title: 'Otomatisasi Jadwal Terbit Mingguan Tanpa Server Berat',
              excerpt:
                'Tinjauan praktis memanfaatkan antrean auto-posting dan webhook terverifikasi untuk menjaga konsistensi terbitan.',
              content:
                'Dengan sistem penjadwalan terpadu, Anda dapat menyiapkan draf lebih awal dan membiarkan sistem menerbitkannya tepat waktu.',
              authorName: 'Editor Tamu',
              tags: ['otomasi', 'produktivitas'],
              status: 'published',
              publishedAt: '2026-11-26T08:15:00.000Z',
              scheduledAt: null,
              source: 'manual',
              updatedAt: '2026-11-26T08:15:00.000Z',
            },
          ]
        : [];

  const demoProducts: SiteProject['products'] =
    options.existingSite && options.existingSite.products.length > 0
      ? options.existingSite.products
      : template.service === 'business'
        ? [
            {
              id: 'preview_prod_1',
              sku: 'VZB-001',
              name: `Paket Unggulan ${template.name}`,
              category: template.category,
              priceIdr: 149000,
              stock: 24,
              summary:
                'Produk contoh dengan deskripsi ringkas, indikator stok langsung, dan tombol pemesanan cepat.',
              checkoutUrl: `https://${hostname}/#checkout`,
              qrisNote: 'Mendukung pembayaran QRIS & transfer instan',
              status: 'active',
              featured: true,
              publishedAt: nowIso,
            },
            {
              id: 'preview_prod_2',
              sku: 'VZB-002',
              name: 'Edisi Spesial Bundling Hemat',
              category: 'Bundling',
              priceIdr: 225000,
              stock: 12,
              summary:
                'Paket hemat pilihan pelanggan dengan pengiriman hari yang sama dan garansi resmi.',
              checkoutUrl: `https://${hostname}/#checkout`,
              qrisNote: 'Tersedia pengiriman instan & kurir reguler',
              status: 'active',
              featured: true,
              publishedAt: nowIso,
            },
            {
              id: 'preview_prod_3',
              sku: 'VZB-003',
              name: 'Starter Kit Reguler',
              category: template.category,
              priceIdr: 89000,
              stock: 40,
              summary:
                'Varian ekonomis untuk pelanggan baru yang ingin mencoba kualitas layanan utama kami.',
              checkoutUrl: `https://${hostname}/#checkout`,
              qrisNote: 'Stok selalu diperbarui otomatis',
              status: 'active',
              featured: false,
              publishedAt: nowIso,
            },
          ]
        : [];

  const baseSite: SiteProject = {
    id: `preview_${template.id}`,
    name: siteName,
    service: template.service,
    accountMode: template.service === 'business' ? 'business' : 'personal',
    slug,
    rootDomain,
    hostname,
    status: 'published',
    ownerEmail: '',
    seoTitle: `${siteName} — ${template.category}`,
    seoDescription: template.tagline,
    creationMode: 'template',
    templateId: template.id,
    theme: { ...template.theme },
    advancedDesign: {
      ...DEFAULT_ADVANCED_DESIGN,
      showSiteHeader: true,
      showSiteFooter: true,
    },
    blocks: template.buildBlocks(siteName, hostname),
    posts: demoPosts,
    products: demoProducts,
    analyticsConfig: {
      enabled: false,
      ga4MeasurementId: '',
      cloudflareBeaconToken: '',
      umamiWebsiteId: '',
      umamiScriptUrl: '',
    },
    webhookEnabled: false,
    webhookTokenPreview: '',
    rssEnabled: template.service === 'blog',
    monthlyViews: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
    publishedAt: nowIso,
  };

  if (template.service === 'builder') {
    return {
      ...baseSite,
      builderSettings: sanitizeBuilderSettings(template.defaultSettings),
    };
  }
  if (template.service === 'business') {
    return {
      ...baseSite,
      businessSettings: sanitizeBusinessSettings(template.defaultSettings),
    };
  }
  return {
    ...baseSite,
    blogSettings: sanitizeBlogSettings(template.defaultSettings),
  };
}

