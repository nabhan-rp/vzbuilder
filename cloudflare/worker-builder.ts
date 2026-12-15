/**
 * Unified 3-in-1 Cloudflare Worker for vz.gay Web Builder Ecosystem (OpenNext + Edge Wildcard + Cron):
 * - Direct portal routes: builder.vz.gay/*, business.vz.gay/*, go-blog.vz.gay/* -> Full Next.js 15 UI via OpenNext
 * - Direct marketplace wildcard: *.jajanan.online/* (with demo.jajanan.online transparently proxied to jajananonline.pages.dev)
 * - Shared wildcards (*.kaca.blog/*, *.kopi.pw/*, *.orgz.top/*): received via Cloudflare Service Binding (`VZ_BUILDER`)
 *   from `vz-wildcard-proxy` (and optionally `wiyataxlms`), using `X-Original-Host` / `X-Forwarded-Host` headers.
 * - Scheduled Cron Triggers (every 5 min) for automated blog/site/marketplace auto-posting.
 */

import { DurableObject } from 'cloudflare:workers';
import openNextWorker from '../.open-next/worker.js';
import {
  buildR2PrivateMediaKey,
  buildR2PublicMediaKey,
  ensureMediaShardSchema,
  ensureSiteShardSchema,
  extractMultiD1Bindings,
  getAllUniqueSiteDbs,
  getBlogAutopostDbs,
  getCandidateDbsForHostname,
  getMediaDbPair,
  hasAnyBoundD1,
  type D1DatabaseLike,
} from '../lib/d1Router';
import {
  buildTenantRssXml,
  buildTenantSitemapXml,
  escapeXml,
  resolveApexOrAliasRedirect,
  resolveEngineServiceForHostname,
  resolveIncomingHost,
  sanitizeMediaImageUrl,
} from '../lib/domainRules';
import {
  buildCanonicalTenantCacheUrl,
  dispatchRemoteEngineCachePurge,
  getDefaultEdgeCache,
  isTenantResponseEligibleForEdgeCache,
  prepareTenantEdgeCacheResponses,
  purgeTenantEdgeCache,
  TENANT_EDGE_CACHE_TTL_SECONDS,
} from '../lib/edgeCache';
import { NON_PUBLIC_ROBOTS_HEADER } from '../lib/mediaDeliverySecurity';
import { renderSafeMarkdownToHtml } from '../lib/safeMarkdown';
import {
  buildTenantSeoMetadata,
  renderSocialMetaHeadTags,
} from '../lib/seoEngine';
import { cleanupSiteCloudflareCustomHostnames } from '../lib/customDomains';
import type { SiteProject } from '../lib/types';

type D1Database = D1DatabaseLike;

interface KVNamespace {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string; limit?: number }): Promise<{ keys: Array<{ name: string }> }>;
}

interface R2Bucket {
  get(key: string): Promise<{ body: ReadableStream; writeHttpMetadata(headers: Headers): void } | null>;
  delete(key: string): Promise<void>;
}

interface FetcherLike {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown;
  get(id: unknown): FetcherLike;
}

interface WorkerEnv {
  ASSETS?: FetcherLike;
  WORKER_SELF_REFERENCE?: FetcherLike;
  /** Master Registry & legacy fallback (`vzbuilder-db`) */
  BUILDER_DB?: D1Database;
  /** Specialist D1 shard: VZ Web Builder Personal (`vzbuilder-studio-db`) */
  BUILDER_STUDIO_DB?: D1Database;
  /** Specialist D1 shard: VZ Go-Blog & Auto-Post (`vzbuilder-blog-db`) */
  BUILDER_BLOG_DB?: D1Database;
  /** Specialist D1 shard: VZ Business Marketplace (`vzbuilder-business-db`) */
  BUILDER_BUSINESS_DB?: D1Database;
  /** Specialist D1 shard: Media Library & Folders (`vzbuilder-media-db`) */
  BUILDER_MEDIA_DB?: D1Database;
  /** Specialist D1 shard: Moderation, Audit & Legal Consent (`vzbuilder-moderation-db`) */
  BUILDER_MODERATION_DB?: D1Database;
  TENANT_ROUTING_KV?: KVNamespace;
  BUILDER_MEDIA_R2?: R2Bucket;
  /** Optional public R2 Custom Domain CDN base URL (https://...) */
  R2_PUBLIC_CDN_BASE_URL?: string;
  COLLAB_ROOM_DO?: DurableObjectNamespaceLike;
  /** Service Binding to Akun VZ OIDC Worker (`vzaccounts`) for zero-latency JWKS & token verification */
  VZACCOUNTS?: FetcherLike;
  /** Optional Service Bindings to the 3 dedicated Public Engine Workers + Media Gateway (5-Worker mode) */
  VZ_BUILDER_ENGINE_STUDIO?: FetcherLike;
  VZ_BUILDER_ENGINE_BLOG?: FetcherLike;
  VZ_BUILDER_ENGINE_BUSINESS?: FetcherLike;
  VZBUILDER_MEDIA?: FetcherLike;
  /** Optional Phase 3 Service Binding to NurDB (`vznurdb`) internal API */
  VZNURDB?: FetcherLike;
  VZ_ACCOUNTS_URL?: string;
  VZ_OIDC_CLIENT_ID?: string;
  VZ_OIDC_CLIENT_SECRET?: string;
  INTERNAL_RPC_SECRET?: string;
  AUTH0_DOMAIN?: string;
  AUTH0_CLIENT_ID?: string;
  AUTOPOST_WEBHOOK_SECRET?: string;
  BREVO_API_KEY?: string;
  BREVO_SENDER_EMAIL?: string;
  BREVO_SENDER_NAME?: string;
  BREVO_MODERATION_RECIPIENTS?: string;
  ABUSE_OWNER_EMAIL?: string;
  VZ_ECOSYSTEM_API_KEY?: string;
  CF_SAAS_API_TOKEN?: string;
  CF_ZONE_ID_VZ_GAY?: string;
  CF_ZONE_ID_JAJANSERVER_WEB_ID?: string;
}

interface ScheduledEventLike {
  scheduledTime: number;
  cron: string;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

const PROTECTED_PAGES_HOSTS: Readonly<Record<string, string>> = {
  'demo.jajanan.online': 'jajananonline.pages.dev',
  'lovelogicai.kopi.pw': 'lovelogicai.pages.dev',
};
const TRUSTED_PROXY_ORIGINS = new Set(['vz-wildcard-proxy', 'wiyataxlms']);
const ENGINE_WORKER_ORIGINS = new Set([
  'vzbuilder-engine-studio',
  'vzbuilder-engine-blog',
  'vzbuilder-engine-business',
]);

/**
 * Safely determines the effective hostname for routing.
 * Honors `X-Original-Host` / `X-Forwarded-Host` when forwarded from trusted
 * ecosystem Workers (`vz-wildcard-proxy` or `wiyataxlms`) via Service Binding,
 * while validating that the forwarded host belongs to a recognized ecosystem
 * domain to prevent host-header spoofing.
 */
function resolveEffectiveHostname(request: Request, url: URL): string {
  const directHost = url.hostname.toLowerCase();
  const proxyOrigin = request.headers.get('X-Proxy-Origin');
  const forwardedRaw =
    request.headers.get('X-Original-Host') ?? request.headers.get('X-Forwarded-Host');

  // If the incoming URL itself already carries a recognized tenant host (normal Service Binding behavior),
  // prefer it unless a trusted proxy explicitly forwards a different recognized ecosystem host.
  const directCheck = resolveIncomingHost(directHost);
  if (forwardedRaw) {
    const candidate = forwardedRaw.split(',')[0].trim().toLowerCase().split(':')[0];
    const isTrustedProxy = Boolean(proxyOrigin && TRUSTED_PROXY_ORIGINS.has(proxyOrigin));
    const isInternalHop =
      directHost.endsWith('.workers.dev') ||
      directHost === 'builder.vz.gay' ||
      directCheck.kind === 'tenant';

    if (candidate && /^[a-z0-9.-]+$/.test(candidate) && (isTrustedProxy || isInternalHop)) {
      const check = resolveIncomingHost(candidate);
      if (
        check.kind === 'tenant' ||
        candidate === 'builder.vz.gay' ||
        candidate === 'business.vz.gay' ||
        candidate === 'go-blog.vz.gay'
      ) {
        return candidate;
      }
    }
  }

  return directHost;
}

/**
 * Preserves protected Cloudflare Pages subdomains (`demo.jajanan.online` -> `jajananonline.pages.dev`,
 * `lovelogicai.kopi.pw` -> `lovelogicai.pages.dev`) even if traffic hits `vzbuilder` directly.
 */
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

function renderTenantHtml(site: SiteProject, postSlug?: string): string {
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
      const bodyHtml = block.body ? `<div class="article-body">${renderSafeMarkdownToHtml(block.body)}</div>` : '';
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
    ? `<article class="block">
        <p><a class="accent" href="/">← Kembali ke ${escapeXml(site.name)}</a></p>
        ${
          activePostCover
            ? `<img class="cover" src="${escapeXml(activePostCover)}" alt="${escapeXml(
                activePost.title
              )}" />`
            : ''
        }
        <h1>${escapeXml(activePost.title)}</h1>
        <p class="sub">${escapeXml(activePost.excerpt || '')}</p>
        <p class="meta">Oleh ${escapeXml(activePost.authorName)} · ${escapeXml(
          (activePost.publishedAt ?? activePost.updatedAt).slice(0, 10)
        )}</p>
        <div class="article-body">${renderSafeMarkdownToHtml(activePost.content)}</div>
      </article>`
    : '';

  const showHeader = site.advancedDesign?.showSiteHeader !== false;
  const showFooter = site.advancedDesign?.showSiteFooter !== false;
  const isPureCodeFullPage =
    !singlePostHtml &&
    Boolean(site.customCode?.enabled && site.customCode?.fullPageMode);

  const fullPageSandboxSrcDoc = isPureCodeFullPage
    ? `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;padding:0;min-height:100vh;font-family:system-ui,-apple-system,sans-serif}${site.customCode?.css || ''}</style></head><body>${site.customCode?.html || ''}${site.customCode?.js ? `<script>${site.customCode.js.replace(/<\/script>/gi, '<\\/script>')}<\/script>` : ''}</body></html>`
    : '';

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
    .brand-left{display:flex;align-items:center;gap:10px}
    .brand-icon{width:28px;height:28px;border-radius:7px;object-fit:cover}
    .accent{color:${accent};text-decoration:none}
    .block{margin:0 0 36px;padding:24px;background:#FFF;border:1px solid #E2E8F0;border-radius:12px}
    .cover{width:100%;max-height:360px;object-fit:cover;border-radius:10px;margin-bottom:16px}
    .item{padding:16px 0;border-top:1px solid #E2E8F0}
    .item h3 a{color:#0F172A;text-decoration:none}
    .item h3 a:hover{color:${accent}}
    .meta{font-size:13px;color:#64748B;margin-bottom:16px}
    .article-body{font-size:16px;color:#1E293B}
    footer{max-width:960px;margin:32px auto;padding:20px;font-size:13px;color:#64748B;border-top:1px solid #E2E8F0}
    .diy-frame{display:block;width:100%;min-height:100vh;border:0;background:#FFF}
  </style>
</head>
<body>
  ${
    showHeader
      ? `<header>
    <div class="brand">
      <div class="brand-left">
        <img class="brand-icon" src="${escapeXml(seo.favicon.url)}" alt="${escapeXml(site.name)}" />
        <span>${escapeXml(site.name)}</span>
      </div>
      <a class="accent" href="https://${host}/">${host}</a>
    </div>
  </header>`
      : ''
  }
  ${
    isPureCodeFullPage
      ? `<iframe class="diy-frame" title="DIY Canvas ${escapeXml(site.name)}" sandbox="allow-scripts" srcdoc="${escapeXml(fullPageSandboxSrcDoc)}"></iframe>`
      : `<main>
    ${
      singlePostHtml ||
      `${sectionsHtml}
      ${postsHtml ? `<section class="block"><h2>Publikasi</h2>${postsHtml}</section>` : ''}
      ${productsHtml ? `<section class="block"><h2>Katalog Produk</h2>${productsHtml}</section>` : ''}`
    }
  </main>`
  }
  ${
    showFooter
      ? `<footer>Diterbitkan melalui ekosistem vz.gay · PT Galeri Langkah Bahagia Yuwana (galbay) · Sponsor JajanServer</footer>`
      : ''
  }
</body>
</html>`;
}

function siteUpdatedMs(site: SiteProject | null): number {
  if (!site) return 0;
  const ts = Date.parse(site.updatedAt || site.publishedAt || site.createdAt || '1970-01-01');
  return Number.isFinite(ts) ? ts : 0;
}

async function readTenantFromSingleD1(
  db: D1Database,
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
      // Fall through to structured column assembly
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
      .catch(() =>
        db
          .prepare(
            'SELECT id, slug, title, excerpt, content, author_name, tags_json, status, source, published_at, scheduled_at, updated_at FROM blog_posts WHERE site_id = ? AND status = ? ORDER BY published_at DESC LIMIT 30'
          )
          .bind(siteId, 'published')
          .all<Record<string, unknown>>()
          .catch(() => ({ results: [] }))
      ),
    db
      .prepare(
        'SELECT id, sku, name, category, price_idr, stock, summary, image_url, short_url, checkout_url, qris_note, status, featured, published_at FROM marketplace_products WHERE site_id = ? AND status = ? ORDER BY published_at DESC LIMIT 30'
      )
      .bind(siteId, 'active')
      .all<Record<string, unknown>>()
      .catch(() =>
        db
          .prepare(
            'SELECT id, sku, name, category, price_idr, stock, summary, checkout_url, qris_note, status, featured, published_at FROM marketplace_products WHERE site_id = ? AND status = ? ORDER BY published_at DESC LIMIT 30'
          )
          .bind(siteId, 'active')
          .all<Record<string, unknown>>()
          .catch(() => ({ results: [] }))
      ),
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
  env: WorkerEnv
): Promise<SiteProject | null> {
  const d1 = extractMultiD1Bindings(env as unknown as Record<string, unknown>);
  const candidateDbs = getCandidateDbsForHostname(d1, hostname);

  let d1Site: SiteProject | null = null;
  for (const db of candidateDbs) {
    try {
      const candidate = await readTenantFromSingleD1(db, hostname);
      if (candidate) {
        if (!d1Site || siteUpdatedMs(candidate) > siteUpdatedMs(d1Site)) {
          d1Site = candidate;
        }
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
      // Ignore KV errors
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
  env: WorkerEnv
): Promise<'draft' | 'recycled' | null> {
  const d1 = extractMultiD1Bindings(env as unknown as Record<string, unknown>);
  const candidateDbs = getCandidateDbsForHostname(d1, hostname);

  for (const db of candidateDbs) {
    try {
      await ensureSiteShardSchema(db);
      let row: { status?: string | null; deleted_at?: string | null } | null = null;
      try {
        row = await db
          .prepare('SELECT status, deleted_at FROM sites WHERE hostname = ?')
          .bind(hostname)
          .first<{ status?: string | null; deleted_at?: string | null }>();
      } catch {
        row = await db
          .prepare('SELECT status FROM sites WHERE hostname = ?')
          .bind(hostname)
          .first<{ status?: string | null }>();
      }
      if (row) {
        if (row.deleted_at) return 'recycled';
        if (row.status !== 'published') return 'draft';
      }
    } catch {
      // Fall through to next shard / KV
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
      // Ignore KV errors
    }
  }

  return null;
}

function buildClaimedPrivateDraftResponse(
  tenantHostname: string,
  claimStatus: 'draft' | 'recycled'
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
        'X-Robots-Tag': NON_PUBLIC_ROBOTS_HEADER,
      },
    }
  );
}

const worker = {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: ExecutionContextLike
  ): Promise<Response> {
    const url = new URL(request.url);

    // 0. Fast-path Internal Service-to-Service RPC routes (e.g. `vzdashboard` calling
    //    `https://internal.vz.gay/internal/v1/user-summary` via Service Binding).
    //    Bypass tenant KV lookup and forward straight to OpenNext with canonical portal Host.
    if (url.pathname.startsWith('/internal/')) {
      const internalUrl = new URL(request.url);
      internalUrl.hostname = 'builder.vz.gay';
      const internalHeaders = new Headers(request.headers);
      internalHeaders.set('Host', 'builder.vz.gay');
      return openNextWorker.fetch(
        new Request(internalUrl.toString(), {
          method: request.method,
          headers: internalHeaders,
          body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
          redirect: 'manual',
        }),
        env,
        ctx
      );
    }

    const effectiveHost = resolveEffectiveHostname(request, url);

    // 0b. Canonical Apex & Portal Alias 301 Redirects (kaca.blog -> go-blog.vz.gay,
    //     orgz.top / kopi.pw -> builder.vz.gay, jajanan.online -> business.vz.gay, etc.)
    const apexRedirect = resolveApexOrAliasRedirect(effectiveHost, url.pathname, url.search);
    if (apexRedirect) {
      return new Response(null, {
        status: 301,
        headers: {
          Location: apexRedirect.location,
          'Cache-Control': 'public, max-age=3600',
          'X-VZ-Redirect-Source': 'vzbuilder-apex-guard',
        },
      });
    }

    // 1. Protect dedicated Cloudflare Pages subdomains (`demo.jajanan.online`, `lovelogicai.kopi.pw`)
    const protectedPagesOrigin = PROTECTED_PAGES_HOSTS[effectiveHost];
    if (protectedPagesOrigin) {
      return proxyProtectedPagesHost(request, url, effectiveHost, protectedPagesOrigin);
    }

    const resolved = resolveIncomingHost(effectiveHost);

    // 2. Wildcard Tenant Subdomains (*.jajanan.online direct, plus *.kaca.blog / *.kopi.pw / *.orgz.top via vz-wildcard-proxy Service Binding)
    //    AND verified Custom Domains / Custom Subdomains mapped in TENANT_ROUTING_KV (`custom_domain:<host>`)
    let customDomainMappedHostname: string | null = null;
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
      }
    }

    const tenantHostname =
      resolved.kind === 'tenant' ? resolved.hostname : customDomainMappedHostname;

    if (tenantHostname) {
      const isReadMethod = request.method === 'GET' || request.method === 'HEAD';
      const edgeCache = isReadMethod ? getDefaultEdgeCache() : null;
      const canonicalCacheUrl = isReadMethod
        ? buildCanonicalTenantCacheUrl(effectiveHost, url)
        : null;
      const cacheKeyRequest = canonicalCacheUrl
        ? new Request(canonicalCacheUrl, { method: 'GET' })
        : null;

      // 2a. Ephemeral Cloudflare Edge Cache (`caches.default`, 60s TTL, ZERO R2/KV/D1 usage on HIT)
      //     Anchored strictly to `effectiveHost` BEFORE any internal OpenNext rewrite.
      if (edgeCache && cacheKeyRequest) {
        try {
          const cachedResponse = await edgeCache.match(cacheKeyRequest);
          if (cachedResponse) {
            const hitHeaders = new Headers(cachedResponse.headers);
            hitHeaders.set('X-VZ-Edge-Cache', 'HIT');
            return new Response(request.method === 'HEAD' ? null : cachedResponse.body, {
              status: cachedResponse.status,
              statusText: cachedResponse.statusText,
              headers: hitHeaders,
            });
          }
        } catch {
          // Non-fatal: continue to origin render on cache error
        }
      }

      const finalizePublicTenantResponse = (originResponse: Response): Response => {
        if (
          edgeCache &&
          cacheKeyRequest &&
          isTenantResponseEligibleForEdgeCache(url.pathname, originResponse)
        ) {
          const { cacheEntry, clientResponse } = prepareTenantEdgeCacheResponses(
            originResponse,
            TENANT_EDGE_CACHE_TTL_SECONDS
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
        return originResponse;
      };

      // Serve bespoke per-site PNG icon on /favicon.ico for tenant subdomains (edge-cached 60s)
      if (url.pathname === '/favicon.ico') {
        const iconUrl = new URL(request.url);
        iconUrl.hostname = 'builder.vz.gay';
        iconUrl.pathname = '/api/site-icon';
        iconUrl.search = `?host=${encodeURIComponent(tenantHostname)}&size=64`;
        const iconHeaders = new Headers(request.headers);
        iconHeaders.set('Host', 'builder.vz.gay');
        const iconRes = await openNextWorker.fetch(
          new Request(iconUrl.toString(), {
            method: 'GET',
            headers: iconHeaders,
            redirect: 'manual',
          }),
          env,
          ctx
        );
        return finalizePublicTenantResponse(iconRes);
      }

      // Allow Next.js static assets, brand images, and API endpoints (/api/og, /api/site-icon, /api/media/*)
      // requested from tenant domains to pass directly to OpenNext with normalized Host header.
      if (
        url.pathname.startsWith('/_next/') ||
        url.pathname.startsWith('/api/') ||
        url.pathname.startsWith('/preview/') ||
        url.pathname.startsWith('/assets/') ||
        url.pathname.startsWith('/brand/')
      ) {
        const passUrl = new URL(request.url);
        passUrl.hostname = 'builder.vz.gay';
        const passHeaders = new Headers(request.headers);
        passHeaders.set('Host', 'builder.vz.gay');
        passHeaders.set('X-VZ-Tenant-Host', tenantHostname);
        return openNextWorker.fetch(
          new Request(passUrl.toString(), {
            method: request.method,
            headers: passHeaders,
            body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
            redirect: 'manual',
          }),
          env,
          ctx
        );
      }

      if (url.pathname === '/robots.txt') {
        return new Response(
          `User-agent: *\nAllow: /\nDisallow: /api/media/\nDisallow: /preview/\nDisallow: /edit/\nDisallow: /internal/\nSitemap: https://${effectiveHost}/sitemap.xml\n`,
          {
            headers: {
              'Content-Type': 'text/plain; charset=utf-8',
              'Cache-Control': 'public, max-age=300',
            },
          }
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

      // Fast-path edge feeds when D1 or KV bindings are attached in production
      const edgeSite = await resolveTenantFromEdge(tenantHostname, env);
      if (edgeSite) {
        if (url.pathname === '/rss.xml') {
          return finalizePublicTenantResponse(
            new Response(buildTenantRssXml(edgeSite), {
              headers: {
                'Content-Type': 'application/rss+xml; charset=utf-8',
                'X-VZ-Tenant-Status': 'active',
              },
            })
          );
        }
        if (url.pathname === '/sitemap.xml') {
          return finalizePublicTenantResponse(
            new Response(buildTenantSitemapXml(edgeSite), {
              headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'X-VZ-Tenant-Status': 'active',
              },
            })
          );
        }
      } else {
        // Anti-takeover guard: if the subdomain belongs to a Private Draft or 14-day Recycle Bin site,
        // serve an authoritative HTTP 423 Locked page with `X-VZ-Tenant-Status: claimed-draft` (never `unclaimed`).
        const claimStatus = await resolveTenantClaimStatusFromEdge(tenantHostname, env);
        if (claimStatus) {
          return buildClaimedPrivateDraftResponse(tenantHostname, claimStatus);
        }
      }

      // Unified 100% parity rendering: route tenant HTML pages (/, /$page, and /post/<slug>)
      // directly through OpenNext `/preview/<host>` so live subdomains render the
      // exact same multi-layout `<TenantSiteRenderer />` (Elementor, Nuxt Bento,
      // PHP 2-3 col, Koran Broadsheet, Docs Sidebar, Neo-Brutalist, Retro, Split)
      // plus full OpenGraph/Twitter/Favicon/JSON-LD metadata.
      // Normalize Host header to canonical builder.vz.gay so OpenNext never loops or triggers 522.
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
      const rewrittenReq = new Request(rewrittenUrl.toString(), {
        method: request.method,
        headers: safeHeaders,
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
        redirect: 'manual',
      });

      try {
        const ssrResponse = await openNextWorker.fetch(rewrittenReq, env, ctx);
        if (ssrResponse.status < 500 || !edgeSite) {
          const responseHeaders = new Headers(ssrResponse.headers);
          const isUnclaimed =
            !edgeSite &&
            (ssrResponse.status === 404 ||
              responseHeaders.get('x-vz-tenant-status')?.toLowerCase() === 'unclaimed');

          if (isUnclaimed) {
            responseHeaders.set('X-VZ-Tenant-Status', 'unclaimed');
            responseHeaders.set('X-Robots-Tag', NON_PUBLIC_ROBOTS_HEADER);
            responseHeaders.set('Cache-Control', 'no-store');
            return new Response(ssrResponse.body, {
              status: 404,
              statusText: 'Not Found',
              headers: responseHeaders,
            });
          }

          if (edgeSite && ssrResponse.status >= 200 && ssrResponse.status < 400) {
            responseHeaders.set('X-VZ-Tenant-Status', 'active');
            responseHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
            return finalizePublicTenantResponse(
              new Response(ssrResponse.body, {
                status: ssrResponse.status,
                statusText: ssrResponse.statusText,
                headers: responseHeaders,
              })
            );
          }

          return finalizePublicTenantResponse(ssrResponse);
        }
      } catch {
        // Fall through to resilient static edge HTML fallback below when edgeSite exists
      }

      if (edgeSite) {
        return finalizePublicTenantResponse(
          new Response(renderTenantHtml(edgeSite, requestedPostSlug), {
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
            'X-Robots-Tag': NON_PUBLIC_ROBOTS_HEADER,
          },
        }
      );
    }

    // 3. Real-Time Collaborative WebSocket Room via Durable Objects (`/api/collab/ws?siteId=...&shareToken=...`)
    //    Enforce presence of shareToken, Authorization header, or signed session cookie.
    if (url.pathname === '/api/collab/ws' && env.COLLAB_ROOM_DO) {
      const siteId = url.searchParams.get('siteId')?.trim() || '';
      const shareToken = url.searchParams.get('shareToken')?.trim() || '';
      const cookieHeader = request.headers.get('cookie') || '';
      const hostScope =
        (url.hostname || '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 48) || 'default_host';
      const hasAuth =
        Boolean(request.headers.get('authorization')) ||
        cookieHeader.includes(`__Host-${hostScope}__vz_session=`) ||
        cookieHeader.includes(`${hostScope}__vz_session=`) ||
        cookieHeader.includes('__Host-vz_builder_session=') ||
        cookieHeader.includes('vz_builder_session=');
      if (!siteId || (!shareToken && !hasAuth)) {
        return new Response(
          JSON.stringify({ error: 'Token kolaborasi atau autentikasi diperlukan untuk koneksi WebSocket.' }),
          {
            status: 401,
            headers: {
              'Content-Type': 'application/json',
              'X-Robots-Tag': 'noindex, nofollow, noarchive',
            },
          }
        );
      }
      const roomId = env.COLLAB_ROOM_DO.idFromName(`site:${siteId}`);
      const roomStub = env.COLLAB_ROOM_DO.get(roomId);
      return roomStub.fetch(request);
    }

    // 4. Canonical Portal Hosts (builder.vz.gay, business.vz.gay, go-blog.vz.gay) & workers.dev previews
    // Served directly by the full Next.js 15 OpenNext bundle
    const portalHeaders = new Headers(request.headers);
    portalHeaders.set('X-VZ-Portal-Host', resolved.host);
    const portalRequest = new Request(request, { headers: portalHeaders });
    const response = await openNextWorker.fetch(portalRequest, env, ctx);

    // Strictly enforce anti-SEO & anti-AI-crawler indexing on shared editor routes (`/edit/*`)
    // and direct portal preview routes (`/preview/*`), except when invoked internally via
    // Service Binding by one of the 3 Public Engine Workers to render a live public tenant site.
    const proxyOrigin = (request.headers.get('X-Proxy-Origin') || '').trim();
    const isInternalEngineSsr =
      url.pathname.startsWith('/preview/') &&
      ENGINE_WORKER_ORIGINS.has(proxyOrigin) &&
      Boolean((request.headers.get('X-VZ-Tenant-Host') || '').trim());

    if (
      !isInternalEngineSsr &&
      (url.pathname.startsWith('/edit/') || url.pathname.startsWith('/preview/'))
    ) {
      const noIndexHeaders = new Headers(response.headers);
      noIndexHeaders.set('X-Robots-Tag', NON_PUBLIC_ROBOTS_HEADER);
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: noIndexHeaders,
      });
    }

    return response;
  },

  async scheduled(
    _event: ScheduledEventLike,
    env: WorkerEnv,
    ctx: ExecutionContextLike
  ): Promise<void> {
    const nowIso = new Date().toISOString();

    const d1 = extractMultiD1Bindings(env as unknown as Record<string, unknown>);

    // Mode A: Production Multi-D1 Auto-Post & 14-Day Recycle Bin Purge across all modular shards
    if (hasAnyBoundD1(d1)) {
      ctx.waitUntil(
        (async () => {
          // 1. Execute due Auto-Post jobs in `BUILDER_BLOG_DB` (and legacy `BUILDER_DB` fallback)
          const autopostDbs = getBlogAutopostDbs(d1);
          for (const blogDb of autopostDbs) {
            try {
              await ensureSiteShardSchema(blogDb);
              const due = await blogDb
                .prepare(
                  'SELECT id, site_id, site_hostname, payload_type, title, excerpt, body, recurrence FROM autopost_jobs WHERE status = ? AND scheduled_at <= ? LIMIT 25'
                )
                .bind('scheduled', nowIso)
                .all<Record<string, unknown>>();

              for (const job of due.results) {
                const jobId = String(job.id);
                const siteId = String(job.site_id);
                const siteHostname = String(job.site_hostname);
                const title = String(job.title);
                const slug = title
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, '-')
                  .replace(/^-+|-+$/g, '')
                  .slice(0, 48);

                await blogDb
                  .prepare(
                    'INSERT OR REPLACE INTO blog_posts (id, site_id, slug, title, excerpt, content, author_name, status, source, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                  )
                  .bind(
                    `post_${jobId}`,
                    siteId,
                    slug || jobId,
                    title,
                    String(job.excerpt || ''),
                    String(job.body || ''),
                    'Auto-Post Terjadwal',
                    'published',
                    'cron_autopost',
                    nowIso,
                    nowIso
                  )
                  .run();

                await blogDb
                  .prepare('UPDATE autopost_jobs SET status = ?, last_run_at = ? WHERE id = ?')
                  .bind('published', nowIso, jobId)
                  .run();

                await blogDb
                  .prepare(
                    'INSERT INTO autopost_logs (id, job_id, site_id, site_hostname, trigger_type, outcome, message, executed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                  )
                  .bind(
                    `log_${Date.now()}_${jobId}`,
                    jobId,
                    siteId,
                    siteHostname,
                    'cron',
                    'success',
                    `Auto-post "${title}" berhasil dipublikasikan ke https://${siteHostname}`,
                    nowIso
                  )
                  .run();

                await Promise.all([
                  purgeTenantEdgeCache({
                    hostname: siteHostname,
                    customDomains: [],
                    pages: [],
                    posts: [{ slug: slug || jobId } as SiteProject['posts'][number]],
                  }).catch(() => {}),
                  dispatchRemoteEngineCachePurge(
                    env.VZ_BUILDER_ENGINE_BLOG,
                    env.INTERNAL_RPC_SECRET,
                    {
                      hostname: siteHostname,
                      posts: [{ slug: slug || jobId }],
                    }
                  ).catch(() => {}),
                ]);
              }
            } catch {
              // Non-fatal per shard
            }
          }

          // 2. 14-Day Recycle Bin Automatic Site Purge across ALL modular site shards + Master DB
          const allSiteDbs = getAllUniqueSiteDbs(d1);
          const purgedSiteIds = new Set<string>();
          for (const siteDb of allSiteDbs) {
            try {
              await ensureSiteShardSchema(siteDb);
              const expiredSites = await siteDb
                .prepare(
                  'SELECT id, hostname, payload_json FROM sites WHERE deleted_at IS NOT NULL AND purge_at IS NOT NULL AND purge_at <= ? LIMIT 50'
                )
                .bind(nowIso)
                .all<{ id: string; hostname: string; payload_json?: string | null }>();
              for (const s of expiredSites.results) {
                let parsedCustomDomains: SiteProject['customDomains'] = [];
                if (typeof s.payload_json === 'string' && s.payload_json.length > 2) {
                  try {
                    const parsed = JSON.parse(s.payload_json) as Partial<SiteProject>;
                    if (Array.isArray(parsed.customDomains)) {
                      parsedCustomDomains = parsed.customDomains;
                    }
                  } catch {
                    // ignore malformed JSON
                  }
                }
                if (!purgedSiteIds.has(s.id) && parsedCustomDomains && parsedCustomDomains.length > 0) {
                  await cleanupSiteCloudflareCustomHostnames(parsedCustomDomains, {
                    overrideEnv: {
                      CF_SAAS_API_TOKEN: env.CF_SAAS_API_TOKEN,
                      CF_ZONE_ID_VZ_GAY: env.CF_ZONE_ID_VZ_GAY,
                      CF_ZONE_ID_JAJANSERVER_WEB_ID: env.CF_ZONE_ID_JAJANSERVER_WEB_ID,
                    },
                  }).catch(() => {});
                }
                purgedSiteIds.add(s.id);
                await siteDb
                  .prepare('DELETE FROM site_access_members WHERE site_id = ?')
                  .bind(s.id)
                  .run()
                  .catch(() => {});
                await siteDb.prepare('DELETE FROM blog_posts WHERE site_id = ?').bind(s.id).run();
                await siteDb
                  .prepare('DELETE FROM marketplace_products WHERE site_id = ?')
                  .bind(s.id)
                  .run();
                await siteDb.prepare('DELETE FROM autopost_jobs WHERE site_id = ?').bind(s.id).run();
                await siteDb.prepare('DELETE FROM sites WHERE id = ?').bind(s.id).run();
                if (env.TENANT_ROUTING_KV) {
                  await env.TENANT_ROUTING_KV.delete(`site:${s.hostname}`);
                  await env.TENANT_ROUTING_KV.delete(`site_claimed:${s.hostname}`);
                  for (const cd of parsedCustomDomains ?? []) {
                    if (cd?.hostname) {
                      const cdHost = cd.hostname.toLowerCase();
                      await env.TENANT_ROUTING_KV.delete(`custom_domain:${cdHost}`);
                      await env.TENANT_ROUTING_KV.delete(`custom_domain_service:${cdHost}`);
                    }
                  }
                }
                const expiredSvc = resolveEngineServiceForHostname(s.hostname);
                const targetEngine =
                  expiredSvc === 'blog'
                    ? env.VZ_BUILDER_ENGINE_BLOG
                    : expiredSvc === 'business'
                      ? env.VZ_BUILDER_ENGINE_BUSINESS
                      : env.VZ_BUILDER_ENGINE_STUDIO;
                await Promise.all([
                  purgeTenantEdgeCache({
                    hostname: s.hostname,
                    customDomains: parsedCustomDomains,
                    pages: [],
                    posts: [],
                  }).catch(() => {}),
                  dispatchRemoteEngineCachePurge(targetEngine, env.INTERNAL_RPC_SECRET, {
                    hostname: s.hostname,
                    customDomains: (parsedCustomDomains ?? []).map((cd) => ({
                      hostname: cd.hostname,
                    })),
                  }).catch(() => {}),
                ]);
              }
            } catch {
              // Non-fatal per shard
            }
          }

          // 3. 14-Day Recycle Bin Automatic Media Purge across `BUILDER_MEDIA_DB` + Master `BUILDER_DB`
          const mediaPair = getMediaDbPair(d1);
          const mediaDbs: D1Database[] = [];
          if (mediaPair.primary) mediaDbs.push(mediaPair.primary);
          if (mediaPair.fallback && !mediaDbs.includes(mediaPair.fallback)) {
            mediaDbs.push(mediaPair.fallback);
          }
          for (const mediaDb of mediaDbs) {
            try {
              await ensureMediaShardSchema(mediaDb);
              const expiredMedia = await mediaDb
                .prepare(
                  'SELECT id FROM media_assets WHERE deleted_at IS NOT NULL AND purge_at IS NOT NULL AND purge_at <= ? LIMIT 100'
                )
                .bind(nowIso)
                .all<{ id: string }>();
              for (const m of expiredMedia.results) {
                if (env.BUILDER_MEDIA_R2) {
                  await Promise.all([
                    env.BUILDER_MEDIA_R2.delete(buildR2PrivateMediaKey(m.id)).catch(() => {}),
                    env.BUILDER_MEDIA_R2.delete(buildR2PublicMediaKey(m.id)).catch(() => {}),
                  ]);
                }
                await mediaDb
                  .prepare('DELETE FROM media_shares WHERE media_id = ?')
                  .bind(m.id)
                  .run()
                  .catch(() => {});
                await mediaDb.prepare('DELETE FROM media_assets WHERE id = ?').bind(m.id).run();
              }
            } catch {
              // Non-fatal per shard
            }
          }
        })()
      );
      return;
    }

    // Mode B: Staging fallback via OpenNext internal self-reference
    if (env.WORKER_SELF_REFERENCE) {
      const cronHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (env.AUTOPOST_WEBHOOK_SECRET) {
        cronHeaders['X-VZ-Cron-Secret'] = env.AUTOPOST_WEBHOOK_SECRET;
      }
      ctx.waitUntil(
        env.WORKER_SELF_REFERENCE.fetch('https://builder.vz.gay/api/autopost/run', {
          method: 'POST',
          headers: cronHeaders,
          body: JSON.stringify({ trigger: 'cron' }),
        })
      );
    }
  },
};

interface DurableObjectStateLike {
  acceptWebSocket(ws: WebSocket, tags?: string[]): void;
  getWebSockets(tag?: string): WebSocket[];
}

interface WebSocketPairLike {
  0: WebSocket;
  1: WebSocket;
}

/**
 * Cloudflare Durable Object for Real-Time Collaborative Web Editing (`SiteCollabRoom`).
 * Implements the WebSocket Hibernation API pattern (matching `desk.vz.gay`) so multiple
 * collaborators editing the same site receive instant presence & block mutation deltas.
 */
export class SiteCollabRoom extends DurableObject {
  private roomState: DurableObjectStateLike;

  constructor(state: DurableObjectStateLike, env: WorkerEnv) {
    super(state as never, env as never);
    this.roomState = state;
  }

  async fetch(request: Request): Promise<Response> {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
      return new Response('Expected Upgrade: websocket', {
        status: 426,
        headers: { 'X-Robots-Tag': 'noindex, nofollow, noarchive' },
      });
    }

    const WebSocketPairCtor = (
      globalThis as unknown as { WebSocketPair?: new () => WebSocketPairLike }
    ).WebSocketPair;
    if (!WebSocketPairCtor) {
      return new Response('WebSocketPair runtime unavailable', { status: 500 });
    }

    const pair = new WebSocketPairCtor();
    const client = pair[0];
    const server = pair[1];

    const url = new URL(request.url);
    const clientId = url.searchParams.get('clientId') || `ws_${Date.now()}`;
    this.roomState.acceptWebSocket(server, [clientId]);

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'X-Robots-Tag': 'noindex, nofollow, noarchive' },
    } as ResponseInit);
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const text =
      typeof message === 'string' ? message : new TextDecoder().decode(message);
    for (const peer of this.roomState.getWebSockets()) {
      if (peer !== ws) {
        try {
          peer.send(text);
        } catch {
          // Peer closed
        }
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Already closed
    }
  }
}

export default worker;
