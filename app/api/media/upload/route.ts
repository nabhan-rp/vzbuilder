import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  evaluateMediaUploadGate,
  MAX_COMPRESSED_UPLOAD_BYTES,
  MAX_DOCUMENT_ASSET_BYTES,
  sanitizeSvgContent,
  VZ_FILES_TRANSFER_URL,
} from '@/lib/imageCompressor';
import {
  findDuplicateMediaByHash,
  normalizeFolderPath,
} from '@/lib/mediaManager';
import {
  detectSafeImageMagicMime,
  detectSafePdfMagicMime,
  readWorkspaceStore,
  saveMediaBinary,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type { MediaAssetKind, MediaQualityPreset, SiteMediaAsset } from '@/lib/types';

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
      rawPreset === 'high' || rawPreset === 'saver' || rawPreset === 'jxl'
        ? rawPreset
        : 'standard';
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
    const codecLabelInput = String(formData.get('codecLabel') ?? '').trim().slice(0, 48) || undefined;
    const usedFallbackCodec = formData.get('usedFallbackCodec') === 'true';

    const store = readWorkspaceStore();
    const resolvedSiteId =
      siteId && store.sites.some((s) => s.id === siteId)
        ? siteId
        : store.sites[0]?.id ?? 'account_shared';

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'File aset tidak ditemukan dalam permintaan.' },
        { status: 400 }
      );
    }

    // 1. Evaluate 10MB + Image/PDF/SVG upload gate
    const gate = evaluateMediaUploadGate({
      filename: originalFilenameInput || file.name,
      mimeType: originalMimeType || file.type,
      sizeBytes: Math.max(originalBytes, file.size),
    });

    if (!gate.allowed || !gate.assetKind) {
      return NextResponse.json(
        {
          error: gate.reasonId ?? 'File tidak memenuhi kriteria aset media.',
          messageEn: gate.reasonEn ?? 'File does not meet media asset criteria.',
          requiresVzFilesHandoff: gate.requiresVzFilesHandoff,
          vzFilesUrl: gate.vzFilesUrl || VZ_FILES_TRANSFER_URL,
        },
        { status: gate.sizeBytes && gate.sizeBytes > MAX_DOCUMENT_ASSET_BYTES ? 413 : 415 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    let bytes = new Uint8Array(arrayBuffer);
    let verifiedMime: string | null = null;
    const assetKind: MediaAssetKind = gate.assetKind;

    // 2. Strict format-specific server verification
    if (assetKind === 'pdf') {
      if (bytes.byteLength <= 0 || bytes.byteLength > MAX_DOCUMENT_ASSET_BYTES) {
        return NextResponse.json(
          {
            error: 'Ukuran dokumen PDF melebihi batas 10 MB. Gunakan VZ Files (files.vz.gay).',
            requiresVzFilesHandoff: true,
            vzFilesUrl: VZ_FILES_TRANSFER_URL,
          },
          { status: 413 }
        );
      }
      verifiedMime = detectSafePdfMagicMime(bytes);
      if (!verifiedMime) {
        return NextResponse.json(
          { error: 'Header biner PDF (%PDF-) tidak valid.' },
          { status: 415 }
        );
      }
    } else if (assetKind === 'svg') {
      if (bytes.byteLength <= 0 || bytes.byteLength > MAX_DOCUMENT_ASSET_BYTES) {
        return NextResponse.json(
          {
            error: 'Ukuran file SVG melebihi batas 10 MB. Gunakan VZ Files (files.vz.gay).',
            requiresVzFilesHandoff: true,
            vzFilesUrl: VZ_FILES_TRANSFER_URL,
          },
          { status: 413 }
        );
      }
      const rawText = new TextDecoder('utf-8').decode(bytes);
      const sanitizedSvg = sanitizeSvgContent(rawText);
      if (!sanitizedSvg) {
        return NextResponse.json(
          { error: 'File SVG tidak valid atau mengandung elemen skrip yang ditolak.' },
          { status: 415 }
        );
      }
      bytes = new TextEncoder().encode(sanitizedSvg);
      verifiedMime = 'image/svg+xml';
    } else {
      // Raster image (WebP, AVIF, JPEG XL, PNG, JPEG, GIF) must be compressed <= 2 MB
      if (bytes.byteLength <= 0 || bytes.byteLength > MAX_COMPRESSED_UPLOAD_BYTES) {
        return NextResponse.json(
          {
            error:
              'Ukuran gambar terkompresi harus maksimal 2 MB agar halaman klien cepat dibuka. Untuk file mentah besar, gunakan VZ Files (files.vz.gay).',
            requiresVzFilesHandoff: true,
            vzFilesUrl: VZ_FILES_TRANSFER_URL,
          },
          { status: 413 }
        );
      }
      verifiedMime = detectSafeImageMagicMime(bytes);
      if (!verifiedMime) {
        return NextResponse.json(
          {
            error:
              'Format biner gambar tidak dikenali. Unggah gambar valid (JPEG XL, WebP, AVIF, PNG, atau JPEG).',
          },
          { status: 415 }
        );
      }
    }

    // 3. Compute server-side SHA-256 of uploaded bytes for authoritative deduplication
    const compressedSha256 = createHash('sha256').update(bytes).digest('hex');

    const safeFilename = (originalFilenameInput || file.name || 'asset.webp')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .slice(0, 72);

    const existingMedia = store.media ?? [];
    const existingFolders = store.mediaFolders ?? [];

    // 4. Check account-wide SHA-256 duplicates BEFORE saving binary to R2/disk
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

    // 5. Resolve target folder safely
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
      originalMimeType: originalMimeType || file.type || verifiedMime,
      originalBytes: originalBytes || bytes.byteLength,
      compressedBytes: bytes.byteLength,
      width: assetKind === 'image' ? width : 0,
      height: assetKind === 'image' ? height : 0,
      preset,
      assetKind,
      codecLabel:
        codecLabelInput ||
        (assetKind === 'pdf'
          ? 'PDF Document'
          : assetKind === 'svg'
            ? 'SVG Clean Vector'
            : verifiedMime.replace('image/', '').toUpperCase()),
      usedFallbackCodec,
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
      { error: 'Gagal memproses unggahan aset media.' },
      { status: 400 }
    );
  }
}
