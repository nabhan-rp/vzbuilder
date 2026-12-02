/**
 * Pure TypeScript PKZIP 2.0 encoder & decoder compatible with:
 * - Modern Browsers (Chrome, Safari, Firefox, Edge)
 * - Node.js 20+
 * - Cloudflare Workers / OpenNext edge runtime
 *
 * Supports STORE (0) and DEFLATE-RAW (8) via Web CompressionStream/DecompressionStream,
 * with strict Zip-Slip path validation and Zip-Bomb extraction budget protection.
 */

export interface ZipEntryInput {
  path: string;
  content: string | Uint8Array;
  mtime?: Date;
}

export interface ZipExtractedFile {
  path: string;
  bytes: Uint8Array;
  text: string;
  byteSize: number;
}

export interface ZipExtractLimits {
  maxFiles?: number;
  maxFileBytes?: number;
  maxTotalBytes?: number;
}

const DEFAULT_MAX_FILES = 250;
const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB per file
const DEFAULT_MAX_TOTAL_BYTES = 15 * 1024 * 1024; // 15 MB total uncompressed

// Precompute standard IEEE 802.3 CRC-32 lookup table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

async function deflateRawIfBeneficial(
  data: Uint8Array
): Promise<{ method: 0 | 8; payload: Uint8Array }> {
  if (data.byteLength < 96 || typeof CompressionStream === 'undefined') {
    return { method: 0, payload: data };
  }
  try {
    const cs = new CompressionStream('deflate-raw');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    void writer.write(copy).then(() => writer.close());
    const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
    if (compressed.byteLength > 0 && compressed.byteLength < data.byteLength) {
      return { method: 8, payload: compressed };
    }
    return { method: 0, payload: data };
  } catch {
    return { method: 0, payload: data };
  }
}

async function inflateRawWithLimit(
  compressed: Uint8Array,
  maxBytes: number
): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser/runtime tidak mendukung dekompresi DEFLATE-RAW.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const writePromise = writer.write(copy).then(() => writer.close());

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        throw new Error(
          `Ukuran berkas hasil ekstrak melebihi batas keamanan (${Math.round(maxBytes / 1024)} KB).`
        );
      }
      chunks.push(value);
    }
  }
  await writePromise.catch(() => {});

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Sanitizes an archive member path to prevent Zip-Slip / path traversal.
 * Returns null if the path is unsafe or represents a directory/macOS metadata file.
 */
export function sanitizeArchiveEntryPath(rawPath: string): string | null {
  const normalized = rawPath.replace(/\\/g, '/').trim();
  if (!normalized || normalized.endsWith('/')) return null;
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;
  if (normalized.includes('\0')) return null;

  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  for (const seg of segments) {
    if (seg === '.' || seg === '..' || seg.includes('..')) {
      return null;
    }
    if (seg === '__MACOSX' || seg === '.DS_Store') {
      return null;
    }
  }

  return segments.join('/');
}

/**
 * Encodes an array of entries into a valid standard .zip binary archive (Uint8Array).
 */
export async function createZipArchive(entries: readonly ZipEntryInput[]): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const now = new Date();

  interface PreparedEntry {
    nameBytes: Uint8Array;
    rawLen: number;
    crc: number;
    method: 0 | 8;
    payload: Uint8Array;
    dosTime: number;
    dosDate: number;
    localOffset: number;
  }

  const prepared: PreparedEntry[] = [];
  const seenPaths = new Set<string>();
  let localTotalSize = 0;

  for (const entry of entries) {
    const safePath = sanitizeArchiveEntryPath(entry.path);
    if (!safePath || seenPaths.has(safePath)) continue;
    seenPaths.add(safePath);

    const rawBytes =
      typeof entry.content === 'string' ? encoder.encode(entry.content) : entry.content;
    const nameBytes = encoder.encode(safePath);
    const crc = computeCrc32(rawBytes);
    const { method, payload } = await deflateRawIfBeneficial(rawBytes);
    const { dosTime, dosDate } = encodeDosTimeDate(entry.mtime ?? now);

    prepared.push({
      nameBytes,
      rawLen: rawBytes.byteLength,
      crc,
      method,
      payload,
      dosTime,
      dosDate,
      localOffset: localTotalSize,
    });

    localTotalSize += 30 + nameBytes.byteLength + payload.byteLength;
  }

  let centralDirSize = 0;
  for (const item of prepared) {
    centralDirSize += 46 + item.nameBytes.byteLength;
  }

  const totalSize = localTotalSize + centralDirSize + 22;
  const output = new Uint8Array(totalSize);
  const view = new DataView(output.buffer);

  let cursor = 0;
  // 1. Local File Headers + Data
  for (const item of prepared) {
    view.setUint32(cursor, 0x04034b50, true); // Local file header signature
    view.setUint16(cursor + 4, 20, true); // Version needed to extract (2.0)
    view.setUint16(cursor + 6, 0x0800, true); // UTF-8 filename flag
    view.setUint16(cursor + 8, item.method, true);
    view.setUint16(cursor + 10, item.dosTime, true);
    view.setUint16(cursor + 12, item.dosDate, true);
    view.setUint32(cursor + 14, item.crc, true);
    view.setUint32(cursor + 18, item.payload.byteLength, true);
    view.setUint32(cursor + 22, item.rawLen, true);
    view.setUint16(cursor + 26, item.nameBytes.byteLength, true);
    view.setUint16(cursor + 28, 0, true); // Extra field length
    output.set(item.nameBytes, cursor + 30);
    output.set(item.payload, cursor + 30 + item.nameBytes.byteLength);
    cursor += 30 + item.nameBytes.byteLength + item.payload.byteLength;
  }

  // 2. Central Directory File Headers
  const centralDirOffset = cursor;
  for (const item of prepared) {
    view.setUint32(cursor, 0x02014b50, true); // Central directory signature
    view.setUint16(cursor + 4, 20, true); // Version made by
    view.setUint16(cursor + 6, 20, true); // Version needed
    view.setUint16(cursor + 8, 0x0800, true); // UTF-8 flag
    view.setUint16(cursor + 10, item.method, true);
    view.setUint16(cursor + 12, item.dosTime, true);
    view.setUint16(cursor + 14, item.dosDate, true);
    view.setUint32(cursor + 16, item.crc, true);
    view.setUint32(cursor + 20, item.payload.byteLength, true);
    view.setUint32(cursor + 24, item.rawLen, true);
    view.setUint16(cursor + 28, item.nameBytes.byteLength, true);
    view.setUint16(cursor + 30, 0, true); // Extra length
    view.setUint16(cursor + 32, 0, true); // Comment length
    view.setUint16(cursor + 34, 0, true); // Disk number start
    view.setUint16(cursor + 36, 0, true); // Internal file attributes
    view.setUint32(cursor + 38, 0, true); // External file attributes
    view.setUint32(cursor + 42, item.localOffset, true);
    output.set(item.nameBytes, cursor + 46);
    cursor += 46 + item.nameBytes.byteLength;
  }

  // 3. End of Central Directory (EOCD)
  view.setUint32(cursor, 0x06054b50, true);
  view.setUint16(cursor + 4, 0, true);
  view.setUint16(cursor + 6, 0, true);
  view.setUint16(cursor + 8, prepared.length, true);
  view.setUint16(cursor + 10, prepared.length, true);
  view.setUint32(cursor + 12, centralDirSize, true);
  view.setUint32(cursor + 16, centralDirOffset, true);
  view.setUint16(cursor + 20, 0, true);

  return output;
}

/**
 * Extracts text files from a standard .zip archive with Zip-Slip & Zip-Bomb guards.
 */
export async function extractZipArchive(
  zipBytes: Uint8Array,
  limits: ZipExtractLimits = {}
): Promise<{ files: ZipExtractedFile[]; skippedUnsafePaths: string[] }> {
  const maxFiles = limits.maxFiles ?? DEFAULT_MAX_FILES;
  const maxFileBytes = limits.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
  const maxTotalBytes = limits.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;

  if (zipBytes.byteLength < 22) {
    throw new Error('Berkas .zip tidak valid atau terpotong.');
  }

  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  // Locate End of Central Directory (EOCD) scanning backwards up to 65KB
  const minOffset = Math.max(0, zipBytes.byteLength - 65557);
  let eocdOffset = -1;
  for (let i = zipBytes.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Header End-of-Central-Directory .zip tidak ditemukan.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  if (totalEntries > maxFiles) {
    throw new Error(
      `Arsip .zip berisi ${totalEntries} berkas, melebihi batas aman maksimal ${maxFiles} berkas.`
    );
  }
  if (centralDirOffset + centralDirSize > zipBytes.byteLength) {
    throw new Error('Struktur Central Directory .zip rusak.');
  }

  const decoder = new TextDecoder('utf-8', { fatal: false });
  const files: ZipExtractedFile[] = [];
  const skippedUnsafePaths: string[] = [];
  let totalExtractedBytes = 0;

  let ptr = centralDirOffset;
  for (let idx = 0; idx < totalEntries; idx++) {
    if (ptr + 46 > zipBytes.byteLength || view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error('Entri Central Directory .zip tidak valid.');
    }
    const method = view.getUint16(ptr + 10, true);
    const expectedCrc = view.getUint32(ptr + 16, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const uncompressedSize = view.getUint32(ptr + 24, true);
    const nameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const externalAttr = view.getUint32(ptr + 38, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const rawName = decoder.decode(zipBytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    // Reject Unix symlinks (mode 0120000 in upper 16 bits of external attributes)
    const unixMode = (externalAttr >>> 16) & 0xf000;
    if (unixMode === 0xa000) {
      skippedUnsafePaths.push(rawName);
      continue;
    }

    // Skip directories cleanly
    if (rawName.endsWith('/')) continue;

    const safePath = sanitizeArchiveEntryPath(rawName);
    if (!safePath) {
      skippedUnsafePaths.push(rawName);
      continue;
    }

    if (uncompressedSize > maxFileBytes) {
      throw new Error(
        `Berkas "${safePath}" melebihi batas ukuran per berkas (${Math.round(maxFileBytes / 1024)} KB).`
      );
    }

    if (
      localHeaderOffset + 30 > zipBytes.byteLength ||
      view.getUint32(localHeaderOffset, true) !== 0x04034b50
    ) {
      throw new Error(`Header lokal untuk "${safePath}" rusak.`);
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > zipBytes.byteLength) {
      throw new Error(`Data berkas "${safePath}" terpotong di dalam arsip .zip.`);
    }

    const compressedSlice = zipBytes.subarray(dataStart, dataEnd);
    let extractedBytes: Uint8Array;
    if (method === 0) {
      extractedBytes = compressedSlice.slice();
    } else if (method === 8) {
      extractedBytes = await inflateRawWithLimit(compressedSlice, maxFileBytes);
    } else {
      throw new Error(
        `Metode kompresi ZIP (${method}) pada "${safePath}" tidak didukung. Gunakan kompresi ZIP standar (STORE/DEFLATE).`
      );
    }

    totalExtractedBytes += extractedBytes.byteLength;
    if (totalExtractedBytes > maxTotalBytes) {
      throw new Error(
        `Total ukuran hasil ekstrak melebihi batas aman (${Math.round(maxTotalBytes / (1024 * 1024))} MB).`
      );
    }

    const actualCrc = computeCrc32(extractedBytes);
    if (expectedCrc !== 0 && actualCrc !== expectedCrc) {
      throw new Error(`Checksum CRC-32 tidak cocok untuk "${safePath}". Arsip mungkin rusak.`);
    }

    // Skip binary blobs (e.g. accidental images/executables containing NUL bytes) safely
    let hasNullByte = false;
    const scanLen = Math.min(extractedBytes.byteLength, 512);
    for (let b = 0; b < scanLen; b++) {
      if (extractedBytes[b] === 0) {
        hasNullByte = true;
        break;
      }
    }
    if (hasNullByte) {
      skippedUnsafePaths.push(safePath);
      continue;
    }

    files.push({
      path: safePath,
      bytes: extractedBytes,
      text: decoder.decode(extractedBytes),
      byteSize: extractedBytes.byteLength,
    });
  }

  return { files, skippedUnsafePaths };
}
