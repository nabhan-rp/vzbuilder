import type {
  CowArchiveChunkRecord,
  CowDeltaOperation,
  CowRevisionActionType,
  CowRevisionRecord,
  SiteCowVersionHistory,
  SiteProject,
} from './types';

export type VersionedSiteSnapshot = Pick<
  SiteProject,
  | 'name'
  | 'slug'
  | 'rootDomain'
  | 'hostname'
  | 'status'
  | 'seoTitle'
  | 'seoDescription'
  | 'seoConfig'
  | 'creationMode'
  | 'templateId'
  | 'theme'
  | 'advancedDesign'
  | 'customCode'
  | 'builderSettings'
  | 'businessSettings'
  | 'blogSettings'
  | 'blocks'
  | 'posts'
  | 'products'
  | 'adsConfig'
  | 'analyticsConfig'
  | 'webhookEnabled'
  | 'rssEnabled'
>;

const VERSIONED_KEYS: readonly (keyof VersionedSiteSnapshot)[] = [
  'name',
  'slug',
  'rootDomain',
  'hostname',
  'status',
  'seoTitle',
  'seoDescription',
  'seoConfig',
  'creationMode',
  'templateId',
  'theme',
  'advancedDesign',
  'customCode',
  'builderSettings',
  'businessSettings',
  'blogSettings',
  'blocks',
  'posts',
  'products',
  'adsConfig',
  'analyticsConfig',
  'webhookEnabled',
  'rssEnabled',
] as const;

export const DEFAULT_COW_KEEP_HOT_REVISIONS = 25;
export const DEFAULT_COW_COALESCE_WINDOW_MS = 12_000;

function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

function stableJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

/**
 * Synchronous deterministic 64-char hex digest (FNV-1a dual-lane cascade) for instant
 * client/server deduplication when WebCrypto async hashing is not awaited.
 */
export function computeDeterministicHash(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((b + i) & 0xff), 0x27d4eb2d) >>> 0;
    h3 = Math.imul(h3 ^ (b ^ (i & 0xff)), 0x165667b1) >>> 0;
    h4 = Math.imul(h4 ^ ((b * 31 + i) & 0xff), 0xc2b2ae35) >>> 0;
  }
  const part = (n: number) => n.toString(16).padStart(8, '0');
  return `${part(h1)}${part(h2)}${part(h3)}${part(h4)}${part(h1 ^ h3)}${part(h2 ^ h4)}${part(h1 ^ h4)}${part(h2 ^ h3)}`;
}

/**
 * Cryptographic SHA-256 hex digest using WebCrypto (works in Browser, Node 20+, and Cloudflare Workers).
 */
export async function computeSha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return computeDeterministicHash(input);
}

export function extractVersionedSiteSnapshot(site: SiteProject): VersionedSiteSnapshot {
  return JSON.parse(
    JSON.stringify({
      name: site.name,
      slug: site.slug,
      rootDomain: site.rootDomain,
      hostname: site.hostname,
      status: site.status,
      seoTitle: site.seoTitle,
      seoDescription: site.seoDescription,
      seoConfig: site.seoConfig,
      creationMode: site.creationMode,
      templateId: site.templateId,
      theme: site.theme,
      advancedDesign: site.advancedDesign,
      customCode: site.customCode,
      builderSettings: site.builderSettings,
      businessSettings: site.businessSettings,
      blogSettings: site.blogSettings,
      blocks: site.blocks,
      posts: site.posts,
      products: site.products,
      adsConfig: site.adsConfig,
      analyticsConfig: site.analyticsConfig,
      webhookEnabled: site.webhookEnabled,
      rssEnabled: site.rssEnabled,
    })
  ) as VersionedSiteSnapshot;
}

/**
 * Computes sparse Btrfs-style Copy-on-Write delta operations between two site snapshots.
 * Unchanged fields occupy 0 bytes in the revision delta!
 */
export function computeFieldDeltaOps(
  prev: VersionedSiteSnapshot,
  next: VersionedSiteSnapshot
): {
  operations: CowDeltaOperation[];
  addedBytes: number;
  removedBytes: number;
  changedPaths: string[];
} {
  const operations: CowDeltaOperation[] = [];
  let addedBytes = 0;
  let removedBytes = 0;
  const changedPaths: string[] = [];

  for (const key of VERSIONED_KEYS) {
    const prevVal = prev[key];
    const nextVal = next[key];
    const prevJson = stableJson(prevVal);
    const nextJson = stableJson(nextVal);
    if (prevJson === nextJson) continue;

    // Granular customCode diffing so editing CSS doesn't rewrite HTML/JS bytes!
    if (key === 'customCode' && prevVal && nextVal && typeof prevVal === 'object' && typeof nextVal === 'object') {
      const prevRec = prevVal as unknown as Record<string, unknown>;
      const nextRec = nextVal as unknown as Record<string, unknown>;
      const subKeys = Array.from(new Set([...Object.keys(prevRec), ...Object.keys(nextRec)]));
      for (const sub of subKeys) {
        const ps = stableJson(prevRec[sub]);
        const ns = stableJson(nextRec[sub]);
        if (ps === ns) continue;
        const fieldPath = `customCode.${sub}`;
        const prevB = utf8ByteLength(ps);
        const nextB = utf8ByteLength(ns);
        if (nextRec[sub] === undefined) {
          operations.push({ path: fieldPath, op: 'delete' });
          removedBytes += prevB;
        } else {
          operations.push({ path: fieldPath, op: 'set', value: JSON.parse(ns) });
          addedBytes += Math.max(0, nextB - prevB) || nextB;
          if (prevB > nextB) removedBytes += prevB - nextB;
        }
        changedPaths.push(fieldPath);
      }
      continue;
    }

    const prevB = utf8ByteLength(prevJson);
    const nextB = utf8ByteLength(nextJson);
    if (nextVal === undefined) {
      operations.push({ path: key, op: 'delete' });
      removedBytes += prevB;
    } else {
      operations.push({ path: key, op: 'set', value: JSON.parse(nextJson) });
      addedBytes += nextB;
      removedBytes += prevB;
    }
    changedPaths.push(key);
  }

  return { operations, addedBytes, removedBytes, changedPaths };
}

export function applyFieldDeltaOps(
  base: VersionedSiteSnapshot,
  operations: readonly CowDeltaOperation[]
): VersionedSiteSnapshot {
  const clone = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;

  for (const op of operations) {
    if (!op.path) continue;
    if (op.path.includes('.')) {
      const [rootKey, subKey] = op.path.split('.');
      if (!rootKey || !subKey) continue;
      const existing =
        clone[rootKey] && typeof clone[rootKey] === 'object'
          ? { ...(clone[rootKey] as Record<string, unknown>) }
          : {};
      if (op.op === 'delete') {
        delete existing[subKey];
      } else {
        existing[subKey] = op.value !== undefined ? JSON.parse(JSON.stringify(op.value)) : undefined;
      }
      clone[rootKey] = existing;
    } else {
      if (op.op === 'delete') {
        delete clone[op.path];
      } else {
        clone[op.path] = op.value !== undefined ? JSON.parse(JSON.stringify(op.value)) : undefined;
      }
    }
  }

  return clone as unknown as VersionedSiteSnapshot;
}

export function initializeSiteCowHistory(
  site: SiteProject,
  actorEmail = site.ownerEmail || 'owner@vz.gay',
  nowIso = site.createdAt || new Date().toISOString()
): SiteCowVersionHistory {
  const snapshot = extractVersionedSiteSnapshot(site);
  const snapshotJson = JSON.stringify(snapshot);
  const masterBytes = utf8ByteLength(snapshotJson);
  const masterHash = computeDeterministicHash(snapshotJson);

  const v1: CowRevisionRecord = {
    versionNumber: 1,
    id: `rev_${site.id}_v1`,
    siteId: site.id,
    createdAt: nowIso,
    actorEmail: actorEmail.trim().toLowerCase(),
    actionType: 'site_created',
    summary: `Baseline Master Snapshot v1 (${site.hostname})`,
    snapshotHash: masterHash,
    changedPaths: ['*'],
    addedBytes: masterBytes,
    removedBytes: 0,
    deltaBytes: masterBytes,
    storageTier: 'master_base',
    coalescedCount: 1,
    operations: [],
  };

  return {
    siteId: site.id,
    masterBaseVersion: 1,
    masterBaseHash: masterHash,
    masterBaseSnapshotJson: snapshotJson,
    latestVersion: 1,
    totalRawBytes: masterBytes,
    totalStoredBytes: masterBytes,
    revisions: [v1],
    archiveChunks: [],
    updatedAt: nowIso,
  };
}

export interface CommitCowRevisionOptions {
  actorEmail: string;
  actionType: CowRevisionActionType;
  summary: string;
  nowIso?: string;
  coalesceWindowMs?: number;
  allowCoalesce?: boolean;
}

/**
 * Replays the CoW chain in memory (hot deltas + optional cold Gzip archive chunks) to
 * materialize the exact `VersionedSiteSnapshot` at any version `v1..vN`.
 */
export async function reconstructSnapshotAtVersion(
  history: SiteCowVersionHistory,
  targetVersionNumber: number,
  externalArchivePayloads?: Record<string, string>
): Promise<VersionedSiteSnapshot> {
  const clampedTarget = Math.max(1, Math.min(history.latestVersion, Math.floor(targetVersionNumber)));
  let current = JSON.parse(history.masterBaseSnapshotJson) as VersionedSiteSnapshot;

  // Build map of decompressed cold revision operations if needed
  const coldOpsByVersion = new Map<number, CowDeltaOperation[]>();
  for (const chunk of history.archiveChunks) {
    if (chunk.fromVersion > clampedTarget) continue;
    const gzipB64 = externalArchivePayloads?.[chunk.archiveKey] ?? chunk.inlineGzipBase64;
    if (!gzipB64) continue;
    try {
      const jsonText = await gunzipBase64ToString(gzipB64);
      const parsed = JSON.parse(jsonText) as Array<{
        versionNumber: number;
        operations: CowDeltaOperation[];
      }>;
      for (const entry of parsed) {
        coldOpsByVersion.set(entry.versionNumber, entry.operations ?? []);
      }
    } catch {
      // Ignore malformed chunk gracefully
    }
  }

  const ordered = [...history.revisions].sort((a, b) => a.versionNumber - b.versionNumber);
  for (const rev of ordered) {
    if (rev.versionNumber <= history.masterBaseVersion) continue;
    if (rev.versionNumber > clampedTarget) break;
    const ops =
      rev.storageTier === 'r2_gzip'
        ? (coldOpsByVersion.get(rev.versionNumber) ?? rev.operations ?? [])
        : (rev.operations ?? []);
    if (ops.length > 0) {
      current = applyFieldDeltaOps(current, ops);
    }
  }

  return current;
}

/**
 * Synchronous fast-path replay for hot revisions (used on client interactive UI when
 * target version is in hot tier or inline archive is not needed).
 */
export function reconstructSnapshotSyncHot(
  history: SiteCowVersionHistory,
  targetVersionNumber: number
): VersionedSiteSnapshot {
  const clampedTarget = Math.max(1, Math.min(history.latestVersion, Math.floor(targetVersionNumber)));
  let current = JSON.parse(history.masterBaseSnapshotJson) as VersionedSiteSnapshot;
  const ordered = [...history.revisions].sort((a, b) => a.versionNumber - b.versionNumber);
  for (const rev of ordered) {
    if (rev.versionNumber <= history.masterBaseVersion) continue;
    if (rev.versionNumber > clampedTarget) break;
    if (rev.operations && rev.operations.length > 0) {
      current = applyFieldDeltaOps(current, rev.operations);
    }
  }
  return current;
}

export async function reconstructSiteAtVersion(
  history: SiteCowVersionHistory,
  targetVersionNumber: number,
  baseSite: SiteProject,
  externalArchivePayloads?: Record<string, string>
): Promise<SiteProject> {
  const snapshot = await reconstructSnapshotAtVersion(
    history,
    targetVersionNumber,
    externalArchivePayloads
  );
  return {
    ...baseSite,
    ...snapshot,
    id: baseSite.id,
    service: baseSite.service,
    accountMode: baseSite.accountMode,
    ownerEmail: baseSite.ownerEmail,
    createdAt: baseSite.createdAt,
  };
}

/**
 * Commits an incremental CoW revision against the latest site state.
 * - Deduplicates no-op commits via hash equality.
 * - Coalesces rapid autosaves of the same actionType & author within `coalesceWindowMs`.
 * - Stores ONLY changed field deltas (0 overhead for unchanged fields).
 */
export async function commitSiteCowRevision(
  existingHistory: SiteCowVersionHistory | undefined,
  nextSite: SiteProject,
  options: CommitCowRevisionOptions,
  externalArchivePayloads?: Record<string, string>
): Promise<{
  history: SiteCowVersionHistory;
  committed: boolean;
  coalesced: boolean;
  revision: CowRevisionRecord;
}> {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const actorEmail = (options.actorEmail || nextSite.ownerEmail || 'owner@vz.gay')
    .trim()
    .toLowerCase();

  if (!existingHistory || existingHistory.revisions.length === 0) {
    const initialized = initializeSiteCowHistory(nextSite, actorEmail, nowIso);
    return {
      history: initialized,
      committed: true,
      coalesced: false,
      revision: initialized.revisions[0],
    };
  }

  const latestSnap = await reconstructSnapshotAtVersion(
    existingHistory,
    existingHistory.latestVersion,
    externalArchivePayloads
  );
  const nextSnap = extractVersionedSiteSnapshot(nextSite);
  const nextSnapJson = JSON.stringify(nextSnap);
  const nextHash = computeDeterministicHash(nextSnapJson);
  const latestRev = existingHistory.revisions[existingHistory.revisions.length - 1];

  if (latestRev && latestRev.snapshotHash === nextHash) {
    return {
      history: existingHistory,
      committed: false,
      coalesced: false,
      revision: latestRev,
    };
  }

  const coalesceWindowMs = options.coalesceWindowMs ?? DEFAULT_COW_COALESCE_WINDOW_MS;
  const allowCoalesce =
    options.allowCoalesce !== false &&
    options.actionType !== 'template_applied' &&
    options.actionType !== 'version_restored' &&
    options.actionType !== 'mode_switched' &&
    options.actionType !== 'manual_checkpoint';

  const latestTs = Date.parse(latestRev?.createdAt || '1970-01-01');
  const nowTs = Date.parse(nowIso);
  const canCoalesce =
    allowCoalesce &&
    latestRev &&
    latestRev.storageTier === 'hot_delta' &&
    latestRev.versionNumber > 1 &&
    latestRev.actionType === options.actionType &&
    latestRev.actorEmail === actorEmail &&
    Number.isFinite(latestTs) &&
    Number.isFinite(nowTs) &&
    nowTs - latestTs >= 0 &&
    nowTs - latestTs <= coalesceWindowMs;

  if (canCoalesce && latestRev) {
    // Recompute delta from (latestVersion - 1) -> nextSnap so coalesced delta stays minimal
    const beforeLatestSnap = await reconstructSnapshotAtVersion(
      existingHistory,
      latestRev.versionNumber - 1,
      externalArchivePayloads
    );
    const delta = computeFieldDeltaOps(beforeLatestSnap, nextSnap);
    const deltaBytes = utf8ByteLength(JSON.stringify(delta.operations));
    const updatedRev: CowRevisionRecord = {
      ...latestRev,
      createdAt: nowIso,
      summary: options.summary,
      snapshotHash: nextHash,
      changedPaths: delta.changedPaths,
      addedBytes: delta.addedBytes,
      removedBytes: delta.removedBytes,
      deltaBytes,
      coalescedCount: (latestRev.coalescedCount ?? 1) + 1,
      operations: delta.operations,
    };
    const nextRevisions = [...existingHistory.revisions.slice(0, -1), updatedRev];
    const nextStoredBytes =
      existingHistory.totalStoredBytes - latestRev.deltaBytes + deltaBytes;
    const nextHistory: SiteCowVersionHistory = {
      ...existingHistory,
      revisions: nextRevisions,
      totalStoredBytes: Math.max(0, nextStoredBytes),
      updatedAt: nowIso,
    };
    return {
      history: nextHistory,
      committed: true,
      coalesced: true,
      revision: updatedRev,
    };
  }

  const delta = computeFieldDeltaOps(latestSnap, nextSnap);
  if (delta.operations.length === 0) {
    return {
      history: existingHistory,
      committed: false,
      coalesced: false,
      revision: latestRev,
    };
  }

  const nextVersionNumber = existingHistory.latestVersion + 1;
  const deltaBytes = utf8ByteLength(JSON.stringify(delta.operations));
  const rawSnapshotBytes = utf8ByteLength(nextSnapJson);

  const newRev: CowRevisionRecord = {
    versionNumber: nextVersionNumber,
    id: `rev_${nextSite.id}_v${nextVersionNumber}`,
    siteId: nextSite.id,
    createdAt: nowIso,
    actorEmail,
    actionType: options.actionType,
    summary: options.summary,
    snapshotHash: nextHash,
    changedPaths: delta.changedPaths,
    addedBytes: delta.addedBytes,
    removedBytes: delta.removedBytes,
    deltaBytes,
    storageTier: 'hot_delta',
    coalescedCount: 1,
    operations: delta.operations,
  };

  const nextHistory: SiteCowVersionHistory = {
    ...existingHistory,
    latestVersion: nextVersionNumber,
    totalRawBytes: existingHistory.totalRawBytes + rawSnapshotBytes,
    totalStoredBytes: existingHistory.totalStoredBytes + deltaBytes,
    revisions: [...existingHistory.revisions, newRev],
    updatedAt: nowIso,
  };

  return {
    history: nextHistory,
    committed: true,
    coalesced: false,
    revision: newRev,
  };
}

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function gzipStringToBytes(input: string): Promise<Uint8Array> {
  const raw = new TextEncoder().encode(input);
  if (typeof CompressionStream !== 'undefined') {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    await writer.write(raw);
    await writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  }
  return raw;
}

export async function gunzipBytesToString(bytes: Uint8Array): Promise<string> {
  const isGzipHeader = bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  if (isGzipHeader && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    await writer.write(copy);
    await writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new TextDecoder().decode(buf);
  }
  return new TextDecoder().decode(bytes);
}

export async function gzipStringToBase64(input: string): Promise<string> {
  return uint8ToBase64(await gzipStringToBytes(input));
}

export async function gunzipBase64ToString(b64: string): Promise<string> {
  return gunzipBytesToString(base64ToUint8(b64));
}

/**
 * Archives older hot delta revisions (`v2 .. latest - keepHotCount`) into a Gzip-compressed
 * chunk suitable for Cloudflare R2 (`cow-revisions/<siteId>/...`), keeping unlimited history
 * while shrinking D1/KV hot storage dramatically!
 */
export async function archiveColdCowRevisions(
  history: SiteCowVersionHistory,
  options: {
    keepHotCount?: number;
    embedInlineFallback?: boolean;
    nowIso?: string;
  } = {}
): Promise<{
  history: SiteCowVersionHistory;
  createdChunk: CowArchiveChunkRecord | null;
  gzipBytes: Uint8Array | null;
}> {
  const keepHot = Math.max(2, Math.floor(options.keepHotCount ?? DEFAULT_COW_KEEP_HOT_REVISIONS));
  const hotCandidates = history.revisions.filter(
    (r) => r.storageTier === 'hot_delta' && r.versionNumber > history.masterBaseVersion
  );

  if (hotCandidates.length <= keepHot) {
    return { history, createdChunk: null, gzipBytes: null };
  }

  const toArchive = hotCandidates.slice(0, hotCandidates.length - keepHot);
  const fromVersion = toArchive[0].versionNumber;
  const toVersion = toArchive[toArchive.length - 1].versionNumber;
  const nowIso = options.nowIso ?? new Date().toISOString();

  const payload = JSON.stringify(
    toArchive.map((r) => ({
      versionNumber: r.versionNumber,
      operations: r.operations ?? [],
    }))
  );
  const rawBytes = utf8ByteLength(payload);
  const gzipBytes = await gzipStringToBytes(payload);
  const archiveKey = `cow-revisions/${history.siteId}/v${fromVersion}-v${toVersion}-${Date.now()}.jsonl.gz`;

  const chunkRecord: CowArchiveChunkRecord = {
    archiveKey,
    fromVersion,
    toVersion,
    revisionCount: toArchive.length,
    rawBytes,
    gzipBytes: gzipBytes.byteLength,
    createdAt: nowIso,
    inlineGzipBase64:
      options.embedInlineFallback !== false ? uint8ToBase64(gzipBytes) : undefined,
  };

  const archivedSet = new Set(toArchive.map((r) => r.versionNumber));
  let freedBytes = 0;

  const updatedRevisions = history.revisions.map((rev) => {
    if (!archivedSet.has(rev.versionNumber)) return rev;
    freedBytes += rev.deltaBytes;
    return {
      ...rev,
      storageTier: 'r2_gzip' as const,
      archiveKey,
      operations: undefined,
    };
  });

  const nextHistory: SiteCowVersionHistory = {
    ...history,
    revisions: updatedRevisions,
    archiveChunks: [...history.archiveChunks, chunkRecord],
    totalStoredBytes: Math.max(0, history.totalStoredBytes - freedBytes + gzipBytes.byteLength),
    updatedAt: nowIso,
  };

  return {
    history: nextHistory,
    createdChunk: chunkRecord,
    gzipBytes,
  };
}

export interface SiteVersionDiffEntry {
  field: string;
  label: string;
  beforePreview: string;
  afterPreview: string;
  byteDelta: number;
}

const DIFF_LABELS: Record<string, string> = {
  name: 'Nama Situs',
  slug: 'Slug Subdomain',
  hostname: 'Hostname',
  status: 'Status Publikasi',
  seoTitle: 'Judul SEO',
  seoDescription: 'Meta Deskripsi',
  templateId: 'Template Aktif',
  creationMode: 'Mode Pembuatan',
  theme: 'Tema & Warna',
  advancedDesign: 'Tipografi & Desain Lanjut',
  blocks: 'Susunan Blok Halaman',
  posts: 'Artikel Go-Blog',
  products: 'Katalog Produk',
  'customCode.html': 'Kode HTML (src/pages/index.html)',
  'customCode.css': 'Kode CSS (src/styles/theme.css)',
  'customCode.js': 'Skrip JS (src/scripts/main.js)',
  'customCode.headMeta': 'Head Meta & JSON-LD',
  'customCode.editMode': 'Mode Sinkronisasi Kode',
  'customCode.fileOverrides': 'Berkas Kustom Virtual FS',
};

function summarizeValue(val: unknown): string {
  if (val === undefined || val === null) return '(kosong)';
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 110 ? `${trimmed.slice(0, 110)}…` : trimmed || '(kosong)';
  }
  if (Array.isArray(val)) {
    return `${val.length} item`;
  }
  if (typeof val === 'object') {
    const keys = Object.keys(val as Record<string, unknown>);
    return `{ ${keys.slice(0, 5).join(', ')}${keys.length > 5 ? ', …' : ''} }`;
  }
  return String(val);
}

export function describeSiteDiff(
  beforeSite: SiteProject,
  afterSite: SiteProject
): SiteVersionDiffEntry[] {
  const prevSnap = extractVersionedSiteSnapshot(beforeSite);
  const nextSnap = extractVersionedSiteSnapshot(afterSite);
  const delta = computeFieldDeltaOps(prevSnap, nextSnap);

  return delta.operations.map((op) => {
    const parts = op.path.split('.');
    const prevVal =
      parts.length === 2
        ? ((prevSnap as Record<string, unknown>)[parts[0]] as Record<string, unknown> | undefined)?.[
            parts[1]
          ]
        : (prevSnap as Record<string, unknown>)[op.path];
    const nextVal =
      parts.length === 2
        ? ((nextSnap as Record<string, unknown>)[parts[0]] as Record<string, unknown> | undefined)?.[
            parts[1]
          ]
        : (nextSnap as Record<string, unknown>)[op.path];

    const byteDelta = utf8ByteLength(stableJson(nextVal)) - utf8ByteLength(stableJson(prevVal));
    return {
      field: op.path,
      label: DIFF_LABELS[op.path] ?? op.path,
      beforePreview: summarizeValue(prevVal),
      afterPreview: summarizeValue(nextVal),
      byteDelta,
    };
  });
}

export function formatBytesShort(bytes: number): string {
  const abs = Math.abs(bytes);
  const sign = bytes < 0 ? '-' : '';
  if (abs < 1024) return `${sign}${abs} B`;
  if (abs < 1024 * 1024) return `${sign}${(abs / 1024).toFixed(1)} KB`;
  return `${sign}${(abs / (1024 * 1024)).toFixed(2)} MB`;
}
