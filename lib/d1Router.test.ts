import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMediaDeliveryUrl,
  ensureMediaShardSchema,
  ensureModerationShardSchema,
  ensureSiteShardSchema,
  extractMultiD1Bindings,
  getAllUniqueSiteDbs,
  getBlogAutopostDbs,
  getCandidateDbsForHostname,
  getMediaDbPair,
  getModerationDbPair,
  getMultiD1TopologySummary,
  getSiteShardDbPair,
  normalizeR2PublicCdnBaseUrl,
  resolveShardRoleForHostname,
  resolveShardRoleForService,
  type D1DatabaseLike,
  type D1PreparedStatementLike,
} from './d1Router';
import {
  deleteMediaFromCloudflareD1AndR2,
  findClaimedTenantStatusFromEdge,
  findLegalConsentFromCloudflareEdge,
  findMediaByIdFromEdge,
  findSiteByHostnameFromEdge,
  hydrateMediaStoreFromEdge,
  hydrateWorkspaceStoreFromEdge,
  listAllClaimedHostnames,
  listAuditLogsFromCloudflareEdge,
  removeSiteFromCloudflareEdge,
  resetIsolateMemoryStoreForTests,
  saveAuditLogToCloudflareEdge,
  saveLegalConsentToCloudflareEdge,
  setCloudflareBindingsOverrideForTests,
  syncMediaFoldersToCloudflareEdge,
  syncMediaToCloudflareEdge,
  syncSiteToCloudflareEdge,
} from './serverStore';
import {
  buildCascadeFolderDeletionPlan,
  ensureBuiltInMediaFolders,
  isImmutableBuiltInMediaFolder,
  isReservedBuiltInFolderPath,
} from './mediaManager';
import {
  deleteAbuseReportRecord,
  listAbuseReportRecords,
  saveAbuseReportRecord,
} from './abuseStore';
import type { MediaFolder, SiteMediaAsset, SiteProject } from './types';

interface InMemoryD1Mock extends D1DatabaseLike {
  readonly name: string;
  ddlStatements: string[];
  sites: Map<string, Record<string, unknown>>;
  blogPosts: Map<string, Record<string, unknown>>;
  products: Map<string, Record<string, unknown>>;
  mediaAssets: Map<string, Record<string, unknown>>;
  mediaFolders: Map<string, Record<string, unknown>>;
  abuseReports: Map<string, Record<string, unknown>>;
  auditLogs: Map<string, Record<string, unknown>>;
  legalConsents: Map<string, Record<string, unknown>>;
}

function createInMemoryD1(name: string): InMemoryD1Mock {
  const ddlStatements: string[] = [];
  const sites = new Map<string, Record<string, unknown>>();
  const blogPosts = new Map<string, Record<string, unknown>>();
  const products = new Map<string, Record<string, unknown>>();
  const mediaAssets = new Map<string, Record<string, unknown>>();
  const mediaFolders = new Map<string, Record<string, unknown>>();
  const abuseReports = new Map<string, Record<string, unknown>>();
  const auditLogs = new Map<string, Record<string, unknown>>();
  const legalConsents = new Map<string, Record<string, unknown>>();

  const db: InMemoryD1Mock = {
    name,
    ddlStatements,
    sites,
    blogPosts,
    products,
    mediaAssets,
    mediaFolders,
    abuseReports,
    auditLogs,
    legalConsents,
    prepare(query: string): D1PreparedStatementLike {
      let params: unknown[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...values: unknown[]) {
          params = values;
          return stmt;
        },
        async run() {
          const q = query.trim();
          const upper = q.toUpperCase();
          if (
            upper.startsWith('CREATE TABLE') ||
            upper.startsWith('CREATE INDEX') ||
            upper.startsWith('DROP INDEX') ||
            upper.startsWith('ALTER TABLE')
          ) {
            ddlStatements.push(q);
            return { success: true };
          }

          if (upper.startsWith('INSERT INTO SITES')) {
            const [
              id,
              nameVal,
              service,
              account_mode,
              slug,
              root_domain,
              hostname,
              status,
              owner_sub,
              owner_email,
              seo_title,
              seo_description,
              theme_json,
              blocks_json,
              webhook_enabled,
              rss_enabled,
              monthly_views,
              created_at,
              updated_at,
              published_at,
              payload_json,
              deleted_at,
              purge_at,
              deleted_by,
            ] = params;
            const existing = sites.get(String(id)) ?? {};
            sites.set(String(id), {
              ...existing,
              id,
              name: nameVal,
              service,
              account_mode,
              slug,
              root_domain,
              hostname,
              status,
              owner_sub,
              owner_email,
              seo_title,
              seo_description,
              theme_json,
              blocks_json,
              webhook_enabled,
              rss_enabled,
              monthly_views,
              created_at,
              updated_at,
              published_at,
              ...(params.length >= 24
                ? { payload_json, deleted_at, purge_at, deleted_by }
                : {}),
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (upper.startsWith('UPDATE SITES SET PAYLOAD_JSON')) {
            const [payload_json, deleted_at, purge_at, deleted_by, id] = params;
            const row = sites.get(String(id));
            if (row) {
              row.payload_json = payload_json;
              row.deleted_at = deleted_at;
              row.purge_at = purge_at;
              row.deleted_by = deleted_by;
            }
            return { success: true, meta: { changes: row ? 1 : 0 } };
          }

          if (upper.startsWith('DELETE FROM BLOG_POSTS WHERE SITE_ID = ?')) {
            const siteId = String(params[0]);
            for (const [k, v] of blogPosts.entries()) {
              if (v.site_id === siteId) blogPosts.delete(k);
            }
            return { success: true };
          }

          if (upper.startsWith('INSERT OR REPLACE INTO BLOG_POSTS')) {
            const id = String(params[0]);
            blogPosts.set(id, { id, site_id: params[1], slug: params[2], title: params[3] });
            return { success: true };
          }

          if (upper.startsWith('DELETE FROM MARKETPLACE_PRODUCTS WHERE SITE_ID = ?')) {
            const siteId = String(params[0]);
            for (const [k, v] of products.entries()) {
              if (v.site_id === siteId) products.delete(k);
            }
            return { success: true };
          }

          if (upper.startsWith('INSERT OR REPLACE INTO MARKETPLACE_PRODUCTS')) {
            const id = String(params[0]);
            products.set(id, { id, site_id: params[1], sku: params[2], name: params[3] });
            return { success: true };
          }

          if (upper.startsWith('DELETE FROM SITES WHERE ID = ?')) {
            const deleted = sites.delete(String(params[0]));
            return { success: true, meta: { changes: deleted ? 1 : 0 } };
          }

          if (upper.startsWith('INSERT INTO MEDIA_ASSETS')) {
            const [
              id,
              site_id,
              owner_email,
              filename,
              url,
              mime_type,
              original_mime_type,
              original_bytes,
              compressed_bytes,
              asset_kind,
              visibility,
              shared_with_json,
              metadata_json,
              created_at,
              deleted_at,
              purge_at,
              deleted_by,
            ] = params;
            mediaAssets.set(String(id), {
              id,
              site_id,
              owner_email,
              filename,
              url,
              mime_type,
              original_mime_type,
              original_bytes,
              compressed_bytes,
              asset_kind,
              visibility,
              shared_with_json,
              metadata_json,
              created_at,
              deleted_at,
              purge_at,
              deleted_by,
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (upper.startsWith('DELETE FROM MEDIA_ASSETS WHERE ID = ?')) {
            const deleted = mediaAssets.delete(String(params[0]));
            return { success: true, meta: { changes: deleted ? 1 : 0 } };
          }

          if (upper.startsWith('INSERT INTO ABUSE_REPORTS')) {
            const [ticket_id, category, target_url, reporter_email, details, submitted_at] = params;
            abuseReports.set(String(ticket_id), {
              ticket_id,
              category,
              target_url,
              reporter_email,
              details,
              submitted_at,
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (upper.startsWith('DELETE FROM ABUSE_REPORTS WHERE TICKET_ID = ?')) {
            const deleted = abuseReports.delete(String(params[0]));
            return { success: true, meta: { changes: deleted ? 1 : 0 } };
          }

          if (upper.startsWith('INSERT INTO LEGAL_CONSENTS')) {
            const [email, legal_version, accepted_terms, accepted_privacy, accepted_at, source] =
              params;
            legalConsents.set(String(email), {
              email,
              legal_version,
              accepted_terms,
              accepted_privacy,
              accepted_at,
              source,
            });
            return { success: true, meta: { changes: 1 } };
          }

          if (upper.startsWith('INSERT OR REPLACE INTO SITE_AUDIT_LOGS')) {
            const [
              id,
              job_id,
              site_id,
              site_hostname,
              site_name,
              trigger_type,
              outcome,
              action_type,
              action_label,
              actor_email,
              message,
              executed_at,
            ] = params;
            auditLogs.set(String(id), {
              id,
              job_id,
              site_id,
              site_hostname,
              site_name,
              trigger_type,
              outcome,
              action_type,
              action_label,
              actor_email,
              message,
              executed_at,
            });
            return { success: true, meta: { changes: 1 } };
          }

          return { success: true };
        },
        async first<T = Record<string, unknown>>() {
          const upper = query.trim().toUpperCase();
          if (upper.includes('FROM SITES WHERE HOSTNAME = ?')) {
            const host = String(params[0]).toLowerCase();
            for (const row of sites.values()) {
              if (String(row.hostname || '').toLowerCase() === host) {
                return row as T;
              }
            }
            return null;
          }
          if (upper.includes('FROM MEDIA_ASSETS WHERE ID = ?')) {
            return (mediaAssets.get(String(params[0])) as T) ?? null;
          }
          if (upper.includes('FROM LEGAL_CONSENTS WHERE EMAIL = ?')) {
            const row = legalConsents.get(String(params[0]));
            if (row && String(row.legal_version) === String(params[1])) {
              return row as T;
            }
            return null;
          }
          return null;
        },
        async all<T = Record<string, unknown>>() {
          const upper = query.trim().toUpperCase();
          if (upper.includes('FROM SITES')) {
            return { results: Array.from(sites.values()) as T[] };
          }
          if (upper.includes('FROM MEDIA_ASSETS')) {
            return { results: Array.from(mediaAssets.values()) as T[] };
          }
          if (upper.includes('FROM MEDIA_FOLDERS')) {
            return { results: Array.from(mediaFolders.values()) as T[] };
          }
          if (upper.includes('FROM ABUSE_REPORTS')) {
            return { results: Array.from(abuseReports.values()) as T[] };
          }
          if (upper.includes('FROM SITE_AUDIT_LOGS')) {
            return { results: Array.from(auditLogs.values()) as T[] };
          }
          return { results: [] };
        },
      };
      return stmt;
    },
  };

  return db;
}

function makeSampleSite(overrides: Partial<SiteProject>): SiteProject {
  const now = new Date().toISOString();
  return {
    ...overrides,
    id: overrides.id ?? 'site_test_1',
    name: overrides.name ?? 'Situs Uji',
    service: overrides.service ?? 'builder',
    accountMode: overrides.accountMode ?? 'personal',
    slug: overrides.slug ?? 'uji',
    rootDomain: overrides.rootDomain ?? 'kopi.pw',
    hostname: overrides.hostname ?? 'uji.kopi.pw',
    status: overrides.status ?? 'published',
    ownerEmail: overrides.ownerEmail ?? 'owner@vz.gay',
    seoTitle: overrides.seoTitle ?? 'Situs Uji',
    seoDescription: overrides.seoDescription ?? 'Deskripsi uji',
    theme: overrides.theme ?? {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    blocks: overrides.blocks ?? [],
    posts: overrides.posts ?? [],
    products: overrides.products ?? [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***',
    rssEnabled: true,
    monthlyViews: 10,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    publishedAt: overrides.publishedAt ?? now,
    deletedAt: overrides.deletedAt ?? null,
    purgeAt: overrides.purgeAt ?? null,
    deletedBy: overrides.deletedBy ?? null,
  };
}

test('Multi-D1 Router resolves all 6 modular bindings, hostnames, services, and topology modes accurately', () => {
  const master = createInMemoryD1('vzbuilder-db');
  const studio = createInMemoryD1('vzbuilder-studio-db');
  const blog = createInMemoryD1('vzbuilder-blog-db');
  const business = createInMemoryD1('vzbuilder-business-db');
  const media = createInMemoryD1('vzbuilder-media-db');
  const moderation = createInMemoryD1('vzbuilder-moderation-db');

  const d1 = extractMultiD1Bindings({
    BUILDER_DB: master,
    BUILDER_STUDIO_DB: studio,
    BUILDER_BLOG_DB: blog,
    BUILDER_BUSINESS_DB: business,
    BUILDER_MEDIA_DB: media,
    BUILDER_MODERATION_DB: moderation,
  });

  const summary = getMultiD1TopologySummary(d1);
  assert.equal(summary.totalConfigured, 6);
  assert.equal(summary.mode, 'multi_d1_6');
  assert.equal(resolveShardRoleForService('builder'), 'studio');
  assert.equal(resolveShardRoleForService('blog'), 'blog');
  assert.equal(resolveShardRoleForService('business'), 'business');

  assert.equal(resolveShardRoleForHostname('toko.jajanan.online'), 'business');
  assert.equal(resolveShardRoleForHostname('catatan.kaca.blog'), 'blog');
  assert.equal(resolveShardRoleForHostname('studio.kopi.pw'), 'studio');
  assert.equal(resolveShardRoleForHostname('profil.orgz.top'), 'studio');
  assert.equal(resolveShardRoleForHostname('custom.domain.id'), null);

  assert.deepEqual(getCandidateDbsForHostname(d1, 'catatan.kaca.blog'), [blog, master]);
  assert.deepEqual(getCandidateDbsForHostname(d1, 'toko.jajanan.online'), [business, master]);
  assert.deepEqual(getCandidateDbsForHostname(d1, 'profil.kopi.pw'), [studio, master]);
  assert.deepEqual(getCandidateDbsForHostname(d1, 'brand-custom.id'), [
    master,
    studio,
    blog,
    business,
  ]);
  assert.deepEqual(getAllUniqueSiteDbs(d1), [studio, blog, business, master]);
  assert.deepEqual(getBlogAutopostDbs(d1), [blog, master]);

  const singleOnly = extractMultiD1Bindings({ BUILDER_DB: master });
  assert.equal(getMultiD1TopologySummary(singleOnly).mode, 'single_master_d1');
  assert.equal(getSiteShardDbPair(singleOnly, 'blog').primary, master);
  assert.equal(getSiteShardDbPair(singleOnly, 'blog').isDedicatedShard, false);
  assert.equal(getMediaDbPair(singleOnly).primary, master);
  assert.equal(getModerationDbPair(singleOnly).primary, master);
});

test('Zero-Friction Auto-DDL runs once per D1 isolate instance via WeakSet caching', async () => {
  const studio = createInMemoryD1('studio-ddl');
  const media = createInMemoryD1('media-ddl');
  const moderation = createInMemoryD1('moderation-ddl');

  await ensureSiteShardSchema(studio);
  const firstSiteDdlCount = studio.ddlStatements.length;
  assert.ok(firstSiteDdlCount >= 10);
  await ensureSiteShardSchema(studio);
  assert.equal(studio.ddlStatements.length, firstSiteDdlCount);

  await ensureMediaShardSchema(media);
  const firstMediaDdlCount = media.ddlStatements.length;
  assert.ok(firstMediaDdlCount >= 5);
  await ensureMediaShardSchema(media);
  assert.equal(media.ddlStatements.length, firstMediaDdlCount);

  await ensureModerationShardSchema(moderation);
  const firstModDdlCount = moderation.ddlStatements.length;
  assert.ok(firstModDdlCount >= 5);
  await ensureModerationShardSchema(moderation);
  assert.equal(moderation.ddlStatements.length, firstModDdlCount);
});

test('6-D1 Site Routing: writes to specialist shards, falls back to legacy Master DB, and heals-on-write automatically', async () => {
  const master = createInMemoryD1('vzbuilder-db');
  const studio = createInMemoryD1('vzbuilder-studio-db');
  const blog = createInMemoryD1('vzbuilder-blog-db');
  const business = createInMemoryD1('vzbuilder-business-db');
  const media = createInMemoryD1('vzbuilder-media-db');
  const moderation = createInMemoryD1('vzbuilder-moderation-db');

  try {
    resetIsolateMemoryStoreForTests();
    setCloudflareBindingsOverrideForTests({
      r2: null,
      kv: null,
      db: master,
      d1: { master, studio, blog, business, media, moderation },
    });

    // 1. Seed a legacy Go-Blog site ONLY in Master `vzbuilder-db` (pre-migration state)
    const legacyBlog = makeSampleSite({
      id: 'site_legacy_blog',
      name: 'Blog Lama Master',
      service: 'blog',
      rootDomain: 'kaca.blog',
      slug: 'bloglama',
      hostname: 'bloglama.kaca.blog',
      updatedAt: '2026-11-01T00:00:00.000Z',
    });
    master.sites.set(legacyBlog.id, {
      id: legacyBlog.id,
      hostname: legacyBlog.hostname,
      status: 'published',
      payload_json: JSON.stringify(legacyBlog),
      updated_at: legacyBlog.updatedAt,
    });

    // Fallback read finds legacy site from Master DB even though `BUILDER_BLOG_DB` is still empty
    const foundLegacy = await findSiteByHostnameFromEdge('bloglama.kaca.blog');
    assert.equal(foundLegacy?.id, 'site_legacy_blog');
    assert.equal(blog.sites.size, 0);

    // 2. Heal-on-write: saving the legacy site automatically migrates it into `BUILDER_BLOG_DB`!
    const updatedLegacy = {
      ...legacyBlog,
      name: 'Blog Lama Termigrasi',
      updatedAt: '2026-12-05T01:00:00.000Z',
    };
    const syncRes = await syncSiteToCloudflareEdge(updatedLegacy);
    assert.equal(syncRes.d1Synced, true);
    assert.equal(syncRes.targetShard, 'blog');
    assert.equal(blog.sites.has('site_legacy_blog'), true);
    assert.equal(master.sites.has('site_legacy_blog'), true);
    assert.equal(studio.sites.has('site_legacy_blog'), false);

    // 3. Create a Business Marketplace site -> routes exclusively to `BUILDER_BUSINESS_DB` (+ Master registry)
    const bizSite = makeSampleSite({
      id: 'site_biz_kopi',
      name: 'Kopi Nusantara',
      service: 'business',
      accountMode: 'business',
      rootDomain: 'jajanan.online',
      slug: 'kopinusantara',
      hostname: 'kopinusantara.jajanan.online',
      status: 'draft',
    });
    const bizSync = await syncSiteToCloudflareEdge(bizSite);
    assert.equal(bizSync.targetShard, 'business');
    assert.equal(business.sites.has('site_biz_kopi'), true);
    assert.equal(blog.sites.has('site_biz_kopi'), false);

    // Draft lock works across shards
    assert.equal(
      await findClaimedTenantStatusFromEdge('kopinusantara.jajanan.online'),
      'draft'
    );
    const claimed = await listAllClaimedHostnames();
    assert.ok(claimed.activeHostnames.includes('kopinusantara.jajanan.online'));
    assert.ok(claimed.activeHostnames.includes('bloglama.kaca.blog'));

    // Workspace hydration aggregates sites across all shards
    const hydrated = await hydrateWorkspaceStoreFromEdge();
    assert.ok(hydrated.sites.some((s) => s.id === 'site_legacy_blog' && s.name === 'Blog Lama Termigrasi'));
    assert.ok(hydrated.sites.some((s) => s.id === 'site_biz_kopi'));

    // Permanent delete wipes BOTH specialist shard AND Master registry
    await removeSiteFromCloudflareEdge(bizSite);
    assert.equal(business.sites.has('site_biz_kopi'), false);
    assert.equal(master.sites.has('site_biz_kopi'), false);
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetIsolateMemoryStoreForTests();
  }
});

test('6-D1 Media & Moderation Routing: isolates media_assets, abuse_reports, legal_consents, and site_audit_logs with Master fallback', async () => {
  const master = createInMemoryD1('vzbuilder-db');
  const media = createInMemoryD1('vzbuilder-media-db');
  const moderation = createInMemoryD1('vzbuilder-moderation-db');

  try {
    resetIsolateMemoryStoreForTests();
    setCloudflareBindingsOverrideForTests({
      r2: null,
      kv: null,
      db: master,
      d1: {
        master,
        studio: null,
        blog: null,
        business: null,
        media,
        moderation,
      },
    });

    // Legacy media in Master DB remains readable via fallback while new media writes to `BUILDER_MEDIA_DB`
    master.mediaAssets.set('med_legacy_1', {
      id: 'med_legacy_1',
      site_id: 'site_1',
      owner_email: 'user@vz.gay',
      filename: 'lama.webp',
      url: '/api/media/med_legacy_1',
      mime_type: 'image/webp',
      original_mime_type: 'image/png',
      original_bytes: 1200,
      compressed_bytes: 500,
      asset_kind: 'image',
      visibility: 'public_site',
      shared_with_json: '[]',
      metadata_json: '{}',
      created_at: '2026-10-01T00:00:00.000Z',
    });

    const newAsset: SiteMediaAsset = {
      id: 'med_new_2',
      siteId: 'site_1',
      ownerEmail: 'user@vz.gay',
      filename: 'baru.webp',
      url: '/api/media/med_new_2',
      mimeType: 'image/webp',
      originalMimeType: 'image/png',
      originalBytes: 2400,
      compressedBytes: 800,
      width: 640,
      height: 480,
      preset: 'standard',
      assetKind: 'image',
      visibility: 'public_site',
      sharedWith: [],
      createdAt: '2026-12-05T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    };
    const mediaSync = await syncMediaToCloudflareEdge(newAsset);
    assert.equal(mediaSync.d1Synced, true);
    assert.equal(media.mediaAssets.has('med_new_2'), true);
    assert.equal(master.mediaAssets.has('med_new_2'), false);

    assert.equal((await findMediaByIdFromEdge('med_legacy_1'))?.filename, 'lama.webp');
    assert.equal((await findMediaByIdFromEdge('med_new_2'))?.filename, 'baru.webp');

    const hydrated = await hydrateMediaStoreFromEdge('user@vz.gay');
    assert.ok(hydrated.media?.some((m) => m.id === 'med_legacy_1'));
    assert.ok(hydrated.media?.some((m) => m.id === 'med_new_2'));

    // Permanent delete wipes legacy media from Master DB too
    await deleteMediaFromCloudflareD1AndR2('med_legacy_1');
    assert.equal(master.mediaAssets.has('med_legacy_1'), false);

    // Moderation DB: abuse_reports + legal_consents + site_audit_logs
    const abuseBackend = await saveAbuseReportRecord({
      ticketId: 'VZB-2026-AB12CD',
      category: 'phishing',
      targetUrl: 'https://demo.kopi.pw',
      reporterEmail: 'pelapor@vz.gay',
      details: 'Laporan uji moderasi',
      submittedAt: '2026-12-05T01:00:00.000Z',
    });
    assert.equal(abuseBackend, 'd1');
    assert.equal(moderation.abuseReports.has('VZB-2026-AB12CD'), true);
    assert.equal(master.abuseReports.has('VZB-2026-AB12CD'), false);

    const abuseList = await listAbuseReportRecords();
    assert.equal(abuseList.backend, 'd1');
    assert.equal(abuseList.reports.length, 1);

    const delAbuse = await deleteAbuseReportRecord('VZB-2026-AB12CD');
    assert.equal(delAbuse.deleted, true);
    assert.equal(moderation.abuseReports.size, 0);

    const consentSave = await saveLegalConsentToCloudflareEdge({
      email: 'user@vz.gay',
      legalVersion: '2026-04-01',
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedAt: '2026-12-05T01:00:00.000Z',
      source: 'create_site',
    });
    assert.equal(consentSave.d1Synced, true);
    const consentFound = await findLegalConsentFromCloudflareEdge('user@vz.gay', '2026-04-01');
    assert.equal(consentFound?.email, 'user@vz.gay');

    const auditSave = await saveAuditLogToCloudflareEdge({
      id: 'audit_1',
      jobId: null,
      siteId: 'site_1',
      siteHostname: 'uji.kopi.pw',
      siteName: 'Situs Uji',
      trigger: 'studio',
      outcome: 'success',
      actionType: 'site_published',
      actionLabel: 'Site Published',
      actorEmail: 'user@vz.gay',
      message: 'Dipublikasikan ke multi-D1',
      executedAt: '2026-12-05T01:05:00.000Z',
    });
    assert.equal(auditSave.d1Synced, true);
    const auditLogs = await listAuditLogsFromCloudflareEdge(50);
    assert.equal(auditLogs.length, 1);
    assert.equal(auditLogs[0].id, 'audit_1');
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetIsolateMemoryStoreForTests();
  }
});

test('R2 Public Custom Domain CDN helper strictly enforces HTTPS, blocks private hosts, and never exposes private/shared media', () => {
  assert.equal(
    normalizeR2PublicCdnBaseUrl('https://builder.vz.cdn.jajanserver.biz.id/'),
    'https://builder.vz.cdn.jajanserver.biz.id'
  );
  assert.equal(normalizeR2PublicCdnBaseUrl('http://builder.vz.cdn.jajanserver.biz.id'), null);
  assert.equal(normalizeR2PublicCdnBaseUrl('https://localhost:8787'), null);
  assert.equal(normalizeR2PublicCdnBaseUrl('https://127.0.0.1'), null);
  assert.equal(normalizeR2PublicCdnBaseUrl('https://169.254.169.254'), null);
  assert.equal(normalizeR2PublicCdnBaseUrl(''), null);

  assert.equal(
    buildMediaDeliveryUrl(
      'med_public_99',
      'public_site',
      'https://builder.vz.cdn.jajanserver.biz.id'
    ),
    'https://builder.vz.cdn.jajanserver.biz.id/public/med_public_99'
  );
  assert.equal(
    buildMediaDeliveryUrl(
      'med_private_1',
      'private',
      'https://builder.vz.cdn.jajanserver.biz.id'
    ),
    '/api/media/med_private_1'
  );
  assert.equal(
    buildMediaDeliveryUrl(
      'med_shared_1',
      'shared',
      'https://builder.vz.cdn.jajanserver.biz.id'
    ),
    '/api/media/med_shared_1'
  );
  assert.equal(
    buildMediaDeliveryUrl('med_public_99', 'public_site', null),
    '/api/media/med_public_99'
  );
});

interface BunSqliteStmtLike {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): { changes?: number };
}

interface BunSqliteDbLike {
  query(sql: string): BunSqliteStmtLike;
  close(): void;
}

async function createRealSqliteD1Adapter(): Promise<{
  d1: D1DatabaseLike;
  raw: BunSqliteDbLike;
}> {
  const sqliteModuleName = 'bun:' + 'sqlite';
  const mod = (await import(sqliteModuleName)) as {
    Database: new (filename: string) => BunSqliteDbLike;
  };
  const raw = new mod.Database(':memory:');
  const d1: D1DatabaseLike = {
    prepare(query: string): D1PreparedStatementLike {
      let bound: unknown[] = [];
      const stmt: D1PreparedStatementLike = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async all<T = Record<string, unknown>>() {
          const rows = raw.query(query).all(...bound) as T[];
          return { results: rows };
        },
        async first<T = Record<string, unknown>>() {
          const row = raw.query(query).get(...bound) as T | null | undefined;
          return row ?? null;
        },
        async run() {
          const res = raw.query(query).run(...bound);
          return { success: true, meta: { changes: res?.changes ?? 0 } };
        },
      };
      return stmt;
    },
  };
  return { d1, raw };
}

test('Real SQLite EXPLAIN QUERY PLAN: Auto-DDL creates composite & partial indexes, drops redundant indexes, and eliminates full-table scans', async () => {
  const { d1: siteD1, raw: siteRaw } = await createRealSqliteD1Adapter();
  const { d1: mediaD1, raw: mediaRaw } = await createRealSqliteD1Adapter();
  const { d1: modD1, raw: modRaw } = await createRealSqliteD1Adapter();

  try {
    // Seed legacy redundant indexes first to verify Auto-DDL drops them automatically
    siteRaw.query('CREATE TABLE sites (id TEXT PRIMARY KEY, hostname TEXT UNIQUE, owner_sub TEXT, owner_email TEXT, service TEXT, updated_at TEXT, deleted_at TEXT, purge_at TEXT)').run();
    siteRaw.query('CREATE INDEX idx_sites_hostname ON sites(hostname)').run();
    siteRaw.query('CREATE INDEX idx_sites_owner ON sites(owner_sub)').run();
    siteRaw.query('CREATE INDEX idx_sites_service ON sites(service)').run();
    siteRaw.query('CREATE INDEX idx_sites_purge ON sites(deleted_at, purge_at)').run();

    await ensureSiteShardSchema(siteD1);
    await ensureMediaShardSchema(mediaD1);
    await ensureModerationShardSchema(modD1);

    const getIndexes = (raw: BunSqliteDbLike): string[] =>
      (raw.query("SELECT name FROM sqlite_master WHERE type = 'index'").all() as Array<{ name: string }>).map(
        (r) => r.name
      );

    const siteIndexes = getIndexes(siteRaw);
    assert.equal(siteIndexes.includes('idx_sites_hostname'), false, 'Redundant idx_sites_hostname must be dropped');
    assert.equal(siteIndexes.includes('idx_sites_owner'), false, 'Unused idx_sites_owner must be dropped');
    assert.equal(siteIndexes.includes('idx_sites_service'), false, 'Unused idx_sites_service must be dropped');
    assert.equal(siteIndexes.includes('idx_sites_purge'), false, 'Full-table idx_sites_purge must be replaced by partial index');
    assert.ok(siteIndexes.includes('idx_sites_owner_email_updated'));
    assert.ok(siteIndexes.includes('idx_sites_updated_at'));
    assert.ok(siteIndexes.includes('idx_sites_purge_partial'));
    assert.ok(siteIndexes.includes('idx_site_access_member_email'));
    assert.ok(siteIndexes.includes('idx_blog_posts_site_updated'));
    assert.ok(siteIndexes.includes('idx_blog_posts_public_feed'));
    assert.ok(siteIndexes.includes('idx_marketplace_products_site_pub'));
    assert.ok(siteIndexes.includes('idx_marketplace_products_public'));
    assert.ok(siteIndexes.includes('idx_autopost_due'));
    assert.ok(siteIndexes.includes('idx_autopost_site'));

    const mediaIndexes = getIndexes(mediaRaw);
    assert.ok(mediaIndexes.includes('idx_media_owner_created'));
    assert.ok(mediaIndexes.includes('idx_media_created_at'));
    assert.ok(mediaIndexes.includes('idx_media_purge_partial'));
    assert.ok(mediaIndexes.includes('idx_media_folders_owner_path'));
    assert.ok(mediaIndexes.includes('idx_media_shares_email'));

    const modIndexes = getIndexes(modRaw);
    assert.ok(modIndexes.includes('idx_abuse_submitted_desc'));
    assert.ok(modIndexes.includes('idx_audit_executed_desc'));
    assert.ok(modIndexes.includes('idx_audit_site_time_desc'));

    const explain = (raw: BunSqliteDbLike, sql: string, ...params: unknown[]): string =>
      (
        raw.query(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as Array<{ detail: string }>
      )
        .map((r) => r.detail)
        .join(' | ');

    // 1. Sites by owner_email COLLATE NOCASE + updated_at DESC -> index seek, no temp sort
    const sitesByOwnerPlan = explain(
      siteRaw,
      'SELECT id FROM sites WHERE owner_email = ? COLLATE NOCASE ORDER BY updated_at DESC LIMIT 200',
      'user@vz.gay'
    );
    assert.match(sitesByOwnerPlan, /idx_sites_owner_email_updated/);
    assert.doesNotMatch(sitesByOwnerPlan, /TEMP B-TREE/);

    // 2. Sites unscoped ORDER BY updated_at DESC -> index scan, no temp sort
    const sitesAllPlan = explain(
      siteRaw,
      'SELECT id FROM sites ORDER BY updated_at DESC LIMIT 200'
    );
    assert.match(sitesAllPlan, /idx_sites_updated_at/);
    assert.doesNotMatch(sitesAllPlan, /TEMP B-TREE/);

    // 3. Sites 14-day Recycle Bin purge -> partial index seek
    const sitesPurgePlan = explain(
      siteRaw,
      'SELECT id, hostname FROM sites WHERE deleted_at IS NOT NULL AND purge_at IS NOT NULL AND purge_at <= ? LIMIT 50',
      '2026-12-05T00:00:00.000Z'
    );
    assert.match(sitesPurgePlan, /idx_sites_purge_partial/);

    // 4. Collaborator / transfer lookup -> index seek on site_access_members
    const siteMembersPlan = explain(
      siteRaw,
      'SELECT s.id FROM sites s INNER JOIN site_access_members m ON m.site_id = s.id WHERE m.member_email = ? COLLATE NOCASE',
      'collab@vz.gay'
    );
    assert.match(siteMembersPlan, /idx_site_access_member_email/);

    // 5. Public blog feed & studio blog list -> composite indexes, no temp sort
    const blogPublicPlan = explain(
      siteRaw,
      'SELECT id FROM blog_posts WHERE site_id = ? AND status = ? ORDER BY published_at DESC LIMIT 30',
      'site_1',
      'published'
    );
    assert.match(blogPublicPlan, /idx_blog_posts_public_feed/);
    assert.doesNotMatch(blogPublicPlan, /TEMP B-TREE/);

    const blogStudioPlan = explain(
      siteRaw,
      'SELECT id FROM blog_posts WHERE site_id = ? ORDER BY updated_at DESC LIMIT 50',
      'site_1'
    );
    assert.match(blogStudioPlan, /idx_blog_posts_site_updated/);
    assert.doesNotMatch(blogStudioPlan, /TEMP B-TREE/);

    // 6. Public marketplace catalog -> composite index, no temp sort
    const prodPublicPlan = explain(
      siteRaw,
      'SELECT id FROM marketplace_products WHERE site_id = ? AND status = ? ORDER BY published_at DESC LIMIT 30',
      'site_1',
      'active'
    );
    assert.match(prodPublicPlan, /idx_marketplace_products_public/);
    assert.doesNotMatch(prodPublicPlan, /TEMP B-TREE/);

    // 7. AutoPost due & site cleanup -> indexes
    assert.match(
      explain(siteRaw, 'SELECT id FROM autopost_jobs WHERE status = ? AND scheduled_at <= ? LIMIT 25', 'scheduled', '2026-12-05T00:00:00.000Z'),
      /idx_autopost_due/
    );
    assert.match(
      explain(siteRaw, 'DELETE FROM autopost_jobs WHERE site_id = ?', 'site_1'),
      /idx_autopost_site/
    );

    // 8. Media assets by owner, partial purge, folders (owner + path), and shared media
    const mediaOwnerPlan = explain(
      mediaRaw,
      'SELECT id FROM media_assets WHERE owner_email = ? COLLATE NOCASE ORDER BY created_at DESC LIMIT 500',
      'user@vz.gay'
    );
    assert.match(mediaOwnerPlan, /idx_media_owner_created/);
    assert.doesNotMatch(mediaOwnerPlan, /TEMP B-TREE/);

    const mediaPurgePlan = explain(
      mediaRaw,
      'SELECT id FROM media_assets WHERE deleted_at IS NOT NULL AND purge_at IS NOT NULL AND purge_at <= ? LIMIT 100',
      '2026-12-05T00:00:00.000Z'
    );
    assert.match(mediaPurgePlan, /idx_media_purge_partial/);

    const folderPlan = explain(
      mediaRaw,
      'SELECT id FROM media_folders WHERE owner_email = ? COLLATE NOCASE ORDER BY path ASC LIMIT 200',
      'user@vz.gay'
    );
    assert.match(folderPlan, /idx_media_folders_owner_path/);
    assert.doesNotMatch(folderPlan, /TEMP B-TREE/);

    const mediaSharesPlan = explain(
      mediaRaw,
      'SELECT a.id FROM media_assets a INNER JOIN media_shares ms ON ms.media_id = a.id WHERE ms.shared_email = ? COLLATE NOCASE',
      'guest@vz.gay'
    );
    assert.match(mediaSharesPlan, /idx_media_shares_email/);

    // 9. Moderation DB: abuse_reports DESC & site_audit_logs DESC
    const abusePlan = explain(
      modRaw,
      'SELECT ticket_id FROM abuse_reports ORDER BY submitted_at DESC LIMIT 250'
    );
    assert.match(abusePlan, /idx_abuse_submitted_desc/);
    assert.doesNotMatch(abusePlan, /TEMP B-TREE/);

    const auditPlan = explain(
      modRaw,
      'SELECT id FROM site_audit_logs ORDER BY executed_at DESC LIMIT 50'
    );
    assert.match(auditPlan, /idx_audit_executed_desc/);
    assert.doesNotMatch(auditPlan, /TEMP B-TREE/);
  } finally {
    siteRaw.close();
    mediaRaw.close();
    modRaw.close();
  }
});

test('Real SQLite E2E: SQL owner_email filtering isolates tenants while preserving collaborators, pending transfers, Shared With Me media, and purge cleanup', async () => {
  const { d1: masterD1, raw: masterRaw } = await createRealSqliteD1Adapter();
  const { d1: studioD1, raw: studioRaw } = await createRealSqliteD1Adapter();
  const { d1: mediaD1, raw: mediaRaw } = await createRealSqliteD1Adapter();

  try {
    resetIsolateMemoryStoreForTests();
    setCloudflareBindingsOverrideForTests({
      r2: null,
      kv: null,
      db: masterD1,
      d1: {
        master: masterD1,
        studio: studioD1,
        blog: null,
        business: null,
        media: mediaD1,
        moderation: null,
      },
    });

    const siteAlice = makeSampleSite({
      id: 'site_alice_1',
      name: 'Situs Alice',
      hostname: 'alice.kopi.pw',
      slug: 'alice',
      ownerEmail: 'Alice@VZ.GAY',
      collabShare: {
        shareToken: 'tok_alice_1',
        publicJoinRole: 'viewer',
        updatedAt: '2026-12-05T00:00:00.000Z',
        collaborators: [
          {
            id: 'col_bob',
            email: 'bob@vz.gay',
            role: 'editor',
            invitedAt: '2026-12-05T00:00:00.000Z',
          },
        ],
      },
      ownershipTransfer: {
        pending: {
          id: 'trf_charlie',
          token: 'tok_trf_charlie',
          fromEmail: 'alice@vz.gay',
          toEmail: 'charlie@vz.gay',
          mode: 'invite_accept',
          retainPreviousOwnerAsEditor: false,
          transferSiteMedia: false,
          rotateSecurityTokens: true,
          initiatedByEmail: 'alice@vz.gay',
          createdAt: '2026-12-05T00:00:00.000Z',
          expiresAt: '2026-12-12T00:00:00.000Z',
        },
        history: [],
      },
    });
    const siteOther = makeSampleSite({
      id: 'site_other_2',
      name: 'Situs Orang Lain',
      hostname: 'other.kopi.pw',
      slug: 'other',
      ownerEmail: 'stranger@vz.gay',
    });

    await syncSiteToCloudflareEdge(siteAlice);
    await syncSiteToCloudflareEdge(siteOther);

    // 1. Alice sees ONLY her own site (case-insensitive match via COLLATE NOCASE), never stranger's site
    resetIsolateMemoryStoreForTests();
    const aliceStore = await hydrateWorkspaceStoreFromEdge('alice@vz.gay');
    assert.ok(aliceStore.sites.some((s) => s.id === 'site_alice_1'));
    assert.equal(aliceStore.sites.some((s) => s.id === 'site_other_2'), false);

    // 2. Collaborator Bob sees Alice's shared site via `site_access_members` join, never stranger's site
    resetIsolateMemoryStoreForTests();
    const bobStore = await hydrateWorkspaceStoreFromEdge('bob@vz.gay');
    assert.ok(bobStore.sites.some((s) => s.id === 'site_alice_1'));
    assert.equal(bobStore.sites.some((s) => s.id === 'site_other_2'), false);

    // 3. Pending transfer recipient Charlie sees Alice's site via `site_access_members` join
    resetIsolateMemoryStoreForTests();
    const charlieStore = await hydrateWorkspaceStoreFromEdge('charlie@vz.gay');
    assert.ok(charlieStore.sites.some((s) => s.id === 'site_alice_1'));
    assert.equal(charlieStore.sites.some((s) => s.id === 'site_other_2'), false);

    // 4. Media SQL filtering + "Shared With Me" via `media_shares`
    const aliceSharedMedia: SiteMediaAsset = {
      id: 'med_alice_shared',
      siteId: 'site_alice_1',
      ownerEmail: 'alice@vz.gay',
      filename: 'brosur.webp',
      url: '/api/media/med_alice_shared',
      mimeType: 'image/webp',
      originalMimeType: 'image/png',
      originalBytes: 3000,
      compressedBytes: 900,
      width: 800,
      height: 600,
      preset: 'standard',
      assetKind: 'image',
      visibility: 'shared',
      sharedWith: [
        { email: 'diana@vz.gay', addedAt: '2026-12-05T00:00:00.000Z' },
      ],
      createdAt: '2026-12-05T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    };
    const strangerPrivateMedia: SiteMediaAsset = {
      ...aliceSharedMedia,
      id: 'med_stranger_priv',
      siteId: 'site_other_2',
      ownerEmail: 'stranger@vz.gay',
      filename: 'rahasia.webp',
      url: '/api/media/med_stranger_priv',
      visibility: 'private',
      sharedWith: [],
    };
    await syncMediaToCloudflareEdge(aliceSharedMedia);
    await syncMediaToCloudflareEdge(strangerPrivateMedia);

    resetIsolateMemoryStoreForTests();
    const dianaMedia = await hydrateMediaStoreFromEdge('diana@vz.gay');
    assert.ok(dianaMedia.media?.some((m) => m.id === 'med_alice_shared'));
    assert.equal(dianaMedia.media?.some((m) => m.id === 'med_stranger_priv'), false);

    // 5. Permanent delete cleans up `site_access_members` and `media_shares` cleanly
    await removeSiteFromCloudflareEdge(siteAlice);
    const remainingMembers = studioRaw
      .query('SELECT * FROM site_access_members WHERE site_id = ?')
      .all('site_alice_1');
    assert.equal(remainingMembers.length, 0);

    await deleteMediaFromCloudflareD1AndR2('med_alice_shared');
    const remainingShares = mediaRaw
      .query('SELECT * FROM media_shares WHERE media_id = ?')
      .all('med_alice_shared');
    assert.equal(remainingShares.length, 0);
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetIsolateMemoryStoreForTests();
    masterRaw.close();
    studioRaw.close();
    mediaRaw.close();
  }
});

test('Media Folders: built-in folders (/Artikel, /Brand, /Produk) are strictly immutable while user folders cascade delete across primary D1, fallback D1, and KV', async () => {
  const { d1: masterD1, raw: masterRaw } = await createRealSqliteD1Adapter();
  const { d1: mediaD1, raw: mediaRaw } = await createRealSqliteD1Adapter();
  const kvMap = new Map<string, string>();
  const mockKv = {
    async get(key: string, type?: string) {
      const val = kvMap.get(key) ?? null;
      if (val && type === 'json') return JSON.parse(val);
      return val;
    },
    async put(key: string, value: string) {
      kvMap.set(key, value);
    },
    async delete(key: string) {
      kvMap.delete(key);
    },
    async list(opts?: { prefix?: string; limit?: number }) {
      const prefix = opts?.prefix ?? '';
      return {
        keys: Array.from(kvMap.keys())
          .filter((k) => k.startsWith(prefix))
          .slice(0, opts?.limit ?? 100)
          .map((name) => ({ name })),
      };
    },
  };

  try {
    resetIsolateMemoryStoreForTests();
    setCloudflareBindingsOverrideForTests({
      r2: null,
      kv: mockKv,
      db: masterD1,
      d1: {
        master: masterD1,
        studio: null,
        blog: null,
        business: null,
        media: mediaD1,
        moderation: null,
      },
    });

    const owner = 'nabhan@vz.gay';

    // 1. Built-in immutability checks
    const seeded = ensureBuiltInMediaFolders([], owner);
    assert.equal(seeded.length, 3);
    for (const f of seeded) {
      assert.equal(isImmutableBuiltInMediaFolder(f), true);
      assert.equal(f.isSystemBuiltIn, true);
    }
    assert.equal(isReservedBuiltInFolderPath('/produk'), true);
    assert.equal(isReservedBuiltInFolderPath('/Brand/'), true);
    assert.equal(isReservedBuiltInFolderPath('/Produk/kambing'), false);

    // 2. User-created nested folders (even under built-in /Produk!) are mutable & cascade-deletable
    const userChild: MediaFolder = {
      id: 'fld_kambing',
      name: 'kambing',
      parentId: 'fld_produk',
      path: '/Produk/kambing',
      ownerEmail: owner,
      createdAt: '2026-12-05T10:00:00.000Z',
    };
    const userGrandchild: MediaFolder = {
      id: 'fld_kambing_etawa',
      name: 'etawa',
      parentId: 'fld_kambing',
      path: '/Produk/kambing/etawa',
      ownerEmail: owner,
      createdAt: '2026-12-05T10:01:00.000Z',
    };
    const allFolders = ensureBuiltInMediaFolders([...seeded, userChild, userGrandchild], owner);

    // Built-in folder deletion plan is strictly marked immutable
    const immutablePlan = buildCascadeFolderDeletionPlan(allFolders, [], 'fld_produk', owner);
    assert.equal(immutablePlan?.isImmutable, true);

    // Cascade plan counts subfolders + active owned assets (ignoring already-trashed assets)
    const sampleMedia: SiteMediaAsset[] = [
      {
        id: 'med_kambing_1',
        siteId: 'site_1',
        ownerEmail: owner,
        filename: 'etawa.webp',
        url: '/api/media/med_kambing_1',
        mimeType: 'image/webp',
        originalMimeType: 'image/png',
        originalBytes: 1000,
        compressedBytes: 300,
        width: 400,
        height: 400,
        preset: 'standard',
        folderId: 'fld_kambing_etawa',
        folderPath: '/Produk/kambing/etawa',
        createdAt: '2026-12-05T10:02:00.000Z',
      },
      {
        id: 'med_kambing_trashed',
        siteId: 'site_1',
        ownerEmail: owner,
        filename: 'sudah-hapus.webp',
        url: '/api/media/med_kambing_trashed',
        mimeType: 'image/webp',
        originalMimeType: 'image/png',
        originalBytes: 1000,
        compressedBytes: 300,
        width: 400,
        height: 400,
        preset: 'standard',
        folderId: 'fld_kambing',
        folderPath: '/Produk/kambing',
        deletedAt: '2026-12-05T10:03:00.000Z',
        createdAt: '2026-12-05T10:02:00.000Z',
      },
    ];
    const deletePlan = buildCascadeFolderDeletionPlan(allFolders, sampleMedia, 'fld_kambing', owner);
    assert.ok(deletePlan);
    assert.equal(deletePlan.isImmutable, false);
    assert.equal(deletePlan.affectedSubfolders.length, 1);
    assert.equal(deletePlan.affectedSubfolders[0].id, 'fld_kambing_etawa');
    assert.equal(deletePlan.affectedAssets.length, 1);
    assert.equal(deletePlan.affectedAssets[0].id, 'med_kambing_1');

    // 3. Simulate legacy ghost row in Master DB + primary Media DB, then delete on Device A
    await syncMediaFoldersToCloudflareEdge(allFolders, owner);
    assert.equal(
      masterRaw.query('SELECT id FROM media_folders WHERE id = ?').all('fld_kambing').length,
      1
    );
    assert.equal(
      mediaRaw.query('SELECT id FROM media_folders WHERE id = ?').all('fld_kambing').length,
      1
    );

    const remainingAfterDelete = allFolders.filter(
      (f) => !deletePlan.removedFolderIds.has(f.id)
    );
    const delSync = await syncMediaFoldersToCloudflareEdge(remainingAfterDelete, owner);
    assert.equal(delSync.d1Synced, true);
    assert.equal(delSync.kvSynced, true);

    // Deleted folders must be wiped from BOTH primary Media DB AND legacy Master DB
    assert.equal(
      mediaRaw.query('SELECT id FROM media_folders WHERE id = ?').all('fld_kambing').length,
      0
    );
    assert.equal(
      masterRaw.query('SELECT id FROM media_folders WHERE id = ?').all('fld_kambing').length,
      0
    );
    assert.equal(
      masterRaw.query('SELECT id FROM media_folders WHERE id = ?').all('fld_kambing_etawa').length,
      0
    );

    // 4. Device B cold hydration sees NO deleted folders while all 3 built-in folders remain intact
    resetIsolateMemoryStoreForTests();
    const deviceB = await hydrateMediaStoreFromEdge(owner);
    const paths = (deviceB.mediaFolders ?? []).map((f) => f.path).sort();
    assert.deepEqual(paths, ['/Artikel', '/Brand', '/Produk']);
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetIsolateMemoryStoreForTests();
    masterRaw.close();
    mediaRaw.close();
  }
});
