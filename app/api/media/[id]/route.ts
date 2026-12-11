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
  deleteMediaFromCloudflareD1AndR2,
  findMediaByIdFromEdge,
  getPublicMediaDeliveryUrl,
  hydrateMediaStoreFromEdge,
  hydrateWorkspaceStoreFromEdge,
  readMediaBinary,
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
    // Soft-deleted assets in Recycle Bin are not publicly accessible
    const actor = await resolveRequestActor(req);
    let access = canUserAccessMediaAsset(assetRecord, actor.identity, {
      isPublicSiteEmbed: false,
    });

    if (!access.allowed && !isSoftDeleted(assetRecord)) {
      const store = await hydrateWorkspaceStoreFromEdge();
      const mediaRef = `/api/media/${id}`;
      const isReferencedByPublishedSite = store.sites.some(
        (s) =>
          !s.deletedAt &&
          s.status === 'published' &&
          (s.blocks.some(
            (b) =>
              b.visible !== false &&
              (b.imageUrl?.includes(mediaRef) || b.body?.includes(mediaRef))
          ) ||
            s.posts.some(
              (p) =>
                p.status === 'published' &&
                (p.imageUrl?.includes(mediaRef) || p.content.includes(mediaRef))
            ) ||
            s.products.some(
              (p) =>
                p.status === 'active' &&
                (p.imageUrl?.includes(mediaRef) || p.summary.includes(mediaRef))
            ) ||
            Boolean(s.customCode?.enabled && s.customCode?.html?.includes(mediaRef)) ||
            s.advancedDesign?.faviconUrl?.includes(mediaRef) ||
            s.advancedDesign?.ogImageUrl?.includes(mediaRef))
      );
      if (isReferencedByPublishedSite) {
        access = canUserAccessMediaAsset(assetRecord, actor.identity, {
          isPublicSiteEmbed: true,
        });
      }
    }

    if (!access.allowed) {
      if (isSoftDeleted(assetRecord)) {
        return NextResponse.json(
          { error: 'Aset berada di Recycle Bin dan tidak tersedia.' },
          { status: 404 }
        );
      }
      return NextResponse.json(
        { error: 'Akses ditolak. Aset media ini bersifat privat milik pengguna lain.' },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    // Optional R2 Custom Domain CDN offload ONLY for explicitly `public_site` assets
    // (private & shared assets always stream strictly through this authenticated route).
    const wantsDirectStream = req.nextUrl.searchParams.get('direct') === '1';
    if (!wantsDirectStream && assetRecord.visibility === 'public_site' && !isSoftDeleted(assetRecord)) {
      const deliveryUrl = await getPublicMediaDeliveryUrl(assetRecord.id, 'public_site');
      if (deliveryUrl.startsWith('https://')) {
        return NextResponse.redirect(deliveryUrl, {
          status: 302,
          headers: {
            'Cache-Control': 'public, max-age=3600',
            'X-VZ-Media-Delivery': 'r2-cdn',
          },
        });
      }
    }

    const media = await readMediaBinary(id);
    if (!media) {
      return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
    }

    const contentType = SAFE_MEDIA_MIMES.has(media.mimeType)
      ? media.mimeType
      : 'application/octet-stream';

    const body = new Uint8Array(media.bytes.byteLength);
    body.set(media.bytes);

    const isPublic = access.accessRole === 'public_site';
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': isPublic
        ? 'public, max-age=31536000, immutable'
        : 'private, no-store',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'; sandbox",
    };

    return new Response(body, { status: 200, headers });
  }

  return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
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

    currentMedia[index] = updated;
    store.media = currentMedia;
    writeWorkspaceStore(store);

    return NextResponse.json({ asset: updated });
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
