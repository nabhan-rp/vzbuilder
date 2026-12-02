import fs from 'node:fs';
import path from 'node:path';
import { getActiveCloudflareEnv } from './cloudflareContext';
import { cleanupSiteCloudflareCustomHostnames } from './customDomains';
import {
  DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT,
  DEFAULT_BLOG_FIXED_CAP_FALLBACK,
  LEGACY_BLOG_DAILY_FAIR_USE_LIMIT,
} from './domainRules';
import { normalizeFolderPath } from './mediaManager';
import { isEligibleForAutoPurge } from './recycleBin';
import { createInitialWorkspaceStore } from './seedData';
import type {
  MediaAssetKind,
  MediaAssetShareEntry,
  MediaAssetVisibility,
  MediaFolder,
  MediaQualityPreset,
  SiteCowVersionHistory,
  SiteMediaAsset,
  SiteProject,
  WorkspaceStoreData,
} from './types';

const STORE_DIR = path.resolve(process.cwd(), '.vz-builder-data');
const STORE_FILE = path.resolve(STORE_DIR, 'workspace.store');
const MEDIA_DIR = path.resolve(STORE_DIR, 'media');
const COW_ARCHIVE_DIR = path.resolve(STORE_DIR, 'cow-archives');

interface StoredBinaryMedia {
  bytes: Uint8Array;
  mimeType: string;
}

declare global {
  var __vzBuilderMemoryStore: WorkspaceStoreData | undefined;
  var __vzBuilderMediaMemory: Map<string, StoredBinaryMedia> | undefined;
  var __vzBuilderTestCloudflareBindings: CloudflareBindings | null | undefined;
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
          cowVersionHistories:
            parsed.cowVersionHistories && typeof parsed.cowVersionHistories === 'object'
              ? parsed.cowVersionHistories
              : {},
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
      cowVersionHistories:
        mem.cowVersionHistories && typeof mem.cowVersionHistories === 'object'
          ? mem.cowVersionHistories
          : {},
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
    cowVersionHistories: {},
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
    cowVersionHistories:
      data.cowVersionHistories && typeof data.cowVersionHistories === 'object'
        ? data.cowVersionHistories
        : {},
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

export interface CloudflareR2BucketLike {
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

export interface CloudflareKVLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string; limit?: number }): Promise<{ keys: Array<{ name: string }> }>;
}

export interface CloudflareD1StatementLike {
  bind(...values: unknown[]): CloudflareD1StatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean }>;
}

export interface CloudflareD1Like {
  prepare(query: string): CloudflareD1StatementLike;
}

export interface CloudflareBindings {
  r2: CloudflareR2BucketLike | null;
  kv: CloudflareKVLike | null;
  db: CloudflareD1Like | null;
}

export interface CloudMediaSyncResult {
  d1Synced: boolean;
  kvSynced: boolean;
  cloudRequired: boolean;
  persisted: boolean;
}

const initializedD1Instances = new WeakSet<object>();

export function setCloudflareBindingsOverrideForTests(
  bindings: CloudflareBindings | null
): void {
  globalThis.__vzBuilderTestCloudflareBindings = bindings;
}

export function resetIsolateMemoryStoreForTests(): void {
  globalThis.__vzBuilderMemoryStore = undefined;
  globalThis.__vzBuilderMediaMemory = undefined;
}

export async function getCloudflareBindings(): Promise<CloudflareBindings> {
  if (globalThis.__vzBuilderTestCloudflareBindings !== undefined) {
    return (
      globalThis.__vzBuilderTestCloudflareBindings ?? { r2: null, kv: null, db: null }
    );
  }
  try {
    const env = await getActiveCloudflareEnv();
    if (env) {
      const r2 = env.BUILDER_MEDIA_R2 as CloudflareR2BucketLike | undefined;
      const kv = env.TENANT_ROUTING_KV as CloudflareKVLike | undefined;
      const db = env.BUILDER_DB as CloudflareD1Like | undefined;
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

/**
 * Automatically ensures `media_assets` and `media_folders` tables exist in Cloudflare D1
 * so production uploads & custom folders persist immediately even if migration-002 was not run manually.
 */
async function ensureCloudflareMediaTables(db: CloudflareD1Like): Promise<boolean> {
  if (initializedD1Instances.has(db)) return true;
  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS media_assets (
          id TEXT PRIMARY KEY,
          site_id TEXT NOT NULL,
          owner_email TEXT NOT NULL,
          filename TEXT NOT NULL,
          url TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          original_mime_type TEXT NOT NULL,
          original_bytes INTEGER NOT NULL DEFAULT 0,
          compressed_bytes INTEGER NOT NULL DEFAULT 0,
          asset_kind TEXT NOT NULL DEFAULT 'image',
          visibility TEXT NOT NULL DEFAULT 'private',
          shared_with_json TEXT NOT NULL DEFAULT '[]',
          metadata_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          deleted_at TEXT,
          purge_at TEXT,
          deleted_by TEXT
        )`
      )
      .run();
    await db
      .prepare('CREATE INDEX IF NOT EXISTS idx_media_owner ON media_assets(owner_email)')
      .run();
    await db
      .prepare('CREATE INDEX IF NOT EXISTS idx_media_purge ON media_assets(deleted_at, purge_at)')
      .run();
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS media_folders (
          id TEXT PRIMARY KEY,
          owner_email TEXT NOT NULL,
          name TEXT NOT NULL,
          parent_id TEXT,
          path TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      )
      .run();
    await db
      .prepare(
        'CREATE INDEX IF NOT EXISTS idx_media_folders_owner ON media_folders(owner_email)'
      )
      .run();
    initializedD1Instances.add(db);
    return true;
  } catch {
    return false;
  }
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

  // 1. Prefer Cloudflare R2 bucket when bound in production (fail closed on write error!)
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
    const mem = getMediaMemoryMap();
    mem.set(safeId, { bytes, mimeType: asset.mimeType });
    if (mem.size > 60) {
      const oldestKey = mem.keys().next().value;
      if (oldestKey) mem.delete(oldestKey);
    }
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

declare global {
  var __vzBuilderSitesSchemaReady: boolean | undefined;
}

async function ensureCloudflareSitesColumns(db: CloudflareD1Like): Promise<void> {
  if (globalThis.__vzBuilderSitesSchemaReady) return;
  const alterStatements = [
    'ALTER TABLE sites ADD COLUMN payload_json TEXT',
    'ALTER TABLE sites ADD COLUMN deleted_at TEXT',
    'ALTER TABLE sites ADD COLUMN purge_at TEXT',
    'ALTER TABLE sites ADD COLUMN deleted_by TEXT',
    'ALTER TABLE blog_posts ADD COLUMN image_url TEXT',
    'ALTER TABLE blog_posts ADD COLUMN short_url TEXT',
    'ALTER TABLE marketplace_products ADD COLUMN image_url TEXT',
    'ALTER TABLE marketplace_products ADD COLUMN short_url TEXT',
  ];
  for (const sql of alterStatements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists or table not yet created
    }
  }
  globalThis.__vzBuilderSitesSchemaReady = true;
}

export function siteTimestampMs(site: SiteProject | null | undefined): number {
  if (!site) return 0;
  const raw = site.updatedAt || site.publishedAt || site.createdAt || '1970-01-01';
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Picks the freshest site snapshot between strongly-consistent D1 (`primary`)
 * and eventually-consistent KV (`secondary`). On equal timestamps, prefers `primary` (D1).
 */
export function pickNewestSiteCandidate(
  primary: SiteProject | null,
  secondary: SiteProject | null
): SiteProject | null {
  if (primary && !secondary) return primary;
  if (!primary && secondary) return secondary;
  if (!primary && !secondary) return null;
  const primaryTs = siteTimestampMs(primary);
  const secondaryTs = siteTimestampMs(secondary);
  return primaryTs >= secondaryTs ? primary : secondary;
}

/**
 * Persists site state to Cloudflare TENANT_ROUTING_KV and BUILDER_DB (D1) so all
 * wildcard subdomains (*.kaca.blog, *.jajanan.online, *.orgz.top, *.kopi.pw)
 * resolve reliably across every edge isolate without 522 or missing-tenant errors.
 */
export async function syncSiteToCloudflareEdge(
  site: SiteProject,
  previousHostname?: string | null
): Promise<{
  kvSynced: boolean;
  d1Synced: boolean;
  cloudRequired: boolean;
  persisted: boolean;
}> {
  const { kv, db } = await getCloudflareBindings();
  const cloudRequired = Boolean(kv || db);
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

      // Sync verified custom domain routes immediately after DoH verification
      // without waiting for Cloudflare Custom Hostname SSL status to reach 'active'
      for (const cd of site.customDomains ?? []) {
        if (cd.status === 'verified' && !site.deletedAt) {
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
      await ensureCloudflareSitesColumns(db);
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
            owner_sub = excluded.owner_sub,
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

      // Update full JSON payload & soft-delete columns (auto-migrated above)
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
        // Fallback for read-only schemas where ALTER TABLE is blocked
      }

      // Keep blog_posts and marketplace_products in sync in D1
      await db.prepare('DELETE FROM blog_posts WHERE site_id = ?').bind(site.id).run();
      for (const post of site.posts.slice(0, 100)) {
        try {
          await db
            .prepare(
              `INSERT OR REPLACE INTO blog_posts
                (id, site_id, slug, title, excerpt, content, image_url, short_url, author_name, tags_json, status, source, published_at, scheduled_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              post.id,
              site.id,
              post.slug,
              post.title,
              post.excerpt,
              post.content,
              post.imageUrl ?? null,
              post.shortUrl ?? null,
              post.authorName,
              JSON.stringify(post.tags ?? []),
              post.status,
              post.source,
              post.publishedAt,
              post.scheduledAt,
              post.updatedAt
            )
            .run();
        } catch {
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
      }

      await db.prepare('DELETE FROM marketplace_products WHERE site_id = ?').bind(site.id).run();
      for (const product of site.products.slice(0, 100)) {
        try {
          await db
            .prepare(
              `INSERT OR REPLACE INTO marketplace_products
                (id, site_id, sku, name, category, price_idr, stock, summary, image_url, short_url, checkout_url, qris_note, status, featured, published_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
              product.imageUrl ?? null,
              product.shortUrl ?? null,
              product.checkoutUrl,
              product.qrisNote,
              product.status,
              product.featured ? 1 : 0,
              product.publishedAt
            )
            .run();
        } catch {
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
      }

      d1Synced = true;
    } catch {
      // Ignore if D1 table isn't initialized yet
    }
  }

  return {
    kvSynced,
    d1Synced,
    cloudRequired,
    persisted: kvSynced || d1Synced,
  };
}

/**
 * Permanently deletes a site from Cloudflare KV and D1 (called when emptying Recycle Bin
 * or permanently purging a site).
 */
export async function removeSiteFromCloudflareEdge(
  site: SiteProject
): Promise<{ kvDeleted: boolean; d1Deleted: boolean; customHostnamesDeleted: number }> {
  const { kv, db } = await getCloudflareBindings();
  let kvDeleted = false;
  let d1Deleted = false;
  let customHostnamesDeleted = 0;
  const host = site.hostname.trim().toLowerCase();

  try {
    customHostnamesDeleted = await cleanupSiteCloudflareCustomHostnames(site.customDomains);
  } catch {
    // non-fatal if Cloudflare SaaS API is unreachable
  }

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

  return { kvDeleted, d1Deleted, customHostnamesDeleted };
}

function assembleMediaFromD1Row(row: Record<string, unknown>): SiteMediaAsset | null {
  const id = String(row.id || '').trim();
  if (!id) return null;

  const meta = safeJsonParse<Record<string, unknown>>(row.metadata_json, {});
  const sharedWith = safeJsonParse<MediaAssetShareEntry[]>(row.shared_with_json, []);
  const rawAssetKind = String(row.asset_kind || 'image');
  const assetKind: MediaAssetKind =
    rawAssetKind === 'audio' || rawAssetKind === 'pdf' || rawAssetKind === 'svg'
      ? rawAssetKind
      : 'image';
  const rawVis = String(row.visibility || 'private');
  const visibility: MediaAssetVisibility =
    rawVis === 'shared' || rawVis === 'public_site' ? rawVis : 'private';
  const rawPreset = String(meta.preset || 'standard');
  const preset: MediaQualityPreset =
    rawPreset === 'high' || rawPreset === 'saver' || rawPreset === 'jxl'
      ? rawPreset
      : 'standard';

  return {
    id,
    siteId: String(row.site_id || 'account_shared'),
    ownerEmail: String(row.owner_email || 'owner@vz.gay').trim().toLowerCase(),
    filename: String(row.filename || 'asset'),
    url: String(row.url || `/api/media/${id}`),
    mimeType: String(row.mime_type || 'image/webp'),
    originalMimeType: String(row.original_mime_type || row.mime_type || 'image/webp'),
    originalBytes: Number(row.original_bytes || 0),
    compressedBytes: Number(row.compressed_bytes || 0),
    width: Number(meta.width || 0),
    height: Number(meta.height || 0),
    durationSeconds:
      typeof meta.durationSeconds === 'number' && meta.durationSeconds > 0
        ? meta.durationSeconds
        : undefined,
    bitrateKbps:
      typeof meta.bitrateKbps === 'number' && meta.bitrateKbps > 0
        ? meta.bitrateKbps
        : undefined,
    preset,
    assetKind,
    codecLabel: typeof meta.codecLabel === 'string' ? meta.codecLabel : undefined,
    usedFallbackCodec: Boolean(meta.usedFallbackCodec),
    folderId:
      typeof meta.folderId === 'string' && meta.folderId.trim() ? meta.folderId.trim() : null,
    folderPath: normalizeFolderPath(
      typeof meta.folderPath === 'string' ? meta.folderPath : '/'
    ),
    originalSha256:
      typeof meta.originalSha256 === 'string' ? meta.originalSha256 : undefined,
    compressedSha256:
      typeof meta.compressedSha256 === 'string' ? meta.compressedSha256 : undefined,
    visibility,
    sharedWith: Array.isArray(sharedWith) ? sharedWith : [],
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt:
      typeof meta.updatedAt === 'string' && meta.updatedAt
        ? meta.updatedAt
        : String(row.created_at || new Date().toISOString()),
    deletedAt: typeof row.deleted_at === 'string' && row.deleted_at ? row.deleted_at : null,
    purgeAt: typeof row.purge_at === 'string' && row.purge_at ? row.purge_at : null,
    deletedBy: typeof row.deleted_by === 'string' && row.deleted_by ? row.deleted_by : null,
  };
}

/**
 * Dual-syncs media metadata to Cloudflare D1 (auto-initialized primary store, strongly consistent)
 * AND Cloudflare KV (`media:<id>`, resilient fallback across Worker isolates).
 */
export async function syncMediaToCloudflareEdge(
  asset: SiteMediaAsset
): Promise<CloudMediaSyncResult> {
  const { r2, kv, db } = await getCloudflareBindings();
  const cloudRequired = Boolean(r2 || kv || db);
  let d1Synced = false;
  let kvSynced = false;

  const normalizedAsset: SiteMediaAsset = {
    ...asset,
    ownerEmail: (asset.ownerEmail || 'owner@vz.gay').trim().toLowerCase(),
    folderPath: normalizeFolderPath(asset.folderPath),
    updatedAt: asset.updatedAt || new Date().toISOString(),
  };

  if (db) {
    try {
      await ensureCloudflareMediaTables(db);
      const runResult = await db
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
          normalizedAsset.id,
          normalizedAsset.siteId,
          normalizedAsset.ownerEmail,
          normalizedAsset.filename,
          normalizedAsset.url,
          normalizedAsset.mimeType,
          normalizedAsset.originalMimeType,
          normalizedAsset.originalBytes,
          normalizedAsset.compressedBytes,
          normalizedAsset.assetKind || 'image',
          normalizedAsset.visibility || 'private',
          JSON.stringify(normalizedAsset.sharedWith ?? []),
          JSON.stringify({
            width: normalizedAsset.width,
            height: normalizedAsset.height,
            durationSeconds: normalizedAsset.durationSeconds,
            bitrateKbps: normalizedAsset.bitrateKbps,
            codecLabel: normalizedAsset.codecLabel,
            usedFallbackCodec: normalizedAsset.usedFallbackCodec,
            preset: normalizedAsset.preset,
            folderId: normalizedAsset.folderId ?? null,
            folderPath: normalizedAsset.folderPath ?? '/',
            originalSha256: normalizedAsset.originalSha256,
            compressedSha256: normalizedAsset.compressedSha256,
            updatedAt: normalizedAsset.updatedAt,
          }),
          normalizedAsset.createdAt,
          normalizedAsset.deletedAt ?? null,
          normalizedAsset.purgeAt ?? null,
          normalizedAsset.deletedBy ?? null
        )
        .run();
      d1Synced = runResult?.success !== false;
    } catch {
      d1Synced = false;
    }
  }

  if (kv) {
    try {
      await kv.put(`media:${normalizedAsset.id}`, JSON.stringify(normalizedAsset));
      kvSynced = true;
    } catch {
      kvSynced = false;
    }
  }

  return {
    d1Synced,
    kvSynced,
    cloudRequired,
    persisted: !cloudRequired || d1Synced || kvSynced,
  };
}

export async function syncMediaToCloudflareD1(asset: SiteMediaAsset): Promise<boolean> {
  const res = await syncMediaToCloudflareEdge(asset);
  return res.d1Synced || res.kvSynced;
}

export async function deleteMediaFromCloudflareD1AndR2(assetId: string): Promise<void> {
  await deleteMediaBinary(assetId);
  const { kv, db } = await getCloudflareBindings();
  if (kv) {
    try {
      await kv.delete(`media:${assetId}`);
    } catch {
      // ignore
    }
  }
  if (db) {
    try {
      await ensureCloudflareMediaTables(db);
      await db.prepare('DELETE FROM media_assets WHERE id = ?').bind(assetId).run();
    } catch {
      // ignore
    }
  }
}

/**
 * Dual-syncs custom media folders per account to Cloudflare D1 (`media_folders`)
 * and Cloudflare KV (`media_folders:<ownerEmail>`).
 */
export async function syncMediaFoldersToCloudflareEdge(
  folders: MediaFolder[],
  ownerEmail: string
): Promise<CloudMediaSyncResult> {
  const { r2, kv, db } = await getCloudflareBindings();
  const cloudRequired = Boolean(r2 || kv || db);
  const normalizedOwner = (ownerEmail || 'owner@vz.gay').trim().toLowerCase();
  const nowIso = new Date().toISOString();
  const normalizedFolders: MediaFolder[] = folders
    .map((f) => ({
      ...f,
      ownerEmail: normalizedOwner,
      path: normalizeFolderPath(f.path),
      updatedAt: f.updatedAt || nowIso,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));

  let d1Synced = false;
  let kvSynced = false;

  if (db) {
    try {
      await ensureCloudflareMediaTables(db);
      const keepIds = new Set(normalizedFolders.map((f) => f.id));

      for (const folder of normalizedFolders) {
        await db
          .prepare(
            `INSERT INTO media_folders (
              id, owner_email, name, parent_id, path, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              owner_email = excluded.owner_email,
              name = excluded.name,
              parent_id = excluded.parent_id,
              path = excluded.path,
              updated_at = excluded.updated_at`
          )
          .bind(
            folder.id,
            normalizedOwner,
            folder.name,
            folder.parentId ?? null,
            folder.path,
            folder.createdAt || nowIso,
            folder.updatedAt || nowIso
          )
          .run();
      }

      const existingRows = await db
        .prepare('SELECT id FROM media_folders WHERE owner_email = ?')
        .bind(normalizedOwner)
        .all<{ id: string }>();

      for (const row of existingRows.results) {
        if (!keepIds.has(row.id)) {
          await db
            .prepare('DELETE FROM media_folders WHERE id = ? AND owner_email = ?')
            .bind(row.id, normalizedOwner)
            .run();
        }
      }

      d1Synced = true;
    } catch {
      d1Synced = false;
    }
  }

  if (kv) {
    try {
      await kv.put(
        `media_folders:${normalizedOwner}`,
        JSON.stringify({ folders: normalizedFolders, updatedAt: nowIso })
      );
      kvSynced = true;
    } catch {
      kvSynced = false;
    }
  }

  return {
    d1Synced,
    kvSynced,
    cloudRequired,
    persisted: !cloudRequired || d1Synced || kvSynced,
  };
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
      await ensureCloudflareSitesColumns(db);
      let rows: Array<{
        id: string;
        hostname: string;
        status?: string | null;
        deleted_at?: string | null;
      }> = [];
      try {
        const res = await db
          .prepare('SELECT id, hostname, status, deleted_at FROM sites')
          .all<{ id: string; hostname: string; status?: string | null; deleted_at?: string | null }>();
        rows = res.results;
      } catch {
        const res = await db
          .prepare('SELECT id, hostname FROM sites')
          .all<{ id: string; hostname: string }>();
        rows = res.results;
      }
      for (const row of rows) {
        if (excludeSiteId && row.id === excludeSiteId) continue;
        const h = String(row.hostname || '').trim().toLowerCase();
        if (!h) continue;
        if (row.deleted_at) {
          recycledSet.add(h);
        } else {
          // Both 'published' AND 'draft' sites strictly lock their subdomain!
          activeSet.add(h);
        }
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
 * Resolves whether a hostname is already claimed in Private Draft mode or Recycle Bin hold
 * across Cloudflare D1, KV (`site_claimed:<hostname>`), and local workspace store.
 * Prevents draft or unpublished sites from ever showing as "Unclaimed / Available".
 */
export async function findClaimedTenantStatusFromEdge(
  hostname: string
): Promise<'published' | 'draft' | 'recycled' | null> {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return null;

  const { kv, db } = await getCloudflareBindings();

  if (db) {
    try {
      await ensureCloudflareSitesColumns(db);
      let row: { status?: string | null; deleted_at?: string | null } | null = null;
      try {
        row = await db
          .prepare('SELECT status, deleted_at FROM sites WHERE hostname = ?')
          .bind(normalized)
          .first<{ status?: string | null; deleted_at?: string | null }>();
      } catch {
        row = await db
          .prepare('SELECT status FROM sites WHERE hostname = ?')
          .bind(normalized)
          .first<{ status?: string | null }>();
      }
      if (row) {
        if (row.deleted_at) return 'recycled';
        return row.status === 'published' ? 'published' : 'draft';
      }
    } catch {
      // Fall through to KV / local store
    }
  }

  if (kv) {
    try {
      const claim = (await kv.get(`site_claimed:${normalized}`, 'json')) as {
        status?: string;
      } | null;
      if (claim) {
        if (claim.status === 'recycled') return 'recycled';
        if (claim.status === 'published') return 'published';
        return 'draft';
      }
      const live = await kv.get(`site:${normalized}`, 'text');
      if (live) return 'published';
    } catch {
      // Fall through to local store
    }
  }

  const store = readWorkspaceStore();
  const localMatch = store.sites.find(
    (s) => s.hostname.trim().toLowerCase() === normalized
  );
  if (!localMatch) return null;
  if (localMatch.deletedAt) return 'recycled';
  return localMatch.status === 'published' ? 'published' : 'draft';
}

/**
 * Permanently purges any soft-deleted sites or media assets whose 14-day Recycle Bin
 * retention window has elapsed (wiping local store + Cloudflare D1 + KV + R2).
 */
export async function purgeExpiredRecycleBinOnServer(
  nowMs: number = Date.now()
): Promise<{ purgedSiteIds: string[]; purgedMediaIds: string[] }> {
  const store = await hydrateWorkspaceStoreFromEdge();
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
        'SELECT id, slug, title, excerpt, content, image_url, short_url, author_name, tags_json, status, source, published_at, scheduled_at, updated_at FROM blog_posts WHERE site_id = ? ORDER BY updated_at DESC LIMIT 50'
      )
      .bind(siteId)
      .all<Record<string, unknown>>()
      .catch(() =>
        db
          .prepare(
            'SELECT id, slug, title, excerpt, content, author_name, tags_json, status, source, published_at, scheduled_at, updated_at FROM blog_posts WHERE site_id = ? ORDER BY updated_at DESC LIMIT 50'
          )
          .bind(siteId)
          .all<Record<string, unknown>>()
          .catch(() => ({ results: [] }))
      ),
    db
      .prepare(
        'SELECT id, sku, name, category, price_idr, stock, summary, image_url, short_url, checkout_url, qris_note, status, featured, published_at FROM marketplace_products WHERE site_id = ? ORDER BY published_at DESC LIMIT 50'
      )
      .bind(siteId)
      .all<Record<string, unknown>>()
      .catch(() =>
        db
          .prepare(
            'SELECT id, sku, name, category, price_idr, stock, summary, checkout_url, qris_note, status, featured, published_at FROM marketplace_products WHERE site_id = ? ORDER BY published_at DESC LIMIT 50'
          )
          .bind(siteId)
          .all<Record<string, unknown>>()
          .catch(() => ({ results: [] }))
      ),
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
      imageUrl: typeof p.image_url === 'string' && p.image_url ? p.image_url : undefined,
      shortUrl: typeof p.short_url === 'string' && p.short_url ? p.short_url : undefined,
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
      imageUrl: typeof p.image_url === 'string' && p.image_url ? p.image_url : undefined,
      shortUrl: typeof p.short_url === 'string' && p.short_url ? p.short_url : undefined,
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

function mediaTimestampMs(asset: SiteMediaAsset): number {
  const raw = asset.updatedAt || asset.deletedAt || asset.createdAt || '1970-01-01';
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Hydrates media assets & custom folders from Cloudflare D1 (primary, strongly consistent)
 * and Cloudflare KV (fallback) into the current Worker isolate so uploads, folders, shares,
 * and Recycle Bin items never disappear across isolates or page refreshes.
 */
export async function hydrateMediaStoreFromEdge(
  ownerEmail?: string | null
): Promise<WorkspaceStoreData> {
  const store = readWorkspaceStore();
  const { kv, db } = await getCloudflareBindings();
  if (!kv && !db) return store;

  const normalizedOwner = ownerEmail?.trim().toLowerCase() || null;
  let d1ReadOk = false;
  let kvReadOk = false;

  const kvMediaList: SiteMediaAsset[] = [];
  if (kv) {
    try {
      const list = await kv.list({ prefix: 'media:', limit: 500 });
      const fetched = await Promise.all(
        list.keys.slice(0, 200).map(async (k) => {
          const item = (await kv.get(k.name, 'json')) as SiteMediaAsset | null;
          return item && typeof item.id === 'string' ? item : null;
        })
      );
      for (const item of fetched) {
        if (item) kvMediaList.push(item);
      }
      kvReadOk = true;
    } catch {
      kvReadOk = false;
    }
  }

  const d1MediaList: SiteMediaAsset[] = [];
  if (db) {
    try {
      await ensureCloudflareMediaTables(db);
      const res = await db
        .prepare(
          'SELECT id, site_id, owner_email, filename, url, mime_type, original_mime_type, original_bytes, compressed_bytes, asset_kind, visibility, shared_with_json, metadata_json, created_at, deleted_at, purge_at, deleted_by FROM media_assets ORDER BY created_at DESC LIMIT 500'
        )
        .all<Record<string, unknown>>();
      for (const row of res.results) {
        const assembled = assembleMediaFromD1Row(row);
        if (assembled) d1MediaList.push(assembled);
      }
      d1ReadOk = true;
    } catch {
      d1ReadOk = false;
    }
  }

  const byId = new Map<string, SiteMediaAsset>();
  const mergeMedia = (incoming: SiteMediaAsset, preferIncomingOnTie = false) => {
    if (!incoming || !incoming.id) return;
    const existing = byId.get(incoming.id);
    if (!existing) {
      byId.set(incoming.id, incoming);
      return;
    }
    const existingTime = mediaTimestampMs(existing);
    const incomingTime = mediaTimestampMs(incoming);
    if (
      incomingTime > existingTime ||
      (preferIncomingOnTie && incomingTime >= existingTime)
    ) {
      byId.set(incoming.id, incoming);
    }
  };

  // When D1 read succeeded, cloud stores (D1 + KV) are authoritative so permanently purged
  // items do not resurrect from stale isolate memory. If D1 is unavailable (KV-only fallback),
  // retain same-isolate memory items alongside KV to shield against KV list eventual consistency.
  if (!d1ReadOk) {
    for (const localItem of store.media ?? []) {
      mergeMedia(localItem, false);
    }
  }
  for (const kvItem of kvMediaList) {
    mergeMedia(kvItem, true);
  }
  for (const d1Item of d1MediaList) {
    mergeMedia(d1Item, true);
  }

  const mergedMedia =
    d1ReadOk || kvReadOk
      ? Array.from(byId.values()).sort(
          (a, b) => Date.parse(b.createdAt || '1970-01-01') - Date.parse(a.createdAt || '1970-01-01')
        )
      : store.media ?? [];

  // Hydrate custom folders (per-owner when ownerEmail is provided)
  let nextFolders = store.mediaFolders ?? [];
  if (normalizedOwner) {
    let d1Folders: MediaFolder[] = [];
    let d1FolderReadOk = false;
    if (db) {
      try {
        await ensureCloudflareMediaTables(db);
        const fRes = await db
          .prepare(
            'SELECT id, owner_email, name, parent_id, path, created_at, updated_at FROM media_folders WHERE owner_email = ? ORDER BY path ASC LIMIT 200'
          )
          .bind(normalizedOwner)
          .all<Record<string, unknown>>();
        d1Folders = fRes.results.map((r) => ({
          id: String(r.id),
          ownerEmail: String(r.owner_email || normalizedOwner).trim().toLowerCase(),
          name: String(r.name || 'Folder'),
          parentId: r.parent_id ? String(r.parent_id) : null,
          path: normalizeFolderPath(String(r.path || '/')),
          createdAt: String(r.created_at || new Date().toISOString()),
          updatedAt: r.updated_at ? String(r.updated_at) : undefined,
        }));
        d1FolderReadOk = true;
      } catch {
        d1FolderReadOk = false;
      }
    }

    let kvFolderSnap: { folders?: MediaFolder[]; updatedAt?: string } | null = null;
    if (kv) {
      try {
        const raw = (await kv.get(`media_folders:${normalizedOwner}`, 'json')) as
          | { folders?: MediaFolder[]; updatedAt?: string }
          | MediaFolder[]
          | null;
        if (Array.isArray(raw)) {
          kvFolderSnap = { folders: raw };
        } else if (raw && Array.isArray(raw.folders)) {
          kvFolderSnap = raw;
        }
      } catch {
        kvFolderSnap = null;
      }
    }

    if (d1FolderReadOk && d1Folders.length > 0) {
      nextFolders = d1Folders;
    } else if (kvFolderSnap && Array.isArray(kvFolderSnap.folders)) {
      nextFolders = kvFolderSnap.folders;
    }
  } else if (db) {
    try {
      await ensureCloudflareMediaTables(db);
      const fRes = await db
        .prepare(
          'SELECT id, owner_email, name, parent_id, path, created_at, updated_at FROM media_folders ORDER BY path ASC LIMIT 200'
        )
        .all<Record<string, unknown>>();
      if (fRes.results.length > 0) {
        nextFolders = fRes.results.map((r) => ({
          id: String(r.id),
          ownerEmail: String(r.owner_email || 'owner@vz.gay').trim().toLowerCase(),
          name: String(r.name || 'Folder'),
          parentId: r.parent_id ? String(r.parent_id) : null,
          path: normalizeFolderPath(String(r.path || '/')),
          createdAt: String(r.created_at || new Date().toISOString()),
          updatedAt: r.updated_at ? String(r.updated_at) : undefined,
        }));
      }
    } catch {
      // Keep default/local folders
    }
  }

  const nextStore: WorkspaceStoreData = {
    ...store,
    media: mergedMedia,
    mediaFolders: nextFolders,
  };
  globalThis.__vzBuilderMemoryStore = cloneStore(nextStore);
  return nextStore;
}

/**
 * Fast-path single media lookup by ID across D1 (strongly consistent), KV fallback,
 * and isolate memory/local store for serving /api/media/[id] reliably across isolates.
 */
export async function findMediaByIdFromEdge(id: string): Promise<SiteMediaAsset | null> {
  const safeId = sanitizeMediaId(id);
  if (!safeId) return null;

  const { kv, db } = await getCloudflareBindings();

  if (db) {
    try {
      await ensureCloudflareMediaTables(db);
      const row = await db
        .prepare(
          'SELECT id, site_id, owner_email, filename, url, mime_type, original_mime_type, original_bytes, compressed_bytes, asset_kind, visibility, shared_with_json, metadata_json, created_at, deleted_at, purge_at, deleted_by FROM media_assets WHERE id = ?'
        )
        .bind(safeId)
        .first<Record<string, unknown>>();
      if (row) {
        const assembled = assembleMediaFromD1Row(row);
        if (assembled) return assembled;
      }
    } catch {
      // Fall through to KV / local store
    }
  }

  if (kv) {
    try {
      const cached = (await kv.get(`media:${safeId}`, 'json')) as SiteMediaAsset | null;
      if (cached && cached.id) return cached;
    } catch {
      // Fall through to local store
    }
  }

  const store = readWorkspaceStore();
  return (store.media ?? []).find((m) => m.id === safeId) ?? null;
}

/**
 * Hydrates workspace sites, media assets, and custom folders from Cloudflare D1 (BUILDER_DB)
 * and KV (TENANT_ROUTING_KV) into the current Worker isolate so sites & assets remain
 * consistent across GET /api/sites, /api/media/*, /api/trash, SSR, and /preview/[host].
 */
export async function hydrateWorkspaceStoreFromEdge(
  ownerEmail?: string | null
): Promise<WorkspaceStoreData> {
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
      await ensureCloudflareSitesColumns(db);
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
      await Promise.all(
        list.keys.slice(0, 60).map(async (k) => {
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
  const withSites: WorkspaceStoreData = {
    ...store,
    sites: mergedSites,
  };
  globalThis.__vzBuilderMemoryStore = cloneStore(withSites);
  return hydrateMediaStoreFromEdge(ownerEmail);
}

/**
 * Strongly-consistent edge-aware lookup by hostname for /preview/[host], /api/og,
 * /api/site-icon, and /api/tenant/[host]. Reads D1 (strongly consistent) AND KV
 * and always prefers the freshest updatedAt snapshot so newly published articles
 * appear immediately without waiting for Cloudflare KV's 60s edge cache TTL.
 */
export async function findSiteByHostnameFromEdge(
  hostname: string,
  options: { includeDeleted?: boolean; includeDrafts?: boolean } = {}
): Promise<SiteProject | null> {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return null;
  const allowDrafts = options.includeDrafts === true;

  const { kv, db } = await getCloudflareBindings();

  let d1Site: SiteProject | null = null;
  if (db) {
    try {
      await ensureCloudflareSitesColumns(db);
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
        d1Site = await assembleSiteFromD1Row(db, row);
      }
    } catch {
      // Fall through to KV / local store
    }
  }

  let kvSite: SiteProject | null = null;
  if (kv) {
    try {
      const cached = (await kv.get(`site:${normalized}`, 'json')) as SiteProject | null;
      if (cached && cached.hostname) {
        kvSite = cached;
      }
    } catch {
      // Fall through to local store
    }
  }

  const cloudWinner = pickNewestSiteCandidate(d1Site, kvSite);
  if (cloudWinner) {
    // Auto-heal stale KV cache when strongly consistent D1 has newer published data
    if (
      kv &&
      d1Site &&
      cloudWinner === d1Site &&
      siteTimestampMs(d1Site) > siteTimestampMs(kvSite)
    ) {
      try {
        if (d1Site.status === 'published' && !d1Site.deletedAt) {
          await kv.put(`site:${normalized}`, JSON.stringify(d1Site));
        } else {
          await kv.delete(`site:${normalized}`);
        }
      } catch {
        // Non-fatal
      }
    }

    if (!options.includeDeleted && cloudWinner.deletedAt) return null;
    if (!allowDrafts && cloudWinner.status !== 'published') return null;
    return cloudWinner;
  }

  const store = readWorkspaceStore();
  const localMatch =
    store.sites.find((s) => s.hostname.trim().toLowerCase() === normalized) ?? null;
  if (!localMatch) return null;
  if (!options.includeDeleted && localMatch.deletedAt) return null;
  if (!allowDrafts && localMatch.status !== 'published') return null;
  return localMatch;
}

/**
 * Updates owner_email for site-scoped media assets in Cloudflare D1 when
 * a site ownership transfer opts to include attached site media.
 */
export async function syncTransferredMediaOwnerToCloudflareEdge(
  mediaIds: string[],
  newOwnerEmail: string
): Promise<{ d1Updated: number }> {
  if (!mediaIds.length) return { d1Updated: 0 };
  const { db } = await getCloudflareBindings();
  if (!db) return { d1Updated: 0 };

  const cleanOwner = newOwnerEmail.trim().toLowerCase();
  let d1Updated = 0;
  for (const id of mediaIds.slice(0, 500)) {
    try {
      await db
        .prepare('UPDATE media_assets SET owner_email = ? WHERE id = ?')
        .bind(cleanOwner, id)
        .run();
      d1Updated += 1;
    } catch {
      // Non-fatal in preview or read-only schemas
    }
  }
  return { d1Updated };
}

function sanitizeCowArchiveFileName(archiveKey: string): string {
  return archiveKey.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
}

/**
 * Stores a Gzip-compressed cold CoW revision archive chunk into Cloudflare R2
 * (`BUILDER_MEDIA_R2` under `cow-revisions/...`) with confined local disk fallback.
 */
export async function storeCowGzipArchiveOnServer(
  archiveKey: string,
  gzipBytes: Uint8Array
): Promise<'r2' | 'local' | 'memory'> {
  const cleanKey = archiveKey.replace(/^\/+/, '').replace(/\.\.+/g, '');
  const { r2 } = await getCloudflareBindings();
  if (r2) {
    try {
      await r2.put(cleanKey, gzipBytes, {
        httpMetadata: {
          contentType: 'application/gzip',
          cacheControl: 'private, max-age=31536000, immutable',
        },
        customMetadata: {
          storageEngine: 'vz-btrfs-cow-v1',
        },
      });
      return 'r2';
    } catch {
      // Fall through to local disk fallback
    }
  }

  try {
    if (!fs.existsSync(COW_ARCHIVE_DIR)) {
      fs.mkdirSync(COW_ARCHIVE_DIR, { recursive: true });
    }
    const target = path.resolve(COW_ARCHIVE_DIR, sanitizeCowArchiveFileName(cleanKey));
    assertConfinedPath(target, COW_ARCHIVE_DIR);
    fs.writeFileSync(target, gzipBytes);
    return 'local';
  } catch {
    return 'memory';
  }
}

export async function readCowGzipArchiveOnServer(
  archiveKey: string
): Promise<Uint8Array | null> {
  const cleanKey = archiveKey.replace(/^\/+/, '').replace(/\.\.+/g, '');
  const { r2 } = await getCloudflareBindings();
  if (r2) {
    try {
      const obj = await r2.get(cleanKey);
      if (obj) {
        return new Uint8Array(await obj.arrayBuffer());
      }
    } catch {
      // Fall through to local disk
    }
  }

  try {
    const target = path.resolve(COW_ARCHIVE_DIR, sanitizeCowArchiveFileName(cleanKey));
    assertConfinedPath(target, COW_ARCHIVE_DIR);
    if (fs.existsSync(target)) {
      return new Uint8Array(fs.readFileSync(target));
    }
  } catch {
    // ignore
  }
  return null;
}

export async function readSiteCowHistoryOnServer(
  siteId: string
): Promise<SiteCowVersionHistory | null> {
  const safeSiteId = sanitizeMediaId(siteId);
  if (!safeSiteId) return null;

  const { kv } = await getCloudflareBindings();
  if (kv) {
    try {
      const fromKv = (await kv.get(
        `cow_history:${safeSiteId}`,
        'json'
      )) as SiteCowVersionHistory | null;
      if (fromKv && fromKv.siteId === safeSiteId) {
        return fromKv;
      }
    } catch {
      // Fall through to local workspace store
    }
  }

  const store = readWorkspaceStore();
  return store.cowVersionHistories?.[safeSiteId] ?? null;
}

export async function writeSiteCowHistoryOnServer(
  siteId: string,
  history: SiteCowVersionHistory
): Promise<{ kvSynced: boolean; localSaved: boolean }> {
  const safeSiteId = sanitizeMediaId(siteId);
  let kvSynced = false;

  const { kv } = await getCloudflareBindings();
  if (kv) {
    try {
      await kv.put(`cow_history:${safeSiteId}`, JSON.stringify(history));
      kvSynced = true;
    } catch {
      kvSynced = false;
    }
  }

  const store = readWorkspaceStore();
  store.cowVersionHistories = {
    ...(store.cowVersionHistories ?? {}),
    [safeSiteId]: history,
  };
  writeWorkspaceStore(store);
  return { kvSynced, localSaved: true };
}



