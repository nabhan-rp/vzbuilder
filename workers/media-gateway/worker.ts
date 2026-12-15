/**
 * `vzbuilder-media` — Headless Internal Media Gateway Worker for the 5-Worker `vzbuilder` Monorepo.
 *
 * Security & Route Isolation:
 * - Zero public routes (does NOT claim `media.vz.gay/*`, avoiding collision with `vzstudio`'s `vzmedia`).
 * - Accessible strictly via Cloudflare Service Binding (`VZBUILDER_MEDIA`) authenticated with
 *   constant-time `X-VZ-Internal-Secret`.
 * - Isolates binary uploads, magic-bytes verification, SVG sanitization, SHA-256 per-account
 *   deduplication, zero-buffer R2 streaming, `media/` <-> `public/` mirror sync, and cross-service
 *   ecosystem imports (`vzphotos`, `vzmedia`, `vzdesk`) in its own 128 MB isolate RAM budget.
 */

import {
  buildR2PrivateMediaKey,
  buildR2PublicMediaKey,
  ensureMediaShardSchema,
  extractMultiD1Bindings,
  getMediaDbPair,
  resolveR2PublicCdnBaseUrl,
  sanitizeR2MediaAssetId,
  type D1DatabaseLike,
} from '../../lib/d1Router';
import {
  purgePublicMediaCdnEdgeCache,
  type EdgeCacheLike,
} from '../../lib/edgeCache';
import {
  buildDualIdentityCandidates,
  buildSqlInClause,
  type DualIdentityContext,
} from '../../lib/identityOwnership';
import {
  normalizeImportSourceService,
  validateAndSanitizeMediaBinary,
} from '../../lib/mediaBinaryValidation';
import {
  buildNonPublicSecurityHeaders,
  NON_PUBLIC_ROBOTS_HEADER,
} from '../../lib/mediaDeliverySecurity';
import { normalizeFolderPath } from '../../lib/mediaManager';
import type { SiteMediaAsset } from '../../lib/types';

export interface MediaGatewayR2ObjectLike {
  body?: ReadableStream<Uint8Array> | null;
  size?: number;
  etag?: string;
  arrayBuffer(): Promise<ArrayBuffer>;
  httpMetadata?: { contentType?: string; cacheControl?: string };
  customMetadata?: Record<string, string>;
}

export interface MediaGatewayR2Like {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | ReadableStream<Uint8Array>,
    options?: {
      httpMetadata?: { contentType?: string; cacheControl?: string };
      customMetadata?: Record<string, string>;
    }
  ): Promise<unknown>;
  get(key: string): Promise<MediaGatewayR2ObjectLike | null>;
  head?(key: string): Promise<{
    size?: number;
    etag?: string;
    httpMetadata?: { contentType?: string; cacheControl?: string };
  } | null>;
  delete(key: string): Promise<void>;
}

export interface MediaGatewayKVLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface MediaGatewayEnv {
  BUILDER_MEDIA_R2?: MediaGatewayR2Like;
  BUILDER_MEDIA_DB?: D1DatabaseLike;
  BUILDER_DB?: D1DatabaseLike;
  TENANT_ROUTING_KV?: MediaGatewayKVLike;
  R2_PUBLIC_CDN_BASE_URL?: string;
  INTERNAL_RPC_SECRET?: string;
}

const SAFE_STREAM_MIMES = new Set([
  'image/webp',
  'image/avif',
  'image/jxl',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/svg+xml',
  'application/pdf',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
  'audio/mp4',
  'audio/aac',
]);

function constantTimeSecretEqual(expected: string, provided: string): boolean {
  const a = new TextEncoder().encode(expected);
  const b = new TextEncoder().encode(provided);
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function gatewayError(status: number, payload: Record<string, unknown>): Response {
  return Response.json(payload, {
    status,
    headers: buildNonPublicSecurityHeaders(),
  });
}

async function persistMediaMetadataToD1(
  env: MediaGatewayEnv,
  asset: SiteMediaAsset
): Promise<{ d1Synced: boolean; kvSynced: boolean }> {
  const d1 = extractMultiD1Bindings(env as unknown as Record<string, unknown>);
  const pair = getMediaDbPair(d1);
  let d1Synced = false;
  let kvSynced = false;

  const targetDbs: D1DatabaseLike[] = [];
  if (pair.primary) targetDbs.push(pair.primary);
  if (pair.fallback && !targetDbs.includes(pair.fallback)) {
    targetDbs.push(pair.fallback);
  }

  for (const db of targetDbs) {
    try {
      await ensureMediaShardSchema(db);
      await db
        .prepare(
          `INSERT INTO media_assets (
            id, site_id, owner_email, filename, url, mime_type, original_mime_type,
            original_bytes, compressed_bytes, width, height, preset, folder_id, folder_path,
            original_sha256, compressed_sha256, visibility, shared_with_json,
            deleted_at, purge_at, deleted_by, payload_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            site_id = excluded.site_id,
            owner_email = excluded.owner_email,
            filename = excluded.filename,
            url = excluded.url,
            mime_type = excluded.mime_type,
            folder_id = excluded.folder_id,
            folder_path = excluded.folder_path,
            visibility = excluded.visibility,
            deleted_at = excluded.deleted_at,
            purge_at = excluded.purge_at,
            deleted_by = excluded.deleted_by,
            payload_json = excluded.payload_json,
            updated_at = excluded.updated_at`
        )
        .bind(
          asset.id,
          asset.siteId,
          asset.ownerEmail,
          asset.filename,
          asset.url,
          asset.mimeType,
          asset.originalMimeType,
          asset.originalBytes,
          asset.compressedBytes,
          asset.width,
          asset.height,
          asset.preset,
          asset.folderId ?? null,
          asset.folderPath ?? '/',
          asset.originalSha256 ?? null,
          asset.compressedSha256 ?? null,
          asset.visibility,
          JSON.stringify(asset.sharedWith ?? []),
          asset.deletedAt ?? null,
          asset.purgeAt ?? null,
          asset.deletedBy ?? null,
          JSON.stringify(asset),
          asset.createdAt,
          asset.updatedAt
        )
        .run();
      d1Synced = true;
    } catch {
      // Fall through to fallback shard / KV
    }
  }

  if (env.TENANT_ROUTING_KV) {
    try {
      await env.TENANT_ROUTING_KV.put(`media_meta:${asset.id}`, JSON.stringify(asset));
      kvSynced = true;
    } catch {
      // Non-fatal
    }
  }

  return { d1Synced, kvSynced };
}

async function findOwnerDuplicateInD1(
  env: MediaGatewayEnv,
  identity: DualIdentityContext,
  sha256: string
): Promise<SiteMediaAsset | null> {
  const d1 = extractMultiD1Bindings(env as unknown as Record<string, unknown>);
  const pair = getMediaDbPair(d1);
  const candidates = buildDualIdentityCandidates(identity);
  if (candidates.emails.length === 0) return null;

  const targetDbs: D1DatabaseLike[] = [];
  if (pair.primary) targetDbs.push(pair.primary);
  if (pair.fallback && !targetDbs.includes(pair.fallback)) {
    targetDbs.push(pair.fallback);
  }

  const emailIn = buildSqlInClause(candidates.emails);
  for (const db of targetDbs) {
    try {
      await ensureMediaShardSchema(db);
      const row = await db
        .prepare(
          `SELECT payload_json FROM media_assets
           WHERE deleted_at IS NULL
             AND LOWER(owner_email) IN (${emailIn.placeholders})
             AND (compressed_sha256 = ? OR original_sha256 = ?)
           LIMIT 1`
        )
        .bind(...emailIn.params, sha256, sha256)
        .first<{ payload_json?: string }>();
      if (row?.payload_json) {
        const parsed = JSON.parse(row.payload_json) as SiteMediaAsset;
        if (parsed?.id) return parsed;
      }
    } catch {
      // Try next DB
    }
  }

  return null;
}

export function createMediaGatewayWorker(
  options: { edgeCacheOverride?: EdgeCacheLike | null } = {}
) {
  return {
    async fetch(request: Request, env: MediaGatewayEnv): Promise<Response> {
      const url = new URL(request.url);

      // 1. Strict constant-time internal RPC secret check on EVERY request
      const expectedSecret = (env.INTERNAL_RPC_SECRET || '').trim();
      const providedSecret = (request.headers.get('X-VZ-Internal-Secret') || '').trim();
      if (!expectedSecret || !constantTimeSecretEqual(expectedSecret, providedSecret)) {
        return gatewayError(401, {
          ok: false,
          error: 'Unauthorized media gateway request.',
        });
      }

      // 2. Internal health probe
      if (url.pathname === '/internal/v1/health' && request.method === 'GET') {
        return Response.json(
          {
            ok: true,
            worker: 'vzbuilder-media',
            r2Bound: Boolean(env.BUILDER_MEDIA_R2),
            cdnConfigured: Boolean(resolveR2PublicCdnBaseUrl(env as Record<string, unknown>)),
          },
          { status: 200, headers: buildNonPublicSecurityHeaders() }
        );
      }

      // 3. Zero-buffer R2 Binary Stream (`GET /internal/v1/media/stream/:id`)
      const streamMatch = /^\/internal\/v1\/media\/stream\/([a-zA-Z0-9._-]+)$/.exec(url.pathname);
      if (streamMatch && request.method === 'GET') {
        if (!env.BUILDER_MEDIA_R2) {
          return gatewayError(503, { ok: false, error: 'BUILDER_MEDIA_R2 belum terhubung.' });
        }
        const safeId = sanitizeR2MediaAssetId(streamMatch[1]);
        if (!safeId) {
          return gatewayError(400, { ok: false, error: 'ID media tidak valid.' });
        }

        const obj = await env.BUILDER_MEDIA_R2.get(buildR2PrivateMediaKey(safeId));
        if (!obj) {
          return gatewayError(404, { ok: false, error: 'Objek media tidak ditemukan di R2.' });
        }

        const rawMime = obj.httpMetadata?.contentType || 'application/octet-stream';
        const safeMime = SAFE_STREAM_MIMES.has(rawMime) ? rawMime : 'application/octet-stream';
        const headers: Record<string, string> = {
          'Content-Type': safeMime,
          'Cache-Control': 'private, no-store, max-age=0',
          'X-Robots-Tag': NON_PUBLIC_ROBOTS_HEADER,
          'X-Content-Type-Options': 'nosniff',
          'X-VZ-Media-Gateway': 'vzbuilder-media',
        };
        if (typeof obj.size === 'number' && obj.size > 0) {
          headers['Content-Length'] = String(obj.size);
        }
        if (obj.etag) {
          headers['ETag'] = obj.etag;
        }

        if (obj.body) {
          return new Response(obj.body, { status: 200, headers });
        }
        const buf = await obj.arrayBuffer();
        return new Response(buf, { status: 200, headers });
      }

      // 4. Direct R2 Private Vault Write (`PUT /internal/v1/media/object/:id`) — offloaded from vzbuilder
      const objectMatch = /^\/internal\/v1\/media\/object\/([a-zA-Z0-9._-]+)$/.exec(url.pathname);
      if (objectMatch && request.method === 'PUT') {
        if (!env.BUILDER_MEDIA_R2) {
          return gatewayError(503, { ok: false, error: 'BUILDER_MEDIA_R2 belum terhubung.' });
        }
        const safeId = sanitizeR2MediaAssetId(objectMatch[1]);
        if (!safeId) {
          return gatewayError(400, { ok: false, error: 'ID media tidak valid.' });
        }
        const rawMime = (request.headers.get('Content-Type') || 'application/octet-stream')
          .split(';')[0]
          .trim()
          .toLowerCase();
        const safeMime = SAFE_STREAM_MIMES.has(rawMime) ? rawMime : 'application/octet-stream';
        const bytes = new Uint8Array(await request.arrayBuffer());
        if (bytes.byteLength === 0 || bytes.byteLength > 10 * 1024 * 1024) {
          return gatewayError(413, { ok: false, error: 'Ukuran biner media di luar batas 1 B – 10 MB.' });
        }
        const siteId = (request.headers.get('X-VZ-Site-Id') || 'account_shared').slice(0, 80);
        const filename = (request.headers.get('X-VZ-Filename') || `${safeId}.bin`).slice(0, 80);
        const ownerEmail = (request.headers.get('X-VZ-Owner-Email') || '').trim().toLowerCase().slice(0, 120);

        await env.BUILDER_MEDIA_R2.put(buildR2PrivateMediaKey(safeId), bytes, {
          httpMetadata: {
            contentType: safeMime,
            cacheControl: 'private, no-store, max-age=0',
          },
          customMetadata: {
            siteId,
            filename,
            ownerEmail,
            visibility: 'private',
          },
        });

        return Response.json(
          { ok: true, id: safeId, key: buildR2PrivateMediaKey(safeId), bytes: bytes.byteLength },
          { status: 201, headers: buildNonPublicSecurityHeaders() }
        );
      }

      // 5. Permanent Dual-Prefix Delete (`DELETE /internal/v1/media/object/:id`)
      if (objectMatch && request.method === 'DELETE') {
        if (!env.BUILDER_MEDIA_R2) {
          return gatewayError(503, { ok: false, error: 'BUILDER_MEDIA_R2 belum terhubung.' });
        }
        const safeId = sanitizeR2MediaAssetId(objectMatch[1]);
        if (!safeId) {
          return gatewayError(400, { ok: false, error: 'ID media tidak valid.' });
        }
        await Promise.all([
          env.BUILDER_MEDIA_R2.delete(buildR2PrivateMediaKey(safeId)).catch(() => {}),
          env.BUILDER_MEDIA_R2.delete(buildR2PublicMediaKey(safeId)).catch(() => {}),
        ]);
        const cdnBase = resolveR2PublicCdnBaseUrl(env as Record<string, unknown>);
        await purgePublicMediaCdnEdgeCache(safeId, cdnBase, options.edgeCacheOverride).catch(
          () => {}
        );
        return Response.json(
          { ok: true, deleted: true, id: safeId },
          { status: 200, headers: buildNonPublicSecurityHeaders() }
        );
      }

      // 6. R2 Public Mirror Sync/Revoke (`POST /internal/v1/media/mirror`)
      if (url.pathname === '/internal/v1/media/mirror' && request.method === 'POST') {
        if (!env.BUILDER_MEDIA_R2) {
          return gatewayError(503, { ok: false, error: 'BUILDER_MEDIA_R2 belum terhubung.' });
        }
        const body = (await request.json().catch(() => null)) as {
          action?: 'ensure' | 'revoke';
          id?: string;
          mimeType?: string;
          siteId?: string;
          filename?: string;
          ownerEmail?: string;
        } | null;

        const safeId = sanitizeR2MediaAssetId(body?.id || '');
        if (!body || !safeId || (body.action !== 'ensure' && body.action !== 'revoke')) {
          return gatewayError(400, { ok: false, error: 'action (ensure|revoke) dan id wajib diisi.' });
        }

        const privateKey = buildR2PrivateMediaKey(safeId);
        const publicKey = buildR2PublicMediaKey(safeId);

        if (body.action === 'revoke') {
          await env.BUILDER_MEDIA_R2.delete(publicKey).catch(() => {});
          const cdnBase = resolveR2PublicCdnBaseUrl(env as Record<string, unknown>);
          await purgePublicMediaCdnEdgeCache(safeId, cdnBase, options.edgeCacheOverride).catch(
            () => {}
          );
          return Response.json(
            { ok: true, action: 'revoke', id: safeId, mirrored: false },
            { status: 200, headers: buildNonPublicSecurityHeaders() }
          );
        }

        if (typeof env.BUILDER_MEDIA_R2.head === 'function') {
          const existing = await env.BUILDER_MEDIA_R2.head(publicKey).catch(() => null);
          if (existing) {
            return Response.json(
              { ok: true, action: 'ensure', id: safeId, mirrored: true, alreadyPresent: true },
              { status: 200, headers: buildNonPublicSecurityHeaders() }
            );
          }
        }

        const sourceObj = await env.BUILDER_MEDIA_R2.get(privateKey);
        if (!sourceObj) {
          return gatewayError(404, { ok: false, error: 'Aset sumber di media/ tidak ditemukan.' });
        }

        const payload = sourceObj.body ?? (await sourceObj.arrayBuffer());
        const contentType =
          sourceObj.httpMetadata?.contentType || body.mimeType || 'application/octet-stream';
        await env.BUILDER_MEDIA_R2.put(publicKey, payload, {
          httpMetadata: {
            contentType,
            cacheControl: 'public, max-age=31536000, immutable',
          },
          customMetadata: {
            siteId: (body.siteId || 'account_shared').slice(0, 80),
            filename: (body.filename || `${safeId}.bin`).slice(0, 80),
            ownerEmail: (body.ownerEmail || '').trim().toLowerCase().slice(0, 120),
            visibility: 'public_site',
          },
        });

        return Response.json(
          { ok: true, action: 'ensure', id: safeId, mirrored: true },
          { status: 200, headers: buildNonPublicSecurityHeaders() }
        );
      }

      // 7. Cross-Service Media Import RPC (`POST /internal/v1/media/import`)
      //    Called over Service Binding by `vzphotos`, `vzmedia`, `vzdesk`, `vzstudio`, etc.
      if (url.pathname === '/internal/v1/media/import' && request.method === 'POST') {
        const sourceService = normalizeImportSourceService(
          request.headers.get('X-VZ-Source-Service')
        );
        if (!sourceService) {
          return gatewayError(403, {
            ok: false,
            error: 'Header X-VZ-Source-Service tidak dikenali atau tidak diizinkan.',
          });
        }

        const primaryEmail = (request.headers.get('X-VZ-User-Email') || '').trim().toLowerCase();
        const vzMail = (
          request.headers.get('X-VZ-Mail') ||
          request.headers.get('X-VZ-User-VzMail') ||
          ''
        )
          .trim()
          .toLowerCase();
        const ownerEmail = primaryEmail || vzMail;
        if (!ownerEmail) {
          return gatewayError(400, {
            ok: false,
            error: 'Identitas pemilik (X-VZ-User-Email atau X-VZ-Mail) wajib disertakan.',
          });
        }

        const identity: DualIdentityContext = {
          vzSub: request.headers.get('X-VZ-User-Sub')?.trim() || null,
          legacyAuth0Sub: request.headers.get('X-VZ-Legacy-Sub')?.trim() || null,
          primaryEmail: primaryEmail || null,
          vzMail: vzMail || null,
        };

        const contentTypeHeader = (request.headers.get('Content-Type') || '').toLowerCase();
        if (!contentTypeHeader.includes('multipart/form-data')) {
          return gatewayError(415, {
            ok: false,
            error: 'Gunakan multipart/form-data dengan field biner "file" (pengambilan URL eksternal tidak diizinkan).',
          });
        }

        const formData = await request.formData();
        // Anti-SSRF guard: explicitly reject remote URL import parameters
        if (formData.has('sourceUrl') || formData.has('remoteUrl') || formData.has('url')) {
          return gatewayError(400, {
            ok: false,
            error: 'Impor via URL eksternal ditolak demi keamanan; kirim biner file langsung melalui Service Binding.',
          });
        }

        const file = formData.get('file');
        if (!(file instanceof File)) {
          return gatewayError(400, {
            ok: false,
            error: 'Field biner "file" tidak ditemukan dalam multipart payload.',
          });
        }

        const rawBytes = new Uint8Array(await file.arrayBuffer());
        const originalFilename = String(formData.get('originalFilename') || file.name || 'imported.webp');
        const declaredMime = String(formData.get('originalMimeType') || file.type || '');
        const originalBytes = Math.max(0, Number(formData.get('originalBytes')) || rawBytes.byteLength);
        const width = Math.max(0, Math.min(8000, Math.floor(Number(formData.get('width')) || 0)));
        const height = Math.max(0, Math.min(8000, Math.floor(Number(formData.get('height')) || 0)));
        const siteId = String(formData.get('siteId') || 'account_shared').trim().slice(0, 80) || 'account_shared';
        const folderPath = normalizeFolderPath(String(formData.get('folderPath') || '/'));
        const folderIdRaw = String(formData.get('folderId') || '').trim().slice(0, 80);

        const validated = await validateAndSanitizeMediaBinary({
          rawBytes,
          filename: originalFilename,
          declaredMimeType: declaredMime,
          originalBytes,
        });

        if (!validated.ok) {
          return gatewayError(validated.status, {
            ok: false,
            error: validated.error,
            requiresVzFilesHandoff: validated.requiresVzFilesHandoff,
            vzFilesUrl: validated.vzFilesUrl,
          });
        }

        // Per-account SHA-256 deduplication (strictly scoped to caller's dual identity!)
        const duplicate = await findOwnerDuplicateInD1(env, identity, validated.sha256);
        if (duplicate) {
          return Response.json(
            {
              ok: true,
              duplicate: true,
              sourceService,
              asset: duplicate,
            },
            { status: 200, headers: buildNonPublicSecurityHeaders() }
          );
        }

        if (!env.BUILDER_MEDIA_R2) {
          return gatewayError(503, {
            ok: false,
            error: 'BUILDER_MEDIA_R2 belum terhubung pada Worker Media Gateway.',
          });
        }

        const nowIso = new Date().toISOString();
        const id = `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

        // Strictly PRIVATE by default (`media/<id>` ONLY — NEVER auto-mirrored to `public/<id>`)
        const asset: SiteMediaAsset = {
          id,
          siteId,
          filename: validated.safeFilename,
          url: `/api/media/${id}`,
          mimeType: validated.verifiedMime,
          originalMimeType: declaredMime || validated.verifiedMime,
          originalBytes,
          compressedBytes: validated.bytes.byteLength,
          width: validated.assetKind === 'image' ? width : 0,
          height: validated.assetKind === 'image' ? height : 0,
          preset: 'standard',
          assetKind: validated.assetKind,
          codecLabel: `${validated.verifiedMime.split('/')[1]?.toUpperCase() || 'ASSET'} · ${sourceService}`,
          folderId: folderIdRaw || null,
          folderPath,
          originalSha256: validated.sha256,
          compressedSha256: validated.sha256,
          ownerEmail,
          visibility: 'private',
          sharedWith: [],
          deletedAt: null,
          purgeAt: null,
          deletedBy: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        await env.BUILDER_MEDIA_R2.put(buildR2PrivateMediaKey(id), validated.bytes, {
          httpMetadata: {
            contentType: validated.verifiedMime,
            cacheControl: 'private, no-store, max-age=0',
          },
          customMetadata: {
            siteId: asset.siteId,
            filename: asset.filename,
            ownerEmail,
            sourceService,
            visibility: 'private',
          },
        });

        const sync = await persistMediaMetadataToD1(env, asset);
        if (!sync.d1Synced && !sync.kvSynced) {
          await env.BUILDER_MEDIA_R2.delete(buildR2PrivateMediaKey(id)).catch(() => {});
          return gatewayError(503, {
            ok: false,
            error: 'Gagal mencatat metadata impor ke database media.',
          });
        }

        return Response.json(
          {
            ok: true,
            duplicate: false,
            sourceService,
            storageBackend: 'r2',
            asset,
          },
          { status: 201, headers: buildNonPublicSecurityHeaders() }
        );
      }

      return gatewayError(404, { ok: false, error: 'Media gateway route not found.' });
    },
  };
}

const worker = createMediaGatewayWorker();
export default worker;
