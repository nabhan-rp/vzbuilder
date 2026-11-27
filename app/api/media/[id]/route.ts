import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { normalizeFolderPath } from '@/lib/mediaManager';
import {
  buildSoftDeleteMetadata,
  canUserAccessMediaAsset,
  isSoftDeleted,
} from '@/lib/recycleBin';
import {
  deleteMediaFromCloudflareD1AndR2,
  readMediaBinary,
  readWorkspaceStore,
  syncMediaToCloudflareD1,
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
  const store = readWorkspaceStore();
  const assetRecord = (store.media ?? []).find((m) => m.id === id);

  if (assetRecord) {
    // Soft-deleted assets in Recycle Bin are not publicly accessible
    const actor = await resolveRequestActor(req);
    const isReferencedByPublishedSite = store.sites.some(
      (s) =>
        !s.deletedAt &&
        s.status === 'published' &&
        (s.blocks.some((b) => b.imageUrl?.includes(`/api/media/${id}`)) ||
          s.posts.some((p) => p.imageUrl?.includes(`/api/media/${id}`) || p.content.includes(`/api/media/${id}`)) ||
          s.products.some((p) => p.imageUrl?.includes(`/api/media/${id}`)) ||
          s.advancedDesign?.faviconUrl?.includes(`/api/media/${id}`) ||
          s.advancedDesign?.ogImageUrl?.includes(`/api/media/${id}`))
    );

    const access = canUserAccessMediaAsset(assetRecord, actor.email, {
      isPublicSiteEmbed: isReferencedByPublishedSite,
    });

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
    const store = readWorkspaceStore();
    const currentMedia = store.media ?? [];
    const index = currentMedia.findIndex((m) => m.id === id);
    if (index === -1) {
      return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
    }

    const existing = currentMedia[index];
    const ownerEmail = (existing.ownerEmail || 'owner@vz.gay').trim().toLowerCase();
    if (ownerEmail !== actor.email.trim().toLowerCase()) {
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
    };

    currentMedia[index] = updated;
    store.media = currentMedia;
    writeWorkspaceStore(store);
    await syncMediaToCloudflareD1(updated);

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
  const store = readWorkspaceStore();
  const currentMedia = store.media ?? [];
  const index = currentMedia.findIndex((m) => m.id === id);
  if (index === -1) {
    return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
  }

  const existing = currentMedia[index];
  const ownerEmail = (existing.ownerEmail || 'owner@vz.gay').trim().toLowerCase();
  if (ownerEmail !== actor.email.trim().toLowerCase()) {
    return NextResponse.json(
      { error: 'Akses ditolak. Hanya pemilik aset yang dapat menghapus file ini.' },
      { status: 403 }
    );
  }

  if (permanent) {
    store.media = currentMedia.filter((m) => m.id !== id);
    writeWorkspaceStore(store);
    await deleteMediaFromCloudflareD1AndR2(id);
    return NextResponse.json({ deleted: true, permanent: true, id });
  }

  // Default: Soft-delete into 14-day Recycle Bin
  const softDelete = buildSoftDeleteMetadata(actor.email);
  const trashedAsset = {
    ...existing,
    ...softDelete,
  };
  currentMedia[index] = trashedAsset;
  store.media = currentMedia;
  writeWorkspaceStore(store);
  await syncMediaToCloudflareD1(trashedAsset);

  return NextResponse.json({
    deleted: true,
    permanent: false,
    movedToTrash: true,
    id,
    asset: trashedAsset,
  });
}
