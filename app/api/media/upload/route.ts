import { NextRequest, NextResponse } from 'next/server';
import { MAX_COMPRESSED_UPLOAD_BYTES } from '@/lib/imageCompressor';
import {
  detectSafeImageMagicMime,
  readWorkspaceStore,
  saveMediaBinary,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type { MediaQualityPreset, SiteMediaAsset } from '@/lib/types';

export async function GET(req: NextRequest) {
  const siteId = req.nextUrl.searchParams.get('siteId');
  const store = readWorkspaceStore();
  const allMedia = store.media ?? [];
  const filtered = siteId ? allMedia.filter((m) => m.siteId === siteId) : allMedia;
  return NextResponse.json(
    { media: filtered },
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

    if (!siteId) {
      return NextResponse.json(
        { error: 'ID situs wajib disertakan saat mengunggah gambar.' },
        { status: 400 }
      );
    }

    const store = readWorkspaceStore();
    if (!store.sites.some((s) => s.id === siteId)) {
      return NextResponse.json({ error: 'Situs tujuan tidak ditemukan.' }, { status: 404 });
    }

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

    const safeFilename = (file.name || 'image.webp')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .slice(0, 72);
    const id = `med_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    const asset: SiteMediaAsset = {
      id,
      siteId,
      filename: safeFilename,
      url: `/api/media/${id}`,
      mimeType: verifiedMime,
      originalMimeType: originalMimeType || file.type,
      originalBytes: originalBytes || bytes.byteLength,
      compressedBytes: bytes.byteLength,
      width,
      height,
      preset,
      createdAt: new Date().toISOString(),
    };

    const storageBackend = await saveMediaBinary(asset, bytes);

    const existingMedia = store.media ?? [];
    store.media = [asset, ...existingMedia].slice(0, 200);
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
