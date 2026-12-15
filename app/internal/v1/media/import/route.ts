import { NextRequest, NextResponse } from 'next/server';
import type { DualIdentityContext } from '@/lib/identityOwnership';
import {
  normalizeImportSourceService,
  validateAndSanitizeMediaBinary,
} from '@/lib/mediaBinaryValidation';
import { buildNonPublicSecurityHeaders } from '@/lib/mediaDeliverySecurity';
import { findDuplicateMediaByHash, normalizeFolderPath } from '@/lib/mediaManager';
import { isSoftDeleted } from '@/lib/recycleBin';
import {
  deleteMediaBinary,
  getCloudflareBindings,
  hydrateMediaStoreFromEdge,
  saveMediaBinary,
  syncMediaToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type { SiteMediaAsset } from '@/lib/types';
import { constantTimeSecretEqual } from '@/lib/vzOidcServer';

export const dynamic = 'force-dynamic';

async function resolveExpectedInternalSecret(): Promise<string> {
  const bindings = await getCloudflareBindings();
  if (bindings.internalRpcSecret) {
    return bindings.internalRpcSecret;
  }
  return (process.env.INTERNAL_RPC_SECRET ?? '').trim();
}

/**
 * Internal Cross-Service Media Import Endpoint (`/internal/v1/media/import`).
 *
 * - In 5-Worker production with `VZBUILDER_MEDIA` Service Binding attached, delegates
 *   binary validation and R2 writes directly to the isolated `vzbuilder-media` Worker.
 * - In local/sandbox (`localhost` / `*.run.app`) or during zero-downtime transition,
 *   processes the exact same contract safely in-process.
 */
export async function POST(req: NextRequest) {
  const expectedSecret = await resolveExpectedInternalSecret();
  const providedSecret = req.headers.get('x-vz-internal-secret') ?? '';

  if (!expectedSecret || !constantTimeSecretEqual(expectedSecret, providedSecret)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized internal media import request.' },
      { status: 401, headers: buildNonPublicSecurityHeaders() }
    );
  }

  const sourceService = normalizeImportSourceService(req.headers.get('x-vz-source-service'));
  if (!sourceService) {
    return NextResponse.json(
      { ok: false, error: 'Header X-VZ-Source-Service tidak dikenali atau tidak diizinkan.' },
      { status: 403, headers: buildNonPublicSecurityHeaders() }
    );
  }

  // Delegate directly to `vzbuilder-media` Service Binding when attached
  const bindings = await getCloudflareBindings();
  if (bindings.mediaGateway && typeof bindings.mediaGateway.fetch === 'function') {
    const forwardHeaders = new Headers(req.headers);
    forwardHeaders.set('X-VZ-Internal-Secret', expectedSecret);
    forwardHeaders.set('X-VZ-Source-Service', sourceService);
    const upstreamRes = await bindings.mediaGateway.fetch(
      new Request('https://internal.vz.gay/internal/v1/media/import', {
        method: 'POST',
        headers: forwardHeaders,
        body: req.body,
      })
    );
    const bodyText = await upstreamRes.text();
    return new NextResponse(bodyText, {
      status: upstreamRes.status,
      headers: {
        'Content-Type': upstreamRes.headers.get('Content-Type') || 'application/json',
        ...buildNonPublicSecurityHeaders(),
      },
    });
  }

  // Local/sandbox & zero-downtime in-process fallback
  const primaryEmail = (req.headers.get('x-vz-user-email') ?? '').trim().toLowerCase();
  const vzMail = (
    req.headers.get('x-vz-mail') ??
    req.headers.get('x-vz-user-vzmail') ??
    ''
  )
    .trim()
    .toLowerCase();
  const ownerEmail = primaryEmail || vzMail;
  if (!ownerEmail) {
    return NextResponse.json(
      { ok: false, error: 'Identitas pemilik (X-VZ-User-Email atau X-VZ-Mail) wajib disertakan.' },
      { status: 400, headers: buildNonPublicSecurityHeaders() }
    );
  }

  const identity: DualIdentityContext = {
    vzSub: req.headers.get('x-vz-user-sub')?.trim() || null,
    legacyAuth0Sub: req.headers.get('x-vz-legacy-sub')?.trim() || null,
    primaryEmail: primaryEmail || null,
    vzMail: vzMail || null,
  };

  try {
    const formData = await req.formData();
    if (formData.has('sourceUrl') || formData.has('remoteUrl') || formData.has('url')) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Impor via URL eksternal ditolak demi keamanan; kirim biner file langsung.',
        },
        { status: 400, headers: buildNonPublicSecurityHeaders() }
      );
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: 'Field biner "file" tidak ditemukan.' },
        { status: 400, headers: buildNonPublicSecurityHeaders() }
      );
    }

    const rawBytes = new Uint8Array(await file.arrayBuffer());
    const originalFilename = String(formData.get('originalFilename') || file.name || 'imported.webp');
    const declaredMime = String(formData.get('originalMimeType') || file.type || '');
    const originalBytes = Math.max(0, Number(formData.get('originalBytes')) || rawBytes.byteLength);
    const width = Math.max(0, Math.min(8000, Math.floor(Number(formData.get('width')) || 0)));
    const height = Math.max(0, Math.min(8000, Math.floor(Number(formData.get('height')) || 0)));
    const requestedSiteId = String(formData.get('siteId') || '').trim().slice(0, 80);
    const folderPath = normalizeFolderPath(String(formData.get('folderPath') || '/'));
    const folderIdRaw = String(formData.get('folderId') || '').trim().slice(0, 80);

    const validated = await validateAndSanitizeMediaBinary({
      rawBytes,
      filename: originalFilename,
      declaredMimeType: declaredMime,
      originalBytes,
    });

    if (!validated.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: validated.error,
          requiresVzFilesHandoff: validated.requiresVzFilesHandoff,
          vzFilesUrl: validated.vzFilesUrl,
        },
        { status: validated.status, headers: buildNonPublicSecurityHeaders() }
      );
    }

    const store = await hydrateMediaStoreFromEdge(identity);
    const existingMedia = store.media ?? [];
    const ownerActive = existingMedia.filter(
      (m) =>
        !isSoftDeleted(m) &&
        ((m.ownerEmail || '').trim().toLowerCase() === primaryEmail ||
          (vzMail && (m.ownerEmail || '').trim().toLowerCase() === vzMail))
    );

    const dup = findDuplicateMediaByHash(ownerActive, validated.sha256, validated.safeFilename);
    if (dup) {
      return NextResponse.json(
        {
          ok: true,
          duplicate: true,
          sourceService,
          asset: dup.existingAsset,
        },
        { status: 200, headers: buildNonPublicSecurityHeaders() }
      );
    }

    const resolvedSiteId =
      requestedSiteId && store.sites.some((s) => s.id === requestedSiteId && !s.deletedAt)
        ? requestedSiteId
        : store.sites.find((s) => !s.deletedAt)?.id ?? 'account_shared';

    const nowIso = new Date().toISOString();
    const id = `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    const asset: SiteMediaAsset = {
      id,
      siteId: resolvedSiteId,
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

    const storageBackend = await saveMediaBinary(asset, validated.bytes);
    const syncResult = await syncMediaToCloudflareEdge(asset);
    if (syncResult.cloudRequired && !syncResult.persisted) {
      await deleteMediaBinary(asset.id);
      return NextResponse.json(
        { ok: false, error: 'Gagal menyimpan metadata impor media ke cloud.' },
        { status: 503, headers: buildNonPublicSecurityHeaders() }
      );
    }

    store.media = [asset, ...existingMedia].slice(0, 500);
    writeWorkspaceStore(store);

    return NextResponse.json(
      {
        ok: true,
        duplicate: false,
        sourceService,
        storageBackend,
        asset,
      },
      { status: 201, headers: buildNonPublicSecurityHeaders() }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Gagal memproses impor aset media lintas layanan.' },
      { status: 400, headers: buildNonPublicSecurityHeaders() }
    );
  }
}
