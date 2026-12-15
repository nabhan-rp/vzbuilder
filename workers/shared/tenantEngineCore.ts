/**
 * Shared Lightweight Public Tenant Engine Factory for the 5-Worker `vzbuilder` Monorepo.
 *
 * Powers all 3 dedicated Public Engine Workers without duplicating logic or loading Next.js:
 * - `vzbuilder-engine-studio`   (*.orgz.top, *.kopi.pw, studio custom domains — 120s TTL)
 * - `vzbuilder-engine-blog`     (*.kaca.blog, blog custom domains — 60s TTL)
 * - `vzbuilder-engine-business` (*.jajanan.online, demo.jajanan.online guard, business custom domains — 30s TTL)
 *
 * Render Strategy: Hybrid Edge Cache (`caches.default`) + OpenNext Fallback via Service Binding (`VZ_BUILDER`).
 * - >95% of public traffic terminates directly at the lightweight Edge Engine (~3–5 MB RAM).
 * - On HTML cache miss, fetches full React `<TenantSiteRenderer />` SSR from `VZ_BUILDER` once and caches it.
 * - If `VZ_BUILDER` is temporarily unavailable, serves a resilient native Edge HTML fallback directly from D1/KV.
 */

import {
  ensureSiteShardSchema,
  extractMultiD1Bindings,
  getCandidateDbsForHostname,
  type D1DatabaseLike,
} from '../../lib/d1Router';
import {
  buildTenantRssXml,
  buildTenantSitemapXml,
  escapeXml,
  resolveApexOrAliasRedirect,
  resolveEngineServiceForHostname,
  resolveIncomingHost,
  sanitizeMediaImageUrl,
} from '../../lib/domainRules';
import {
  buildCanonicalTenantCacheUrl,
  getDefaultEdgeCache,
  isTenantResponseEligibleForEdgeCache,
  prepareTenantEdgeCacheResponses,
  purgeTenantEdgeCache,
  type EdgeCacheLike,
  type RemoteEnginePurgePayload,
} from '../../lib/edgeCache';
import {
  buildNonPublicSecurityHeaders,
  NON_PUBLIC_ROBOTS_HEADER,
} from '../../lib/mediaDeliverySecurity';
import { renderSafeMarkdownToHtml } from '../../lib/safeMarkdown';
import {
  buildTenantSeoMetadata,
  renderSocialMetaHeadTags,
} from '../../lib/seoEngine';
import type { ServiceType, SiteProject, WildcardRootDomain } from '../../lib/types';

export interface EngineKVLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
}

export interface EngineFetcherLike {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface EngineExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface TenantEngineEnv {
  /** Specialist D1 shard attached to this Engine (least privilege) + Master registry fallback */
  BUILDER_DB?: D1DatabaseLike;
  BUILDER_STUDIO_DB?: D1DatabaseLike;
  BUILDER_BLOG_DB?: D1DatabaseLike;
  BUILDER_BUSINESS_DB?: D1DatabaseLike;
  TENANT_ROUTING_KV?: EngineKVLike;
  /** Service Binding to `vzbuilder` (Next.js 15 OpenNext Control Plane) for cache-miss SSR parity */
  VZ_BUILDER?: EngineFetcherLike;
  /** Optional sibling Engine Service Bindings for cross-engine Custom Domain safety net */
  VZ_BUILDER_ENGINE_STUDIO?: EngineFetcherLike;
  VZ_BUILDER_ENGINE_BLOG?: EngineFetcherLike;
  VZ_BUILDER_ENGINE_BUSINESS?: EngineFetcherLike;
  /** Optional Phase 3 Service Binding slot for NurDB (`vznurdb`) internal API */
  VZNURDB?: EngineFetcherLike;
  /** Constant-time verified shared secret for `/internal/v1/cache/purge` & `/internal/v1/health` */
  INTERNAL_RPC_SECRET?: string;
  /** Optional runtime override for Edge Cache TTL in seconds */
  EDGE_CACHE_TTL_SECONDS?: string;
}

export interface TenantEngineProfile {
  workerName: 'vzbuilder-engine-studio' | 'vzbuilder-engine-blog' | 'vzbuilder-engine-business';
  service: ServiceType;
  allowedRootDomains: readonly WildcardRootDomain[];
  defaultCacheTtlSeconds: number;
  enableDemoJajananProxy?: boolean;
  /** Optional map of protected self-hosted/Pages hostnames -> *.pages.dev upstream origin */
  protectedPagesHosts?: Readonly<Record<string, string>>;
}

const DEMO_JAJANAN_HOST = 'demo.jajanan.online';
const DEMO_JAJANAN_PAGES_ORIGIN = 'jajananonline.pages.dev';
const TRUSTED_PROXY_ORIGINS = new Set([
  'vz-wildcard-proxy',
  'wiyataxlms',
  'vzbuilder-engine-studio',
  'vzbuilder-engine-blog',
  'vzbuilder-engine-business',
]);

function constantTimeSecretMatch(expected: string, provided: string): boolean {
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(provided);
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function resolveEffectiveHostname(request: Request, url: URL): string {
  const directHost = url.hostname.toLowerCase();
  const proxyOrigin = request.headers.get('X-Proxy-Origin');
  const forwardedRaw =
    request.headers.get('X-Original-Host') ?? request.headers.get('X-Forwarded-Host');

  if (forwardedRaw) {
    const candidate = forwardedRaw.split(',')[0].trim().toLowerCase().split(':')[0];
    const isTrustedProxy = Boolean(proxyOrigin && TRUSTED_PROXY_ORIGINS.has(proxyOrigin));
    const isInternalHop =
      directHost.endsWith('.workers.dev') ||
      directHost === 'internal.vz.gay' ||
      directHost === 'builder.vz.gay' ||
      resolveIncomingHost(directHost).kind === 'tenant';

    if (candidate && /^[a-z0-9.-]+$/.test(candidate) && (isTrustedProxy || isInternalHop)) {
      return candidate;
    }
  }

  return directHost;
}

async function proxyProtectedPagesHost(
  request: Request,
  url: URL,
  publicHost: string,
  pagesOriginHost: string
): Promise<Response> {
  const targetUrl = new URL(url.toString());
  targetUrl.hostname = pagesOriginHost;

  const headers = new Headers(request.headers);
  headers.set('X-Forwarded-Host', publicHost);
  headers.set('X-Original-Host', publicHost);
  headers.set('X-Proxy-Origin', 'vzbuilder-pages-guard');

  const response = await fetch(targetUrl.toString(), {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    redirect: 'manual',
  });

  const newHeaders = new Headers(response.headers);
  const location = newHeaders.get('Location');
  if (location && location.includes(pagesOriginHost)) {
    newHeaders.set('Location', location.replace(pagesOriginHost, publicHost));
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

function siteUpdatedMs(site: SiteProject | null): number {
  if (!site) return 0;
  const ts = Date.parse(site.updatedAt || site.publishedAt || site.createdAt || '1970-01-01');
  return Number.isFinite(ts) ? ts : 0;
}

async function readTenantFromSingleD1(
  db: D1DatabaseLike,
  hostname: string
): Promise<SiteProject | null> {
  await ensureSiteShardSchema(db);
  let row: Record<string, unknown> | null = null;
  try {
    row = await db
      .prepare(
        'SELECT id, name, service, account_mode, slug, root_domain, hostname, status, owner_email, seo_title, seo_description, theme_json, blocks_json, payload_json, webhook_enabled, rss_enabled, monthly_views, created_at, updated_at, published_at, deleted_at FROM sites WHERE hostname = ?'
      )
      .bind(hostname)
      .first<Record<string, unknown>>();
  } catch {
    row = await db
      .prepare(
        'SELECT id, name, service, account_mode, slug, root_domain, hostname, status, owner_email, seo_title, seo_description, theme_json, blocks_json, webhook_enabled, rss_enabled, monthly_views, created_at, updated_at, published_at FROM sites WHERE hostname = ?'
      )
      .bind(hostname)
      .first<Record<string, unknown>>();
  }

  if (!row) return null;

  if (row.payload_json && typeof row.payload_json === 'string' && row.payload_json.length > 20) {
    try {
      const fullSite = JSON.parse(row.payload_json) as SiteProject;
      if (fullSite && fullSite.hostname) {
        return {
          ...fullSite,
          status: row.status === 'draft' ? 'draft' : fullSite.status,
          deletedAt:
            typeof row.deleted_at === 'string' && row.deleted_at
              ? row.deleted_at
              : fullSite.deletedAt ?? null,
        };
      }
    } catch {
      // Fall through to structured assembly
    }
  }

  const siteId = String(row.id);
  const [postsRes, productsRes] = await Promise.all([
    db
      .prepare(
        'SELECT id, slug, title, excerpt, content, image_url, short_url, author_name, tags_json, status, source, published_at, scheduled_at, updated_at FROM blog_posts WHERE site_id = ? AND status = ? ORDER BY published_at DESC LIMIT 30'
      )
      .bind(siteId, 'published')
      .all<Record<string, unknown>>()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        'SELECT id, sku, name, category, price_idr, stock, summary, image_url, short_url, checkout_url, qris_note, status, featured, published_at FROM marketplace_products WHERE site_id = ? AND status = ? ORDER BY published_at DESC LIMIT 30'
      )
      .bind(siteId, 'active')
      .all<Record<string, unknown>>()
      .catch(() => ({ results: [] })),
  ]);

  return {
    id: siteId,
    name: String(row.name),
    service: row.service as SiteProject['service'],
    accountMode: row.account_mode as SiteProject['accountMode'],
    slug: String(row.slug),
    rootDomain: row.root_domain as SiteProject['rootDomain'],
    hostname: String(row.hostname),
    status: row.status === 'draft' ? 'draft' : 'published',
    ownerEmail: String(row.owner_email),
    seoTitle: String(row.seo_title),
    seoDescription: String(row.seo_description),
    theme: JSON.parse(String(row.theme_json || '{}')),
    blocks: JSON.parse(String(row.blocks_json || '[]')),
    posts: postsRes.results.map((p) => ({
      id: String(p.id),
      slug: String(p.slug),
      title: String(p.title),
      excerpt: String(p.excerpt || ''),
      content: String(p.content || ''),
      imageUrl: typeof p.image_url === 'string' && p.image_url ? p.image_url : undefined,
      shortUrl: typeof p.short_url === 'string' && p.short_url ? p.short_url : undefined,
      authorName: String(p.author_name || 'Redaksi'),
      tags: JSON.parse(String(p.tags_json || '[]')),
      status: 'published',
      publishedAt: p.published_at ? String(p.published_at) : null,
      scheduledAt: p.scheduled_at ? String(p.scheduled_at) : null,
      source: (p.source as SiteProject['posts'][number]['source']) || 'manual',
      updatedAt: String(p.updated_at || new Date().toISOString()),
    })),
    products: productsRes.results.map((p) => ({
      id: String(p.id),
      sku: String(p.sku || ''),
      name: String(p.name),
      category: String(p.category || 'General'),
      priceIdr: Number(p.price_idr || 0),
      stock: Number(p.stock || 0),
      summary: String(p.summary || ''),
      imageUrl: typeof p.image_url === 'string' && p.image_url ? p.image_url : undefined,
      shortUrl: typeof p.short_url === 'string' && p.short_url ? p.short_url : undefined,
      checkoutUrl: String(p.checkout_url || ''),
      qrisNote: String(p.qris_note || ''),
      status: 'active',
      featured: Boolean(p.featured),
      publishedAt: String(p.published_at || new Date().toISOString()),
    })),
    webhookEnabled: Boolean(row.webhook_enabled),
    webhookTokenPreview: 'vzb_***edge',
    rssEnabled: Boolean(row.rss_enabled),
    monthlyViews: Number(row.monthly_views || 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    publishedAt: row.published_at ? String(row.published_at) : null,
    deletedAt: typeof row.deleted_at === 'string' && row.deleted_at ? row.deleted_at : null,
  };
}

async function resolveTenantFromEdge(
  hostname: string,
  env: TenantEngineEnv
): Promise<SiteProject | null> {
  const d1 = extractMultiD1Bindings(env as unknown as Record<string, unknown>);
  const candidateDbs = getCandidateDbsForHostname(d1, hostname);

  let d1Site: SiteProject | null = null;
  for (const db of candidateDbs) {
    try {
      const candidate = await readTenantFromSingleD1(db, hostname);
      if (candidate && (!d1Site || siteUpdatedMs(candidate) > siteUpdatedMs(d1Site))) {
        d1Site = candidate;
      }
    } catch {
      // Fall through to next shard / Master DB / KV
    }
  }

  let kvSite: SiteProject | null = null;
  if (env.TENANT_ROUTING_KV) {
    try {
      const cached = (await env.TENANT_ROUTING_KV.get(`site:${hostname}`, 'json')) as SiteProject | null;
      if (cached && cached.hostname) {
        kvSite = cached;
      }
    } catch {
      // Non-fatal
    }
  }

  const winner =
    d1Site && kvSite
      ? siteUpdatedMs(d1Site) >= siteUpdatedMs(kvSite)
        ? d1Site
        : kvSite
      : d1Site ?? kvSite;

  if (!winner || winner.status !== 'published' || winner.deletedAt) {
    return null;
  }
  return winner;
}

async function resolveTenantClaimStatusFromEdge(
  hostname: string,
  env: TenantEngineEnv
): Promise<'draft' | 'recycled' | null> {
  const d1 = extractMultiD1Bindings(env as unknown as Record<string, unknown>);
  const candidateDbs = getCandidateDbsForHostname(d1, hostname);

  for (const db of candidateDbs) {
    try {
      await ensureSiteShardSchema(db);
      const row = await db
        .prepare('SELECT status, deleted_at FROM sites WHERE hostname = ?')
        .bind(hostname)
        .first<{ status?: string | null; deleted_at?: string | null }>()
        .catch(() =>
          db
            .prepare('SELECT status FROM sites WHERE hostname = ?')
            .bind(hostname)
            .first<{ status?: string | null; deleted_at?: string | null }>()
        );
      if (row) {
        if (row.deleted_at) return 'recycled';
        if (row.status !== 'published') return 'draft';
      }
    } catch {
      // Fall through
    }
  }

  if (env.TENANT_ROUTING_KV) {
    try {
      const claim = (await env.TENANT_ROUTING_KV.get(`site_claimed:${hostname}`, 'json')) as {
        status?: string;
      } | null;
      if (claim) {
        if (claim.status === 'recycled') return 'recycled';
        if (claim.status !== 'published') return 'draft';
      }
    } catch {
      // Non-fatal
    }
  }

  return null;
}

function buildClaimedPrivateDraftResponse(
  tenantHostname: string,
  claimStatus: 'draft' | 'recycled',
  workerName: string
): Response {
  const safeHostText = escapeXml(tenantHostname);
  const statusTag = claimStatus === 'recycled' ? 'claimed-recycled' : 'claimed-draft';
  const heading =
    claimStatus === 'recycled'
      ? 'Subdomain Ditahan (Recycle Bin)'
      : 'Mode Draf Privat — Subdomain Sudah Diklaim';
  const desc =
    claimStatus === 'recycled'
      ? 'Subdomain ini sedang berada dalam masa tahan pemulihan 14 hari oleh pemiliknya dan terkunci dari klaim ulang publik.'
      : 'Subdomain ini telah diklaim dan sedang disiapkan oleh pemiliknya dalam mode Draf Privat. Subdomain terkunci aman dan tidak dapat diambil alih oleh pihak lain.';

  return new Response(
    `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><meta name="vz-tenant-status" content="${statusTag}"><title>${safeHostText} — ${heading} · VZ Builder</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#0f172a;padding:24px"><main data-vz-tenant-status="${statusTag}" style="max-width:460px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:28px;text-align:center;box-shadow:0 4px 20px rgba(15,23,42,0.04)"><p style="font-family:monospace;font-size:12px;font-weight:700;color:#b45309;background:#fffbeb;border:1px solid #fde68a;display:inline-block;padding:4px 10px;border-radius:999px;margin:0 0 14px">${safeHostText}</p><h1 style="font-size:20px;line-height:1.3;margin:0 0 10px">${heading}</h1><p style="font-size:13px;line-height:1.6;color:#475569;margin:0 0 20px">${desc}</p><a href="https://builder.vz.gay" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#0f172a;color:#fff;font-size:12px;font-weight:600;text-decoration:none">Masuk sebagai Pemilik di VZ Builder</a></main></body></html>`,
    {
      status: 423,
      statusText: 'Locked',
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-VZ-Tenant-Status': statusTag,
        'X-VZ-Engine': workerName,
        'X-Robots-Tag': NON_PUBLIC_ROBOTS_HEADER,
      },
    }
  );
}

function renderResilientFallbackHtml(site: SiteProject, postSlug?: string): string {
  const seo = buildTenantSeoMetadata(site, { postSlug });
  const socialHeadTags = renderSocialMetaHeadTags(seo);
  const host = escapeXml(site.hostname);
  const accent = /^#[0-9a-fA-F]{6}$/.test(site.theme.accentHex) ? site.theme.accentHex : '#2563EB';
  const activePost = postSlug
    ? site.posts.find(
        (p) => p.status === 'published' && p.slug.toLowerCase() === postSlug.toLowerCase()
      ) ?? null
    : null;

  const sectionsHtml = site.blocks
    .filter((b) => b.visible)
    .map((block) => {
      const heading = escapeXml(block.heading);
      const sub = block.subheading ? `<p class="sub">${escapeXml(block.subheading)}</p>` : '';
      const safeBlockImg = sanitizeMediaImageUrl(block.imageUrl);
      const img = safeBlockImg
        ? `<img class="cover" src="${escapeXml(safeBlockImg)}" alt="${heading}" loading="lazy" />`
        : '';
      const bodyHtml = block.body
        ? `<div class="article-body">${renderSafeMarkdownToHtml(block.body)}</div>`
        : '';
      return `<section class="block">${img}<h2>${heading}</h2>${sub}${bodyHtml}</section>`;
    })
    .join('\n');

  const postsHtml = site.posts
    .filter((p) => p.status === 'published')
    .slice(0, 12)
    .map((p) => {
      const safePostImg = sanitizeMediaImageUrl(p.imageUrl);
      const cover = safePostImg
        ? `<img class="cover" src="${escapeXml(safePostImg)}" alt="${escapeXml(p.title)}" loading="lazy" />`
        : '';
      return `<article class="item">${cover}<h3><a href="/post/${encodeURIComponent(
        p.slug
      )}">${escapeXml(p.title)}</a></h3><p>${escapeXml(p.excerpt)}</p><time>${escapeXml(
        (p.publishedAt ?? p.updatedAt).slice(0, 10)
      )}</time></article>`;
    })
    .join('\n');

  const productsHtml = site.products
    .filter((p) => p.status === 'active')
    .slice(0, 12)
    .map((p) => {
      const safeProdImg = sanitizeMediaImageUrl(p.imageUrl);
      const cover = safeProdImg
        ? `<img class="cover" src="${escapeXml(safeProdImg)}" alt="${escapeXml(p.name)}" loading="lazy" />`
        : '';
      return `<article class="item">${cover}<h3>${escapeXml(p.name)}</h3><p>${escapeXml(
        p.summary
      )}</p><strong>Rp ${p.priceIdr.toLocaleString('id-ID')}</strong></article>`;
    })
    .join('\n');

  const activePostCover = activePost ? sanitizeMediaImageUrl(activePost.imageUrl) : null;
  const singlePostHtml = activePost
    ? `<article class="block"><p><a class="accent" href="/">← Kembali ke ${escapeXml(
        site.name
      )}</a></p>${
        activePostCover
          ? `<img class="cover" src="${escapeXml(activePostCover)}" alt="${escapeXml(
              activePost.title
            )}" />`
          : ''
      }<h1>${escapeXml(activePost.title)}</h1><p class="sub">${escapeXml(
        activePost.excerpt || ''
      )}</p><p class="meta">Oleh ${escapeXml(activePost.authorName)} · ${escapeXml(
        (activePost.publishedAt ?? activePost.updatedAt).slice(0, 10)
      )}</p><div class="article-body">${renderSafeMarkdownToHtml(activePost.content)}</div></article>`
    : '';

  const showHeader = site.advancedDesign?.showSiteHeader !== false;
  const showFooter = site.advancedDesign?.showSiteFooter !== false;

  return `<!doctype html>
<html lang="id" prefix="og: https://ogp.me/ns#">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
${socialHeadTags}
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;margin:0;background:#FAFAFA;color:#0F172A;line-height:1.65}
    main{max-width:960px;margin:0 auto;padding:48px 20px}
    header{border-bottom:1px solid #E2E8F0;padding:16px 20px;background:#FFF}
    .brand{max-width:960px;margin:0 auto;display:flex;justify-content:space-between;align-items:center;font-weight:600;gap:12px}
    .accent{color:${accent};text-decoration:none}
    .block{margin:0 0 36px;padding:24px;background:#FFF;border:1px solid #E2E8F0;border-radius:12px}
    .cover{width:100%;max-height:360px;object-fit:cover;border-radius:10px;margin-bottom:16px}
    .item{padding:16px 0;border-top:1px solid #E2E8F0}
    .item h3 a{color:#0F172A;text-decoration:none}
    .item h3 a:hover{color:${accent}}
    .meta{font-size:13px;color:#64748B;margin-bottom:16px}
    .article-body{font-size:16px;color:#1E293B}
    footer{max-width:960px;margin:32px auto;padding:20px;font-size:13px;color:#64748B;border-top:1px solid #E2E8F0}
  </style>
</head>
<body>
  ${
    showHeader
      ? `<header><div class="brand"><span>${escapeXml(
          site.name
        )}</span><a class="accent" href="https://${host}/">${host}</a></div></header>`
      : ''
  }
  <main>
    ${
      singlePostHtml ||
      `${sectionsHtml}${postsHtml ? `<section class="block"><h2>Publikasi</h2>${postsHtml}</section>` : ''}${
        productsHtml ? `<section class="block"><h2>Katalog Produk</h2>${productsHtml}</section>` : ''
      }`
    }
  </main>
  ${
    showFooter
      ? `<footer>Diterbitkan melalui ekosistem vz.gay · PT Galeri Langkah Bahagia Yuwana (galbay) · Sponsor JajanServer</footer>`
      : ''
  }
</body>
</html>`;
}

function resolveSiblingEngineBinding(
  targetService: ServiceType,
  env: TenantEngineEnv
): EngineFetcherLike | null {
  if (targetService === 'blog') return env.VZ_BUILDER_ENGINE_BLOG ?? null;
  if (targetService === 'business') return env.VZ_BUILDER_ENGINE_BUSINESS ?? null;
  return env.VZ_BUILDER_ENGINE_STUDIO ?? null;
}

export function createTenantEngineWorker(
  profile: TenantEngineProfile,
  options: { edgeCacheOverride?: EdgeCacheLike | null } = {}
) {
  return {
    async fetch(
      request: Request,
      env: TenantEngineEnv,
      ctx: EngineExecutionContextLike
    ): Promise<Response> {
      const url = new URL(request.url);

      // 0. Internal Service-to-Service RPC routes (strictly authenticated with constant-time secret)
      if (url.pathname.startsWith('/internal/')) {
        const expectedSecret = (env.INTERNAL_RPC_SECRET || '').trim();
        const providedSecret = (request.headers.get('X-VZ-Internal-Secret') || '').trim();
        if (!expectedSecret || !constantTimeSecretMatch(expectedSecret, providedSecret)) {
          return Response.json(
            { ok: false, error: 'Unauthorized internal engine request.' },
            { status: 401, headers: buildNonPublicSecurityHeaders() }
          );
        }

        if (url.pathname === '/internal/v1/health' && request.method === 'GET') {
          return Response.json(
            {
              ok: true,
              engine: profile.workerName,
              service: profile.service,
              cacheTtlSeconds: Number(env.EDGE_CACHE_TTL_SECONDS) || profile.defaultCacheTtlSeconds,
            },
            { status: 200, headers: buildNonPublicSecurityHeaders() }
          );
        }

        if (url.pathname === '/internal/v1/cache/purge' && request.method === 'POST') {
          const body = (await request.json().catch(() => null)) as RemoteEnginePurgePayload | null;
          if (!body || typeof body.hostname !== 'string' || !body.hostname.trim()) {
            return Response.json(
              { ok: false, error: 'hostname is required for cache purge.' },
              { status: 400, headers: buildNonPublicSecurityHeaders() }
            );
          }

          const cache =
            options.edgeCacheOverride !== undefined
              ? options.edgeCacheOverride
              : getDefaultEdgeCache();

          const result = await purgeTenantEdgeCache(
            {
              hostname: body.hostname.trim().toLowerCase(),
              customDomains: body.customDomains ?? [],
              pages: body.pages ?? [],
              posts: body.posts ?? [],
            },
            {
              previousHostname: body.previousHostname ?? null,
              extraHostnames: body.extraHostnames ?? [],
              cache,
            }
          );

          return Response.json(
            {
              ok: true,
              engine: profile.workerName,
              ...result,
            },
            { status: 200, headers: buildNonPublicSecurityHeaders() }
          );
        }

        return Response.json(
          { ok: false, error: 'Internal route not found.' },
          { status: 404, headers: buildNonPublicSecurityHeaders() }
        );
      }

      const effectiveHost = resolveEffectiveHostname(request, url);

      // 1. Canonical Apex & Portal Alias 301 Redirects (kaca.blog -> go-blog.vz.gay,
      //    orgz.top / kopi.pw -> builder.vz.gay, jajanan.online -> business.vz.gay, etc.)
      const apexRedirect = resolveApexOrAliasRedirect(effectiveHost, url.pathname, url.search);
      if (apexRedirect) {
        return new Response(null, {
          status: 301,
          headers: {
            Location: apexRedirect.location,
            'Cache-Control': 'public, max-age=3600',
            'X-VZ-Engine': profile.workerName,
            'X-VZ-Redirect-Source': 'apex-alias-guard',
          },
        });
      }

      // 2. Preserve protected Cloudflare Pages subdomains (`demo.jajanan.online`, `lovelogicai.kopi.pw`)
      //    as defense-in-depth even if traffic bypasses `vz-wildcard-proxy`
      const protectedPagesOrigin =
        profile.protectedPagesHosts?.[effectiveHost] ??
        (profile.enableDemoJajananProxy && effectiveHost === DEMO_JAJANAN_HOST
          ? DEMO_JAJANAN_PAGES_ORIGIN
          : undefined);
      if (protectedPagesOrigin) {
        return proxyProtectedPagesHost(request, url, effectiveHost, protectedPagesOrigin);
      }

      const resolved = resolveIncomingHost(effectiveHost);
      let customDomainMappedHostname: string | null = null;
      let customDomainService: ServiceType | null = null;

      if (
        resolved.kind !== 'tenant' &&
        effectiveHost !== 'builder.vz.gay' &&
        effectiveHost !== 'business.vz.gay' &&
        effectiveHost !== 'go-blog.vz.gay' &&
        !effectiveHost.endsWith('.workers.dev') &&
        env.TENANT_ROUTING_KV
      ) {
        const mapped = (await env.TENANT_ROUTING_KV.get(
          `custom_domain:${effectiveHost}`,
          'text'
        )) as string | null;
        if (mapped && mapped.trim().length > 0) {
          customDomainMappedHostname = mapped.trim().toLowerCase();
          const storedSvc = (await env.TENANT_ROUTING_KV.get(
            `custom_domain_service:${effectiveHost}`,
            'text'
          )) as string | null;
          if (storedSvc === 'builder' || storedSvc === 'blog' || storedSvc === 'business') {
            customDomainService = storedSvc;
          }
        }
      }

      const tenantHostname =
        resolved.kind === 'tenant' ? resolved.hostname : customDomainMappedHostname;

      if (!tenantHostname) {
        return new Response(
          `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow"><title>Host Tidak Ditemukan · VZ Builder</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#0f172a;padding:24px"><main style="max-width:420px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;text-align:center"><h1 style="font-size:20px;margin:0 0 8px">Domain Belum Terdaftar</h1><p style="font-size:13px;color:#475569;margin:0 0 18px">Domain ini belum terhubung ke situs aktif di ekosistem VZ Builder.</p><a href="https://builder.vz.gay" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#2563eb;color:#fff;font-size:12px;font-weight:600;text-decoration:none">Buka VZ Builder</a></main></body></html>`,
          {
            status: 404,
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-VZ-Engine': profile.workerName,
              'X-VZ-Tenant-Status': 'unclaimed',
              'X-Robots-Tag': NON_PUBLIC_ROBOTS_HEADER,
            },
          }
        );
      }

      // 3. Cross-Engine Safety Net: if a Custom Domain (or misrouted host) belongs to a sibling
      //    Engine service and the sibling Service Binding is attached, forward once seamlessly.
      const ownerService = resolveEngineServiceForHostname(tenantHostname, customDomainService);
      if (
        ownerService !== profile.service &&
        request.headers.get('X-VZ-Engine-Hop') !== '1'
      ) {
        const siblingEngine = resolveSiblingEngineBinding(ownerService, env);
        if (siblingEngine) {
          const hopHeaders = new Headers(request.headers);
          hopHeaders.set('X-Original-Host', effectiveHost);
          hopHeaders.set('X-Proxy-Origin', profile.workerName);
          hopHeaders.set('X-VZ-Engine-Hop', '1');
          return siblingEngine.fetch(
            new Request(request.url, {
              method: request.method,
              headers: hopHeaders,
              body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
              redirect: 'manual',
            })
          );
        }
      }

      // 4. Per-Engine Ephemeral Edge Cache (`caches.default`, ZERO R2/KV/D1 usage on HIT)
      const ttlSeconds = Math.max(
        5,
        Math.min(
          3600,
          Number(env.EDGE_CACHE_TTL_SECONDS) || profile.defaultCacheTtlSeconds
        )
      );
      const isReadMethod = request.method === 'GET' || request.method === 'HEAD';
      const edgeCache = isReadMethod
        ? options.edgeCacheOverride !== undefined
          ? options.edgeCacheOverride
          : getDefaultEdgeCache()
        : null;
      const canonicalCacheUrl = isReadMethod
        ? buildCanonicalTenantCacheUrl(effectiveHost, url)
        : null;
      const cacheKeyRequest = canonicalCacheUrl
        ? new Request(canonicalCacheUrl, { method: 'GET' })
        : null;

      if (edgeCache && cacheKeyRequest) {
        try {
          const cachedResponse = await edgeCache.match(cacheKeyRequest);
          if (cachedResponse) {
            const hitHeaders = new Headers(cachedResponse.headers);
            hitHeaders.set('X-VZ-Edge-Cache', 'HIT');
            hitHeaders.set('X-VZ-Engine', profile.workerName);
            return new Response(request.method === 'HEAD' ? null : cachedResponse.body, {
              status: cachedResponse.status,
              statusText: cachedResponse.statusText,
              headers: hitHeaders,
            });
          }
        } catch {
          // Non-fatal: fall through to origin render
        }
      }

      const finalizePublicResponse = (originResponse: Response): Response => {
        const taggedHeaders = new Headers(originResponse.headers);
        taggedHeaders.set('X-VZ-Engine', profile.workerName);
        const taggedRes = new Response(originResponse.body, {
          status: originResponse.status,
          statusText: originResponse.statusText,
          headers: taggedHeaders,
        });

        if (
          edgeCache &&
          cacheKeyRequest &&
          isTenantResponseEligibleForEdgeCache(url.pathname, taggedRes)
        ) {
          const { cacheEntry, clientResponse } = prepareTenantEdgeCacheResponses(
            taggedRes,
            ttlSeconds
          );
          ctx.waitUntil(edgeCache.put(cacheKeyRequest, cacheEntry).catch(() => {}));
          if (request.method === 'HEAD') {
            return new Response(null, {
              status: clientResponse.status,
              statusText: clientResponse.statusText,
              headers: clientResponse.headers,
            });
          }
          return clientResponse;
        }
        return taggedRes;
      };

      // 5. Fast-path /robots.txt (zero D1/Next.js overhead)
      if (url.pathname === '/robots.txt') {
        return new Response(
          `User-agent: *\nAllow: /\nDisallow: /api/media/\nDisallow: /preview/\nDisallow: /edit/\nDisallow: /internal/\nSitemap: https://${effectiveHost}/sitemap.xml\n`,
          {
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'public, max-age=300',
              'X-VZ-Engine': profile.workerName,
            },
          }
        );
      }

      // 6. Favicon via VZ_BUILDER Service Binding (cached at Edge per Engine TTL)
      if (url.pathname === '/favicon.ico' && env.VZ_BUILDER) {
        const iconUrl = new URL(request.url);
        iconUrl.hostname = 'builder.vz.gay';
        iconUrl.pathname = '/api/site-icon';
        iconUrl.search = `?host=${encodeURIComponent(tenantHostname)}&size=64`;
        const iconHeaders = new Headers(request.headers);
        iconHeaders.set('Host', 'builder.vz.gay');
        const iconRes = await env.VZ_BUILDER.fetch(
          new Request(iconUrl.toString(), {
            method: 'GET',
            headers: iconHeaders,
            redirect: 'manual',
          })
        );
        return finalizePublicResponse(iconRes);
      }

      // 7. Static assets & API pass-through to VZ_BUILDER (Next.js static chunks, /api/media/*, /api/og)
      if (
        url.pathname.startsWith('/_next/') ||
        url.pathname.startsWith('/api/') ||
        url.pathname.startsWith('/preview/') ||
        url.pathname.startsWith('/assets/') ||
        url.pathname.startsWith('/brand/')
      ) {
        if (!env.VZ_BUILDER) {
          return new Response('Upstream Control Plane unavailable', {
            status: 503,
            headers: buildNonPublicSecurityHeaders(),
          });
        }
        const passUrl = new URL(request.url);
        passUrl.hostname = 'builder.vz.gay';
        const passHeaders = new Headers(request.headers);
        passHeaders.set('Host', 'builder.vz.gay');
        passHeaders.set('X-VZ-Tenant-Host', tenantHostname);
        passHeaders.set('X-Proxy-Origin', profile.workerName);
        // CRITICAL: `redirect: 'manual'` ensures 302 R2 CDN redirects from `/api/media/*`
        // are returned directly to the browser instead of being auto-followed back into `VZ_BUILDER`.
        return env.VZ_BUILDER.fetch(
          new Request(passUrl.toString(), {
            method: request.method,
            headers: passHeaders,
            body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
            redirect: 'manual',
          })
        );
      }

      const postSlugMatch = /^\/post\/([^/]+)\/?$/.exec(url.pathname);
      const requestedPostSlug = postSlugMatch ? decodeURIComponent(postSlugMatch[1]) : undefined;
      const cleanTenantPath = url.pathname.replace(/^\/+|\/+$/g, '');
      const requestedPageSlug =
        !requestedPostSlug &&
        cleanTenantPath.length > 0 &&
        cleanTenantPath !== 'rss.xml' &&
        cleanTenantPath !== 'sitemap.xml' &&
        cleanTenantPath !== 'robots.txt' &&
        cleanTenantPath !== 'favicon.ico'
          ? decodeURIComponent(cleanTenantPath)
          : undefined;

      // 8. Resolve tenant from specialist D1 shard / Master fallback / KV
      const edgeSite = await resolveTenantFromEdge(tenantHostname, env);
      if (edgeSite) {
        if (url.pathname === '/rss.xml') {
          return finalizePublicResponse(
            new Response(buildTenantRssXml(edgeSite), {
              headers: {
                'Content-Type': 'application/rss+xml; charset=utf-8',
                'X-VZ-Tenant-Status': 'active',
              },
            })
          );
        }
        if (url.pathname === '/sitemap.xml') {
          return finalizePublicResponse(
            new Response(buildTenantSitemapXml(edgeSite), {
              headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'X-VZ-Tenant-Status': 'active',
              },
            })
          );
        }
      } else {
        // Anti-takeover guard: serve authoritative HTTP 423 Locked (never cached) for Private Draft or Recycle Bin sites
        const claimStatus = await resolveTenantClaimStatusFromEdge(tenantHostname, env);
        if (claimStatus) {
          return buildClaimedPrivateDraftResponse(tenantHostname, claimStatus, profile.workerName);
        }
      }

      // 9. Hybrid SSR via VZ_BUILDER Service Binding (100% React <TenantSiteRenderer /> UI/UX parity!)
      //    Cached in `caches.default` on 200 OK `active` so Control Plane only runs on cache miss.
      if (env.VZ_BUILDER) {
        const rewrittenUrl = new URL(request.url);
        rewrittenUrl.hostname = 'builder.vz.gay';
        if (url.pathname === '/rss.xml') {
          rewrittenUrl.pathname = `/api/tenant/${encodeURIComponent(tenantHostname)}`;
          rewrittenUrl.search = '?format=rss';
        } else if (url.pathname === '/sitemap.xml') {
          rewrittenUrl.pathname = `/api/tenant/${encodeURIComponent(tenantHostname)}`;
          rewrittenUrl.search = '?format=sitemap';
        } else {
          rewrittenUrl.pathname = `/preview/${encodeURIComponent(tenantHostname)}`;
          if (requestedPostSlug) {
            rewrittenUrl.search = `?post=${encodeURIComponent(requestedPostSlug)}`;
          } else if (requestedPageSlug) {
            rewrittenUrl.search = `?page=${encodeURIComponent(requestedPageSlug)}`;
          }
        }

        const safeHeaders = new Headers(request.headers);
        safeHeaders.set('Host', 'builder.vz.gay');
        safeHeaders.set('X-VZ-Tenant-Host', tenantHostname);
        safeHeaders.set('X-Proxy-Origin', profile.workerName);

        try {
          const ssrResponse = await env.VZ_BUILDER.fetch(
            new Request(rewrittenUrl.toString(), {
              method: request.method,
              headers: safeHeaders,
              body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
              redirect: 'manual',
            })
          );

          if (ssrResponse.status < 500 || !edgeSite) {
            const responseHeaders = new Headers(ssrResponse.headers);
            const isUnclaimed =
              !edgeSite &&
              (ssrResponse.status === 404 ||
                responseHeaders.get('x-vz-tenant-status')?.toLowerCase() === 'unclaimed');

            if (isUnclaimed) {
              responseHeaders.set('X-VZ-Tenant-Status', 'unclaimed');
              responseHeaders.set('X-VZ-Engine', profile.workerName);
              responseHeaders.set('X-Robots-Tag', NON_PUBLIC_ROBOTS_HEADER);
              responseHeaders.set('Cache-Control', 'no-store');
              return new Response(ssrResponse.body, {
                status: 404,
                statusText: 'Not Found',
                headers: responseHeaders,
              });
            }

            if (edgeSite && ssrResponse.status >= 200 && ssrResponse.status < 300) {
              responseHeaders.delete('x-robots-tag');
              responseHeaders.set('X-VZ-Tenant-Status', 'active');
              responseHeaders.set('X-VZ-Render-Mode', 'hybrid-opennext');
              responseHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
              return finalizePublicResponse(
                new Response(ssrResponse.body, {
                  status: ssrResponse.status,
                  statusText: ssrResponse.statusText,
                  headers: responseHeaders,
                })
              );
            }

            return finalizePublicResponse(ssrResponse);
          }
        } catch {
          // Fall through to resilient native Edge HTML fallback below
        }
      }

      // 10. Resilient Edge HTML Fallback when Control Plane is busy/unreachable
      if (edgeSite) {
        return finalizePublicResponse(
          new Response(renderResilientFallbackHtml(edgeSite, requestedPostSlug), {
            headers: {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'public, max-age=0, must-revalidate',
              'X-VZ-Service': edgeSite.service,
              'X-VZ-Render-Mode': 'edge-fallback',
              'X-VZ-Tenant-Status': 'active',
            },
          })
        );
      }

      const safeHostText = escapeXml(tenantHostname);
      return new Response(
        `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex, nofollow"><meta name="vz-tenant-status" content="unclaimed"><title>${safeHostText} — Subdomain Tidak Ditemukan · VZ Builder</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#0f172a;padding:24px"><main data-vz-tenant-status="unclaimed" style="max-width:420px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px;text-align:center"><p style="font-family:monospace;font-size:12px;color:#2563eb;margin:0 0 12px">${safeHostText}</p><h1 style="font-size:20px;margin:0 0 8px">Subdomain Belum Terdaftar</h1><p style="font-size:13px;color:#475569;margin:0 0 18px">Subdomain ini tersedia untuk diklaim melalui VZ Builder (builder.vz.gay).</p><a href="https://builder.vz.gay" style="display:inline-block;padding:10px 16px;border-radius:8px;background:#2563eb;color:#fff;font-size:12px;font-weight:600;text-decoration:none">Kembali ke VZ Builder</a></main></body></html>`,
        {
          status: 404,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-VZ-Tenant-Status': 'unclaimed',
            'X-VZ-Engine': profile.workerName,
            'X-Robots-Tag': NON_PUBLIC_ROBOTS_HEADER,
          },
        }
      );
    },
  };
}
