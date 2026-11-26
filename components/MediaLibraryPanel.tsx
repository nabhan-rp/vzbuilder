'use client';

import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  COMPRESSION_PRESETS,
  compressImageInBrowser,
  formatBytesCompact,
} from '@/lib/imageCompressor';
import type {
  Language,
  MediaQualityPreset,
  SiteMediaAsset,
} from '@/lib/types';

interface MediaLibraryPanelProps {
  lang: Language;
  siteId: string;
  siteHostname: string;
  media: SiteMediaAsset[];
  onMediaUploaded: (asset: SiteMediaAsset) => void;
  onMediaDeleted: (mediaId: string) => void;
  onAttachImage?: (url: string, label: string) => void;
  attachLabel?: string;
}

const PRESET_ORDER: MediaQualityPreset[] = ['high', 'standard', 'saver'];

export function MediaLibraryPanel({
  lang,
  siteId,
  siteHostname,
  media,
  onMediaUploaded,
  onMediaDeleted,
  onAttachImage,
  attachLabel,
}: MediaLibraryPanelProps) {
  const [preset, setPreset] = useState<MediaQualityPreset>('standard');
  const [draggingFile, setDraggingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const siteMedia = media.filter((m) => m.siteId === siteId);
  const totalSavedBytes = siteMedia.reduce(
    (sum, item) => sum + Math.max(0, item.originalBytes - item.compressedBytes),
    0
  );

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setLastSummary(null);
    setUploading(true);

    try {
      const file = fileList[0];
      if (!file.type.toLowerCase().startsWith('image/')) {
        setErrorMsg(
          lang === 'id'
            ? `File "${file.name}" ditolak. Hanya format gambar (image/*) yang diizinkan.`
            : `File "${file.name}" rejected. Only image/* files are permitted.`
        );
        return;
      }

      const compressed = await compressImageInBrowser(file, preset);

      const formData = new FormData();
      formData.append(
        'file',
        new File([compressed.blob], compressed.filename, { type: compressed.mimeType })
      );
      formData.append('siteId', siteId);
      formData.append('preset', preset);
      formData.append('originalMimeType', compressed.originalMimeType);
      formData.append('originalBytes', String(compressed.originalBytes));
      formData.append('width', String(compressed.width));
      formData.append('height', String(compressed.height));

      const res = await fetch('/api/media/upload', {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        asset?: SiteMediaAsset;
        error?: string;
      };

      if (!res.ok || !data.asset) {
        setErrorMsg(
          data.error ??
            (lang === 'id' ? 'Gagal mengunggah gambar.' : 'Failed to upload image.')
        );
        return;
      }

      onMediaUploaded(data.asset);
      const savedPct =
        compressed.originalBytes > 0
          ? Math.max(
              0,
              Math.round(
                ((compressed.originalBytes - compressed.compressedBytes) /
                  compressed.originalBytes) *
                  100
              )
            )
          : 0;
      const fallbackNote = compressed.usedFallbackCodec
        ? lang === 'id'
          ? ' (fallback WebP hemat karena browser belum mendukung encoder AVIF)'
          : ' (compact WebP fallback because this browser lacks native AVIF encoding)'
        : '';

      setLastSummary(
        lang === 'id'
          ? `Berhasil dioptimalkan: ${formatBytesCompact(compressed.originalBytes)} → ${formatBytesCompact(compressed.compressedBytes)} (hemat ${savedPct}% · ${compressed.mimeType.replace('image/', '').toUpperCase()})${fallbackNote}`
          : `Optimized: ${formatBytesCompact(compressed.originalBytes)} → ${formatBytesCompact(compressed.compressedBytes)} (${savedPct}% smaller · ${compressed.mimeType.replace('image/', '').toUpperCase()})${fallbackNote}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'id'
            ? 'Gagal mengompresi gambar.'
            : 'Image compression failed.'
      );
    } finally {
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
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header & Storage Savings */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {lang === 'id'
              ? `Pustaka Media & Kompresi Gambar (${siteHostname})`
              : `Media Library & Image Optimizer (${siteHostname})`}
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Bebas unggah format gambar apa saja (PNG, JPG, GIF, BMP, WebP, dll). File otomatis dikompresi di browser sebelum disimpan agar situs cepat & hemat ruang.'
              : 'Upload any image format freely (PNG, JPG, GIF, BMP, WebP, etc.). Files are compressed directly in your browser before storage.'}
          </p>
        </div>
        <div className="font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
          {siteMedia.length} {lang === 'id' ? 'gambar' : 'images'} ·{' '}
          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
            {lang === 'id' ? 'Hemat' : 'Saved'} {formatBytesCompact(totalSavedBytes)}
          </span>
        </div>
      </div>

      {/* Quality Preset Selector (3 choices confirmed by user) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {PRESET_ORDER.map((key) => {
          const spec = COMPRESSION_PRESETS[key];
          const active = preset === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                  : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] hover:border-slate-300 dark:hover:border-[#32394A]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  {lang === 'id' ? spec.labelId : spec.labelEn}
                </span>
                <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400 tabular-nums">
                  {spec.shortTag}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {lang === 'id' ? spec.descriptionId : spec.descriptionEn}
              </p>
            </button>
          );
        })}
      </div>

      {/* Drag & Drop Upload Zone (Strict image/* only) */}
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
        className={`p-6 rounded-xl border-2 border-dashed transition-colors text-center ${
          draggingFile
            ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
            : 'border-slate-300 dark:border-[#2A303E] bg-white dark:bg-[#13161C]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          aria-label={lang === 'id' ? 'Pilih file gambar' : 'Select image file'}
          onChange={(e) => void handleFiles(e.target.files)}
          className="sr-only"
        />
        <div className="mx-auto w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#1C212E] text-blue-600 dark:text-blue-400 flex items-center justify-center mb-3">
          {uploading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <UploadCloud className="w-5 h-5" />
          )}
        </div>
        <p className="text-xs font-semibold text-slate-900 dark:text-white">
          {uploading
            ? lang === 'id'
              ? 'Mengompresi & menyimpan gambar...'
              : 'Compressing & saving image...'
            : lang === 'id'
              ? 'Seret & lepas gambar di sini, atau klik untuk memilih file'
              : 'Drag and drop an image here, or click to select a file'}
        </p>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          {lang === 'id'
            ? `Hanya menerima image/* (maks. 12 MB) · Preset aktif: ${COMPRESSION_PRESETS[preset].labelId} (${COMPRESSION_PRESETS[preset].shortTag})`
            : `Accepts image/* only (max 12 MB) · Active preset: ${COMPRESSION_PRESETS[preset].labelEn} (${COMPRESSION_PRESETS[preset].shortTag})`}
        </p>
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
        >
          <ImagePlus className="w-3.5 h-3.5" />
          <span>{lang === 'id' ? 'Pilih Gambar dari Perangkat' : 'Choose Image'}</span>
        </button>
      </div>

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

      {/* Uploaded Media Gallery */}
      {siteMedia.length === 0 ? (
        <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] text-center text-xs text-slate-500 dark:text-slate-400">
          {lang === 'id'
            ? 'Belum ada gambar terunggah untuk situs ini. Unggah gambar pertama Anda di atas untuk dipakai di Hero, Artikel Go-Blog, atau Katalog Produk.'
            : 'No images uploaded for this site yet. Upload your first image above to use in Hero sections, Go-Blog posts, or Products.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {siteMedia.map((asset) => {
            const savedPct =
              asset.originalBytes > 0
                ? Math.max(
                    0,
                    Math.round(
                      ((asset.originalBytes - asset.compressedBytes) / asset.originalBytes) * 100
                    )
                  )
                : 0;

            return (
              <div
                key={asset.id}
                className="rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/10] bg-slate-100 dark:bg-[#0B0D11] overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.url}
                    alt={asset.filename}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {asset.filename}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {asset.mimeType.replace('image/', '').toUpperCase()} ·{' '}
                      {formatBytesCompact(asset.compressedBytes)}
                      {savedPct > 0 ? ` (-${savedPct}%)` : ''}
                      {asset.width > 0 ? ` · ${asset.width}×${asset.height}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 pt-1">
                    {onAttachImage && (
                      <button
                        type="button"
                        onClick={() => onAttachImage(asset.url, asset.filename)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-[11px] font-medium truncate cursor-pointer"
                      >
                        {attachLabel ?? (lang === 'id' ? 'Pasang ke Blok' : 'Use in Block')}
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
  );
}
