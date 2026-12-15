/**
 * Runtime-agnostic (Cloudflare Workers + Node.js) binary validation & SHA-256 hashing
 * shared by `vzbuilder-media` (Headless Media Gateway Worker) and Next.js API routes.
 */

import {
  evaluateMediaUploadGate,
  MAX_COMPRESSED_AUDIO_BYTES,
  MAX_COMPRESSED_UPLOAD_BYTES,
  MAX_DOCUMENT_ASSET_BYTES,
  sanitizeSvgContent,
  VZ_FILES_EMBED_POLICY,
  VZ_FILES_TRANSFER_URL,
} from './imageCompressor';
import type { MediaAssetKind } from './types';

export const ALLOWED_IMPORT_SOURCE_SERVICES = new Set([
  'vzphotos',
  'vzmedia',
  'vzstudio',
  'vzdesk',
  'vzfiles',
  'vzbuilder',
  'vznurdb',
  'vzfeeds',
]);

export function normalizeImportSourceService(raw: string | null | undefined): string | null {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean) return null;
  return ALLOWED_IMPORT_SOURCE_SERVICES.has(clean) ? clean : null;
}

export function detectMagicImageMime(bytes: Uint8Array): string | null {
  if (bytes.byteLength < 12) return null;
  // JPEG XL codestream (FF 0A) or ISOBMFF container (00 00 00 0C 4A 58 4C 20 0D 0A 87 0A)
  if (bytes[0] === 0xff && bytes[1] === 0x0a) return 'image/jxl';
  if (
    bytes[0] === 0x00 &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x00 &&
    bytes[3] === 0x0c &&
    bytes[4] === 0x4a &&
    bytes[5] === 0x58 &&
    bytes[6] === 0x4c &&
    bytes[7] === 0x20
  ) {
    return 'image/jxl';
  }
  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  // AVIF: ....ftypavif / ....ftypavis
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1') {
      return 'image/avif';
    }
  }
  // PNG
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'image/png';
  }
  // JPEG
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  // GIF
  if (
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x38
  ) {
    return 'image/gif';
  }
  return null;
}

export function detectMagicPdfMime(bytes: Uint8Array): string | null {
  if (bytes.byteLength < 5) return null;
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return 'application/pdf';
  }
  return null;
}

export function detectMagicAudioMime(bytes: Uint8Array): string | null {
  if (bytes.byteLength < 12) return null;
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  ) {
    return 'audio/mpeg';
  }
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return 'audio/ogg';
  }
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'audio/webm';
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    return 'audio/wav';
  }
  if (
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70
  ) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (['M4A ', 'M4B ', 'isom', 'mp42', 'mp41'].includes(brand)) {
      return 'audio/mp4';
    }
  }
  return null;
}

export async function sha256HexWebCrypto(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface ValidatedMediaBinaryResult {
  ok: true;
  bytes: Uint8Array;
  verifiedMime: string;
  assetKind: MediaAssetKind;
  sha256: string;
  safeFilename: string;
}

export interface RejectedMediaBinaryResult {
  ok: false;
  status: number;
  error: string;
  requiresVzFilesHandoff?: boolean;
  vzFilesUrl?: string;
  vzFilesPolicy?: typeof VZ_FILES_EMBED_POLICY;
}

export async function validateAndSanitizeMediaBinary(params: {
  rawBytes: Uint8Array;
  filename: string;
  declaredMimeType: string;
  originalBytes?: number;
}): Promise<ValidatedMediaBinaryResult | RejectedMediaBinaryResult> {
  const gate = evaluateMediaUploadGate({
    filename: params.filename,
    mimeType: params.declaredMimeType,
    sizeBytes: Math.max(params.originalBytes || 0, params.rawBytes.byteLength),
  });

  if (!gate.allowed || !gate.assetKind) {
    return {
      ok: false,
      status:
        gate.sizeBytes && gate.maxAllowedBytes && gate.sizeBytes > gate.maxAllowedBytes
          ? 413
          : 415,
      error: gate.reasonId ?? 'File tidak memenuhi kriteria aset media.',
      requiresVzFilesHandoff: gate.requiresVzFilesHandoff,
      vzFilesUrl: gate.vzFilesUrl || VZ_FILES_TRANSFER_URL,
      vzFilesPolicy: VZ_FILES_EMBED_POLICY,
    };
  }

  let bytes = params.rawBytes;
  let verifiedMime: string | null = null;
  const assetKind = gate.assetKind;

  if (assetKind === 'pdf') {
    if (bytes.byteLength <= 0 || bytes.byteLength > MAX_DOCUMENT_ASSET_BYTES) {
      return {
        ok: false,
        status: 413,
        error: 'Ukuran dokumen PDF melebihi batas 10 MB.',
        requiresVzFilesHandoff: true,
        vzFilesUrl: VZ_FILES_TRANSFER_URL,
      };
    }
    verifiedMime = detectMagicPdfMime(bytes);
    if (!verifiedMime) {
      return { ok: false, status: 415, error: 'Header biner PDF (%PDF-) tidak valid.' };
    }
  } else if (assetKind === 'svg') {
    if (bytes.byteLength <= 0 || bytes.byteLength > MAX_DOCUMENT_ASSET_BYTES) {
      return {
        ok: false,
        status: 413,
        error: 'Ukuran file SVG melebihi batas 10 MB.',
        requiresVzFilesHandoff: true,
        vzFilesUrl: VZ_FILES_TRANSFER_URL,
      };
    }
    const rawText = new TextDecoder('utf-8').decode(bytes);
    const sanitizedSvg = sanitizeSvgContent(rawText);
    if (!sanitizedSvg) {
      return {
        ok: false,
        status: 415,
        error: 'File SVG tidak valid atau mengandung elemen skrip yang ditolak.',
      };
    }
    bytes = new TextEncoder().encode(sanitizedSvg);
    verifiedMime = 'image/svg+xml';
  } else if (assetKind === 'audio') {
    if (bytes.byteLength <= 0 || bytes.byteLength > MAX_COMPRESSED_AUDIO_BYTES) {
      return {
        ok: false,
        status: 413,
        error: 'Ukuran audio terkompresi maksimal 5 MB.',
        requiresVzFilesHandoff: true,
        vzFilesUrl: VZ_FILES_TRANSFER_URL,
        vzFilesPolicy: VZ_FILES_EMBED_POLICY,
      };
    }
    verifiedMime = detectMagicAudioMime(bytes);
    if (!verifiedMime) {
      return { ok: false, status: 415, error: 'Header biner audio tidak dikenali.' };
    }
  } else {
    if (bytes.byteLength <= 0 || bytes.byteLength > MAX_COMPRESSED_UPLOAD_BYTES) {
      return {
        ok: false,
        status: 413,
        error: 'Ukuran gambar terkompresi maksimal 2 MB.',
        requiresVzFilesHandoff: true,
        vzFilesUrl: VZ_FILES_TRANSFER_URL,
      };
    }
    verifiedMime = detectMagicImageMime(bytes);
    if (!verifiedMime) {
      return { ok: false, status: 415, error: 'Format biner gambar tidak dikenali.' };
    }
  }

  const sha256 = await sha256HexWebCrypto(bytes);
  const safeFilename = (params.filename || 'asset.webp')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .slice(0, 72);

  return {
    ok: true,
    bytes,
    verifiedMime,
    assetKind,
    sha256,
    safeFilename,
  };
}
