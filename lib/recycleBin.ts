import type { SiteMediaAsset, SiteProject, StorageUsageSummary } from './types';

export const RECYCLE_BIN_RETENTION_DAYS = 14;
export const RECYCLE_BIN_RETENTION_MS = RECYCLE_BIN_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const EMPTY_TRASH_CONFIRMATION_PHRASE = 'KOSONGKAN RECYCLE BIN';
export const DEFAULT_ACCOUNT_STORAGE_QUOTA_BYTES = 100 * 1024 * 1024; // 100 MB per SSO account fair-use quota

export function buildSoftDeleteMetadata(
  actorEmail: string,
  nowMs: number = Date.now()
): { deletedAt: string; purgeAt: string; deletedBy: string } {
  const deletedAt = new Date(nowMs).toISOString();
  const purgeAt = new Date(nowMs + RECYCLE_BIN_RETENTION_MS).toISOString();
  return {
    deletedAt,
    purgeAt,
    deletedBy: actorEmail.trim().toLowerCase() || 'unknown',
  };
}

export function isSoftDeleted(item: { deletedAt?: string | null }): boolean {
  return Boolean(item.deletedAt && item.deletedAt.trim().length > 0);
}

export function isEligibleForAutoPurge(
  item: { deletedAt?: string | null; purgeAt?: string | null },
  nowMs: number = Date.now()
): boolean {
  if (!item.deletedAt) return false;
  if (item.purgeAt) {
    const purgeMs = Date.parse(item.purgeAt);
    if (!Number.isNaN(purgeMs)) {
      return nowMs >= purgeMs;
    }
  }
  const deletedMs = Date.parse(item.deletedAt);
  if (Number.isNaN(deletedMs)) return false;
  return nowMs >= deletedMs + RECYCLE_BIN_RETENTION_MS;
}

export function computeDaysRemainingBeforePurge(
  item: { deletedAt?: string | null; purgeAt?: string | null },
  nowMs: number = Date.now()
): number {
  if (!item.deletedAt) return RECYCLE_BIN_RETENTION_DAYS;
  const purgeMs = item.purgeAt
    ? Date.parse(item.purgeAt)
    : Date.parse(item.deletedAt) + RECYCLE_BIN_RETENTION_MS;
  if (Number.isNaN(purgeMs)) return RECYCLE_BIN_RETENTION_DAYS;
  const remainingMs = purgeMs - nowMs;
  if (remainingMs <= 0) return 0;
  return Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export function validateEmptyTrashConfirmation(
  typedInput: string,
  expectedPhrase: string = EMPTY_TRASH_CONFIRMATION_PHRASE
): boolean {
  return typedInput.trim().toUpperCase() === expectedPhrase.trim().toUpperCase();
}

export function canUserAccessMediaAsset(
  asset: SiteMediaAsset,
  requesterEmail: string | null | undefined,
  options: { isPublicSiteEmbed?: boolean } = {}
): { allowed: boolean; accessRole: 'owner' | 'shared_use' | 'shared_view' | 'public_site' | 'denied' } {
  if (isSoftDeleted(asset)) {
    const normalizedRequester = requesterEmail?.trim().toLowerCase() || '';
    const normalizedOwner = asset.ownerEmail?.trim().toLowerCase() || '';
    if (normalizedRequester && normalizedOwner && normalizedRequester === normalizedOwner) {
      return { allowed: true, accessRole: 'owner' };
    }
    return { allowed: false, accessRole: 'denied' };
  }

  const normalizedRequester = requesterEmail?.trim().toLowerCase() || '';
  const normalizedOwner = asset.ownerEmail?.trim().toLowerCase() || '';

  if (normalizedRequester && normalizedOwner && normalizedRequester === normalizedOwner) {
    return { allowed: true, accessRole: 'owner' };
  }

  if (normalizedRequester && Array.isArray(asset.sharedWith)) {
    const shareEntry = asset.sharedWith.find(
      (entry) => entry.email.trim().toLowerCase() === normalizedRequester
    );
    if (shareEntry) {
      return {
        allowed: true,
        accessRole: shareEntry.role === 'use' ? 'shared_use' : 'shared_view',
      };
    }
  }

  // Explicitly marked public_site (embedded on a published website)
  if (asset.visibility === 'public_site' || (options.isPublicSiteEmbed && asset.visibility !== 'private')) {
    return { allowed: true, accessRole: 'public_site' };
  }

  return { allowed: false, accessRole: 'denied' };
}

export function computeAccountStorageUsage(
  allMedia: SiteMediaAsset[],
  ownerEmail?: string | null,
  quotaBytes: number = DEFAULT_ACCOUNT_STORAGE_QUOTA_BYTES
): StorageUsageSummary {
  const normalizedOwner = (ownerEmail || '').trim().toLowerCase();

  const owned = normalizedOwner
    ? allMedia.filter(
        (item) => (item.ownerEmail || '').trim().toLowerCase() === normalizedOwner
      )
    : allMedia;
  const sharedWithMe = normalizedOwner
    ? allMedia.filter(
        (item) =>
          !isSoftDeleted(item) &&
          (item.ownerEmail || '').trim().toLowerCase() !== normalizedOwner &&
          Array.isArray(item.sharedWith) &&
          item.sharedWith.some((s) => s.email.trim().toLowerCase() === normalizedOwner)
      )
    : [];

  let activeBytes = 0;
  let trashBytes = 0;
  let savedByCompressionBytes = 0;
  let imageBytes = 0;
  let audioBytes = 0;
  let docBytes = 0;

  let images = 0;
  let audio = 0;
  let documents = 0;
  let trashed = 0;
  let sharedByMe = 0;

  for (const asset of owned) {
    const size = Math.max(0, Number(asset.compressedBytes) || 0);
    const orig = Math.max(size, Number(asset.originalBytes) || size);
    savedByCompressionBytes += Math.max(0, orig - size);

    if (isSoftDeleted(asset)) {
      trashed += 1;
      trashBytes += size;
      continue;
    }

    activeBytes += size;
    if ((asset.sharedWith?.length ?? 0) > 0 || asset.visibility === 'public_site') {
      sharedByMe += 1;
    }

    const kind =
      asset.assetKind ||
      (asset.mimeType.startsWith('audio/')
        ? 'audio'
        : asset.mimeType === 'application/pdf'
          ? 'pdf'
          : asset.mimeType === 'image/svg+xml'
            ? 'svg'
            : 'image');

    if (kind === 'audio') {
      audio += 1;
      audioBytes += size;
    } else if (kind === 'pdf' || kind === 'svg') {
      documents += 1;
      docBytes += size;
    } else {
      images += 1;
      imageBytes += size;
    }
  }

  const usedBytes = activeBytes + trashBytes;
  const usagePercent =
    quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10) : 0;

  return {
    ownerEmail: normalizedOwner,
    quotaBytes,
    usedBytes,
    activeBytes,
    trashBytes,
    savedByCompressionBytes,
    usagePercent,
    counts: {
      totalActive: images + audio + documents,
      images,
      audio,
      documents,
      trashed,
      sharedByMe,
      sharedWithMe: sharedWithMe.length,
    },
    breakdownBytes: {
      images: imageBytes,
      audio: audioBytes,
      documents: docBytes,
      trash: trashBytes,
    },
  };
}

export function filterActiveSites(sites: SiteProject[]): SiteProject[] {
  return sites.filter((site) => !isSoftDeleted(site));
}

export function filterTrashedSites(sites: SiteProject[]): SiteProject[] {
  return sites.filter((site) => isSoftDeleted(site));
}
