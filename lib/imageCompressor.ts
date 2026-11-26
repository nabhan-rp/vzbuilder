import type { MediaQualityPreset } from './types';

export interface CompressionPresetSpec {
  id: MediaQualityPreset;
  labelId: string;
  labelEn: string;
  shortTag: string;
  targetMime: 'image/webp' | 'image/avif';
  fallbackMime: 'image/webp';
  quality: number;
  fallbackQuality: number;
  maxDimension: number;
  descriptionId: string;
  descriptionEn: string;
}

export const COMPRESSION_PRESETS: Record<MediaQualityPreset, CompressionPresetSpec> = {
  high: {
    id: 'high',
    labelId: 'High Quality',
    labelEn: 'High Quality',
    shortTag: 'WebP HQ · 92%',
    targetMime: 'image/webp',
    fallbackMime: 'image/webp',
    quality: 0.92,
    fallbackQuality: 0.9,
    maxDimension: 1920,
    descriptionId:
      'Ketajaman maksimal (WebP HQ hingga 1920px) dan tampil sempurna di Chrome, Safari, serta Firefox.',
    descriptionEn:
      'Maximum clarity (WebP HQ up to 1920px) with full native compatibility across Chrome, Safari, and Firefox.',
  },
  standard: {
    id: 'standard',
    labelId: 'Standar',
    labelEn: 'Standard',
    shortTag: 'WebP · 80%',
    targetMime: 'image/webp',
    fallbackMime: 'image/webp',
    quality: 0.8,
    fallbackQuality: 0.78,
    maxDimension: 1440,
    descriptionId:
      'Seimbang antara kualitas visual dan ukuran file untuk artikel blog, banner, dan produk.',
    descriptionEn:
      'Balanced visual fidelity and compact file size for articles, hero banners, and products.',
  },
  saver: {
    id: 'saver',
    labelId: 'Hemat Data',
    labelEn: 'Data Saver',
    shortTag: 'AVIF · Hemat',
    targetMime: 'image/avif',
    fallbackMime: 'image/webp',
    quality: 0.58,
    fallbackQuality: 0.62,
    maxDimension: 1080,
    descriptionId:
      'Kompresi agresif AVIF (otomatis fallback ke WebP hemat di browser tanpa encoder AVIF) untuk menekan biaya penyimpanan.',
    descriptionEn:
      'Aggressive AVIF compression (automatic low-bitrate WebP fallback if browser lacks AVIF encoding) for lowest storage footprint.',
  },
};

export const MAX_RAW_IMAGE_BYTES = 12 * 1024 * 1024; // 12 MB client-side input ceiling
export const MAX_COMPRESSED_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB server upload cap

export function getCompressionPresetSpec(preset: MediaQualityPreset): CompressionPresetSpec {
  return COMPRESSION_PRESETS[preset] ?? COMPRESSION_PRESETS.standard;
}

export function computeScaledDimensions(
  width: number,
  height: number,
  maxDimension: number
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    return { width: 1, height: 1 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function isAcceptedImageFileMime(mimeType: string): boolean {
  const normalized = mimeType.toLowerCase().trim();
  return normalized.startsWith('image/') && normalized.length > 'image/'.length;
}

export interface BrowserCompressionResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  originalMimeType: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  preset: MediaQualityPreset;
  usedFallbackCodec: boolean;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('File gambar tidak dapat dibaca oleh browser.'));
    img.src = objectUrl;
  });
}

function stripExtension(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'image';
}

/**
 * Compresses any browser-readable image/* file client-side (zero server CPU cost)
 * into WebP HQ, Standard WebP, or AVIF (with automatic compact WebP fallback).
 * Also rasterizes any vector/arbitrary image input safely into flat pixels.
 */
export async function compressImageInBrowser(
  file: File,
  preset: MediaQualityPreset
): Promise<BrowserCompressionResult> {
  if (!isAcceptedImageFileMime(file.type)) {
    throw new Error('Hanya file gambar (image/*) yang diizinkan untuk diunggah.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Ukuran gambar asli melebihi batas 12 MB.');
  }

  const spec = getCompressionPresetSpec(preset);
  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await loadImageElement(objectUrl);
    const { width, height } = computeScaledDimensions(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      spec.maxDimension
    );

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D tidak tersedia pada browser ini.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    let blob = await canvasToBlob(canvas, spec.targetMime, spec.quality);
    let usedFallbackCodec = false;

    // Browsers that don't support native AVIF encoding silently return image/png from toBlob.
    // Detect that and cleanly fall back to compact WebP.
    if (!blob || blob.type !== spec.targetMime) {
      usedFallbackCodec = spec.targetMime === 'image/avif';
      blob = await canvasToBlob(canvas, spec.fallbackMime, spec.fallbackQuality);
    }

    if (!blob || !blob.type.startsWith('image/')) {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.85);
    }

    if (!blob) {
      throw new Error('Gagal mengompresi gambar di browser.');
    }

    if (blob.size > MAX_COMPRESSED_UPLOAD_BYTES) {
      const tighter = await canvasToBlob(canvas, 'image/webp', 0.65);
      if (tighter && tighter.size < blob.size) {
        blob = tighter;
      }
    }

    const ext =
      blob.type === 'image/avif'
        ? 'avif'
        : blob.type === 'image/webp'
          ? 'webp'
          : 'jpg';

    return {
      blob,
      filename: `${stripExtension(file.name)}.${ext}`,
      mimeType: blob.type,
      originalMimeType: file.type,
      originalBytes: file.size,
      compressedBytes: blob.size,
      width,
      height,
      preset,
      usedFallbackCodec,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
