'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  Mail,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  getEffectiveOwnershipTransferState,
  getServiceDisplayName,
  normalizeTransferEmail,
} from '@/lib/siteOwnershipTransfer';
import type {
  AutoPostLog,
  Language,
  SiteOwnershipTransferMode,
  SiteProject,
} from '@/lib/types';

interface SiteOwnershipTransferPanelProps {
  lang: Language;
  site: SiteProject;
  actorEmail?: string;
  isLocalPreviewRuntime?: boolean;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onSiteTransferred: (payload: {
    site: SiteProject;
    auditLogs?: AutoPostLog[];
    status: 'pending' | 'completed' | 'cancelled' | 'declined';
    transferredMediaCount?: number;
  }) => void;
  onNotify: (msg: string) => void;
}

export function SiteOwnershipTransferPanel({
  lang,
  site,
  actorEmail,
  isLocalPreviewRuntime = false,
  getAuthHeaders,
  onSiteTransferred,
  onNotify,
}: SiteOwnershipTransferPanelProps) {
  const [transferMode, setTransferMode] =
    useState<SiteOwnershipTransferMode>('invite_accept');
  const [targetEmail, setTargetEmail] = useState('');
  const [confirmationHostname, setConfirmationHostname] = useState('');
  const [retainPreviousOwnerAsEditor, setRetainPreviousOwnerAsEditor] = useState(true);
  const [transferSiteMedia, setTransferSiteMedia] = useState(true);
  const [rotateSecurityTokens, setRotateSecurityTokens] = useState(true);
  const [note, setNote] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const transferState = useMemo(
    () => getEffectiveOwnershipTransferState(site),
    [site]
  );
  const pending = transferState.pending;
  const history = transferState.history;

  const normalizedActor = normalizeTransferEmail(actorEmail);
  const normalizedOwner = normalizeTransferEmail(site.ownerEmail);
  const isOwner =
    Boolean(normalizedActor && normalizedActor === normalizedOwner) ||
    isLocalPreviewRuntime;
  const isPendingRecipient = Boolean(
    pending && normalizedActor && pending.toEmail === normalizedActor
  );
  const canTestAcceptInPreview = Boolean(pending && isLocalPreviewRuntime);

  const hostnameMatches =
    confirmationHostname.trim().toLowerCase() === site.hostname.trim().toLowerCase();
  const canSubmit =
    isOwner &&
    !busyAction &&
    targetEmail.trim().length > 3 &&
    hostnameMatches;

  const serviceBadgeLabel = getServiceDisplayName(site.service);

  const callTransferApi = async (
    payload: Record<string, unknown>,
    actionTag: string
  ) => {
    setBusyAction(actionTag);
    setErrorMsg(null);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch(
        `/api/sites/${encodeURIComponent(site.id)}/transfer`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...authHeaders,
          },
          credentials: 'same-origin',
          body: JSON.stringify({
            ...payload,
            origin:
              typeof window !== 'undefined'
                ? window.location.origin
                : 'https://builder.vz.gay',
          }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        status?: 'pending' | 'completed' | 'cancelled' | 'declined';
        site?: SiteProject;
        transferredMediaCount?: number;
        auditLogs?: AutoPostLog[];
        error?: string;
      };

      if (!res.ok || !data.site || !data.status) {
        setErrorMsg(
          data.error ??
            (lang === 'id'
              ? 'Gagal memproses transfer kepemilikan situs.'
              : 'Failed to process site ownership transfer.')
        );
        return;
      }

      onSiteTransferred({
        site: data.site,
        auditLogs: data.auditLogs,
        status: data.status,
        transferredMediaCount: data.transferredMediaCount,
      });

      if (data.status === 'pending') {
        setTargetEmail('');
        setConfirmationHostname('');
        setNote('');
        onNotify(
          lang === 'id'
            ? `Undangan transfer kepemilikan ${site.hostname} dikirim ke ${data.site.ownershipTransfer?.pending?.toEmail ?? targetEmail}.`
            : `Ownership transfer invite for ${site.hostname} sent.`
        );
      } else if (data.status === 'completed') {
        setTargetEmail('');
        setConfirmationHostname('');
        setNote('');
        onNotify(
          lang === 'id'
            ? `Kepemilikan situs ${site.hostname} resmi berpindah ke ${data.site.ownerEmail}.`
            : `Ownership of ${site.hostname} transferred to ${data.site.ownerEmail}.`
        );
      } else if (data.status === 'cancelled') {
        onNotify(
          lang === 'id'
            ? `Undangan transfer kepemilikan ${site.hostname} dibatalkan.`
            : `Ownership transfer for ${site.hostname} cancelled.`
        );
      } else if (data.status === 'declined') {
        onNotify(
          lang === 'id'
            ? `Undangan transfer kepemilikan ${site.hostname} ditolak.`
            : `Ownership transfer for ${site.hostname} declined.`
        );
      }
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Gagal terhubung ke server transfer kepemilikan.'
          : 'Failed to reach ownership transfer server.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmitTransfer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    await callTransferApi(
      {
        action:
          transferMode === 'direct_handover' ? 'direct_transfer' : 'initiate',
        targetEmail: targetEmail.trim(),
        confirmationHostname: confirmationHostname.trim(),
        retainPreviousOwnerAsEditor,
        transferSiteMedia,
        rotateSecurityTokens,
        note: note.trim() || undefined,
      },
      transferMode
    );
  };

  return (
    <section
      aria-label={
        lang === 'id'
          ? 'Transfer Kepemilikan Situs'
          : 'Site Ownership Transfer'
      }
      data-testid="site-ownership-transfer-panel"
      className="p-5 sm:p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <ArrowLeftRight className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {lang === 'id'
                ? 'Transfer Kepemilikan Situs'
                : 'Transfer Site Ownership'}
            </h3>
            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-[#1C212D] font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300">
              {serviceBadgeLabel}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {lang === 'id'
              ? 'Pindahkan hak pemilik penuh situs ini (subdomain, blok halaman, artikel, katalog produk, SEO, domain kustom, dan jadwal auto-posting) ke akun SSO lain di ekosistem vz.gay. Berlaku untuk VZ Web Builder, VZ Business Marketplace, maupun Go-Blog.'
              : 'Transfer full ownership of this site (subdomain, blocks, posts, products, SEO, custom domains, and scheduled auto-posting) to another SSO account across VZ Web Builder, VZ Business, or Go-Blog.'}
          </p>
        </div>

        <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] shrink-0">
          <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-semibold">
            {lang === 'id' ? 'Pemilik Saat Ini' : 'Current Owner'}
          </div>
          <div
            data-testid="current-site-owner-email"
            className="mt-0.5 font-mono text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{site.ownerEmail}</span>
          </div>
        </div>
      </div>

      {/* Pending Transfer Status Card */}
      {pending && (
        <div
          data-testid="pending-transfer-card"
          className="p-4 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/20 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'id'
                  ? 'Transfer Kepemilikan Menunggu Persetujuan Penerima'
                  : 'Pending Ownership Transfer Invitation'}
              </span>
            </div>
            <span className="font-mono text-[10px] text-amber-800 dark:text-amber-300">
              {lang === 'id' ? 'Berlaku hingga' : 'Expires'}:{' '}
              {new Date(pending.expiresAt).toLocaleDateString('id-ID', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-800 dark:text-slate-200">
            <span className="px-2 py-1 rounded bg-white/80 dark:bg-[#13161C] border border-amber-200 dark:border-amber-900/50">
              {pending.fromEmail}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
            <span className="px-2 py-1 rounded bg-white/80 dark:bg-[#13161C] border border-amber-200 dark:border-amber-900/50 font-semibold">
              {pending.toEmail}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1">
              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              {pending.retainPreviousOwnerAsEditor
                ? lang === 'id'
                  ? 'Pemilik lama tetap jadi Editor'
                  : 'Previous owner kept as Editor'
                : lang === 'id'
                  ? 'Akses pemilik lama dicabut'
                  : 'Previous owner access removed'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {pending.transferSiteMedia
                ? lang === 'id'
                  ? 'Aset media situs ikut dipindah'
                  : 'Site media transferred'
                : lang === 'id'
                  ? 'Aset media tetap di pemilik lama'
                  : 'Site media stays with previous owner'}
            </span>
            {pending.rotateSecurityTokens && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {lang === 'id'
                    ? 'Token berbagi & webhook dirotasi'
                    : 'Share & webhook tokens rotated'}
                </span>
              </>
            )}
          </div>

          {pending.note && (
            <p className="text-xs text-slate-700 dark:text-slate-300 italic">
              &ldquo;{pending.note}&rdquo;
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {(isPendingRecipient || canTestAcceptInPreview) && (
              <>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    callTransferApi(
                      { action: 'accept', transferToken: pending.token },
                      'accept'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {busyAction === 'accept' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {lang === 'id'
                      ? 'Terima Kepemilikan Situs'
                      : 'Accept Site Ownership'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    callTransferApi(
                      { action: 'decline', transferToken: pending.token },
                      'decline'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2A303E] bg-white dark:bg-[#13161C] hover:bg-slate-50 dark:hover:bg-[#1D2230] text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>{lang === 'id' ? 'Tolak' : 'Decline'}</span>
                </button>
              </>
            )}

            {isOwner && (
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => callTransferApi({ action: 'cancel' }, 'cancel')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-300 dark:border-red-900/60 bg-white dark:bg-[#13161C] hover:bg-red-50 dark:hover:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
              >
                {busyAction === 'cancel' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                <span>
                  {lang === 'id' ? 'Batalkan Transfer' : 'Cancel Transfer'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Initiate / Direct Handover Form (Owner Only) */}
      {isOwner ? (
        <form onSubmit={handleSubmitTransfer} className="space-y-4">
          {/* Transfer Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTransferMode('invite_accept')}
              className={`text-left p-3.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                transferMode === 'invite_accept'
                  ? 'border-blue-600 bg-blue-600/5 dark:bg-blue-500/10'
                  : 'border-slate-200 dark:border-[#2A303E] hover:border-slate-300 dark:hover:border-[#3A4256]'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>
                  {lang === 'id'
                    ? 'Undangan 2-Langkah (Disarankan)'
                    : '2-Step Invitation (Recommended)'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'id'
                  ? 'Pemilik baru menerima notifikasi & harus menyetujui transfer di dasbor VZ Builder dalam 7 hari.'
                  : 'Recipient receives a notification and must explicitly accept ownership within 7 days.'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTransferMode('direct_handover')}
              className={`text-left p-3.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                transferMode === 'direct_handover'
                  ? 'border-amber-600 bg-amber-600/5 dark:bg-amber-500/10'
                  : 'border-slate-200 dark:border-[#2A303E] hover:border-slate-300 dark:hover:border-[#3A4256]'
              }`}
            >
              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {lang === 'id'
                    ? 'Transfer Langsung (Instan)'
                    : 'Direct Handover (Instant)'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {lang === 'id'
                  ? 'Menyerahkan kepemilikan situs seketika ke email SSO tujuan setelah konfirmasi subdomain.'
                  : 'Immediately transfers full site ownership to the target SSO email after confirmation.'}
              </p>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor={`transfer-target-email-${site.id}`}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {lang === 'id'
                  ? 'Email Akun SSO Pemilik Baru (accounts.vz.gay)'
                  : 'New Owner SSO Email (accounts.vz.gay)'}
              </label>
              <input
                id={`transfer-target-email-${site.id}`}
                type="email"
                required
                value={targetEmail}
                onChange={(e) => {
                  setTargetEmail(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="pemilik-baru@gmail.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'id'
                  ? 'Gunakan email login utama SSO (Gmail/email kerja), bukan alias @imy.li atau mail.vz.gay.'
                  : 'Use the primary SSO login email (Gmail/work email), not @imy.li or mail.vz.gay aliases.'}
              </p>
            </div>

            <div>
              <label
                htmlFor={`transfer-confirm-host-${site.id}`}
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {lang === 'id'
                  ? `Konfirmasi Subdomain (ketik "${site.hostname}")`
                  : `Confirm Subdomain (type "${site.hostname}")`}
              </label>
              <input
                id={`transfer-confirm-host-${site.id}`}
                type="text"
                required
                value={confirmationHostname}
                onChange={(e) => {
                  setConfirmationHostname(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={site.hostname}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-600"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {hostnameMatches ? (
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                    {lang === 'id'
                      ? 'Subdomain konfirmasi cocok.'
                      : 'Confirmation subdomain matches.'}
                  </span>
                ) : (
                  <span>
                    {lang === 'id'
                      ? 'Pengaman anti salah kirim sebelum memindahkan hak pemilik.'
                      : 'Safety check before transferring site ownership.'}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div>
            <label
              htmlFor={`transfer-note-${site.id}`}
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
            >
              {lang === 'id'
                ? 'Catatan Serah Terima (Opsional)'
                : 'Handover Note (Optional)'}
            </label>
            <input
              id={`transfer-note-${site.id}`}
              type="text"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                lang === 'id'
                  ? 'Misal: Serah terima pengelolaan website klien proyek Q4...'
                  : 'e.g. Client site handover for Q4 launch...'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {/* Transfer Options */}
          <div className="p-3.5 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={retainPreviousOwnerAsEditor}
                onChange={(e) => setRetainPreviousOwnerAsEditor(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                <strong className="text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Pertahankan saya sebagai Kolaborator (Editor)'
                    : 'Retain me as an Editor collaborator'}
                </strong>{' '}
                —{' '}
                {lang === 'id'
                  ? 'Anda tetap bisa membantu mengedit konten setelah kepemilikan pindah.'
                  : 'You keep editor access to help maintain the site after handover.'}
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={transferSiteMedia}
                onChange={(e) => setTransferSiteMedia(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                <strong className="text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Pindahkan kepemilikan aset media situs ini'
                    : 'Transfer site-attached media assets'}
                </strong>{' '}
                —{' '}
                {lang === 'id'
                  ? 'Gambar, font, dan aset yang diunggah khusus ke situs ini ikut berpindah ke pemilik baru.'
                  : 'Images, custom fonts, and media uploaded to this site move to the new owner.'}
              </span>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={rotateSecurityTokens}
                onChange={(e) => setRotateSecurityTokens(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                <strong className="text-slate-900 dark:text-white">
                  {lang === 'id'
                    ? 'Rotasi token tautan berbagi & pratinjau webhook otomatis'
                    : 'Rotate collaboration share token & webhook token'}
                </strong>{' '}
                —{' '}
                {lang === 'id'
                  ? 'Disarankan agar tautan edit lama tidak dapat dipakai pihak sebelumnya.'
                  : 'Recommended so legacy edit links cannot be reused after handover.'}
              </span>
            </label>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {transferMode === 'direct_handover'
                ? lang === 'id'
                  ? 'Peringatan: Transfer langsung memindahkan hak penuh pemilik seketika dan tercatat di Audit Log.'
                  : 'Warning: Direct handover transfers full ownership immediately and is recorded in Audit Log.'
                : lang === 'id'
                  ? 'Anda tetap menjadi pemilik penuh hingga penerima menyetujui undangan transfer.'
                  : 'You remain full owner until the recipient accepts the transfer invitation.'}
            </p>

            <button
              type="submit"
              disabled={!canSubmit}
              data-testid="submit-ownership-transfer-btn"
              className={`min-h-[40px] px-4 py-2 rounded-lg text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                transferMode === 'direct_handover'
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {busyAction === transferMode ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ArrowLeftRight className="w-3.5 h-3.5" />
              )}
              <span>
                {transferMode === 'direct_handover'
                  ? lang === 'id'
                    ? 'Transfer Kepemilikan Sekarang'
                    : 'Transfer Ownership Now'
                  : lang === 'id'
                    ? 'Kirim Undangan Transfer'
                    : 'Send Transfer Invitation'}
              </span>
            </button>
          </div>
        </form>
      ) : (
        <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] text-xs text-slate-600 dark:text-slate-400">
          {lang === 'id'
            ? `Hanya pemilik situs saat ini (${site.ownerEmail}) yang dapat memulai atau membatalkan transfer kepemilikan.`
            : `Only the current site owner (${site.ownerEmail}) can initiate or cancel ownership transfers.`}
        </div>
      )}

      {/* Transfer History */}
      {history.length > 0 && (
        <div className="pt-4 border-t border-slate-200 dark:border-[#232732] space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <History className="w-3.5 h-3.5 text-slate-400" />
            <span>
              {lang === 'id'
                ? `Riwayat Transfer Kepemilikan (${history.length})`
                : `Ownership Transfer History (${history.length})`}
            </span>
          </div>
          <div className="space-y-2">
            {history.slice(0, 5).map((entry) => (
              <div
                key={`${entry.id}_${entry.resolvedAt}`}
                className="p-2.5 rounded-lg bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-[11px]"
              >
                <div className="flex items-center gap-1.5 flex-wrap font-mono text-slate-700 dark:text-slate-300">
                  <span
                    className={`px-1.5 py-0.5 rounded font-sans text-[10px] font-semibold uppercase ${
                      entry.status === 'completed'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : entry.status === 'cancelled' || entry.status === 'declined'
                          ? 'bg-slate-200 text-slate-700 dark:bg-[#232938] dark:text-slate-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}
                  >
                    {entry.status}
                  </span>
                  <span>{entry.fromEmail}</span>
                  <ArrowRight className="w-3 h-3 text-slate-400" />
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {entry.toEmail}
                  </span>
                  {typeof entry.transferredMediaCount === 'number' &&
                    entry.transferredMediaCount > 0 && (
                      <span className="font-sans text-[10px] text-slate-500">
                        (+{entry.transferredMediaCount} media)
                      </span>
                    )}
                </div>
                <span className="font-mono text-[10px] text-slate-500 shrink-0">
                  {new Date(entry.resolvedAt).toLocaleDateString('id-ID', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
