import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { matchesMediaOwnershipOrShare } from '@/lib/identityOwnership';
import {
  evaluateMediaUploadGate,
  MAX_COMPRESSED_AUDIO_BYTES,
  MAX_COMPRESSED_UPLOAD_BYTES,
  MAX_DOCUMENT_ASSET_BYTES,
  sanitizeSvgContent,
  VZ_FILES_EMBED_POLICY,
  VZ_FILES_TRANSFER_URL,
} from '@/lib/imageCompressor';
import {
  findDuplicateMediaByHash,
  normalizeFolderPath,
} from '@/lib/mediaManager';
import {
  computeAccountStorageUsage,
  isSoftDeleted,
} from '@/lib/recycleBin';
import { buildNonPublicSecurityHeaders } from '@/lib/mediaDeliverySecurity';
import {
  deleteMediaBinary,
  detectSafeAudioMagicMime,
  detectSafeImageMagicMime,
  detectSafePdfMagicMime,
  getCloudflareBindings,
  hydrateMediaStoreFromEdge,
  purgeExpiredRecycleBinOnServer,
  saveMediaBinary,
  syncMediaToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type {
  MediaAssetKind,
  MediaAssetVisibility,
  MediaQualityPreset,
  SiteMediaAsset,
} from '@/lib/types';

export async function GET(req: NextRequest) {
  await purgeExpiredRecycleBinOnServer();

  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk melihat aset media Anda.' },
      { status: 401, headers: buildNonPublicSecurityHeaders() }
    );
  }

  const siteId = req.nextUrl.searchParams.get('siteId');
  const scope = req.nextUrl.searchParams.get('scope');
  const folderId = req.nextUrl.searchParams.get('folderId');
  const store = await hydrateMediaStoreFromEdge(actor.identity);
  const allMedia = store.media ?? [];
  const folders = store.mediaFolders ?? [];

  // Strictly isolate media per user account (matching primaryEmail + vzMail dual identity):
  // 1) Owned active assets
  const ownedActive = allMedia.filter(
    (m) =>
      !isSoftDeleted(m) &&
      matchesMediaOwnershipOrShare(m, actor.identity).isOwner
  );

  // 2) Assets explicitly shared with any of caller's linked emails ("Shared With Me")
  const sharedWithMe = allMedia.filter((m) => {
    if (isSoftDeleted(m)) return false;
    const match = matchesMediaOwnershipOrShare(m, actor.identity);
    return !match.isOwner && match.isShared;
  });

  // 3) Trashed assets owned by caller (14-day Recycle Bin)
  const trashedMedia = allMedia.filter(
    (m) =>
      isSoftDeleted(m) &&
      matchesMediaOwnershipOrShare(m, actor.identity).isOwner
  );

  let filtered = ownedActive;
  if (scope !== 'account' && siteId) {
    filtered = filtered.filter((m) => m.siteId === siteId);
  }
  if (folderId === 'root') {
    filtered = filtered.filter((m) => !m.folderId);
  } else if (folderId && folderId !== 'all') {
    filtered = filtered.filter((m) => m.folderId === folderId);
  }

  const storageSummary = computeAccountStorageUsage(allMedia, actor.identity);

  return NextResponse.json(
    {
      media: filtered,
      sharedWithMe,
      trashedMedia,
      totalAccountMedia: ownedActive.length,
      storageSummary,
      folders,
      vzFilesPolicy: VZ_FILES_EMBED_POLICY,
    },
    { headers: buildNonPublicSecurityHeaders() }
  );
}

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengunggah aset media.' },
        { status: 401 }
      );
    }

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
    const durationSeconds = Math.max(0, Math.min(36000, Number(formData.get('durationSeconds')) || 0));
    const bitrateKbps = Math.max(0, Math.min(1024, Math.round(Number(formData.get('bitrateKbps')) || 0)));
    const rawFolderId = String(formData.get('folderId') ?? '').trim();
    const rawOriginalSha256 = String(formData.get('originalSha256') ?? '')
      .trim()
      .toLowerCase();
    const originalSha256 = /^[a-f0-9]{64}$/.test(rawOriginalSha256)
      ? rawOriginalSha256
      : undefined;
    const rawVisibility = String(formData.get('visibility') ?? 'private').trim();
    const visibility: MediaAssetVisibility =
      rawVisibility === 'public_site' || rawVisibility === 'shared' ? rawVisibility : 'private';
    const ownerEmail = actor.email.trim().toLowerCase();
    const originalFilenameInput = String(formData.get('originalFilename') ?? '').trim();
    const codecLabelInput = String(formData.get('codecLabel') ?? '').trim().slice(0, 64) || undefined;
    const usedFallbackCodec = formData.get('usedFallbackCodec') === 'true';

    const store = await hydrateMediaStoreFromEdge(ownerEmail);
    const resolvedSiteId =
      siteId && store.sites.some((s) => s.id === siteId && !s.deletedAt)
        ? siteId
        : store.sites.find((s) => !s.deletedAt)?.id ?? 'account_shared';

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'File aset tidak ditemukan dalam permintaan.' },
        { status: 400 }
      );
    }

    // 1. Evaluate upload gate (Images/PDF/SVG <= 10 MB, Audio <= 15 MB raw -> 5 MB compressed)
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
          vzFilesPolicy: VZ_FILES_EMBED_POLICY,
        },
        {
          status:
            gate.sizeBytes && gate.maxAllowedBytes && gate.sizeBytes > gate.maxAllowedBytes
              ? 413
              : 415,
        }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    let bytes = new Uint8Array(arrayBuffer);
    let verifiedMime: string | null = null;
    const assetKind: MediaAssetKind = gate.assetKind;

    // 2. Strict format-specific server verification (magic bytes)
    if (assetKind === 'pdf') {
      if (bytes.byteLength <= 0 || bytes.byteLength > MAX_DOCUMENT_ASSET_BYTES) {
        return NextResponse.json(
          {
            error: 'Ukuran dokumen PDF melebihi batas 10 MB. Gunakan VZ Files (files.vz.gay) untuk tautan unduhan.',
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
            error: 'Ukuran file SVG melebihi batas 10 MB. Gunakan VZ Files (files.vz.gay) untuk tautan unduhan.',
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
    } else if (assetKind === 'audio') {
      if (bytes.byteLength <= 0 || bytes.byteLength > MAX_COMPRESSED_AUDIO_BYTES) {
        return NextResponse.json(
          {
            error:
              'Ukuran audio hasil kompresi maksimal 5 MB agar situs tetap ringan. Untuk audio berdurasi panjang, gunakan VZ Files (files.vz.gay) sebagai tautan unduhan (bukan direct embed).',
            requiresVzFilesHandoff: true,
            vzFilesUrl: VZ_FILES_TRANSFER_URL,
            vzFilesPolicy: VZ_FILES_EMBED_POLICY,
          },
          { status: 413 }
        );
      }
      verifiedMime = detectSafeAudioMagicMime(bytes);
      if (!verifiedMime) {
        return NextResponse.json(
          {
            error:
              'Header biner audio tidak dikenali. Unggah audio valid (MP3, WAV, OGG/Opus, WebM, M4A, atau AAC).',
          },
          { status: 415 }
        );
      }
    } else {
      // Raster image (WebP, AVIF, JPEG XL, PNG, JPEG, GIF) must be compressed <= 2 MB
      if (bytes.byteLength <= 0 || bytes.byteLength > MAX_COMPRESSED_UPLOAD_BYTES) {
        return NextResponse.json(
          {
            error:
              'Ukuran gambar terkompresi harus maksimal 2 MB agar halaman klien cepat dibuka. Untuk file mentah besar, gunakan VZ Files (files.vz.gay) sebagai tautan unduhan.',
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

    // 3. Compute server-side SHA-256 of uploaded bytes for per-account deduplication
    const compressedSha256 = createHash('sha256').update(bytes).digest('hex');

    const safeFilename = (originalFilenameInput || file.name || 'asset.webp')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .slice(0, 72);

    const existingMedia = store.media ?? [];
    const ownerActiveMedia = existingMedia.filter(
      (m) =>
        !isSoftDeleted(m) &&
        (m.ownerEmail || 'owner@vz.gay').trim().toLowerCase() === ownerEmail
    );
    const existingFolders = store.mediaFolders ?? [];

    // 4. Deduplicate strictly within the SAME user's active library (never leak another user's asset!)
    const dupMatch =
      (originalSha256
        ? findDuplicateMediaByHash(ownerActiveMedia, originalSha256, safeFilename)
        : null) ??
      findDuplicateMediaByHash(ownerActiveMedia, compressedSha256, safeFilename);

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
      durationSeconds: assetKind === 'audio' && durationSeconds > 0 ? durationSeconds : undefined,
      bitrateKbps: assetKind === 'audio' && bitrateKbps > 0 ? bitrateKbps : undefined,
      preset,
      assetKind,
      codecLabel:
        codecLabelInput ||
        (assetKind === 'pdf'
          ? 'PDF Document'
          : assetKind === 'svg'
            ? 'SVG Clean Vector'
            : assetKind === 'audio'
              ? verifiedMime.replace('audio/', '').toUpperCase() + ' Audio'
              : verifiedMime.replace('image/', '').toUpperCase()),
      usedFallbackCodec,
      folderId,
      folderPath,
      originalSha256: originalSha256 ?? compressedSha256,
      compressedSha256,
      ownerEmail,
      visibility,
      sharedWith: [],
      deletedAt: null,
      purgeAt: null,
      deletedBy: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { r2, kv, db } = await getCloudflareBindings();
    const cloudRequired = Boolean(r2 || kv || db);

    let storageBackend: 'r2' | 'local' | 'memory';
    try {
      storageBackend = await saveMediaBinary(asset, bytes);
    } catch {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Gagal menyimpan file ke penyimpanan cloud (R2). Unggahan dibatalkan — silakan coba lagi beberapa saat.',
        },
        { status: 503 }
      );
    }

    if (cloudRequired && storageBackend === 'memory') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Penyimpanan objek cloud (R2) belum terhubung pada Worker. Unggahan dibatalkan agar file tidak hilang.',
        },
        { status: 503 }
      );
    }

    const syncResult = await syncMediaToCloudflareEdge(asset);
    if (syncResult.cloudRequired && !syncResult.persisted) {
      await deleteMediaBinary(asset.id);
      return NextResponse.json(
        {
          ok: false,
          error:
            'Gagal menyimpan metadata aset ke database cloud (D1/KV). Unggahan dibatalkan agar data tetap konsisten.',
        },
        { status: 503 }
      );
    }

    store.media = [asset, ...existingMedia].slice(0, 500);
    writeWorkspaceStore(store);

    const storageSummary = computeAccountStorageUsage(store.media, ownerEmail);

    return NextResponse.json(
      {
        ok: true,
        asset,
        storageBackend,
        storageSummary,
        cloudSync: {
          d1Synced: syncResult.d1Synced,
          kvSynced: syncResult.kvSynced,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Gagal memproses unggahan aset media.' },
      { status: 400 }
    );
  }
}
