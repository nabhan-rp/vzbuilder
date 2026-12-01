'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BookmarkPlus,
  Clock,
  Eye,
  GitCompare,
  HardDrive,
  History,
  Loader2,
  Monitor,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  describeSiteDiff,
  formatBytesShort,
  reconstructSnapshotSyncHot,
} from '@/lib/cowVersionEngine';
import type {
  CowRevisionActionType,
  CowRevisionRecord,
  Language,
  SiteCowVersionHistory,
  SiteProject,
} from '@/lib/types';
import { TenantSiteRenderer } from './TenantSiteRenderer';

interface SiteVersionHistoryModalProps {
  isOpen: boolean;
  lang: Language;
  site: SiteProject;
  history: SiteCowVersionHistory | null;
  loading: boolean;
  restoring: boolean;
  creatingCheckpoint?: boolean;
  onClose: () => void;
  onFetchVersionPreview: (versionNumber: number) => Promise<SiteProject | null>;
  onRestoreVersion: (versionNumber: number) => Promise<void>;
  onCreateCheckpoint: (label: string) => Promise<void>;
}

type RevisionCategoryFilter = 'all' | 'blocks' | 'code' | 'design' | 'content';
type InspectorPaneTab = 'preview' | 'diff' | 'storage';

function mapActionToFilter(actionType: CowRevisionActionType): Exclude<RevisionCategoryFilter, 'all'> {
  switch (actionType) {
    case 'blocks_updated':
      return 'blocks';
    case 'code_updated':
    case 'mode_switched':
      return 'code';
    case 'design_updated':
    case 'template_applied':
      return 'design';
    default:
      return 'content';
  }
}

function getActionLabel(actionType: CowRevisionActionType, lang: Language): string {
  const labels: Record<CowRevisionActionType, { id: string; en: string }> = {
    site_created: { id: 'Master Base', en: 'Master Base' },
    blocks_updated: { id: 'Edit Blok', en: 'Blocks Edit' },
    code_updated: { id: 'Edit Kode', en: 'Code Edit' },
    design_updated: { id: 'Tema & Desain', en: 'Theme & Design' },
    template_applied: { id: 'Ganti Template', en: 'Template Applied' },
    content_updated: { id: 'Konten & Katalog', en: 'Content Updated' },
    settings_updated: { id: 'Pengaturan', en: 'Settings' },
    mode_switched: { id: 'Ganti Mode IDE', en: 'Mode Switched' },
    version_restored: { id: 'Pemulihan Versi', en: 'Version Restored' },
    manual_checkpoint: { id: 'Titik Simpan', en: 'Checkpoint' },
  };
  return labels[actionType]?.[lang] ?? actionType;
}

function formatRevisionTime(iso: string, lang: Language): string {
  try {
    const dt = new Date(iso);
    return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return iso;
  }
}

export function SiteVersionHistoryModal({
  isOpen,
  lang,
  site,
  history,
  loading,
  restoring,
  creatingCheckpoint = false,
  onClose,
  onFetchVersionPreview,
  onRestoreVersion,
  onCreateCheckpoint,
}: SiteVersionHistoryModalProps) {
  const [filter, setFilter] = useState<RevisionCategoryFilter>('all');
  const [paneTab, setPaneTab] = useState<InspectorPaneTab>('preview');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [selectedVersionState, setSelectedVersionState] = useState<number | null>(null);
  const [previewCache, setPreviewCache] = useState<Record<number, SiteProject>>({});
  const [failedPreviewVersions, setFailedPreviewVersions] = useState<Record<number, boolean>>({});
  const [checkpointLabel, setCheckpointLabel] = useState('');

  const latestVersion = history?.latestVersion ?? 1;
  const selectedVersion =
    selectedVersionState !== null && selectedVersionState <= latestVersion
      ? selectedVersionState
      : latestVersion;

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const orderedRevisions = useMemo<CowRevisionRecord[]>(() => {
    if (!history) return [];
    return [...history.revisions].sort((a, b) => b.versionNumber - a.versionNumber);
  }, [history]);

  const filteredRevisions = useMemo(() => {
    if (filter === 'all') return orderedRevisions;
    return orderedRevisions.filter((rev) => mapActionToFilter(rev.actionType) === filter);
  }, [orderedRevisions, filter]);

  const activeRevision = useMemo(
    () =>
      orderedRevisions.find((r) => r.versionNumber === selectedVersion) ??
      orderedRevisions[0] ??
      null,
    [orderedRevisions, selectedVersion]
  );

  // Reconstruct selected version synchronously if hot, or fetch from API if archived in R2 Gzip
  const syncHotSite = useMemo<SiteProject | null>(() => {
    if (!history || !activeRevision) return site;
    if (previewCache[activeRevision.versionNumber]) {
      return previewCache[activeRevision.versionNumber];
    }
    const needsColdChunk = history.revisions.some(
      (r) =>
        r.versionNumber <= activeRevision.versionNumber &&
        r.storageTier === 'r2_gzip' &&
        (!r.operations || r.operations.length === 0)
    );
    if (needsColdChunk) return null;
    try {
      const snap = reconstructSnapshotSyncHot(history, activeRevision.versionNumber);
      return {
        ...site,
        ...snap,
        id: site.id,
        service: site.service,
        accountMode: site.accountMode,
        ownerEmail: site.ownerEmail,
        createdAt: site.createdAt,
      };
    } catch {
      return site;
    }
  }, [history, activeRevision, previewCache, site]);

  const needsAsyncColdPreview = Boolean(
    isOpen &&
      activeRevision &&
      !syncHotSite &&
      !previewCache[activeRevision.versionNumber] &&
      !failedPreviewVersions[activeRevision.versionNumber]
  );

  // Fetch cold Gzip R2 version on demand when syncHotSite is null
  useEffect(() => {
    if (!needsAsyncColdPreview || !activeRevision) return;
    const targetV = activeRevision.versionNumber;
    let cancelled = false;
    void onFetchVersionPreview(targetV).then((reconstructed) => {
      if (cancelled) return;
      if (reconstructed) {
        setPreviewCache((prev) => ({ ...prev, [targetV]: reconstructed }));
      } else {
        setFailedPreviewVersions((prev) => ({ ...prev, [targetV]: true }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [needsAsyncColdPreview, activeRevision, onFetchVersionPreview]);

  const loadingPreviewVersion = needsAsyncColdPreview ? (activeRevision?.versionNumber ?? null) : null;

  // Previous version snapshot for diff tab
  const prevVersionSite = useMemo<SiteProject | null>(() => {
    if (!history || !activeRevision || activeRevision.versionNumber <= 1) return null;
    const prevV = activeRevision.versionNumber - 1;
    if (previewCache[prevV]) return previewCache[prevV];
    const needsCold = history.revisions.some(
      (r) =>
        r.versionNumber <= prevV &&
        r.storageTier === 'r2_gzip' &&
        (!r.operations || r.operations.length === 0)
    );
    if (needsCold) return null;
    try {
      const snap = reconstructSnapshotSyncHot(history, prevV);
      return {
        ...site,
        ...snap,
        id: site.id,
        service: site.service,
        accountMode: site.accountMode,
        ownerEmail: site.ownerEmail,
        createdAt: site.createdAt,
      };
    } catch {
      return null;
    }
  }, [history, activeRevision, previewCache, site]);

  const previewSite = syncHotSite ?? previewCache[activeRevision?.versionNumber ?? latestVersion] ?? site;

  const diffEntries = useMemo(() => {
    if (!activeRevision || activeRevision.versionNumber <= 1 || !prevVersionSite) return [];
    return describeSiteDiff(prevVersionSite, previewSite);
  }, [activeRevision, prevVersionSite, previewSite]);

  const storageMetrics = useMemo(() => {
    if (!history) {
      return {
        totalRevisions: 0,
        hotCount: 0,
        coldCount: 0,
        rawBytes: 0,
        storedBytes: 0,
        savingsPct: 0,
      };
    }
    const hotCount = history.revisions.filter((r) => r.storageTier !== 'r2_gzip').length;
    const coldCount = history.revisions.filter((r) => r.storageTier === 'r2_gzip').length;
    const rawBytes = Math.max(1, history.totalRawBytes);
    const storedBytes = Math.max(0, history.totalStoredBytes);
    const savingsPct = Math.max(0, Math.round(((rawBytes - storedBytes) / rawBytes) * 100));
    return {
      totalRevisions: history.revisions.length,
      hotCount,
      coldCount,
      rawBytes,
      storedBytes,
      savingsPct,
    };
  }, [history]);

  if (!isOpen) return null;

  const handleSubmitCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    const label =
      checkpointLabel.trim() ||
      (lang === 'id' ? `Titik Simpan Manual v${latestVersion + 1}` : `Manual Checkpoint v${latestVersion + 1}`);
    await onCreateCheckpoint(label);
    setSelectedVersionState(null);
    setCheckpointLabel('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vz-version-history-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-2 sm:p-4"
    >
      <div className="w-full max-w-6xl h-[90dvh] rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="vz-version-history-title"
                className="text-sm font-semibold text-slate-900 dark:text-white truncate"
              >
                {lang === 'id'
                  ? `Riwayat Versi CoW — ${site.name}`
                  : `CoW Version History — ${site.name}`}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate tabular-nums">
                {site.hostname} · v1–v{latestVersion} · Hemat {storageMetrics.savingsPct}% ruang (
                {formatBytesShort(storageMetrics.storedBytes)} tersimpan /{' '}
                {formatBytesShort(storageMetrics.rawBytes)} raw)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'id' ? 'Tutup modal riwayat versi' : 'Close version history modal'}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1A1F2B] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: 2-Column Timeline + Read-only Preview / Diff / Storage */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* LEFT: Revision Timeline + Manual Checkpoint */}
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-[#232732] flex flex-col min-h-0 max-h-[38dvh] lg:max-h-none bg-[#FAFAFA] dark:bg-[#0E1117]">
            {/* Manual Checkpoint Bar */}
            <form
              onSubmit={handleSubmitCheckpoint}
              className="p-3 border-b border-slate-200 dark:border-[#232732] flex items-center gap-1.5 shrink-0"
            >
              <input
                type="text"
                value={checkpointLabel}
                onChange={(e) => setCheckpointLabel(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Label checkpoint baru (opsional)...'
                    : 'New checkpoint label (optional)...'
                }
                aria-label={lang === 'id' ? 'Label checkpoint versi baru' : 'New version checkpoint label'}
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                disabled={creatingCheckpoint || loading}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {creatingCheckpoint ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5" />
                )}
                <span>{lang === 'id' ? 'Simpan Titik' : 'Checkpoint'}</span>
              </button>
            </form>

            {/* Category Filters */}
            <div className="px-3 py-2 border-b border-slate-200 dark:border-[#232732] flex items-center gap-1 overflow-x-auto shrink-0">
              {(
                [
                  ['all', lang === 'id' ? 'Semua' : 'All'],
                  ['blocks', lang === 'id' ? 'Blok' : 'Blocks'],
                  ['code', lang === 'id' ? 'Kode' : 'Code'],
                  ['design', lang === 'id' ? 'Desain' : 'Design'],
                  ['content', lang === 'id' ? 'Konten' : 'Content'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    filter === key
                      ? 'bg-slate-900 text-white dark:bg-blue-600'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-[#1A1F2B]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Revision List */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80 dark:divide-[#232732]">
              {loading && orderedRevisions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{lang === 'id' ? 'Memuat riwayat CoW...' : 'Loading CoW history...'}</span>
                </div>
              ) : filteredRevisions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  {lang === 'id'
                    ? 'Belum ada revisi pada kategori ini.'
                    : 'No revisions in this category yet.'}
                </div>
              ) : (
                filteredRevisions.map((rev) => {
                  const isSelected = activeRevision?.versionNumber === rev.versionNumber;
                  const isLatest = rev.versionNumber === latestVersion;
                  return (
                    <button
                      key={rev.id}
                      type="button"
                      onClick={() => setSelectedVersionState(rev.versionNumber)}
                      className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/30'
                          : 'hover:bg-slate-100/80 dark:hover:bg-[#161B24]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                            v{rev.versionNumber}
                          </span>
                          <span className="text-[11px] font-medium text-blue-700 dark:text-blue-400 truncate">
                            {getActionLabel(rev.actionType, lang)}
                          </span>
                          {isLatest && (
                            <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-400 shrink-0">
                              · {lang === 'id' ? 'Aktif' : 'Latest'}
                            </span>
                          )}
                          {(rev.coalescedCount ?? 1) > 1 && (
                            <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 shrink-0 tabular-nums">
                              · ×{rev.coalescedCount}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                          {formatRevisionTime(rev.createdAt, lang)}
                        </span>
                      </div>

                      <div className="mt-1 text-xs text-slate-700 dark:text-slate-200 line-clamp-2">
                        {rev.summary}
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="truncate">{rev.actorEmail}</span>
                        <span className="whitespace-nowrap shrink-0">
                          +{formatBytesShort(rev.addedBytes)} / -{formatBytesShort(rev.removedBytes)}{' '}
                          ·{' '}
                          {rev.storageTier === 'r2_gzip'
                            ? 'Arsip Gzip R2'
                            : rev.storageTier === 'master_base'
                              ? 'Master Base'
                              : 'Hot Delta'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* RIGHT: Read-Only Visual Preview / Diff / Storage Stats */}
          <section className="lg:col-span-8 flex flex-col min-h-0 overflow-hidden bg-white dark:bg-[#13161C]">
            {/* Pane Tabs & Viewport Toggle */}
            <div className="px-4 py-2 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26]">
                {(
                  [
                    ['preview', Eye, lang === 'id' ? 'Pratinjau Baca-Saja' : 'Read-Only Preview'],
                    ['diff', GitCompare, lang === 'id' ? 'Diff Perubahan' : 'Field Diff'],
                    ['storage', HardDrive, lang === 'id' ? 'Penyimpanan CoW & Gzip R2' : 'CoW & R2 Storage'],
                  ] as const
                ).map(([tabKey, Icon, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setPaneTab(tabKey)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      paneTab === tabKey
                        ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {paneTab === 'preview' && (
                <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26]">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    aria-label="Desktop preview"
                    className={`p-1 rounded-md cursor-pointer ${
                      previewViewport === 'desktop'
                        ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    aria-label="Mobile preview"
                    className={`p-1 rounded-md cursor-pointer ${
                      previewViewport === 'mobile'
                        ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Active Pane Body */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {paneTab === 'preview' && (
                <div className="flex flex-col h-full">
                  <div className="px-4 py-2 bg-slate-50 dark:bg-[#0E1117] border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                    <span className="inline-flex items-center gap-1.5 font-mono truncate tabular-nums">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span>
                        {lang === 'id'
                          ? `Pratinjau Baca-Saja · Versi v${activeRevision?.versionNumber ?? latestVersion}`
                          : `Read-Only Preview · Version v${activeRevision?.versionNumber ?? latestVersion}`}
                      </span>
                      {activeRevision && (
                        <span className="text-slate-400">
                          · {activeRevision.snapshotHash.slice(0, 12)}
                        </span>
                      )}
                    </span>
                    <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                      {previewSite.blocks.length} blok · {previewSite.posts.length} artikel ·{' '}
                      {previewSite.products.length} produk
                    </span>
                  </div>

                  {loadingPreviewVersion !== null ? (
                    <div className="flex-1 flex items-center justify-center gap-2 p-8 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {lang === 'id'
                          ? `Mendekompresi arsip Gzip R2 untuk v${loadingPreviewVersion}...`
                          : `Decompressing R2 Gzip archive for v${loadingPreviewVersion}...`}
                      </span>
                    </div>
                  ) : (
                    <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-slate-100/70 dark:bg-[#0B0D11]">
                      <div
                        className={`mx-auto rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden shadow-xs pointer-events-none select-none ${
                          previewViewport === 'mobile' ? 'max-w-[390px]' : 'max-w-full'
                        }`}
                      >
                        <TenantSiteRenderer site={previewSite} compactFrame />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {paneTab === 'diff' && (
                <div className="p-4 space-y-3">
                  {activeRevision?.versionNumber === 1 ? (
                    <div className="p-4 rounded-lg border border-slate-200 dark:border-[#232732] bg-slate-50 dark:bg-[#0E1117] text-xs text-slate-600 dark:text-slate-300">
                      {lang === 'id'
                        ? 'Versi v1 adalah Baseline Master Snapshot pertama. Semua revisi setelahnya (v2..vN) hanya menyimpan perubahan byte inkremental di atas v1.'
                        : 'Version v1 is the initial Master Base Snapshot. All subsequent revisions store only incremental field deltas.'}
                    </div>
                  ) : diffEntries.length === 0 ? (
                    <div className="p-4 rounded-lg border border-slate-200 dark:border-[#232732] bg-slate-50 dark:bg-[#0E1117] text-xs text-slate-600 dark:text-slate-300 space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {lang === 'id'
                          ? `Jejak Path Berubah pada v${activeRevision?.versionNumber ?? 1}`
                          : `Changed Paths in v${activeRevision?.versionNumber ?? 1}`}
                      </div>
                      <div className="font-mono text-[11px]">
                        {(activeRevision?.changedPaths ?? []).join(', ') || 'Tidak ada perubahan field.'}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                        v{(activeRevision?.versionNumber ?? 2) - 1} → v{activeRevision?.versionNumber}{' '}
                        · {diffEntries.length} field berubah
                      </div>
                      {diffEntries.map((entry) => (
                        <div
                          key={entry.field}
                          className="p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0E1117] space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">
                              {entry.label}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                              {entry.byteDelta >= 0 ? '+' : ''}
                              {formatBytesShort(entry.byteDelta)}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
                            <div className="p-2 rounded bg-red-500/5 border border-red-500/20 text-slate-700 dark:text-slate-300 break-words">
                              <div className="text-[10px] text-red-600 dark:text-red-400 mb-0.5">
                                Sebelum
                              </div>
                              {entry.beforePreview}
                            </div>
                            <div className="p-2 rounded bg-emerald-500/5 border border-emerald-500/20 text-slate-700 dark:text-slate-300 break-words">
                              <div className="text-[10px] text-emerald-700 dark:text-emerald-400 mb-0.5">
                                Sesudah
                              </div>
                              {entry.afterPreview}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {paneTab === 'storage' && (
                <div className="p-4 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0E1117]">
                      <div className="text-[11px] text-slate-500">Total Revisi</div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {storageMetrics.totalRevisions}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                        {storageMetrics.hotCount} Hot · {storageMetrics.coldCount} Gzip R2
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0E1117]">
                      <div className="text-[11px] text-slate-500">Ukuran Tersimpan CoW</div>
                      <div className="text-lg font-bold font-mono text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
                        {formatBytesShort(storageMetrics.storedBytes)}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                        Delta + Gzip
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0E1117]">
                      <div className="text-[11px] text-slate-500">Jika Snapshot Penuh</div>
                      <div className="text-lg font-bold font-mono text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {formatBytesShort(storageMetrics.rawBytes)}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">Estimasi non-CoW</div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0E1117]">
                      <div className="text-[11px] text-slate-500">Efisiensi Ruang</div>
                      <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                        {storageMetrics.savingsPct}%
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">Btrfs-style CoW</div>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0E1117] space-y-1 text-xs">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      Master Base Digest (v{history?.masterBaseVersion ?? 1})
                    </div>
                    <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">
                      {history?.masterBaseHash ?? '-'}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <Archive className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>
                        {lang === 'id'
                          ? `Arsip Gzip Cloudflare R2 (${history?.archiveChunks.length ?? 0} bundel)`
                          : `Cloudflare R2 Gzip Archives (${history?.archiveChunks.length ?? 0} chunks)`}
                      </span>
                    </div>
                    {!history || history.archiveChunks.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'id'
                          ? 'Semua revisi saat ini masih berada pada Hot Delta Tier (< 25 revisi). Revisi lama otomatis dikompresi Gzip ke Cloudflare R2 begitu melewati batas Hot Tier tanpa batas jumlah riwayat.'
                          : 'All revisions are currently in the Hot Delta Tier (< 25 revisions). Older revisions automatically Gzip-archive to Cloudflare R2 with unlimited retention.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-[#232732] rounded-lg border border-slate-200 dark:border-[#232732]">
                        {history.archiveChunks.map((chunk) => (
                          <div
                            key={chunk.archiveKey}
                            className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums"
                          >
                            <div className="min-w-0">
                              <div className="text-slate-900 dark:text-white truncate">
                                v{chunk.fromVersion}–v{chunk.toVersion} ({chunk.revisionCount} revisi)
                              </div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {chunk.archiveKey}
                              </div>
                            </div>
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                              {formatBytesShort(chunk.gzipBytes)} Gzip (dari{' '}
                              {formatBytesShort(chunk.rawBytes)})
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0E1117] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 min-w-0">
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {activeRevision
                ? lang === 'id'
                  ? `Dipilih: v${activeRevision.versionNumber} — ${activeRevision.summary}`
                  : `Selected: v${activeRevision.versionNumber} — ${activeRevision.summary}`
                : lang === 'id'
                  ? 'Pilih salah satu revisi untuk pratinjau atau pemulihan.'
                  : 'Select any revision to preview or restore.'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'id' ? 'Tutup' : 'Close'}
            </button>
            <button
              type="button"
              disabled={
                restoring ||
                !activeRevision ||
                activeRevision.versionNumber === latestVersion
              }
              onClick={() => {
                if (activeRevision) {
                  void onRestoreVersion(activeRevision.versionNumber);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {restoring ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              <span>
                {restoring
                  ? lang === 'id'
                    ? 'Memulihkan...'
                    : 'Restoring...'
                  : activeRevision?.versionNumber === latestVersion
                    ? lang === 'id'
                      ? `Sedang di Versi Terbaru (v${latestVersion})`
                      : `Viewing Latest (v${latestVersion})`
                    : lang === 'id'
                      ? `Pulihkan ke Versi v${activeRevision?.versionNumber ?? 1}`
                      : `Restore to Version v${activeRevision?.versionNumber ?? 1}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
