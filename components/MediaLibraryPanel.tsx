'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileAudio,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  HardDrive,
  ImagePlus,
  Loader2,
  Lock,
  Search,
  Share2,
  Trash2,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import {
  COMPRESSION_PRESETS,
  VZ_FILES_EMBED_POLICY,
  VZ_FILES_TRANSFER_URL,
  compressAudioInBrowser,
  compressImageInBrowser,
  evaluateMediaUploadGate,
  formatAudioDuration,
  formatBytesCompact,
  sanitizeSvgContent,
} from '@/lib/imageCompressor';
import {
  buildCascadeFolderDeletionPlan,
  computeSha256HexFromBytes,
  ensureBuiltInMediaFolders,
  isImmutableBuiltInMediaFolder,
  normalizeFolderPath,
} from '@/lib/mediaManager';
import { computeAccountStorageUsage } from '@/lib/recycleBin';
import type {
  Language,
  MediaAssetVisibility,
  MediaFolder,
  MediaQualityPreset,
  SiteMediaAsset,
  StorageUsageSummary,
} from '@/lib/types';
import { ConfirmDialog } from './ConfirmDialog';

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
  sharedWithMe?: SiteMediaAsset[];
  storageSummary?: StorageUsageSummary;
  folders: MediaFolder[];
  actorEmail?: string;
  mediaSessionVersion?: number;
  onRetryMediaSession?: () => Promise<boolean>;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onOpenRecycleBin?: () => void;
  onMediaUploaded: (asset: SiteMediaAsset, storageSummary?: StorageUsageSummary) => void;
  onMediaUpdated?: (asset: SiteMediaAsset) => void;
  onMediaDeleted: (mediaId: string) => void;
  onFoldersChanged: (folders: MediaFolder[]) => void;
  onFolderDeleted?: (payload: {
    deletedFolderPath: string;
    folders: MediaFolder[];
    removedFolderIds: string[];
    trashedAssetIds: string[];
  }) => void;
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
  sharedWithMe = [],
  storageSummary,
  folders,
  actorEmail,
  mediaSessionVersion = 0,
  onRetryMediaSession,
  getAuthHeaders,
  onOpenRecycleBin,
  onMediaUploaded,
  onMediaUpdated,
  onMediaDeleted,
  onFoldersChanged,
  onFolderDeleted,
  onAttachImage,
  attachLabel,
  mode = 'site-picker',
}: MediaLibraryPanelProps) {
  const [libraryScope, setLibraryScope] = useState<'owned' | 'shared_with_me'>('owned');
  const [preset, setPreset] = useState<MediaQualityPreset>('standard');
  const [selectedFolderKey, setSelectedFolderKey] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<string>('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const [draggingFile, setDraggingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateNotice, setDuplicateNotice] = useState<DuplicateNotice | null>(null);
  const [vzFilesNotice, setVzFilesNotice] = useState<VzFilesHandoffNotice | null>(null);
  const [copiedIframeSnippet, setCopiedIframeSnippet] = useState(false);
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [imgRetryMap, setImgRetryMap] = useState<Record<string, number>>({});

  // Soft-delete Cancel/Yes confirmation state
  const [deleteTarget, setDeleteTarget] = useState<SiteMediaAsset | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  // Folder Yes/No confirmation state
  const [pendingDeleteFolderId, setPendingDeleteFolderId] = useState<string | null>(null);
  const [deletingFolderBusy, setDeletingFolderBusy] = useState(false);

  // Asset Sharing modal state
  const [shareTarget, setShareTarget] = useState<SiteMediaAsset | null>(null);
  const [shareRecipientEmail, setShareRecipientEmail] = useState('');
  const [shareRecipientPerm, setShareRecipientPerm] = useState<'view' | 'use'>('use');
  const [shareBusy, setShareBusy] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadingRef = useRef<boolean>(false);
  const sessionRetryPromiseRef = useRef<Promise<boolean> | null>(null);

  const handleImageLoadError = (assetId: string) => {
    const attempts = imgRetryMap[assetId] ?? 0;
    if (attempts >= 1) return;
    if (!onRetryMediaSession) return;

    if (!sessionRetryPromiseRef.current) {
      sessionRetryPromiseRef.current = onRetryMediaSession().finally(() => {
        sessionRetryPromiseRef.current = null;
      });
    }
    void sessionRetryPromiseRef.current.then((ok) => {
      if (ok) {
        setImgRetryMap((prev) => ({
          ...prev,
          [assetId]: (prev[assetId] ?? 0) + 1,
        }));
      }
    });
  };

  const effectiveStorage = useMemo(
    () => storageSummary ?? computeAccountStorageUsage(media),
    [storageSummary, media]
  );

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === selectedFolderKey) ?? null,
    [folders, selectedFolderKey]
  );

  const activeUploadFolderPath = activeFolder ? normalizeFolderPath(activeFolder.path) : '/';

  const sourceList = libraryScope === 'shared_with_me' ? sharedWithMe : media;

  const visibleMedia = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sourceList.filter((asset) => {
      if (libraryScope === 'owned') {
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
      }
      if (!q) return true;
      return (
        asset.filename.toLowerCase().includes(q) ||
        normalizeFolderPath(asset.folderPath).toLowerCase().includes(q) ||
        (asset.originalSha256 ?? '').toLowerCase().includes(q) ||
        (asset.ownerEmail ?? '').toLowerCase().includes(q)
      );
    });
  }, [sourceList, libraryScope, selectedFolderKey, activeFolder, searchQuery]);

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
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/media/folders', {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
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

  const displayFolders = useMemo(
    () => ensureBuiltInMediaFolders(folders, actorEmail),
    [folders, actorEmail]
  );

  const pendingFolderPlan = useMemo(
    () =>
      pendingDeleteFolderId
        ? buildCascadeFolderDeletionPlan(displayFolders, media, pendingDeleteFolderId)
        : null,
    [displayFolders, media, pendingDeleteFolderId]
  );

  const confirmDeleteFolder = async (folderId: string) => {
    setErrorMsg(null);
    setDeletingFolderBusy(true);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch(`/api/media/folders?id=${encodeURIComponent(folderId)}`, {
        method: 'DELETE',
        headers: authHeaders,
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const data = (await res.json()) as {
        deleted?: boolean;
        deletedFolderPath?: string;
        removedFolderIds?: string[];
        trashedAssetIds?: string[];
        folders?: MediaFolder[];
        error?: string;
      };
      if (res.ok && data.folders) {
        const removedSet = new Set(data.removedFolderIds ?? [folderId]);
        const trashedIds = data.trashedAssetIds ?? [];
        if (removedSet.has(selectedFolderKey)) {
          setSelectedFolderKey('all');
        }
        if (onFolderDeleted) {
          onFolderDeleted({
            deletedFolderPath: data.deletedFolderPath ?? '',
            folders: data.folders,
            removedFolderIds: data.removedFolderIds ?? [folderId],
            trashedAssetIds: trashedIds,
          });
        } else {
          onFoldersChanged(data.folders);
          for (const tid of trashedIds) {
            onMediaDeleted(tid);
          }
        }
        setPendingDeleteFolderId(null);
      } else {
        setErrorMsg(
          data.error ?? (lang === 'id' ? 'Gagal menghapus folder.' : 'Failed to delete folder.')
        );
        setPendingDeleteFolderId(null);
      }
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal terhubung ke server saat menghapus folder.'
          : 'Failed to reach server while deleting folder.'
      );
      setPendingDeleteFolderId(null);
    } finally {
      setDeletingFolderBusy(false);
    }
  };

  const handleMoveAsset = async (assetId: string, nextFolderId: string) => {
    setErrorMsg(null);
    const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
    const res = await fetch(`/api/media/${encodeURIComponent(assetId)}`, {
      method: 'PATCH',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId: nextFolderId || null }),
    });
    const data = (await res.json()) as { asset?: SiteMediaAsset; error?: string };
    if (res.ok && data.asset) {
      onMediaUpdated?.(data.asset);
    } else {
      setErrorMsg(
        data.error ?? (lang === 'id' ? 'Gagal memindahkan aset.' : 'Failed to move asset.')
      );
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
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};

      // 0. Strict Type & Size Gatekeeper (Images/PDF/SVG <= 10 MB, Audio <= 15 MB raw -> 5 MB compressed)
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
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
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

      // 3A. PDF or SVG (<= 10 MB)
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
        if (activeFolder) formData.append('folderId', activeFolder.id);
        formData.append('width', '0');
        formData.append('height', '0');
      } else if (gate.assetKind === 'audio') {
        // 3B. Audio file (<= 15 MB raw -> compressed <= 5 MB in browser)
        const compressedAudio = await compressAudioInBrowser(file, preset);
        originalBytes = compressedAudio.originalBytes;
        finalCompressedBytes = compressedAudio.compressedBytes;

        formData.append(
          'file',
          new File([compressedAudio.blob], compressedAudio.filename, {
            type: compressedAudio.mimeType,
          })
        );
        if (siteId) formData.append('siteId', siteId);
        formData.append('preset', preset);
        formData.append('originalMimeType', compressedAudio.originalMimeType);
        formData.append('originalBytes', String(compressedAudio.originalBytes));
        formData.append('originalFilename', file.name);
        formData.append('originalSha256', originalSha256);
        if (activeFolder) formData.append('folderId', activeFolder.id);
        formData.append('width', '0');
        formData.append('height', '0');
        formData.append('durationSeconds', String(compressedAudio.durationSeconds));
        formData.append('bitrateKbps', String(compressedAudio.bitrateKbps));
        formData.append('codecLabel', compressedAudio.codecLabel);
      } else {
        // 3C. Raster Image: Compress in browser to JPEG XL / AVIF / WebP HQ / WebP Standard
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
        if (activeFolder) formData.append('folderId', activeFolder.id);
        formData.append('width', String(compressed.width));
        formData.append('height', String(compressed.height));
      }

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        headers: authHeaders,
        body: formData,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        duplicate?: boolean;
        matchKind?: 'same_name' | 'different_name';
        existingAsset?: SiteMediaAsset;
        folderPath?: string;
        asset?: SiteMediaAsset;
        storageSummary?: StorageUsageSummary;
        error?: string;
        messageEn?: string;
        requiresVzFilesHandoff?: boolean;
        vzFilesUrl?: string;
      };

      if (data.requiresVzFilesHandoff) {
        setLastSummary(null);
        setVzFilesNotice({
          filename: file.name,
          sizeBytes: file.size,
          reason:
            data.error ??
            'Ukuran atau jenis file melebihi batas media web. Gunakan VZ Files (files.vz.gay) untuk Download/Iframe.',
          vzFilesUrl: data.vzFilesUrl || VZ_FILES_TRANSFER_URL,
        });
        return;
      }

      if (res.status === 409 && data.duplicate && data.existingAsset) {
        setLastSummary(null);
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

      if (!res.ok || data.ok === false || !data.asset) {
        setLastSummary(null);
        setErrorMsg(
          data.error ??
            (lang === 'id'
              ? 'Gagal menyimpan aset ke penyimpanan cloud.'
              : 'Failed to persist asset to cloud storage.')
        );
        return;
      }

      setLibraryScope('owned');
      onMediaUploaded(data.asset, data.storageSummary);
      const savedPct =
        originalBytes > 0
          ? Math.max(
              0,
              Math.round(((originalBytes - finalCompressedBytes) / originalBytes) * 100)
            )
          : 0;

      setLastSummary(
        lang === 'id'
          ? `Disimpan di ${data.asset.folderPath || '/'} · ${formatBytesCompact(originalBytes)} → ${formatBytesCompact(finalCompressedBytes)} (${savedPct > 0 ? `hemat ${savedPct}% · ` : ''}${data.asset.mimeType} · Privat per akun)`
          : `Saved in ${data.asset.folderPath || '/'} · ${formatBytesCompact(originalBytes)} → ${formatBytesCompact(finalCompressedBytes)} (${savedPct > 0 ? `${savedPct}% smaller · ` : ''}${data.asset.mimeType} · Private to account)`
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

  const handleCopyVzFilesIframe = async () => {
    try {
      const snippet = `<iframe src="${VZ_FILES_TRANSFER_URL}/f/ID_FILE_ANDA" width="100%" height="480" frameborder="0" loading="lazy" allowfullscreen></iframe>`;
      await navigator.clipboard.writeText(snippet);
      setCopiedIframeSnippet(true);
      setTimeout(() => setCopiedIframeSnippet(false), 2000);
    } catch {
      // ignore clipboard denial
    }
  };

  const confirmSoftDeleteAsset = async () => {
    if (!deleteTarget) return;
    setDeletingBusy(true);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch(`/api/media/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.ok) {
        onMediaDeleted(deleteTarget.id);
        setDeleteTarget(null);
      } else {
        const data = (await res.json()) as { error?: string };
        setErrorMsg(data.error ?? 'Gagal memindahkan aset ke Recycle Bin.');
      }
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleShareMutation = async (payload: Record<string, unknown>, successMsg: string) => {
    if (!shareTarget) return;
    setShareBusy(true);
    setShareError(null);
    setShareFeedback(null);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch(`/api/media/${encodeURIComponent(shareTarget.id)}/share`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { asset?: SiteMediaAsset; error?: string };
      if (!res.ok || !data.asset) {
        setShareError(data.error ?? 'Gagal memperbarui pengaturan berbagi aset.');
        return;
      }
      setShareTarget(data.asset);
      onMediaUpdated?.(data.asset);
      setShareFeedback(successMsg);
    } finally {
      setShareBusy(false);
    }
  };

  const renderVisibilityBadge = (asset: SiteMediaAsset) => {
    const vis: MediaAssetVisibility = asset.visibility ?? 'private';
    if (vis === 'public_site') {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-600/90 text-white font-mono text-[10px]">
          <Globe className="w-2.5 h-2.5" />
          <span>Publik</span>
        </span>
      );
    }
    if (vis === 'shared' || (asset.sharedWith?.length ?? 0) > 0) {
      return (
        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-600/90 text-white font-mono text-[10px]">
          <Users className="w-2.5 h-2.5" />
          <span>Shared ({asset.sharedWith?.length ?? 0})</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900/80 text-white font-mono text-[10px]">
        <Lock className="w-2.5 h-2.5" />
        <span>Privat</span>
      </span>
    );
  };

  return (
    <div
      className={`${
        mode === 'workspace' ? 'max-w-7xl mx-auto p-4 sm:p-6' : 'max-w-6xl mx-auto'
      } space-y-5 w-full min-w-0 overflow-x-hidden`}
    >
      {/* Header + Scope Tabs */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">
              {lang === 'id'
                ? 'Manajer Aset & Media Terisolasi (Gambar · Audio · PDF/SVG)'
                : 'Isolated Asset & Media Manager (Images · Audio · PDF/SVG)'}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {!actorEmail
              ? lang === 'id'
                ? 'Masuk dengan akun SSO vz.gay terlebih dahulu untuk melihat, mengunggah, dan mengelola aset pribadi Anda.'
                : 'Sign in with your vz.gay SSO account first to view, upload, and manage your private assets.'
              : lang === 'id'
                ? `Aset terisolasi per akun SSO (${actorEmail})${siteHostname ? ` · aktif di ${siteHostname}` : ''}. Bagikan aset tertentu ke email SSO rekan atau ubah ke Publik untuk disematkan di situs.`
                : `Assets are isolated per SSO account (${actorEmail}). Share specific assets to collaborator SSO emails or set Public for live site embeds.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26]">
            <button
              type="button"
              onClick={() => setLibraryScope('owned')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                libraryScope === 'owned'
                  ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {lang === 'id' ? `Aset Saya (${media.length})` : `My Assets (${media.length})`}
            </button>
            <button
              type="button"
              onClick={() => setLibraryScope('shared_with_me')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                libraryScope === 'shared_with_me'
                  ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>
                {lang === 'id'
                  ? `Shared With Me (${sharedWithMe.length})`
                  : `Shared With Me (${sharedWithMe.length})`}
              </span>
            </button>
          </div>

          {onOpenRecycleBin && (
            <button
              type="button"
              onClick={onOpenRecycleBin}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-red-500" />
              <span>Recycle Bin</span>
            </button>
          )}
        </div>
      </div>

      {/* Account-Wide Storage Usage Meter */}
      <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <HardDrive className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              {lang === 'id'
                ? 'Penggunaan Penyimpanan Akun (R2 Quota)'
                : 'Account Storage Usage (R2 Quota)'}
            </span>
          </div>
          <div className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
            <strong>{formatBytesCompact(effectiveStorage.usedBytes)}</strong> /{' '}
            {formatBytesCompact(effectiveStorage.quotaBytes)} ({effectiveStorage.usagePercent}%) ·{' '}
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
              {lang === 'id' ? 'Hemat kompresi' : 'Saved'}{' '}
              {formatBytesCompact(
                Math.max(effectiveStorage.savedByCompressionBytes, totalSavedBytes)
              )}
            </span>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-[#1C212E] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              effectiveStorage.usagePercent >= 85
                ? 'bg-red-500'
                : effectiveStorage.usagePercent >= 65
                  ? 'bg-amber-500'
                  : 'bg-blue-600'
            }`}
            style={{
              width: `${Math.max(effectiveStorage.usedBytes > 0 ? 2 : 0, effectiveStorage.usagePercent)}%`,
            }}
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span>Gambar: {formatBytesCompact(effectiveStorage.breakdownBytes.images)}</span>
          <span>Audio: {formatBytesCompact(effectiveStorage.breakdownBytes.audio)}</span>
          <span>PDF/SVG: {formatBytesCompact(effectiveStorage.breakdownBytes.documents)}</span>
          <span>Recycle Bin: {formatBytesCompact(effectiveStorage.breakdownBytes.trash)}</span>
          <span>Total File: {effectiveStorage.counts.totalActive}</span>
        </div>
      </div>

      {/* Main 2-Column File Manager Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Folder Tree & Create Folder (Owned view) */}
        {libraryScope === 'owned' && (
          <aside className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] p-4 space-y-4 min-w-0">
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

              {displayFolders.map((folder) => {
                const count = media.filter((m) => m.folderId === folder.id).length;
                const active = selectedFolderKey === folder.id;
                const isBuiltIn = isImmutableBuiltInMediaFolder(folder);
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
                    {isBuiltIn ? (
                      <span
                        title={
                          lang === 'id'
                            ? 'Folder bawaan terkunci penuh (tidak dapat dihapus/diubah nama)'
                            : 'Built-in system folder (immutable)'
                        }
                        aria-label={`Folder bawaan ${folder.path} terkunci`}
                        className="p-1 text-slate-400 dark:text-slate-500 shrink-0"
                      >
                        <Lock className="w-3 h-3" />
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`delete-folder-${folder.id}`}
                        onClick={() => setPendingDeleteFolderId(folder.id)}
                        aria-label={`Hapus folder ${folder.path}`}
                        className="p-1 rounded text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Create Folder Form */}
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
                {displayFolders.map((f) => (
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
        )}

        {/* Right Workspace */}
        <div
          className={`${
            libraryScope === 'owned' ? 'lg:col-span-9' : 'lg:col-span-12'
          } space-y-4 min-w-0`}
        >
          {/* Search + Preset Strip */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  libraryScope === 'shared_with_me'
                    ? lang === 'id'
                      ? 'Cari aset yang dibagikan atau email pemilik...'
                      : 'Search shared assets or owner email...'
                    : lang === 'id'
                      ? 'Cari nama file, path folder, atau SHA-256...'
                      : 'Search filename, folder path, or SHA-256 hash...'
                }
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white"
              />
            </div>

            {libraryScope === 'owned' && (
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#181C26] shrink-0">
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
            )}
          </div>

          {/* Drag & Drop Upload Zone (Owned view) */}
          {libraryScope === 'owned' && (
            <div className="space-y-2">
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
                className={`p-4 sm:p-5 rounded-xl border-2 border-dashed transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
                  draggingFile
                    ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                    : 'border-slate-300 dark:border-[#2A303E] bg-white dark:bg-[#13161C]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,audio/*,application/pdf,.pdf,.svg,image/svg+xml,.jxl,.mp3,.wav,.ogg,.m4a,.aac,.weba,.opus"
                  disabled={uploading}
                  aria-label={
                    lang === 'id'
                      ? 'Pilih file gambar, audio, atau PDF/SVG'
                      : 'Select image, audio, or PDF/SVG file'
                  }
                  onChange={(e) => void handleFiles(e.target.files)}
                  className="sr-only"
                />
                <div className="flex items-center gap-3 text-left min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#1C212E] text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    {uploading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <UploadCloud className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {uploading
                        ? lang === 'id'
                          ? 'Memeriksa SHA-256 & mengompresi aset...'
                          : 'Checking SHA-256 & compressing asset...'
                        : lang === 'id'
                          ? `Unggah ke ${activeUploadFolderPath} · Gambar/PDF/SVG (≤10 MB) & Audio MP3/WAV/OGG/M4A (≤15 MB → kompresi ≤5 MB)`
                          : `Upload to ${activeUploadFolderPath} · Images/PDF/SVG (≤10 MB) & Audio (≤15 MB → ≤5 MB compressed)`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {lang === 'id'
                        ? VZ_FILES_EMBED_POLICY.noticeId
                        : VZ_FILES_EMBED_POLICY.noticeEn}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'id' ? 'Pilih Gambar / Audio / PDF' : 'Choose Image / Audio / PDF'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* VZ Files (files.vz.gay / VikingFiles) Handoff Banner — Download & Iframe Only */}
          {vzFilesNotice && (
            <div
              role="alert"
              className="p-4 rounded-xl border border-blue-300 dark:border-blue-800/70 bg-blue-50/90 dark:bg-blue-950/35 space-y-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-bold text-blue-950 dark:text-blue-200 flex items-center gap-1.5">
                  <ExternalLink className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>
                    {lang === 'id'
                      ? 'Dialihkan ke VZ Files (files.vz.gay) — Hanya Download Link / Iframe Embed'
                      : 'Routed to VZ Files (files.vz.gay) — Download Link / Iframe Embed Only'}
                  </span>
                </div>
                <p className="text-xs text-blue-900 dark:text-blue-300 leading-relaxed">
                  {vzFilesNotice.reason}
                </p>
                <p className="text-[11px] font-medium text-amber-900 dark:text-amber-300">
                  {lang === 'id'
                    ? 'Catatan Penting: Tautan publik files.vz.gay (VikingFiles) tidak dapat dipakai sebagai src langsung pada tag <img> atau <audio>. Gunakan sebagai tautan unduhan (download) atau sematkan via <iframe>.'
                    : 'Important: Public files.vz.gay (VikingFiles) links cannot be used directly in <img> or <audio> tags. Share as a download link or embed via <iframe>.'}
                </p>
                <div className="font-mono text-[10px] text-blue-800/80 dark:text-blue-400 break-all">
                  File: {vzFilesNotice.filename} · Ukuran: {formatBytesCompact(vzFilesNotice.sizeBytes)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={vzFilesNotice.vzFilesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                >
                  <span>Buka files.vz.gay (Download)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyVzFilesIframe()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-300 dark:border-blue-800 bg-white dark:bg-[#13161C] text-xs font-medium text-blue-900 dark:text-blue-200 cursor-pointer"
                >
                  {copiedIframeSnippet ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Code2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {copiedIframeSnippet ? 'Snippet Iframe Tersalin' : 'Salin Snippet Iframe'}
                  </span>
                </button>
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

          {/* SHA-256 Duplicate File Notice */}
          {duplicateNotice && (
            <div
              role="alert"
              className="p-4 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 flex flex-col sm:flex-row items-start sm:items-center gap-4"
            >
              {duplicateNotice.existingAsset.mimeType === 'application/pdf' ? (
                <div className="w-16 h-16 rounded-lg bg-amber-100 dark:bg-amber-900/40 border border-amber-300/60 flex items-center justify-center shrink-0">
                  <FileText className="w-7 h-7 text-amber-800 dark:text-amber-300" />
                </div>
              ) : duplicateNotice.existingAsset.mimeType.startsWith('audio/') ? (
                <div className="w-16 h-16 rounded-lg bg-amber-100 dark:bg-amber-900/40 border border-amber-300/60 flex items-center justify-center shrink-0">
                  <FileAudio className="w-7 h-7 text-amber-800 dark:text-amber-300" />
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
              {!actorEmail
                ? lang === 'id'
                  ? 'Sesi belum aktif. Masuk melalui tombol Akun SSO di kanan atas untuk mengakses daftar aset akun Anda.'
                  : 'Not signed in. Use the SSO Account button in the top bar to access your account assets.'
                : libraryScope === 'shared_with_me'
                  ? lang === 'id'
                    ? 'Belum ada aset yang dibagikan ke email SSO Anda oleh pengguna lain.'
                    : 'No assets have been shared with your SSO email yet.'
                  : lang === 'id'
                    ? 'Belum ada aset di folder ini. Unggah gambar, audio, atau PDF/SVG di atas.'
                    : 'No assets in this folder yet. Upload an image, audio, or PDF/SVG above.'}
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
                const isAudio =
                  asset.assetKind === 'audio' || asset.mimeType.startsWith('audio/');
                const isFont =
                  asset.assetKind === 'font' ||
                  asset.mimeType.startsWith('font/') ||
                  /\.(woff2|ttf|otf)$/i.test(asset.filename);
                const isSharedView = libraryScope === 'shared_with_me';
                const retryCount = imgRetryMap[asset.id] ?? 0;
                const displayMediaSrc =
                  retryCount > 0
                    ? `${asset.url}${asset.url.includes('?') ? '&' : '?'}__r=${mediaSessionVersion}_${retryCount}`
                    : asset.url;

                return (
                  <div
                    key={asset.id}
                    className="rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col min-w-0"
                  >
                    <div className="aspect-[16/10] bg-slate-100 dark:bg-[#0B0D11] overflow-hidden flex items-center justify-center relative p-3">
                      {isPdf ? (
                        <div className="flex flex-col items-center gap-1.5 text-slate-600 dark:text-slate-300">
                          <FileText className="w-9 h-9 text-red-600 dark:text-red-400" />
                          <span className="font-mono text-[11px] font-bold">DOKUMEN PDF</span>
                        </div>
                      ) : isFont ? (
                        <div className="w-full flex flex-col items-center justify-center gap-1.5 text-slate-800 dark:text-slate-100 text-center px-2">
                          <div className="text-2xl font-bold tracking-tight">
                            Aa Bb Cc 123
                          </div>
                          <span className="px-2 py-0.5 rounded bg-blue-600/15 text-blue-700 dark:text-blue-300 font-mono text-[10px] font-bold">
                            CUSTOM FONT · {asset.codecLabel || asset.filename.split('.').pop()?.toUpperCase() || 'WOFF2'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 truncate max-w-full">
                            Folder: {folderPath || '/fonts'}
                          </span>
                        </div>
                      ) : isAudio ? (
                        <div className="w-full flex flex-col items-center gap-2.5 text-slate-700 dark:text-slate-200">
                          <div className="flex items-center gap-2">
                            <FileAudio className="w-7 h-7 text-blue-600 dark:text-blue-400" />
                            <div className="text-left">
                              <div className="font-mono text-[11px] font-bold">
                                AUDIO {asset.codecLabel || asset.mimeType.replace('audio/', '').toUpperCase()}
                              </div>
                              {typeof asset.durationSeconds === 'number' &&
                                asset.durationSeconds > 0 && (
                                  <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                                    Durasi {formatAudioDuration(asset.durationSeconds)}
                                    {asset.bitrateKbps ? ` · ${asset.bitrateKbps} kbps` : ''}
                                  </div>
                                )}
                            </div>
                          </div>
                          <audio
                            controls
                            preload="metadata"
                            src={displayMediaSrc}
                            className="w-full h-8"
                          />
                        </div>
                      ) : (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          key={`${asset.id}-v${mediaSessionVersion}-r${retryCount}`}
                          src={displayMediaSrc}
                          alt={asset.filename}
                          referrerPolicy="no-referrer"
                          onError={() => handleImageLoadError(asset.id)}
                          className="w-full h-full object-cover absolute inset-0"
                        />
                      )}

                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        {renderVisibilityBadge(asset)}
                      </div>

                      {isSvg && (
                        <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-slate-900/80 text-white font-mono text-[10px] inline-flex items-center gap-1">
                          <FileCode2 className="w-3 h-3" />
                          SVG
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between min-w-0">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {asset.filename}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] text-blue-600 dark:text-blue-400 truncate">
                          {isSharedView
                            ? `Dari: ${asset.ownerEmail ?? 'Pemilik'}`
                            : `${folderPath}${asset.originalSha256 ? ` · #${asset.originalSha256.slice(0, 8)}` : ''}`}
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatBytesCompact(asset.compressedBytes)}
                          {savedPct > 0
                            ? ` (dari ${formatBytesCompact(asset.originalBytes)}, -${savedPct}%)`
                            : ` · ${asset.mimeType.split('/')[1]?.toUpperCase() ?? 'FILE'}`}
                        </div>
                      </div>

                      {/* Move Folder Selector (owned only) */}
                      {!isSharedView && (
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
                      )}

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
                        {!isSharedView && (
                          <button
                            type="button"
                            onClick={() => {
                              setShareTarget(asset);
                              setShareRecipientEmail('');
                              setShareFeedback(null);
                              setShareError(null);
                            }}
                            aria-label={`Bagikan aset ${asset.filename}`}
                            title={lang === 'id' ? 'Bagikan & Privasi Aset' : 'Share & Privacy'}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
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
                        {!isSharedView && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(asset)}
                            aria-label={`Hapus ${asset.filename}`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Cancel / Yes Confirmation before moving asset to Recycle Bin */}
      <ConfirmDialog
        key={deleteTarget ? `del-asset-${deleteTarget.id}` : 'del-asset-closed'}
        isOpen={Boolean(deleteTarget)}
        tone="warning"
        title={
          lang === 'id'
            ? 'Pindahkan Aset ke Recycle Bin?'
            : 'Move Asset to Recycle Bin?'
        }
        description={
          lang === 'id'
            ? `Aset "${deleteTarget?.filename ?? ''}" (${formatBytesCompact(deleteTarget?.compressedBytes ?? 0)}) akan dipindahkan ke Recycle Bin selama 14 hari sebelum dihapus permanen dari Database dan Cloudflare R2.`
            : `Asset "${deleteTarget?.filename ?? ''}" will be moved to the Recycle Bin for 14 days before permanent deletion from Database and R2.`
        }
        confirmLabel={
          lang === 'id' ? 'Ya, Pindahkan ke Recycle Bin' : 'Yes, Move to Recycle Bin'
        }
        cancelLabel={lang === 'id' ? 'Batal' : 'Cancel'}
        busy={deletingBusy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmSoftDeleteAsset()}
      />

      {/* Yes/No Confirmation Modal for Deleting User-Created Media Folder */}
      <ConfirmDialog
        isOpen={Boolean(pendingFolderPlan && !pendingFolderPlan.isImmutable)}
        tone="danger"
        title={
          lang === 'id'
            ? 'Hapus Folder Aset?'
            : 'Delete Asset Folder?'
        }
        description={
          lang === 'id'
            ? `Folder "${pendingFolderPlan?.targetFolder.path ?? ''}" akan dihapus dari semua perangkat. Seluruh file aset di dalam folder (dan subfoldernya) akan dipindahkan ke Recycle Bin selama 14 hari.`
            : `Folder "${pendingFolderPlan?.targetFolder.path ?? ''}" will be removed across all devices. Any assets inside this folder (and its subfolders) will be moved to the 14-day Recycle Bin.`
        }
        details={
          pendingFolderPlan ? (
            <div className="rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {lang === 'id' ? 'Target folder' : 'Target folder'}
                </span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white truncate max-w-[240px]">
                  {pendingFolderPlan.targetFolder.path}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {lang === 'id' ? 'Subfolder terdampak' : 'Affected subfolders'}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                  {pendingFolderPlan.affectedSubfolders.length}
                </span>
              </div>
              {pendingFolderPlan.affectedSubfolders.length > 0 && (
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {pendingFolderPlan.affectedSubfolders
                    .slice(0, 3)
                    .map((sf) => sf.path)
                    .join(' · ')}
                  {pendingFolderPlan.affectedSubfolders.length > 3
                    ? ` (+${pendingFolderPlan.affectedSubfolders.length - 3})`
                    : ''}
                </div>
              )}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-[#232732]">
                <span className="text-slate-500 dark:text-slate-400">
                  {lang === 'id'
                    ? 'File ke Recycle Bin (14 hari)'
                    : 'Files moved to Recycle Bin (14d)'}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    pendingFolderPlan.affectedAssets.length > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {pendingFolderPlan.affectedAssets.length} file
                </span>
              </div>
            </div>
          ) : null
        }
        confirmLabel={lang === 'id' ? 'Ya, Hapus Folder' : 'Yes, Delete Folder'}
        cancelLabel={lang === 'id' ? 'Tidak, Batal' : 'No, Cancel'}
        busy={deletingFolderBusy}
        onCancel={() => {
          if (!deletingFolderBusy) setPendingDeleteFolderId(null);
        }}
        onConfirm={() => {
          if (pendingFolderPlan && !pendingFolderPlan.isImmutable) {
            void confirmDeleteFolder(pendingFolderPlan.targetFolder.id);
          }
        }}
      />

      {/* Asset Sharing & Isolation Modal */}
      {shareTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bagikan & Atur Privasi Aset"
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-3 sm:p-4"
        >
          <div className="w-[min(520px,calc(100vw-1.5rem))] rounded-2xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                  Bagikan Aset — {shareTarget.filename}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Atur isolasi akun atau bagikan ke email SSO rekan (muncul di tab Shared With Me mereka).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                aria-label="Tutup modal bagikan aset"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1C212E] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="space-y-1.5">
                <span className="block font-semibold text-slate-700 dark:text-slate-200">
                  Tingkat Akses Aset
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      ['private', Lock, 'Privat', 'Hanya akun Anda'],
                      ['shared', Users, 'Dibagikan', 'Email SSO tertentu'],
                      ['public_site', Globe, 'Publik Situs', 'Bisa disematkan publik'],
                    ] as const
                  ).map(([vis, Icon, title, desc]) => {
                    const active = (shareTarget.visibility ?? 'private') === vis;
                    return (
                      <button
                        key={vis}
                        type="button"
                        disabled={shareBusy}
                        onClick={() =>
                          void handleShareMutation(
                            { action: 'set_visibility', visibility: vis },
                            `Visibilitas aset diubah menjadi "${title}".`
                          )
                        }
                        className={`p-2.5 rounded-xl border text-left cursor-pointer ${
                          active
                            ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                            : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <div className="mt-1 font-semibold">{title}</div>
                        <div className="text-[10px] opacity-80">{desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!shareRecipientEmail.trim()) return;
                  void handleShareMutation(
                    {
                      action: 'add_recipient',
                      email: shareRecipientEmail.trim(),
                      role: shareRecipientPerm,
                    },
                    `Aset dibagikan ke ${shareRecipientEmail.trim().toLowerCase()}.`
                  ).then(() => setShareRecipientEmail(''));
                }}
                className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#232732]"
              >
                <label className="block font-semibold text-slate-700 dark:text-slate-200">
                  Bagikan ke Email SSO Rekan (Shared With Me)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    required
                    value={shareRecipientEmail}
                    onChange={(e) => setShareRecipientEmail(e.target.value)}
                    placeholder="rekan.tim@gmail.com"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={shareRecipientPerm}
                    onChange={(e) => setShareRecipientPerm(e.target.value as 'view' | 'use')}
                    aria-label="Izin penerima aset"
                    className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-800 dark:text-slate-200"
                  >
                    <option value="use">Bisa Dipakai di Situs</option>
                    <option value="view">Hanya Lihat</option>
                  </select>
                  <button
                    type="submit"
                    disabled={shareBusy || !shareRecipientEmail.trim()}
                    className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold cursor-pointer shrink-0"
                  >
                    Bagikan
                  </button>
                </div>
              </form>

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  Daftar Penerima ({shareTarget.sharedWith?.length ?? 0})
                </div>
                {(shareTarget.sharedWith?.length ?? 0) === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Belum ada email rekan yang diberi akses khusus.
                  </p>
                ) : (
                  (shareTarget.sharedWith ?? []).map((entry) => (
                    <div
                      key={entry.email}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11]"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-xs text-slate-900 dark:text-white truncate">
                          {entry.email}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Izin: {entry.role === 'use' ? 'Bisa Dipakai' : 'Hanya Lihat'}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={shareBusy}
                        onClick={() =>
                          void handleShareMutation(
                            { action: 'remove_recipient', email: entry.email },
                            `Akses ${entry.email} dicabut.`
                          )
                        }
                        aria-label={`Cabut akses ${entry.email}`}
                        className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {shareError && (
                <div className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300">
                  {shareError}
                </div>
              )}
              {shareFeedback && (
                <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-emerald-800 dark:text-emerald-300">
                  {shareFeedback}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
