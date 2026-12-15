import { buildR2PublicMediaKey, normalizeR2PublicCdnBaseUrl } from './d1Router';
import type { ServiceType } from './types';

export interface PurgeableTenantSiteShape {
  hostname: string;
  customDomains?: ReadonlyArray<{ hostname: string }>;
  pages?: ReadonlyArray<{ slug: string }>;
  posts?: ReadonlyArray<{ slug: string }>;
}

export const TENANT_EDGE_CACHE_TTL_SECONDS = 60;
export const TENANT_EDGE_CACHE_SWR_SECONDS = 30;

export const ENGINE_EDGE_CACHE_TTL_BY_SERVICE: Readonly<Record<ServiceType, number>> = {
  builder: 120,
  blog: 60,
  business: 30,
};

export interface EdgeCacheLike {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
  delete(request: Request | string): Promise<boolean>;
}

export interface RemoteWorkerFetcherLike {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'igshid',
  'mc_cid',
  'mc_eid',
  'ref',
  's',
]);

const BYPASS_QUERY_PARAMS = new Set(['nocache', 'no-cache', 'preview', 'draft', 'fresh']);

const ALLOWED_CACHE_QUERY_PARAMS = new Set(['page', 'post', 'q', 'category', 'tag', 'lang']);

/**
 * Safely returns Cloudflare Workers' built-in ephemeral Edge Cache (`caches.default`),
 * which lives purely in Cloudflare PoP memory/edge disk (ZERO R2 writes, ZERO KV ops).
 * Returns `null` safely in Node.js dev/test environments.
 */
export function getDefaultEdgeCache(): EdgeCacheLike | null {
  try {
    const maybeCaches = (globalThis as unknown as { caches?: { default?: EdgeCacheLike } }).caches;
    const def = maybeCaches?.default;
    if (
      def &&
      typeof def.match === 'function' &&
      typeof def.put === 'function' &&
      typeof def.delete === 'function'
    ) {
      return def;
    }
  } catch {
    // Not in Cloudflare Workers runtime
  }
  return null;
}

/**
 * Determines whether a tenant pathname is eligible for public Edge Caching:
 * - Public HTML pages (`/`, `/<customPage>`, `/post/<slug>`)
 * - Public feeds & icon (`/rss.xml`, `/sitemap.xml`, `/favicon.ico`)
 * Strictly excludes APIs, Next.js internals, preview/edit/auth/internal paths, and robots.txt.
 */
export function isCacheableTenantPath(pathname: string): boolean {
  if (!pathname || !pathname.startsWith('/')) return false;
  if (
    pathname === '/rss.xml' ||
    pathname === '/sitemap.xml' ||
    pathname === '/favicon.ico'
  ) {
    return true;
  }
  if (
    pathname === '/robots.txt' ||
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/preview/') ||
    pathname.startsWith('/edit/') ||
    pathname.startsWith('/internal/') ||
    pathname.startsWith('/auth/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/brand/')
  ) {
    return false;
  }
  return true;
}

/**
 * Builds a canonical Edge Cache key URL anchored strictly to `effectiveHost` (the real public
 * tenant subdomain or verified custom domain) BEFORE any internal OpenNext rewrite.
 * Returns `null` when caching must be bypassed (invalid host, non-cacheable path, or bypass query param).
 */
export function buildCanonicalTenantCacheUrl(
  effectiveHost: string,
  requestUrl: URL
): string | null {
  const cleanHost = effectiveHost.trim().toLowerCase().split(':')[0];
  if (!cleanHost || !/^[a-z0-9.-]+$/.test(cleanHost)) return null;
  if (!isCacheableTenantPath(requestUrl.pathname)) return null;

  for (const key of requestUrl.searchParams.keys()) {
    if (BYPASS_QUERY_PARAMS.has(key.toLowerCase())) {
      return null;
    }
  }

  const normalizedParams: Array<[string, string]> = [];
  for (const [key, value] of requestUrl.searchParams.entries()) {
    const lower = key.toLowerCase();
    if (TRACKING_QUERY_PARAMS.has(lower)) continue;
    if (ALLOWED_CACHE_QUERY_PARAMS.has(lower)) {
      normalizedParams.push([lower, value]);
    }
  }
  normalizedParams.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));

  const normalizedPath =
    requestUrl.pathname.length > 1 && requestUrl.pathname.endsWith('/')
      ? requestUrl.pathname.replace(/\/+$/, '')
      : requestUrl.pathname;

  const qs = new URLSearchParams(normalizedParams).toString();
  return `https://${cleanHost}${normalizedPath}${qs ? `?${qs}` : ''}`;
}

/**
 * Verifies whether a tenant response is strictly safe to store in public Edge Cache.
 * - Must be HTTP 200 OK (never 423 Locked, 404 Unclaimed, 302, or 5xx).
 * - Must not carry `private` or `no-store` Cache-Control directives.
 * - Must not carry `Set-Cookie`.
 * - For HTML documents, MUST explicitly carry `X-VZ-Tenant-Status: active`.
 */
export function isTenantResponseEligibleForEdgeCache(
  pathname: string,
  response: Response
): boolean {
  if (response.status !== 200) return false;
  if (!isCacheableTenantPath(pathname)) return false;

  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) {
    return false;
  }
  if (response.headers.has('set-cookie')) {
    return false;
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const isFeedOrIcon =
    pathname === '/rss.xml' || pathname === '/sitemap.xml' || pathname === '/favicon.ico';

  if (isFeedOrIcon) {
    return true;
  }

  if (contentType.includes('text/html')) {
    const tenantStatus = (response.headers.get('x-vz-tenant-status') || '').trim().toLowerCase();
    return tenantStatus === 'active';
  }

  return false;
}

/**
 * Wraps a verified public tenant response for Cloudflare `caches.default` storage (60s TTL)
 * and returns both the cacheable entry and the client response tagged with `X-VZ-Edge-Cache: MISS`.
 */
export function prepareTenantEdgeCacheResponses(
  originResponse: Response,
  ttlSeconds: number = TENANT_EDGE_CACHE_TTL_SECONDS
): { cacheEntry: Response; clientResponse: Response } {
  const safeTtl = Math.max(5, Math.min(3600, Math.floor(ttlSeconds)));
  const cacheHeaders = new Headers(originResponse.headers);
  cacheHeaders.set(
    'Cache-Control',
    `public, max-age=0, s-maxage=${safeTtl}, stale-while-revalidate=${TENANT_EDGE_CACHE_SWR_SECONDS}`
  );
  cacheHeaders.delete('Set-Cookie');
  cacheHeaders.set('X-VZ-Edge-Cache', 'HIT');

  const clientHeaders = new Headers(cacheHeaders);
  clientHeaders.set('X-VZ-Edge-Cache', 'MISS');

  const cloned = originResponse.clone();
  const cacheEntry = new Response(cloned.body, {
    status: originResponse.status,
    statusText: originResponse.statusText,
    headers: cacheHeaders,
  });

  const clientResponse = new Response(originResponse.body, {
    status: originResponse.status,
    statusText: originResponse.statusText,
    headers: clientHeaders,
  });

  return { cacheEntry, clientResponse };
}

/**
 * Collects all primary public Edge Cache URLs for a site (wildcard host, custom domains,
 * optional previous hostname, root HTML, RSS, Sitemap, Favicon, custom pages, and recent posts).
 */
export function collectPurgeableTenantUrls(
  site: PurgeableTenantSiteShape,
  extraHostnames: readonly (string | null | undefined)[] = []
): string[] {
  const hostSet = new Set<string>();
  const addHost = (raw: string | null | undefined) => {
    const clean = (raw || '').trim().toLowerCase().split(':')[0];
    if (clean && /^[a-z0-9.-]+$/.test(clean)) {
      hostSet.add(clean);
    }
  };

  addHost(site.hostname);
  for (const extra of extraHostnames) {
    addHost(extra);
  }
  for (const cd of site.customDomains ?? []) {
    if (cd?.hostname) {
      addHost(cd.hostname);
    }
  }

  const paths = new Set<string>(['/', '/rss.xml', '/sitemap.xml', '/favicon.ico']);

  for (const page of (site.pages ?? []).slice(0, 30)) {
    const slug = (page?.slug || '').trim().replace(/^\/+|\/+$/g, '');
    if (slug) {
      paths.add(`/${encodeURIComponent(slug)}`);
    }
  }

  for (const post of (site.posts ?? []).slice(0, 40)) {
    const slug = (post?.slug || '').trim().replace(/^\/+|\/+$/g, '');
    if (slug) {
      paths.add(`/post/${encodeURIComponent(slug)}`);
    }
  }

  const urls: string[] = [];
  for (const host of hostSet) {
    for (const p of paths) {
      urls.push(`https://${host}${p}`);
    }
  }
  return urls;
}

/**
 * Purges cached public tenant HTML, RSS, Sitemap, and Favicon entries from Cloudflare Edge Cache
 * (`caches.default`) whenever a site is saved, published, unpublished, renamed, deleted, or restored.
 */
export async function purgeTenantEdgeCache(
  site: PurgeableTenantSiteShape,
  options: {
    previousHostname?: string | null;
    extraHostnames?: readonly string[];
    cache?: EdgeCacheLike | null;
  } = {}
): Promise<{ purgedCount: number; attemptedCount: number }> {
  const cache = options.cache !== undefined ? options.cache : getDefaultEdgeCache();
  if (!cache) {
    return { purgedCount: 0, attemptedCount: 0 };
  }

  const urls = collectPurgeableTenantUrls(site, [
    options.previousHostname,
    ...(options.extraHostnames ?? []),
  ]);

  let purgedCount = 0;
  await Promise.all(
    urls.map(async (targetUrl) => {
      try {
        const deleted = await cache.delete(new Request(targetUrl, { method: 'GET' }));
        if (deleted) purgedCount += 1;
      } catch {
        // Non-fatal per URL
      }
    })
  );

  return { purgedCount, attemptedCount: urls.length };
}

/**
 * Purges a revoked public R2 CDN mirror URL (`https://<cdn>/public/<id>`) from `caches.default`.
 */
export async function purgePublicMediaCdnEdgeCache(
  assetId: string,
  r2PublicCdnBaseUrl?: string | null,
  cacheOverride?: EdgeCacheLike | null
): Promise<boolean> {
  const cache = cacheOverride !== undefined ? cacheOverride : getDefaultEdgeCache();
  const cdnBase = normalizeR2PublicCdnBaseUrl(r2PublicCdnBaseUrl);
  if (!cache || !cdnBase) return false;

  const publicKey = buildR2PublicMediaKey(assetId);
  if (!publicKey || publicKey === 'public/') return false;

  try {
    return await cache.delete(new Request(`${cdnBase}/${publicKey}`, { method: 'GET' }));
  } catch {
    return false;
  }
}

export interface RemoteEnginePurgePayload {
  hostname: string;
  previousHostname?: string | null;
  extraHostnames?: string[];
  customDomains?: Array<{ hostname: string }>;
  pages?: Array<{ slug: string }>;
  posts?: Array<{ slug: string }>;
}

/**
 * Dispatches a non-blocking targeted Edge Cache purge RPC to a remote Public Engine Worker
 * (`vzbuilder-engine-studio`, `vzbuilder-engine-blog`, or `vzbuilder-engine-business`)
 * over Cloudflare Service Binding using `X-VZ-Internal-Secret`.
 */
export async function dispatchRemoteEngineCachePurge(
  engineFetcher: RemoteWorkerFetcherLike | null | undefined,
  internalRpcSecret: string | null | undefined,
  payload: RemoteEnginePurgePayload
): Promise<{ ok: boolean; purgedCount: number; attemptedCount: number }> {
  const secret = (internalRpcSecret || '').trim();
  if (!engineFetcher || typeof engineFetcher.fetch !== 'function' || !secret) {
    return { ok: false, purgedCount: 0, attemptedCount: 0 };
  }

  try {
    const res = await engineFetcher.fetch('https://internal.vz.gay/internal/v1/cache/purge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VZ-Internal-Secret': secret,
        'X-VZ-Source-Service': 'vzbuilder',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { ok: false, purgedCount: 0, attemptedCount: 0 };
    }
    const data = (await res.json().catch(() => ({}))) as {
      purgedCount?: number;
      attemptedCount?: number;
    };
    return {
      ok: true,
      purgedCount: Number(data.purgedCount || 0),
      attemptedCount: Number(data.attemptedCount || 0),
    };
  } catch {
    return { ok: false, purgedCount: 0, attemptedCount: 0 };
  }
}
