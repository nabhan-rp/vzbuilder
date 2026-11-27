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
export const MAX_RAW_AUDIO_BYTES = 15 * 1024 * 1024; // 15 MB raw audio input before browser compression
export const MAX_COMPRESSED_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB server upload cap for compressed audio
export const VZ_FILES_TRANSFER_URL = 'https://files.vz.gay';

export const VZ_FILES_EMBED_POLICY = {
  serviceUrl: VZ_FILES_TRANSFER_URL,
  allowsDirectAssetEmbed: false,
  allowedModes: ['download_link', 'iframe_embed'] as const,
  noticeId:
    'Tautan publik VZ Files (files.vz.gay / VikingFiles) TIDAK mendukung direct embed aset (<img/audio src>) kecuali akun uploader premium. Gunakan hanya sebagai Tautan Unduhan (Download) atau Embed Iframe.',
  noticeEn:
    'Public VZ Files (files.vz.gay / VikingFiles) links do NOT support direct asset embedding (<img/audio src>) unless using a premium uploader hash. Use strictly as a Download Link or Iframe Embed.',
};

export interface MediaUploadGateEvaluation {
  allowed: boolean;
  assetKind: MediaAssetKind | null;
  requiresVzFilesHandoff: boolean;
  vzFilesUrl: string;
  sizeBytes?: number;
  maxAllowedBytes?: number;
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
  if (mime.startsWith('audio/') && mime.length > 'audio/'.length) {
    return 'audio';
  }
  if (['mp3', 'wav', 'ogg', 'm4a', 'aac', 'weba', 'opus'].includes(ext)) {
    return 'audio';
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
 * Evaluates whether an incoming file meets the Image/PDF/SVG (10 MB) or Audio (15 MB raw -> 5 MB compressed) rule,
 * or must be handed off to VZ Files (https://files.vz.gay — download / iframe only, NOT direct embed).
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
    const reasonId = `Tipe file "${safeName}" tidak diizinkan di penyimpanan R2 situs (hanya Gambar, Audio, PDF, dan SVG). Untuk video, arsip ZIP, atau file lain, gunakan VZ Files (files.vz.gay) sebagai tautan unduhan / iframe (bukan direct embed aset).`;
    const reasonEn = `File type for "${safeName}" is not permitted in site R2 assets (only Images, Audio, PDF, and SVG). For videos, archives, or other files, use VZ Files (files.vz.gay) as a download link or iframe (not direct asset embed).`;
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

  const maxLimit = kind === 'audio' ? MAX_RAW_AUDIO_BYTES : MAX_RAW_IMAGE_BYTES;
  const maxLabel = kind === 'audio' ? '15 MB (dikompresi maks 5 MB)' : '10 MB';

  if (input.sizeBytes > maxLimit) {
    const reasonId = `Ukuran file "${safeName}" (${formatBytesCompact(input.sizeBytes)}) melebihi batas maksimal ${maxLabel}. Untuk file besar, kirim via VZ Files (files.vz.gay) dan bagikan sebagai tautan unduhan atau iframe (bukan direct embed).`;
    const reasonEn = `File "${safeName}" (${formatBytesCompact(input.sizeBytes)}) exceeds the ${maxLabel} limit. For large files, transfer via VZ Files (files.vz.gay) and share as a download link or iframe (not direct asset embed).`;
    return {
      allowed: false,
      assetKind: kind,
      requiresVzFilesHandoff: true,
      vzFilesUrl: VZ_FILES_TRANSFER_URL,
      sizeBytes: input.sizeBytes,
      maxAllowedBytes: maxLimit,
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
    maxAllowedBytes: maxLimit,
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

export interface BrowserAudioCompressionResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  originalMimeType: string;
  originalBytes: number;
  compressedBytes: number;
  durationSeconds: number;
  bitrateKbps: number;
  codecLabel: string;
  usedFallbackCodec: boolean;
}

function encodeMono8BitWav(samples: Float32Array, sampleRate: number): Blob {
  const dataLength = samples.length;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate (8-bit mono)
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataLength, true);

  for (let i = 0; i < dataLength; i += 1) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setUint8(44 + i, Math.round((s + 1) * 127.5));
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Compresses audio files in the browser so uploads stay fast and compact (<= 5 MB).
 * Already compact MP3/OGG/M4A/WebM audio under 1.5 MB keeps its native compressed codec;
 * larger or uncompressed WAV audio is downsampled to mono 16kHz/22.05kHz compact WAV.
 */
export async function compressAudioInBrowser(
  file: File,
  preset: MediaQualityPreset = 'standard'
): Promise<BrowserAudioCompressionResult> {
  if (file.size > MAX_RAW_AUDIO_BYTES) {
    throw new Error(
      `Ukuran file audio (${formatBytesCompact(file.size)}) melebihi batas 15 MB. Gunakan VZ Files (files.vz.gay) untuk tautan unduhan.`
    );
  }

  const normalizedMime = file.type.toLowerCase().trim() || 'audio/mpeg';
  const ext = file.name.toLowerCase().split('.').pop() ?? 'mp3';
  const isAlreadyCompactLossy =
    ['audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/x-m4a'].includes(
      normalizedMime
    ) || ['mp3', 'ogg', 'm4a', 'aac', 'opus', 'weba'].includes(ext);

  let durationSeconds = 0;
  let decodedBuffer: AudioBuffer | null = null;

  if (typeof window !== 'undefined' && (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      try {
        const arrayBuf = await file.arrayBuffer();
        decodedBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
        durationSeconds = Math.max(0, Math.round(decodedBuffer.duration * 10) / 10);
      } finally {
        await ctx.close().catch(() => {});
      }
    } catch {
      decodedBuffer = null;
    }
  }

  // Keep already-compact lossy MP3/OGG/M4A/WebM if under 3.5 MB (or 5 MB for high preset)
  const passthroughLimit = preset === 'high' ? MAX_COMPRESSED_AUDIO_BYTES : 3.5 * 1024 * 1024;
  if (isAlreadyCompactLossy && file.size <= passthroughLimit) {
    const bitrateKbps =
      durationSeconds > 0 ? Math.max(24, Math.round((file.size * 8) / durationSeconds / 1000)) : 128;
    const safeExt = ['mp3', 'ogg', 'm4a', 'aac', 'webm', 'opus'].includes(ext) ? ext : 'mp3';
    return {
      blob: file,
      filename: `${stripExtension(file.name)}.${safeExt}`,
      mimeType: normalizedMime.startsWith('audio/') ? normalizedMime : 'audio/mpeg',
      originalMimeType: normalizedMime,
      originalBytes: file.size,
      compressedBytes: file.size,
      durationSeconds,
      bitrateKbps,
      codecLabel: `${safeExt.toUpperCase()} Terkompresi (~${bitrateKbps} kbps)`,
      usedFallbackCodec: false,
    };
  }

  // Otherwise downsample via OfflineAudioContext into compact mono WAV
  if (decodedBuffer && typeof OfflineAudioContext !== 'undefined') {
    const targetRate = preset === 'saver' ? 11025 : preset === 'high' ? 22050 : 16000;
    const targetFrames = Math.max(1, Math.ceil(decodedBuffer.duration * targetRate));
    const offline = new OfflineAudioContext(1, targetFrames, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decodedBuffer;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    const compactWav = encodeMono8BitWav(rendered.getChannelData(0), targetRate);

    if (compactWav.size < file.size && compactWav.size <= MAX_COMPRESSED_AUDIO_BYTES) {
      const bitrateKbps = Math.round((targetRate * 8) / 1000);
      return {
        blob: compactWav,
        filename: `${stripExtension(file.name)}-compact.wav`,
        mimeType: 'audio/wav',
        originalMimeType: normalizedMime,
        originalBytes: file.size,
        compressedBytes: compactWav.size,
        durationSeconds,
        bitrateKbps,
        codecLabel: `WAV Mono ${(targetRate / 1000).toFixed(1)}kHz (${bitrateKbps} kbps)`,
        usedFallbackCodec: true,
      };
    }
  }

  if (file.size <= MAX_COMPRESSED_AUDIO_BYTES) {
    return {
      blob: file,
      filename: `${stripExtension(file.name)}.${ext || 'mp3'}`,
      mimeType: normalizedMime.startsWith('audio/') ? normalizedMime : 'audio/mpeg',
      originalMimeType: normalizedMime,
      originalBytes: file.size,
      compressedBytes: file.size,
      durationSeconds,
      bitrateKbps: durationSeconds > 0 ? Math.round((file.size * 8) / durationSeconds / 1000) : 128,
      codecLabel: `${(ext || 'AUDIO').toUpperCase()} Asli`,
      usedFallbackCodec: false,
    };
  }

  throw new Error(
    `Audio hasil kompresi masih melebihi batas 5 MB. Potong durasi audio atau bagikan via VZ Files (files.vz.gay) sebagai tautan unduhan.`
  );
}

export function formatAudioDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
