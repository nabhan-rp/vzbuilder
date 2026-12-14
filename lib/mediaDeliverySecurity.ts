import { sanitizeR2MediaAssetId } from './d1Router';
import { isSoftDeleted } from './recycleBin';
import type { SiteBlock, SiteMediaAsset, SiteProject } from './types';

/**
 * Strict anti-crawler & anti-AI-scraper directive applied to every non-public media response,
 * private/shared stream, draft/recycled tenant page, and authenticated media metadata endpoint.
 */
export const NON_PUBLIC_ROBOTS_HEADER =
  'noindex, nofollow, noarchive, nosnippet, noai, noimageai';

const MEDIA_PATH_REGEX = /\/api\/media\/([a-zA-Z0-9_-]{4,64})/g;

function collectMediaIdsFromText(text: unknown, out: Set<string>): void {
  if (typeof text !== 'string' || !text.includes('/api/media/')) return;
  MEDIA_PATH_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = MEDIA_PATH_REGEX.exec(text)) !== null) {
    const safeId = sanitizeR2MediaAssetId(match[1]);
    if (safeId) out.add(safeId);
  }
}

function collectMediaIdsFromBlocks(blocks: readonly SiteBlock[] | undefined, out: Set<string>): void {
  if (!Array.isArray(blocks)) return;
  for (const block of blocks) {
    if (!block || block.visible === false) continue;
    collectMediaIdsFromText(block.imageUrl, out);
    collectMediaIdsFromText(block.body, out);
    collectMediaIdsFromText(block.subheading, out);
    collectMediaIdsFromText(block.ctaHref, out);
    try {
      collectMediaIdsFromText(JSON.stringify(block), out);
    } catch {
      // Fallback already collected primary fields above
    }
  }
}

/**
 * Extracts all unique `/api/media/<id>` asset IDs actively referenced by a site's
 * public-facing content (visible blocks, published custom pages, published posts, active products,
 * enabled custom code, SEO/OpenGraph/favicon assets, and custom fonts).
 *
 * Returns an empty array if the site is soft-deleted or not `published`.
 */
export function extractPublishedMediaIdsFromSite(site: SiteProject): string[] {
  if (!site || site.deletedAt || site.status !== 'published') {
    return [];
  }

  const ids = new Set<string>();

  collectMediaIdsFromBlocks(site.blocks, ids);

  if (Array.isArray(site.pages)) {
    for (const page of site.pages) {
      if (!page || page.status !== 'published') continue;
      collectMediaIdsFromBlocks(page.blocks, ids);
    }
  }

  if (Array.isArray(site.posts)) {
    for (const post of site.posts) {
      if (!post || post.status !== 'published') continue;
      collectMediaIdsFromText(post.imageUrl, ids);
      collectMediaIdsFromText(post.content, ids);
      collectMediaIdsFromText(post.excerpt, ids);
    }
  }

  if (Array.isArray(site.products)) {
    for (const product of site.products) {
      if (!product || product.status !== 'active') continue;
      collectMediaIdsFromText(product.imageUrl, ids);
      collectMediaIdsFromText(product.summary, ids);
    }
  }

  if (site.customCode?.enabled) {
    collectMediaIdsFromText(site.customCode.html, ids);
    collectMediaIdsFromText(site.customCode.css, ids);
  }

  collectMediaIdsFromText(site.advancedDesign?.faviconUrl, ids);
  collectMediaIdsFromText(site.advancedDesign?.ogImageUrl, ids);
  collectMediaIdsFromText(site.seoConfig?.ogImageUrl, ids);
  if (Array.isArray(site.advancedDesign?.customFonts)) {
    for (const font of site.advancedDesign.customFonts) {
      collectMediaIdsFromText(font?.url, ids);
    }
  }

  return Array.from(ids);
}

/**
 * Extracts all `/api/media/<id>` asset IDs mentioned anywhere in a site regardless of
 * published/draft status — useful when unpublishing or deleting a site so we know which
 * previously-published media mirrors must be evaluated for revocation.
 */
export function extractAllMediaIdsFromSite(site: SiteProject): string[] {
  if (!site) return [];
  const ids = new Set<string>();
  try {
    collectMediaIdsFromText(JSON.stringify(site), ids);
  } catch {
    // Fallback to published collector
    for (const id of extractPublishedMediaIdsFromSite(site)) {
      ids.add(id);
    }
  }
  return Array.from(ids);
}

/**
 * Returns true if and only if at least one active, non-deleted, `published` site
 * references `/api/media/<assetId>` in its public content.
 */
export function isMediaReferencedByAnyPublishedSite(
  assetId: string,
  sites: readonly SiteProject[]
): boolean {
  const safeId = sanitizeR2MediaAssetId(assetId);
  if (!safeId) return false;
  for (const site of sites) {
    if (!site || site.deletedAt || site.status !== 'published') continue;
    const refs = extractPublishedMediaIdsFromSite(site);
    if (refs.includes(safeId)) {
      return true;
    }
  }
  return false;
}

/**
 * Determines whether an asset is strictly eligible to exist under R2's public CDN mirror
 * (`public/<id>`) and be served via public 302 CDN redirect.
 *
 * Security invariants:
 * 1. Soft-deleted (Recycle Bin) assets are NEVER publicly exposed.
 * 2. Explicitly `private` assets are NEVER publicly exposed — even if pasted into a published site.
 * 3. Unpublished / draft-only assets (even if tagged `public_site` in editor) are NEVER publicly
 *    exposed until referenced by at least one live `published` site.
 */
export function shouldAssetBePubliclyMirrored(
  asset: Pick<SiteMediaAsset, 'id' | 'visibility' | 'deletedAt'>,
  sites: readonly SiteProject[]
): boolean {
  if (!asset || isSoftDeleted(asset)) return false;
  if (asset.visibility === 'private') return false;
  return isMediaReferencedByAnyPublishedSite(asset.id, sites);
}

/**
 * Builds strict anti-indexing, anti-AI-crawler, and private cache headers for non-public
 * media responses, errors, and authenticated metadata endpoints.
 */
export function buildNonPublicSecurityHeaders(
  extra: Record<string, string> = {}
): Record<string, string> {
  return {
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Robots-Tag': NON_PUBLIC_ROBOTS_HEADER,
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Cookie, Authorization',
    ...extra,
  };
}
