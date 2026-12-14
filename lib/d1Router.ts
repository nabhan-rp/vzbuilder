import type { MediaAssetVisibility, ServiceType } from './types';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

export type D1ShardRole =
  | 'master'
  | 'studio'
  | 'blog'
  | 'business'
  | 'media'
  | 'moderation';

export type SiteShardRole = 'studio' | 'blog' | 'business';

export interface MultiD1Bindings {
  /** Master Registry & legacy fallback (`BUILDER_DB` -> `vzbuilder-db`) */
  master: D1DatabaseLike | null;
  /** VZ Web Builder Personal (`BUILDER_STUDIO_DB` -> `vzbuilder-studio-db`) */
  studio: D1DatabaseLike | null;
  /** VZ Go-Blog & Auto-Post (`BUILDER_BLOG_DB` -> `vzbuilder-blog-db`) */
  blog: D1DatabaseLike | null;
  /** VZ Business Marketplace (`BUILDER_BUSINESS_DB` -> `vzbuilder-business-db`) */
  business: D1DatabaseLike | null;
  /** Media Library & Folders (`BUILDER_MEDIA_DB` -> `vzbuilder-media-db`) */
  media: D1DatabaseLike | null;
  /** Trust & Safety, Audit Logs & Legal Consent (`BUILDER_MODERATION_DB` -> `vzbuilder-moderation-db`) */
  moderation: D1DatabaseLike | null;
}

export interface D1ShardPair {
  primary: D1DatabaseLike | null;
  fallback: D1DatabaseLike | null;
  isDedicatedShard: boolean;
  role: D1ShardRole;
}

export interface MultiD1TopologySummary {
  totalConfigured: number;
  maxDatabases: 6;
  mode: 'multi_d1_6' | 'hybrid_d1' | 'single_master_d1' | 'local_fallback';
  shards: Record<D1ShardRole, boolean>;
}

export const MODULAR_D1_BINDING_SPECS = [
  {
    role: 'master' as const,
    binding: 'BUILDER_DB',
    databaseName: 'vzbuilder-db',
    location: 'apac',
    description: 'Master Registry, routing index, subdomain lock, and legacy fallback',
  },
  {
    role: 'studio' as const,
    binding: 'BUILDER_STUDIO_DB',
    databaseName: 'vzbuilder-studio-db',
    location: 'apac',
    description: 'VZ Web Builder Personal sites (*.orgz.top, *.kopi.pw) & multi-page blocks',
  },
  {
    role: 'blog' as const,
    binding: 'BUILDER_BLOG_DB',
    databaseName: 'vzbuilder-blog-db',
    location: 'apac',
    description: 'VZ Go-Blog sites (*.kaca.blog), blog_posts, autopost_jobs & autopost_logs',
  },
  {
    role: 'business' as const,
    binding: 'BUILDER_BUSINESS_DB',
    databaseName: 'vzbuilder-business-db',
    location: 'apac',
    description: 'VZ Business Marketplace sites (*.jajanan.online) & marketplace_products',
  },
  {
    role: 'media' as const,
    binding: 'BUILDER_MEDIA_DB',
    databaseName: 'vzbuilder-media-db',
    location: 'apac',
    description: 'Media Library metadata (media_assets & media_folders) linked to R2',
  },
  {
    role: 'moderation' as const,
    binding: 'BUILDER_MODERATION_DB',
    databaseName: 'vzbuilder-moderation-db',
    location: 'apac',
    description: 'Trust & Safety abuse_reports, site_audit_logs & legal_consents',
  },
] as const;

function asD1Database(candidate: unknown): D1DatabaseLike | null {
  if (
    candidate &&
    typeof candidate === 'object' &&
    typeof (candidate as D1DatabaseLike).prepare === 'function'
  ) {
    return candidate as D1DatabaseLike;
  }
  return null;
}

/**
 * Extracts all 6 modular D1 bindings from a Cloudflare Worker `env` record.
 * Gracefully leaves unbound specialist shards as `null` so routing falls back to `master` (`BUILDER_DB`).
 */
export function extractMultiD1Bindings(
  env: Record<string, unknown> | null | undefined
): MultiD1Bindings {
  if (!env) {
    return {
      master: null,
      studio: null,
      blog: null,
      business: null,
      media: null,
      moderation: null,
    };
  }
  return {
    master: asD1Database(env.BUILDER_DB),
    studio: asD1Database(env.BUILDER_STUDIO_DB),
    blog: asD1Database(env.BUILDER_BLOG_DB),
    business: asD1Database(env.BUILDER_BUSINESS_DB),
    media: asD1Database(env.BUILDER_MEDIA_DB),
    moderation: asD1Database(env.BUILDER_MODERATION_DB),
  };
}

export function createSingleMasterD1Bindings(
  master: D1DatabaseLike | null
): MultiD1Bindings {
  return {
    master,
    studio: null,
    blog: null,
    business: null,
    media: null,
    moderation: null,
  };
}

export function resolveShardRoleForService(service: ServiceType): SiteShardRole {
  if (service === 'blog') return 'blog';
  if (service === 'business') return 'business';
  return 'studio';
}

export function resolveShardRoleForHostname(hostname: string): SiteShardRole | null {
  const host = hostname.trim().toLowerCase();
  if (!host) return null;
  if (host.endsWith('.kaca.blog')) return 'blog';
  if (host.endsWith('.jajanan.online')) return 'business';
  if (host.endsWith('.orgz.top') || host.endsWith('.kopi.pw')) return 'studio';
  return null;
}

function dedupeDbs(list: Array<D1DatabaseLike | null | undefined>): D1DatabaseLike[] {
  const out: D1DatabaseLike[] = [];
  for (const db of list) {
    if (db && !out.includes(db)) {
      out.push(db);
    }
  }
  return out;
}

/**
 * Resolves the primary specialist D1 shard and Master Registry fallback for a given site service.
 */
export function getSiteShardDbPair(
  d1: MultiD1Bindings,
  service: ServiceType
): D1ShardPair {
  const role = resolveShardRoleForService(service);
  const specialist = d1[role];
  if (specialist) {
    const fallback = d1.master && d1.master !== specialist ? d1.master : null;
    return {
      primary: specialist,
      fallback,
      isDedicatedShard: specialist !== d1.master,
      role,
    };
  }
  return {
    primary: d1.master,
    fallback: null,
    isDedicatedShard: false,
    role: 'master',
  };
}

/**
 * Returns the ordered, deduplicated D1 databases to search for a hostname.
 * Wildcard subdomains probe their specialist shard first and fall back to Master `BUILDER_DB`.
 * Custom domains probe Master Registry first (fast global index) followed by all specialist shards.
 */
export function getCandidateDbsForHostname(
  d1: MultiD1Bindings,
  hostname: string
): D1DatabaseLike[] {
  const role = resolveShardRoleForHostname(hostname);
  if (role) {
    return dedupeDbs([d1[role], d1.master]);
  }
  return dedupeDbs([d1.master, d1.studio, d1.blog, d1.business]);
}

/**
 * Returns all unique D1 databases that can hold site records (for workspace hydration,
 * subdomain takeover lock checks, and 14-day Recycle Bin purge).
 */
export function getAllUniqueSiteDbs(d1: MultiD1Bindings): D1DatabaseLike[] {
  return dedupeDbs([d1.studio, d1.blog, d1.business, d1.master]);
}

/**
 * Returns unique D1 databases that may contain scheduled Auto-Post jobs (`BUILDER_BLOG_DB` + Master fallback).
 */
export function getBlogAutopostDbs(d1: MultiD1Bindings): D1DatabaseLike[] {
  return dedupeDbs([d1.blog, d1.master]);
}

export function getMediaDbPair(d1: MultiD1Bindings): D1ShardPair {
  if (d1.media) {
    const fallback = d1.master && d1.master !== d1.media ? d1.master : null;
    return {
      primary: d1.media,
      fallback,
      isDedicatedShard: d1.media !== d1.master,
      role: 'media',
    };
  }
  return {
    primary: d1.master,
    fallback: null,
    isDedicatedShard: false,
    role: 'master',
  };
}

export function getModerationDbPair(d1: MultiD1Bindings): D1ShardPair {
  if (d1.moderation) {
    const fallback = d1.master && d1.master !== d1.moderation ? d1.master : null;
    return {
      primary: d1.moderation,
      fallback,
      isDedicatedShard: d1.moderation !== d1.master,
      role: 'moderation',
    };
  }
  return {
    primary: d1.master,
    fallback: null,
    isDedicatedShard: false,
    role: 'master',
  };
}

export function hasAnyBoundD1(d1: MultiD1Bindings): boolean {
  return Boolean(
    d1.master || d1.studio || d1.blog || d1.business || d1.media || d1.moderation
  );
}

export function getMultiD1TopologySummary(d1: MultiD1Bindings): MultiD1TopologySummary {
  const shards: Record<D1ShardRole, boolean> = {
    master: Boolean(d1.master),
    studio: Boolean(d1.studio),
    blog: Boolean(d1.blog),
    business: Boolean(d1.business),
    media: Boolean(d1.media),
    moderation: Boolean(d1.moderation),
  };
  const totalConfigured = Object.values(shards).filter(Boolean).length;
  const specialistCount =
    Number(shards.studio) +
    Number(shards.blog) +
    Number(shards.business) +
    Number(shards.media) +
    Number(shards.moderation);

  let mode: MultiD1TopologySummary['mode'] = 'local_fallback';
  if (totalConfigured === 6) {
    mode = 'multi_d1_6';
  } else if (specialistCount > 0) {
    mode = 'hybrid_d1';
  } else if (shards.master) {
    mode = 'single_master_d1';
  }

  return {
    totalConfigured,
    maxDatabases: 6,
    mode,
    shards,
  };
}

// ---------------------------------------------------------------------------
// Zero-Friction Auto-DDL Bootstrap (No Manual CLI Migrations Required)
// ---------------------------------------------------------------------------

const initializedSiteDbs = new WeakSet<object>();
const initializedMediaDbs = new WeakSet<object>();
const initializedModerationDbs = new WeakSet<object>();

/**
 * Idempotently bootstraps `sites`, `site_access_members`, `blog_posts`, `marketplace_products`,
 * `autopost_jobs`, and `autopost_logs` on any site D1 shard (or Master `BUILDER_DB`),
 * runs safe legacy column upgrades, drops redundant/superseded legacy indexes to reduce D1 writes,
 * and creates covering composite & partial indexes to eliminate full-table scans and temp sorts.
 * Runs at most once per D1 instance per Worker isolate.
 */
export async function ensureSiteShardSchema(db: D1DatabaseLike): Promise<boolean> {
  if (initializedSiteDbs.has(db)) return true;

  const tableStatements = [
    `CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      service TEXT NOT NULL,
      account_mode TEXT NOT NULL,
      slug TEXT NOT NULL,
      root_domain TEXT NOT NULL,
      hostname TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'published',
      owner_sub TEXT NOT NULL,
      owner_email TEXT NOT NULL,
      seo_title TEXT NOT NULL,
      seo_description TEXT NOT NULL DEFAULT '',
      theme_json TEXT NOT NULL DEFAULT '{}',
      blocks_json TEXT NOT NULL DEFAULT '[]',
      webhook_enabled INTEGER NOT NULL DEFAULT 1,
      rss_enabled INTEGER NOT NULL DEFAULT 1,
      monthly_views INTEGER NOT NULL DEFAULT 0,
      payload_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      published_at TEXT,
      deleted_at TEXT,
      purge_at TEXT,
      deleted_by TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS site_access_members (
      site_id TEXT NOT NULL,
      member_email TEXT NOT NULL,
      access_role TEXT NOT NULL,
      PRIMARY KEY (site_id, member_email, access_role)
    )`,
    `CREATE TABLE IF NOT EXISTS blog_posts (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      image_url TEXT,
      short_url TEXT,
      author_name TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      published_at TEXT,
      scheduled_at TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(site_id, slug)
    )`,
    `CREATE TABLE IF NOT EXISTS marketplace_products (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      sku TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      price_idr INTEGER NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL DEFAULT '',
      image_url TEXT,
      short_url TEXT,
      checkout_url TEXT NOT NULL DEFAULT '',
      qris_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'active',
      featured INTEGER NOT NULL DEFAULT 0,
      published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS autopost_jobs (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      site_hostname TEXT NOT NULL,
      service TEXT NOT NULL,
      payload_type TEXT NOT NULL,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      tags_json TEXT NOT NULL DEFAULT '[]',
      product_price_idr INTEGER,
      product_category TEXT,
      product_stock INTEGER,
      scheduled_at TEXT NOT NULL,
      recurrence TEXT NOT NULL DEFAULT 'once',
      status TEXT NOT NULL DEFAULT 'scheduled',
      last_run_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS autopost_logs (
      id TEXT PRIMARY KEY,
      job_id TEXT,
      site_id TEXT NOT NULL,
      site_hostname TEXT NOT NULL,
      trigger_type TEXT NOT NULL,
      outcome TEXT NOT NULL,
      message TEXT NOT NULL,
      executed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  ];

  // Run legacy ALTER TABLE statements BEFORE creating partial/composite indexes on newer columns
  const legacyAlterStatements = [
    'ALTER TABLE sites ADD COLUMN payload_json TEXT',
    'ALTER TABLE sites ADD COLUMN deleted_at TEXT',
    'ALTER TABLE sites ADD COLUMN purge_at TEXT',
    'ALTER TABLE sites ADD COLUMN deleted_by TEXT',
    'ALTER TABLE blog_posts ADD COLUMN image_url TEXT',
    'ALTER TABLE blog_posts ADD COLUMN short_url TEXT',
    'ALTER TABLE marketplace_products ADD COLUMN image_url TEXT',
    'ALTER TABLE marketplace_products ADD COLUMN short_url TEXT',
  ];

  // Drop redundant or superseded legacy indexes to cut unnecessary D1 row writes
  const dropLegacyIndexStatements = [
    'DROP INDEX IF EXISTS idx_sites_hostname',
    'DROP INDEX IF EXISTS idx_sites_owner',
    'DROP INDEX IF EXISTS idx_sites_service',
    'DROP INDEX IF EXISTS idx_sites_purge',
    'DROP INDEX IF EXISTS idx_blog_posts_site',
    'DROP INDEX IF EXISTS idx_marketplace_products_site',
  ];

  // Optimized composite & partial indexes matching exact production WHERE + ORDER BY clauses
  const indexStatements = [
    'CREATE INDEX IF NOT EXISTS idx_sites_owner_email_updated ON sites(owner_email COLLATE NOCASE, updated_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_sites_updated_at ON sites(updated_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_sites_purge_partial ON sites(purge_at) WHERE deleted_at IS NOT NULL AND purge_at IS NOT NULL',
    'CREATE INDEX IF NOT EXISTS idx_site_access_member_email ON site_access_members(member_email COLLATE NOCASE, site_id)',
    'CREATE INDEX IF NOT EXISTS idx_blog_posts_site_updated ON blog_posts(site_id, updated_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_blog_posts_public_feed ON blog_posts(site_id, status, published_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_marketplace_products_site_pub ON marketplace_products(site_id, published_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_marketplace_products_public ON marketplace_products(site_id, status, published_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_autopost_due ON autopost_jobs(status, scheduled_at)',
    'CREATE INDEX IF NOT EXISTS idx_autopost_site ON autopost_jobs(site_id)',
  ];

  let anySucceeded = false;
  for (const sql of tableStatements) {
    try {
      await db.prepare(sql).run();
      anySucceeded = true;
    } catch {
      // Non-fatal in read-only or mocked test D1 instances
    }
  }
  for (const sql of legacyAlterStatements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }
  for (const sql of dropLegacyIndexStatements) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Non-fatal in mocked or restricted D1 instances
    }
  }
  for (const sql of indexStatements) {
    try {
      await db.prepare(sql).run();
      anySucceeded = true;
    } catch {
      // Non-fatal in mocked or restricted D1 instances
    }
  }

  initializedSiteDbs.add(db);
  return anySucceeded;
}

/**
 * Idempotently bootstraps `media_assets`, `media_folders`, and `media_shares`
 * on `BUILDER_MEDIA_DB` (or fallback `BUILDER_DB`), with composite & partial indexes.
 */
export async function ensureMediaShardSchema(db: D1DatabaseLike): Promise<boolean> {
  if (initializedMediaDbs.has(db)) return true;

  const statements = [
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
    )`,
    `CREATE TABLE IF NOT EXISTS media_folders (
      id TEXT PRIMARY KEY,
      owner_email TEXT NOT NULL,
      name TEXT NOT NULL,
      parent_id TEXT,
      path TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS media_shares (
      media_id TEXT NOT NULL,
      shared_email TEXT NOT NULL,
      PRIMARY KEY (media_id, shared_email)
    )`,
    'DROP INDEX IF EXISTS idx_media_owner',
    'DROP INDEX IF EXISTS idx_media_purge',
    'DROP INDEX IF EXISTS idx_media_folders_owner',
    'CREATE INDEX IF NOT EXISTS idx_media_owner_created ON media_assets(owner_email COLLATE NOCASE, created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_media_created_at ON media_assets(created_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_media_purge_partial ON media_assets(purge_at) WHERE deleted_at IS NOT NULL AND purge_at IS NOT NULL',
    'CREATE INDEX IF NOT EXISTS idx_media_folders_owner_path ON media_folders(owner_email COLLATE NOCASE, path ASC)',
    'CREATE INDEX IF NOT EXISTS idx_media_shares_email ON media_shares(shared_email COLLATE NOCASE, media_id)',
  ];

  let anySucceeded = false;
  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
      anySucceeded = true;
    } catch {
      // Non-fatal per statement
    }
  }

  if (anySucceeded) {
    initializedMediaDbs.add(db);
  }
  return anySucceeded;
}

/**
 * Idempotently bootstraps `abuse_reports`, `site_audit_logs`, and `legal_consents`
 * on `BUILDER_MODERATION_DB` (or fallback `BUILDER_DB`), with DESC-aligned indexes.
 */
export async function ensureModerationShardSchema(db: D1DatabaseLike): Promise<boolean> {
  if (initializedModerationDbs.has(db)) return true;

  const statements = [
    `CREATE TABLE IF NOT EXISTS abuse_reports (
      ticket_id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      target_url TEXT NOT NULL,
      reporter_email TEXT NOT NULL,
      details TEXT NOT NULL,
      submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS site_audit_logs (
      id TEXT PRIMARY KEY,
      job_id TEXT,
      site_id TEXT NOT NULL,
      site_hostname TEXT NOT NULL,
      site_name TEXT,
      trigger_type TEXT NOT NULL,
      outcome TEXT NOT NULL,
      action_type TEXT,
      action_label TEXT,
      actor_email TEXT,
      message TEXT NOT NULL,
      executed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS legal_consents (
      email TEXT PRIMARY KEY,
      legal_version TEXT NOT NULL,
      accepted_terms INTEGER NOT NULL DEFAULT 1,
      accepted_privacy INTEGER NOT NULL DEFAULT 1,
      accepted_at TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'create_site'
    )`,
    'DROP INDEX IF EXISTS idx_abuse_submitted',
    'DROP INDEX IF EXISTS idx_audit_site_time',
    'CREATE INDEX IF NOT EXISTS idx_abuse_submitted_desc ON abuse_reports(submitted_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_audit_executed_desc ON site_audit_logs(executed_at DESC)',
    'CREATE INDEX IF NOT EXISTS idx_audit_site_time_desc ON site_audit_logs(site_id, executed_at DESC)',
  ];

  let anySucceeded = false;
  for (const sql of statements) {
    try {
      await db.prepare(sql).run();
      anySucceeded = true;
    } catch {
      // Non-fatal per statement
    }
  }

  if (anySucceeded) {
    initializedModerationDbs.add(db);
  }
  return anySucceeded;
}

// ---------------------------------------------------------------------------
// Optional R2 Public Custom Domain CDN URL Resolver (Safe HTTPS-only)
// ---------------------------------------------------------------------------

const PRIVATE_OR_LOCAL_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|::1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+)$/i;

/**
 * Validates and normalizes `R2_PUBLIC_CDN_BASE_URL` (e.g. `https://builder.vz.cdn.jajanserver.biz.id`).
 * Strictly requires `https://` and blocks loopback/private addresses.
 */
export function normalizeR2PublicCdnBaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!host || PRIVATE_OR_LOCAL_HOST_REGEX.test(host) || !host.includes('.')) {
      return null;
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return null;
  }
}

export function resolveR2PublicCdnBaseUrl(
  env?: Record<string, unknown> | null
): string | null {
  const fromEnv = normalizeR2PublicCdnBaseUrl(env?.R2_PUBLIC_CDN_BASE_URL);
  if (fromEnv) return fromEnv;
  if (typeof process !== 'undefined' && process.env) {
    return normalizeR2PublicCdnBaseUrl(process.env.R2_PUBLIC_CDN_BASE_URL);
  }
  return null;
}

export const R2_PRIVATE_MEDIA_PREFIX = 'media/';
export const R2_PUBLIC_MEDIA_PREFIX = 'public/';

export function sanitizeR2MediaAssetId(rawAssetId: string): string {
  return rawAssetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

/**
 * Canonical private vault key in R2 (`media/<id>`).
 * All uploads live here permanently and must be blocked at the edge WAF on the R2 Custom Domain.
 */
export function buildR2PrivateMediaKey(rawAssetId: string): string {
  const safeId = sanitizeR2MediaAssetId(rawAssetId);
  return `${R2_PRIVATE_MEDIA_PREFIX}${safeId}`;
}

/**
 * Isolated public CDN mirror key in R2 (`public/<id>`).
 * Populated ONLY for non-deleted, non-private assets actively embedded on a live `published` site.
 */
export function buildR2PublicMediaKey(rawAssetId: string): string {
  const safeId = sanitizeR2MediaAssetId(rawAssetId);
  return `${R2_PUBLIC_MEDIA_PREFIX}${safeId}`;
}

/**
 * Builds the delivery URL for a media asset.
 * - `private` & `shared` assets ALWAYS use the authenticated Worker proxy (`/api/media/<id>`).
 * - Actively published `public_site` assets use the isolated R2 Custom Domain CDN prefix
 *   (`https://<cdn>/public/<id>`) when configured, otherwise fall back safely to `/api/media/<id>`.
 */
export function buildMediaDeliveryUrl(
  rawAssetId: string,
  visibility: MediaAssetVisibility,
  r2PublicCdnBaseUrl?: string | null
): string {
  const safeId = sanitizeR2MediaAssetId(rawAssetId);
  if (!safeId) return '/api/media/invalid';
  if (visibility === 'public_site') {
    const cdnBase = normalizeR2PublicCdnBaseUrl(r2PublicCdnBaseUrl);
    if (cdnBase) {
      return `${cdnBase}/${R2_PUBLIC_MEDIA_PREFIX}${safeId}`;
    }
  }
  return `/api/media/${safeId}`;
}
