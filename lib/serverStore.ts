import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT,
  DEFAULT_BLOG_FIXED_CAP_FALLBACK,
  LEGACY_BLOG_DAILY_FAIR_USE_LIMIT,
} from './domainRules';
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
 * Inspects binary magic header for PDF (%PDF-) or raster images.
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

async function getOptionalR2Bucket(): Promise<CloudflareR2BucketLike | null> {
  try {
    const cf = await import('@opennextjs/cloudflare');
    if (typeof cf.getCloudflareContext === 'function') {
      const ctx = await cf.getCloudflareContext({ async: true });
      const env = ctx?.env as Record<string, unknown> | undefined;
      const bucket = env?.BUILDER_MEDIA_R2 as CloudflareR2BucketLike | undefined;
      if (bucket && typeof bucket.put === 'function' && typeof bucket.get === 'function') {
        return bucket;
      }
    }
  } catch {
    // Not running inside Cloudflare Workers or R2 not bound yet
  }
  return null;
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
