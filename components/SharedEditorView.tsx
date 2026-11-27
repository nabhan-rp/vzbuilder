'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Edit3,
  Eye,
  GlobeLock,
  Loader2,
  Save,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  MediaFolder,
  SiteMediaAsset,
  SiteProject,
} from '@/lib/types';
import { ShortlinkModal, type ShortlinkModalTarget } from './ShortlinkModal';
import { VisualBuilder } from './VisualBuilder';

interface SharedEditorViewProps {
  shareToken: string;
}

export function SharedEditorView({ shareToken }: SharedEditorViewProps) {
  const [visitorEmailInput, setVisitorEmailInput] = useState('');
  const [activeVisitorEmail, setActiveVisitorEmail] = useState('');
  const [guestDisplayName, setGuestDisplayName] = useState('Kolaborator Tamu');

  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [roleLabel, setRoleLabel] = useState('');
  const [errorReason, setErrorReason] = useState<string | null>(null);

  const [site, setSite] = useState<SiteProject | null>(null);
  const [media, setMedia] = useState<SiteMediaAsset[]>([]);
  const [folders, setFolders] = useState<MediaFolder[]>([]);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [shortlinkTarget, setShortlinkTarget] = useState<ShortlinkModalTarget | null>(null);

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3200);
  };

  const resolveShareSession = useCallback(
    async (emailToVerify?: string, showLoadingSpinner: boolean = true) => {
      if (showLoadingSpinner) {
        setLoading(true);
      }
      try {
        const emailParam =
          emailToVerify && emailToVerify.trim()
            ? `&email=${encodeURIComponent(emailToVerify.trim().toLowerCase())}`
            : '';
        const resolveRes = await fetch(
          `/api/collab/resolve?token=${encodeURIComponent(shareToken)}${emailParam}`,
          { cache: 'no-store' }
        );

        const resolveData = (await resolveRes.json()) as {
          allowed?: boolean;
          canEdit?: boolean;
          roleLabel?: string;
          site?: SiteProject;
          media?: SiteMediaAsset[];
          mediaFolders?: MediaFolder[];
          error?: string;
        };

        if (Array.isArray(resolveData.media)) setMedia(resolveData.media);
        if (Array.isArray(resolveData.mediaFolders)) setFolders(resolveData.mediaFolders);

        if (!resolveRes.ok || !resolveData.allowed || !resolveData.site) {
          setAllowed(false);
          setCanEdit(false);
          setRoleLabel(resolveData.roleLabel ?? 'Akses Ditolak');
          setErrorReason(
            resolveData.error ??
              'Tautan berbagi editor tidak aktif atau membutuhkan email SSO yang terdaftar.'
          );
          return;
        }

        setAllowed(true);
        setCanEdit(Boolean(resolveData.canEdit));
        setRoleLabel(resolveData.roleLabel ?? 'Kolaborator');
        setSite(resolveData.site);
        setErrorReason(null);
      } finally {
        setLoading(false);
      }
    },
    [shareToken]
  );

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      await Promise.resolve();
      if (!active) return;
      await resolveShareSession(activeVisitorEmail, false);
    };
    void loadInitial();
    return () => {
      active = false;
    };
  }, [resolveShareSession, activeVisitorEmail]);

  const handleSaveSharedSite = async (targetSite: SiteProject) => {
    if (!canEdit) {
      notify('Mode Baca-Saja (View-Only): Penyimpanan dinonaktifkan.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/sites/${encodeURIComponent(targetSite.id)}/collab`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync_patch',
          shareToken,
          visitorEmail: activeVisitorEmail || undefined,
          displayName: activeVisitorEmail || guestDisplayName,
          patch: {
            name: targetSite.name,
            seoTitle: targetSite.seoTitle,
            seoDescription: targetSite.seoDescription,
            theme: targetSite.theme,
            blocks: targetSite.blocks,
            posts: targetSite.posts,
            products: targetSite.products,
          },
        }),
      });
      const data = (await res.json()) as { site?: SiteProject; error?: string };
      if (!res.ok || !data.site) {
        notify(data.error ?? 'Gagal menyinkronkan perubahan kolaborasi.');
        return;
      }
      setSite(data.site);
      notify('Perubahan kolaborasi berhasil disinkronkan secara real-time.');
    } finally {
      setSaving(false);
    }
  };

  if (loading && !site) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D11] flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>Membuka sesi editor kolaboratif...</span>
        </div>
      </div>
    );
  }

  if (!allowed || !site) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D11] flex items-center justify-center p-6">
        <div className="max-w-lg w-full p-6 rounded-2xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tautan Editor Kolaboratif Dibatasi
              </h1>
              <p className="font-mono text-xs text-slate-500">
                Token: {shareToken} · X-Robots-Tag: noindex
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {errorReason}
          </p>

          {/* Allow invited SSO email verification even when public link is disabled */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveVisitorEmail(visitorEmailInput.trim().toLowerCase());
            }}
            className="pt-2 border-t border-slate-200 dark:border-[#232732] space-y-2"
          >
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Diundang via Email Login SSO (accounts.vz.gay)? Masukkan email Anda:
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={visitorEmailInput}
                onChange={(e) => setVisitorEmailInput(e.target.value)}
                placeholder="email.sso.anda@gmail.com"
                className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Verifikasi Email
              </button>
            </div>
          </form>

          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Dasbor Utama VZ Builder</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D11] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Shared Editor Top Bar */}
      <header className="h-14 border-b border-slate-200 dark:border-[#1E222D] bg-white dark:bg-[#11141B] px-4 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#252B39] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Studio Utama</span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                {site.name}
              </span>
              <span className="font-mono text-xs text-blue-600 dark:text-blue-400 truncate">
                ({site.hostname})
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1 font-mono">
                <GlobeLock className="w-3 h-3 text-emerald-600" />
                noindex, nofollow
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                {canEdit ? (
                  <>
                    <Edit3 className="w-3 h-3 text-emerald-600" />
                    <span>{roleLabel}</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3 text-amber-600" />
                    <span>{roleLabel}</span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Right Controls: SSO Email / Identity Switcher + Real-time Save */}
        <div className="flex items-center gap-2 shrink-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveVisitorEmail(visitorEmailInput.trim().toLowerCase());
              notify(
                visitorEmailInput.trim()
                  ? `Identitas kolaborator diatur ke ${visitorEmailInput.trim().toLowerCase()}`
                  : 'Menggunakan akses tautan publik'
              );
            }}
            className="hidden md:flex items-center gap-1.5"
          >
            <input
              type="text"
              value={visitorEmailInput}
              onChange={(e) => {
                setVisitorEmailInput(e.target.value);
                if (!e.target.value.includes('@')) {
                  setGuestDisplayName(e.target.value || 'Kolaborator Tamu');
                }
              }}
              placeholder="Email SSO (accounts.vz.gay) / Nama"
              aria-label="Identitas Email SSO Kolaborator"
              className="w-52 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium hover:bg-slate-100 dark:hover:bg-[#1C212E] cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>Terapkan</span>
            </button>
          </form>

          {canEdit && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveSharedSite(site)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Simpan & Sinkronkan</span>
            </button>
          )}
        </div>
      </header>

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg flex items-center gap-2"
        >
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <VisualBuilder
        lang="id"
        site={site}
        media={media}
        folders={folders}
        readOnly={!canEdit}
        shareToken={shareToken}
        collaboratorDisplayName={
          activeVisitorEmail ? activeVisitorEmail.split('@')[0] : guestDisplayName
        }
        collaboratorEmail={activeVisitorEmail || undefined}
        onMediaUploaded={(asset) => setMedia((prev) => [asset, ...prev])}
        onMediaUpdated={(asset) =>
          setMedia((prev) => prev.map((m) => (m.id === asset.id ? asset : m)))
        }
        onMediaDeleted={(id) => setMedia((prev) => prev.filter((m) => m.id !== id))}
        onFoldersChanged={(next) => setFolders(next)}
        onChangeSite={(updated) => setSite(updated)}
        onSaveSite={handleSaveSharedSite}
        onSchedulePost={() =>
          notify('Penjadwalan Auto-Post tersedia di studio utama pemilik situs.')
        }
        onOpenShortlink={(target) => setShortlinkTarget(target)}
        onNotify={notify}
      />

      {shortlinkTarget && (
        <ShortlinkModal
          isOpen={Boolean(shortlinkTarget)}
          lang="id"
          target={shortlinkTarget}
          recentShortlinks={[]}
          onClose={() => setShortlinkTarget(null)}
          onCreated={(record) => {
            notify(`Shortlink ${record.shortUrl} berhasil dibuat.`);
          }}
        />
      )}
    </div>
  );
}
