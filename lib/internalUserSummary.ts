import {
  getAllUniqueSiteDbs,
  getMediaDbPair,
  getSiteShardDbPair,
  type D1DatabaseLike,
  type MultiD1Bindings,
} from './d1Router';
import {
  buildDualIdentityCandidates,
  buildSqlInClause,
  matchesDualIdentityOwnership,
  type DualIdentityContext,
} from './identityOwnership';
import type { SiteProject, WorkspaceStoreData } from './types';

export type InternalSummaryServiceId = 'builder' | 'go-blog' | 'business';

export interface InternalUserSummaryHighlight {
  labelId: string;
  labelEn: string;
  value: string;
}

export interface InternalUserSummaryResponse {
  ok: true;
  serviceId: InternalSummaryServiceId;
  hasActivity: boolean;
  summaryId: string;
  summaryEn: string;
  highlights: InternalUserSummaryHighlight[];
  lastActivityAt: string | null;
}

const FORBIDDEN_SQL_MUTATION_RE =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|PRAGMA|REPLACE|ATTACH|DETACH|VACUUM|TRUNCATE|BEGIN|COMMIT|ROLLBACK)\b/i;

/**
 * Runtime guard enforcing that every internal summary query is strictly a single
 * read-only parameterized SELECT statement with a WHERE filter.
 */
export function assertStrictlyReadOnlySelectSql(sql: string): void {
  const trimmed = sql.trim();
  if (!/^SELECT\s+/i.test(trimmed)) {
    throw new Error('Only SELECT statements are allowed in internal read-only summary queries.');
  }
  if (trimmed.includes(';')) {
    throw new Error('Multi-statement SQL is forbidden in internal read-only summary queries.');
  }
  if (FORBIDDEN_SQL_MUTATION_RE.test(trimmed)) {
    throw new Error('Mutation or DDL keywords are forbidden in internal read-only summary queries.');
  }
  if (!/\bWHERE\b/i.test(trimmed)) {
    throw new Error('Internal read-only summary queries must contain a WHERE filter.');
  }
}

export function normalizeInternalSummaryServiceId(
  raw: string | null | undefined
): InternalSummaryServiceId {
  const clean = (raw ?? '').trim().toLowerCase();
  if (clean === 'go-blog' || clean === 'goblog' || clean === 'blog') {
    return 'go-blog';
  }
  if (clean === 'business' || clean === 'marketplace' || clean === 'commerce') {
    return 'business';
  }
  return 'builder';
}

function toIsoTimestampOrNull(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

function maxIsoTimestamp(current: string | null, candidate: unknown): string | null {
  const next = toIsoTimestampOrNull(candidate);
  if (!next) return current;
  if (!current) return next;
  return Date.parse(next) > Date.parse(current) ? next : current;
}

async function runReadOnlyQueryAll<T>(
  db: D1DatabaseLike,
  sql: string,
  params: unknown[]
): Promise<T[]> {
  assertStrictlyReadOnlySelectSql(sql);
  try {
    const res = await db
      .prepare(sql)
      .bind(...params)
      .all<T>();
    return Array.isArray(res?.results) ? res.results : [];
  } catch {
    return [];
  }
}

function uniqueDbs(list: Array<D1DatabaseLike | null | undefined>): D1DatabaseLike[] {
  const out: D1DatabaseLike[] = [];
  for (const db of list) {
    if (db && !out.includes(db)) {
      out.push(db);
    }
  }
  return out;
}

interface SiteSummaryRow {
  id: string;
  service?: string | null;
  updated_at?: string | null;
  published_at?: string | null;
  created_at?: string | null;
  payload_json?: string | null;
}

interface PostSummaryRow {
  id: string;
  published_at?: string | null;
  updated_at?: string | null;
}

interface ProductSummaryRow {
  id: string;
  published_at?: string | null;
}

interface MediaSummaryRow {
  id: string;
  created_at?: string | null;
}

function formatSummaryResponse(
  serviceId: InternalSummaryServiceId,
  counts: { primary: number; secondary: number },
  lastActivityAt: string | null
): InternalUserSummaryResponse {
  if (serviceId === 'go-blog') {
    const postCount = counts.primary;
    const blogCount = counts.secondary;
    const hasActivity = postCount > 0 || blogCount > 0;
    return {
      ok: true,
      serviceId: 'go-blog',
      hasActivity,
      summaryId: hasActivity
        ? `${postCount} artikel di ${blogCount} blog aktif`
        : 'Belum ada artikel atau blog aktif',
      summaryEn: hasActivity
        ? `${postCount} posts across ${blogCount} active blogs`
        : 'No blog posts or active blogs yet',
      highlights: [
        { labelId: 'Artikel blog', labelEn: 'Blog posts', value: String(postCount) },
        { labelId: 'Blog aktif', labelEn: 'Active blogs', value: String(blogCount) },
      ],
      lastActivityAt,
    };
  }

  if (serviceId === 'business') {
    const productCount = counts.primary;
    const businessSiteCount = counts.secondary;
    const hasActivity = productCount > 0 || businessSiteCount > 0;
    return {
      ok: true,
      serviceId: 'business',
      hasActivity,
      summaryId: hasActivity
        ? `${productCount} produk katalog & ${businessSiteCount} situs bisnis`
        : 'Belum ada produk katalog atau situs bisnis',
      summaryEn: hasActivity
        ? `${productCount} catalog products & ${businessSiteCount} business sites`
        : 'No catalog products or business sites yet',
      highlights: [
        { labelId: 'Produk katalog', labelEn: 'Catalog products', value: String(productCount) },
        { labelId: 'Situs bisnis', labelEn: 'Business sites', value: String(businessSiteCount) },
      ],
      lastActivityAt,
    };
  }

  const siteCount = counts.primary;
  const mediaCount = counts.secondary;
  const hasActivity = siteCount > 0 || mediaCount > 0;
  return {
    ok: true,
    serviceId: 'builder',
    hasActivity,
    summaryId: hasActivity
      ? `${siteCount} situs aktif & ${mediaCount} aset media`
      : 'Belum ada situs atau aset media',
    summaryEn: hasActivity
      ? `${siteCount} active sites & ${mediaCount} media assets`
      : 'No active sites or media assets yet',
    highlights: [
      { labelId: 'Situs web', labelEn: 'Websites', value: String(siteCount) },
      { labelId: 'Aset media', labelEn: 'Media assets', value: String(mediaCount) },
    ],
    lastActivityAt,
  };
}

/**
 * Executes strictly read-only parameterized SELECT queries against bound D1 shards
 * to produce the user's activity summary for `myaccount.vz.gay`.
 * Deduplicates IDs across specialist shards and Master DB so dual-synced records are never double-counted.
 */
export async function queryUserServiceSummaryFromD1(
  d1: MultiD1Bindings,
  serviceId: InternalSummaryServiceId,
  identity: DualIdentityContext
): Promise<InternalUserSummaryResponse> {
  const candidates = buildDualIdentityCandidates(identity);
  if (candidates.allOwnerSubCandidates.length === 0) {
    return formatSummaryResponse(serviceId, { primary: 0, secondary: 0 }, null);
  }

  const emailIn = buildSqlInClause(candidates.emails);
  const ownerSubIn = buildSqlInClause(candidates.allOwnerSubCandidates);

  const buildOwnerPredicate = (aliasPrefix = ''): { clause: string; params: string[] } => {
    const parts: string[] = [];
    const params: string[] = [];
    if (emailIn.placeholders) {
      parts.push(`LOWER(${aliasPrefix}owner_email) IN (${emailIn.placeholders})`);
      params.push(...emailIn.params);
    }
    if (ownerSubIn.placeholders) {
      parts.push(`LOWER(${aliasPrefix}owner_sub) IN (${ownerSubIn.placeholders})`);
      params.push(...ownerSubIn.params);
    }
    return {
      clause: parts.length > 0 ? `(${parts.join(' OR ')})` : '1 = 0',
      params,
    };
  };

  let lastActivityAt: string | null = null;

  if (serviceId === 'go-blog') {
    const pair = getSiteShardDbPair(d1, 'blog');
    const blogDbs = uniqueDbs([pair.primary, pair.fallback]);
    const blogSiteIds = new Set<string>();
    const postIds = new Set<string>();

    const sitePred = buildOwnerPredicate('');
    const joinPred = buildOwnerPredicate('s.');

    for (const db of blogDbs) {
      const siteRows = await runReadOnlyQueryAll<SiteSummaryRow>(
        db,
        `SELECT id, updated_at, published_at, created_at, payload_json FROM sites WHERE deleted_at IS NULL AND service = ? AND ${sitePred.clause} LIMIT 500`,
        ['blog', ...sitePred.params]
      );
      for (const row of siteRows) {
        blogSiteIds.add(String(row.id));
        lastActivityAt = maxIsoTimestamp(lastActivityAt, row.updated_at ?? row.published_at ?? row.created_at);
        if (typeof row.payload_json === 'string' && row.payload_json.length > 2) {
          try {
            const parsed = JSON.parse(row.payload_json) as Partial<SiteProject>;
            if (Array.isArray(parsed.posts)) {
              for (const post of parsed.posts) {
                if (post?.id) {
                  postIds.add(String(post.id));
                  lastActivityAt = maxIsoTimestamp(lastActivityAt, post.publishedAt ?? post.updatedAt);
                }
              }
            }
          } catch {
            // ignore malformed JSON
          }
        }
      }

      const joinedPosts = await runReadOnlyQueryAll<PostSummaryRow>(
        db,
        `SELECT bp.id, bp.published_at, bp.updated_at FROM blog_posts bp INNER JOIN sites s ON s.id = bp.site_id WHERE s.deleted_at IS NULL AND ${joinPred.clause} LIMIT 1000`,
        joinPred.params
      );
      for (const p of joinedPosts) {
        postIds.add(String(p.id));
        lastActivityAt = maxIsoTimestamp(lastActivityAt, p.published_at ?? p.updated_at);
      }

      // Compatibility query if a shard's blog_posts table carries an owner_email column directly
      if (emailIn.placeholders) {
        const directOwnerPosts = await runReadOnlyQueryAll<PostSummaryRow>(
          db,
          `SELECT id, published_at, updated_at FROM blog_posts WHERE LOWER(owner_email) IN (${emailIn.placeholders}) LIMIT 1000`,
          emailIn.params
        );
        for (const p of directOwnerPosts) {
          postIds.add(String(p.id));
          lastActivityAt = maxIsoTimestamp(lastActivityAt, p.published_at ?? p.updated_at);
        }
      }
    }

    return formatSummaryResponse(
      'go-blog',
      { primary: postIds.size, secondary: blogSiteIds.size },
      lastActivityAt
    );
  }

  if (serviceId === 'business') {
    const pair = getSiteShardDbPair(d1, 'business');
    const bizDbs = uniqueDbs([pair.primary, pair.fallback]);
    const bizSiteIds = new Set<string>();
    const productIds = new Set<string>();

    const sitePred = buildOwnerPredicate('');
    const joinPred = buildOwnerPredicate('s.');

    for (const db of bizDbs) {
      const siteRows = await runReadOnlyQueryAll<SiteSummaryRow>(
        db,
        `SELECT id, updated_at, published_at, created_at, payload_json FROM sites WHERE deleted_at IS NULL AND service = ? AND ${sitePred.clause} LIMIT 500`,
        ['business', ...sitePred.params]
      );
      for (const row of siteRows) {
        bizSiteIds.add(String(row.id));
        lastActivityAt = maxIsoTimestamp(lastActivityAt, row.updated_at ?? row.published_at ?? row.created_at);
        if (typeof row.payload_json === 'string' && row.payload_json.length > 2) {
          try {
            const parsed = JSON.parse(row.payload_json) as Partial<SiteProject>;
            if (Array.isArray(parsed.products)) {
              for (const prod of parsed.products) {
                if (prod?.id) {
                  productIds.add(String(prod.id));
                  lastActivityAt = maxIsoTimestamp(lastActivityAt, prod.publishedAt);
                }
              }
            }
          } catch {
            // ignore malformed JSON
          }
        }
      }

      const joinedProducts = await runReadOnlyQueryAll<ProductSummaryRow>(
        db,
        `SELECT mp.id, mp.published_at FROM marketplace_products mp INNER JOIN sites s ON s.id = mp.site_id WHERE s.deleted_at IS NULL AND ${joinPred.clause} LIMIT 1000`,
        joinPred.params
      );
      for (const prod of joinedProducts) {
        productIds.add(String(prod.id));
        lastActivityAt = maxIsoTimestamp(lastActivityAt, prod.published_at);
      }

      if (emailIn.placeholders) {
        const directOwnerProducts = await runReadOnlyQueryAll<ProductSummaryRow>(
          db,
          `SELECT id, published_at FROM marketplace_products WHERE LOWER(owner_email) IN (${emailIn.placeholders}) LIMIT 1000`,
          emailIn.params
        );
        for (const prod of directOwnerProducts) {
          productIds.add(String(prod.id));
          lastActivityAt = maxIsoTimestamp(lastActivityAt, prod.published_at);
        }
      }
    }

    return formatSummaryResponse(
      'business',
      { primary: productIds.size, secondary: bizSiteIds.size },
      lastActivityAt
    );
  }

  // Default: serviceId === 'builder' -> count active sites across sites shards & media_assets across media shards
  const siteDbs = getAllUniqueSiteDbs(d1);
  const siteIds = new Set<string>();
  const sitePred = buildOwnerPredicate('');

  for (const db of siteDbs) {
    const siteRows = await runReadOnlyQueryAll<SiteSummaryRow>(
      db,
      `SELECT id, updated_at, published_at, created_at FROM sites WHERE deleted_at IS NULL AND ${sitePred.clause} LIMIT 500`,
      sitePred.params
    );
    for (const row of siteRows) {
      siteIds.add(String(row.id));
      lastActivityAt = maxIsoTimestamp(lastActivityAt, row.updated_at ?? row.published_at ?? row.created_at);
    }
  }

  const mediaPair = getMediaDbPair(d1);
  const mediaDbs = uniqueDbs([mediaPair.primary, mediaPair.fallback]);
  const mediaIds = new Set<string>();

  if (emailIn.placeholders) {
    for (const db of mediaDbs) {
      const mediaRows = await runReadOnlyQueryAll<MediaSummaryRow>(
        db,
        `SELECT id, created_at FROM media_assets WHERE deleted_at IS NULL AND LOWER(owner_email) IN (${emailIn.placeholders}) LIMIT 1000`,
        emailIn.params
      );
      for (const row of mediaRows) {
        mediaIds.add(String(row.id));
        lastActivityAt = maxIsoTimestamp(lastActivityAt, row.created_at);
      }
    }
  }

  return formatSummaryResponse(
    'builder',
    { primary: siteIds.size, secondary: mediaIds.size },
    lastActivityAt
  );
}

/**
 * Pure read-only fallback summary calculator for environments without bound Cloudflare D1
 * (e.g. local Next.js preview).
 */
export function computeUserServiceSummaryFromStore(
  store: WorkspaceStoreData,
  serviceId: InternalSummaryServiceId,
  identity: DualIdentityContext
): InternalUserSummaryResponse {
  const candidates = buildDualIdentityCandidates(identity);
  if (candidates.allOwnerSubCandidates.length === 0) {
    return formatSummaryResponse(serviceId, { primary: 0, secondary: 0 }, null);
  }

  const ownedSites = (store.sites ?? []).filter(
    (s) =>
      !s.deletedAt &&
      matchesDualIdentityOwnership({ ownerEmail: s.ownerEmail, ownerSub: s.ownerSub }, identity)
  );

  let lastActivityAt: string | null = null;

  if (serviceId === 'go-blog') {
    const blogSites = ownedSites.filter((s) => s.service === 'blog');
    let postCount = 0;
    for (const site of blogSites) {
      lastActivityAt = maxIsoTimestamp(lastActivityAt, site.updatedAt ?? site.publishedAt ?? site.createdAt);
      for (const post of site.posts ?? []) {
        postCount += 1;
        lastActivityAt = maxIsoTimestamp(lastActivityAt, post.publishedAt ?? post.updatedAt);
      }
    }
    return formatSummaryResponse(
      'go-blog',
      { primary: postCount, secondary: blogSites.length },
      lastActivityAt
    );
  }

  if (serviceId === 'business') {
    const bizSites = ownedSites.filter((s) => s.service === 'business');
    let productCount = 0;
    for (const site of bizSites) {
      lastActivityAt = maxIsoTimestamp(lastActivityAt, site.updatedAt ?? site.publishedAt ?? site.createdAt);
      for (const prod of site.products ?? []) {
        productCount += 1;
        lastActivityAt = maxIsoTimestamp(lastActivityAt, prod.publishedAt);
      }
    }
    return formatSummaryResponse(
      'business',
      { primary: productCount, secondary: bizSites.length },
      lastActivityAt
    );
  }

  for (const site of ownedSites) {
    lastActivityAt = maxIsoTimestamp(lastActivityAt, site.updatedAt ?? site.publishedAt ?? site.createdAt);
  }

  const ownedMedia = (store.media ?? []).filter(
    (m) => !m.deletedAt && matchesDualIdentityOwnership({ ownerEmail: m.ownerEmail }, identity)
  );
  for (const asset of ownedMedia) {
    lastActivityAt = maxIsoTimestamp(lastActivityAt, asset.createdAt);
  }

  return formatSummaryResponse(
    'builder',
    { primary: ownedSites.length, secondary: ownedMedia.length },
    lastActivityAt
  );
}
