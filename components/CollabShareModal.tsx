'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Eye,
  GlobeLock,
  Link2,
  Loader2,
  MailPlus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  CollabParticipantPresence,
  CollaboratorRole,
  Language,
  PublicShareAccessMode,
  SiteCollabShareConfig,
  SiteProject,
} from '@/lib/types';

interface CollabShareModalProps {
  site: SiteProject;
  lang: Language;
  participants: CollabParticipantPresence[];
  currentUserEmail?: string;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onClose: () => void;
  onCollabUpdated: (nextCollab: SiteCollabShareConfig) => void;
}

export function CollabShareModal({
  site,
  lang,
  participants,
  currentUserEmail,
  getAuthHeaders,
  onClose,
  onCollabUpdated,
}: CollabShareModalProps) {
  const [collabShare, setCollabShare] = useState<SiteCollabShareConfig | null>(
    site.collabShare ?? null
  );
  const [loading, setLoading] = useState(!site.collabShare);
  const [savingShare, setSavingShare] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CollaboratorRole>('editor');
  const [inviting, setInviting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadCollab = async () => {
      try {
        const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
        const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/collab`, {
          headers: authHeaders,
          cache: 'no-store',
        });
        const data = (await res.json()) as {
          collabShare?: SiteCollabShareConfig;
        };
        if (active && res.ok && data.collabShare) {
          setCollabShare(data.collabShare);
          onCollabUpdated(data.collabShare);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCollab();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [site.id]);

  const shareEditorUrl =
    typeof window !== 'undefined' && collabShare
      ? `${window.location.origin}/edit/${collabShare.shareToken}`
      : collabShare
        ? `https://builder.vz.gay/edit/${collabShare.shareToken}`
        : '';

  const handleUpdateShareSettings = async (patch: {
    shareEnabled?: boolean;
    publicAccessMode?: PublicShareAccessMode;
    rotateToken?: boolean;
  }) => {
    if (!collabShare) return;
    setSavingShare(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/collab`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_share_settings',
          shareEnabled: patch.shareEnabled ?? collabShare.shareEnabled,
          publicAccessMode: patch.publicAccessMode ?? collabShare.publicAccessMode,
          rotateToken: patch.rotateToken === true,
        }),
      });
      const data = (await res.json()) as {
        collabShare?: SiteCollabShareConfig;
        error?: string;
      };
      if (!res.ok || !data.collabShare) {
        setErrorMsg(data.error ?? 'Gagal memperbarui pengaturan tautan berbagi.');
        return;
      }
      setCollabShare(data.collabShare);
      onCollabUpdated(data.collabShare);
      setFeedbackMsg(
        patch.rotateToken
          ? 'Tautan berbagi editor berhasil direset dengan token baru.'
          : 'Pengaturan tautan berbagi editor berhasil disimpan.'
      );
    } finally {
      setSavingShare(false);
    }
  };

  const handleCopyShareLink = async () => {
    if (!shareEditorUrl) return;
    try {
      await navigator.clipboard.writeText(shareEditorUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // clipboard denied
    }
  };

  const handleInviteCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    try {
      const origin =
        typeof window !== 'undefined' ? window.location.origin : 'https://builder.vz.gay';
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/collab`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_collaborator',
          email: inviteEmail.trim(),
          role: inviteRole,
          invitedByEmail: currentUserEmail || site.ownerEmail,
          origin,
        }),
      });
      const data = (await res.json()) as {
        collabShare?: SiteCollabShareConfig;
        emailDelivery?: { status: string };
        error?: string;
      };
      if (!res.ok || !data.collabShare) {
        setErrorMsg(data.error ?? 'Gagal menambahkan kolaborator.');
        return;
      }
      setCollabShare(data.collabShare);
      onCollabUpdated(data.collabShare);
      const invitedTarget = inviteEmail.trim().toLowerCase();
      setInviteEmail('');
      setFeedbackMsg(
        `Akses instan diberikan ke ${invitedTarget} (${inviteRole === 'editor' ? 'Can Edit' : 'View-Only'}) & email undangan dikirim via Brevo (noreply@imy.li).`
      );
    } finally {
      setInviting(false);
    }
  };

  const handleRemoveCollaborator = async (email: string) => {
    setErrorMsg(null);
    setFeedbackMsg(null);
    const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
    const res = await fetch(`/api/sites/${encodeURIComponent(site.id)}/collab`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'remove_collaborator',
        email,
      }),
    });
    const data = (await res.json()) as { collabShare?: SiteCollabShareConfig };
    if (res.ok && data.collabShare) {
      setCollabShare(data.collabShare);
      onCollabUpdated(data.collabShare);
      setFeedbackMsg(`Akses kolaborator ${email} telah dicabut.`);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bagikan Tampilan Editor & Kolaborasi Real-Time"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-[min(672px,calc(100vw-1.5rem))] rounded-2xl border border-slate-200 dark:border-[#242936] bg-white dark:bg-[#11141B] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E222D] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? `Bagikan Editor & Kolaborasi Real-Time — ${site.name}`
                  : `Share Editor & Real-Time Collaboration — ${site.name}`}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                {site.hostname} · Durable Object Room (desk.vz.gay sync) · No-Index SEO
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal kolaborasi"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C212E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {loading || !collabShare ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memuat ruang kolaborasi...</span>
            </div>
          ) : (
            <>
              {/* 1. Active Live Presence in Room */}
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>
                      {lang === 'id'
                        ? `Kolaborator Aktif Saat Ini (${participants.length})`
                        : `Active Live Collaborators (${participants.length})`}
                    </span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    Rev #{collabShare.collabVersion}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {participants.length === 0 ? (
                    <span className="text-[11px] text-slate-500">
                      Hanya Anda yang sedang membuka sesi editor ini.
                    </span>
                  ) : (
                    participants.map((p) => (
                      <div
                        key={p.clientId}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#252B39] bg-white dark:bg-[#141821]"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: p.colorHex }}
                        />
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {p.displayName}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">
                          ({p.role} · tab:{p.activeTab})
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* 2. Public Share Editor View Link (noindex SEO) */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#141821] space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>
                        {lang === 'id'
                          ? 'Share Link Tampilan Editor Publik (Anti-Index SEO)'
                          : 'Public Editor View Share Link (No-Index SEO)'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Dilengkapi header <code className="font-mono">X-Robots-Tag: noindex, nofollow</code> dan blokir <code className="font-mono">robots.txt (/edit/*)</code> agar tidak pernah muncul di Google.
                    </p>
                  </div>

                  <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={collabShare.shareEnabled}
                      disabled={savingShare}
                      onChange={(e) =>
                        void handleUpdateShareSettings({ shareEnabled: e.target.checked })
                      }
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {collabShare.shareEnabled ? 'Link Aktif' : 'Link Nonaktif'}
                    </span>
                  </label>
                </div>

                {/* Permission Mode Selector: View-Only vs Can Edit */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={savingShare}
                    onClick={() =>
                      void handleUpdateShareSettings({ publicAccessMode: 'view' })
                    }
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                      collabShare.publicAccessMode === 'view'
                        ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                        : 'border-slate-200 dark:border-[#262C3A] hover:bg-slate-50 dark:hover:bg-[#191E2A]'
                    }`}
                  >
                    <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        View-Only (Hanya Lihat Editor)
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Pengunjung link dapat melihat kanvas & struktur blok secara live tanpa mengubah isi.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={savingShare}
                    onClick={() =>
                      void handleUpdateShareSettings({ publicAccessMode: 'edit' })
                    }
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                      collabShare.publicAccessMode === 'edit'
                        ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                        : 'border-slate-200 dark:border-[#262C3A] hover:bg-slate-50 dark:hover:bg-[#191E2A]'
                    }`}
                  >
                    <Edit3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Can Edit (Kolaborasi Langsung)
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Pengunjung yang memiliki link dapat ikut mengedit blok & teks secara real-time.
                      </p>
                    </div>
                  </button>
                </div>

                {/* Copyable Share URL + Rotate Token */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11]">
                    <GlobeLock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      readOnly
                      aria-label="URL Share Link Editor"
                      value={shareEditorUrl}
                      className="w-full bg-transparent font-mono text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold cursor-pointer"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin Link</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={savingShare}
                      onClick={() => void handleUpdateShareSettings({ rotateToken: true })}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330] font-medium cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reset Token</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. Invite Collaborator via SSO Login Email (accounts.vz.gay) + Brevo Notification */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#141821] space-y-3.5">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MailPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>
                      Undang Kolaborator via Email Login SSO (accounts.vz.gay)
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Masukkan email yang dipakai kolaborator untuk login SSO di{' '}
                    <code className="font-mono">accounts.vz.gay</code> (mis. Gmail/email kerja).{' '}
                    <strong className="text-amber-700 dark:text-amber-400">
                      Bukan alamat mailbox internal @imy.li atau mail.vz.gay.
                    </strong>
                  </p>
                </div>

                <form
                  onSubmit={handleInviteCollaborator}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="nama.kolaborator@gmail.com (Email Login SSO)"
                    aria-label="Email Login SSO Kolaborator"
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as CollaboratorRole)}
                    aria-label="Peran kolaborator"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <option value="editor">Editor (Can Edit)</option>
                    <option value="viewer">Viewer (View-Only)</option>
                  </select>
                  <button
                    type="submit"
                    disabled={inviting || !inviteEmail.trim()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 text-white font-semibold cursor-pointer shrink-0"
                  >
                    {inviting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <MailPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Undang & Kirim Email</span>
                  </button>
                </form>

                {/* Collaborators Table */}
                <div className="space-y-1.5 pt-1">
                  {collabShare.collaborators.length === 0 ? (
                    <div className="text-[11px] text-slate-500 py-2">
                      Belum ada email kolaborator SSO terdaftar.
                    </div>
                  ) : (
                    collabShare.collaborators.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#232834] bg-[#FAFAFA] dark:bg-[#0B0D11]"
                      >
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {c.email}
                          </div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                              <ShieldCheck className="w-3 h-3" />
                              {c.role === 'editor' ? 'Editor (Can Edit)' : 'Viewer (View-Only)'}
                            </span>
                            <span>·</span>
                            <span>
                              Brevo: {c.emailDeliveryStatus === 'sent_brevo' ? 'Terkirim' : 'Tercatat'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRemoveCollaborator(c.email)}
                          aria-label={`Hapus kolaborator ${c.email}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
                >
                  {errorMsg}
                </div>
              )}

              {feedbackMsg && (
                <div
                  role="status"
                  className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300"
                >
                  {feedbackMsg}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
