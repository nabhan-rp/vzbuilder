import {
  matchesDualIdentityOwnership,
  type DualIdentityContext,
} from './identityOwnership';
import type { MediaFolder, SiteMediaAsset } from './types';

export interface BuiltInMediaFolderSpec {
  id: string;
  name: string;
  path: string;
  createdAt: string;
}

export const BUILTIN_MEDIA_FOLDER_SPECS: readonly BuiltInMediaFolderSpec[] = [
  {
    id: 'fld_artikel',
    name: 'Artikel',
    path: '/Artikel',
    createdAt: '2026-11-20T08:10:00.000Z',
  },
  {
    id: 'fld_brand',
    name: 'Brand',
    path: '/Brand',
    createdAt: '2026-11-20T08:00:00.000Z',
  },
  {
    id: 'fld_produk',
    name: 'Produk',
    path: '/Produk',
    createdAt: '2026-11-20T08:05:00.000Z',
  },
] as const;

const BUILTIN_FOLDER_IDS = new Set(
  BUILTIN_MEDIA_FOLDER_SPECS.map((s) => s.id.toLowerCase())
);
const BUILTIN_FOLDER_PATHS = new Set(
  BUILTIN_MEDIA_FOLDER_SPECS.map((s) => s.path.toLowerCase())
);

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

export function isImmutableBuiltInMediaFolder(
  folder: Pick<MediaFolder, 'id' | 'path' | 'isSystemBuiltIn'> | null | undefined
): boolean {
  if (!folder) return false;
  if (folder.isSystemBuiltIn === true) return true;
  const cleanId = (folder.id || '').trim().toLowerCase();
  if (BUILTIN_FOLDER_IDS.has(cleanId)) return true;
  const cleanPath = normalizeFolderPath(folder.path).toLowerCase();
  return BUILTIN_FOLDER_PATHS.has(cleanPath);
}

export function isReservedBuiltInFolderPath(rawPath: string): boolean {
  const cleanPath = normalizeFolderPath(rawPath).toLowerCase();
  return BUILTIN_FOLDER_PATHS.has(cleanPath);
}

export function ensureBuiltInMediaFolders(
  folders: readonly MediaFolder[] | undefined | null,
  ownerEmail?: string
): MediaFolder[] {
  const normalizedOwner = (ownerEmail || '').trim().toLowerCase() || undefined;
  const byId = new Map<string, MediaFolder>();
  const seenPaths = new Set<string>();

  for (const spec of BUILTIN_MEDIA_FOLDER_SPECS) {
    const existingByIdOrPath = (folders ?? []).find(
      (f) =>
        f.id.trim().toLowerCase() === spec.id.toLowerCase() ||
        normalizeFolderPath(f.path).toLowerCase() === spec.path.toLowerCase()
    );
    byId.set(spec.id, {
      id: spec.id,
      name: spec.name,
      parentId: null,
      path: spec.path,
      ownerEmail: existingByIdOrPath?.ownerEmail ?? normalizedOwner,
      isSystemBuiltIn: true,
      createdAt: existingByIdOrPath?.createdAt || spec.createdAt,
      updatedAt: existingByIdOrPath?.updatedAt || spec.createdAt,
    });
    seenPaths.add(spec.path.toLowerCase());
  }

  for (const folder of folders ?? []) {
    if (!folder || !folder.id) continue;
    if (isImmutableBuiltInMediaFolder(folder)) continue;
    const normPath = normalizeFolderPath(folder.path);
    if (normPath === '/' || seenPaths.has(normPath.toLowerCase())) continue;
    seenPaths.add(normPath.toLowerCase());
    byId.set(folder.id, {
      ...folder,
      path: normPath,
      ownerEmail: folder.ownerEmail ?? normalizedOwner,
      isSystemBuiltIn: false,
    });
  }

  return Array.from(byId.values()).sort((a, b) => a.path.localeCompare(b.path));
}

export interface CascadeFolderDeletionPlan {
  targetFolder: MediaFolder;
  isImmutable: boolean;
  removedFolders: MediaFolder[];
  affectedSubfolders: MediaFolder[];
  removedFolderIds: Set<string>;
  affectedAssets: SiteMediaAsset[];
}

export function buildCascadeFolderDeletionPlan(
  folders: readonly MediaFolder[],
  media: readonly SiteMediaAsset[],
  targetFolderId: string,
  ownerEmailOrIdentity?: string | DualIdentityContext | null
): CascadeFolderDeletionPlan | null {
  const target = folders.find((f) => f.id === targetFolderId);
  if (!target) return null;

  if (isImmutableBuiltInMediaFolder(target)) {
    return {
      targetFolder: target,
      isImmutable: true,
      removedFolders: [],
      affectedSubfolders: [],
      removedFolderIds: new Set<string>(),
      affectedAssets: [],
    };
  }

  const targetPath = normalizeFolderPath(target.path);
  const targetPathLower = targetPath.toLowerCase();
  const removedFolderIds = new Set<string>([target.id]);

  // Walk parentId chain iteratively so deeply nested descendants are captured even if path differs
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const candidate of folders) {
      if (removedFolderIds.has(candidate.id) || isImmutableBuiltInMediaFolder(candidate)) {
        continue;
      }
      const candPathLower = normalizeFolderPath(candidate.path).toLowerCase();
      const isChildByParent = Boolean(candidate.parentId && removedFolderIds.has(candidate.parentId));
      const isChildByPath = candPathLower.startsWith(`${targetPathLower}/`);
      if (isChildByParent || isChildByPath) {
        removedFolderIds.add(candidate.id);
        expanded = true;
      }
    }
  }

  const removedFolders = folders
    .filter((f) => removedFolderIds.has(f.id))
    .sort((a, b) => a.path.localeCompare(b.path));
  const affectedSubfolders = removedFolders.filter((f) => f.id !== target.id);
  const removedPathSetLower = new Set(
    removedFolders.map((f) => normalizeFolderPath(f.path).toLowerCase())
  );

  const affectedAssets = media.filter((asset) => {
    if (asset.deletedAt) return false;
    if (ownerEmailOrIdentity) {
      const assetOwner = asset.ownerEmail || 'owner@vz.gay';
      if (!matchesDualIdentityOwnership({ ownerEmail: assetOwner }, ownerEmailOrIdentity)) {
        return false;
      }
    }
    if (asset.folderId && removedFolderIds.has(asset.folderId)) {
      return true;
    }
    const assetPathLower = normalizeFolderPath(asset.folderPath).toLowerCase();
    if (assetPathLower !== '/' && removedPathSetLower.has(assetPathLower)) {
      return true;
    }
    return assetPathLower.startsWith(`${targetPathLower}/`);
  });

  return {
    targetFolder: target,
    isImmutable: false,
    removedFolders,
    affectedSubfolders,
    removedFolderIds,
    affectedAssets,
  };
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
