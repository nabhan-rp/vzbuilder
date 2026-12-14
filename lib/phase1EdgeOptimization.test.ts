import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server';
import { GET as mediaGetHandler } from '../app/api/media/[id]/route';
import {
  buildMediaDeliveryUrl,
  buildR2PrivateMediaKey,
  buildR2PublicMediaKey,
} from './d1Router';
import {
  buildCanonicalTenantCacheUrl,
  isTenantResponseEligibleForEdgeCache,
  prepareTenantEdgeCacheResponses,
  purgeTenantEdgeCache,
  type EdgeCacheLike,
} from './edgeCache';
import {
  NON_PUBLIC_ROBOTS_HEADER,
  shouldAssetBePubliclyMirrored,
} from './mediaDeliverySecurity';
import { createInitialWorkspaceStore } from './seedData';
import {
  deleteMediaBinary,
  ensurePublicMediaMirrorInR2,
  readMediaStream,
  reconcilePublicMediaMirrorsForSite,
  resetIsolateMemoryStoreForTests,
  revokePublicMediaMirrorInR2,
  saveMediaBinary,
  setCloudflareBindingsOverrideForTests,
  syncMediaToCloudflareEdge,
  writeWorkspaceStore,
  type CloudflareKVLike,
  type CloudflareR2BucketLike,
  type CloudflareR2ObjectBodyLike,
} from './serverStore';
import type { SiteMediaAsset, SiteProject } from './types';

function createMockR2Bucket() {
  const objects = new Map<
    string,
    { bytes: Uint8Array; contentType: string; cacheControl?: string }
  >();
  let arrayBufferCalls = 0;

  const bucket: CloudflareR2BucketLike = {
    async put(key, value, options) {
      let buf: Uint8Array;
      if (value instanceof Uint8Array) {
        buf = new Uint8Array(value);
      } else if (value instanceof ArrayBuffer) {
        buf = new Uint8Array(value);
      } else {
        const reader = value.getReader();
        const chunks: Uint8Array[] = [];
        let total = 0;
        while (true) {
          const { done, value: chunk } = await reader.read();
          if (done) break;
          chunks.push(chunk);
          total += chunk.byteLength;
        }
        buf = new Uint8Array(total);
        let offset = 0;
        for (const chunk of chunks) {
          buf.set(chunk, offset);
          offset += chunk.byteLength;
        }
      }
      objects.set(key, {
        bytes: buf,
        contentType: options?.httpMetadata?.contentType || 'application/octet-stream',
        cacheControl: options?.httpMetadata?.cacheControl,
      });
    },
    async head(key) {
      const entry = objects.get(key);
      if (!entry) return null;
      return {
        size: entry.bytes.byteLength,
        etag: `"etag-${key}"`,
        httpMetadata: {
          contentType: entry.contentType,
          cacheControl: entry.cacheControl,
        },
      };
    },
    async get(key): Promise<CloudflareR2ObjectBodyLike | null> {
      const entry = objects.get(key);
      if (!entry) return null;
      const snapshot = new Uint8Array(entry.bytes);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(snapshot);
          controller.close();
        },
      });
      return {
        body: stream,
        size: snapshot.byteLength,
        etag: `"etag-${key}"`,
        httpMetadata: {
          contentType: entry.contentType,
          cacheControl: entry.cacheControl,
        },
        async arrayBuffer() {
          arrayBufferCalls += 1;
          return snapshot.buffer.slice(
            snapshot.byteOffset,
            snapshot.byteOffset + snapshot.byteLength
          );
        },
      };
    },
    async delete(key) {
      objects.delete(key);
    },
  };

  return {
    bucket,
    objects,
    getArrayBufferCalls: () => arrayBufferCalls,
  };
}

function createMockKv(): CloudflareKVLike {
  const store = new Map<string, string>();
  return {
    async get(key, type) {
      const val = store.get(key);
      if (val === undefined) return null;
      return type === 'json' ? JSON.parse(val) : val;
    },
    async put(key, value) {
      store.set(key, value);
    },
    async delete(key) {
      store.delete(key);
    },
    async list(options) {
      const prefix = options?.prefix || '';
      const keys: Array<{ name: string }> = [];
      for (const name of store.keys()) {
        if (name.startsWith(prefix)) keys.push({ name });
      }
      return { keys };
    },
  };
}

function createMockEdgeCache(): { cache: EdgeCacheLike; entries: Map<string, Response> } {
  const entries = new Map<string, Response>();
  const keyOf = (req: Request | string) => (typeof req === 'string' ? req : req.url);
  const cache: EdgeCacheLike = {
    async match(req) {
      const hit = entries.get(keyOf(req));
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) {
      entries.set(keyOf(req), res.clone());
    },
    async delete(req) {
      return entries.delete(keyOf(req));
    },
  };
  return { cache, entries };
}

test('wrangler.toml configures R2_PUBLIC_CDN_BASE_URL and isolates public CDN URLs under /public/<id>', () => {
  const wranglerRaw = fs.readFileSync(path.resolve(process.cwd(), 'wrangler.toml'), 'utf8');
  assert.match(
    wranglerRaw,
    /R2_PUBLIC_CDN_BASE_URL\s*=\s*"https:\/\/builder\.vz\.cdn\.jajanserver\.biz\.id"/
  );
  assert.equal(buildR2PrivateMediaKey('med_abc_123'), 'media/med_abc_123');
  assert.equal(buildR2PublicMediaKey('med_abc_123'), 'public/med_abc_123');
  assert.equal(
    buildMediaDeliveryUrl('med_abc_123', 'public_site', 'https://builder.vz.cdn.jajanserver.biz.id'),
    'https://builder.vz.cdn.jajanserver.biz.id/public/med_abc_123'
  );
  assert.equal(
    buildMediaDeliveryUrl('med_abc_123', 'private', 'https://builder.vz.cdn.jajanserver.biz.id'),
    '/api/media/med_abc_123'
  );
});

test('Zero-buffer R2 streaming reads obj.body directly without arrayBuffer() and disables production isolate RAM cache', async () => {
  const mockR2 = createMockR2Bucket();
  const mockKv = createMockKv();
  resetIsolateMemoryStoreForTests();
  setCloudflareBindingsOverrideForTests({
    r2: mockR2.bucket,
    kv: mockKv,
    db: null,
    r2PublicCdnBaseUrl: 'https://builder.vz.cdn.jajanserver.biz.id',
  });

  try {
    const sampleBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const asset: SiteMediaAsset = {
      id: 'med_stream_test_1',
      siteId: 'site_1',
      ownerEmail: 'owner@vz.gay',
      filename: 'hero.png',
      url: '/api/media/med_stream_test_1',
      mimeType: 'image/png',
      originalMimeType: 'image/png',
      originalBytes: sampleBytes.byteLength,
      compressedBytes: sampleBytes.byteLength,
      width: 100,
      height: 100,
      preset: 'standard',
      assetKind: 'image',
      visibility: 'private',
      sharedWith: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      purgeAt: null,
      deletedBy: null,
    };

    const backend = await saveMediaBinary(asset, sampleBytes);
    assert.equal(backend, 'r2');

    // Stored ONLY in private vault (`media/<id>`), NOT in `public/<id>`
    assert.equal(mockR2.objects.has('media/med_stream_test_1'), true);
    assert.equal(mockR2.objects.has('public/med_stream_test_1'), false);

    // Production isolate RAM cache MUST remain empty when R2 is bound
    assert.equal(globalThis.__vzBuilderMediaMemory?.size ?? 0, 0);

    // readMediaStream returns direct ReadableStream without invoking arrayBuffer()
    const streamed = await readMediaStream('med_stream_test_1');
    assert.ok(streamed);
    assert.equal(streamed.backend, 'r2');
    assert.ok(streamed.stream instanceof ReadableStream);
    assert.equal(mockR2.getArrayBufferCalls(), 0);

    const received = new Uint8Array(await new Response(streamed.stream).arrayBuffer());
    assert.deepEqual(received, sampleBytes);
    assert.equal(mockR2.getArrayBufferCalls(), 0);
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetIsolateMemoryStoreForTests();
  }
});

test('GET /api/media/[id] blocks unpublished/private/trashed assets with anti-crawler headers and only redirects actively published assets to /public/<id>', async () => {
  const workspaceStorePath = path.resolve(process.cwd(), '.vz-builder-data', 'workspace.store');
  const previousWorkspaceStoreRaw = fs.existsSync(workspaceStorePath)
    ? fs.readFileSync(workspaceStorePath)
    : null;

  const mockR2 = createMockR2Bucket();
  const mockKv = createMockKv();
  resetIsolateMemoryStoreForTests();
  setCloudflareBindingsOverrideForTests({
    r2: mockR2.bucket,
    kv: mockKv,
    db: null,
    r2PublicCdnBaseUrl: 'https://builder.vz.cdn.jajanserver.biz.id',
  });

  try {
    const store = createInitialWorkspaceStore();
    const assetId = 'med_lifecycle_99';
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 8, 7]);
    const baseAsset: SiteMediaAsset = {
      id: assetId,
      siteId: store.sites[0].id,
      ownerEmail: 'creator@vz.gay',
      filename: 'banner.png',
      url: `/api/media/${assetId}`,
      mimeType: 'image/png',
      originalMimeType: 'image/png',
      originalBytes: pngBytes.byteLength,
      compressedBytes: pngBytes.byteLength,
      width: 400,
      height: 200,
      preset: 'standard',
      assetKind: 'image',
      visibility: 'public_site',
      sharedWith: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      deletedAt: null,
      purgeAt: null,
      deletedBy: null,
    };

    // 1. Draft site references the asset (even with visibility='public_site') -> MUST NOT be publicly downloadable!
    const draftSite: SiteProject = {
      ...store.sites[0],
      status: 'draft',
      deletedAt: null,
      blocks: [
        {
          ...store.sites[0].blocks[0],
          visible: true,
          imageUrl: `/api/media/${assetId}`,
        },
      ],
    };
    store.sites = [draftSite];
    store.media = [baseAsset];
    writeWorkspaceStore(store);
    await saveMediaBinary(baseAsset, pngBytes);
    await syncMediaToCloudflareEdge(baseAsset);

    assert.equal(shouldAssetBePubliclyMirrored(baseAsset, store.sites), false);
    assert.equal(mockR2.objects.has(`public/${assetId}`), false);

    const anonReq = new NextRequest(`https://builder.vz.gay/api/media/${assetId}`);
    const draftRes = await mediaGetHandler(anonReq, { params: Promise.resolve({ id: assetId }) });
    assert.equal(draftRes.status, 403);
    assert.equal(draftRes.headers.get('x-robots-tag'), NON_PUBLIC_ROBOTS_HEADER);
    assert.match(draftRes.headers.get('cache-control') || '', /private.*no-store/);
    assert.equal(mockR2.objects.has(`public/${assetId}`), false);

    // 2. Site is published -> mirror created under `public/<id>`, anonymous request gets 302 to R2 CDN /public/<id>
    const publishedSite: SiteProject = {
      ...draftSite,
      status: 'published',
      publishedAt: new Date().toISOString(),
    };
    store.sites = [publishedSite];
    writeWorkspaceStore(store);
    const pubSync = await reconcilePublicMediaMirrorsForSite(publishedSite, store.sites, draftSite);
    assert.equal(pubSync.publishedCount, 1);
    assert.equal(mockR2.objects.has(`public/${assetId}`), true);

    const liveRes = await mediaGetHandler(anonReq, { params: Promise.resolve({ id: assetId }) });
    assert.equal(liveRes.status, 302);
    assert.equal(
      liveRes.headers.get('location'),
      `https://builder.vz.cdn.jajanserver.biz.id/public/${assetId}`
    );
    assert.equal(liveRes.headers.get('x-vz-media-delivery'), 'r2-cdn');

    // 3. Asset switched to `private` -> `public/<id>` immediately revoked & anonymous download gets 403 + noindex/noai
    const privateAsset: SiteMediaAsset = { ...baseAsset, visibility: 'private' };
    store.media = [privateAsset];
    writeWorkspaceStore(store);
    await syncMediaToCloudflareEdge(privateAsset);
    assert.equal(mockR2.objects.has(`public/${assetId}`), false);

    const privRes = await mediaGetHandler(anonReq, { params: Promise.resolve({ id: assetId }) });
    assert.equal(privRes.status, 403);
    assert.equal(privRes.headers.get('x-robots-tag'), NON_PUBLIC_ROBOTS_HEADER);

    // 4. Re-enable public_site then revert site to draft -> `public/<id>` immediately revoked
    store.media = [baseAsset];
    writeWorkspaceStore(store);
    await syncMediaToCloudflareEdge(baseAsset);
    assert.equal(await ensurePublicMediaMirrorInR2(baseAsset), true);
    assert.equal(mockR2.objects.has(`public/${assetId}`), true);

    const revertedDraft: SiteProject = { ...publishedSite, status: 'draft' };
    store.sites = [revertedDraft];
    writeWorkspaceStore(store);
    const unpubSync = await reconcilePublicMediaMirrorsForSite(
      revertedDraft,
      store.sites,
      publishedSite
    );
    assert.equal(unpubSync.revokedCount, 1);
    assert.equal(mockR2.objects.has(`public/${assetId}`), false);

    // 5. Permanent delete removes BOTH `media/<id>` and `public/<id>`
    await ensurePublicMediaMirrorInR2(baseAsset);
    await deleteMediaBinary(assetId);
    assert.equal(mockR2.objects.has(`media/${assetId}`), false);
    assert.equal(mockR2.objects.has(`public/${assetId}`), false);
    await revokePublicMediaMirrorInR2(assetId);
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetIsolateMemoryStoreForTests();
    if (previousWorkspaceStoreRaw !== null) {
      fs.mkdirSync(path.dirname(workspaceStorePath), { recursive: true });
      fs.writeFileSync(workspaceStorePath, previousWorkspaceStoreRaw);
    } else if (fs.existsSync(workspaceStorePath)) {
      fs.unlinkSync(workspaceStorePath);
    }
  }
});

test('Edge Cache (caches.default) normalizes keys by effectiveHost, blocks draft/423/404 caching, and auto-purges HTML + RSS + Sitemap + Favicon', async () => {
  // 1. Canonical cache key anchored to effectiveHost, stripping tracking params & bypassing ?nocache=1
  assert.equal(
    buildCanonicalTenantCacheUrl(
      'catatan.kaca.blog',
      new URL('https://builder.vz.gay/post/hello/?utm_source=x&fbclid=123&lang=id')
    ),
    'https://catatan.kaca.blog/post/hello?lang=id'
  );
  assert.equal(
    buildCanonicalTenantCacheUrl('catatan.kaca.blog', new URL('https://catatan.kaca.blog/rss.xml')),
    'https://catatan.kaca.blog/rss.xml'
  );
  assert.equal(
    buildCanonicalTenantCacheUrl(
      'catatan.kaca.blog',
      new URL('https://catatan.kaca.blog/sitemap.xml')
    ),
    'https://catatan.kaca.blog/sitemap.xml'
  );
  assert.equal(
    buildCanonicalTenantCacheUrl(
      'catatan.kaca.blog',
      new URL('https://catatan.kaca.blog/favicon.ico')
    ),
    'https://catatan.kaca.blog/favicon.ico'
  );
  assert.equal(
    buildCanonicalTenantCacheUrl('catatan.kaca.blog', new URL('https://catatan.kaca.blog/?nocache=1')),
    null
  );
  assert.equal(
    buildCanonicalTenantCacheUrl('catatan.kaca.blog', new URL('https://catatan.kaca.blog/api/media/x')),
    null
  );

  // 2. Strict eligibility checks: ONLY 200 OK active HTML / RSS / Sitemap / Favicon
  const activeHtml = new Response('<html>ok</html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-VZ-Tenant-Status': 'active' },
  });
  const lockedDraft = new Response('<html>draft</html>', {
    status: 423,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-VZ-Tenant-Status': 'claimed-draft' },
  });
  const unclaimed404 = new Response('<html>404</html>', {
    status: 404,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-VZ-Tenant-Status': 'unclaimed' },
  });
  const htmlNoStatus = new Response('<html>unknown</html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
  const rss200 = new Response('<rss/>', {
    status: 200,
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
  const favicon200 = new Response(new Uint8Array([1, 2, 3]), {
    status: 200,
    headers: { 'Content-Type': 'image/png' },
  });

  assert.equal(isTenantResponseEligibleForEdgeCache('/', activeHtml), true);
  assert.equal(isTenantResponseEligibleForEdgeCache('/', lockedDraft), false);
  assert.equal(isTenantResponseEligibleForEdgeCache('/', unclaimed404), false);
  assert.equal(isTenantResponseEligibleForEdgeCache('/', htmlNoStatus), false);
  assert.equal(isTenantResponseEligibleForEdgeCache('/rss.xml', rss200), true);
  assert.equal(isTenantResponseEligibleForEdgeCache('/favicon.ico', favicon200), true);

  // 3. Cache preparation & Auto-purge across wildcard host, previous host, custom domain, HTML, RSS, Sitemap, Favicon
  const { cache, entries } = createMockEdgeCache();
  const { cacheEntry, clientResponse } = prepareTenantEdgeCacheResponses(activeHtml, 60);
  assert.equal(clientResponse.headers.get('x-vz-edge-cache'), 'MISS');
  assert.equal(cacheEntry.headers.get('x-vz-edge-cache'), 'HIT');
  assert.match(cacheEntry.headers.get('cache-control') || '', /s-maxage=60/);

  await cache.put(new Request('https://catatan.kaca.blog/'), cacheEntry);
  await cache.put(new Request('https://catatan.kaca.blog/rss.xml'), rss200.clone());
  await cache.put(new Request('https://catatan.kaca.blog/sitemap.xml'), rss200.clone());
  await cache.put(new Request('https://catatan.kaca.blog/favicon.ico'), favicon200.clone());
  await cache.put(new Request('https://catatan.kaca.blog/post/halo-dunia'), cacheEntry.clone());
  await cache.put(new Request('https://blog.customdomain.id/'), cacheEntry.clone());
  await cache.put(new Request('https://lama.kaca.blog/'), cacheEntry.clone());
  await cache.put(new Request('https://other-tenant.kaca.blog/'), cacheEntry.clone());

  const purgeRes = await purgeTenantEdgeCache(
    {
      hostname: 'catatan.kaca.blog',
      customDomains: [
        {
          id: 'cd_1',
          hostname: 'blog.customdomain.id',
          domainKind: 'subdomain',
          status: 'verified',
          dnsTarget: 'cname.jajanserver.web.id',
          sslStatus: 'active',
          addedAt: new Date().toISOString(),
        },
      ],
      pages: [],
      posts: [
        {
          id: 'p1',
          slug: 'halo-dunia',
          title: 'Halo',
          excerpt: '',
          content: '',
          authorName: 'A',
          tags: [],
          status: 'published',
          publishedAt: new Date().toISOString(),
          scheduledAt: null,
          source: 'manual',
          updatedAt: new Date().toISOString(),
        },
      ],
    },
    { previousHostname: 'lama.kaca.blog', cache }
  );

  assert.equal(purgeRes.purgedCount, 7);
  assert.equal(entries.has('https://catatan.kaca.blog/'), false);
  assert.equal(entries.has('https://catatan.kaca.blog/rss.xml'), false);
  assert.equal(entries.has('https://catatan.kaca.blog/sitemap.xml'), false);
  assert.equal(entries.has('https://catatan.kaca.blog/favicon.ico'), false);
  assert.equal(entries.has('https://catatan.kaca.blog/post/halo-dunia'), false);
  assert.equal(entries.has('https://blog.customdomain.id/'), false);
  assert.equal(entries.has('https://lama.kaca.blog/'), false);
  // Unrelated tenant cache MUST remain untouched!
  assert.equal(entries.has('https://other-tenant.kaca.blog/'), true);
});
