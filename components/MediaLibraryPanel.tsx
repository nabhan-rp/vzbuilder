'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  ImagePlus,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  COMPRESSION_PRESETS,
  VZ_FILES_TRANSFER_URL,
  compressImageInBrowser,
  evaluateMediaUploadGate,
  formatBytesCompact,
  sanitizeSvgContent,
} from '@/lib/imageCompressor';
import {
  computeSha256HexFromBytes,
  normalizeFolderPath,
} from '@/lib/mediaManager';
import type {
  Language,
  MediaFolder,
  MediaQualityPreset,
  SiteMediaAsset,
} from '@/lib/types';

interface DuplicateNotice {
  matchKind: 'same_name' | 'different_name';
  existingAsset: SiteMediaAsset;
  folderPath: string;
  message: string;
}

interface VzFilesHandoffNotice {
  filename: string;
  sizeBytes: number;
  reason: string;
  vzFilesUrl: string;
}

interface MediaLibraryPanelProps {
  lang: Language;
  siteId?: string;
  siteHostname?: string;
  media: SiteMediaAsset[];
  folders: MediaFolder[];
  onMediaUploaded: (asset: SiteMediaAsset) => void;
  onMediaUpdated?: (asset: SiteMediaAsset) => void;
  onMediaDeleted: (mediaId: string) => void;
  onFoldersChanged: (folders: MediaFolder[]) => void;
  onAttachImage?: (url: string, label: string) => void;
  attachLabel?: string;
  mode?: 'workspace' | 'site-picker';
}

const PRESET_ORDER: MediaQualityPreset[] = ['high', 'standard', 'saver', 'jxl'];

export function MediaLibraryPanel({
  lang,
  siteId,
  siteHostname,
  media,
  folders,
  onMediaUploaded,
  onMediaUpdated,
  onMediaDeleted,
  onFoldersChanged,
  onAttachImage,
  attachLabel,
  mode = 'site-picker',
}: MediaLibraryPanelProps) {
  const [preset, setPreset] = useState<MediaQualityPreset>('standard');
  const [selectedFolderKey, setSelectedFolderKey] = useState<string>('all'); // 'all' | 'root' | folder.id
  const [searchQuery, setSearchQuery] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<string>('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [draggingFile, setDraggingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<DuplicateNotice | null>(null);
  const [vzFilesNotice, setVzFilesNotice] = useState<VzFilesHandoffNotice | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadingRef = useRef<boolean>(false);

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderKey) ?? null,
    [folders, selectedFolderKey]
  );

  const activeUploadFolderPath = activeFolder ? normalizeFolderPath(activeFolder.path) : '/';

  const visibleMedia = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return media.filter((asset) => {
      if (selectedFolderKey === 'root') {
        if (asset.folderId) return false;
      } else if (selectedFolderKey !== 'all') {
        const folderPath = activeFolder ? normalizeFolderPath(activeFolder.path) : null;
        const assetPath = normalizeFolderPath(asset.folderPath);
        const matchesFolder =
          asset.folderId === selectedFolderKey ||
          (folderPath !== null &&
            (assetPath === folderPath || assetPath.startsWith(`${folderPath}/`)));
        if (!matchesFolder) return false;
      }
      if (!q) return true;
      return (
        asset.filename.toLowerCase().includes(q) ||
        normalizeFolderPath(asset.folderPath).toLowerCase().includes(q) ||
        (asset.originalSha256 ?? '').toLowerCase().includes(q)
      );
    });
  }, [media, selectedFolderKey, activeFolder, searchQuery]);

  const totalSavedBytes = media.reduce(
    (sum, item) => sum + Math.max(0, item.originalBytes - item.compressedBytes),
    0
  );

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setErrorMsg(null);
    setCreatingFolder(true);
    try {
      const res = await fetch('/api/media/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newFolderName.trim(),
          parentId: newFolderParentId || null,
        }),
      });
      const data = (await res.json()) as {
        folder?: MediaFolder;
        folders?: MediaFolder[];
        error?: string;
      };
      if (!res.ok || !data.folders) {
        setErrorMsg(data.error ?? 'Gagal membuat folder.');
        return;
      }
      onFoldersChanged(data.folders);
      if (data.folder) {
        setSelectedFolderKey(data.folder.id);
      }
      setNewFolderName('');
      setNewFolderParentId('');
    } finally {
      setCreatingFolder(false);
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    const res = await fetch(`/api/media/folders?id=${encodeURIComponent(folderId)}`, {
      method: 'DELETE',
    });
    const data = (await res.json()) as { folders?: MediaFolder[] };
    if (res.ok && data.folders) {
      onFoldersChanged(data.folders);
      if (selectedFolderKey === folderId) {
        setSelectedFolderKey('all');
      }
    }
  };

  const handleMoveAsset = async (assetId: string, nextFolderId: string) => {
    const res = await fetch(`/api/media/${encodeURIComponent(assetId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId: nextFolderId || null }),
    });
    const data = (await res.json()) as { asset?: SiteMediaAsset };
    if (res.ok && data.asset) {
      onMediaUpdated?.(data.asset);
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || uploadingRef.current) return;
    uploadingRef.current = true;
    setErrorMsg(null);
    setDuplicateNotice(null);
    setVzFilesNotice(null);
    setLastSummary(null);
    setUploading(true);

    try {
      const file = fileList[0];

      // 0. Strict Type & 10 MB Size Gatekeeper with VZ Files (files.vz.gay) Handoff
      const gate = evaluateMediaUploadGate({
        filename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });

      if (!gate.allowed || !gate.assetKind) {
        setVzFilesNotice({
          filename: file.name,
          sizeBytes: file.size,
          reason:
            lang === 'id'
              ? gate.errorId ?? 'File dialihkan ke VZ Files (files.vz.gay).'
              : gate.errorEn ?? 'File routed to VZ Files (files.vz.gay).',
          vzFilesUrl: gate.vzFilesUrl || VZ_FILES_TRANSFER_URL,
        });
        return;
      }

      // 1. Compute SHA-256 of raw original file bytes in browser BEFORE uploading/compressing
      const rawBuffer = await file.arrayBuffer();
      const originalSha256 = await computeSha256HexFromBytes(new Uint8Array(rawBuffer));

      // 2. Fast account-wide SHA-256 duplicate pre-check
      const checkRes = await fetch('/api/media/check-hash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sha256: originalSha256,
          filename: file.name,
        }),
      });
      if (checkRes.ok) {
        const checkData = (await checkRes.json()) as {
          duplicate?: boolean;
          matchKind?: 'same_name' | 'different_name';
          existingAsset?: SiteMediaAsset;
          folderPath?: string;
          messageId?: string;
          messageEn?: string;
        };
        if (checkData.duplicate && checkData.existingAsset) {
          setDuplicateNotice({
            matchKind: checkData.matchKind ?? 'same_name',
            existingAsset: checkData.existingAsset,
            folderPath: checkData.folderPath ?? '/',
            message:
              lang === 'id'
                ? checkData.messageId ?? 'File sudah ada di pustaka aset.'
                : checkData.messageEn ?? 'File already exists in your asset library.',
          });
          return;
        }
      }

      const formData = new FormData();
      let originalBytes = file.size;
      let finalCompressedBytes = file.size;

      // 3A. PDF or SVG (<= 10 MB): Sanitize SVG in browser + server, or upload PDF directly
      if (gate.assetKind === 'pdf' || gate.assetKind === 'svg') {
        let uploadFileObj = file;
        if (gate.assetKind === 'svg') {
          const rawSvgText = new TextDecoder('utf-8').decode(new Uint8Array(rawBuffer));
          const cleanedSvg = sanitizeSvgContent(rawSvgText);
          if (!cleanedSvg) {
            setErrorMsg(
              lang === 'id'
                ? 'File SVG tidak valid atau mengandung elemen tidak aman.'
                : 'SVG file is invalid or contains unsafe elements.'
            );
            return;
          }
          const svgBlob = new Blob([cleanedSvg], { type: 'image/svg+xml' });
          uploadFileObj = new File([svgBlob], file.name, { type: 'image/svg+xml' });
          finalCompressedBytes = svgBlob.size;
        }
        formData.append('file', uploadFileObj);
        if (siteId) formData.append('siteId', siteId);
        formData.append('preset', preset);
        formData.append(
          'originalMimeType',
          file.type || (gate.assetKind === 'pdf' ? 'application/pdf' : 'image/svg+xml')
        );
        formData.append('originalBytes', String(originalBytes));
        formData.append('originalFilename', file.name);
        formData.append('originalSha256', originalSha256);
        if (activeFolder) {
          formData.append('folderId', activeFolder.id);
        }
        formData.append('width', '0');
        formData.append('height', '0');
      } else {
        // 3B. Raster Image: Compress in browser to JPEG XL / AVIF / WebP HQ / WebP Standard
        const compressed = await compressImageInBrowser(file, preset);
        originalBytes = compressed.originalBytes;
        finalCompressedBytes = compressed.compressedBytes;

        formData.append(
          'file',
          new File([compressed.blob], compressed.filename, { type: compressed.mimeType })
        );
        if (siteId) formData.append('siteId', siteId);
        formData.append('preset', preset);
        formData.append('originalMimeType', compressed.originalMimeType);
        formData.append('originalBytes', String(compressed.originalBytes));
        formData.append('originalFilename', file.name);
        formData.append('originalSha256', originalSha256);
        if (activeFolder) {
          formData.append('folderId', activeFolder.id);
        }
        formData.append('width', String(compressed.width));
        formData.append('height', String(compressed.height));
      }

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        duplicate?: boolean;
        matchKind?: 'same_name' | 'different_name';
        existingAsset?: SiteMediaAsset;
        folderPath?: string;
        asset?: SiteMediaAsset;
        error?: string;
        messageEn?: string;
        requiresVzFilesHandoff?: boolean;
        vzFilesUrl?: string;
      };

      if (data.requiresVzFilesHandoff) {
        setVzFilesNotice({
          filename: file.name,
          sizeBytes: file.size,
          reason:
            data.error ??
            'Ukuran atau jenis file melebihi batas media web (10 MB). Gunakan VZ Files (files.vz.gay).',
          vzFilesUrl: data.vzFilesUrl || VZ_FILES_TRANSFER_URL,
        });
        return;
      }

      if (res.status === 409 && data.duplicate && data.existingAsset) {
        setDuplicateNotice({
          matchKind: data.matchKind ?? 'same_name',
          existingAsset: data.existingAsset,
          folderPath: data.folderPath ?? '/',
          message:
            lang === 'id'
              ? data.error ?? 'File duplikat terdeteksi berdasarkan hash SHA-256.'
              : data.messageEn ?? 'Duplicate file detected via SHA-256 hash.',
        });
        return;
      }

      if (!res.ok || !data.asset) {
        setErrorMsg(
          data.error ??
            (lang === 'id' ? 'Gagal mengunggah aset.' : 'Failed to upload asset.')
        );
        return;
      }

      onMediaUploaded(data.asset);
      const savedPct =
        originalBytes > 0
          ? Math.max(
              0,
              Math.round(((originalBytes - finalCompressedBytes) / originalBytes) * 100)
            )
          : 0;

      setLastSummary(
        lang === 'id'
          ? `Disimpan di ${data.asset.folderPath || '/'} · ${formatBytesCompact(originalBytes)} → ${formatBytesCompact(finalCompressedBytes)} (${savedPct > 0 ? `hemat ${savedPct}% · ` : ''}${data.asset.mimeType} · SHA-256 ${originalSha256.slice(0, 10)}…)`
          : `Saved in ${data.asset.folderPath || '/'} · ${formatBytesCompact(originalBytes)} → ${formatBytesCompact(finalCompressedBytes)} (${savedPct > 0 ? `${savedPct}% smaller · ` : ''}${data.asset.mimeType} · SHA-256 ${originalSha256.slice(0, 10)}…)`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal memproses aset media.'
            : 'Asset processing failed.'
      );
    } finally {
      uploadingRef.current = false;
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleCopy = async (asset: SiteMediaAsset) => {
    try {
      const fullUrl =
        typeof window !== 'undefined'
          ? new URL(asset.url, window.location.origin).toString()
          : asset.url;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(asset.id);
      setTimeout(() => setCopiedId((prev) => (prev === asset.id ? null : prev)), 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  const handleDelete = async (mediaId: string) => {
    const res = await fetch(`/api/media/${encodeURIComponent(mediaId)}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      onMediaDeleted(mediaId);
    }
  };

  return (
    <div className={`${mode === 'workspace' ? 'max-w-7xl mx-auto p-6' : 'max-w-6xl mx-auto'} space-y-5`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? 'Manajer Aset & Media Reusable (Per Akun · Anti-Duplikat SHA-256)'
                : 'Reusable Asset & File Manager (Account-Wide · SHA-256 Dedup)'}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? `Semua gambar disimpan bersama lintas situs${siteHostname ? ` (aktif di ${siteHostname})` : ''} agar hemat R2. File dengan isi biner sama otomatis terdeteksi meski berbeda nama file.`
              : 'All images are shared across your sites to save R2 storage. Identical files are automatically detected by SHA-256 hash even when renamed.'}
          </p>
        </div>

        <div className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
          {media.length} {lang === 'id' ? 'aset akun' : 'account assets'} ·{' '}
          {folders.length} folder ·{' '}
          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
            {lang === 'id' ? 'Hemat' : 'Saved'} {formatBytesCompact(totalSavedBytes)}
          </span>
        </div>
      </div>

      {/* Main Canva-Style 2-Column File Manager Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Folder Tree & Create Folder */}
        <aside className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] p-4 space-y-4">
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            {lang === 'id' ? 'Folder Aset' : 'Asset Folders'}
          </div>

          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setSelectedFolderKey('all')}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                selectedFolderKey === 'all'
                  ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B]'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'id' ? 'Semua Aset' : 'All Assets'}</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">{media.length}</span>
            </button>

            <button
              type="button"
              onClick={() => setSelectedFolderKey('root')}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium cursor-pointer ${
                selectedFolderKey === 'root'
                  ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B]'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Folder className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono">/ (Root)</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">
                {media.filter((m) => !m.folderId).length}
              </span>
            </button>

            {folders.map((folder) => {
              const count = media.filter((m) => m.folderId === folder.id).length;
              const active = selectedFolderKey === folder.id;
              return (
                <div
                  key={folder.id}
                  className={`flex items-center justify-between gap-1 rounded-lg pr-1 ${
                    active
                      ? 'bg-blue-600/10 text-blue-700 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFolderKey(folder.id)}
                    className="flex-1 flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium min-w-0 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Folder className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate font-mono text-[11px]">{folder.path}</span>
                    </span>
                    <span className="font-mono text-[11px] tabular-nums shrink-0">{count}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFolder(folder.id)}
                    aria-label={`Hapus folder ${folder.path}`}
                    className="p-1 rounded text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Create Folder / Subfolder Form */}
          <form
            onSubmit={handleCreateFolder}
            className="pt-3 border-t border-slate-200 dark:border-[#232732] space-y-2"
          >
            <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <FolderPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{lang === 'id' ? 'Buat Folder Baru' : 'New Folder'}</span>
            </div>
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={lang === 'id' ? 'Nama folder (mis. Promo)' : 'Folder name'}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
            />
            <select
              value={newFolderParentId}
              onChange={(e) => setNewFolderParentId(e.target.value)}
              aria-label="Folder induk"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] font-mono text-slate-700 dark:text-slate-300"
            >
              <option value="">{lang === 'id' ? 'Induk: / (Root)' : 'Parent: / (Root)'}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  Induk: {f.path}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={creatingFolder || !newFolderName.trim()}
              className="w-full py-1.5 px-3 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {creatingFolder
                ? lang === 'id'
                  ? 'Membuat...'
                  : 'Creating...'
                : lang === 'id'
                  ? 'Tambah Folder'
                  : 'Create Folder'}
            </button>
          </form>
        </aside>

        {/* Right Workspace: Compression Preset, Upload Zone, Dedup Alert & Asset Grid */}
        <div className="lg:col-span-9 space-y-4">
          {/* Search + Preset Compact Strip */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Cari nama file, path folder (/Brand), atau potongan SHA-256...'
                    : 'Search filename, folder path, or SHA-256 hash...'
                }
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26] shrink-0">
              {PRESET_ORDER.map((key) => {
                const spec = COMPRESSION_PRESETS[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreset(key)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                      preset === key
                        ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {spec.shortTag}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drag & Drop Upload Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDraggingFile(true);
            }}
            onDragLeave={() => setDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDraggingFile(false);
              void handleFiles(e.dataTransfer.files);
            }}
            className={`p-5 rounded-xl border-2 border-dashed transition-colors flex flex-col sm:flex-row items-center justify-between gap-4 ${
              draggingFile
                ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                : 'border-slate-300 dark:border-[#2A303E] bg-white dark:bg-[#13161C]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf,.pdf,.svg,image/svg+xml,.jxl"
              disabled={uploading}
              aria-label={lang === 'id' ? 'Pilih file gambar atau PDF/SVG' : 'Select image or PDF/SVG file'}
              onChange={(e) => void handleFiles(e.target.files)}
              className="sr-only"
            />
            <div className="flex items-center gap-3 text-left">
              <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#1C212E] text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                {uploading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <UploadCloud className="w-5 h-5" />
                )}
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {uploading
                    ? lang === 'id'
                      ? 'Memeriksa SHA-256 & mengompresi aset...'
                      : 'Checking SHA-256 & compressing asset...'
                    : lang === 'id'
                      ? `Unggah ke folder ${activeUploadFolderPath} (Gambar + PDF/SVG maks 10 MB)`
                      : `Upload into folder ${activeUploadFolderPath} (Images + PDF/SVG max 10 MB)`}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'Auto-kompresi browser (JPEG XL, WebP HQ/Standar, AVIF) + cek duplikat SHA-256. File >10 MB atau non-web dialihkan ke VZ Files (files.vz.gay).'
                    : 'Browser auto-compression (JPEG XL, WebP, AVIF) + SHA-256 dedup. Files >10 MB or non-web types route to VZ Files (files.vz.gay).'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? 'Pilih Gambar / PDF / SVG' : 'Choose Image / PDF / SVG'}</span>
              </button>
            </div>
          </div>

          {/* VZ Files (files.vz.gay) Handoff Banner for >10MB or Non-Web Media */}
          {vzFilesNotice && (
            <div
              role="alert"
              className="p-4 rounded-xl border border-blue-300 dark:border-blue-800/70 bg-blue-50/90 dark:bg-blue-950/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-bold text-blue-950 dark:text-blue-200 flex items-center gap-1.5">
                  <ExternalLink className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>
                    {lang === 'id'
                      ? 'Dialihkan ke VZ Files (files.vz.gay) — Batas Media Web 10 MB'
                      : 'Routed to VZ Files (files.vz.gay) — 10 MB Web Asset Limit'}
                  </span>
                </div>
                <p className="text-xs text-blue-900 dark:text-blue-300 leading-relaxed">
                  {vzFilesNotice.reason}
                </p>
                <div className="font-mono text-[10px] text-blue-800/80 dark:text-blue-400">
                  File: {vzFilesNotice.filename} · Ukuran: {formatBytesCompact(vzFilesNotice.sizeBytes)} · Layanan Transfer: {vzFilesNotice.vzFilesUrl}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={vzFilesNotice.vzFilesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <span>Buka VZ Files (files.vz.gay)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setVzFilesNotice(null)}
                  className="px-2.5 py-2 rounded-lg border border-blue-300 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {/* SHA-256 Duplicate File Notice (Same Name vs Different Name) */}
          {duplicateNotice && (
            <div
              role="alert"
              className="p-4 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 flex flex-col sm:flex-row items-start sm:items-center gap-4"
            >
              {duplicateNotice.existingAsset.mimeType === 'application/pdf' ? (
                <div className="w-16 h-16 rounded-lg bg-amber-100 dark:bg-amber-900/40 border border-amber-300/60 flex items-center justify-center shrink-0">
                  <FileText className="w-7 h-7 text-amber-800 dark:text-amber-300" />
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={duplicateNotice.existingAsset.url}
                  alt={duplicateNotice.existingAsset.filename}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-lg object-cover border border-amber-300/60 shrink-0"
                />
              )}
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {duplicateNotice.matchKind === 'different_name'
                      ? lang === 'id'
                        ? 'File Identik Sudah Pernah Diupload (Nama Berbeda)'
                        : 'Identical File Already Uploaded Under Another Name'
                      : lang === 'id'
                        ? 'File Sudah Ada di Pustaka Aset'
                        : 'File Already Exists in Asset Library'}
                  </span>
                </div>
                <p className="text-xs text-amber-900 dark:text-amber-300 leading-relaxed">
                  {duplicateNotice.message}
                </p>
                <div className="font-mono text-[10px] text-amber-800/80 dark:text-amber-400">
                  File: {duplicateNotice.existingAsset.filename} · Path: {duplicateNotice.folderPath} · SHA-256:{' '}
                  {(duplicateNotice.existingAsset.originalSha256 ?? '').slice(0, 14)}…
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onAttachImage ? (
                  <button
                    type="button"
                    onClick={() => {
                      onAttachImage(
                        duplicateNotice.existingAsset.url,
                        duplicateNotice.existingAsset.filename
                      );
                      setDuplicateNotice(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'id' ? 'Gunakan File Ini' : 'Use Existing File'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleCopy(duplicateNotice.existingAsset)}
                    className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'id' ? 'Salin URL Aset' : 'Copy Asset URL'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFolderKey(duplicateNotice.existingAsset.folderId ?? 'root');
                    setDuplicateNotice(null);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 text-xs font-medium text-amber-900 dark:text-amber-200 cursor-pointer"
                >
                  {lang === 'id'
                    ? `Buka ${duplicateNotice.folderPath}`
                    : `Open ${duplicateNotice.folderPath}`}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          {lastSummary && (
            <div
              role="status"
              className="p-3 rounded-lg border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 font-mono tabular-nums"
            >
              {lastSummary}
            </div>
          )}

          {/* Asset Grid */}
          {visibleMedia.length === 0 ? (
            <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center text-xs text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Belum ada aset di folder ini. Unggah gambar/PDF/SVG di atas atau pilih "Semua Aset" di panel kiri.'
                : 'No assets in this folder yet. Upload an image/PDF/SVG above or select "All Assets".'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleMedia.map((asset) => {
                const savedPct =
                  asset.originalBytes > 0
                    ? Math.max(
                        0,
                        Math.round(
                          ((asset.originalBytes - asset.compressedBytes) / asset.originalBytes) *
                            100
                        )
                      )
                    : 0;
                const folderPath = normalizeFolderPath(asset.folderPath);
                const isPdf = asset.mimeType === 'application/pdf';
                const isSvg = asset.mimeType === 'image/svg+xml';

                return (
                  <div
                    key={asset.id}
                    className="rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/10] bg-slate-100 dark:bg-[#0B0D11] overflow-hidden flex items-center justify-center relative">
                      {isPdf ? (
                        <div className="flex flex-col items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <FileText className="w-9 h-9 text-red-600 dark:text-red-400" />
                          <span className="font-mono text-[11px] font-bold">DOKUMEN PDF</span>
                        </div>
                      ) : (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={asset.url}
                          alt={asset.filename}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                      {isSvg && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-slate-900/80 text-white font-mono text-[10px] inline-flex items-center gap-1">
                          <FileCode2 className="w-3 h-3" />
                          SVG
                        </span>
                      )}
                    </div>
                    <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {asset.filename}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-blue-600 dark:text-blue-400 truncate">
                          {folderPath}
                          {asset.originalSha256 ? ` · #${asset.originalSha256.slice(0, 8)}` : ''}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {asset.mimeType
                            .replace('image/', '')
                            .replace('application/', '')
                            .toUpperCase()}{' '}
                          · {formatBytesCompact(asset.compressedBytes)}
                          {savedPct > 0 ? ` (-${savedPct}%)` : ''}
                        </div>
                      </div>

                      {/* Move Folder Selector */}
                      <select
                        aria-label={`Pindahkan folder ${asset.filename}`}
                        value={asset.folderId ?? ''}
                        onChange={(e) => void handleMoveAsset(asset.id, e.target.value)}
                        className="w-full px-2 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-[11px] font-mono text-slate-700 dark:text-slate-300"
                      >
                        <option value="">Folder: / (Root)</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            Folder: {f.path}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1.5 pt-0.5">
                        {onAttachImage && (
                          <button
                            type="button"
                            onClick={() => onAttachImage(asset.url, asset.filename)}
                            className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-[11px] font-medium truncate cursor-pointer"
                          >
                            {attachLabel ?? (lang === 'id' ? 'Gunakan Aset' : 'Use Asset')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopy(asset)}
                          aria-label={`Salin URL ${asset.filename}`}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
                        >
                          {copiedId === asset.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(asset.id)}
                          aria-label={`Hapus ${asset.filename}`}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
