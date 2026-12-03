import { buildTenantJsonLd, escapeXml } from './domainRules';
import { getServiceBrandMeta } from './serviceBrand';
import type {
  BlogPost,
  SeoOgType,
  SeoTwitterCardType,
  SiteProject,
  SiteSeoConfig,
} from './types';

export interface ResolvedSocialImage {
  url: string;
  alt: string;
  width: number;
  height: number;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  source: 'post_cover' | 'custom_og' | 'site_content' | 'dynamic_og';
}

export interface ResolvedFavicon {
  url: string;
  source: 'custom_favicon' | 'dynamic_site_icon';
}

export interface TenantSeoMetadata {
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  siteName: string;
  canonicalUrl: string;
  keywords: string[];
  noIndex: boolean;
  ogType: SeoOgType;
  ogImage: ResolvedSocialImage;
  favicon: ResolvedFavicon;
  twitterCard: SeoTwitterCardType;
  twitterHandle?: string;
  themeColor: string;
  locale: 'id_ID';
  publishedTime?: string;
  modifiedTime?: string;
  authorName?: string;
  tags: string[];
  jsonLd: Record<string, unknown>;
}

export interface SeoReadinessCheck {
  key: 'title' | 'description' | 'og_image' | 'favicon' | 'published';
  passed: boolean;
  labelId: string;
  labelEn: string;
  hintId: string;
  hintEn: string;
}

export interface SeoReadinessReport {
  score: number;
  checks: SeoReadinessCheck[];
}

const DEFAULT_OG_WIDTH = 1200;
const DEFAULT_OG_HEIGHT = 630;
const ALLOWED_OG_TYPES: ReadonlySet<SeoOgType> = new Set([
  'website',
  'article',
  'product',
  'profile',
]);
const ALLOWED_TWITTER_CARDS: ReadonlySet<SeoTwitterCardType> = new Set([
  'summary_large_image',
  'summary',
]);

export function inferImageMimeType(url: string): 'image/png' | 'image/jpeg' | 'image/webp' {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

/**
 * Strictly validates a custom canonical URL (must be absolute HTTPS, or HTTP on localhost).
 * Rejects javascript:, data:, vbscript:, control characters, and malformed URLs.
 */
export function sanitizeCanonicalUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!trimmed || trimmed.length > 300) return null;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('vbscript:')
  ) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (parsed.protocol !== 'https:' && !isLocalHttp) {
      return null;
    }
    if (!parsed.hostname || parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeTwitterHandle(raw: string | undefined | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 30);
  return cleaned ? `@${cleaned}` : undefined;
}

export function parseSeoKeywords(raw: string | undefined | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const cleaned = part.replace(/[\u0000-\u001F\u007F]/g, '').trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 12) break;
  }
  return result;
}

/**
 * Sanitizes a user-provided SiteSeoConfig payload before persistence or rendering.
 */
export function sanitizeSiteSeoConfig(
  raw: Partial<SiteSeoConfig> | undefined | null,
  fallback?: SiteSeoConfig
): SiteSeoConfig {
  const src = raw ?? {};
  const cleanText = (val: unknown, maxLen: number): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
    return trimmed || undefined;
  };

  const canonicalRaw =
    typeof src.canonicalUrl === 'string' ? src.canonicalUrl.trim() : fallback?.canonicalUrl;
  const sanitizedCanonical = canonicalRaw ? sanitizeCanonicalUrl(canonicalRaw) ?? undefined : undefined;

  const rawOgImage =
    typeof src.ogImageUrl === 'string' ? src.ogImageUrl.trim() : fallback?.ogImageUrl;
  const safeOgImage = (() => {
    if (!rawOgImage) return undefined;
    const lower = rawOgImage.toLowerCase();
    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('data:') ||
      lower.startsWith('blob:') ||
      lower.startsWith('vbscript:') ||
      lower.endsWith('.svg')
    ) {
      return undefined;
    }
    if (rawOgImage.startsWith('/') || lower.startsWith('https://') || lower.startsWith('http://')) {
      return rawOgImage.slice(0, 400);
    }
    return undefined;
  })();

  const ogTypeCandidate = (src.ogType ?? fallback?.ogType ?? 'website') as SeoOgType;
  const twitterCardCandidate = (src.twitterCard ??
    fallback?.twitterCard ??
    'summary_large_image') as SeoTwitterCardType;

  return {
    canonicalUrl: sanitizedCanonical,
    keywords:
      typeof src.keywords === 'string'
        ? parseSeoKeywords(src.keywords).join(', ') || undefined
        : fallback?.keywords,
    noIndex: typeof src.noIndex === 'boolean' ? src.noIndex : Boolean(fallback?.noIndex),
    ogTitle:
      typeof src.ogTitle === 'string' ? cleanText(src.ogTitle, 140) : fallback?.ogTitle,
    ogDescription:
      typeof src.ogDescription === 'string'
        ? cleanText(src.ogDescription, 260)
        : fallback?.ogDescription,
    ogImageUrl: safeOgImage,
    ogType: ALLOWED_OG_TYPES.has(ogTypeCandidate) ? ogTypeCandidate : 'website',
    ogSiteName:
      typeof src.ogSiteName === 'string' ? cleanText(src.ogSiteName, 80) : fallback?.ogSiteName,
    twitterCard: ALLOWED_TWITTER_CARDS.has(twitterCardCandidate)
      ? twitterCardCandidate
      : 'summary_large_image',
    twitterHandle:
      typeof src.twitterHandle === 'string'
        ? sanitizeTwitterHandle(src.twitterHandle)
        : fallback?.twitterHandle,
  };
}

/**
 * Resolves a media or brand asset URL into an absolute public HTTPS URL suitable
 * for WhatsApp, Telegram, LINE, Instagram, Facebook, X/Twitter, and Schema.org.
 * Rejects `data:`, `blob:`, `javascript:`, and malformed schemes because major
 * social crawlers ignore inline data URIs in `og:image`.
 */
export function resolveAbsolutePublicUrl(
  rawUrl: string | undefined | null,
  origin: string
): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('vbscript:')
  ) {
    return null;
  }

  const normalizedOrigin = origin.replace(/\/+$/, '');

  if (trimmed.startsWith('/')) {
    try {
      return new URL(trimmed, `${normalizedOrigin}/`).toString();
    } catch {
      return null;
    }
  }

  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
      return null;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Extracts clean plain-text social snippet from Markdown or HTML content.
 */
export function stripMarkupForSnippet(raw: string | undefined | null, maxLength = 160): string {
  if (!raw || typeof raw !== 'string') return '';

  const cleaned = raw
    // Replace markdown images with empty string
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    // Replace markdown links [text](url) with text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Strip HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Strip markdown heading/blockquote prefixes as spaces
    .replace(/[>#]+/g, ' ')
    // Strip inline markdown emphasis/code delimiters without breaking punctuation
    .replace(/[`*_~]+/g, '')
    // Collapse whitespace and newlines
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxLength) return cleaned;

  const sliced = cleaned.slice(0, Math.max(20, maxLength - 1));
  const lastSpace = sliced.lastIndexOf(' ');
  const cutoff = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${cutoff.trimEnd()}…`;
}

/**
 * Resolves the highest-priority valid social share image for a site or article,
 * falling back to the dynamic PNG OG generator (`/api/og`) so WhatsApp, Telegram,
 * LINE, Instagram, and Facebook ALWAYS display a rich visual card.
 */
export function resolveSiteSocialImage(
  site: SiteProject,
  options: { post?: BlogPost | null; origin?: string } = {}
): ResolvedSocialImage {
  const origin = (options.origin || `https://${site.hostname}`).replace(/\/+$/, '');
  const post = options.post ?? null;

  // 1. Specific blog article cover image
  if (post?.imageUrl) {
    const resolved = resolveAbsolutePublicUrl(post.imageUrl, origin);
    if (resolved) {
      return {
        url: resolved,
        alt: post.title || site.name,
        width: DEFAULT_OG_WIDTH,
        height: DEFAULT_OG_HEIGHT,
        mimeType: inferImageMimeType(resolved),
        source: 'post_cover',
      };
    }
  }

  // 2. Explicit site OG Image set by user in SEO Config or Advanced Design
  const configuredOgImage = site.seoConfig?.ogImageUrl || site.advancedDesign?.ogImageUrl;
  if (configuredOgImage) {
    const resolved = resolveAbsolutePublicUrl(configuredOgImage, origin);
    if (resolved) {
      return {
        url: resolved,
        alt: site.seoConfig?.ogTitle || site.seoTitle || site.name,
        width: DEFAULT_OG_WIDTH,
        height: DEFAULT_OG_HEIGHT,
        mimeType: inferImageMimeType(resolved),
        source: 'custom_og',
      };
    }
  }

  // 3. First published blog post image (for Go-Blog sites)
  if (site.service === 'blog') {
    const firstPostWithImg = site.posts.find((p) => p.status === 'published' && p.imageUrl);
    if (firstPostWithImg?.imageUrl) {
      const resolved = resolveAbsolutePublicUrl(firstPostWithImg.imageUrl, origin);
      if (resolved) {
        return {
          url: resolved,
          alt: firstPostWithImg.title || site.name,
          width: DEFAULT_OG_WIDTH,
          height: DEFAULT_OG_HEIGHT,
          mimeType: inferImageMimeType(resolved),
          source: 'site_content',
        };
      }
    }
  }

  // 4. First active product image (for VZ Business marketplace sites)
  if (site.service === 'business') {
    const firstProdWithImg = site.products.find((p) => p.status === 'active' && p.imageUrl);
    if (firstProdWithImg?.imageUrl) {
      const resolved = resolveAbsolutePublicUrl(firstProdWithImg.imageUrl, origin);
      if (resolved) {
        return {
          url: resolved,
          alt: firstProdWithImg.name || site.name,
          width: DEFAULT_OG_WIDTH,
          height: DEFAULT_OG_HEIGHT,
          mimeType: inferImageMimeType(resolved),
          source: 'site_content',
        };
      }
    }
  }

  // 5. First visible block image
  const firstBlockWithImg = site.blocks.find((b) => b.visible && b.imageUrl);
  if (firstBlockWithImg?.imageUrl) {
    const resolved = resolveAbsolutePublicUrl(firstBlockWithImg.imageUrl, origin);
    if (resolved) {
      return {
        url: resolved,
        alt: firstBlockWithImg.heading || site.name,
        width: DEFAULT_OG_WIDTH,
        height: DEFAULT_OG_HEIGHT,
        mimeType: inferImageMimeType(resolved),
        source: 'site_content',
      };
    }
  }

  // 6. Dynamic PNG OG card fallback (always returns 1200x630 image/png)
  const ogParams = new URLSearchParams({
    host: site.hostname,
  });
  if (post?.slug) {
    ogParams.set('post', post.slug);
  }
  return {
    url: `${origin}/api/og?${ogParams.toString()}`,
    alt: post ? `${post.title} — ${site.name}` : site.seoConfig?.ogTitle || site.seoTitle || site.name,
    width: DEFAULT_OG_WIDTH,
    height: DEFAULT_OG_HEIGHT,
    mimeType: 'image/png',
    source: 'dynamic_og',
  };
}

/**
 * Resolves the site's favicon/avatar URL, falling back to a bespoke per-site
 * dynamic PNG icon generated with the site's initials, service motif, and accent color.
 */
export function resolveSiteFavicon(
  site: SiteProject,
  origin?: string
): ResolvedFavicon {
  const effectiveOrigin = (origin || `https://${site.hostname}`).replace(/\/+$/, '');
  if (site.advancedDesign?.faviconUrl) {
    const resolved = resolveAbsolutePublicUrl(site.advancedDesign.faviconUrl, effectiveOrigin);
    if (resolved) {
      return { url: resolved, source: 'custom_favicon' };
    }
  }

  return {
    url: `${effectiveOrigin}/api/site-icon?host=${encodeURIComponent(site.hostname)}`,
    source: 'dynamic_site_icon',
  };
}

/**
 * Builds complete SEO, OpenGraph, Twitter Card, Favicon, and Schema.org JSON-LD
 * metadata for any user-created website or specific Go-Blog article.
 */
export function buildTenantSeoMetadata(
  site: SiteProject,
  options: { postSlug?: string; pageSlug?: string; origin?: string; allowDraftPosts?: boolean } = {}
): TenantSeoMetadata {
  const seoCfg = sanitizeSiteSeoConfig(site.seoConfig);
  const defaultOrigin = `https://${site.hostname}`;
  const customCanonical = seoCfg.canonicalUrl ?? null;
  const canonicalOrigin = customCanonical
    ? new URL(customCanonical).origin
    : defaultOrigin;
  const assetOrigin = (options.origin || defaultOrigin).replace(/\/+$/, '');
  const brand = getServiceBrandMeta(site.service);

  const normalizedSlug = options.postSlug?.trim().toLowerCase() || '';
  const post = normalizedSlug
    ? site.posts.find(
        (p) =>
          (options.allowDraftPosts === true || p.status === 'published') &&
          p.slug.toLowerCase() === normalizedSlug
      ) ?? null
    : null;

  const normalizedPageSlug = !post
    ? (options.pageSlug?.trim().replace(/^\/+|\/+$/g, '').toLowerCase() || '')
    : '';
  const subPage = normalizedPageSlug
    ? (site.pages ?? []).find(
        (p) =>
          (options.allowDraftPosts === true || p.status === 'published') &&
          p.slug.toLowerCase() === normalizedPageSlug
      ) ?? null
    : null;

  const activeBlocks = subPage ? subPage.blocks : site.blocks;
  const firstVisibleBlock = activeBlocks.find((b) => b.visible);
  const firstPublishedPost = site.posts.find((p) => p.status === 'published');
  const firstActiveProduct = site.products.find((p) => p.status === 'active');

  const rawTitle = post
    ? `${post.title} — ${site.name}`
    : subPage
      ? `${subPage.title} — ${site.name}`
      : site.seoTitle?.trim() || `${site.name} · ${site.hostname}`;

  const fallbackSnippetSource = post
    ? post.excerpt || post.content || site.seoDescription || site.name
    : subPage
      ? subPage.description ||
        firstVisibleBlock?.subheading ||
        firstVisibleBlock?.body ||
        site.seoDescription ||
        `${subPage.title} — ${site.name}`
      : site.seoDescription ||
        firstVisibleBlock?.subheading ||
        firstVisibleBlock?.body ||
        firstPublishedPost?.excerpt ||
        firstActiveProduct?.summary ||
        `${site.name} — ${brand.tagline} (${site.hostname})`;

  const title = rawTitle.slice(0, 120);
  const description = stripMarkupForSnippet(fallbackSnippetSource, 160) || site.name;
  const ogTitle = post || subPage
    ? title
    : (seoCfg.ogTitle?.trim() || title).slice(0, 120);
  const ogDescription = post || subPage
    ? description
    : stripMarkupForSnippet(seoCfg.ogDescription || description, 200) || description;
  const siteName = seoCfg.ogSiteName?.trim() || site.name;
  const canonicalUrl = post
    ? `${canonicalOrigin}/post/${encodeURIComponent(post.slug)}`
    : subPage
      ? `${canonicalOrigin}/${encodeURIComponent(subPage.slug)}`
      : customCanonical || `${defaultOrigin}/`;
  const keywords = post?.tags?.length ? post.tags : parseSeoKeywords(seoCfg.keywords);
  const ogType: SeoOgType = post ? 'article' : subPage ? 'website' : seoCfg.ogType || 'website';
  const twitterCard: SeoTwitterCardType = seoCfg.twitterCard || 'summary_large_image';

  const ogImage = resolveSiteSocialImage(site, { post, origin: assetOrigin });
  const favicon = resolveSiteFavicon(site, assetOrigin);
  const themeColor = /^#[0-9a-fA-F]{6}$/.test(site.theme.accentHex)
    ? site.theme.accentHex
    : brand.accentHex;

  const baseJsonLd = buildTenantJsonLd(site);
  const jsonLd: Record<string, unknown> = post
    ? {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        mainEntityOfPage: {
          '@type': 'WebPage',
          '@id': canonicalUrl,
        },
        headline: post.title,
        description,
        image: [ogImage.url],
        datePublished: post.publishedAt || post.updatedAt,
        dateModified: post.updatedAt,
        author: {
          '@type': 'Person',
          name: post.authorName || siteName,
        },
        publisher: {
          '@type': 'Organization',
          name: siteName,
          logo: {
            '@type': 'ImageObject',
            url: favicon.url,
          },
        },
        keywords: post.tags.join(', '),
      }
    : subPage
      ? {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: subPage.title,
          description,
          url: canonicalUrl,
          isPartOf: {
            '@type': 'WebSite',
            name: siteName,
            url: canonicalOrigin,
          },
          dateModified: subPage.updatedAt || site.updatedAt,
          image: ogImage.url,
        }
      : {
          ...baseJsonLd,
          name: title,
          description,
          url: canonicalUrl,
          image: ogImage.url,
          thumbnailUrl: ogImage.url,
          ...(keywords.length > 0 ? { keywords: keywords.join(', ') } : {}),
          publisher: {
            '@type': 'Organization',
            name: siteName,
            url: canonicalOrigin,
            logo: {
              '@type': 'ImageObject',
              url: favicon.url,
            },
          },
        };

  return {
    title,
    description,
    ogTitle,
    ogDescription,
    siteName,
    canonicalUrl,
    keywords,
    noIndex: Boolean(seoCfg.noIndex),
    ogType,
    ogImage,
    favicon,
    twitterCard,
    twitterHandle: seoCfg.twitterHandle,
    themeColor,
    locale: 'id_ID',
    publishedTime: post?.publishedAt ?? site.publishedAt ?? undefined,
    modifiedTime: post?.updatedAt ?? subPage?.updatedAt ?? site.updatedAt,
    authorName: post?.authorName || siteName,
    tags: post?.tags ?? [],
    jsonLd,
  };
}

/**
 * Renders full HTML `<head>` SEO, Favicon, OpenGraph, Twitter Card, Schema.org Microdata,
 * and JSON-LD tags for live Cloudflare Worker responses (`*.kaca.blog`, `*.orgz.top`,
 * `*.kopi.pw`, `*.jajanan.online`).
 */
export function renderSocialMetaHeadTags(meta: TenantSeoMetadata): string {
  const title = escapeXml(meta.title);
  const desc = escapeXml(meta.description);
  const ogTitle = escapeXml(meta.ogTitle || meta.title);
  const ogDesc = escapeXml(meta.ogDescription || meta.description);
  const siteName = escapeXml(meta.siteName);
  const canonical = escapeXml(meta.canonicalUrl);
  const ogImg = escapeXml(meta.ogImage.url);
  const ogImgAlt = escapeXml(meta.ogImage.alt);
  const ogImgType = escapeXml(meta.ogImage.mimeType);
  const favicon = escapeXml(meta.favicon.url);
  const themeColor = escapeXml(meta.themeColor);
  const robotsContent = meta.noIndex
    ? 'noindex, nofollow'
    : 'index, follow, max-image-preview:large';
  const jsonLd = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');

  const optionalTags: string[] = [];
  if (meta.keywords.length > 0) {
    optionalTags.push(
      `  <meta name="keywords" content="${escapeXml(meta.keywords.join(', '))}" />`
    );
  }

  const articleTags: string[] = [];
  if (meta.ogType === 'article') {
    if (meta.publishedTime) {
      articleTags.push(
        `  <meta property="article:published_time" content="${escapeXml(meta.publishedTime)}" />`
      );
    }
    if (meta.modifiedTime) {
      articleTags.push(
        `  <meta property="article:modified_time" content="${escapeXml(meta.modifiedTime)}" />`
      );
    }
    if (meta.authorName) {
      articleTags.push(
        `  <meta property="article:author" content="${escapeXml(meta.authorName)}" />`
      );
    }
    for (const tag of meta.tags.slice(0, 6)) {
      articleTags.push(`  <meta property="article:tag" content="${escapeXml(tag)}" />`);
    }
  }

  const twitterExtra: string[] = [];
  if (meta.twitterHandle) {
    twitterExtra.push(
      `  <meta name="twitter:site" content="${escapeXml(meta.twitterHandle)}" />`
    );
  }

  return [
    `  <title>${title}</title>`,
    `  <meta name="description" content="${desc}" />`,
    ...optionalTags,
    `  <meta name="theme-color" content="${themeColor}" />`,
    `  <meta name="robots" content="${robotsContent}" />`,
    `  <link rel="canonical" href="${canonical}" />`,
    `  <link rel="icon" type="image/png" href="${favicon}" />`,
    `  <link rel="shortcut icon" href="${favicon}" />`,
    `  <link rel="apple-touch-icon" href="${favicon}" />`,
    `  <meta itemprop="name" content="${ogTitle}" />`,
    `  <meta itemprop="description" content="${ogDesc}" />`,
    `  <meta itemprop="image" content="${ogImg}" />`,
    `  <meta property="og:type" content="${escapeXml(meta.ogType)}" />`,
    `  <meta property="og:site_name" content="${siteName}" />`,
    `  <meta property="og:locale" content="${meta.locale}" />`,
    `  <meta property="og:title" content="${ogTitle}" />`,
    `  <meta property="og:description" content="${ogDesc}" />`,
    `  <meta property="og:url" content="${canonical}" />`,
    `  <meta property="og:image" content="${ogImg}" />`,
    `  <meta property="og:image:secure_url" content="${ogImg}" />`,
    `  <meta property="og:image:type" content="${ogImgType}" />`,
    `  <meta property="og:image:width" content="${meta.ogImage.width}" />`,
    `  <meta property="og:image:height" content="${meta.ogImage.height}" />`,
    `  <meta property="og:image:alt" content="${ogImgAlt}" />`,
    ...articleTags,
    `  <meta name="twitter:card" content="${escapeXml(meta.twitterCard)}" />`,
    ...twitterExtra,
    `  <meta name="twitter:title" content="${ogTitle}" />`,
    `  <meta name="twitter:description" content="${ogDesc}" />`,
    `  <meta name="twitter:image" content="${ogImg}" />`,
    `  <meta name="twitter:image:alt" content="${ogImgAlt}" />`,
    `  <script type="application/ld+json">${jsonLd}</script>`,
  ].join('\n');
}

/**
 * Evaluates a site's SEO & Social Share card readiness (0-100) for the editor checklist.
 */
export function evaluateSeoReadiness(site: SiteProject): SeoReadinessReport {
  const titleLen = (site.seoTitle || '').trim().length;
  const descLen = (site.seoDescription || '').trim().length;
  const resolvedImg = resolveSiteSocialImage(site);
  const resolvedFavicon = resolveSiteFavicon(site);

  const checks: SeoReadinessCheck[] = [
    {
      key: 'title',
      passed: titleLen >= 15 && titleLen <= 70,
      labelId: 'Judul SEO optimal (15–70 karakter)',
      labelEn: 'Optimal SEO Title (15–70 chars)',
      hintId: `Saat ini ${titleLen} karakter — tampil utuh di WhatsApp, Telegram, dan Google.`,
      hintEn: `Currently ${titleLen} chars — fits cleanly in WhatsApp, Telegram & Google.`,
    },
    {
      key: 'description',
      passed: descLen >= 50 && descLen <= 170,
      labelId: 'Deskripsi & cuplikan jelas (50–170 karakter)',
      labelEn: 'Clear meta description & snippet (50–170 chars)',
      hintId: `Saat ini ${descLen} karakter — otomatis menjadi cuplikan di WA, LINE, FB, dan IG.`,
      hintEn: `Currently ${descLen} chars — shown as share preview snippet across social apps.`,
    },
    {
      key: 'og_image',
      passed: resolvedImg.source !== 'dynamic_og',
      labelId: 'Gambar pratinjau sosial (OG / Cover) terpasang',
      labelEn: 'Custom social preview / cover image set',
      hintId:
        resolvedImg.source !== 'dynamic_og'
          ? 'Gambar kustom/konten aktif dan siap tampil saat link dibagikan.'
          : 'Menggunakan kartu OG PNG otomatis (1200×630); unggah gambar kustom untuk tampilan personal.',
      hintEn:
        resolvedImg.source !== 'dynamic_og'
          ? 'Custom or content image active for rich link previews.'
          : 'Using automatic dynamic PNG card (1200×630); upload a custom OG image to personalize.',
    },
    {
      key: 'favicon',
      passed: resolvedFavicon.source === 'custom_favicon',
      labelId: 'Favicon / Avatar logo situs',
      labelEn: 'Custom site favicon / logo avatar',
      hintId:
        resolvedFavicon.source === 'custom_favicon'
          ? 'Favicon kustom terpasang untuk tab browser & bookmark.'
          : 'Menggunakan ikon PNG otomatis berbasis inisial & warna aksen situs.',
      hintEn:
        resolvedFavicon.source === 'custom_favicon'
          ? 'Custom favicon active for browser tabs & bookmarks.'
          : 'Using automatic PNG icon generated from site initials & accent color.',
    },
    {
      key: 'published',
      passed: site.status === 'published',
      labelId: 'Status situs Terbit (dapat di-crawl sosial media)',
      labelEn: 'Site status Published (crawlable by social apps)',
      hintId:
        site.status === 'published'
          ? `Aktif di https://${site.hostname}/ untuk crawler WA, Telegram, LINE, FB, IG & Google.`
          : 'Masih Draf — terbitkan situs agar link publik dapat di-preview aplikasi sosial.',
      hintEn:
        site.status === 'published'
          ? `Live at https://${site.hostname}/ for social & search crawlers.`
          : 'Still Draft — publish the site so social apps can fetch live link previews.',
    },
  ];

  // Give partial credit for automatic OG PNG + automatic PNG icon so baseline score reflects real readiness
  let score = 0;
  if (checks[0].passed) score += 25;
  else if (titleLen >= 5) score += 10;

  if (checks[1].passed) score += 25;
  else if (descLen >= 20) score += 10;

  if (checks[2].passed) score += 20;
  else score += 10; // Dynamic OG PNG fallback still renders cleanly

  if (checks[3].passed) score += 15;
  else score += 8; // Dynamic PNG icon fallback still renders cleanly

  if (checks[4].passed) score += 15;

  return { score: Math.min(100, score), checks };
}
