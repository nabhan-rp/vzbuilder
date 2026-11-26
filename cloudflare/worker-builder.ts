/**
 * Unified 3-in-1 Cloudflare Worker for vz.gay Web Builder Ecosystem:
 * - builder.vz.gay (VZ Web Builder Hub — Personal: *.orgz.top & *.kopi.pw; Business/Marketplace: *.jajanan.online)
 * - business.vz.gay (VZ Business Marketplace SaaS — exclusive *.jajanan.online)
 * - go-blog.vz.gay (Go-Blog — exclusive *.kaca.blog)
 * - Alias & Root 301 Redirects (goblog.vz.gay, blog.vz.gay, kaca.blog) are handled externally by vz-wildcard-proxy
 * - Wildcard Edge Rendering: *.kaca.blog, *.orgz.top, *.jajanan.online, *.kopi.pw
 * - Scheduled Cron Triggers (every 5 min) for automated blog/site/marketplace auto-posting
 */

import {
  buildTenantJsonLd,
  buildTenantRssXml,
  buildTenantSitemapXml,
  escapeXml,
  resolveIncomingHost,
} from '../lib/domainRules';
import type { SiteProject } from '../lib/types';

interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface KVNamespace {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

interface R2Bucket {
  get(key: string): Promise<{ body: ReadableStream; writeHttpMetadata(headers: Headers): void } | null>;
}

interface WorkerEnv {
  BUILDER_DB?: D1Database;
  TENANT_ROUTING_KV?: KVNamespace;
  BUILDER_MEDIA_R2?: R2Bucket;
  AUTH0_DOMAIN?: string;
  AUTOPOST_WEBHOOK_SECRET?: string;
  ORIGIN_APP_URL?: string;
}

interface ScheduledEventLike {
  scheduledTime: number;
  cron: string;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
}

function renderTenantHtml(site: SiteProject): string {
  const jsonLd = JSON.stringify(buildTenantJsonLd(site)).replace(/</g, '\\u003c');
  const title = escapeXml(site.seoTitle || site.name);
  const desc = escapeXml(site.seoDescription || site.name);
  const host = escapeXml(site.hostname);
  const accent = /^#[0-9a-fA-F]{6}$/.test(site.theme.accentHex) ? site.theme.accentHex : '#2563EB';

  const sectionsHtml = site.blocks
    .filter((b) => b.visible)
    .map((block) => {
      const heading = escapeXml(block.heading);
      const sub = block.subheading ? `<p class="sub">${escapeXml(block.subheading)}</p>` : '';
      return `<section class="block"><h2>${heading}</h2>${sub}</section>`;
    })
    .join('\n');

  const postsHtml = site.posts
    .filter((p) => p.status === 'published')
    .slice(0, 12)
    .map(
      (p) =>
        `<article class="item"><h3>${escapeXml(p.title)}</h3><p>${escapeXml(p.excerpt)}</p><time>${escapeXml(
          (p.publishedAt ?? p.updatedAt).slice(0, 10)
        )}</time></article>`
    )
    .join('\n');

  const productsHtml = site.products
    .filter((p) => p.status === 'active')
    .slice(0, 12)
    .map(
      (p) =>
        `<article class="item"><h3>${escapeXml(p.name)}</h3><p>${escapeXml(
          p.summary
        )}</p><strong>Rp ${p.priceIdr.toLocaleString('id-ID')}</strong></article>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <meta name="description" content="${desc}" />
  <link rel="canonical" href="https://${host}/" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:url" content="https://${host}/" />
  <script type="application/ld+json">${jsonLd}</script>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;margin:0;background:#FAFAFA;color:#0F172A;line-height:1.6}
    main{max-width:960px;margin:0 auto;padding:48px 20px}
    header{border-bottom:1px solid #E2E8F0;padding:16px 20px;background:#FFF}
    .brand{max-width:960px;margin:0 auto;display:flex;justify-content:space-between;align-items:center;font-weight:600}
    .accent{color:${accent}}
    .block{margin:0 0 36px;padding:24px;background:#FFF;border:1px solid #E2E8F0;border-radius:12px}
    .item{padding:16px 0;border-top:1px solid #E2E8F0}
    footer{max-width:960px;margin:32px auto;padding:20px;font-size:13px;color:#64748B;border-top:1px solid #E2E8F0}
  </style>
</head>
<body>
  <header><div class="brand"><span>${escapeXml(site.name)}</span><span class="accent">${host}</span></div></header>
  <main>
    ${sectionsHtml}
    ${postsHtml ? `<section class="block"><h2>Publikasi</h2>${postsHtml}</section>` : ''}
    ${productsHtml ? `<section class="block"><h2>Katalog Produk</h2>${productsHtml}</section>` : ''}
  </main>
  <footer>Diterbitkan melalui ekosistem vz.gay · PT Galeri Langkah Bahagia Yuwana (galbay) · Sponsor JajanServer</footer>
</body>
</html>`;
}

async function resolveTenantFromEdge(
  hostname: string,
  env: WorkerEnv
): Promise<SiteProject | null> {
  if (env.TENANT_ROUTING_KV) {
    const cached = (await env.TENANT_ROUTING_KV.get(`site:${hostname}`, 'json')) as SiteProject | null;
    if (cached && cached.hostname) return cached;
  }

  if (env.BUILDER_DB) {
    const row = await env.BUILDER_DB.prepare(
      'SELECT id, name, service, account_mode, slug, root_domain, hostname, status, owner_email, seo_title, seo_description, theme_json, blocks_json, webhook_enabled, rss_enabled, monthly_views, created_at, updated_at, published_at FROM sites WHERE hostname = ? AND status = ?'
    )
      .bind(hostname, 'published')
      .first<Record<string, unknown>>();

    if (row) {
      const site: SiteProject = {
        id: String(row.id),
        name: String(row.name),
        service: row.service as SiteProject['service'],
        accountMode: row.account_mode as SiteProject['accountMode'],
        slug: String(row.slug),
        rootDomain: row.root_domain as SiteProject['rootDomain'],
        hostname: String(row.hostname),
        status: 'published',
        ownerEmail: String(row.owner_email),
        seoTitle: String(row.seo_title),
        seoDescription: String(row.seo_description),
        theme: JSON.parse(String(row.theme_json || '{}')),
        blocks: JSON.parse(String(row.blocks_json || '[]')),
        posts: [],
        products: [],
        webhookEnabled: Boolean(row.webhook_enabled),
        webhookTokenPreview: 'vzb_***edge',
        rssEnabled: Boolean(row.rss_enabled),
        monthlyViews: Number(row.monthly_views || 0),
        createdAt: String(row.created_at),
        updatedAt: String(row.updated_at),
        publishedAt: row.published_at ? String(row.published_at) : null,
      };
      return site;
    }
  }

  return null;
}

const worker = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const resolved = resolveIncomingHost(url.hostname);

    // 1. Wildcard Tenant Subdomains (*.kaca.blog, *.orgz.top, *.jajanan.online, *.kopi.pw)
    if (resolved.kind === 'tenant') {
      const site = await resolveTenantFromEdge(resolved.hostname, env);
      if (!site) {
        return new Response(`Subdomain ${resolved.hostname} belum diterbitkan di VZ Builder.`, {
          status: 404,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }

      if (url.pathname === '/rss.xml') {
        return new Response(buildTenantRssXml(site), {
          headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
        });
      }
      if (url.pathname === '/sitemap.xml') {
        return new Response(buildTenantSitemapXml(site), {
          headers: { 'Content-Type': 'application/xml; charset=utf-8' },
        });
      }
      if (url.pathname === '/robots.txt') {
        return new Response(
          `User-agent: *\nAllow: /\nSitemap: https://${site.hostname}/sitemap.xml\n`,
          { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
        );
      }

      return new Response(renderTenantHtml(site), {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=60, s-maxage=300',
          'X-VZ-Service': site.service,
        },
      });
    }

    // 2. Canonical Portal Hosts (builder.vz.gay, business.vz.gay, go-blog.vz.gay)
    // Forward to deployed Next.js / OpenNext origin if configured
    if (env.ORIGIN_APP_URL) {
      const originUrl = new URL(url.pathname + url.search, env.ORIGIN_APP_URL);
      const proxiedHeaders = new Headers(request.headers);
      proxiedHeaders.set('X-VZ-Portal-Host', resolved.host);
      return fetch(originUrl.toString(), {
        method: request.method,
        headers: proxiedHeaders,
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      });
    }

    return new Response(
      JSON.stringify({
        service: 'vzbuilder-3in1-worker',
        portalHost: resolved.host,
        defaultService: resolved.defaultServiceFilter,
        wildcards: ['*.kaca.blog', '*.orgz.top', '*.jajanan.online', '*.kopi.pw'],
      }),
      { headers: { 'Content-Type': 'application/json; charset=utf-8' } }
    );
  },

  async scheduled(_event: ScheduledEventLike, env: WorkerEnv, ctx: ExecutionContextLike): Promise<void> {
    if (!env.BUILDER_DB) return;
    const nowIso = new Date().toISOString();

    ctx.waitUntil(
      (async () => {
        const due = await env.BUILDER_DB!.prepare(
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

          await env.BUILDER_DB!.prepare(
            'INSERT OR REPLACE INTO blog_posts (id, site_id, slug, title, excerpt, content, author_name, status, source, published_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              `post_${jobId}`,
              siteId,
              slug || jobId,
              title,
              String(job.excerpt || ''),
              String(job.body || ''),
              'Cron Auto-Post',
              'published',
              'cron_autopost',
              nowIso,
              nowIso
            )
            .run();

          await env.BUILDER_DB!.prepare(
            'UPDATE autopost_jobs SET status = ?, last_run_at = ? WHERE id = ?'
          )
            .bind('published', nowIso, jobId)
            .run();

          await env.BUILDER_DB!.prepare(
            'INSERT INTO autopost_logs (id, job_id, site_id, site_hostname, trigger_type, outcome, message, executed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              `log_${Date.now()}_${jobId}`,
              jobId,
              siteId,
              siteHostname,
              'cron',
              'success',
              `Cron published "${title}" to https://${siteHostname}`,
              nowIso
            )
            .run();
        }
      })()
    );
  },
};

export default worker;
