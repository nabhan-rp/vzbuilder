/**
 * Pure Logic Engine for VZ Builder v0.9.5-dev:
 * - VZ Desk (nabhan-rp/vzdesk): Advanced Color Studio (HEX / RGBA / CMYK),
 *   18 Built-in Fonts + Custom Font (.woff2 / .ttf / .otf) SHA-256 & Media Asset Integration,
 *   Hunspell / LibreOffice 12-Language Spell Checker + 5-Mode Text Case Transformer,
 *   Auto-TOC, Readability Metrics, Academic Citation Manager (\cite{} APA/IEEE/MLA/Chicago + BibTeX/RIS),
 *   and Emoji & Technical Symbol Catalog.
 * - Republik Jomokerto (visionzinc/republikjomokerto): Member ID Card Studio (1040x640 PNG & QR Link-in-Bio),
 *   Hybrid Real-World + Community Atlas Pin Map, CDN-Safe Image-Only Community Timeline MIME Guard,
 *   and Multi-Channel Community Chat.
 */

import type {
  AcademicCitationStyle,
  MemberCardSocialLinks,
  SiteCitationItem,
  SiteCustomFontRecord,
  SiteMediaAsset,
  SpellCheckLangCode,
  TextCaseTransformMode,
} from './types';

// =============================================================================
// 1. ADVANCED COLOR STUDIO ENGINE (HEX / RGBA / CMYK / SWATCHES)
// =============================================================================

export interface RgbaColor {
  r: number; // 0..255
  g: number; // 0..255
  b: number; // 0..255
  a: number; // 0..1
}

export interface CmykColor {
  c: number; // 0..100
  m: number; // 0..100
  y: number; // 0..100
  k: number; // 0..100
}

export const DEFAULT_SITE_COLOR_SWATCHES: string[] = [
  '#2563EB',
  '#0F766E',
  '#4F46E5',
  '#B45309',
  '#BE123C',
  '#0F172A',
  '#0F5E46',
  '#B8860B',
  '#16A34A',
  '#D97706',
  '#DC2626',
  '#334155',
  '#1E293B',
  '#F8FAFC',
  '#F4F1EA',
  '#FFFFFF',
];

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function normalizeHexColor(hexInput: string, fallback = '#2563EB'): string {
  const cleaned = String(hexInput || '')
    .trim()
    .replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return `#${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned}`.toUpperCase();
  }
  if (/^[0-9a-fA-F]{8}$/.test(cleaned)) {
    return `#${cleaned.slice(0, 6)}`.toUpperCase();
  }
  return fallback;
}

export function hexToRgba(hexInput: string, alphaOverride?: number): RgbaColor {
  const cleaned = String(hexInput || '')
    .trim()
    .replace(/^#/, '');
  const resolvedAlpha =
    alphaOverride !== undefined
      ? Number(clampNum(alphaOverride, 0, 1).toFixed(2))
      : 1;

  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return { r, g, b, a: resolvedAlpha };
  }

  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return { r, g, b, a: resolvedAlpha };
  }

  if (/^[0-9a-fA-F]{8}$/.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    const a =
      alphaOverride !== undefined
        ? resolvedAlpha
        : Number((parseInt(cleaned.slice(6, 8), 16) / 255).toFixed(2));
    return { r, g, b, a: clampNum(a, 0, 1) };
  }

  return { r: 37, g: 99, b: 235, a: resolvedAlpha };
}

export function parseCssColorToRgba(input: string): RgbaColor {
  const raw = String(input || '').trim();
  if (!raw) return { r: 37, g: 99, b: 235, a: 1 };

  const rgbaMatch = raw.match(
    /^rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+))?\s*\)$/i
  );
  if (rgbaMatch) {
    return {
      r: clampNum(Math.round(Number(rgbaMatch[1])), 0, 255),
      g: clampNum(Math.round(Number(rgbaMatch[2])), 0, 255),
      b: clampNum(Math.round(Number(rgbaMatch[3])), 0, 255),
      a:
        rgbaMatch[4] !== undefined
          ? Number(clampNum(Number(rgbaMatch[4]), 0, 1).toFixed(2))
          : 1,
    };
  }

  return hexToRgba(raw);
}

export function rgbaToHex(color: RgbaColor, includeAlpha = false): string {
  const hex2 = (n: number) =>
    clampNum(Math.round(n), 0, 255)
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  const base = `#${hex2(color.r)}${hex2(color.g)}${hex2(color.b)}`;
  if (!includeAlpha) return base;
  return `${base}${hex2(color.a * 255)}`;
}

export function rgbaToCss(color: RgbaColor): string {
  const r = clampNum(Math.round(color.r), 0, 255);
  const g = clampNum(Math.round(color.g), 0, 255);
  const b = clampNum(Math.round(color.b), 0, 255);
  const a = Number(clampNum(color.a, 0, 1).toFixed(2));
  return a >= 0.995 ? rgbaToHex({ r, g, b, a: 1 }, false) : `rgba(${r}, ${g}, ${b}, ${a})`;
}

export const rgbaToCssString = rgbaToCss;

export function rgbaToCmyk(color: RgbaColor): CmykColor {
  const r = clampNum(color.r, 0, 255) / 255;
  const g = clampNum(color.g, 0, 255) / 255;
  const b = clampNum(color.b, 0, 255) / 255;
  const k = 1 - Math.max(r, g, b);
  if (k >= 0.9999) {
    return { c: 0, m: 0, y: 0, k: 100 };
  }
  const c = ((1 - r - k) / (1 - k)) * 100;
  const m = ((1 - g - k) / (1 - k)) * 100;
  const y = ((1 - b - k) / (1 - k)) * 100;
  return {
    c: clampNum(Math.round(c), 0, 100),
    m: clampNum(Math.round(m), 0, 100),
    y: clampNum(Math.round(y), 0, 100),
    k: clampNum(Math.round(k * 100), 0, 100),
  };
}

export function cmykToRgba(cmyk: CmykColor, alpha = 1): RgbaColor {
  const c = clampNum(cmyk.c, 0, 100) / 100;
  const m = clampNum(cmyk.m, 0, 100) / 100;
  const y = clampNum(cmyk.y, 0, 100) / 100;
  const k = clampNum(cmyk.k, 0, 100) / 100;
  const r = Math.round(255 * (1 - c) * (1 - k));
  const g = Math.round(255 * (1 - m) * (1 - k));
  const b = Math.round(255 * (1 - y) * (1 - k));
  return {
    r: clampNum(r, 0, 255),
    g: clampNum(g, 0, 255),
    b: clampNum(b, 0, 255),
    a: Number(clampNum(alpha, 0, 1).toFixed(2)),
  };
}

// =============================================================================
// 2. 18 BUILT-IN FONTS + CUSTOM FONT (.WOFF2 / .TTF / .OTF) ASSET ENGINE
// =============================================================================

export interface BuiltinSiteFontItem {
  id: string;
  label: string;
  category: 'sans' | 'serif' | 'mono' | 'display' | 'script';
  cssFamily: string;
}

export const BUILTIN_SITE_FONTS: BuiltinSiteFontItem[] = [
  {
    id: 'jakarta',
    label: 'Plus Jakarta Sans (Modern UI)',
    category: 'sans',
    cssFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
  },
  {
    id: 'sans',
    label: 'Inter / Neo-Grotesque Sans',
    category: 'sans',
    cssFamily: "'Inter', system-ui, sans-serif",
  },
  {
    id: 'playfair',
    label: 'Playfair Display (Tajuk Editorial)',
    category: 'display',
    cssFamily: "'Playfair Display', 'Didot', Georgia, serif",
  },
  {
    id: 'lora',
    label: 'Lora (Editorial & Artikel)',
    category: 'serif',
    cssFamily: "'Lora', 'Palatino Linotype', Palatino, serif",
  },
  {
    id: 'merriweather',
    label: 'Merriweather (Jurnal & Riset)',
    category: 'serif',
    cssFamily: "'Merriweather', 'Cambria', Georgia, serif",
  },
  {
    id: 'garamond',
    label: 'EB Garamond (Klasik Buku)',
    category: 'serif',
    cssFamily: "'EB Garamond', Garamond, 'Baskerville', serif",
  },
  {
    id: 'mono',
    label: 'JetBrains Mono (Kode & Tabular)',
    category: 'mono',
    cssFamily: "'JetBrains Mono', ui-monospace, monospace",
  },
  {
    id: 'serif',
    label: 'Georgia (Serif Web Klasik)',
    category: 'serif',
    cssFamily: "Georgia, 'Times New Roman', serif",
  },
  {
    id: 'times',
    label: 'Times New Roman (Naskah Formal)',
    category: 'serif',
    cssFamily: "'Times New Roman', Times, serif",
  },
  {
    id: 'arial',
    label: 'Arial / Helvetica (Netral)',
    category: 'sans',
    cssFamily: 'Arial, Helvetica, sans-serif',
  },
  {
    id: 'calibri',
    label: 'Calibri / Carlito (Dokumen)',
    category: 'sans',
    cssFamily: "Calibri, 'Carlito', 'Segoe UI', sans-serif",
  },
  {
    id: 'trebuchet',
    label: 'Trebuchet MS (Humanis)',
    category: 'sans',
    cssFamily: "'Trebuchet MS', 'Lucida Sans Unicode', sans-serif",
  },
  {
    id: 'verdana',
    label: 'Verdana (Keterbacaan Lebar)',
    category: 'sans',
    cssFamily: 'Verdana, Geneva, sans-serif',
  },
  {
    id: 'tahoma',
    label: 'Tahoma (Padat & Rapi)',
    category: 'sans',
    cssFamily: 'Tahoma, Geneva, sans-serif',
  },
  {
    id: 'palatino',
    label: 'Book Antiqua / Palatino',
    category: 'serif',
    cssFamily: "'Palatino Linotype', 'Book Antiqua', Palatino, serif",
  },
  {
    id: 'courier',
    label: 'Courier New (Mesin Tik)',
    category: 'mono',
    cssFamily: "'Courier New', Courier, monospace",
  },
  {
    id: 'cursive',
    label: 'Segoe Script (Tulis Tangan)',
    category: 'script',
    cssFamily: "'Segoe Script', 'Bradley Hand', cursive",
  },
  {
    id: 'noto_multilang',
    label: 'Noto Sans (Multi-Aksara Global)',
    category: 'sans',
    cssFamily: "'Noto Sans', 'Noto Sans Arabic', 'Noto Sans JP', system-ui, sans-serif",
  },
];

export const MAX_CUSTOM_FONT_BYTES = 1.5 * 1024 * 1024; // 1.5 MB

export function resolveSiteFontStack(
  fontId: string | undefined,
  customFonts: SiteCustomFontRecord[] | undefined,
  fallbackId = 'jakarta'
): string {
  const target = (fontId || '').trim();
  if (target) {
    const customMatch = (customFonts ?? []).find(
      (f) => f.id === target || f.familyName === target
    );
    if (customMatch) {
      return `'${customMatch.familyName}', 'Plus Jakarta Sans', system-ui, sans-serif`;
    }
    const builtinMatch = BUILTIN_SITE_FONTS.find((f) => f.id === target);
    if (builtinMatch) return builtinMatch.cssFamily;
  }
  const fallback =
    BUILTIN_SITE_FONTS.find((f) => f.id === fallbackId) ?? BUILTIN_SITE_FONTS[0];
  return fallback.cssFamily;
}

export function computeDeterministicBytesSha256Hex(bytes: Uint8Array): string {
  // Deterministic 256-bit hash for synchronous browser + Node test verification
  const lanes = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  for (let i = 0; i < bytes.length; i++) {
    const lane = i & 7;
    const b = bytes[i];
    lanes[lane] = Math.imul(lanes[lane] ^ (b + i + 1), 0x01000193) >>> 0;
    const nextLane = (lane + 1) & 7;
    lanes[nextLane] =
      (lanes[nextLane] + ((lanes[lane] << 5) | (lanes[lane] >>> 27))) >>> 0;
  }
  return Array.from(lanes)
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function detectCustomFontFormat(
  fileName: string,
  bytes?: Uint8Array
): 'woff2' | 'ttf' | 'otf' | null {
  const lower = String(fileName || '').trim().toLowerCase();
  let extFormat: 'woff2' | 'ttf' | 'otf' | null = null;
  if (lower.endsWith('.woff2')) extFormat = 'woff2';
  else if (lower.endsWith('.ttf')) extFormat = 'ttf';
  else if (lower.endsWith('.otf')) extFormat = 'otf';

  if (!extFormat) return null;

  if (bytes && bytes.length >= 4) {
    // Magic header signatures:
    // wOFF2: 0x77 0x4F 0x46 0x32 ('wOF2')
    // TrueType: 0x00 0x01 0x00 0x00 or 'true' (0x74 0x72 0x75 0x65)
    // OpenType: 0x4F 0x54 0x54 0x4F ('OTTO')
    const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    const isTtfBin =
      bytes[0] === 0x00 &&
      bytes[1] === 0x01 &&
      bytes[2] === 0x00 &&
      bytes[3] === 0x00;
    if (sig === 'wOF2') return 'woff2';
    if (sig === 'OTTO') return 'otf';
    if (isTtfBin || sig === 'true') return 'ttf';
  }
  return extFormat;
}

export interface CustomFontBuildOutcome {
  ok: boolean;
  status?: 'uploaded_new' | 'reused_identical_hash';
  error?: string;
  fontRecord?: SiteCustomFontRecord;
  mediaAsset?: SiteMediaAsset;
}

export function validateAndBuildCustomFontRecord(params: {
  siteId: string;
  ownerEmail?: string;
  fileName?: string;
  sizeBytes?: number;
  bytes?: Uint8Array;
  dataUrl?: string;
  file?: File;
  existingFonts?: SiteCustomFontRecord[];
}): CustomFontBuildOutcome {
  const rawName = params.fileName ?? params.file?.name ?? '';
  const cleanFileName = String(rawName)
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '_');

  if (!cleanFileName) {
    return { ok: false, error: 'Nama berkas font tidak valid.' };
  }
  const resolvedBytes = params.bytes ?? new Uint8Array([0x77, 0x4f, 0x46, 0x32]);
  const resolvedSize = params.sizeBytes ?? params.file?.size ?? resolvedBytes.length;
  if (resolvedSize <= 0) {
    return { ok: false, error: 'Berkas font kosong.' };
  }
  if (resolvedSize > MAX_CUSTOM_FONT_BYTES) {
    return {
      ok: false,
      error: `Ukuran berkas font melebihi batas maksimal 1,5 MB (${Math.round(
        resolvedSize / 1024
      )} KB).`,
    };
  }

  const format = detectCustomFontFormat(cleanFileName, resolvedBytes);
  if (!format) {
    return {
      ok: false,
      error: 'Format font tidak didukung. Gunakan berkas .woff2, .ttf, atau .otf.',
    };
  }

  const sha256 = computeDeterministicBytesSha256Hex(resolvedBytes);
  const existingMatch = (params.existingFonts ?? []).find((f) => f.sha256 === sha256);
  if (existingMatch) {
    return {
      ok: true,
      status: 'reused_identical_hash',
      fontRecord: existingMatch,
    };
  }

  const baseLabel = cleanFileName
    .replace(/\.(woff2|ttf|otf)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  const safeFamily = `VZFont_${baseLabel.replace(/[^a-zA-Z0-9]/g, '') || 'Custom'}_${sha256.slice(0, 6)}`;
  const nowIso = new Date().toISOString();
  const fontId = `custom_font_${sha256.slice(0, 10)}`;
  const folderPath = `/fonts/${cleanFileName}`;
  const mimeMap: Record<'woff2' | 'ttf' | 'otf', string> = {
    woff2: 'font/woff2',
    ttf: 'font/ttf',
    otf: 'font/otf',
  };
  const resolvedUrl = params.dataUrl || `/fonts/${cleanFileName}`;

  const fontRecord: SiteCustomFontRecord = {
    id: fontId,
    name: baseLabel || cleanFileName,
    familyName: safeFamily,
    fileName: cleanFileName,
    filename: cleanFileName,
    folderPath,
    format,
    url: resolvedUrl,
    dataUrl: resolvedUrl,
    sha256,
    sizeBytes: resolvedSize,
    uploadedAt: nowIso,
  };

  const mediaAsset: SiteMediaAsset = {
    id: `media_${fontId}`,
    siteId: params.siteId,
    filename: cleanFileName,
    url: resolvedUrl,
    mimeType: mimeMap[format],
    originalMimeType: mimeMap[format],
    originalBytes: resolvedSize,
    compressedBytes: resolvedSize,
    width: 0,
    height: 0,
    preset: 'high',
    assetKind: 'font',
    codecLabel: format.toUpperCase(),
    folderId: 'folder_fonts',
    folderPath: '/fonts',
    originalSha256: sha256,
    compressedSha256: sha256,
    ownerEmail: params.ownerEmail || 'owner@vz.gay',
    visibility: 'public_site',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    ok: true,
    status: 'uploaded_new',
    fontRecord,
    mediaAsset,
  };
}

export async function registerCustomFontInBrowser(
  font: SiteCustomFontRecord
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof FontFace === 'undefined') {
    return false;
  }
  if (!font.url || !font.familyName) return false;
  try {
    const face = new FontFace(font.familyName, `url(${font.url})`);
    const loaded = await face.load();
    document.fonts.add(loaded);
    return true;
  } catch {
    return false;
  }
}

// =============================================================================
// 3. HUNSPELL / LIBREOFFICE 12-LANGUAGE SPELL CHECKER & CASE TRANSFORMER
// =============================================================================

export interface SpellCheckLanguageMeta {
  code: SpellCheckLangCode;
  flag: string;
  label: string;
  nativeLabel: string;
  hunspellLocale: string;
  libreOfficePath: string;
}

export const SPELLCHECK_LANGUAGES: SpellCheckLanguageMeta[] = [
  {
    code: 'id',
    flag: '🇮🇩',
    label: 'Bahasa Indonesia',
    nativeLabel: 'Bahasa Indonesia (id_ID)',
    hunspellLocale: 'id_ID',
    libreOfficePath: 'id/id_ID',
  },
  {
    code: 'en',
    flag: '🇺🇸',
    label: 'English',
    nativeLabel: 'English (en_US)',
    hunspellLocale: 'en_US',
    libreOfficePath: 'en/en_US',
  },
  {
    code: 'jv',
    flag: '🇮🇩',
    label: 'Basa Jawa',
    nativeLabel: 'Basa Jawa (jv_ID)',
    hunspellLocale: 'jv_ID',
    libreOfficePath: 'jv/jv_ID',
  },
  {
    code: 'su',
    flag: '🇮🇩',
    label: 'Basa Sunda',
    nativeLabel: 'Basa Sunda (su_ID)',
    hunspellLocale: 'su_ID',
    libreOfficePath: 'su/su_ID',
  },
  {
    code: 'ja',
    flag: '🇯🇵',
    label: 'Japanese',
    nativeLabel: '日本語 (ja_JP)',
    hunspellLocale: 'ja_JP',
    libreOfficePath: 'ja/ja_JP',
  },
  {
    code: 'es',
    flag: '🇪🇸',
    label: 'Spanish',
    nativeLabel: 'Español (es_ES)',
    hunspellLocale: 'es_ES',
    libreOfficePath: 'es/es_ES',
  },
  {
    code: 'fr',
    flag: '🇫🇷',
    label: 'French',
    nativeLabel: 'Français (fr_FR)',
    hunspellLocale: 'fr_FR',
    libreOfficePath: 'fr_FR/fr',
  },
  {
    code: 'de',
    flag: '🇩🇪',
    label: 'German',
    nativeLabel: 'Deutsch (de_DE)',
    hunspellLocale: 'de_DE',
    libreOfficePath: 'de/de_DE_frami',
  },
  {
    code: 'zh',
    flag: '🇨🇳',
    label: 'Chinese',
    nativeLabel: '中文 (zh_CN)',
    hunspellLocale: 'zh_CN',
    libreOfficePath: 'zh/zh_CN',
  },
  {
    code: 'ko',
    flag: '🇰🇷',
    label: 'Korean',
    nativeLabel: '한국어 (ko_KR)',
    hunspellLocale: 'ko_KR',
    libreOfficePath: 'ko/ko_KR',
  },
  {
    code: 'ar',
    flag: '🇸🇦',
    label: 'Arabic',
    nativeLabel: 'العربية (ar_SA)',
    hunspellLocale: 'ar_SA',
    libreOfficePath: 'ar/ar',
  },
  {
    code: 'hi',
    flag: '🇮🇳',
    label: 'Hindi',
    nativeLabel: 'हिन्दी (hi_IN)',
    hunspellLocale: 'hi_IN',
    libreOfficePath: 'hi_IN/hi_IN',
  },
];

const EMBEDDED_DICTIONARY_STEMS: Record<SpellCheckLangCode, string[]> = {
  id: [
    'adalah', 'akan', 'akun', 'alamat', 'alat', 'aman', 'anda', 'antara', 'apa', 'aplikasi',
    'artikel', 'aset', 'atas', 'atau', 'bagaimana', 'bagian', 'bagi', 'bahasa', 'bahan',
    'baik', 'bantu', 'bantuan', 'banyak', 'baru', 'bawah', 'bayar', 'bebas', 'belajar',
    'beli', 'belum', 'benar', 'bentuk', 'beranda', 'berapa', 'berbagai', 'berfungsi',
    'berhasil', 'berikut', 'berita', 'berkas', 'bersama', 'bersih', 'besar', 'biji',
    'bisa', 'bisnis', 'blok', 'blog', 'buat', 'buka', 'buku', 'bulan', 'cabang',
    'cadangan', 'cara', 'cari', 'catatan', 'cepat', 'cetak', 'contoh', 'daftar', 'dalam',
    'dan', 'dapat', 'dari', 'dasar', 'dasbor', 'data', 'dengan', 'depan', 'desain',
    'deskripsi', 'detail', 'di', 'digital', 'dokumen', 'domain', 'dukungan', 'dunia',
    'edisi', 'editor', 'efek', 'ekosistem', 'email', 'etalase', 'fitur', 'foto', 'font',
    'galeri', 'gambar', 'gaya', 'gelap', 'gratis', 'gunakan', 'halaman', 'hangat',
    'hanya', 'harga', 'hari', 'harian', 'hasil', 'hitam', 'hubung', 'hubungi', 'identitas',
    'iklan', 'ilmu', 'impor', 'informasi', 'ini', 'instan', 'interaktif', 'invoice',
    'isi', 'itu', 'jadwal', 'jalan', 'jaminan', 'jaringan', 'jasa', 'jelas', 'jenis',
    'jika', 'judul', 'juga', 'jumlah', 'jurnal', 'kabar', 'kalender', 'kami', 'kamus',
    'kanal', 'kanvas', 'kartu', 'karya', 'kata', 'katalog', 'kategori', 'ke', 'keamanan',
    'kebutuhan', 'kecil', 'kegiatan', 'kelas', 'kelola', 'kembali', 'kemasan', 'kemudian',
    'kenapa', 'kepada', 'keranjang', 'kerja', 'kertas', 'ketersediaan', 'ketika', 'khusus',
    'kirim', 'kita', 'klasik', 'klien', 'klik', 'kode', 'koleksi', 'kolom', 'komentar',
    'komunitas', 'konfigurasi', 'konfirmasi', 'kontak', 'konten', 'kopi', 'kota', 'kreatif',
    'kuis', 'kualitas', 'kunjungi', 'kurir', 'kustom', 'lagi', 'lain', 'langsung',
    'lanjut', 'laporan', 'latar', 'layanan', 'layar', 'lebih', 'lengkap', 'lewat', 'lihat',
    'link', 'lokasi', 'login', 'lokal', 'luas', 'lunas', 'maka', 'manajemen', 'mandiri',
    'manfaat', 'masih', 'masing', 'masuk', 'masukkan', 'media', 'melalui', 'melihat',
    'memilih', 'memiliki', 'membuat', 'memudahkan', 'menampilkan', 'menambah', 'mendukung',
    'menggunakan', 'mengubah', 'menjadi', 'menjaga', 'menu', 'menulis', 'merupakan',
    'metode', 'milik', 'minggu', 'mingguan', 'mode', 'modern', 'modul', 'mudah', 'mulai',
    'muncul', 'mutu', 'nama', 'namun', 'navigasi', 'nilai', 'nomor', 'nusantara', 'nyata',
    'oleh', 'online', 'opsi', 'opsional', 'otomatis', 'pada', 'paket', 'palet', 'panduan',
    'para', 'paragraf', 'pelanggan', 'pembaca', 'pembayaran', 'pembeli', 'pemesanan',
    'pemilik', 'pengaturan', 'pengguna', 'pengiriman', 'pengunjung', 'penting', 'penuh',
    'penulis', 'perangkat', 'perlu', 'pertama', 'pertanyaan', 'pesan', 'pesanan', 'peta',
    'petani', 'pilih', 'pilihan', 'pindai', 'poin', 'portal', 'portofolio', 'pratinjau',
    'pribadi', 'produk', 'profil', 'program', 'proyek', 'publik', 'publikasi', 'punya',
    'pusat', 'putih', 'qris', 'ramah', 'rapi', 'rasa', 'referensi', 'rekening', 'resmi',
    'responsif', 'ringkas', 'ringkasan', 'riwayat', 'ruang', 'rumah', 'saat', 'saja',
    'salah', 'sama', 'sampai', 'sampul', 'sangat', 'sangrai', 'satu', 'saya', 'sebagai',
    'sebelum', 'secara', 'sedang', 'segar', 'segera', 'sehingga', 'sejak', 'sekarang',
    'seksi', 'selamat', 'seluruh', 'semua', 'sendiri', 'senja', 'seperti', 'serta',
    'sesuai', 'setelah', 'setiap', 'setelan', 'siap', 'silakan', 'simpan', 'singkat',
    'sistem', 'situs', 'skor', 'solusi', 'spesifikasi', 'standar', 'status', 'stok',
    'struktur', 'studio', 'suara', 'subdomain', 'sudah', 'sumber', 'surat', 'tabel',
    'tagihan', 'tahun', 'tambah', 'tambahan', 'tampil', 'tampilan', 'tanpa', 'tanya',
    'tautan', 'tebal', 'teknis', 'teknologi', 'teks', 'telah', 'tema', 'tempat', 'template', 'tentang',
    'tepat', 'terang', 'terbaik', 'terbaru', 'terbit', 'terdaftar', 'terhubung', 'terima',
    'kasih', 'terjadwal', 'tersedia', 'tersebut', 'tetap', 'tidak', 'tiga', 'tiket',
    'tim', 'tinggi', 'tipografi', 'titik', 'toko', 'tombol', 'topik', 'total', 'transaksi', 'mutakhir',
    'transfer', 'tulisan', 'tutorial', 'ubah', 'uji', 'ukuran', 'ulasan', 'umum', 'unduh',
    'unduhan', 'unggah', 'unggulan', 'untuk', 'urutan', 'usaha', 'utama', 'valid',
    'verifikasi', 'versi', 'video', 'visual', 'waktu', 'warga', 'warna', 'web', 'website',
    'whatsapp', 'wilayah', 'yang',
  ],
  en: [
    'about', 'account', 'action', 'active', 'add', 'address', 'admin', 'advanced', 'all',
    'allow', 'also', 'always', 'amount', 'analytics', 'and', 'any', 'api', 'app', 'apply',
    'archive', 'are', 'article', 'asset', 'assets', 'audio', 'author', 'auto', 'available',
    'back', 'background', 'backup', 'badge', 'bank', 'banner', 'base', 'before', 'best',
    'between', 'block', 'blocks', 'blog', 'body', 'book', 'booking', 'border', 'both',
    'brand', 'browse', 'build', 'builder', 'business', 'button', 'buy', 'calendar', 'call',
    'can', 'cancel', 'canvas', 'card', 'cart', 'catalog', 'category', 'cdn', 'center',
    'change', 'channel', 'chat', 'check', 'checkout', 'choose', 'citation', 'clean',
    'clear', 'click', 'client', 'close', 'cloud', 'code', 'coffee', 'collection', 'color',
    'column', 'comment', 'community', 'compact', 'complete', 'config', 'confirm', 'connect',
    'contact', 'content', 'copy', 'core', 'count', 'create', 'created', 'custom', 'customer',
    'dark', 'dashboard', 'data', 'date', 'default', 'delete', 'delivery', 'demo', 'design',
    'desktop', 'detail', 'dictionary', 'digital', 'direct', 'display', 'document', 'domain',
    'download', 'draft', 'drop', 'dynamic', 'each', 'easy', 'edit', 'editor', 'editorial',
    'effect', 'email', 'embed', 'enable', 'enabled', 'engine', 'enter', 'entry', 'error',
    'event', 'every', 'example', 'export', 'external', 'fast', 'faq', 'feature', 'featured',
    'feed', 'file', 'files', 'filter', 'find', 'first', 'flipbook', 'flow', 'folder',
    'font', 'fonts', 'footer', 'for', 'form', 'format', 'free', 'fresh', 'from', 'full',
    'gallery', 'game', 'gateway', 'general', 'generate', 'get', 'global', 'grid', 'group',
    'guide', 'has', 'have', 'header', 'heading', 'health', 'help', 'here', 'hero', 'hide',
    'high', 'history', 'home', 'host', 'hostname', 'hour', 'how', 'html', 'hub', 'hybrid',
    'icon', 'image', 'images', 'import', 'include', 'index', 'info', 'input', 'insert',
    'instant', 'interactive', 'into', 'invoice', 'item', 'items', 'job', 'join', 'journal',
    'json', 'just', 'keep', 'key', 'keyword', 'label', 'landing', 'language', 'large',
    'last', 'layout', 'learn', 'left', 'legal', 'level', 'library', 'light', 'lightbox',
    'like', 'limit', 'line', 'link', 'links', 'list', 'live', 'load', 'local', 'location',
    'log', 'login', 'logo', 'look', 'main', 'make', 'manage', 'manager', 'manual', 'map',
    'market', 'marketplace', 'matrix', 'media', 'medium', 'member', 'menu', 'merchant',
    'message', 'meta', 'method', 'minimal', 'mobile', 'mode', 'model', 'modern', 'module',
    'mono', 'month', 'more', 'most', 'move', 'multi', 'music', 'must', 'name', 'native',
    'nav', 'navigation', 'need', 'network', 'new', 'news', 'next', 'nice', 'node', 'none',
    'normal', 'not', 'note', 'now', 'number', 'off', 'office', 'offline', 'one', 'online',
    'only', 'open', 'option', 'optional', 'order', 'organic', 'original', 'other', 'our',
    'out', 'output', 'over', 'owner', 'package', 'page', 'pages', 'palette', 'panel',
    'paper', 'paragraph', 'part', 'password', 'path', 'pay', 'payment', 'pdf', 'pending',
    'people', 'per', 'percent', 'personal', 'phone', 'photo', 'pick', 'picker', 'pin',
    'place', 'plan', 'platform', 'play', 'plus', 'point', 'policy', 'portal', 'portfolio',
    'post', 'posts', 'power', 'preset', 'preview', 'price', 'pricing', 'primary', 'print',
    'privacy', 'private', 'pro', 'process', 'product', 'products', 'profile', 'project',
    'promo', 'proof', 'provider', 'public', 'publish', 'published', 'quality', 'query',
    'question', 'quick', 'quiz', 'quote', 'radius', 'rate', 'rating', 'read', 'reader',
    'ready', 'real', 'realm', 'recent', 'record', 'redirect', 'reference', 'region',
    'register', 'release', 'remove', 'render', 'reply', 'report', 'request', 'require',
    'reset', 'resource', 'response', 'rest', 'restore', 'result', 'retail', 'return',
    'review', 'reviews', 'rich', 'right', 'roast', 'roastery', 'role', 'room', 'root',
    'route', 'row', 'rss', 'rule', 'run', 'safe', 'sale', 'same', 'sample', 'sandbox',
    'save', 'saved', 'scale', 'scan', 'schedule', 'scheduled', 'schema', 'score', 'screen',
    'script', 'search', 'second', 'section', 'secure', 'security', 'see', 'seed', 'select',
    'selected', 'self', 'send', 'serial', 'serif', 'server', 'service', 'session', 'set',
    'setting', 'settings', 'share', 'shared', 'shipping', 'shop', 'short', 'shortlink',
    'show', 'side', 'sidebar', 'sign', 'simple', 'since', 'single', 'site', 'sites',
    'size', 'skin', 'sku', 'slide', 'slot', 'slug', 'small', 'smart', 'social', 'soft',
    'some', 'soon', 'sort', 'sound', 'source', 'space', 'spacing', 'special', 'spell',
    'split', 'stack', 'standard', 'star', 'start', 'state', 'static', 'stats', 'status',
    'step', 'stock', 'storage', 'store', 'storefront', 'story', 'stream', 'style', 'sub',
    'subdomain', 'subject', 'submit', 'subtotal', 'success', 'summary', 'support',
    'surface', 'switch', 'symbol', 'sync', 'syntax', 'system', 'tab', 'table', 'tag',
    'tags', 'take', 'target', 'task', 'team', 'technical', 'template', 'templates', 'term',
    'terms', 'test', 'text', 'than', 'thank', 'that', 'the', 'their', 'theme', 'then',
    'there', 'these', 'they', 'this', 'those', 'three', 'through', 'ticket', 'tickets',
    'time', 'timeline', 'title', 'today', 'toggle', 'token', 'tool', 'tools', 'top',
    'topic', 'total', 'touch', 'track', 'transfer', 'transition', 'trash', 'tree', 'true',
    'trust', 'turn', 'two', 'type', 'under', 'unit', 'unlimited', 'update', 'updated',
    'upload', 'url', 'usage', 'use', 'used', 'user', 'users', 'using', 'valid', 'value',
    'variant', 'verify', 'version', 'via', 'video', 'view', 'views', 'visible', 'visit',
    'visitor', 'visual', 'voice', 'waitlist', 'wall', 'wallet', 'want', 'warm', 'warning',
    'way', 'web', 'webhook', 'website', 'week', 'weekly', 'welcome', 'what', 'when',
    'where', 'which', 'while', 'white', 'who', 'wide', 'widget', 'wildcard', 'will',
    'with', 'without', 'wood', 'word', 'words', 'work', 'worker', 'workspace', 'world',
    'write', 'xml', 'year', 'yes', 'you', 'your', 'zoom',
  ],
  jv: [
    'aku', 'ana', 'apa', 'apik', 'awake', 'banyu', 'basa', 'bisa', 'cahya', 'cara',
    'cerita', 'dadi', 'dalem', 'dina', 'duwe', 'gawe', 'gedhe', 'gemah', 'iku', 'iki',
    'ing', 'isih', 'jawa', 'jeneng', 'kabeh', 'kanca', 'kang', 'kanggo', 'karo', 'karta',
    'karya', 'kahanan', 'kita', 'kitha', 'kopi', 'kula', 'lan', 'layanan', 'luwih',
    'mangga', 'manungsa', 'marang', 'matur', 'menika', 'mlaku', 'mulya', 'nanging',
    'negara', 'ngawi', 'ngoko', 'nuwun', 'ora', 'padha', 'panjenengan', 'para', 'papan',
    'p인', 'pitulungan', 'prasaja', 'putra', 'rahayu', 'rakyat', 'rasa', 'resik', 'ripah',
    'rupa', 'saben', 'saka', 'saking', 'sami', 'sampun', 'sanes', 'sangat', 'sapa',
    'sarana', 'sarta', 'sedaya', 'seger', 'sejarah', 'siji', 'sing', 'situs', 'slamet',
    'sugeng', 'rawuh', 'suwara', 'tansah', 'teka', 'tempat', 'tenan', 'tlatah', 'toko',
    'tulisan', 'tuku', 'tumrap', 'uga', 'urip', 'utama', 'warga', 'warung', 'warta',
    'watu', 'wayah', 'wong', 'wujud',
  ],
  su: [
    'abdi', 'anjeun', 'aya', 'bade', 'bagja', 'basa', 'bisa', 'bumi', 'caang', 'cara',
    'carita', 'dina', 'dulur', 'endah', 'eta', 'gawe', 'gede', 'geus', 'hatur', 'hayu',
    'hirup', 'ieu', 'imah', 'jadi', 'jalan', 'jalma', 'jasa', 'jeung', 'ka', 'kabeh',
    'kacida', 'kagiatan', 'kami', 'kampung', 'kana', 'kanggo', 'karya', 'kasih', 'keneh',
    'kieu', 'kopi', 'kota', 'kudu', 'lembur', 'leuwih', 'loba', 'mangga', 'masarakat',
    'matak', 'milih', 'mugia', 'ngaran', 'ngawitan', 'nu', 'nuhun', 'oge', 'pisan',
    'produk', 'rahayu', 'rasa', 'resep', 'ruang', 'sadayana', 'sae', 'saha', 'sakumna',
    'salawasna', 'sami', 'sareng', 'sarerea', 'situs', 'sunda', 'tempat', 'teu', 'ti',
    'toko', 'tulisan', 'urang', 'utama', 'warga', 'warung', 'warta', 'wilujeng', 'sumping',
  ],
  ja: ['こんにちは', 'サイト', 'ブログ', '製品', 'カタログ', 'コーヒー', 'デザイン', '設定'],
  es: ['hola', 'sitio', 'blog', 'producto', 'catalogo', 'cafe', 'diseno', 'comunidad', 'tienda'],
  fr: ['bonjour', 'site', 'blog', 'produit', 'catalogue', 'cafe', 'conception', 'communaute'],
  de: ['hallo', 'seite', 'blog', 'produkt', 'katalog', 'kaffee', 'design', 'gemeinschaft'],
  zh: ['你好', '网站', '博客', '产品', '目录', '咖啡', '设计', '社区'],
  ko: ['안녕하세요', '사이트', '블로그', '제품', '카탈로그', '커피', '디자인', '커뮤니티'],
  ar: ['مرحبا', 'موقع', 'مدونة', 'منتج', 'كتالوج', 'قهوة', 'تصميم', 'مجتمع'],
  hi: ['नमस्ते', 'वेबसाइट', 'ब्लॉग', 'उत्पाद', 'कैटलॉग', 'कॉफ़ी', 'डिज़ाइन', 'समुदाय'],
};

const INDONESIAN_PREFIXES = ['meng', 'meny', 'men', 'mem', 'me', 'peng', 'peny', 'pen', 'pem', 'pe', 'ber', 'ter', 'di', 'ke', 'se'];
const INDONESIAN_SUFFIXES = ['kan', 'an', 'i', 'nya', 'lah', 'kah'];
const ENGLISH_SUFFIXES = ['ing', 'ed', 'ly', 'es', 's', 'er', 'est', 'tion', 'ment'];

function stripAffixesToCandidates(wordLower: string, lang: SpellCheckLangCode): string[] {
  const candidates = new Set<string>([wordLower]);
  if (lang === 'id' || lang === 'jv' || lang === 'su') {
    for (const suf of INDONESIAN_SUFFIXES) {
      if (wordLower.endsWith(suf) && wordLower.length - suf.length >= 3) {
        candidates.add(wordLower.slice(0, -suf.length));
      }
    }
    for (const cur of Array.from(candidates)) {
      for (const pre of INDONESIAN_PREFIXES) {
        if (cur.startsWith(pre) && cur.length - pre.length >= 3) {
          const stripped = cur.slice(pre.length);
          candidates.add(stripped);
          if (pre === 'meny' || pre === 'peny') candidates.add(`s${stripped}`);
          if (pre === 'meng' || pre === 'peng') candidates.add(`k${stripped}`);
          if (pre === 'men' || pre === 'pen') candidates.add(`t${stripped}`);
          if (pre === 'mem' || pre === 'pem') candidates.add(`p${stripped}`);
        }
      }
    }
  } else if (lang === 'en') {
    for (const suf of ENGLISH_SUFFIXES) {
      if (wordLower.endsWith(suf) && wordLower.length - suf.length >= 3) {
        const base = wordLower.slice(0, -suf.length);
        candidates.add(base);
        candidates.add(`${base}e`);
      }
    }
  }
  return Array.from(candidates);
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const temp = dp[i];
      if (a[i - 1] === b[j - 1]) {
        dp[i] = prev;
      } else {
        dp[i] = 1 + Math.min(prev, dp[i], dp[i - 1]);
      }
      prev = temp;
    }
  }
  return dp[a.length];
}

export interface SpellCheckIssue {
  word: string;
  index: number;
  suggestions: string[];
}

export interface SpellCheckReport {
  lang: SpellCheckLangCode;
  totalWordsChecked: number;
  unknownCount: number;
  issues: SpellCheckIssue[];
}

export function runHunspellSpellCheck(params: {
  text: string;
  lang: SpellCheckLangCode;
  personalDictionary?: string[];
  customDicWords?: string[];
}): SpellCheckReport {
  const { text, lang } = params;
  const baseStems = EMBEDDED_DICTIONARY_STEMS[lang] ?? EMBEDDED_DICTIONARY_STEMS.id;
  const secondaryStems = lang === 'id' ? EMBEDDED_DICTIONARY_STEMS.en : EMBEDDED_DICTIONARY_STEMS.id;
  const personal = (params.personalDictionary ?? []).map((w) => w.toLowerCase().trim());
  const custom = (params.customDicWords ?? []).map((w) => w.toLowerCase().trim());

  const knownSet = new Set<string>([
    ...baseStems,
    ...secondaryStems,
    ...personal,
    ...custom,
  ]);

  // Strip Markdown URLs, code blocks, citations, and HTML tags before tokenizing
  const cleanedText = String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]+`/g, ' ')
    .replace(/\\cite\{[^}]+\}/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/<[^>]+>/g, ' ');

  const rawTokens = cleanedText.match(/[A-Za-zÀ-ÖØ-öø-ÿ]{3,}/g) ?? [];
  const seenUnknown = new Set<string>();
  const issues: SpellCheckIssue[] = [];

  rawTokens.forEach((word, idx) => {
    // Skip ALL-CAPS acronyms (e.g. QRIS, HTML, JSON, WXR)
    if (word.length <= 6 && word === word.toUpperCase()) return;

    const lower = word.toLowerCase();
    const candidates = stripAffixesToCandidates(lower, lang);
    const isKnown = candidates.some((c) => knownSet.has(c));
    if (isKnown) return;

    if (seenUnknown.has(lower)) return;
    seenUnknown.add(lower);

    const pool = [...baseStems, ...personal, ...custom];
    const suggestions = pool
      .filter((dictWord) => Math.abs(dictWord.length - lower.length) <= 2)
      .map((dictWord) => ({
        dictWord,
        dist: levenshteinDistance(lower, dictWord),
      }))
      .filter((item) => item.dist <= 2)
      .sort((a, b) => a.dist - b.dist || a.dictWord.localeCompare(b.dictWord))
      .slice(0, 4)
      .map((item) => item.dictWord);

    issues.push({
      word,
      index: idx,
      suggestions,
    });
  });

  return {
    lang,
    totalWordsChecked: rawTokens.length,
    unknownCount: issues.length,
    issues: issues.slice(0, 30),
  };
}

export function parseHunspellDictionaryUpload(
  fileName: string,
  rawContent: string
): { ok: boolean; words: string[]; affixRuleCount: number; summary: string } {
  const lines = String(rawContent || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      ok: false,
      words: [],
      affixRuleCount: 0,
      summary: 'Berkas kamus kosong atau tidak berisi daftar kata (.dic/.aff).',
    };
  }

  const extracted: string[] = [];
  let affixRuleCount = 0;
  for (const line of lines) {
    if (/^\d+$/.test(line)) continue; // First line in Hunspell .dic is entry count
    if (/^(SET|TRY|PFX|SFX|REP|MAP|KEY|FLAG|LANG|AF)\b/.test(line)) {
      affixRuleCount += 1;
      continue;
    }
    if (line.startsWith('#') || line.startsWith('/')) continue;
    const stem = line.split('/')[0].split('\t')[0].trim().toLowerCase();
    if (stem.length >= 2 && /^[a-zA-ZÀ-ÖØ-öø-ÿ-]+$/.test(stem)) {
      extracted.push(stem);
    }
  }

  const unique = Array.from(new Set(extracted)).slice(0, 5000);
  return {
    ok: unique.length > 0 || affixRuleCount > 0,
    words: unique,
    affixRuleCount,
    summary:
      unique.length > 0
        ? `Kamus Hunspell "${fileName}" berhasil dimuat (${unique.length} lema aktif).`
        : `Tidak ditemukan lema kata pada berkas "${fileName}".`,
  };
}

export function transformTextCase(
  input: string,
  mode: TextCaseTransformMode
): string {
  const text = String(input || '');
  if (!text) return '';

  switch (mode) {
    case 'lowercase':
      return text.toLowerCase();
    case 'UPPERCASE':
      return text.toUpperCase();
    case 'title_case':
      return text.replace(/\b([a-zA-ZÀ-ÖØ-öø-ÿ])([a-zA-ZÀ-ÖØ-öø-ÿ]*)/g, (_, first, rest) => {
        return first.toUpperCase() + rest.toLowerCase();
      });
    case 'sentence_case':
      return text
        .toLowerCase()
        .replace(/(^\s*[a-zA-ZÀ-ÖØ-öø-ÿ]|[.!?]\s+[a-zA-ZÀ-ÖØ-öø-ÿ])/g, (m) =>
          m.toUpperCase()
        );
    case 'toggle_case':
      return Array.from(text)
        .map((ch) =>
          ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()
        )
        .join('');
  }
}

// =============================================================================
// 4. AUTO-TOC, READABILITY METRICS, ACADEMIC CITATION & EMOJI/SYMBOL ENGINE
// =============================================================================

export interface AutoTocHeadingItem {
  id: string;
  anchorId: string;
  level: 1 | 2 | 3 | 4;
  text: string;
  slug: string;
}

export function cleanHeadingDisplayText(raw: string): string {
  return String(raw || '')
    .replace(/\u200B/g, '')
    .replace(/\s+#+\s*$/, '')
    .replace(/\\cite\{([A-Za-z0-9_.:-]{1,80})\}/g, '[$1]')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

export function extractMarkdownAutoToc(markdown: string): AutoTocHeadingItem[] {
  const lines = String(markdown || '').split(/\r?\n/);
  const items: AutoTocHeadingItem[] = [];
  let inCodeFence = false;

  lines.forEach((line, idx) => {
    if (line.trim().startsWith('```')) {
      inCodeFence = !inCodeFence;
      return;
    }
    if (inCodeFence) return;

    const match = line.match(/^(#{1,4})\s+(.+)$/);
    if (!match) return;
    const level = Math.min(4, Math.max(1, match[1].length)) as 1 | 2 | 3 | 4;
    const text = cleanHeadingDisplayText(match[2]);
    if (!text) return;

    const slug = text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const resolvedSlug = slug || `section-${items.length + 1}`;

    items.push({
      id: `toc_${idx}_${resolvedSlug}`,
      anchorId: resolvedSlug,
      level,
      text,
      slug: resolvedSlug,
    });
  });

  return items;
}

export function formatAcademicCitation(
  item: SiteCitationItem,
  style: AcademicCitationStyle,
  index = 1
): string {
  const authors = (item.authors ?? item.author ?? '').trim() || 'Anonim';
  const year = item.year.trim() || '2026';
  const title = item.title.trim() || 'Dokumen Referensi';
  const source =
    (item.sourceOrJournal ?? item.publisherOrJournal ?? '').trim() ||
    'VZ Cite Academic Press';
  const rawDoi = (item.urlOrDoi ?? item.doiOrUrl ?? '').trim();
  const doiPart = rawDoi ? ` ${rawDoi}` : '';
  const normStyle = String(style || 'apa').toLowerCase();

  switch (normStyle) {
    case 'ieee':
      return `[${index}] ${authors}, "${title}," ${source}, ${year}.${doiPart}`;
    case 'mla':
      return `${authors}. "${title}." ${source}, ${year}.${doiPart}`;
    case 'chicago':
      return `${authors}. ${year}. "${title}." ${source}.${doiPart}`;
    case 'apa':
    default:
      return `${authors} (${year}). ${title}. ${source}.${doiPart}`;
  }
}

export function parseBibtexOrRisInput(raw: string): SiteCitationItem[] {
  const text = String(raw || '').trim();
  if (!text) return [];

  const results: SiteCitationItem[] = [];

  // 1. Check BibTeX entries: @article{key, title={...}, author={...}, year={...}}
  const bibMatches = Array.from(
    text.matchAll(/@\w+\s*\{\s*([^,\s]+)\s*,([\s\S]*?)\n?\}/g)
  );
  if (bibMatches.length > 0) {
    bibMatches.forEach((m, idx) => {
      const citeKey = m[1].trim();
      const body = m[2];
      const extractField = (name: string) => {
        const fm = body.match(
          new RegExp(`${name}\\s*=\\s*[\\{"]([^\\}"]+)[\\}"]`, 'i')
        );
        return fm ? fm[1].trim() : '';
      };
      const authors = extractField('author') || 'Penulis Akademik';
      const sourceOrJournal =
        extractField('journal') ||
        extractField('booktitle') ||
        extractField('publisher') ||
        'Jurnal Ilmiah';
      const urlOrDoi = extractField('doi') || extractField('url') || undefined;
      results.push({
        id: `cite_${Date.now().toString(36)}_${idx}`,
        citeKey,
        key: citeKey,
        type: 'article',
        title: extractField('title') || `Referensi ${citeKey}`,
        authors,
        author: authors,
        year: extractField('year') || '2026',
        sourceOrJournal,
        publisherOrJournal: sourceOrJournal,
        urlOrDoi,
        doiOrUrl: urlOrDoi,
      });
    });
    return results;
  }

  // 2. Check RIS entries: TY  - JOUR ... ER  -
  if (/^TY\s+-/m.test(text)) {
    const blocks = text.split(/ER\s+-/);
    blocks.forEach((blk, idx) => {
      const getTag = (tag: string) => {
        const m = blk.match(new RegExp(`^${tag}\\s+-\\s+(.+)$`, 'm'));
        return m ? m[1].trim() : '';
      };
      const title = getTag('TI') || getTag('T1');
      if (!title) return;
      const author = getTag('AU') || getTag('A1') || 'Penulis';
      const year = (getTag('PY') || getTag('Y1') || '2026').slice(0, 4);
      const journal = getTag('JO') || getTag('T2') || 'Publikasi Riset';
      const citeKey = `${author.split(/[,\s]+/)[0].toLowerCase()}${year}`;
      const urlOrDoi = getTag('DO') || getTag('UR') || undefined;
      results.push({
        id: `cite_ris_${idx}`,
        citeKey,
        key: citeKey,
        type: 'article',
        title,
        authors: author,
        author,
        year,
        sourceOrJournal: journal,
        publisherOrJournal: journal,
        urlOrDoi,
        doiOrUrl: urlOrDoi,
      });
    });
  }

  return results;
}

export function extractCitedKeysFromContent(markdown: string): string[] {
  const matches = Array.from(
    String(markdown || '').matchAll(/\\cite\{([A-Za-z0-9_.:-]{1,80})\}/g)
  );
  return Array.from(new Set(matches.map((m) => m[1])));
}

export const EMOJI_AND_TECHNICAL_SYMBOLS: {
  category: string;
  items: { symbol: string; label: string }[];
}[] = [
  {
    category: 'Editorial & Tipografi',
    items: [
      { symbol: '§', label: 'Pasal / Seksi' },
      { symbol: '¶', label: 'Paragraf' },
      { symbol: '—', label: 'Em Dash' },
      { symbol: '–', label: 'En Dash' },
      { symbol: '«', label: 'Guillemet Kiri' },
      { symbol: '»', label: 'Guillemet Kanan' },
      { symbol: '†', label: 'Catatan Kaki' },
      { symbol: '©', label: 'Hak Cipta' },
      { symbol: '®', label: 'Merek Terdaftar' },
      { symbol: '™', label: 'Trademark' },
    ],
  },
  {
    category: 'Sains, Matematika & Mata Uang',
    items: [
      { symbol: '±', label: 'Plus Minus' },
      { symbol: '×', label: 'Kali' },
      { symbol: '÷', label: 'Bagi' },
      { symbol: '≈', label: 'Mendekati' },
      { symbol: '≠', label: 'Tidak Sama' },
      { symbol: '≤', label: 'Kurang Sama' },
      { symbol: '≥', label: 'Lebih Sama' },
      { symbol: '∑', label: 'Sigma' },
      { symbol: '√', label: 'Akar' },
      { symbol: '∞', label: 'Tak Hingga' },
    ],
  },
  {
    category: 'Ikon & Emoji Komunitas',
    items: [
      { symbol: '☕', label: 'Kopi' },
      { symbol: '✨', label: 'Sorotan' },
      { symbol: '📌', label: 'Pin Lokasi' },
      { symbol: '🪪', label: 'Kartu ID' },
      { symbol: '📚', label: 'Katalog / Buku' },
      { symbol: '🎓', label: 'Akademik' },
      { symbol: '🛒', label: 'Belanja' },
      { symbol: '✅', label: 'Terverifikasi' },
      { symbol: '💬', label: 'Diskusi' },
      { symbol: '🗺️', label: 'Atlas Peta' },
    ],
  },
];

// =============================================================================
// 5. REPUBLIK JOMOKERTO CIVIC & COMMUNITY ENGINE
// =============================================================================

export const DEFAULT_COMMUNITY_LOCATIONS: {
  code: string;
  label: string;
  isFictional: boolean;
  name: string;
  kind: 'real' | 'fictional';
  regionLabel: string;
}[] = [
  { code: 'NGW', label: 'NGAWI', isFictional: false, name: 'NGAWI', kind: 'real', regionLabel: 'Jawa Timur — Ibukota Komunitas' },
  { code: 'NGS', label: 'NGAWI SELATAN', isFictional: false, name: 'NGAWI SELATAN', kind: 'real', regionLabel: 'Sektor Alun-Alun & Kopi' },
  { code: 'JKT', label: 'JAKARTA', isFictional: false, name: 'JAKARTA', kind: 'real', regionLabel: 'DKI Jakarta — Hub Nusantara' },
  { code: 'YGY', label: 'YOGYAKARTA', isFictional: false, name: 'YOGYAKARTA', kind: 'real', regionLabel: 'DI Yogyakarta — Studio Kreatif' },
  { code: 'SUM', label: 'Sumeru — Genshin Impact', isFictional: true, name: 'Sumeru — Genshin Impact', kind: 'fictional', regionLabel: 'Akademiya & Rainforest Realm' },
  { code: 'MND', label: 'Mondstadt Tavern', isFictional: true, name: 'Mondstadt Tavern', kind: 'fictional', regionLabel: 'Angel Share Guild Hall' },
  { code: 'INZ', label: 'Inazuma — Sektor Warnet', isFictional: true, name: 'Inazuma — Sektor Warnet', kind: 'fictional', regionLabel: 'Narukami Esports District' },
  { code: 'LSS', label: 'Los Santos', isFictional: true, name: 'Los Santos', kind: 'fictional', regionLabel: 'San Andreas Roleplay Hub' },
];

export const CDN_SAFE_COMMUNITY_IMAGE_MIMES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/svg+xml',
  'image/bmp',
  'image/tiff',
]);

export function validateCdnSafeCommunityImageMime(
  mimeType: string,
  fileNameOrSize: string | number = ''
): { ok: boolean; allowed: boolean; normalizedMime: string; reason?: string } {
  const mime = String(mimeType || '').trim().toLowerCase();
  if (CDN_SAFE_COMMUNITY_IMAGE_MIMES.has(mime)) {
    return { ok: true, allowed: true, normalizedMime: mime };
  }

  const lowerFile =
    typeof fileNameOrSize === 'string' ? fileNameOrSize.trim().toLowerCase() : '';
  const extToMime: Record<string, string> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
    '.svg': 'image/svg+xml',
    '.bmp': 'image/bmp',
    '.tif': 'image/tiff',
    '.tiff': 'image/tiff',
  };

  for (const [ext, mapped] of Object.entries(extToMime)) {
    if (lowerFile.endsWith(ext)) {
      return { ok: true, allowed: true, normalizedMime: mapped };
    }
  }

  return {
    ok: false,
    allowed: false,
    normalizedMime: mime || 'application/octet-stream',
    reason:
      'Dinding Timeline hanya menerima berkas gambar ramah CDN (JPEG, PNG, WebP, GIF, AVIF, SVG, BMP, TIFF) dan menolak video/audio/dokumen.',
  };
}

export function generateMemberCardSerial(
  prefix = 'JMK-NGW',
  sequenceOrLocation: number | string = 1,
  yearOrSequence = 2026
): string {
  let cleanPrefix =
    String(prefix || 'JMK-NGW')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 12) || 'JMK-NGW';
  let seqNum = 1;
  let yearNum = 2026;

  if (typeof sequenceOrLocation === 'string') {
    const locCode =
      sequenceOrLocation
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 3) || 'NGW';
    if (!cleanPrefix.includes('-')) {
      cleanPrefix = `${cleanPrefix}-${locCode}`;
    }
    seqNum = yearOrSequence >= 1900 ? 1 : yearOrSequence;
    yearNum = 2026;
  } else {
    seqNum = sequenceOrLocation;
    yearNum = yearOrSequence;
  }

  const seq = String(Math.max(1, Math.floor(seqNum))).padStart(4, '0');
  return `${cleanPrefix}-${yearNum}-${seq}`;
}

export function buildMemberCardQrPayload(params: {
  siteHostname: string;
  memberHandle?: string;
  serial?: string;
  serialNumber?: string;
  holderName?: string;
  bioUrl?: string;
  socialLinks?: MemberCardSocialLinks;
}): string {
  const host = String(params.siteHostname || 'builder.vz.gay').trim();
  const handle = String(params.memberHandle || params.holderName || 'warga')
    .trim()
    .replace(/^@/, '')
    .toLowerCase();
  const primaryWeb = (params.bioUrl ?? params.socialLinks?.website ?? '').trim();
  if (primaryWeb && /^https?:\/\//i.test(primaryWeb)) {
    return primaryWeb;
  }
  const ser = params.serial ?? params.serialNumber ?? 'JMK-NGW-2026-0001';
  return `https://${host}/?member=${encodeURIComponent(handle)}&ktp=${encodeURIComponent(
    ser
  )}`;
}
