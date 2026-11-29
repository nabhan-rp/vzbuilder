'use client';

import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  X,
} from 'lucide-react';
import type { Language, ShortlinkEntry } from '@/lib/types';

export interface ShortlinkModalTarget {
  targetUrl: string;
  title: string;
  siteId?: string;
  postId?: string;
  productId?: string;
  existingShortUrl?: string;
}

interface ShortlinkModalProps {
  isOpen: boolean;
  lang: Language;
  target: ShortlinkModalTarget | null;
  recentShortlinks: ShortlinkEntry[];
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onCreated: (entry: ShortlinkEntry, target: ShortlinkModalTarget) => void;
  onClose: () => void;
}

export function ShortlinkModal({
  isOpen,
  lang,
  target,
  recentShortlinks,
  getAuthHeaders,
  onCreated,
  onClose,
}: ShortlinkModalProps) {
  const [customSlug, setCustomSlug] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdUrl, setCreatedUrl] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  if (!isOpen || !target) return null;

  const activeShortUrl = createdUrl ?? target.existingShortUrl ?? null;

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl((prev) => (prev === url ? null : prev)), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/shortlinks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          targetUrl: target.targetUrl,
          customSlug: customSlug.trim() || undefined,
          title: target.title,
          siteId: target.siteId,
          postId: target.postId,
          productId: target.productId,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        entry?: ShortlinkEntry;
        shortUrl?: string;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.entry) {
        setErrorMsg(
          data.error ??
            (lang === 'id'
              ? 'Gagal membuat tautan pendek imy.li.'
              : 'Failed to generate imy.li shortlink.')
        );
        return;
      }

      setCreatedUrl(data.entry.shortUrl);
      setCustomSlug('');
      onCreated(data.entry, target);
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal terhubung ke layanan pemendek tautan imy.li.'
          : 'Unable to reach imy.li shortener service.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const siteShortlinks = target.siteId
    ? recentShortlinks.filter((s) => s.siteId === target.siteId).slice(0, 5)
    : recentShortlinks.slice(0, 5);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'id' ? 'Pemendek Tautan imy.li' : 'imy.li URL Shortener'}
    >
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Link2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              {lang === 'id'
                ? 'Pendekkan Tautan via imy.li (VZ Links)'
                : 'Shorten URL via imy.li (VZ Links)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732]">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'id' ? 'URL Tujuan' : 'Destination URL'}
            </div>
            <div className="mt-0.5 font-mono text-xs text-slate-900 dark:text-white break-all">
              {target.targetUrl}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="shortlink-custom-slug"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                {lang === 'id' ? 'Custom Slug (opsional)' : 'Custom Slug (optional)'}
              </label>
              <div className="flex items-center rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] overflow-hidden focus-within:ring-2 focus-within:ring-blue-600">
                <span className="px-3 py-2 text-xs font-mono text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-[#2A303E] shrink-0">
                  https://imy.li/s/
                </span>
                <input
                  id="shortlink-custom-slug"
                  type="text"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value)}
                  placeholder={lang === 'id' ? 'kosongkan untuk kode acak' : 'leave blank for random'}
                  className="flex-1 px-3 py-2 bg-transparent font-mono text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="p-2.5 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
              >
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              <span>
                {submitting
                  ? lang === 'id'
                    ? 'Membuat tautan imy.li...'
                    : 'Generating imy.li link...'
                  : lang === 'id'
                    ? 'Buat Tautan Pendek imy.li'
                    : 'Create imy.li Shortlink'}
              </span>
            </button>
          </form>

          {activeShortUrl && (
            <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                  {lang === 'id' ? 'Tautan Pendek Aktif' : 'Active Shortlink'}
                </div>
                <a
                  href={activeShortUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline break-all inline-flex items-center gap-1"
                >
                  <span>{activeShortUrl}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(activeShortUrl)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedUrl === activeShortUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{lang === 'id' ? 'Tersalin' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{lang === 'id' ? 'Salin' : 'Copy'}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {siteShortlinks.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-[#232732] space-y-2">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{lang === 'id' ? 'Riwayat Tautan Pendek' : 'Recent Shortlinks'}</span>
                <a
                  href="https://links.vz.gay"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                >
                  <span>links.vz.gay</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="space-y-1.5">
                {siteShortlinks.map((item) => (
                  <div
                    key={item.slug}
                    className="flex items-center justify-between gap-2 text-xs py-1"
                  >
                    <a
                      href={item.shortUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-blue-600 dark:text-blue-400 hover:underline truncate"
                    >
                      {item.shortUrl}
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.shortUrl)}
                      aria-label={`Salin ${item.shortUrl}`}
                      className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                    >
                      {copiedUrl === item.shortUrl ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
