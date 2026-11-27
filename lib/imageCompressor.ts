import type { MediaAssetKind, MediaQualityPreset } from './types';

export interface CompressionPresetSpec {
  id: MediaQualityPreset;
  labelId: string;
  labelEn: string;
  shortTag: string;
  targetMime: 'image/webp' | 'image/avif' | 'image/jxl';
  fallbackMime: 'image/webp' | 'image/avif';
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
  jxl: {
    id: 'jxl',
    labelId: 'JPEG XL (Next-Gen)',
    labelEn: 'JPEG XL (Next-Gen)',
    shortTag: 'JPEG XL · Auto',
    targetMime: 'image/jxl',
    fallbackMime: 'image/avif',
    quality: 0.82,
    fallbackQuality: 0.74,
    maxDimension: 1600,
    descriptionId:
      'Kompresi generasi baru JPEG XL (.jxl) di browser yang mendukung (Safari 17+), atau otomatis fallback ke AVIF/WebP agar halaman tetap super-cepat tanpa broken image di Chrome/Firefox.',
    descriptionEn:
      'Next-gen JPEG XL (.jxl) on supporting browsers (Safari 17+), with automatic AVIF/WebP fallback so client pages stay ultra-fast across Chrome and Firefox.',
  },
};

export const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB strict input limit (Images, PDF, SVG)
export const MAX_DOCUMENT_ASSET_BYTES = 10 * 1024 * 1024; // 10 MB strict input limit for PDF/SVG
export const MAX_COMPRESSED_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB server upload cap for compressed raster images
export const VZ_FILES_TRANSFER_URL = 'https://files.vz.gay';

export interface MediaUploadGateEvaluation {
  allowed: boolean;
  assetKind: MediaAssetKind | null;
  requiresVzFilesHandoff: boolean;
  vzFilesUrl: string;
  sizeBytes?: number;
  reasonId?: string;
  reasonEn?: string;
  errorId?: string;
  errorEn?: string;
}

export function classifyAllowedMediaAsset(
  mimeType: string,
  filename: string
): MediaAssetKind | null {
  const mime = mimeType.toLowerCase().trim();
  const ext = filename.toLowerCase().trim().split('.').pop() ?? '';

  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (mime === 'image/svg+xml' || ext === 'svg') {
    return 'svg';
  }
  if (
    mime.startsWith('image/') &&
    mime.length > 'image/'.length &&
    mime !== 'image/svg+xml'
  ) {
    return 'image';
  }
  if (['jpg', 'jpeg', 'png', 'webp', 'avif', 'jxl', 'gif'].includes(ext)) {
    return 'image';
  }
  return null;
}

/**
 * Evaluates whether an incoming file meets the confirmed 10 MB Image + PDF/SVG rule,
 * or must be handed off to VZ Files (https://files.vz.gay).
 */
export function evaluateMediaUploadGate(input: {
  filename: string;
  mimeType: string;
  sizeBytes: number;
}): MediaUploadGateEvaluation {
  const safeName = input.filename.trim() || 'file';
  const kind = classifyAllowedMediaAsset(input.mimeType, safeName);

  if (input.sizeBytes <= 0) {
    const reasonId = `File "${safeName}" kosong (0 byte).`;
    const reasonEn = `File "${safeName}" is empty (0 bytes).`;
    return {
      allowed: false,
      assetKind: null,
      requiresVzFilesHandoff: false,
      vzFilesUrl: VZ_FILES_TRANSFER_URL,
      sizeBytes: input.sizeBytes,
      reasonId,
      reasonEn,
      errorId: reasonId,
      errorEn: reasonEn,
    };
  }

  if (!kind) {
    const reasonId = `Tipe file "${safeName}" tidak diizinkan di penyimpanan R2 situs (hanya Gambar, PDF, dan SVG maks 10 MB). Untuk video, arsip ZIP, atau dokumen lain, gunakan VZ Files (files.vz.gay).`;
    const reasonEn = `File type for "${safeName}" is not permitted in site R2 assets (only Images, PDF, and SVG up to 10 MB). For videos, archives, or other files, use VZ Files (files.vz.gay).`;
    return {
      allowed: false,
      assetKind: null,
      requiresVzFilesHandoff: true,
      vzFilesUrl: VZ_FILES_TRANSFER_URL,
      sizeBytes: input.sizeBytes,
      reasonId,
      reasonEn,
      errorId: reasonId,
      errorEn: reasonEn,
    };
  }

  if (input.sizeBytes > MAX_RAW_IMAGE_BYTES) {
    const reasonId = `Ukuran file "${safeName}" (${formatBytesCompact(input.sizeBytes)}) melebihi batas maksimal 10 MB agar halaman web klien tetap cepat dibuka. Silakan transfer atau host file besar melalui VZ Files (files.vz.gay).`;
    const reasonEn = `File "${safeName}" (${formatBytesCompact(input.sizeBytes)}) exceeds the 10 MB limit to keep client pages fast. Please transfer or host large files via VZ Files (files.vz.gay).`;
    return {
      allowed: false,
      assetKind: kind,
      requiresVzFilesHandoff: true,
      vzFilesUrl: VZ_FILES_TRANSFER_URL,
      sizeBytes: input.sizeBytes,
      reasonId,
      reasonEn,
      errorId: reasonId,
      errorEn: reasonEn,
    };
  }

  return {
    allowed: true,
    assetKind: kind,
    requiresVzFilesHandoff: false,
    vzFilesUrl: VZ_FILES_TRANSFER_URL,
    sizeBytes: input.sizeBytes,
  };
}

/**
 * Sanitizes raw SVG markup so uploaded vector icons/logos cannot execute scripts,
 * event handlers, external script loads, or foreignObject HTML payloads.
 */
export function sanitizeSvgContent(rawSvg: string): string | null {
  const trimmed = rawSvg.trim();
  if (!trimmed || !/<svg[\s>]/i.test(trimmed) || !/<\/svg>/i.test(trimmed)) {
    return null;
  }

  const cleaned = trimmed
    // Remove XML entity declarations (XXE prevention)
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    // Remove script, foreignObject, iframe, object, embed, audio, video tags
    .replace(/<\s*(script|foreignObject|iframe|object|embed|audio|video)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|foreignObject|iframe|object|embed|audio|video)\b[^>]*\/?>/gi, '')
    // Strip inline on* event handlers
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Neutralize javascript: and data:text/html URIs in href / xlink:href
    .replace(/\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript:|data:text\/html)[^"]*"|'\s*(?:javascript:|data:text\/html)[^']*')/gi, '');

  if (!/<svg[\s>]/i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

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
  codecLabel: string;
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

export function stripExtension(filename: string): string {
  return (
    filename
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'asset'
  );
}

/**
 * Compresses any browser-readable image/* file client-side (zero server CPU cost)
 * into JPEG XL (.jxl), WebP HQ, Standard WebP, or AVIF (with automatic compact WebP/AVIF fallback).
 * Ensures client websites open quickly without heavy unoptimized PNG/JPG uploads.
 */
export async function compressImageInBrowser(
  file: File,
  preset: MediaQualityPreset
): Promise<BrowserCompressionResult> {
  if (!isAcceptedImageFileMime(file.type)) {
    throw new Error('Hanya file gambar (image/*) yang dapat dikompresi.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Ukuran gambar asli melebihi batas 10 MB. Gunakan VZ Files (files.vz.gay) untuk file besar.');
  }

  const spec = getCompressionPresetSpec(preset);

  // If the user explicitly uploads an already-encoded .jxl file under the JXL preset and it's within the 2MB cap, preserve it directly
  const isNativeJxlInput =
    file.type.toLowerCase() === 'image/jxl' || file.name.toLowerCase().endsWith('.jxl');
  if (isNativeJxlInput && preset === 'jxl' && file.size <= MAX_COMPRESSED_UPLOAD_BYTES) {
    return {
      blob: file,
      filename: `${stripExtension(file.name)}.jxl`,
      mimeType: 'image/jxl',
      originalMimeType: 'image/jxl',
      originalBytes: file.size,
      compressedBytes: file.size,
      width: 1600,
      height: 900,
      preset,
      usedFallbackCodec: false,
      codecLabel: 'JPEG XL (.jxl)',
    };
  }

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

    // Browsers that don't support native JXL or AVIF encoding silently return image/png from toBlob.
    // Detect that and cleanly fall back to AVIF -> WebP.
    if (!blob || blob.type !== spec.targetMime) {
      usedFallbackCodec =
        spec.targetMime === 'image/jxl' || spec.targetMime === 'image/avif';
      blob = await canvasToBlob(canvas, spec.fallbackMime, spec.fallbackQuality);
    }

    if (!blob || blob.type !== spec.fallbackMime) {
      usedFallbackCodec = true;
      blob = await canvasToBlob(canvas, 'image/webp', 0.8);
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
      blob.type === 'image/jxl'
        ? 'jxl'
        : blob.type === 'image/avif'
          ? 'avif'
          : blob.type === 'image/webp'
            ? 'webp'
            : 'jpg';

    const codecLabel =
      blob.type === 'image/jxl'
        ? 'JPEG XL (.jxl)'
        : preset === 'jxl' && usedFallbackCodec
          ? `JXL → ${ext.toUpperCase()} Fallback`
          : preset === 'saver' && usedFallbackCodec
            ? 'AVIF → WebP Hemat'
            : blob.type === 'image/avif'
              ? 'AVIF Hemat'
              : preset === 'high'
                ? 'WebP HQ (92%)'
                : 'WebP Standar (80%)';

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
      codecLabel,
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
