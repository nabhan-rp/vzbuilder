import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { MAX_COMPRESSED_UPLOAD_BYTES } from '@/lib/imageCompressor';
import {
  findDuplicateMediaByHash,
  normalizeFolderPath,
} from '@/lib/mediaManager';
import {
  detectSafeImageMagicMime,
  readWorkspaceStore,
  saveMediaBinary,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type { MediaQualityPreset, SiteMediaAsset } from '@/lib/types';

export async function GET(req: NextRequest) {
  const siteId = req.nextUrl.searchParams.get('siteId');
  const scope = req.nextUrl.searchParams.get('scope');
  const folderId = req.nextUrl.searchParams.get('folderId');
  const store = readWorkspaceStore();
  const allMedia = store.media ?? [];
  const folders = store.mediaFolders ?? [];

  let filtered = allMedia;
  if (scope !== 'account' && siteId) {
    filtered = filtered.filter((m) => m.siteId === siteId);
  }
  if (folderId === 'root') {
    filtered = filtered.filter((m) => !m.folderId);
  } else if (folderId && folderId !== 'all') {
    filtered = filtered.filter((m) => m.folderId === folderId);
  }

  return NextResponse.json(
    { media: filtered, totalAccountMedia: allMedia.length, folders },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const siteId = String(formData.get('siteId') ?? '').trim();
    const rawPreset = String(formData.get('preset') ?? 'standard');
    const preset: MediaQualityPreset =
      rawPreset === 'high' || rawPreset === 'saver' ? rawPreset : 'standard';
    const originalMimeType = String(formData.get('originalMimeType') ?? '').slice(0, 80);
    const originalBytes = Math.max(0, Number(formData.get('originalBytes')) || 0);
    const width = Math.max(0, Math.min(8000, Math.floor(Number(formData.get('width')) || 0)));
    const height = Math.max(0, Math.min(8000, Math.floor(Number(formData.get('height')) || 0)));
    const rawFolderId = String(formData.get('folderId') ?? '').trim();
    const rawOriginalSha256 = String(formData.get('originalSha256') ?? '')
      .trim()
      .toLowerCase();
    const originalSha256 = /^[a-f0-9]{64}$/.test(rawOriginalSha256)
      ? rawOriginalSha256
      : undefined;
    const ownerEmail = String(formData.get('ownerEmail') ?? '').trim().slice(0, 120) || undefined;
    const originalFilenameInput = String(formData.get('originalFilename') ?? '').trim();

    const store = readWorkspaceStore();
    const resolvedSiteId = siteId && store.sites.some((s) => s.id === siteId)
      ? siteId
      : store.sites[0]?.id ?? 'account_shared';

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'File gambar tidak ditemukan dalam permintaan.' },
        { status: 400 }
      );
    }

    if (!file.type.toLowerCase().startsWith('image/')) {
      return NextResponse.json(
        { error: 'Hanya file bertipe image/* yang diizinkan.' },
        { status: 415 }
      );
    }

    if (file.size <= 0 || file.size > MAX_COMPRESSED_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: 'Ukuran file terkompresi harus antara 1 byte hingga 2 MB.' },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Verify actual binary magic header to prevent MIME spoofing / SVG script uploads
    const verifiedMime = detectSafeImageMagicMime(bytes);
    if (!verifiedMime) {
      return NextResponse.json(
        {
          error:
            'Format biner gambar tidak dikenali atau tidak diizinkan. Unggah gambar valid agar dikompresi ke WebP/AVIF.',
        },
        { status: 415 }
      );
    }

    // Compute server-side SHA-256 of uploaded bytes for authoritative deduplication
    const compressedSha256 = createHash('sha256').update(bytes).digest('hex');

    const safeFilename = (originalFilenameInput || file.name || 'image.webp')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .slice(0, 72);

    const existingMedia = store.media ?? [];
    const existingFolders = store.mediaFolders ?? [];

    // Check account-wide SHA-256 duplicates BEFORE saving binary to R2/disk
    const dupMatch =
      (originalSha256
        ? findDuplicateMediaByHash(existingMedia, originalSha256, safeFilename)
        : null) ??
      findDuplicateMediaByHash(existingMedia, compressedSha256, safeFilename);

    if (dupMatch) {
      return NextResponse.json(
        {
          ok: false,
          duplicate: true,
          matchKind: dupMatch.kind,
          existingAsset: dupMatch.existingAsset,
          folderPath: dupMatch.folderPath,
          error: dupMatch.messageId,
          messageEn: dupMatch.messageEn,
        },
        { status: 409 }
      );
    }

    // Resolve target folder safely
    const matchedFolder = rawFolderId
      ? existingFolders.find((f) => f.id === rawFolderId) ?? null
      : null;
    const folderId = matchedFolder ? matchedFolder.id : null;
    const folderPath = matchedFolder ? normalizeFolderPath(matchedFolder.path) : '/';

    const id = `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    const asset: SiteMediaAsset = {
      id,
      siteId: resolvedSiteId,
      filename: safeFilename,
      url: `/api/media/${id}`,
      mimeType: verifiedMime,
      originalMimeType: originalMimeType || file.type,
      originalBytes: originalBytes || bytes.byteLength,
      compressedBytes: bytes.byteLength,
      width,
      height,
      preset,
      folderId,
      folderPath,
      originalSha256: originalSha256 ?? compressedSha256,
      compressedSha256,
      ownerEmail,
      createdAt: new Date().toISOString(),
    };

    const storageBackend = await saveMediaBinary(asset, bytes);

    store.media = [asset, ...existingMedia].slice(0, 300);
    writeWorkspaceStore(store);

    return NextResponse.json(
      { ok: true, asset, storageBackend },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: 'Gagal memproses unggahan gambar.' },
      { status: 400 }
    );
  }
}
