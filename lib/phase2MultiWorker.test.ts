import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { POST as localMediaImportPost } from '../app/internal/v1/media/import/route';
import {
  resolveApexOrAliasRedirect,
  resolveEngineServiceForHostname,
} from './domainRules';
import {
  ENGINE_EDGE_CACHE_TTL_BY_SERVICE,
  type EdgeCacheLike,
} from './edgeCache';
import { NON_PUBLIC_ROBOTS_HEADER } from './mediaDeliverySecurity';
import type { SiteProject } from './types';
import { middleware } from '../middleware';
import {
  createMediaGatewayWorker,
  type MediaGatewayEnv,
  type MediaGatewayR2Like,
} from '../workers/media-gateway/worker';
import {
  createTenantEngineWorker,
  type TenantEngineEnv,
  type TenantEngineProfile,
} from '../workers/shared/tenantEngineCore';

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

function createMemoryEdgeCache(): EdgeCacheLike & { store: Map<string, Response> } {
  const store = new Map<string, Response>();
  return {
    store,
    async match(request: Request | string): Promise<Response | undefined> {
      const key = typeof request === 'string' ? request : request.url;
      const found = store.get(key);
      return found ? found.clone() : undefined;
    },
    async put(request: Request | string, response: Response): Promise<void> {
      const key = typeof request === 'string' ? request : request.url;
      store.set(key, response.clone());
    },
    async delete(request: Request | string): Promise<boolean> {
      const key = typeof request === 'string' ? request : request.url;
      return store.delete(key);
    },
  };
}

function createMemoryKV(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    map,
    async get(key: string, type?: 'text' | 'json'): Promise<unknown> {
      const raw = map.get(key);
      if (raw === undefined) return null;
      return type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(key: string, value: string): Promise<void> {
      map.set(key, value);
    },
    async delete(key: string): Promise<void> {
      map.delete(key);
    },
  };
}

function createMemoryR2(): MediaGatewayR2Like & {
  objects: Map<
    string,
    {
      bytes: Uint8Array;
      httpMetadata?: { contentType?: string; cacheControl?: string };
      customMetadata?: Record<string, string>;
    }
  >;
} {
  const objects = new Map<
    string,
    {
      bytes: Uint8Array;
      httpMetadata?: { contentType?: string; cacheControl?: string };
      customMetadata?: Record<string, string>;
    }
  >();

  return {
    objects,
    async put(key, value, options) {
      let bytes: Uint8Array;
      if (value instanceof Uint8Array) {
        bytes = new Uint8Array(value);
      } else if (value instanceof ArrayBuffer) {
        bytes = new Uint8Array(value);
      } else {
        const reader = value.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          if (chunk) {
            chunks.push(chunk);
            total += chunk.byteLength;
          }
        }
        bytes = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
      }
      objects.set(key, {
        bytes,
        httpMetadata: options?.httpMetadata,
        customMetadata: options?.customMetadata,
      });
    },
    async get(key) {
      const entry = objects.get(key);
      if (!entry) return null;
      const copy = new Uint8Array(entry.bytes);
      return {
        size: copy.byteLength,
        etag: `"etag-${copy.byteLength}"`,
        httpMetadata: entry.httpMetadata,
        customMetadata: entry.customMetadata,
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(copy);
            controller.close();
          },
        }),
        async arrayBuffer() {
          return copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength);
        },
      };
    },
    async head(key) {
      const entry = objects.get(key);
      if (!entry) return null;
      return {
        size: entry.bytes.byteLength,
        etag: `"etag-${entry.bytes.byteLength}"`,
        httpMetadata: entry.httpMetadata,
      };
    },
    async delete(key) {
      objects.delete(key);
    },
  };
}

function makeSampleSite(overrides: Partial<SiteProject> = {}): SiteProject {
  const now = '2026-12-15T00:00:00.000Z';
  return {
    id: 'site_studio_demo',
    name: 'Studio Kopi Nusantara',
    service: 'builder',
    accountMode: 'personal',
    slug: 'kopi',
    rootDomain: 'orgz.top',
    hostname: 'kopi.orgz.top',
    status: 'published',
    ownerEmail: 'owner@vz.gay',
    seoTitle: 'Studio Kopi Nusantara',
    seoDescription: 'Ruang kurasi kopi dan desain.',
    theme: {
      paletteId: 'slate-cobalt',
      accentHex: '#2563EB',
      surface: 'light',
      fontPairing: 'inter-mono',
      radius: 'md',
    },
    blocks: [
      {
        id: 'b1',
        type: 'hero',
        heading: 'Selamat Datang di Studio Kopi',
        subheading: 'Desain web cepat di Edge.',
        body: 'Kualitas seduhan terbaik.',
        visible: true,
      },
    ],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***test',
    rssEnabled: true,
    monthlyViews: 120,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
    deletedAt: null,
    ...overrides,
  };
}

function createWaitUntilCollector() {
  const pending: Promise<unknown>[] = [];
  return {
    ctx: {
      waitUntil(promise: Promise<unknown>) {
        pending.push(promise);
      },
    },
    async flush() {
      await Promise.all(pending);
    },
  };
}

test('Apex & alias domains redirect 301 to their canonical VZ Builder portals in domainRules & middleware', () => {
  const expectedRedirects: Array<[string, string, string]> = [
    ['kaca.blog', '/', 'https://go-blog.vz.gay/'],
    ['www.kaca.blog', '/mulai?ref=ig', 'https://go-blog.vz.gay/mulai?ref=ig'],
    ['goblog.vz.gay', '/editor', 'https://go-blog.vz.gay/editor'],
    ['blog.vz.gay', '/', 'https://go-blog.vz.gay/'],
    ['orgz.top', '/', 'https://builder.vz.gay/'],
    ['www.orgz.top', '/templates', 'https://builder.vz.gay/templates'],
    ['kopi.pw', '/mulai', 'https://builder.vz.gay/mulai'],
    ['www.kopi.pw', '/', 'https://builder.vz.gay/'],
    ['jajanan.online', '/', 'https://business.vz.gay/'],
    ['www.jajanan.online', '/daftar?src=promo', 'https://business.vz.gay/daftar?src=promo'],
  ];

  for (const [host, pathWithQuery, expectedLocation] of expectedRedirects) {
    const parsed = new URL(`https://${host}${pathWithQuery}`);
    const rule = resolveApexOrAliasRedirect(host, parsed.pathname, parsed.search);
    assert.ok(rule, `Expected apex redirect rule for ${host}`);
    assert.equal(rule.location, expectedLocation);

    const mwReq = new NextRequest(`http://localhost:3000${pathWithQuery}`, {
      headers: { 'x-forwarded-host': host },
    });
    const mwRes = middleware(mwReq);
    assert.equal(mwRes.status, 301, `Middleware must return 301 for ${host}`);
    assert.equal(mwRes.headers.get('location'), expectedLocation);
  }

  // Tenant subdomains & demo.jajanan.online MUST NOT trigger apex redirect
  for (const tenantHost of ['catatan.kaca.blog', 'kopi.orgz.top', 'demo.jajanan.online', 'toko.jajanan.online']) {
    assert.equal(resolveApexOrAliasRedirect(tenantHost, '/', ''), null);
  }

  assert.equal(resolveEngineServiceForHostname('kopi.orgz.top'), 'builder');
  assert.equal(resolveEngineServiceForHostname('catatan.kaca.blog'), 'blog');
  assert.equal(resolveEngineServiceForHostname('toko.jajanan.online'), 'business');
  assert.equal(resolveEngineServiceForHostname('custom-toko.id', 'business'), 'business');
});

test('3 Engine Workers enforce per-service Edge Cache TTLs (120/60/30), Hybrid SSR HIT/MISS, purge RPC, fallback & 423 Locked', async () => {
  assert.equal(ENGINE_EDGE_CACHE_TTL_BY_SERVICE.builder, 120);
  assert.equal(ENGINE_EDGE_CACHE_TTL_BY_SERVICE.blog, 60);
  assert.equal(ENGINE_EDGE_CACHE_TTL_BY_SERVICE.business, 30);

  const cache = createMemoryEdgeCache();
  const studioSite = makeSampleSite({ hostname: 'kopi.orgz.top', service: 'builder' });
  const kv = createMemoryKV({
    'site:kopi.orgz.top': JSON.stringify(studioSite),
    'site_claimed:rahasia.orgz.top': JSON.stringify({ status: 'draft' }),
    'custom_domain:toko-klien.id': 'toko.jajanan.online',
    'custom_domain_service:toko-klien.id': 'business',
  });

  let ssrCalls = 0;
  let businessForwardCalls = 0;
  const studioProfile: TenantEngineProfile = {
    workerName: 'vzbuilder-engine-studio',
    service: 'builder',
    allowedRootDomains: ['orgz.top', 'kopi.pw'],
    defaultCacheTtlSeconds: 120,
  };
  const studioWorker = createTenantEngineWorker(studioProfile, { edgeCacheOverride: cache });

  const env: TenantEngineEnv = {
    TENANT_ROUTING_KV: kv,
    INTERNAL_RPC_SECRET: 'super-secret-rpc-token',
    EDGE_CACHE_TTL_SECONDS: '120',
    VZ_BUILDER: {
      async fetch() {
        ssrCalls += 1;
        return new Response('<html><body><h1>Hybrid React SSR</h1></body></html>', {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'X-VZ-Tenant-Status': 'active',
            'X-Robots-Tag': NON_PUBLIC_ROBOTS_HEADER,
          },
        });
      },
    },
    VZ_BUILDER_ENGINE_BUSINESS: {
      async fetch(req) {
        businessForwardCalls += 1;
        const hop = req instanceof Request ? req.headers.get('X-VZ-Engine-Hop') : null;
        return new Response(`forwarded:${hop}`, {
          status: 200,
          headers: { 'X-VZ-Engine': 'vzbuilder-engine-business' },
        });
      },
    },
  };

  // 1. Apex 301 redirect inside Engine Worker
  const apexCollector = createWaitUntilCollector();
  const apexRes = await studioWorker.fetch(
    new Request('https://orgz.top/promo?x=1'),
    env,
    apexCollector.ctx
  );
  assert.equal(apexRes.status, 301);
  assert.equal(apexRes.headers.get('location'), 'https://builder.vz.gay/promo?x=1');

  // 2. Hybrid SSR cache MISS -> puts into Edge Cache with 120s TTL and strips portal noindex header
  const c1 = createWaitUntilCollector();
  const res1 = await studioWorker.fetch(new Request('https://kopi.orgz.top/'), env, c1.ctx);
  await c1.flush();
  assert.equal(res1.status, 200);
  assert.equal(res1.headers.get('x-vz-edge-cache'), 'MISS');
  assert.equal(res1.headers.get('x-vz-render-mode'), 'hybrid-opennext');
  assert.equal(res1.headers.get('x-vz-engine'), 'vzbuilder-engine-studio');
  assert.equal(res1.headers.get('x-robots-tag'), null);
  assert.equal(ssrCalls, 1);

  const cachedObj = cache.store.get('https://kopi.orgz.top/');
  assert.ok(cachedObj, 'Expected canonical cache entry for kopi.orgz.top');
  assert.match(cachedObj.headers.get('cache-control') || '', /s-maxage=120/);

  // 3. Second request serves directly from Edge Cache HIT (0 VZ_BUILDER calls)
  const c2 = createWaitUntilCollector();
  const res2 = await studioWorker.fetch(new Request('https://kopi.orgz.top/'), env, c2.ctx);
  assert.equal(res2.status, 200);
  assert.equal(res2.headers.get('x-vz-edge-cache'), 'HIT');
  assert.equal(ssrCalls, 1);

  // 4. Unauthorized purge is rejected 401 with anti-crawler headers
  const unauthPurge = await studioWorker.fetch(
    new Request('https://internal.vz.gay/internal/v1/cache/purge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-VZ-Internal-Secret': 'wrong' },
      body: JSON.stringify({ hostname: 'kopi.orgz.top' }),
    }),
    env,
    c2.ctx
  );
  assert.equal(unauthPurge.status, 401);
  assert.equal(unauthPurge.headers.get('x-robots-tag'), NON_PUBLIC_ROBOTS_HEADER);

  // 5. Authorized purge removes cached entry so next request becomes MISS
  const okPurge = await studioWorker.fetch(
    new Request('https://internal.vz.gay/internal/v1/cache/purge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VZ-Internal-Secret': 'super-secret-rpc-token',
      },
      body: JSON.stringify({ hostname: 'kopi.orgz.top' }),
    }),
    env,
    c2.ctx
  );
  assert.equal(okPurge.status, 200);
  assert.equal(cache.store.has('https://kopi.orgz.top/'), false);

  // 6. Resilient native Edge HTML fallback if VZ_BUILDER returns 503
  const fallbackCollector = createWaitUntilCollector();
  const fallbackRes = await studioWorker.fetch(
    new Request('https://kopi.orgz.top/'),
    {
      ...env,
      VZ_BUILDER: {
        async fetch() {
          return new Response('Busy', { status: 503 });
        },
      },
    },
    fallbackCollector.ctx
  );
  await fallbackCollector.flush();
  assert.equal(fallbackRes.status, 200);
  assert.equal(fallbackRes.headers.get('x-vz-render-mode'), 'edge-fallback');
  const fallbackHtml = await fallbackRes.text();
  assert.match(fallbackHtml, /Studio Kopi Nusantara/);

  // 7. Anti-takeover 423 Locked for Private Draft site (never cached)
  const draftRes = await studioWorker.fetch(
    new Request('https://rahasia.orgz.top/'),
    env,
    fallbackCollector.ctx
  );
  assert.equal(draftRes.status, 423);
  assert.equal(draftRes.headers.get('x-vz-tenant-status'), 'claimed-draft');
  assert.equal(draftRes.headers.get('x-robots-tag'), NON_PUBLIC_ROBOTS_HEADER);
  assert.equal(cache.store.has('https://rahasia.orgz.top/'), false);

  // 8. Cross-Engine Custom Domain forwarding safety net
  const crossRes = await studioWorker.fetch(
    new Request('https://toko-klien.id/'),
    env,
    fallbackCollector.ctx
  );
  assert.equal(crossRes.status, 200);
  assert.equal(await crossRes.text(), 'forwarded:1');
  assert.equal(businessForwardCalls, 1);

  // 9. Fast /robots.txt disallows /api/media/ and /internal/
  const robotsRes = await studioWorker.fetch(
    new Request('https://kopi.orgz.top/robots.txt'),
    env,
    fallbackCollector.ctx
  );
  assert.equal(robotsRes.status, 200);
  const robotsTxt = await robotsRes.text();
  assert.match(robotsTxt, /Disallow: \/api\/media\//);
  assert.match(robotsTxt, /Disallow: \/internal\//);

  // 10. Public /api/media/* pass-through MUST use `redirect: 'manual'` so 302 R2 CDN redirects
  //     are returned verbatim to the browser instead of auto-following into VZ_BUILDER (404)
  let capturedMediaReq: Request | null = null;
  const mediaEnv: TenantEngineEnv = {
    ...env,
    VZ_BUILDER: {
      async fetch(input) {
        capturedMediaReq = input instanceof Request ? input : new Request(input);
        return new Response(null, {
          status: 302,
          headers: {
            Location: 'https://builder.vz.cdn.jajanserver.biz.id/public/med_demo_123',
            'X-VZ-Media-Delivery': 'r2-cdn',
            'Cache-Control': 'public, max-age=300',
          },
        });
      },
    },
  };
  const mediaRes = await studioWorker.fetch(
    new Request('https://kopi.orgz.top/api/media/med_demo_123'),
    mediaEnv,
    fallbackCollector.ctx
  );
  assert.equal(mediaRes.status, 302);
  assert.equal(
    mediaRes.headers.get('location'),
    'https://builder.vz.cdn.jajanserver.biz.id/public/med_demo_123'
  );
  assert.equal(mediaRes.headers.get('x-vz-media-delivery'), 'r2-cdn');
  assert.ok(capturedMediaReq, 'VZ_BUILDER.fetch should receive the forwarded Request');
  assert.equal((capturedMediaReq as Request).redirect, 'manual');
});

test('Headless vzbuilder-media Gateway enforces auth, zero-buffer R2 stream, mirror sync, anti-SSRF, SVG sanitize & private import dedup', async () => {
  const r2 = createMemoryR2();
  const kv = createMemoryKV();
  const edgeCache = createMemoryEdgeCache();
  const gateway = createMediaGatewayWorker({ edgeCacheOverride: edgeCache });
  const secret = 'media-gateway-rpc-secret';

  // Simple mock D1 storing media_assets in-memory so SHA-256 dedup works identically to Cloudflare D1
  const mediaRows: Array<{
    id: string;
    owner_email: string;
    original_sha256: string | null;
    compressed_sha256: string | null;
    deleted_at: string | null;
    payload_json: string;
  }> = [];

  const mockMediaDb = {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async first<T>() {
          if (sql.includes('FROM media_assets') && sql.includes('compressed_sha256')) {
            const sha = String(bound[bound.length - 1] || '');
            const emails = bound
              .slice(0, bound.length - 2)
              .map((v) => String(v).toLowerCase());
            const found = mediaRows.find(
              (r) =>
                !r.deleted_at &&
                emails.includes(r.owner_email.toLowerCase()) &&
                (r.compressed_sha256 === sha || r.original_sha256 === sha)
            );
            return (found ? { payload_json: found.payload_json } : null) as T | null;
          }
          return null;
        },
        async all<T>() {
          return { results: [] as T[] };
        },
        async run() {
          if (sql.includes('INSERT INTO media_assets')) {
            const id = String(bound[0]);
            const owner_email = String(bound[2]);
            const original_sha256 = bound[14] ? String(bound[14]) : null;
            const compressed_sha256 = bound[15] ? String(bound[15]) : null;
            const deleted_at = bound[18] ? String(bound[18]) : null;
            const payload_json = String(bound[21]);
            const idx = mediaRows.findIndex((r) => r.id === id);
            const record = {
              id,
              owner_email,
              original_sha256,
              compressed_sha256,
              deleted_at,
              payload_json,
            };
            if (idx >= 0) mediaRows[idx] = record;
            else mediaRows.push(record);
          }
          return { success: true };
        },
      };
      return stmt;
    },
    async exec() {
      return {};
    },
  };

  const env: MediaGatewayEnv = {
    BUILDER_MEDIA_R2: r2,
    BUILDER_MEDIA_DB: mockMediaDb,
    TENANT_ROUTING_KV: kv,
    R2_PUBLIC_CDN_BASE_URL: 'https://builder.vz.cdn.jajanserver.biz.id',
    INTERNAL_RPC_SECRET: secret,
  };

  // 1. Rejects unauthorized call
  const unauthRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/health'),
    env
  );
  assert.equal(unauthRes.status, 401);
  assert.equal(unauthRes.headers.get('x-robots-tag'), NON_PUBLIC_ROBOTS_HEADER);

  // 2. PUT object -> GET stream -> Mirror ensure -> Mirror revoke -> Dual-prefix DELETE
  const putRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/object/med_gw_1', {
      method: 'PUT',
      headers: {
        'X-VZ-Internal-Secret': secret,
        'Content-Type': 'image/png',
        'X-VZ-Site-Id': 'site_1',
        'X-VZ-Owner-Email': 'owner@vz.gay',
      },
      body: VALID_PNG_BYTES,
    }),
    env
  );
  assert.equal(putRes.status, 201);
  assert.equal(r2.objects.has('media/med_gw_1'), true);
  assert.equal(r2.objects.has('public/med_gw_1'), false);

  const streamRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/stream/med_gw_1', {
      headers: { 'X-VZ-Internal-Secret': secret },
    }),
    env
  );
  assert.equal(streamRes.status, 200);
  assert.equal(streamRes.headers.get('content-type'), 'image/png');
  assert.equal(streamRes.headers.get('x-robots-tag'), NON_PUBLIC_ROBOTS_HEADER);
  assert.equal((await streamRes.arrayBuffer()).byteLength, VALID_PNG_BYTES.byteLength);

  const ensureRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/mirror', {
      method: 'POST',
      headers: { 'X-VZ-Internal-Secret': secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'ensure', id: 'med_gw_1', mimeType: 'image/png' }),
    }),
    env
  );
  assert.equal(ensureRes.status, 200);
  assert.equal(r2.objects.has('public/med_gw_1'), true);

  const revokeRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/mirror', {
      method: 'POST',
      headers: { 'X-VZ-Internal-Secret': secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke', id: 'med_gw_1' }),
    }),
    env
  );
  assert.equal(revokeRes.status, 200);
  assert.equal(r2.objects.has('public/med_gw_1'), false);
  assert.equal(r2.objects.has('media/med_gw_1'), true);

  const delRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/object/med_gw_1', {
      method: 'DELETE',
      headers: { 'X-VZ-Internal-Secret': secret },
    }),
    env
  );
  assert.equal(delRes.status, 200);
  assert.equal(r2.objects.has('media/med_gw_1'), false);

  // 3. Cross-service import: rejects unknown X-VZ-Source-Service
  const badServiceFd = new FormData();
  badServiceFd.append('file', new File([VALID_PNG_BYTES], 'photo.png', { type: 'image/png' }));
  const badServiceRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/import', {
      method: 'POST',
      headers: {
        'X-VZ-Internal-Secret': secret,
        'X-VZ-Source-Service': 'evil-bot',
        'X-VZ-User-Email': 'owner@vz.gay',
      },
      body: badServiceFd,
    }),
    env
  );
  assert.equal(badServiceRes.status, 403);

  // 4. Anti-SSRF guard rejects remote URL parameter
  const ssrfFd = new FormData();
  ssrfFd.append('sourceUrl', 'http://169.254.169.254/latest/meta-data/');
  ssrfFd.append('file', new File([VALID_PNG_BYTES], 'photo.png', { type: 'image/png' }));
  const ssrfRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/import', {
      method: 'POST',
      headers: {
        'X-VZ-Internal-Secret': secret,
        'X-VZ-Source-Service': 'vzphotos',
        'X-VZ-User-Email': 'owner@vz.gay',
      },
      body: ssrfFd,
    }),
    env
  );
  assert.equal(ssrfRes.status, 400);

  // 5. Rejects forged magic bytes (plain text pretending to be image/png)
  const forgedFd = new FormData();
  forgedFd.append(
    'file',
    new File([new TextEncoder().encode('not-a-real-png')], 'fake.png', { type: 'image/png' })
  );
  const forgedRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/import', {
      method: 'POST',
      headers: {
        'X-VZ-Internal-Secret': secret,
        'X-VZ-Source-Service': 'vzphotos',
        'X-VZ-User-Email': 'owner@vz.gay',
      },
      body: forgedFd,
    }),
    env
  );
  assert.equal(forgedRes.status, 415);

  // 6. Valid import from `vzphotos` stores strictly as `private` in `media/` ONLY & deduplicates via SHA-256
  const importFd1 = new FormData();
  importFd1.append('file', new File([VALID_PNG_BYTES], 'liburan.png', { type: 'image/png' }));
  const importRes1 = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/import', {
      method: 'POST',
      headers: {
        'X-VZ-Internal-Secret': secret,
        'X-VZ-Source-Service': 'vzphotos',
        'X-VZ-User-Sub': 'sub_user_123',
        'X-VZ-User-Email': 'owner@vz.gay',
        'X-VZ-Mail': 'owner@vz.mail',
      },
      body: importFd1,
    }),
    env
  );
  assert.equal(importRes1.status, 201);
  const imported1 = (await importRes1.json()) as {
    ok: boolean;
    duplicate: boolean;
    asset: { id: string; visibility: string };
  };
  assert.equal(imported1.ok, true);
  assert.equal(imported1.duplicate, false);
  assert.equal(imported1.asset.visibility, 'private');
  assert.equal(r2.objects.has(`media/${imported1.asset.id}`), true);
  assert.equal(r2.objects.has(`public/${imported1.asset.id}`), false);

  // Repeat import by same owner (even via alias vzMail) returns duplicate: true (HTTP 200)
  const importFd2 = new FormData();
  importFd2.append('file', new File([VALID_PNG_BYTES], 'liburan-copy.png', { type: 'image/png' }));
  const importRes2 = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/import', {
      method: 'POST',
      headers: {
        'X-VZ-Internal-Secret': secret,
        'X-VZ-Source-Service': 'vzmedia',
        'X-VZ-User-Email': 'owner@vz.gay',
      },
      body: importFd2,
    }),
    env
  );
  assert.equal(importRes2.status, 200);
  const imported2 = (await importRes2.json()) as {
    ok: boolean;
    duplicate: boolean;
    asset: { id: string };
  };
  assert.equal(imported2.duplicate, true);
  assert.equal(imported2.asset.id, imported1.asset.id);

  // 7. SVG sanitization strips <script> and onload handlers during import
  const dirtySvg =
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><circle cx="10" cy="10" r="5"/></svg>';
  const svgFd = new FormData();
  svgFd.append('file', new File([dirtySvg], 'logo.svg', { type: 'image/svg+xml' }));
  const svgRes = await gateway.fetch(
    new Request('https://internal.vz.gay/internal/v1/media/import', {
      method: 'POST',
      headers: {
        'X-VZ-Internal-Secret': secret,
        'X-VZ-Source-Service': 'vzdesk',
        'X-VZ-User-Email': 'owner@vz.gay',
      },
      body: svgFd,
    }),
    env
  );
  assert.equal(svgRes.status, 201);
  const svgJson = (await svgRes.json()) as { asset: { id: string } };
  const storedSvg = new TextDecoder().decode(r2.objects.get(`media/${svgJson.asset.id}`)?.bytes);
  assert.doesNotMatch(storedSvg, /<script/i);
  assert.doesNotMatch(storedSvg, /onload=/i);
  assert.match(storedSvg, /<circle/);
});

test('Next.js /internal/v1/media/import local fallback enforces auth, anti-SSRF, private visibility & cleans up workspace store', async () => {
  const storePath = path.join(process.cwd(), '.vz-builder-data', 'workspace.store');
  const hadStore = fs.existsSync(storePath);
  const snapshot = hadStore ? fs.readFileSync(storePath) : null;
  const prevSecret = process.env.INTERNAL_RPC_SECRET;
  process.env.INTERNAL_RPC_SECRET = 'local-sandbox-rpc-secret';

  try {
    // 1. Unauthorized
    const unauth = await localMediaImportPost(
      new NextRequest('http://localhost:3000/internal/v1/media/import', { method: 'POST' })
    );
    assert.equal(unauth.status, 401);
    assert.equal(unauth.headers.get('x-robots-tag'), NON_PUBLIC_ROBOTS_HEADER);

    // 2. Anti-SSRF rejection
    const ssrfForm = new FormData();
    ssrfForm.append('url', 'http://127.0.0.1:3000/secret');
    const ssrfRes = await localMediaImportPost(
      new NextRequest('http://localhost:3000/internal/v1/media/import', {
        method: 'POST',
        headers: {
          'x-vz-internal-secret': 'local-sandbox-rpc-secret',
          'x-vz-source-service': 'vzphotos',
          'x-vz-user-email': 'sandbox-import@vz.gay',
        },
        body: ssrfForm,
      })
    );
    assert.equal(ssrfRes.status, 400);

    // 3. Valid PNG import -> strictly private + SHA-256 dedup on second call
    const fd1 = new FormData();
    fd1.append('file', new File([VALID_PNG_BYTES], 'sandbox.png', { type: 'image/png' }));
    const res1 = await localMediaImportPost(
      new NextRequest('http://localhost:3000/internal/v1/media/import', {
        method: 'POST',
        headers: {
          'x-vz-internal-secret': 'local-sandbox-rpc-secret',
          'x-vz-source-service': 'vzphotos',
          'x-vz-user-email': 'sandbox-import@vz.gay',
        },
        body: fd1,
      })
    );
    assert.equal(res1.status, 201);
    const json1 = (await res1.json()) as {
      ok: boolean;
      duplicate: boolean;
      asset: { id: string; visibility: string };
    };
    assert.equal(json1.ok, true);
    assert.equal(json1.duplicate, false);
    assert.equal(json1.asset.visibility, 'private');

    const fd2 = new FormData();
    fd2.append('file', new File([VALID_PNG_BYTES], 'sandbox-dup.png', { type: 'image/png' }));
    const res2 = await localMediaImportPost(
      new NextRequest('http://localhost:3000/internal/v1/media/import', {
        method: 'POST',
        headers: {
          'x-vz-internal-secret': 'local-sandbox-rpc-secret',
          'x-vz-source-service': 'vzphotos',
          'x-vz-user-email': 'sandbox-import@vz.gay',
        },
        body: fd2,
      })
    );
    assert.equal(res2.status, 200);
    const json2 = (await res2.json()) as { duplicate: boolean; asset: { id: string } };
    assert.equal(json2.duplicate, true);
    assert.equal(json2.asset.id, json1.asset.id);
  } finally {
    if (prevSecret === undefined) delete process.env.INTERNAL_RPC_SECRET;
    else process.env.INTERNAL_RPC_SECRET = prevSecret;

    if (hadStore && snapshot) {
      fs.mkdirSync(path.dirname(storePath), { recursive: true });
      fs.writeFileSync(storePath, snapshot);
    } else if (fs.existsSync(storePath)) {
      fs.rmSync(storePath, { force: true });
    }
  }
});

test('5-Worker wrangler.toml files enforce unique names, headless vzbuilder-media (zero media.vz.gay collision) & least-privilege D1 shards', () => {
  const rootToml = fs.readFileSync(path.join(process.cwd(), 'wrangler.toml'), 'utf8');
  const studioToml = fs.readFileSync(
    path.join(process.cwd(), 'workers/engine-studio/wrangler.toml'),
    'utf8'
  );
  const blogToml = fs.readFileSync(
    path.join(process.cwd(), 'workers/engine-blog/wrangler.toml'),
    'utf8'
  );
  const businessToml = fs.readFileSync(
    path.join(process.cwd(), 'workers/engine-business/wrangler.toml'),
    'utf8'
  );
  const mediaToml = fs.readFileSync(
    path.join(process.cwd(), 'workers/media-gateway/wrangler.toml'),
    'utf8'
  );

  assert.match(rootToml, /^name = "vzbuilder"/m);
  assert.match(studioToml, /^name = "vzbuilder-engine-studio"/m);
  assert.match(blogToml, /^name = "vzbuilder-engine-blog"/m);
  assert.match(businessToml, /^name = "vzbuilder-engine-business"/m);
  assert.match(mediaToml, /^name = "vzbuilder-media"/m);

  // Per-service Edge Cache TTLs
  assert.match(studioToml, /EDGE_CACHE_TTL_SECONDS = "120"/);
  assert.match(blogToml, /EDGE_CACHE_TTL_SECONDS = "60"/);
  assert.match(businessToml, /EDGE_CACHE_TTL_SECONDS = "30"/);

  // Least-privilege D1 shards
  assert.match(studioToml, /binding = "BUILDER_STUDIO_DB"/);
  assert.doesNotMatch(studioToml, /BUILDER_BLOG_DB|BUILDER_BUSINESS_DB|BUILDER_MEDIA_DB/);

  assert.match(blogToml, /binding = "BUILDER_BLOG_DB"/);
  assert.doesNotMatch(blogToml, /BUILDER_STUDIO_DB|BUILDER_BUSINESS_DB|BUILDER_MEDIA_DB/);

  assert.match(businessToml, /binding = "BUILDER_BUSINESS_DB"/);
  assert.doesNotMatch(businessToml, /BUILDER_STUDIO_DB|BUILDER_BLOG_DB|BUILDER_MEDIA_DB/);

  // Headless vzbuilder-media: ZERO public routes and NEVER claims media.vz.gay/*
  assert.match(mediaToml, /workers_dev = false/);
  assert.doesNotMatch(mediaToml, /^\s*routes\s*=/m);
  assert.doesNotMatch(mediaToml, /pattern\s*=\s*"media\.vz\.gay/m);
  assert.match(mediaToml, /binding = "BUILDER_MEDIA_R2"/);
  assert.match(mediaToml, /binding = "BUILDER_MEDIA_DB"/);
  assert.match(mediaToml, /R2_PUBLIC_CDN_BASE_URL = "https:\/\/builder\.vz\.cdn\.jajanserver\.biz\.id"/);
});
