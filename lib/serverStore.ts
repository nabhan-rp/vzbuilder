import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT,
  DEFAULT_BLOG_FIXED_CAP_FALLBACK,
  LEGACY_BLOG_DAILY_FAIR_USE_LIMIT,
} from './domainRules';
import { isEligibleForAutoPurge } from './recycleBin';
import { createInitialWorkspaceStore } from './seedData';
import type { SiteMediaAsset, SiteProject, WorkspaceStoreData } from './types';

const STORE_DIR = path.resolve(process.cwd(), '.vz-builder-data');
const STORE_FILE = path.resolve(STORE_DIR, 'workspace.store');
const MEDIA_DIR = path.resolve(STORE_DIR, 'media');

interface StoredBinaryMedia {
  bytes: Uint8Array;
  mimeType: string;
}

declare global {
  var __vzBuilderMemoryStore: WorkspaceStoreData | undefined;
  var __vzBuilderMediaMemory: Map<string, StoredBinaryMedia> | undefined;
}

function getMediaMemoryMap(): Map<string, StoredBinaryMedia> {
  if (!globalThis.__vzBuilderMediaMemory) {
    globalThis.__vzBuilderMediaMemory = new Map<string, StoredBinaryMedia>();
  }
  return globalThis.__vzBuilderMediaMemory;
}

function assertConfinedPath(targetPath: string, baseDir: string = STORE_DIR): void {
  const normalizedTarget = path.resolve(targetPath);
  const normalizedDir = path.resolve(baseDir);
  if (!normalizedTarget.startsWith(normalizedDir + path.sep)) {
    throw new Error('Path traversal rejected');
  }
}

function cloneStore(data: WorkspaceStoreData): WorkspaceStoreData {
  return JSON.parse(JSON.stringify(data)) as WorkspaceStoreData;
}

function normalizeBlogSitesQuota(sites: SiteProject[]): {
  sites: SiteProject[];
  upgraded: boolean;
} {
  let upgraded = false;
  const next = sites.map((s) => {
    if (s.service !== 'blog') return s;
    const cfg = s.blogLimitConfig;
    if (!cfg || cfg.dailyFairUseLimit === LEGACY_BLOG_DAILY_FAIR_USE_LIMIT) {
      upgraded = true;
      return {
        ...s,
        blogLimitConfig: {
          mode: cfg?.mode ?? 'unlimited_fair_use',
          dailyFairUseLimit: DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT,
          maxTotalPosts: cfg?.maxTotalPosts ?? DEFAULT_BLOG_FIXED_CAP_FALLBACK,
        },
      };
    }
    return s;
  });
  return { sites: next, upgraded };
}

export function readWorkspaceStore(): WorkspaceStoreData {
  // 1. Prefer persisted local file store in Node.js environments
  try {
    assertConfinedPath(STORE_FILE);
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<WorkspaceStoreData>;
      if (Array.isArray(parsed.sites) && Array.isArray(parsed.jobs)) {
        const missingCatatanCollab = parsed.sites.some(
          (s) => s.id === 'site_blog_catatan' && !s.collabShare
        );
        const quotaMigration = normalizeBlogSitesQuota(parsed.sites);
        const needsBackfill =
          !Array.isArray(parsed.mediaFolders) ||
          !Array.isArray(parsed.analyticsEvents) ||
          !Array.isArray(parsed.communityTemplates) ||
          !Array.isArray(parsed.legalConsents) ||
          missingCatatanCollab ||
          quotaMigration.upgraded;
        const seedFallback = needsBackfill ? createInitialWorkspaceStore() : null;
        const backfilledSites =
          missingCatatanCollab && seedFallback
            ? quotaMigration.sites.map((s) => {
                if (s.id === 'site_blog_catatan' && !s.collabShare) {
                  const seedCatatan = seedFallback.sites.find((st) => st.id === 'site_blog_catatan');
                  return { ...s, collabShare: seedCatatan?.collabShare };
                }
                return s;
              })
            : quotaMigration.sites;
        const loaded: WorkspaceStoreData = {
          sites: backfilledSites,
          jobs: parsed.jobs,
          logs: Array.isArray(parsed.logs) ? parsed.logs : [],
          abuseReports: Array.isArray(parsed.abuseReports) ? parsed.abuseReports : [],
          media: Array.isArray(parsed.media) ? parsed.media : [],
          mediaFolders: Array.isArray(parsed.mediaFolders)
            ? parsed.mediaFolders
            : seedFallback?.mediaFolders ?? [],
          shortlinks: Array.isArray(parsed.shortlinks) ? parsed.shortlinks : [],
          analyticsEvents: Array.isArray(parsed.analyticsEvents)
            ? parsed.analyticsEvents
            : seedFallback?.analyticsEvents ?? [],
          communityTemplates: Array.isArray(parsed.communityTemplates)
            ? parsed.communityTemplates
            : seedFallback?.communityTemplates ?? [],
          legalConsents: Array.isArray(parsed.legalConsents)
            ? parsed.legalConsents
            : [],
        };
        globalThis.__vzBuilderMemoryStore = cloneStore(loaded);
        if (needsBackfill) {
          writeWorkspaceStore(loaded);
        }
        return loaded;
      }
    }
  } catch {
    // Expected in read-only edge runtimes (Cloudflare Workers) without filesystem access
  }

  // 2. Fallback to isolate in-memory store for Cloudflare Workers runtime
  if (globalThis.__vzBuilderMemoryStore) {
    const mem = cloneStore(globalThis.__vzBuilderMemoryStore);
    const quotaMigration = normalizeBlogSitesQuota(mem.sites);
    return {
      ...mem,
      sites: quotaMigration.sites,
      media: Array.isArray(mem.media) ? mem.media : [],
      mediaFolders: Array.isArray(mem.mediaFolders) ? mem.mediaFolders : [],
      shortlinks: Array.isArray(mem.shortlinks) ? mem.shortlinks : [],
      analyticsEvents: Array.isArray(mem.analyticsEvents) ? mem.analyticsEvents : [],
      communityTemplates: Array.isArray(mem.communityTemplates)
        ? mem.communityTemplates
        : [],
      legalConsents: Array.isArray(mem.legalConsents) ? mem.legalConsents : [],
    };
  }

  // 3. Initialize clean seed store
  const initialSeed = createInitialWorkspaceStore();
  const initialQuota = normalizeBlogSitesQuota(initialSeed.sites);
  const initial: WorkspaceStoreData = {
    ...initialSeed,
    sites: initialQuota.sites,
    media: Array.isArray(initialSeed.media) ? initialSeed.media : [],
    mediaFolders: Array.isArray(initialSeed.mediaFolders)
      ? initialSeed.mediaFolders
      : [],
    shortlinks: Array.isArray(initialSeed.shortlinks) ? initialSeed.shortlinks : [],
    analyticsEvents: Array.isArray(initialSeed.analyticsEvents)
      ? initialSeed.analyticsEvents
      : [],
    communityTemplates: Array.isArray(initialSeed.communityTemplates)
      ? initialSeed.communityTemplates
      : [],
    legalConsents: Array.isArray(initialSeed.legalConsents)
      ? initialSeed.legalConsents
      : [],
  };
  globalThis.__vzBuilderMemoryStore = cloneStore(initial);
  writeWorkspaceStore(initial);
  return initial;
}

export function writeWorkspaceStore(data: WorkspaceStoreData): void {
  const normalized: WorkspaceStoreData = {
    ...data,
    media: Array.isArray(data.media) ? data.media : [],
    mediaFolders: Array.isArray(data.mediaFolders) ? data.mediaFolders : [],
    shortlinks: Array.isArray(data.shortlinks) ? data.shortlinks : [],
    analyticsEvents: Array.isArray(data.analyticsEvents)
      ? data.analyticsEvents.slice(-5000)
      : [],
    communityTemplates: Array.isArray(data.communityTemplates)
      ? data.communityTemplates
      : [],
    legalConsents: Array.isArray(data.legalConsents)
      ? data.legalConsents.slice(-2000)
      : [],
  };
  globalThis.__vzBuilderMemoryStore = cloneStore(normalized);
  try {
    assertConfinedPath(STORE_FILE);
    if (!fs.existsSync(STORE_DIR)) {
      fs.mkdirSync(STORE_DIR, { recursive: true });
    }
    const tempFile = path.resolve(STORE_DIR, `workspace.${Date.now()}.tmp`);
    assertConfinedPath(tempFile);
    fs.writeFileSync(tempFile, JSON.stringify(normalized, null, 2), 'utf8');
    fs.renameSync(tempFile, STORE_FILE);
  } catch {
    // Ignore read-only filesystem errors in Cloudflare Workers (memory cache remains updated)
  }
}

/**
 * Inspects leading magic bytes of an uploaded binary buffer to verify it is truly
 * a safe raster image format (WebP, AVIF, JPEG XL, PNG, JPEG, or GIF).
 */
export function detectSafeImageMagicMime(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;

  // JPEG XL bare codestream: FF 0A
  if (bytes[0] === 0xff && bytes[1] === 0x0a) {
    return 'image/jxl';
  }

  // JPEG XL ISO-BMFF container: 00 00 00 0C 4A 58 4C 20 0D 0A 87 0A
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x00 &&
    bytes[3] === 0x0c &&
    bytes[4] === 0x4a &&
    bytes[5] === 0x58 &&
    bytes[6] === 0x4c &&
    bytes[7] === 0x20
  ) {
    return 'image/jxl';
  }

  if (bytes.length < 12) return null;

  // WebP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  // AVIF / ISO-BMFF: .... "ftyp" ("avif" | "avis" | "mif1")
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return 'image/avif';
    }
    if (brand === 'jxl ') {
      return 'image/jxl';
    }
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // GIF: "GIF8"
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }

  return null;
}

/**
 * Inspects binary magic header for PDF (%PDF-).
 */
export function detectSafePdfMagicMime(bytes: Uint8Array): string | null {
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  ) {
    return 'application/pdf';
  }
  return null;
}

/**
 * Inspects leading magic bytes of an uploaded audio binary buffer to verify
 * it is a real audio format (MP3, WAV, OGG, WebM/Opus, M4A/MP4, or AAC/ADTS).
 */
export function detectSafeAudioMagicMime(bytes: Uint8Array): string | null {
  if (bytes.length < 4) return null;

  // MP3 with ID3 tag: "ID3"
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return 'audio/mpeg';
  }

  // MP3 / AAC ADTS raw frame sync: 0xFF 0xE0..0xFF
  if (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) {
    // ADTS AAC has layer bits == 00 (bytes[1] & 0x06 === 0)
    if ((bytes[1] & 0x06) === 0x00) {
      return 'audio/aac';
    }
    return 'audio/mpeg';
  }

  // OGG / Opus: "OggS"
  if (
    bytes[0] === 0x4f &&
    bytes[1] === 0x67 &&
    bytes[2] === 0x67 &&
    bytes[3] === 0x53
  ) {
    return 'audio/ogg';
  }

  // WebM / EBML: 1A 45 DF A3
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return 'audio/webm';
  }

  if (bytes.length < 12) return null;

  // WAV: "RIFF" .... "WAVE"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    return 'audio/wav';
  }

  // M4A / MP4 audio: .... "ftyp" ("M4A " | "M4B " | "isom" | "mp42" | "mp41")
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (['M4A ', 'M4B ', 'isom', 'mp42', 'mp41'].includes(brand)) {
      return 'audio/mp4';
    }
  }

  return null;
}

interface CloudflareR2BucketLike {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: {
      httpMetadata?: { contentType?: string; cacheControl?: string };
      customMetadata?: Record<string, string>;
    }
  ): Promise<unknown>;
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    httpMetadata?: { contentType?: string };
  } | null>;
  delete(key: string): Promise<void>;
}

interface CloudflareKVLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string; limit?: number }): Promise<{ keys: Array<{ name: string }> }>;
}

interface CloudflareD1StatementLike {
  bind(...values: unknown[]): CloudflareD1StatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

interface CloudflareD1Like {
  prepare(query: string): CloudflareD1StatementLike;
}

interface CloudflareBindings {
  r2: CloudflareR2BucketLike | null;
  kv: CloudflareKVLike | null;
  db: CloudflareD1Like | null;
}

async function getCloudflareBindings(): Promise<CloudflareBindings> {
  try {
    const cf = await import('@opennextjs/cloudflare');
    if (typeof cf.getCloudflareContext === 'function') {
      const ctx = await cf.getCloudflareContext({ async: true });
      const env = ctx?.env as Record<string, unknown> | undefined;
      const r2 = env?.BUILDER_MEDIA_R2 as CloudflareR2BucketLike | undefined;
      const kv = env?.TENANT_ROUTING_KV as CloudflareKVLike | undefined;
      const db = env?.BUILDER_DB as CloudflareD1Like | undefined;
      return {
        r2: r2 && typeof r2.put === 'function' && typeof r2.get === 'function' ? r2 : null,
        kv: kv && typeof kv.get === 'function' && typeof kv.put === 'function' ? kv : null,
        db: db && typeof db.prepare === 'function' ? db : null,
      };
    }
  } catch {
    // Not running inside Cloudflare Workers
  }
  return { r2: null, kv: null, db: null };
}

async function getOptionalR2Bucket(): Promise<CloudflareR2BucketLike | null> {
  const { r2 } = await getCloudflareBindings();
  return r2;
}

function sanitizeMediaId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export async function saveMediaBinary(
  asset: SiteMediaAsset,
  bytes: Uint8Array
): Promise<'r2' | 'local' | 'memory'> {
  const safeId = sanitizeMediaId(asset.id);
  const r2Key = `media/${safeId}`;

  // 1. Prefer Cloudflare R2 bucket when bound in production
  const r2 = await getOptionalR2Bucket();
  if (r2) {
    await r2.put(r2Key, bytes, {
      httpMetadata: {
        contentType: asset.mimeType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
      customMetadata: {
        siteId: asset.siteId,
        filename: asset.filename,
        preset: asset.preset,
      },
    });
    return 'r2';
  }

  // 2. Always keep in memory map (for Workers isolate fallback & fast local reads)
  const mem = getMediaMemoryMap();
  mem.set(safeId, { bytes, mimeType: asset.mimeType });
  // Keep memory cache bounded to 60 images in isolate fallback
  if (mem.size > 60) {
    const oldestKey = mem.keys().next().value;
    if (oldestKey) mem.delete(oldestKey);
  }

  // 3. Persist to local filesystem when writable (Node.js dev/preview)
  try {
    if (!fs.existsSync(MEDIA_DIR)) {
      fs.mkdirSync(MEDIA_DIR, { recursive: true });
    }
    const binPath = path.resolve(MEDIA_DIR, `${safeId}.bin`);
    const metaPath = path.resolve(MEDIA_DIR, `${safeId}.meta`);
    assertConfinedPath(binPath, MEDIA_DIR);
    assertConfinedPath(metaPath, MEDIA_DIR);
    fs.writeFileSync(binPath, bytes);
    fs.writeFileSync(metaPath, asset.mimeType, 'utf8');
    return 'local';
  } catch {
    return 'memory';
  }
}

export async function readMediaBinary(
  rawId: string
): Promise<StoredBinaryMedia | null> {
  const safeId = sanitizeMediaId(rawId);
  if (!safeId) return null;

  // 1. Check Cloudflare R2 first when bound
  const r2 = await getOptionalR2Bucket();
  if (r2) {
    const obj = await r2.get(`media/${safeId}`);
    if (obj) {
      const ab = await obj.arrayBuffer();
      return {
        bytes: new Uint8Array(ab),
        mimeType: obj.httpMetadata?.contentType || 'image/webp',
      };
    }
  }

  // 2. Check memory map
  const memHit = getMediaMemoryMap().get(safeId);
  if (memHit) return memHit;

  // 3. Check local disk store
  try {
    const binPath = path.resolve(MEDIA_DIR, `${safeId}.bin`);
    const metaPath = path.resolve(MEDIA_DIR, `${safeId}.meta`);
    assertConfinedPath(binPath, MEDIA_DIR);
    assertConfinedPath(metaPath, MEDIA_DIR);
    if (fs.existsSync(binPath)) {
      const bytes = new Uint8Array(fs.readFileSync(binPath));
      const mimeType = fs.existsSync(metaPath)
        ? fs.readFileSync(metaPath, 'utf8').trim()
        : detectSafeImageMagicMime(bytes) || 'image/webp';
      return { bytes, mimeType };
    }
  } catch {
    // ignore
  }

  return null;
}

export async function deleteMediaBinary(rawId: string): Promise<void> {
  const safeId = sanitizeMediaId(rawId);
  if (!safeId) return;

  const r2 = await getOptionalR2Bucket();
  if (r2) {
    try {
      await r2.delete(`media/${safeId}`);
    } catch {
      // ignore
    }
  }

  getMediaMemoryMap().delete(safeId);

  try {
    const binPath = path.resolve(MEDIA_DIR, `${safeId}.bin`);
    const metaPath = path.resolve(MEDIA_DIR, `${safeId}.meta`);
    assertConfinedPath(binPath, MEDIA_DIR);
    assertConfinedPath(metaPath, MEDIA_DIR);
    if (fs.existsSync(binPath)) fs.unlinkSync(binPath);
    if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
  } catch {
    // ignore
  }
}

/**
 * Persists site state to Cloudflare TENANT_ROUTING_KV and BUILDER_DB (D1) so all
 * wildcard subdomains (*.kaca.blog, *.jajanan.online, *.orgz.top, *.kopi.pw)
 * resolve reliably across every edge isolate without 522 or missing-tenant errors.
 */
export async function syncSiteToCloudflareEdge(
  site: SiteProject,
  previousHostname?: string | null
): Promise<{ kvSynced: boolean; d1Synced: boolean }> {
  const { kv, db } = await getCloudflareBindings();
  let kvSynced = false;
  let d1Synced = false;
  const host = site.hostname.trim().toLowerCase();
  const prevHost = previousHostname?.trim().toLowerCase();

  if (kv) {
    try {
      if (prevHost && prevHost !== host) {
        await kv.delete(`site:${prevHost}`);
        await kv.delete(`site_claimed:${prevHost}`);
      }

      if (site.status === 'published' && !site.deletedAt) {
        await kv.put(`site:${host}`, JSON.stringify(site));
        await kv.put(
          `site_claimed:${host}`,
          JSON.stringify({
            siteId: site.id,
            hostname: host,
            status: 'published',
            ownerEmail: site.ownerEmail,
            updatedAt: site.updatedAt,
          })
        );
      } else {
        // Draft or soft-deleted (Recycle Bin): unpublish live KV route, but keep claim lock
        await kv.delete(`site:${host}`);
        await kv.put(
          `site_claimed:${host}`,
          JSON.stringify({
            siteId: site.id,
            hostname: host,
            status: site.deletedAt ? 'recycled' : 'draft',
            ownerEmail: site.ownerEmail,
            purgeAt: site.purgeAt ?? null,
            updatedAt: site.updatedAt,
          })
        );
      }

      // Sync verified custom domain routes
      for (const cd of site.customDomains ?? []) {
        if (cd.status === 'verified' && site.status === 'published' && !site.deletedAt) {
          await kv.put(`custom_domain:${cd.hostname.toLowerCase()}`, host);
        } else {
          await kv.delete(`custom_domain:${cd.hostname.toLowerCase()}`);
        }
      }
      kvSynced = true;
    } catch {
      // Non-fatal in preview environments without KV credentials
    }
  }

  if (db) {
    try {
      await db
        .prepare(
          `INSERT INTO sites (
            id, name, service, account_mode, slug, root_domain, hostname, status,
            owner_sub, owner_email, seo_title, seo_description, theme_json, blocks_json,
            webhook_enabled, rss_enabled, monthly_views, created_at, updated_at, published_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            service = excluded.service,
            account_mode = excluded.account_mode,
            slug = excluded.slug,
            root_domain = excluded.root_domain,
            hostname = excluded.hostname,
            status = excluded.status,
            owner_email = excluded.owner_email,
            seo_title = excluded.seo_title,
            seo_description = excluded.seo_description,
            theme_json = excluded.theme_json,
            blocks_json = excluded.blocks_json,
            webhook_enabled = excluded.webhook_enabled,
            rss_enabled = excluded.rss_enabled,
            monthly_views = excluded.monthly_views,
            updated_at = excluded.updated_at,
            published_at = excluded.published_at`
        )
        .bind(
          site.id,
          site.name,
          site.service,
          site.accountMode,
          site.slug,
          site.rootDomain,
          host,
          site.deletedAt ? 'draft' : site.status,
          site.ownerEmail,
          site.ownerEmail,
          site.seoTitle,
          site.seoDescription,
          JSON.stringify(site.theme),
          JSON.stringify(site.blocks),
          site.webhookEnabled ? 1 : 0,
          site.rssEnabled ? 1 : 0,
          site.monthlyViews,
          site.createdAt,
          site.updatedAt,
          site.publishedAt
        )
        .run();

      // Update optional soft-delete columns if schema migration has been applied
      try {
        await db
          .prepare('UPDATE sites SET payload_json = ?, deleted_at = ?, purge_at = ?, deleted_by = ? WHERE id = ?')
          .bind(
            JSON.stringify(site),
            site.deletedAt ?? null,
            site.purgeAt ?? null,
            site.deletedBy ?? null,
            site.id
          )
          .run();
      } catch {
        // Older D1 tables without deleted_at columns still work via KV + base columns
      }

      // Keep blog_posts and marketplace_products in sync in D1
      await db.prepare('DELETE FROM blog_posts WHERE site_id = ?').bind(site.id).run();
      for (const post of site.posts.slice(0, 100)) {
        await db
          .prepare(
            `INSERT OR REPLACE INTO blog_posts
              (id, site_id, slug, title, excerpt, content, author_name, tags_json, status, source, published_at, scheduled_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            post.id,
            site.id,
            post.slug,
            post.title,
            post.excerpt,
            post.content,
            post.authorName,
            JSON.stringify(post.tags ?? []),
            post.status,
            post.source,
            post.publishedAt,
            post.scheduledAt,
            post.updatedAt
          )
          .run();
      }

      await db.prepare('DELETE FROM marketplace_products WHERE site_id = ?').bind(site.id).run();
      for (const product of site.products.slice(0, 100)) {
        await db
          .prepare(
            `INSERT OR REPLACE INTO marketplace_products
              (id, site_id, sku, name, category, price_idr, stock, summary, checkout_url, qris_note, status, featured, published_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            product.id,
            site.id,
            product.sku,
            product.name,
            product.category,
            product.priceIdr,
            product.stock,
            product.summary,
            product.checkoutUrl,
            product.qrisNote,
            product.status,
            product.featured ? 1 : 0,
            product.publishedAt
          )
          .run();
      }

      d1Synced = true;
    } catch {
      // Ignore if D1 table isn't initialized yet
    }
  }

  return { kvSynced, d1Synced };
}

/**
 * Permanently deletes a site from Cloudflare KV and D1 (called when emptying Recycle Bin
 * or permanently purging a site).
 */
export async function removeSiteFromCloudflareEdge(
  site: SiteProject
): Promise<{ kvDeleted: boolean; d1Deleted: boolean }> {
  const { kv, db } = await getCloudflareBindings();
  let kvDeleted = false;
  let d1Deleted = false;
  const host = site.hostname.trim().toLowerCase();

  if (kv) {
    try {
      await kv.delete(`site:${host}`);
      await kv.delete(`site_claimed:${host}`);
      for (const cd of site.customDomains ?? []) {
        await kv.delete(`custom_domain:${cd.hostname.toLowerCase()}`);
      }
      kvDeleted = true;
    } catch {
      // ignore
    }
  }

  if (db) {
    try {
      await db.prepare('DELETE FROM blog_posts WHERE site_id = ?').bind(site.id).run();
      await db.prepare('DELETE FROM marketplace_products WHERE site_id = ?').bind(site.id).run();
      await db.prepare('DELETE FROM autopost_jobs WHERE site_id = ?').bind(site.id).run();
      await db.prepare('DELETE FROM sites WHERE id = ?').bind(site.id).run();
      d1Deleted = true;
    } catch {
      // ignore
    }
  }

  return { kvDeleted, d1Deleted };
}

export async function syncMediaToCloudflareD1(asset: SiteMediaAsset): Promise<boolean> {
  const { db } = await getCloudflareBindings();
  if (!db) return false;
  try {
    await db
      .prepare(
        `INSERT INTO media_assets (
          id, site_id, owner_email, filename, url, mime_type, original_mime_type,
          original_bytes, compressed_bytes, asset_kind, visibility, shared_with_json,
          metadata_json, created_at, deleted_at, purge_at, deleted_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          filename = excluded.filename,
          visibility = excluded.visibility,
          shared_with_json = excluded.shared_with_json,
          metadata_json = excluded.metadata_json,
          deleted_at = excluded.deleted_at,
          purge_at = excluded.purge_at,
          deleted_by = excluded.deleted_by`
      )
      .bind(
        asset.id,
        asset.siteId,
        (asset.ownerEmail || 'owner@vz.gay').toLowerCase(),
        asset.filename,
        asset.url,
        asset.mimeType,
        asset.originalMimeType,
        asset.originalBytes,
        asset.compressedBytes,
        asset.assetKind || 'image',
        asset.visibility || 'private',
        JSON.stringify(asset.sharedWith ?? []),
        JSON.stringify({
          width: asset.width,
          height: asset.height,
          durationSeconds: asset.durationSeconds,
          bitrateKbps: asset.bitrateKbps,
          codecLabel: asset.codecLabel,
          folderPath: asset.folderPath,
        }),
        asset.createdAt,
        asset.deletedAt ?? null,
        asset.purgeAt ?? null,
        asset.deletedBy ?? null
      )
      .run();
    return true;
  } catch {
    return false;
  }
}

export async function deleteMediaFromCloudflareD1AndR2(assetId: string): Promise<void> {
  await deleteMediaBinary(assetId);
  const { db } = await getCloudflareBindings();
  if (db) {
    try {
      await db.prepare('DELETE FROM media_assets WHERE id = ?').bind(assetId).run();
    } catch {
      // ignore
    }
  }
}

/**
 * Lists ALL hostnames currently active OR held in the 14-day Recycle Bin across
 * local store, Cloudflare KV (`site:` & `site_claimed:`), and D1 (`sites`),
 * preventing duplicate creation or subdomain takeover.
 */
export async function listAllClaimedHostnames(
  excludeSiteId?: string
): Promise<{ activeHostnames: string[]; recycledHostnames: string[] }> {
  const store = readWorkspaceStore();
  const activeSet = new Set<string>();
  const recycledSet = new Set<string>();

  for (const s of store.sites) {
    if (excludeSiteId && s.id === excludeSiteId) continue;
    const h = s.hostname.trim().toLowerCase();
    if (s.deletedAt) {
      recycledSet.add(h);
    } else {
      activeSet.add(h);
    }
  }

  const { kv, db } = await getCloudflareBindings();

  if (kv) {
    try {
      const [liveList, claimedList] = await Promise.all([
        kv.list({ prefix: 'site:', limit: 500 }),
        kv.list({ prefix: 'site_claimed:', limit: 500 }),
      ]);
      for (const k of liveList.keys) {
        const h = k.name.slice('site:'.length).trim().toLowerCase();
        if (h) activeSet.add(h);
      }
      for (const k of claimedList.keys) {
        const h = k.name.slice('site_claimed:'.length).trim().toLowerCase();
        if (h && !activeSet.has(h)) {
          const meta = (await kv.get(k.name, 'json')) as { siteId?: string; status?: string } | null;
          if (excludeSiteId && meta?.siteId === excludeSiteId) continue;
          if (meta?.status === 'recycled') {
            recycledSet.add(h);
          } else {
            activeSet.add(h);
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (db) {
    try {
      const rows = await db
        .prepare('SELECT id, hostname FROM sites')
        .all<{ id: string; hostname: string }>();
      for (const row of rows.results) {
        if (excludeSiteId && row.id === excludeSiteId) continue;
        const h = String(row.hostname || '').trim().toLowerCase();
        if (h && !recycledSet.has(h)) activeSet.add(h);
      }
    } catch {
      // ignore
    }
  }

  return {
    activeHostnames: Array.from(activeSet),
    recycledHostnames: Array.from(recycledSet),
  };
}

/**
 * Permanently purges any soft-deleted sites or media assets whose 14-day Recycle Bin
 * retention window has elapsed (wiping local store + Cloudflare D1 + KV + R2).
 */
export async function purgeExpiredRecycleBinOnServer(
  nowMs: number = Date.now()
): Promise<{ purgedSiteIds: string[]; purgedMediaIds: string[] }> {
  const store = readWorkspaceStore();
  const expiredSites = store.sites.filter((s) => isEligibleForAutoPurge(s, nowMs));
  const expiredMedia = (store.media ?? []).filter((m) => isEligibleForAutoPurge(m, nowMs));

  if (expiredSites.length === 0 && expiredMedia.length === 0) {
    return { purgedSiteIds: [], purgedMediaIds: [] };
  }

  const expiredSiteIds = new Set(expiredSites.map((s) => s.id));
  const expiredMediaIds = new Set(expiredMedia.map((m) => m.id));

  for (const site of expiredSites) {
    await removeSiteFromCloudflareEdge(site);
  }
  for (const media of expiredMedia) {
    await deleteMediaFromCloudflareD1AndR2(media.id);
  }

  store.sites = store.sites.filter((s) => !expiredSiteIds.has(s.id));
  store.jobs = store.jobs.filter((j) => !expiredSiteIds.has(j.siteId));
  store.media = (store.media ?? []).filter((m) => !expiredMediaIds.has(m.id));
  writeWorkspaceStore(store);

  return {
    purgedSiteIds: Array.from(expiredSiteIds),
    purgedMediaIds: Array.from(expiredMediaIds),
  };
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function assembleSiteFromD1Row(
  db: CloudflareD1Like,
  row: Record<string, unknown>
): Promise<SiteProject | null> {
  if (typeof row.payload_json === 'string' && row.payload_json.length > 20) {
    const full = safeJsonParse<SiteProject | null>(row.payload_json, null);
    if (full && full.id && full.hostname) {
      return {
        ...full,
        status: (row.status as SiteProject['status']) || full.status,
        deletedAt:
          typeof row.deleted_at === 'string' && row.deleted_at
            ? row.deleted_at
            : full.deletedAt ?? null,
        purgeAt:
          typeof row.purge_at === 'string' && row.purge_at
            ? row.purge_at
            : full.purgeAt ?? null,
        deletedBy:
          typeof row.deleted_by === 'string' && row.deleted_by
            ? row.deleted_by
            : full.deletedBy ?? null,
      };
    }
  }

  const siteId = String(row.id || '');
  const hostname = String(row.hostname || '').trim().toLowerCase();
  if (!siteId || !hostname) return null;

  const [postsRes, productsRes] = await Promise.all([
    db
      .prepare(
        'SELECT id, slug, title, excerpt, content, author_name, tags_json, status, source, published_at, scheduled_at, updated_at FROM blog_posts WHERE site_id = ? ORDER BY updated_at DESC LIMIT 50'
      )
      .bind(siteId)
      .all<Record<string, unknown>>()
      .catch(() => ({ results: [] })),
    db
      .prepare(
        'SELECT id, sku, name, category, price_idr, stock, summary, checkout_url, qris_note, status, featured, published_at FROM marketplace_products WHERE site_id = ? ORDER BY published_at DESC LIMIT 50'
      )
      .bind(siteId)
      .all<Record<string, unknown>>()
      .catch(() => ({ results: [] })),
  ]);

  return {
    id: siteId,
    name: String(row.name || hostname),
    service: (row.service as SiteProject['service']) || 'builder',
    accountMode: (row.account_mode as SiteProject['accountMode']) || 'personal',
    slug: String(row.slug || hostname.split('.')[0] || 'site'),
    rootDomain: (row.root_domain as SiteProject['rootDomain']) || 'kaca.blog',
    hostname,
    status: row.status === 'draft' ? 'draft' : 'published',
    ownerEmail: String(row.owner_email || 'owner@vz.gay'),
    seoTitle: String(row.seo_title || row.name || hostname),
    seoDescription: String(row.seo_description || ''),
    theme: safeJsonParse(row.theme_json, {
      accentHex: '#2563EB',
      surfaceMode: 'light' as const,
      fontStyle: 'modern' as const,
      borderRadius: 'medium' as const,
    }),
    blocks: safeJsonParse(row.blocks_json, []),
    posts: postsRes.results.map((p) => ({
      id: String(p.id),
      slug: String(p.slug),
      title: String(p.title),
      excerpt: String(p.excerpt || ''),
      content: String(p.content || ''),
      authorName: String(p.author_name || 'Redaksi'),
      tags: safeJsonParse<string[]>(p.tags_json, []),
      status: (p.status as SiteProject['posts'][number]['status']) || 'published',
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
      checkoutUrl: String(p.checkout_url || ''),
      qrisNote: String(p.qris_note || ''),
      status: (p.status as SiteProject['products'][number]['status']) || 'active',
      featured: Boolean(p.featured),
      publishedAt: String(p.published_at || new Date().toISOString()),
    })),
    webhookEnabled: Boolean(row.webhook_enabled),
    webhookTokenPreview: 'vzb_***edge',
    rssEnabled: Boolean(row.rss_enabled),
    monthlyViews: Number(row.monthly_views || 0),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
    publishedAt: row.published_at ? String(row.published_at) : null,
    deletedAt: typeof row.deleted_at === 'string' && row.deleted_at ? row.deleted_at : null,
    purgeAt: typeof row.purge_at === 'string' && row.purge_at ? row.purge_at : null,
    deletedBy: typeof row.deleted_by === 'string' && row.deleted_by ? row.deleted_by : null,
  };
}

/**
 * Hydrates workspace sites from Cloudflare D1 (BUILDER_DB) and KV (TENANT_ROUTING_KV)
 * into the current Worker isolate so sites created or edited on any edge isolate remain
 * consistent across GET /api/sites, PATCH /api/sites/[id], and /preview/[host].
 */
export async function hydrateWorkspaceStoreFromEdge(): Promise<WorkspaceStoreData> {
  const store = readWorkspaceStore();
  const { kv, db } = await getCloudflareBindings();
  if (!kv && !db) return store;

  const byId = new Map<string, SiteProject>();
  const byHost = new Map<string, string>();
  for (const s of store.sites) {
    byId.set(s.id, s);
    byHost.set(s.hostname.trim().toLowerCase(), s.id);
  }

  const mergeSite = (incoming: SiteProject | null) => {
    if (!incoming || !incoming.id || !incoming.hostname) return;
    const hostKey = incoming.hostname.trim().toLowerCase();
    const existingId = byId.has(incoming.id) ? incoming.id : byHost.get(hostKey);
    const existing = existingId ? byId.get(existingId) : undefined;
    if (!existing) {
      byId.set(incoming.id, incoming);
      byHost.set(hostKey, incoming.id);
      return;
    }
    const existingTime = Date.parse(existing.updatedAt || existing.createdAt || '1970-01-01');
    const incomingTime = Date.parse(incoming.updatedAt || incoming.createdAt || '1970-01-01');
    if (incomingTime >= existingTime) {
      byId.delete(existing.id);
      byId.set(incoming.id, incoming);
      byHost.set(hostKey, incoming.id);
    }
  };

  if (db) {
    try {
      let rows: Record<string, unknown>[] = [];
      try {
        const res = await db
          .prepare(
            'SELECT id, name, service, account_mode, slug, root_domain, hostname, status, owner_email, seo_title, seo_description, theme_json, blocks_json, payload_json, webhook_enabled, rss_enabled, monthly_views, created_at, updated_at, published_at, deleted_at, purge_at, deleted_by FROM sites ORDER BY updated_at DESC LIMIT 200'
          )
          .all<Record<string, unknown>>();
        rows = res.results;
      } catch {
        const res = await db
          .prepare(
            'SELECT id, name, service, account_mode, slug, root_domain, hostname, status, owner_email, seo_title, seo_description, theme_json, blocks_json, webhook_enabled, rss_enabled, monthly_views, created_at, updated_at, published_at FROM sites ORDER BY updated_at DESC LIMIT 200'
          )
          .all<Record<string, unknown>>();
        rows = res.results;
      }

      for (const row of rows) {
        const assembled = await assembleSiteFromD1Row(db, row);
        mergeSite(assembled);
      }
    } catch {
      // Non-fatal if D1 table is still uninitialized
    }
  }

  if (kv) {
    try {
      const list = await kv.list({ prefix: 'site:', limit: 200 });
      const missingKeys = list.keys.filter((k) => {
        const h = k.name.slice('site:'.length).trim().toLowerCase();
        return h && !byHost.has(h);
      });
      await Promise.all(
        missingKeys.slice(0, 40).map(async (k) => {
          const cached = (await kv.get(k.name, 'json')) as SiteProject | null;
          mergeSite(cached);
        })
      );
    } catch {
      // Non-fatal
    }
  }

  const mergedSites = Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt)
  );
  const nextStore: WorkspaceStoreData = {
    ...store,
    sites: mergedSites,
  };
  globalThis.__vzBuilderMemoryStore = cloneStore(nextStore);
  return nextStore;
}

/**
 * Fast-path edge-aware lookup by hostname for /preview/[host], /api/og, /api/site-icon,
 * and /api/tenant/[host] so newly published sites resolve instantly across all Worker isolates.
 */
export async function findSiteByHostnameFromEdge(
  hostname: string,
  options: { includeDeleted?: boolean } = {}
): Promise<SiteProject | null> {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return null;

  const { kv, db } = await getCloudflareBindings();

  if (kv) {
    try {
      const cached = (await kv.get(`site:${normalized}`, 'json')) as SiteProject | null;
      if (cached && cached.hostname && (options.includeDeleted || !cached.deletedAt)) {
        return cached;
      }
    } catch {
      // Fall through to D1 / local store
    }
  }

  if (db) {
    try {
      let row: Record<string, unknown> | null = null;
      try {
        row = await db
          .prepare(
            'SELECT id, name, service, account_mode, slug, root_domain, hostname, status, owner_email, seo_title, seo_description, theme_json, blocks_json, payload_json, webhook_enabled, rss_enabled, monthly_views, created_at, updated_at, published_at, deleted_at, purge_at, deleted_by FROM sites WHERE hostname = ?'
          )
          .bind(normalized)
          .first<Record<string, unknown>>();
      } catch {
        row = await db
          .prepare(
            'SELECT id, name, service, account_mode, slug, root_domain, hostname, status, owner_email, seo_title, seo_description, theme_json, blocks_json, webhook_enabled, rss_enabled, monthly_views, created_at, updated_at, published_at FROM sites WHERE hostname = ?'
          )
          .bind(normalized)
          .first<Record<string, unknown>>();
      }
      if (row) {
        const site = await assembleSiteFromD1Row(db, row);
        if (site && (options.includeDeleted || !site.deletedAt)) {
          return site;
        }
      }
    } catch {
      // Fall through to local/memory store
    }
  }

  const store = readWorkspaceStore();
  return (
    store.sites.find(
      (s) =>
        (options.includeDeleted || !s.deletedAt) &&
        s.hostname.trim().toLowerCase() === normalized
    ) ?? null
  );
}

