'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  FileAudio,
  FileText,
  Globe,
  Image as ImageIcon,
  PenLine,
  RefreshCw,
  RotateCcw,
  Store,
  Trash2,
} from 'lucide-react';
import { formatBytesCompact } from '@/lib/imageCompressor';
import { EMPTY_TRASH_CONFIRMATION_PHRASE } from '@/lib/recycleBin';
import type { Language, SiteMediaAsset, SiteProject } from '@/lib/types';
import { ConfirmDialog } from './ConfirmDialog';

interface TrashedSite extends SiteProject {
  daysRemaining?: number;
}

interface TrashedMedia extends SiteMediaAsset {
  daysRemaining?: number;
}

interface RecycleBinViewProps {
  lang: Language;
  actorEmail: string;
  getAuthHeaders: () => Promise<Record<string, string>>;
  onSiteRestored: (site: SiteProject) => void;
  onMediaRestored: (asset: SiteMediaAsset) => void;
  onTrashCountChanged: (count: number) => void;
  onNotify: (msg: string) => void;
}

export function RecycleBinView({
  lang,
  actorEmail,
  getAuthHeaders,
  onSiteRestored,
  onMediaRestored,
  onTrashCountChanged,
  onNotify,
}: RecycleBinViewProps) {
  const [sites, setSites] = useState<TrashedSite[]>([]);
  const [media, setMedia] = useState<TrashedMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [emptyBusy, setEmptyBusy] = useState(false);
  const [emptyModalOpen, setEmptyModalOpen] = useState(false);
  const [purgeTarget, setPurgeTarget] = useState<{
    itemType: 'site' | 'media';
    id: string;
    label: string;
  } | null>(null);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/trash', {
        headers,
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        sites?: TrashedSite[];
        media?: TrashedMedia[];
        totalItems?: number;
      };
      const nextSites = data.sites ?? [];
      const nextMedia = data.media ?? [];
      setSites(nextSites);
      setMedia(nextMedia);
      onTrashCountChanged(nextSites.length + nextMedia.length);
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders, onTrashCountChanged]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadTrash();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadTrash, actorEmail]);

  const handleRestore = async (itemType: 'site' | 'media', id: string) => {
    setBusyId(id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/trash', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore', itemType, id }),
      });
      const data = (await res.json()) as {
        site?: SiteProject;
        asset?: SiteMediaAsset;
        error?: string;
      };
      if (!res.ok) {
        onNotify(data.error ?? 'Gagal memulihkan item.');
        return;
      }
      if (itemType === 'site' && data.site) {
        setSites((prev) => {
          const next = prev.filter((s) => s.id !== id);
          onTrashCountChanged(next.length + media.length);
          return next;
        });
        onSiteRestored(data.site);
        onNotify(
          lang === 'id'
            ? `Situs "${data.site.name}" berhasil dipulihkan.`
            : `Site "${data.site.name}" restored.`
        );
      } else if (itemType === 'media' && data.asset) {
        setMedia((prev) => {
          const next = prev.filter((m) => m.id !== id);
          onTrashCountChanged(sites.length + next.length);
          return next;
        });
        onMediaRestored(data.asset);
        onNotify(
          lang === 'id'
            ? `Aset "${data.asset.filename}" berhasil dipulihkan.`
            : `Asset "${data.asset.filename}" restored.`
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const handlePurgeOne = async (target: { itemType: 'site' | 'media'; id: string; label: string }) => {
    setBusyId(target.id);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/trash', {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'purge_one',
          itemType: target.itemType,
          id: target.id,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error ?? 'Gagal menghapus permanen.');
        return;
      }
      if (target.itemType === 'site') {
        setSites((prev) => {
          const next = prev.filter((s) => s.id !== target.id);
          onTrashCountChanged(next.length + media.length);
          return next;
        });
      } else {
        setMedia((prev) => {
          const next = prev.filter((m) => m.id !== target.id);
          onTrashCountChanged(sites.length + next.length);
          return next;
        });
      }
      setPurgeTarget(null);
      onNotify(
        lang === 'id'
          ? `"${target.label}" dihapus permanen dari database & penyimpanan.`
          : `"${target.label}" permanently deleted from database & storage.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyTrash = async (typedPhrase?: string) => {
    setEmptyBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/trash', {
        method: 'DELETE',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmationText: typedPhrase ?? '' }),
      });
      const data = (await res.json()) as {
        purgedSitesCount?: number;
        purgedMediaCount?: number;
        error?: string;
      };
      if (!res.ok) {
        onNotify(data.error ?? 'Gagal mengosongkan Recycle Bin.');
        return;
      }
      setSites([]);
      setMedia([]);
      onTrashCountChanged(0);
      setEmptyModalOpen(false);
      onNotify(
        lang === 'id'
          ? `Recycle Bin dikosongkan (${data.purgedSitesCount ?? 0} situs & ${data.purgedMediaCount ?? 0} aset dihapus permanen dari DB/KV/R2).`
          : `Recycle Bin emptied (${data.purgedSitesCount ?? 0} sites & ${data.purgedMediaCount ?? 0} assets permanently removed from DB/KV/R2).`
      );
    } finally {
      setEmptyBusy(false);
    }
  };

  const totalCount = sites.length + media.length;
  const totalMediaTrashBytes = media.reduce((sum, m) => sum + (m.compressedBytes || 0), 0);

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="font-mono text-xs text-red-600 dark:text-red-400">
            RECYCLE BIN · RETENTION 14 DAYS
          </p>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Recycle Bin — Situs & Aset Media' : 'Recycle Bin — Sites & Media Assets'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
            {lang === 'id'
              ? 'Item yang dihapus dari Go-Blog, VZ Web Builder, VZ Business, dan Manajer Aset disimpan sementara selama 14 hari sebelum dihapus otomatis secara permanen dari Database (D1), Routing (KV), dan Storage (R2).'
              : 'Items deleted from Go-Blog, VZ Web Builder, VZ Business, and Media Manager are retained for 14 days before automatic permanent removal from D1 Database, KV Routing, and R2 Storage.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadTrash()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{lang === 'id' ? 'Muat Ulang' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            disabled={totalCount === 0}
            onClick={() => setEmptyModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{lang === 'id' ? 'Kosongkan Recycle Bin' : 'Empty Recycle Bin'}</span>
          </button>
        </div>
      </div>

      {/* Summary Banner */}
      <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <p className="leading-relaxed">
            {lang === 'id'
              ? 'Subdomain situs di dalam Recycle Bin ditahan selama 14 hari agar tidak dapat diambil alih orang lain selama masa pemulihan. Mengosongkan Recycle Bin akan menghapus data permanen dan melepaskan kuota penyimpanan.'
              : 'Site subdomains in the Recycle Bin are held for 14 days to prevent takeover during recovery. Emptying the Recycle Bin permanently deletes data and frees storage quota.'}
          </p>
        </div>
        <div className="font-mono text-xs tabular-nums text-amber-900 dark:text-amber-200 shrink-0 whitespace-nowrap">
          {totalCount} item · {formatBytesCompact(totalMediaTrashBytes)}
        </div>
      </div>

      {loading ? (
        <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="h-12 rounded-lg bg-slate-100 dark:bg-[#1A1F2B] animate-pulse" />
          ))}
        </div>
      ) : totalCount === 0 ? (
        <div className="p-12 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center space-y-2">
          <Trash2 className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Recycle Bin Kosong' : 'Recycle Bin is Empty'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {lang === 'id'
              ? 'Tidak ada situs atau aset media yang sedang menunggu penghapusan permanen.'
              : 'There are no sites or media assets pending permanent deletion.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Trashed Sites across Go-Blog, VZ Builder, VZ Business */}
          {sites.length > 0 && (
            <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0F1218] flex items-center justify-between">
                <h2 className="font-display text-xs font-bold text-slate-800 dark:text-slate-200">
                  {lang === 'id'
                    ? `Situs Terhapus (${sites.length})`
                    : `Deleted Sites (${sites.length})`}
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Go-Blog · VZ Builder · VZ Business
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-[#1E232E]">
                {sites.map((site) => {
                  const Icon =
                    site.service === 'blog'
                      ? PenLine
                      : site.service === 'business'
                        ? Store
                        : Globe;
                  const days = site.daysRemaining ?? 14;
                  return (
                    <div
                      key={site.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#1C212E] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {site.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {site.hostname}
                          </div>
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                            <Clock className="w-3 h-3" />
                            <span>
                              {lang === 'id'
                                ? `Terhapus otomatis dalam ${days} hari`
                                : `Auto-purges in ${days} days`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === site.id}
                          onClick={() => void handleRestore('site', site.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{lang === 'id' ? 'Pulihkan' : 'Restore'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === site.id}
                          onClick={() =>
                            setPurgeTarget({
                              itemType: 'site',
                              id: site.id,
                              label: `${site.name} (${site.hostname})`,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'id' ? 'Hapus Permanen' : 'Delete Permanently'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Trashed Media Assets */}
          {media.length > 0 && (
            <section className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0F1218] flex items-center justify-between">
                <h2 className="font-display text-xs font-bold text-slate-800 dark:text-slate-200">
                  {lang === 'id'
                    ? `Aset Media Terhapus (${media.length})`
                    : `Deleted Media Assets (${media.length})`}
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {formatBytesCompact(totalMediaTrashBytes)}
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-[#1E232E]">
                {media.map((asset) => {
                  const Icon =
                    asset.assetKind === 'audio' || asset.mimeType.startsWith('audio/')
                      ? FileAudio
                      : asset.assetKind === 'pdf'
                        ? FileText
                        : ImageIcon;
                  const days = asset.daysRemaining ?? 14;
                  return (
                    <div
                      key={asset.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-[#1C212E] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {asset.filename}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {formatBytesCompact(asset.compressedBytes)} · {asset.mimeType}
                          </div>
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400 font-mono tabular-nums">
                            <Clock className="w-3 h-3" />
                            <span>
                              {lang === 'id'
                                ? `Terhapus permanen dalam ${days} hari`
                                : `Auto-purges in ${days} days`}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyId === asset.id}
                          onClick={() => void handleRestore('media', asset.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/50 text-xs font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{lang === 'id' ? 'Pulihkan' : 'Restore'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === asset.id}
                          onClick={() =>
                            setPurgeTarget({
                              itemType: 'media',
                              id: asset.id,
                              label: asset.filename,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-medium cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'id' ? 'Hapus Permanen' : 'Delete Permanently'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Single-item Cancel / Yes Permanent Delete Confirmation */}
      <ConfirmDialog
        key={purgeTarget ? `purge-${purgeTarget.id}` : 'purge-closed'}
        isOpen={Boolean(purgeTarget)}
        title={lang === 'id' ? 'Hapus Permanen Sekarang?' : 'Permanently Delete Now?'}
        description={
          lang === 'id'
            ? `"${purgeTarget?.label ?? ''}" akan dihapus permanen dari Database (D1), Routing (KV), dan Penyimpanan (R2). Tindakan ini tidak dapat dibatalkan.`
            : `"${purgeTarget?.label ?? ''}" will be permanently erased from D1 Database, KV Routing, and R2 Storage. This action cannot be undone.`
        }
        confirmLabel={lang === 'id' ? 'Ya, Hapus Permanen' : 'Yes, Delete Permanently'}
        cancelLabel={lang === 'id' ? 'Batal' : 'Cancel'}
        busy={Boolean(purgeTarget && busyId === purgeTarget.id)}
        onCancel={() => setPurgeTarget(null)}
        onConfirm={() => {
          if (purgeTarget) void handlePurgeOne(purgeTarget);
        }}
      />

      {/* GitHub-Style Typed Confirmation Modal for Emptying Recycle Bin */}
      <ConfirmDialog
        key={emptyModalOpen ? 'empty-open' : 'empty-closed'}
        isOpen={emptyModalOpen}
        title={
          lang === 'id'
            ? 'Kosongkan Seluruh Recycle Bin?'
            : 'Empty Entire Recycle Bin?'
        }
        description={
          lang === 'id'
            ? `Semua ${sites.length} situs dan ${media.length} aset media (${formatBytesCompact(totalMediaTrashBytes)}) di Recycle Bin akan dihapus permanen dari Database (D1), Routing (KV), dan Cloudflare R2. Data tidak dapat dipulihkan lagi.`
            : `All ${sites.length} sites and ${media.length} media assets (${formatBytesCompact(totalMediaTrashBytes)}) in the Recycle Bin will be permanently erased from D1, KV, and R2. This cannot be undone.`
        }
        requiredTypedPhrase={EMPTY_TRASH_CONFIRMATION_PHRASE}
        confirmLabel={
          lang === 'id' ? 'Hapus Permanen Semua' : 'Permanently Delete All'
        }
        cancelLabel={lang === 'id' ? 'Batal' : 'Cancel'}
        busy={emptyBusy}
        onCancel={() => setEmptyModalOpen(false)}
        onConfirm={(typed) => void handleEmptyTrash(typed)}
      />
    </div>
  );
}
