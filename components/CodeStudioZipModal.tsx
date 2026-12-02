'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileCode2,
  FileDiff,
  FolderArchive,
  GitBranch,
  History,
  Layers,
  Loader2,
  Lock,
  Pencil,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  applyImportPlanToSite,
  buildExportEntriesForMode,
  generateAutoNumberedPath,
  isProtectedSystemConfigPath,
  planImportReconciliation,
  type CodeStudioExportMode,
  type ImportConflictStrategy,
  type ImportReconciliationItem,
  type IncomingTransferFile,
} from '@/lib/codeStudioTransfer';
import { buildSiteVirtualFileTree } from '@/lib/siteVirtualFs';
import type { SiteMediaAsset, SiteProject } from '@/lib/types';
import { createZipArchive, extractZipArchive } from '@/lib/zipCodec';

export interface CodeStudioZipModalProps {
  open: boolean;
  initialTab?: 'export' | 'import';
  site: SiteProject;
  allMedia: SiteMediaAsset[];
  isDark: boolean;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onCreateCowSnapshot?: (site: SiteProject, summary: string) => Promise<boolean>;
  onApplySite: (nextSite: SiteProject, statusMessage: string) => void;
  onClose: () => void;
  /** Optional preloaded incoming files (e.g. from GitHub Pull -> Diff & Rename flow) */
  initialIncomingFiles?: IncomingTransferFile[] | null;
  initialSourceLabel?: string | null;
  onImportCommitted?: (meta: { appliedCount: number; renamedCount: number }) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function triggerBlobDownload(bytes: Uint8Array, filename: string, mime = 'application/zip'): void {
  const safeCopy = new Uint8Array(bytes.byteLength);
  safeCopy.set(bytes);
  const blob = new Blob([safeCopy], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export default function CodeStudioZipModal({
  open,
  initialTab = 'export',
  site,
  allMedia,
  isDark,
  getAuthHeaders,
  onCreateCowSnapshot,
  onApplySite,
  onClose,
  initialIncomingFiles,
  initialSourceLabel,
  onImportCommitted,
}: CodeStudioZipModalProps) {
  const initialPlan = useMemo(
    () =>
      initialIncomingFiles && initialIncomingFiles.length > 0
        ? planImportReconciliation(site, allMedia, initialIncomingFiles)
        : [],
    [initialIncomingFiles, site, allMedia]
  );

  const [activeTab, setActiveTab] = useState<'export' | 'import'>(
    initialIncomingFiles && initialIncomingFiles.length > 0 ? 'import' : initialTab
  );
  const [exportBusyMode, setExportBusyMode] = useState<CodeStudioExportMode | null>(null);
  const [minifyServerBuild, setMinifyServerBuild] = useState(true);
  const [exportFeedback, setExportFeedback] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
    meta?: string;
  } | null>(null);

  // Import state
  const [importStrategy, setImportStrategy] = useState<ImportConflictStrategy>('diff_review');
  const [autoSnapshotBeforeApply, setAutoSnapshotBeforeApply] = useState(true);
  const [importSourceLabel, setImportSourceLabel] = useState<string>(
    initialIncomingFiles && initialIncomingFiles.length > 0
      ? initialSourceLabel || 'GitHub Pull'
      : ''
  );
  const [reconcileItems, setReconcileItems] = useState<ImportReconciliationItem[]>(initialPlan);
  const [skippedUnsafePaths, setSkippedUnsafePaths] = useState<string[]>([]);
  const [expandedDiffIds, setExpandedDiffIds] = useState<Record<string, boolean>>(() => {
    const firstConflict = initialPlan.find((item) => item.status === 'conflict');
    return firstConflict ? { [firstConflict.id]: true } : {};
  });
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const zipInputRef = useRef<HTMLInputElement>(null);
  const looseFilesInputRef = useRef<HTMLInputElement>(null);

  const currentTreePaths = useMemo(() => {
    const snap = buildSiteVirtualFileTree(site, allMedia);
    return new Set(snap.files.map((f) => f.path));
  }, [site, allMedia]);

  const exportPreviews = useMemo(() => {
    const raw = buildExportEntriesForMode(site, allMedia, 'raw_tree');
    const dist = buildExportEntriesForMode(site, allMedia, 'static_dist');
    const combined = buildExportEntriesForMode(site, allMedia, 'combined_src_dist', {
      minify: minifyServerBuild,
    });
    return { raw, dist, combined };
  }, [site, allMedia, minifyServerBuild]);

  if (!open) return null;

  const surfaceCls = isDark
    ? 'bg-[#0F1218] border-[#262B36] text-[#F1F5F9]'
    : 'bg-white border-slate-200 text-slate-900';
  const cardCls = isDark
    ? 'bg-[#151922] border-[#262B36]'
    : 'bg-slate-50 border-slate-200';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';

  const handleBrowserExport = async (mode: 'raw_tree' | 'static_dist') => {
    setExportBusyMode(mode);
    setExportFeedback(null);
    try {
      const started = performance.now();
      const bundle = buildExportEntriesForMode(site, allMedia, mode, {
        minify: mode === 'static_dist' ? minifyServerBuild : false,
        builtOnServer: false,
      });
      const zipBytes = await createZipArchive(bundle.entries);
      triggerBlobDownload(zipBytes, bundle.filename);
      const elapsedMs = Math.max(1, Math.round(performance.now() - started));
      setExportFeedback({
        kind: 'success',
        text: `Berhasil mengunduh ${bundle.filename} langsung dari browser.`,
        meta: `${bundle.totalFiles} berkas · ${formatBytes(zipBytes.byteLength)} · ${elapsedMs} ms · Terisolasi 100% situs ${site.hostname}`,
      });
    } catch (err) {
      setExportFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat arsip ZIP di browser.',
      });
    } finally {
      setExportBusyMode(null);
    }
  };

  const handleServerIsolatedBuildExport = async (
    mode: 'server_dist_only' | 'combined_src_dist'
  ) => {
    setExportBusyMode(mode);
    setExportFeedback(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(getAuthHeaders ? await getAuthHeaders() : {}),
      };
      const controller = new AbortController();
      const timeoutHandle = window.setTimeout(() => controller.abort(), 28_000);
      const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/build-export`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          mode,
          minify: minifyServerBuild,
          siteSnapshot: site,
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timeoutHandle);

      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: string;
          hint?: string;
        };
        const isCpuTimeout = res.status === 502 || res.status === 503 || res.status === 504;
        throw new Error(
          errPayload.error ||
            (isCpuTimeout
              ? `Server Workers mengalami batas waktu CPU (${res.status} / error 1102/1182). Gunakan paket Cloudflare Workers Paid (CPU time 30s–5 menit) atau klik opsi Browser ZIP di atas.`
              : `Server build gagal (${res.status}).`)
        );
      }

      const buf = new Uint8Array(await res.arrayBuffer());
      const disp = res.headers.get('content-disposition') || '';
      const fnMatch = /filename="([^"]+)"/.exec(disp);
      const filename =
        fnMatch?.[1] ||
        `${site.hostname.replace(/\./g, '-')}-${mode === 'server_dist_only' ? 'server-dist' : 'src-plus-dist'}.zip`;
      const buildMs = res.headers.get('x-vz-build-ms') || '-';
      const fileCount = res.headers.get('x-vz-build-files') || '-';
      const isolated = res.headers.get('x-vz-build-isolated') === 'true';

      triggerBlobDownload(buf, filename);
      setExportFeedback({
        kind: 'success',
        text: `Server Build Terisolasi selesai — ${filename} sedang diunduh.`,
        meta: `${fileCount} berkas · ${formatBytes(buf.byteLength)} · ${buildMs} ms server · ${
          isolated ? 'Terverifikasi 100% terisolasi khusus situs ini' : 'Build siap'
        }`,
      });
    } catch (err) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      setExportFeedback({
        kind: 'error',
        text: isAbort
          ? 'Permintaan server build melewati batas waktu. Pada Cloudflare Workers Free, CPU limit ketat (error 1102/1182) — gunakan Cloudflare Workers Paid (30s–5 menit) atau klik unduhan Browser ZIP.'
          : err instanceof Error
            ? err.message
            : 'Gagal menjalankan server build terisolasi.',
      });
    } finally {
      setExportBusyMode(null);
    }
  };

  const handleZipFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    setImportBusy(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { files, skippedUnsafePaths: skipped } = await extractZipArchive(bytes);
      const incoming: IncomingTransferFile[] = files.map((f) => ({
        path: f.path,
        content: f.text,
        byteSize: f.byteSize,
      }));
      const planned = planImportReconciliation(site, allMedia, incoming);
      setReconcileItems(planned);
      setSkippedUnsafePaths(skipped);
      setImportSourceLabel(`Arsip ZIP: ${file.name} (${files.length} berkas teks)`);
      const firstConflict = planned.find((item) => item.status === 'conflict');
      setExpandedDiffIds(firstConflict ? { [firstConflict.id]: true } : {});
      if (planned.length === 0) {
        setImportError(
          'Tidak ditemukan berkas kode/konten teks yang cocok di dalam arsip ZIP tersebut.'
        );
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengekstrak berkas .zip.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleLooseFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    e.target.value = '';
    setImportError(null);
    setImportBusy(true);
    try {
      const incoming: IncomingTransferFile[] = [];
      for (const file of files.slice(0, 60)) {
        const text = await file.text();
        if (text.includes('\0')) continue;
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        incoming.push({ path: rel, content: text, byteSize: file.size });
      }
      const planned = planImportReconciliation(site, allMedia, incoming);
      setReconcileItems(planned);
      setSkippedUnsafePaths([]);
      setImportSourceLabel(`${files.length} Berkas Satuan`);
      const firstConflict = planned.find((item) => item.status === 'conflict');
      setExpandedDiffIds(firstConflict ? { [firstConflict.id]: true } : {});
      if (planned.length === 0) {
        setImportError('Tidak ada berkas teks valid yang dipilih.');
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal membaca berkas unggahan.');
    } finally {
      setImportBusy(false);
    }
  };

  const updateItem = (id: string, patch: Partial<ImportReconciliationItem>) => {
    setReconcileItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleAutoNumberSingle = (itemId: string) => {
    setReconcileItems((prev) => {
      const occupied = new Set<string>(currentTreePaths);
      for (const item of prev) {
        if (item.id !== itemId) occupied.add(item.targetPath);
      }
      return prev.map((item) => {
        if (item.id !== itemId || item.readOnlyBlocked) return item;
        const nextPath = generateAutoNumberedPath(item.targetPath, occupied);
        return {
          ...item,
          targetPath: nextPath,
          action: 'rename_new',
        };
      });
    });
  };

  const handleAutoNumberAllConflicts = () => {
    setReconcileItems((prev) => {
      const occupied = new Set<string>(currentTreePaths);
      for (const item of prev) {
        occupied.add(item.targetPath);
      }
      return prev.map((item) => {
        if (item.readOnlyBlocked || item.status !== 'conflict') return item;
        const nextPath = generateAutoNumberedPath(item.targetPath, occupied);
        occupied.add(nextPath);
        return {
          ...item,
          targetPath: nextPath,
          action: 'rename_new',
        };
      });
    });
  };

  const handleCommitImport = async () => {
    if (reconcileItems.length === 0) return;
    setImportBusy(true);
    setImportError(null);
    try {
      let snapshotCreated = false;
      if (autoSnapshotBeforeApply && onCreateCowSnapshot) {
        snapshotCreated = await onCreateCowSnapshot(
          site,
          `Auto-snapshot sebelum impor (${importSourceLabel || 'ZIP/Berkas'})`
        );
      }

      const applied = applyImportPlanToSite(site, reconcileItems, importStrategy);
      if (applied.appliedCount === 0) {
        setImportError('Tidak ada berkas yang dipilih untuk diterapkan (semua dilewati).');
        setImportBusy(false);
        return;
      }

      const summaryMsg = [
        `Impor berhasil: ${applied.appliedCount} berkas diterapkan`,
        applied.renamedCount > 0 ? `${applied.renamedCount} di-rename baru` : '',
        applied.blockedProtectedCount > 0
          ? `${applied.blockedProtectedCount} berkas config/ dikunci & tetap utuh`
          : '',
        snapshotCreated ? 'Snapshot versi CoW otomatis tersimpan' : '',
      ]
        .filter(Boolean)
        .join(' · ');

      onApplySite(applied.nextSite, summaryMsg);
      onImportCommitted?.({
        appliedCount: applied.appliedCount,
        renamedCount: applied.renamedCount,
      });
      onClose();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal menerapkan berkas impor.');
    } finally {
      setImportBusy(false);
    }
  };

  const conflictCount = reconcileItems.filter(
    (i) => !i.readOnlyBlocked && i.status === 'conflict'
  ).length;
  const tamperedConfigItems = reconcileItems.filter((i) => i.configTampered);
  const protectedConfigCount = reconcileItems.filter((i) => i.readOnlyBlocked).length;
  const applicableCount = reconcileItems.filter((i) => {
    if (i.readOnlyBlocked || isProtectedSystemConfigPath(i.normalizedPath)) return false;
    const effectiveTarget =
      importStrategy === 'instant_overwrite' ? i.normalizedPath : i.targetPath;
    if (isProtectedSystemConfigPath(effectiveTarget)) return false;
    return importStrategy === 'instant_overwrite' || i.action !== 'skip';
  }).length;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="ZIP & File Transfer Studio"
      data-testid="code-studio-zip-modal"
    >
      <div
        className={`w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${surfaceCls}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b ${
            isDark ? 'border-[#262B36] bg-[#131720]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600/15 text-blue-500 flex items-center justify-center shrink-0">
              <FolderArchive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">
                ZIP, Static Build &amp; Impor Berkas — {site.hostname}
              </h2>
              <p className={`text-[11px] truncate ${mutedCls}`}>
                Ekspor 1:1 / Static Hosting / Server Build Terisolasi &amp; Impor Diff/Rename (Backup .vzbk tetap dipertahankan di Modul &amp; Add-on)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal ZIP & File"
            className={`p-1.5 rounded-lg border transition-colors ${
              isDark
                ? 'border-[#262B36] text-slate-400 hover:text-white hover:bg-[#1E2330]'
                : 'border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div
          className={`flex items-center gap-2 px-5 py-2.5 border-b ${
            isDark ? 'border-[#262B36] bg-[#10141C]' : 'border-slate-200 bg-white'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            data-testid="zip-modal-tab-export"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'export'
                ? 'bg-blue-600 text-white'
                : isDark
                  ? 'text-slate-300 hover:bg-[#1B202C]'
                  : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor ZIP &amp; Server Build
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            data-testid="zip-modal-tab-import"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeTab === 'import'
                ? 'bg-blue-600 text-white'
                : isDark
                  ? 'text-slate-300 hover:bg-[#1B202C]'
                  : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            Impor ZIP / Berkas Satuan
            {reconcileItems.length > 0 && (
              <span className="ml-1 px-1.5 py-0.5 rounded bg-white/20 text-[10px]">
                {reconcileItems.length}
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'export' ? (
            <>
              <div
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${cardCls}`}
              >
                <div className="flex items-center gap-2.5 text-xs">
                  <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                  <div>
                    <span className="font-semibold">Isolasi Tenant 100%:</span>{' '}
                    <span className={mutedCls}>
                      Setiap paket ZIP &amp; Server Build <code className="font-mono">dist/</code>{' '}
                      hanya merakit situs <strong>{site.hostname}</strong> (tidak pernah menyertakan kode builder atau situs pengguna lain).
                    </span>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={minifyServerBuild}
                    onChange={(e) => setMinifyServerBuild(e.target.checked)}
                    className="rounded border-slate-500 accent-blue-600"
                  />
                  Minifikasi HTML &amp; CSS pada dist/
                </label>
              </div>

              {/* 4 Export Mode Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* 1. Raw 1:1 Browser ZIP */}
                <div className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${cardCls}`}>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <FileCode2 className="w-4 h-4 text-sky-500" />
                        1. ZIP Mentah 1:1 (Virtual File Tree)
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-400">
                        Browser · Instan
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${mutedCls}`}>
                      Struktur folder <code className="font-mono">src/</code>,{' '}
                      <code className="font-mono">content/</code>, dan{' '}
                      <code className="font-mono">config/site.manifest.jsonl.txt</code> sama persis dengan File Tree. Cocok untuk edit offline di VS Code lalu diimpor balik.
                    </p>
                    <p className={`text-[11px] font-mono ${mutedCls}`}>
                      {exportPreviews.raw.totalFiles} berkas · ~{formatBytes(exportPreviews.raw.totalBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={exportBusyMode !== null}
                    onClick={() => handleBrowserExport('raw_tree')}
                    data-testid="export-btn-raw-tree"
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-50 transition-colors"
                  >
                    {exportBusyMode === 'raw_tree' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    Unduh ZIP 1:1 (Mentah)
                  </button>
                </div>

                {/* 2. Static Hosting Dist Browser ZIP */}
                <div className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${cardCls}`}>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Archive className="w-4 h-4 text-emerald-500" />
                        2. ZIP Static Hosting (dist/ Browser)
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                        Siap Hosting Luar
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${mutedCls}`}>
                      Paket mandiri berisi <code className="font-mono">index.html</code>,{' '}
                      <code className="font-mono">assets/theme.css</code>,{' '}
                      <code className="font-mono">assets/main.js</code>, halaman artikel/katalog,{' '}
                      <code className="font-mono">robots.txt</code> &amp;{' '}
                      <code className="font-mono">sitemap.xml</code>. Langsung unggah ke Cloudflare Pages, Netlify, Vercel, atau cPanel.
                    </p>
                    <p className={`text-[11px] font-mono ${mutedCls}`}>
                      {exportPreviews.dist.totalFiles} berkas · ~{formatBytes(exportPreviews.dist.totalBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={exportBusyMode !== null}
                    onClick={() => handleBrowserExport('static_dist')}
                    data-testid="export-btn-static-dist"
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50 transition-colors"
                  >
                    {exportBusyMode === 'static_dist' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    Unduh ZIP Static (Browser)
                  </button>
                </div>

                {/* 3. Server-Side Isolated Build: dist/ only */}
                <div className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${cardCls}`}>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Server className="w-4 h-4 text-violet-500" />
                        3. Server Build Terisolasi (dist/ Saja)
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-violet-500/15 text-violet-400">
                        Server-Side
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${mutedCls}`}>
                      Dirakit &amp; diminifikasi di server secara terisolasi hanya untuk situs Anda (bukan dist builder atau user lain). Mendukung header verifikasi{' '}
                      <code className="font-mono">X-VZ-Build-Isolated</code>.
                    </p>
                    <p className={`text-[11px] font-mono ${mutedCls}`}>
                      Output: dist/ siap deploy · Terautentikasi SSO
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={exportBusyMode !== null}
                    onClick={() => handleServerIsolatedBuildExport('server_dist_only')}
                    data-testid="export-btn-server-dist"
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50 transition-colors"
                  >
                    {exportBusyMode === 'server_dist_only' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Server className="w-3.5 h-3.5" />
                    )}
                    Build &amp; Unduh dist/ (Server)
                  </button>
                </div>

                {/* 4. Server-Side Isolated Combined: src/ + dist/ */}
                <div className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${cardCls}`}>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Layers className="w-4 h-4 text-amber-500" />
                        4. Gabungan Lengkap (src/ + dist/)
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-400">
                        Server Build + Mentah
                      </span>
                    </div>
                    <p className={`text-xs leading-relaxed ${mutedCls}`}>
                      Satu arsip <code className="font-mono">.zip</code> berisi kode mentah 1:1 (
                      <code className="font-mono">src/</code>, <code className="font-mono">content/</code>) sekaligus folder <code className="font-mono">dist/</code> hasil build terisolasi situs Anda.
                    </p>
                    <p className={`text-[11px] font-mono ${mutedCls}`}>
                      {exportPreviews.combined.totalFiles} berkas · ~{formatBytes(exportPreviews.combined.totalBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={exportBusyMode !== null}
                    onClick={() => handleServerIsolatedBuildExport('combined_src_dist')}
                    data-testid="export-btn-combined"
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-50 transition-colors"
                  >
                    {exportBusyMode === 'combined_src_dist' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Layers className="w-3.5 h-3.5" />
                    )}
                    Build &amp; Unduh Gabungan (src + dist)
                  </button>
                </div>
              </div>

              {exportFeedback && (
                <div
                  className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
                    exportFeedback.kind === 'success'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                      : exportFeedback.kind === 'error'
                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                        : 'border-blue-500/40 bg-blue-500/10 text-blue-300'
                  }`}
                >
                  {exportFeedback.kind === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <p className="font-medium">{exportFeedback.text}</p>
                    {exportFeedback.meta && <p className="opacity-80 font-mono text-[11px]">{exportFeedback.meta}</p>}
                  </div>
                </div>
              )}

              <div className={`rounded-xl border px-4 py-3 text-[11px] space-y-1 ${cardCls} ${mutedCls}`}>
                <p>
                  <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                    Catatan Performa Cloudflare Workers:
                  </strong>{' '}
                  Opsi Server Build telah dirancang ringan; bila suatu saat situs Anda sangat besar dan mengalami timeout / error 1102 atau 1182 di Workers Free, fitur ini otomatis lebih optimal pada <strong>Workers Paid (CPU time 30 detik – 5 menit)</strong>, dan Anda selalu bisa menggunakan opsi Browser ZIP kapan saja tanpa batas CPU server.
                </p>
                <p>
                  <strong className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                    Unduh File 1-per-1 &amp; Backup .vzbk:
                  </strong>{' '}
                  Untuk mengunduh berkas satuan, klik ikon unduh di setiap baris <em>FILE TREE</em> atau di header editor. Backup 5-Mode <code className="font-mono">.vzbk</code> tetap tersedia utuh di tab <em>Modul &amp; Add-on</em>.
                </p>
              </div>
            </>
          ) : (
            /* IMPORT TAB */
            <div className="space-y-4">
              {/* Upload Pickers */}
              <div className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${cardCls}`}>
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold">
                    Unggah Arsip .zip atau Berkas Satuan ke File Tree
                  </p>
                  <p className={`text-[11px] ${mutedCls}`}>
                    Mendukung arsip ZIP 1:1, arsip ZIP GitHub (otomatis membersihkan folder pembungkus), serta unggah banyak berkas sekaligus (.html, .css, .js, .md, .jsonl.txt).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={zipInputRef}
                    type="file"
                    accept=".zip,application/zip"
                    onChange={handleZipFilePicked}
                    className="hidden"
                  />
                  <input
                    ref={looseFilesInputRef}
                    type="file"
                    multiple
                    accept=".html,.htm,.css,.js,.ts,.md,.txt,.xml,.svg,.json"
                    onChange={handleLooseFilesPicked}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={importBusy}
                    onClick={() => zipInputRef.current?.click()}
                    data-testid="import-pick-zip-btn"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
                  >
                    <FolderArchive className="w-3.5 h-3.5" />
                    Pilih File .zip
                  </button>
                  <button
                    type="button"
                    disabled={importBusy}
                    onClick={() => looseFilesInputRef.current?.click()}
                    data-testid="import-pick-files-btn"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      isDark
                        ? 'border-[#333B4B] bg-[#1A1F2B] hover:bg-[#232938] text-slate-200'
                        : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Unggah Berkas Satuan
                  </button>
                </div>
              </div>

              {/* 3 Strategy Options */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => setImportStrategy('diff_review')}
                  data-testid="import-strategy-diff"
                  className={`text-left rounded-xl border p-3 transition-colors ${
                    importStrategy === 'diff_review'
                      ? 'border-blue-500 bg-blue-500/10'
                      : cardCls
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <FileDiff className="w-3.5 h-3.5 text-blue-500" />
                    1. Pratinjau Diff &amp; Pilih
                  </div>
                  <p className={`text-[11px] mt-1 ${mutedCls}`}>
                    Lihat diff baris (+ / -), pilih Terapkan, Lewati, atau Rename (Manual / Auto-Number) per berkas.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setImportStrategy('instant_overwrite')}
                  data-testid="import-strategy-overwrite"
                  className={`text-left rounded-xl border p-3 transition-colors ${
                    importStrategy === 'instant_overwrite'
                      ? 'border-amber-500 bg-amber-500/10'
                      : cardCls
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    2. Langsung Timpa Instan
                  </div>
                  <p className={`text-[11px] mt-1 ${mutedCls}`}>
                    Timpa seluruh berkas yang cocok di File Tree secara langsung dalam 1 klik.
                  </p>
                </button>

                <label
                  className={`rounded-xl border p-3 flex flex-col justify-between cursor-pointer ${
                    autoSnapshotBeforeApply ? 'border-emerald-500/60 bg-emerald-500/10' : cardCls
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      <History className="w-3.5 h-3.5 text-emerald-500" />
                      3. Auto-Snapshot CoW
                    </span>
                    <input
                      type="checkbox"
                      checked={autoSnapshotBeforeApply}
                      onChange={(e) => setAutoSnapshotBeforeApply(e.target.checked)}
                      data-testid="import-autosnapshot-checkbox"
                      className="rounded accent-emerald-500"
                    />
                  </div>
                  <p className={`text-[11px] mt-1 ${mutedCls}`}>
                    Otomatis simpan titik versi CoW sebelum menerapkan impor agar mudah di-rollback kapan saja.
                  </p>
                </label>
              </div>

              {importError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{importError}</span>
                </div>
              )}

              {skippedUnsafePaths.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-[11px] text-amber-300">
                  Keamanan Zip-Slip / Biner: {skippedUnsafePaths.length} entri tidak aman atau biner otomatis dilewati ({skippedUnsafePaths.slice(0, 4).join(', ')}).
                </div>
              )}

              {tamperedConfigItems.length > 0 && (
                <div
                  data-testid="import-config-tampered-banner"
                  className="rounded-xl border border-amber-500/45 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5"
                >
                  <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-300">
                      Perlindungan Config Bawaan Aktif — {tamperedConfigItems.length} berkas{' '}
                      <code className="font-mono">config/</code> diblokir otomatis
                    </p>
                    <p className="text-[11px] leading-relaxed text-amber-200/90">
                      Terdeteksi perubahan atau penambahan berkas sistem (
                      <code className="font-mono">
                        {tamperedConfigItems.map((i) => i.normalizedPath).slice(0, 3).join(', ')}
                      </code>
                      ) dari GitHub/ZIP. Berkas tersebut dikunci dan <strong>tidak akan mengubah</strong>{' '}
                      konfigurasi asli situs Anda; berkas kode &amp; konten lainnya tetap dapat diterapkan seperti biasa.
                    </p>
                  </div>
                </div>
              )}

              {/* Reconciliation List */}
              {reconcileItems.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-medium flex items-center gap-2">
                      <GitBranch className="w-3.5 h-3.5 text-blue-500" />
                      <span>{importSourceLabel}</span>
                      <span className={`text-[11px] ${mutedCls}`}>
                        ({reconcileItems.length} berkas · {conflictCount} konflik
                        {protectedConfigCount > 0 ? ` · ${protectedConfigCount} terkunci sistem` : ''})
                      </span>
                    </div>
                    {conflictCount > 0 && importStrategy === 'diff_review' && (
                      <button
                        type="button"
                        onClick={handleAutoNumberAllConflicts}
                        data-testid="import-autonumber-all-btn"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-violet-600 hover:bg-violet-500 text-white"
                      >
                        <Wand2 className="w-3 h-3" />
                        Auto-Number Semua Konflik (-2, -3)
                      </button>
                    )}
                  </div>

                  <p className={`text-[11px] ${mutedCls}`}>
                    Tips Rename: Jika nama file produk (<code className="font-mono">content/products/*.jsonl.txt</code>) atau artikel (<code className="font-mono">content/posts/*.md</code>) bentrok karena lupa ganti nama atau ingin menambah item katalog baru, klik <strong>Auto-Number</strong> atau ketik nama baru — sistem otomatis mendaftarkannya sebagai produk/artikel baru tanpa menimpa yang lama.
                  </p>

                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {reconcileItems.map((item) => {
                      const isExpanded = Boolean(expandedDiffIds[item.id]);
                      const renameTargetsProtected =
                        !item.readOnlyBlocked && isProtectedSystemConfigPath(item.targetPath);
                      const badgeCls = item.configTampered
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                        : item.readOnlyBlocked
                          ? 'bg-slate-500/15 text-slate-300 border-slate-500/35'
                          : item.status === 'conflict'
                            ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                            : item.status === 'added'
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-slate-500/15 text-slate-400 border-slate-500/30';
                      const statusLabel = item.configTampered
                        ? 'Diblokir · Terkunci Sistem'
                        : item.readOnlyBlocked
                          ? 'Terkunci Sistem'
                          : item.action === 'rename_new'
                            ? 'Rename Baru'
                            : item.status === 'conflict'
                              ? 'Konflik'
                              : item.status === 'added'
                                ? 'Baru'
                                : 'Sama';

                      return (
                        <div
                          key={item.id}
                          data-testid={
                            item.configTampered
                              ? 'import-row-locked-tampered'
                              : item.readOnlyBlocked
                                ? 'import-row-locked'
                                : undefined
                          }
                          className={`rounded-xl border overflow-hidden ${
                            item.configTampered
                              ? isDark
                                ? 'bg-[#191418] border-rose-500/35'
                                : 'bg-rose-50/70 border-rose-300'
                              : cardCls
                          }`}
                        >
                          <div className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedDiffIds((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                aria-label={`Lihat diff ${item.normalizedPath}`}
                                className="p-0.5 rounded hover:bg-white/10"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${badgeCls}`}
                                title={item.blockedReason}
                              >
                                {item.readOnlyBlocked && <Lock className="w-2.5 h-2.5 shrink-0" />}
                                {statusLabel}
                              </span>
                              <span className="font-mono text-xs truncate" title={item.normalizedPath}>
                                {item.normalizedPath}
                              </span>
                              <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                                +{item.addedLines}
                              </span>
                              <span className="text-[10px] font-mono text-rose-400 shrink-0">
                                -{item.removedLines}
                              </span>
                            </div>

                            {item.readOnlyBlocked && (
                              <span
                                className={`text-[10px] font-medium shrink-0 ${
                                  item.configTampered ? 'text-rose-300' : mutedCls
                                }`}
                              >
                                {item.configTampered
                                  ? 'Perubahan diabaikan otomatis'
                                  : 'Dipertahankan utuh'}
                              </span>
                            )}

                            {!item.readOnlyBlocked && importStrategy === 'diff_review' && (
                              <div className="flex items-center gap-1.5">
                                <select
                                  aria-label={`Aksi untuk ${item.normalizedPath}`}
                                  value={item.action}
                                  onChange={(e) => {
                                    const nextAction = e.target.value as ImportReconciliationItem['action'];
                                    updateItem(item.id, {
                                      action: nextAction,
                                      targetPath:
                                        nextAction === 'apply' ? item.normalizedPath : item.targetPath,
                                    });
                                  }}
                                  className={`text-[11px] rounded-lg border px-2 py-1 ${
                                    isDark
                                      ? 'bg-[#0F1218] border-[#2E3545] text-slate-200'
                                      : 'bg-white border-slate-300 text-slate-800'
                                  }`}
                                >
                                  <option value="apply">
                                    {item.status === 'conflict' ? 'Timpa / Merge' : 'Terapkan'}
                                  </option>
                                  <option value="rename_new">Simpan sbg Nama Baru</option>
                                  <option value="skip">Lewati</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleAutoNumberSingle(item.id)}
                                  title="Rename otomatis tambah nomor (-2, -3)"
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] border font-medium ${
                                    isDark
                                      ? 'border-[#333B4B] bg-[#1A1F2B] hover:bg-[#252C3D] text-violet-300'
                                      : 'border-slate-300 bg-white hover:bg-slate-100 text-violet-700'
                                  }`}
                                >
                                  <Wand2 className="w-3 h-3" />
                                  -2
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Manual Rename Target Path Row */}
                          {!item.readOnlyBlocked &&
                            importStrategy === 'diff_review' &&
                            (item.action === 'rename_new' || item.targetPath !== item.normalizedPath) && (
                              <div
                                className={`px-3 py-2 border-t flex flex-wrap items-center gap-2 text-[11px] ${
                                  isDark ? 'border-[#262B36] bg-[#10131A]' : 'border-slate-200 bg-white'
                                }`}
                              >
                                <Pencil className="w-3 h-3 text-violet-400 shrink-0" />
                                <span className={mutedCls}>Simpan ke path:</span>
                                <input
                                  type="text"
                                  value={item.targetPath}
                                  onChange={(e) =>
                                    updateItem(item.id, {
                                      targetPath: e.target.value,
                                      action: 'rename_new',
                                    })
                                  }
                                  aria-label={`Rename path tujuan untuk ${item.normalizedPath}`}
                                  className={`flex-1 min-w-[200px] font-mono text-[11px] px-2 py-1 rounded border ${
                                    renameTargetsProtected
                                      ? 'bg-rose-950/40 border-rose-500 text-rose-200'
                                      : isDark
                                        ? 'bg-[#0B0D11] border-[#333B4B] text-slate-100'
                                        : 'bg-slate-50 border-slate-300 text-slate-900'
                                  }`}
                                />
                                {renameTargetsProtected && (
                                  <span className="w-full text-[10px] text-rose-400 flex items-center gap-1">
                                    <Lock className="w-3 h-3 shrink-0" />
                                    Folder config/ dan berkas manifest dikunci sistem — pilih jalur lain agar berkas dapat disimpan.
                                  </span>
                                )}
                              </div>
                            )}

                          {/* Expandable Line Diff */}
                          {isExpanded && (
                            <div
                              className={`border-t max-h-52 overflow-auto font-mono text-[11px] leading-relaxed ${
                                isDark ? 'border-[#262B36] bg-[#0B0D11]' : 'border-slate-200 bg-slate-950 text-slate-100'
                              }`}
                            >
                              {item.diff.lines.map((line, lineIdx) => (
                                <div
                                  key={lineIdx}
                                  className={`px-3 py-0.5 whitespace-pre ${
                                    line.kind === 'added'
                                      ? 'bg-emerald-500/15 text-emerald-300'
                                      : line.kind === 'removed'
                                        ? 'bg-rose-500/15 text-rose-300'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  <span className="inline-block w-7 opacity-50 select-none">
                                    {line.oldLineNumber ?? ''}
                                  </span>
                                  <span className="inline-block w-7 opacity-50 select-none">
                                    {line.newLineNumber ?? ''}
                                  </span>
                                  <span className="inline-block w-4 select-none">
                                    {line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '}
                                  </span>
                                  {line.text}
                                </div>
                              ))}
                              {item.diff.truncated && (
                                <div className="px-3 py-1 text-[10px] text-slate-500">
                                  … pratinjau diff dipotong untuk performa; seluruh isi berkas tetap diterapkan utuh.
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div
                  className={`rounded-xl border border-dashed py-10 px-6 text-center text-xs ${mutedCls} ${
                    isDark ? 'border-[#2A303E]' : 'border-slate-300'
                  }`}
                >
                  Pilih file <strong>.zip</strong> atau <strong>berkas satuan</strong> di atas untuk melihat pratinjau diff, opsi rename manual / auto-numbering, dan menerapkannya ke File Tree.
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between gap-3 px-5 py-3 border-t ${
            isDark ? 'border-[#262B36] bg-[#131720]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <span className={`text-[11px] ${mutedCls}`}>
            {activeTab === 'export'
              ? `Situs aktif: ${site.name} (${site.hostname})`
              : `${applicableCount} berkas siap diterapkan${
                  autoSnapshotBeforeApply ? ' · Snapshot CoW otomatis aktif' : ''
                }`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                isDark
                  ? 'border-[#2E3545] text-slate-300 hover:bg-[#1E2330]'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Tutup
            </button>
            {activeTab === 'import' && reconcileItems.length > 0 && (
              <button
                type="button"
                disabled={importBusy || applicableCount === 0}
                onClick={handleCommitImport}
                data-testid="import-apply-btn"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
              >
                {importBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Terapkan {applicableCount} Berkas ke File Tree
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
