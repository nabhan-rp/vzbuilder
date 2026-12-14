import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { matchesDualIdentityOwnership } from '@/lib/identityOwnership';
import { normalizeFolderPath } from '@/lib/mediaManager';
import {
  buildSoftDeleteMetadata,
  canUserAccessMediaAsset,
  isSoftDeleted,
} from '@/lib/recycleBin';
import {
  buildNonPublicSecurityHeaders,
  isMediaReferencedByAnyPublishedSite,
  NON_PUBLIC_ROBOTS_HEADER,
} from '@/lib/mediaDeliverySecurity';
import {
  deleteMediaFromCloudflareD1AndR2,
  ensurePublicMediaMirrorInR2,
  findMediaByIdFromEdge,
  getPublicMediaDeliveryUrl,
  hydrateMediaStoreFromEdge,
  hydrateWorkspaceStoreFromEdge,
  readMediaStream,
  revokePublicMediaMirrorInR2,
  syncMediaToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type { MediaAssetVisibility } from '@/lib/types';

const SAFE_MEDIA_MIMES = new Set([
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

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const assetRecord = await findMediaByIdFromEdge(id);

  if (assetRecord) {
    const actor = await resolveRequestActor(req);
    const softDeleted = isSoftDeleted(assetRecord);

    // Check whether this asset is actively embedded in at least one live `published` site.
    // Even assets tagged `public_site` remain strictly non-public until actually published on a live site.
    let isReferencedByPublishedSite = false;
    if (!softDeleted && assetRecord.visibility !== 'private') {
      const store = await hydrateWorkspaceStoreFromEdge();
      isReferencedByPublishedSite = isMediaReferencedByAnyPublishedSite(id, store.sites);
    }

    const access = canUserAccessMediaAsset(assetRecord, actor.identity, {
      isPublicSiteEmbed: isReferencedByPublishedSite,
      requirePublishedSiteEmbed: true,
    });

    if (!access.allowed) {
      if (softDeleted) {
        return NextResponse.json(
          { error: 'Aset berada di Recycle Bin dan tidak tersedia.' },
          { status: 404, headers: buildNonPublicSecurityHeaders() }
        );
      }
      return NextResponse.json(
        { error: 'Akses ditolak. Aset media ini bersifat privat atau belum diterbitkan pada situs publik.' },
        { status: 403, headers: buildNonPublicSecurityHeaders() }
      );
    }

    const isActivelyPublishedPublic =
      !softDeleted &&
      assetRecord.visibility !== 'private' &&
      isReferencedByPublishedSite;

    // R2 Public Custom Domain CDN offload ONLY for non-deleted, non-private assets that are
    // genuinely embedded on an active `published` site AND mirrored into isolated `public/<id>`.
    // Private, shared, draft-only, and Recycle Bin assets NEVER redirect to CDN.
    const wantsDirectStream = req.nextUrl.searchParams.get('direct') === '1';
    if (!wantsDirectStream && isActivelyPublishedPublic) {
      const deliveryUrl = await getPublicMediaDeliveryUrl(assetRecord.id, 'public_site');
      if (deliveryUrl.startsWith('https://')) {
        const mirrored = await ensurePublicMediaMirrorInR2(assetRecord);
        if (mirrored) {
          return NextResponse.redirect(deliveryUrl, {
            status: 302,
            headers: {
              'Cache-Control': 'public, max-age=300',
              'X-VZ-Media-Delivery': 'r2-cdn',
              'X-Content-Type-Options': 'nosniff',
            },
          });
        }
      }
    }

    const media = await readMediaStream(id);
    if (!media) {
      return NextResponse.json(
        { error: 'Media tidak ditemukan.' },
        { status: 404, headers: buildNonPublicSecurityHeaders() }
      );
    }

    const contentType = SAFE_MEDIA_MIMES.has(media.mimeType)
      ? media.mimeType
      : 'application/octet-stream';

    const responseBody: BodyInit = media.stream
      ? media.stream
      : new Uint8Array(
          media.bytes!.buffer as ArrayBuffer,
          media.bytes!.byteOffset,
          media.bytes!.byteLength
        );

    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'X-VZ-Media-Delivery': media.stream ? 'r2-stream' : media.backend,
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'; sandbox",
    };

    if (typeof media.size === 'number' && media.size > 0) {
      headers['Content-Length'] = String(media.size);
    }
    if (media.etag) {
      headers['ETag'] = media.etag;
    }

    if (isActivelyPublishedPublic && access.accessRole === 'public_site') {
      headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    } else {
      headers['Cache-Control'] = 'private, no-store, max-age=0';
      headers['X-Robots-Tag'] = NON_PUBLIC_ROBOTS_HEADER;
      headers['Vary'] = 'Cookie, Authorization';
    }

    return new Response(responseBody, { status: 200, headers });
  }

  return NextResponse.json(
    { error: 'Media tidak ditemukan.' },
    { status: 404, headers: buildNonPublicSecurityHeaders() }
  );
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengubah aset.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const body = (await req.json()) as {
      folderId?: string | null;
      filename?: string;
      visibility?: MediaAssetVisibility;
    };
    const store = await hydrateMediaStoreFromEdge(actor.identity);
    const currentMedia = store.media ?? [];
    const index = currentMedia.findIndex((m) => m.id === id);
    if (index === -1) {
      return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
    }

    const existing = currentMedia[index];
    if (
      !actor.isLocalPreviewFallback &&
      !matchesDualIdentityOwnership({ ownerEmail: existing.ownerEmail }, actor.identity)
    ) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya pemilik aset yang dapat mengubah file ini.' },
        { status: 403 }
      );
    }

    let nextFolderId = existing.folderId ?? null;
    let nextFolderPath = normalizeFolderPath(existing.folderPath);

    if (body.folderId !== undefined) {
      if (!body.folderId) {
        nextFolderId = null;
        nextFolderPath = '/';
      } else {
        const folder = (store.mediaFolders ?? []).find((f) => f.id === body.folderId);
        if (!folder) {
          return NextResponse.json({ error: 'Folder tujuan tidak ditemukan.' }, { status: 404 });
        }
        nextFolderId = folder.id;
        nextFolderPath = normalizeFolderPath(folder.path);
      }
    }

    const nextFilename =
      typeof body.filename === 'string' && body.filename.trim().length > 0
        ? body.filename
            .trim()
            .replace(/[^a-zA-Z0-9._-]+/g, '-')
            .slice(0, 72)
        : existing.filename;

    const nextVisibility: MediaAssetVisibility =
      body.visibility === 'private' ||
      body.visibility === 'shared' ||
      body.visibility === 'public_site'
        ? body.visibility
        : existing.visibility ?? 'private';

    const updated = {
      ...existing,
      filename: nextFilename,
      folderId: nextFolderId,
      folderPath: nextFolderPath,
      visibility: nextVisibility,
      updatedAt: new Date().toISOString(),
    };

    const syncResult = await syncMediaToCloudflareEdge(updated);
    if (syncResult.cloudRequired && !syncResult.persisted) {
      return NextResponse.json(
        { error: 'Gagal menyimpan pembaruan aset ke database cloud (D1/KV).' },
        { status: 503 }
      );
    }

    if (updated.visibility === 'private' || isSoftDeleted(updated)) {
      await revokePublicMediaMirrorInR2(updated.id).catch(() => {});
    } else if (body.visibility !== undefined) {
      const workspace = await hydrateWorkspaceStoreFromEdge();
      if (isMediaReferencedByAnyPublishedSite(updated.id, workspace.sites)) {
        await ensurePublicMediaMirrorInR2(updated).catch(() => {});
      } else {
        await revokePublicMediaMirrorInR2(updated.id).catch(() => {});
      }
    }

    currentMedia[index] = updated;
    store.media = currentMedia;
    writeWorkspaceStore(store);

    return NextResponse.json({ asset: updated }, { headers: buildNonPublicSecurityHeaders() });
  } catch {
    return NextResponse.json({ error: 'Gagal memperbarui aset media.' }, { status: 400 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk menghapus aset.' },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
  const store = await hydrateMediaStoreFromEdge(actor.identity);
  const currentMedia = store.media ?? [];
  const index = currentMedia.findIndex((m) => m.id === id);
  if (index === -1) {
    return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
  }

  const existing = currentMedia[index];
  if (
    !actor.isLocalPreviewFallback &&
    !matchesDualIdentityOwnership({ ownerEmail: existing.ownerEmail }, actor.identity)
  ) {
    return NextResponse.json(
      { error: 'Akses ditolak. Hanya pemilik aset yang dapat menghapus file ini.' },
      { status: 403 }
    );
  }

  if (permanent) {
    await deleteMediaFromCloudflareD1AndR2(id);
    store.media = currentMedia.filter((m) => m.id !== id);
    writeWorkspaceStore(store);
    return NextResponse.json({ deleted: true, permanent: true, id });
  }

  // Default: Soft-delete into 14-day Recycle Bin
  const softDelete = buildSoftDeleteMetadata(actor.email);
  const trashedAsset = {
    ...existing,
    ...softDelete,
    updatedAt: new Date().toISOString(),
  };
  const syncResult = await syncMediaToCloudflareEdge(trashedAsset);
  if (syncResult.cloudRequired && !syncResult.persisted) {
    return NextResponse.json(
      { error: 'Gagal memindahkan aset ke Recycle Bin di database cloud (D1/KV).' },
      { status: 503 }
    );
  }

  currentMedia[index] = trashedAsset;
  store.media = currentMedia;
  writeWorkspaceStore(store);

  return NextResponse.json({
    deleted: true,
    permanent: false,
    movedToTrash: true,
    id,
    asset: trashedAsset,
  });
}
