import type { MediaFolder, SiteMediaAsset } from './types';

export function sanitizeFolderName(raw: string): string {
  return raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\.\.+/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 48);
}

export function normalizeFolderPath(raw: string | undefined | null): string {
  if (!raw || raw.trim() === '' || raw.trim() === '/') return '/';
  const segments = raw
    .split('/')
    .map((s) => sanitizeFolderName(s))
    .filter((s) => s.length > 0 && s !== '.' && s !== '..');
  return segments.length === 0 ? '/' : `/${segments.join('/')}`;
}

export function buildChildFolderPath(parentPath: string, folderName: string): string {
  const cleanParent = normalizeFolderPath(parentPath);
  const cleanName = sanitizeFolderName(folderName);
  if (!cleanName) return cleanParent;
  return cleanParent === '/' ? `/${cleanName}` : `${cleanParent}/${cleanName}`;
}

export function computeFolderPathMap(folders: MediaFolder[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const folder of folders) {
    map.set(folder.id, normalizeFolderPath(folder.path));
  }
  return map;
}

export async function computeSha256HexFromBytes(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    // Copy into a clean ArrayBuffer so TypeScript/WebCrypto accept any Uint8Array slice safely
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const hashBuffer = await crypto.subtle.digest('SHA-256', copy.buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback for older environments without SubtleCrypto (Node.js server uses node:crypto directly)
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < bytes.length; i++) {
    h1 = Math.imul(h1 ^ bytes[i], 2654435761);
    h2 = Math.imul(h2 ^ bytes[i], 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export interface DuplicateMediaMatch {
  kind: 'same_name' | 'different_name';
  existingAsset: SiteMediaAsset;
  folderPath: string;
  messageId: string;
  messageEn: string;
}

/**
 * Checks whether an incoming image's SHA-256 hash already exists in the account-wide
 * reusable media library. Distinguishes same-filename vs renamed duplicate files and
 * reports the exact original filename + Canva-style folder path.
 */
export function findDuplicateMediaByHash(
  mediaList: SiteMediaAsset[],
  sha256: string | undefined | null,
  incomingFilename: string
): DuplicateMediaMatch | null {
  const cleanHash = (sha256 ?? '').trim().toLowerCase();
  if (!cleanHash || cleanHash.length < 16) return null;

  const existing = mediaList.find(
    (asset) =>
      asset.originalSha256?.toLowerCase() === cleanHash ||
      asset.compressedSha256?.toLowerCase() === cleanHash
  );

  if (!existing) return null;

  const folderPath = normalizeFolderPath(existing.folderPath);
  const existingBase = existing.filename.replace(/\.[^.]+$/, '').toLowerCase();
  const incomingBase = incomingFilename.replace(/\.[^.]+$/, '').toLowerCase();
  const isSameName =
    existing.filename.toLowerCase() === incomingFilename.toLowerCase() ||
    existingBase === incomingBase;

  if (isSameName) {
    return {
      kind: 'same_name',
      existingAsset: existing,
      folderPath,
      messageId: `File "${existing.filename}" sudah ada di folder ${folderPath} (hash SHA-256 identik). Gunakan aset yang tersedia tanpa mengunggah ulang.`,
      messageEn: `File "${existing.filename}" already exists in folder ${folderPath} (identical SHA-256 hash). Reuse the existing asset without re-uploading.`,
    };
  }

  return {
    kind: 'different_name',
    existingAsset: existing,
    folderPath,
    messageId: `File ini sudah diupload sebelumnya dengan nama file "${existing.filename}" di folder ${folderPath}. Gunakan file yang sudah ada agar hemat penyimpanan R2.`,
    messageEn: `This file was already uploaded as "${existing.filename}" in folder ${folderPath}. Reuse the existing asset to save R2 storage.`,
  };
}
