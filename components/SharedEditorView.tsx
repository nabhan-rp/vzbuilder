'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Edit3,
  Eye,
  FilePenLine,
  GlobeLock,
  Loader2,
  LogIn,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  getAuth0AccessToken,
  initializeAuth0Session,
  loginWithAuth0,
} from '@/lib/auth0Client';
import type { Auth0PublicConfig } from '@/lib/auth0Helpers';
import { mergeRemoteSiteSnapshot } from '@/lib/collabSync';
import type {
  AuthSessionUser,
  MediaFolder,
  SiteMediaAsset,
  SiteProject,
  SiteStatus,
} from '@/lib/types';
import { ShortlinkModal, type ShortlinkModalTarget } from './ShortlinkModal';
import { VisualBuilder } from './VisualBuilder';

interface SharedEditorViewProps {
  shareToken: string;
  auth0Config: Auth0PublicConfig;
}

export function SharedEditorView({ shareToken, auth0Config }: SharedEditorViewProps) {
  const [user, setUser] = useState<AuthSessionUser>({
    isAuthenticated: false,
    email: '',
    name: '',
    sub: '',
    provider: 'auth0_galbay',
  });
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [roleLabel, setRoleLabel] = useState('');
  const [errorReason, setErrorReason] = useState<string | null>(null);

  const [site, setSite] = useState<SiteProject | null>(null);
  const [media, setMedia] = useState<SiteMediaAsset[]>([]);
  const [folders, setFolders] = useState<MediaFolder[]>([]);
  const [saving, setSaving] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [shortlinkTarget, setShortlinkTarget] = useState<ShortlinkModalTarget | null>(null);

  const clientIdRef = useRef<string>('');

  const notify = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 3200);
  };

  useEffect(() => {
    if (!clientIdRef.current) {
      clientIdRef.current = `vzs_${Math.random().toString(36).slice(2, 10)}`;
    }
    let active = true;
    void initializeAuth0Session({
      domain: auth0Config.domain,
      clientId: auth0Config.clientId,
    }).then((res) => {
      if (!active) return;
      setUser(res.user);
      setAuthReady(true);
    });
    return () => {
      active = false;
    };
  }, [auth0Config.domain, auth0Config.clientId]);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    if (user.isAuthenticated) {
      try {
        const token = await getAuth0AccessToken({
          domain: auth0Config.domain,
          clientId: auth0Config.clientId,
        });
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      } catch {
        // ignore
      }
    }
    return headers;
  }, [user.isAuthenticated, auth0Config.domain, auth0Config.clientId]);

  const resolveShareSession = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();
      const resolveRes = await fetch(
        `/api/collab/resolve?token=${encodeURIComponent(shareToken)}`,
        { headers, cache: 'no-store' }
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
            'Tautan berbagi editor tidak aktif atau membutuhkan login SSO accounts.vz.gay yang terdaftar.'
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
  }, [shareToken, getAuthHeaders]);

  useEffect(() => {
    if (!authReady) return;
    const timer = window.setTimeout(() => {
      void resolveShareSession();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [authReady, resolveShareSession]);

  const handleSsoLogin = async () => {
    setAuthBusy(true);
    try {
      const res = await loginWithAuth0(
        { domain: auth0Config.domain, clientId: auth0Config.clientId },
        { screenHint: 'login' }
      );
      if (res.mode === 'popup' && res.user) {
        setUser(res.user);
        notify(`Masuk sebagai ${res.user.email || res.user.name}`);
      }
    } catch {
      notify('Gagal memulai login SSO accounts.vz.gay.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSaveSharedSite = async (
    targetSite: SiteProject,
    targetStatus: SiteStatus = 'published',
    collabClientId?: string
  ): Promise<boolean> => {
    if (!canEdit) {
      notify('Mode Baca-Saja (View-Only): Penyimpanan dinonaktifkan.');
      return false;
    }
    const isDraft = targetStatus === 'draft';
    if (isDraft) setSavingDraft(true);
    else setSaving(true);

    try {
      const authHeaders = await getAuthHeaders();
      const res = await fetch(`/api/sites/${encodeURIComponent(targetSite.id)}/collab`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sync_patch',
          shareToken,
          clientId: collabClientId || clientIdRef.current,
          displayName: user.email || user.name || 'Kolaborator',
          patch: {
            name: targetSite.name,
            seoTitle: targetSite.seoTitle,
            seoDescription: targetSite.seoDescription,
            status: targetStatus,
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
        return false;
      }
      setSite((prev) =>
        prev
          ? mergeRemoteSiteSnapshot(prev, data.site!, {
              focusedFieldKey: null,
              isActivelyTyping: false,
            })
          : data.site!
      );
      notify(
        isDraft
          ? 'Draf kolaborasi berhasil disimpan.'
          : 'Perubahan kolaborasi berhasil disinkronkan & dipublikasikan.'
      );
      return true;
    } catch {
      notify('Kesalahan jaringan saat menyinkronkan kolaborasi.');
      return false;
    } finally {
      if (isDraft) setSavingDraft(false);
      else setSaving(false);
    }
  };

  if (loading && !site) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D11] flex items-center justify-center p-6">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>Memverifikasi izin sesi editor kolaboratif...</span>
        </div>
      </div>
    );
  }

  if (!allowed || !site) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#0B0D11] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full p-6 rounded-2xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tautan Editor Kolaboratif Dibatasi
              </h1>
              <p className="font-mono text-xs text-slate-500 truncate">
                X-Robots-Tag: noindex, nofollow
              </p>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {errorReason}
          </p>

          {/* Verified Auth0 SSO Login (never trusts unverified manual email strings) */}
          <div className="pt-3 border-t border-slate-200 dark:border-[#232732] space-y-2.5">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {user.isAuthenticated
                ? `Anda masuk sebagai ${user.email}, namun email ini belum terdaftar sebagai kolaborator situs ini.`
                : 'Diundang via Email Login SSO (accounts.vz.gay)? Masuk menggunakan akun SSO terverifikasi untuk membuka akses.'}
            </p>
            {!user.isAuthenticated && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleSsoLogin()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {authBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogIn className="w-3.5 h-3.5" />
                )}
                <span>Masuk dengan SSO (accounts.vz.gay)</span>
              </button>
            )}
          </div>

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
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#FAFAFA] dark:bg-[#0B0D11] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Shared Editor Top Bar */}
      <header className="h-14 border-b border-slate-200 dark:border-[#1E222D] bg-white dark:bg-[#11141B] px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#252B39] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Studio Utama</span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                {site.name}
              </span>
              <span className="hidden sm:inline font-mono text-xs text-blue-600 dark:text-blue-400 truncate">
                ({site.hostname})
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <span className="hidden sm:inline-flex items-center gap-1 font-mono">
                <GlobeLock className="w-3 h-3 text-emerald-600" />
                noindex
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300 truncate">
                {canEdit ? (
                  <>
                    <Edit3 className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span className="truncate">{roleLabel}</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3 h-3 text-amber-600 shrink-0" />
                    <span className="truncate">{roleLabel}</span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Right Controls: Verified SSO Identity + Save Draft & Publish */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user.isAuthenticated ? (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-mono text-slate-600 dark:text-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span className="max-w-[160px] truncate">{user.email}</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void handleSsoLogin()}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C212E] cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-600" />
              <span>Masuk SSO</span>
            </button>
          )}

          {canEdit && (
            <>
              <button
                type="button"
                disabled={savingDraft || saving}
                onClick={() => void handleSaveSharedSite(site, 'draft', clientIdRef.current)}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1A1F2B] disabled:opacity-50 text-xs font-medium cursor-pointer"
              >
                {savingDraft ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FilePenLine className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Simpan Draf</span>
              </button>
              <button
                type="button"
                disabled={saving || savingDraft}
                onClick={() => void handleSaveSharedSite(site, 'published', clientIdRef.current)}
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Simpan &amp; Terbitkan</span>
              </button>
            </>
          )}
        </div>
      </header>

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-medium shadow-lg flex items-center gap-2 max-w-md"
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
        actorEmail={user.email || undefined}
        getAuthHeaders={getAuthHeaders}
        collaboratorDisplayName={
          user.isAuthenticated ? user.name || user.email.split('@')[0] : 'Kolaborator Tamu'
        }
        collaboratorEmail={user.isAuthenticated ? user.email : undefined}
        onMediaUploaded={(asset) => setMedia((prev) => [asset, ...prev])}
        onMediaUpdated={(asset) =>
          setMedia((prev) => prev.map((m) => (m.id === asset.id ? asset : m)))
        }
        onMediaDeleted={(id) => setMedia((prev) => prev.filter((m) => m.id !== id))}
        onFoldersChanged={(next) => setFolders(next)}
        onFolderDeleted={({ folders: nextFolders, trashedAssetIds }) => {
          setFolders(nextFolders);
          if (trashedAssetIds.length > 0) {
            const trashedSet = new Set(trashedAssetIds);
            setMedia((prev) => prev.filter((m) => !trashedSet.has(m.id)));
          }
        }}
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
