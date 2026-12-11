'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Inbox,
  LayoutTemplate,
  Lock,
  LogIn,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import { getAuth0AccessToken } from '@/lib/auth0Client';
import type { Auth0PublicConfig } from '@/lib/auth0Helpers';
import { sanitizeHref } from '@/lib/domainRules';
import type {
  AbuseReportRecord,
  AuthSessionUser,
  CommunityTemplateRecord,
  Language,
} from '@/lib/types';

interface AbuseInboxViewProps {
  lang: Language;
  user: AuthSessionUser;
  authLoading: boolean;
  isOwner: boolean;
  ownerCheckDone: boolean;
  auth0Config: Auth0PublicConfig;
  onOpenAuth: () => void;
  onCountChange: (count: number) => void;
  onNotify: (msg: string) => void;
}

const CATEGORY_OPTIONS: Array<{
  id: string;
  labelId: string;
  labelEn: string;
}> = [
  { id: 'all', labelId: 'Semua', labelEn: 'All' },
  { id: 'gay_rights_policy', labelId: '.gay Rights', labelEn: '.gay Rights' },
  { id: 'li_phishing_spam', labelId: '.li Phishing', labelEn: '.li Phishing' },
  { id: 'marketplace_fraud', labelId: 'Marketplace', labelEn: 'Marketplace' },
  { id: 'dmca_copyright', labelId: 'DMCA', labelEn: 'DMCA' },
  { id: 'uu_pdp_privacy', labelId: 'UU PDP', labelEn: 'UU PDP' },
  { id: 'other', labelId: 'Lainnya', labelEn: 'Other' },
];

function formatCategoryLabel(category: string, lang: Language): string {
  const match = CATEGORY_OPTIONS.find((item) => item.id === category);
  if (!match) return category;
  return lang === 'id' ? match.labelId : match.labelEn;
}

function formatTimestamp(iso: string, lang: Language): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return new Intl.DateTimeFormat(lang === 'id' ? 'id-ID' : 'en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
  } catch {
    return iso;
  }
}

export function AbuseInboxView({
  lang,
  user,
  authLoading,
  isOwner,
  ownerCheckDone,
  auth0Config,
  onOpenAuth,
  onCountChange,
  onNotify,
}: AbuseInboxViewProps) {
  const [activeModerationTab, setActiveModerationTab] = useState<'abuse' | 'templates'>(
    'abuse'
  );
  const [reports, setReports] = useState<AbuseReportRecord[]>([]);
  const [communityTemplates, setCommunityTemplates] = useState<
    CommunityTemplateRecord[]
  >([]);
  const [reviewingTplId, setReviewingTplId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const auth0Domain = auth0Config.domain;
  const auth0ClientId = auth0Config.clientId;

  const fetchOwnerReports = useCallback(async (): Promise<{
    reports?: AbuseReportRecord[];
    templates?: CommunityTemplateRecord[];
    error?: string;
  }> => {
    try {
      const token = await getAuth0AccessToken({
        domain: auth0Domain,
        clientId: auth0ClientId,
      });
      if (!token) {
        return {
          error:
            lang === 'id'
              ? 'Token sesi SSO tidak tersedia. Silakan masuk ulang.'
              : 'SSO access token unavailable. Please sign in again.',
        };
      }

      const [res, tplRes] = await Promise.all([
        fetch('/api/admin/abuse-reports', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        }),
        fetch('/api/templates/community?includeAll=true', {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        }),
      ]);

      const data = (await res.json()) as {
        reports?: AbuseReportRecord[];
        error?: string;
      };
      const tplData = (await tplRes.json().catch(() => ({}))) as {
        templates?: CommunityTemplateRecord[];
      };

      if (!res.ok || !Array.isArray(data.reports)) {
        return {
          error:
            data.error ??
            (lang === 'id'
              ? 'Gagal memuat daftar tiket laporan abuse.'
              : 'Failed to load abuse report tickets.'),
        };
      }

      return {
        reports: data.reports,
        templates: Array.isArray(tplData.templates) ? tplData.templates : [],
      };
    } catch {
      return {
        error:
          lang === 'id'
            ? 'Kesalahan jaringan saat mengambil daftar tiket.'
            : 'Network error while fetching abuse reports.',
      };
    }
  }, [auth0Domain, auth0ClientId, lang]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const result = await fetchOwnerReports();
    if (result.reports) {
      setReports(result.reports);
      onCountChange(result.reports.length);
    }
    if (result.templates) {
      setCommunityTemplates(result.templates);
    }
    if (result.error) {
      setErrorMsg(result.error);
    }
    setLoading(false);
  }, [fetchOwnerReports, onCountChange]);

  useEffect(() => {
    if (!user.isAuthenticated || !isOwner) return;
    let active = true;
    void fetchOwnerReports().then((result) => {
      if (!active) return;
      if (result.reports) {
        setReports(result.reports);
        setErrorMsg(null);
        onCountChange(result.reports.length);
      }
      if (result.templates) {
        setCommunityTemplates(result.templates);
      }
      if (result.error) {
        setErrorMsg(result.error);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user.isAuthenticated, isOwner, fetchOwnerReports, onCountChange]);

  const handleReviewTemplate = async (
    templateId: string,
    decision: 'approved' | 'rejected'
  ) => {
    setReviewingTplId(templateId);
    setErrorMsg(null);
    try {
      const token = await getAuth0AccessToken({
        domain: auth0Domain,
        clientId: auth0ClientId,
      });
      if (!token) {
        setErrorMsg('Sesi SSO kedaluwarsa. Silakan masuk ulang.');
        return;
      }
      const res = await fetch('/api/templates/community', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          templateId,
          status: decision,
        }),
      });
      const data = (await res.json()) as {
        template?: CommunityTemplateRecord;
        error?: string;
      };
      if (!res.ok || !data.template) {
        setErrorMsg(data.error ?? 'Gagal memperbarui status template.');
        return;
      }
      setCommunityTemplates((prev) =>
        prev.map((t) => (t.id === templateId ? data.template! : t))
      );
      onNotify(
        decision === 'approved'
          ? `Template "${data.template.name}" disetujui & diterbitkan ke katalog komunitas.`
          : `Template "${data.template.name}" ditolak.`
      );
    } finally {
      setReviewingTplId(null);
    }
  };

  const filteredReports = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.ticketId.toLowerCase().includes(q) ||
        item.targetUrl.toLowerCase().includes(q) ||
        item.reporterEmail.toLowerCase().includes(q) ||
        item.details.toLowerCase().includes(q) ||
        formatCategoryLabel(item.category, lang).toLowerCase().includes(q)
      );
    });
  }, [reports, categoryFilter, query, lang]);

  const handleCopy = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      onNotify(label);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      onNotify(lang === 'id' ? 'Gagal menyalin ke clipboard.' : 'Failed to copy.');
    }
  };

  const handleDelete = async (ticketId: string) => {
    setDeletingId(ticketId);
    setErrorMsg(null);
    try {
      const token = await getAuth0AccessToken({
        domain: auth0Domain,
        clientId: auth0ClientId,
      });
      if (!token) {
        setErrorMsg(
          lang === 'id'
            ? 'Sesi SSO kedaluwarsa. Silakan masuk ulang.'
            : 'SSO session expired. Please sign in again.'
        );
        return;
      }

      const res = await fetch(
        `/api/admin/abuse-reports/${encodeURIComponent(ticketId)}`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
          },
        }
      );

      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setErrorMsg(
          data.error ??
            (lang === 'id' ? 'Gagal menghapus tiket.' : 'Failed to delete ticket.')
        );
        return;
      }

      setReports((prev) => {
        const next = prev.filter((item) => item.ticketId !== ticketId);
        onCountChange(next.length);
        return next;
      });
      setConfirmDeleteId(null);
      onNotify(
        lang === 'id'
          ? `Tiket ${ticketId} berhasil dihapus.`
          : `Ticket ${ticketId} deleted.`
      );
    } catch {
      setErrorMsg(
        lang === 'id'
          ? 'Kesalahan jaringan saat menghapus tiket.'
          : 'Network error while deleting ticket.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  // Gate 1: Auth loading or checking owner permissions
  if (authLoading || (user.isAuthenticated && !ownerCheckDone)) {
    return (
      <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-10">
        <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4">
          <div className="h-5 w-48 rounded bg-slate-200 dark:bg-[#1E2432] animate-pulse" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-100 dark:bg-[#1A1F2B] animate-pulse" />
          <div className="h-10 w-full rounded-lg bg-slate-100 dark:bg-[#1A1F2B] animate-pulse" />
        </div>
      </div>
    );
  }

  // Gate 2: Not signed in via Auth0 SSO
  if (!user.isAuthenticated) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-12">
        <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {lang === 'id'
                  ? 'Kotak Masuk Abuse — Akses Khusus Owner'
                  : 'Abuse Inbox — Owner Access Only'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'id'
                  ? 'Verifikasi identitas melalui Akun VZ (accounts.vz.gay)'
                  : 'Identity verified via VZ Account (accounts.vz.gay)'}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'id'
              ? 'Panel moderasi laporan pelanggaran, hak cipta DMCA, dan penghapusan data UU PDP hanya dapat diakses setelah masuk menggunakan Akun VZ Owner yang terverifikasi.'
              : 'This moderation inbox for abuse reports, DMCA notices, and privacy requests requires signing in with the verified Owner VZ Account.'}
          </p>

          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{lang === 'id' ? 'Masuk Akun VZ Owner' : 'Sign In as Owner'}</span>
          </button>
        </div>
      </div>
    );
  }

  // Gate 3: Signed in, but not the verified Owner account
  if (!isOwner) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-12">
        <div className="p-8 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-red-600/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Akses Moderasi Dibatasi' : 'Moderation Access Restricted'}
              </h1>
              <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {user.email || user.name}
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'id'
              ? 'Akun SSO yang sedang aktif tidak memiliki izin Owner untuk membuka atau menghapus tiket laporan abuse. Silakan ganti ke akun Owner terverifikasi.'
              : 'Your currently signed-in SSO account does not have Owner permission to view or manage abuse report tickets. Please switch to the verified Owner account.'}
          </p>

          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] whitespace-nowrap cursor-pointer"
          >
            <span>{lang === 'id' ? 'Kelola / Ganti Akun SSO' : 'Manage / Switch SSO Account'}</span>
          </button>
        </div>
      </div>
    );
  }

  const pendingTemplateCount = communityTemplates.filter(
    (t) => t.status === 'pending'
  ).length;

  // Authenticated Owner Console
  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
            Trust &amp; Safety · /moderation · noreply@imy.li → abuse@imy.li, legal@vz.gay
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            {lang === 'id'
              ? 'Konsol Moderasi Owner — Abuse & Template Komunitas'
              : 'Owner Moderation Console — Abuse & Community Templates'}
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200 font-medium">
              {reports.length} {lang === 'id' ? 'tiket abuse' : 'abuse tickets'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-blue-700 dark:text-blue-400 font-medium">
              {communityTemplates.length} template komunitas ({pendingTemplateCount} menunggu)
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{user.email}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void loadReports()}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] hover:bg-slate-50 dark:hover:bg-[#1A1F2B] disabled:opacity-60 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'id' ? 'Muat Ulang' : 'Refresh'}</span>
        </button>
      </div>

      {/* Top Segmented Tab Switch: Kotak Masuk Abuse vs Persetujuan Template Komunitas */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#171B24]">
        <button
          type="button"
          onClick={() => setActiveModerationTab('abuse')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            activeModerationTab === 'abuse'
              ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Inbox className="w-3.5 h-3.5" />
          <span>Kotak Masuk Abuse ({reports.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveModerationTab('templates')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
            activeModerationTab === 'templates'
              ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <LayoutTemplate className="w-3.5 h-3.5" />
          <span>
            Persetujuan Template Komunitas ({communityTemplates.length}
            {pendingTemplateCount > 0 ? ` · ${pendingTemplateCount} Pending` : ''})
          </span>
        </button>
      </div>

      {activeModerationTab === 'templates' ? (
        <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden divide-y divide-slate-200 dark:divide-[#232732]">
          {communityTemplates.length === 0 ? (
            <div className="py-14 px-6 text-center text-xs text-slate-500">
              Belum ada pengajuan template komunitas yang masuk.
            </div>
          ) : (
            communityTemplates.map((tpl) => {
              const isReviewing = reviewingTplId === tpl.id;
              return (
                <article
                  key={tpl.id}
                  className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAFAFA] dark:hover:bg-[#161A22]"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 uppercase">
                        [{tpl.service}]
                      </span>
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                        {tpl.name}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {tpl.category}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          tpl.status === 'approved'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : tpl.status === 'rejected'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        Status: {tpl.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {tpl.description}
                    </p>
                    <div className="font-mono text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                      <span>
                        Diajukan oleh: {tpl.submittedByName} ({tpl.submittedByEmail})
                      </span>
                      <span>·</span>
                      <span>Sumber: {tpl.sourceSiteHostname}</span>
                      <span>·</span>
                      <span>{tpl.blocks.length} blok (Sanitized)</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isReviewing || tpl.status === 'approved'}
                      onClick={() => void handleReviewTemplate(tpl.id, 'approved')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Setujui & Terbitkan</span>
                    </button>
                    <button
                      type="button"
                      disabled={isReviewing || tpl.status === 'rejected'}
                      onClick={() => void handleReviewTemplate(tpl.id, 'rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-50 text-xs font-medium cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Tolak</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      ) : (
        <>
          {/* Filter & Search Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#171B24]">
              {CATEGORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === opt.id
                      ? 'bg-white dark:bg-[#232938] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'id' ? opt.labelId : opt.labelEn}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-80 shrink-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  lang === 'id'
                    ? 'Cari nomor tiket, URL, email, atau isi...'
                    : 'Search ticket ID, URL, email, or details...'
                }
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Error State */}
          {errorMsg && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadReports()}
                className="px-3 py-1 rounded-md border border-red-300 dark:border-red-800 font-medium hover:bg-red-100 dark:hover:bg-red-900/40 whitespace-nowrap cursor-pointer"
              >
                {lang === 'id' ? 'Coba Lagi' : 'Retry'}
              </button>
            </div>
          )}

          {/* Main Single-Elevation Ticket List Surface */}
          <div className="rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] overflow-hidden">
            {loading && reports.length === 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-[#1E232E]">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="p-5 space-y-2.5">
                    <div className="h-4 w-56 rounded bg-slate-200 dark:bg-[#1E2432] animate-pulse" />
                    <div className="h-3.5 w-80 max-w-full rounded bg-slate-100 dark:bg-[#1A1F2B] animate-pulse" />
                    <div className="h-12 w-full rounded bg-slate-100 dark:bg-[#1A1F2B] animate-pulse" />
                  </div>
                ))}
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="py-16 px-6 text-center space-y-3">
                <div className="w-11 h-11 mx-auto rounded-lg bg-slate-100 dark:bg-[#1A1F2B] text-slate-500 dark:text-slate-400 flex items-center justify-center">
                  <Inbox className="w-5 h-5" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {reports.length === 0
                    ? lang === 'id'
                      ? 'Belum ada laporan abuse masuk'
                      : 'No abuse reports yet'
                    : lang === 'id'
                      ? 'Tidak ada tiket yang cocok dengan filter'
                      : 'No tickets match your filters'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {reports.length === 0
                    ? lang === 'id'
                      ? 'Setiap laporan yang dikirim melalui halaman Legal & Kepatuhan akan tercatat di sini beserta nomor tiket resminya.'
                      : 'Reports submitted through the Legal & Compliance form will appear here with their official ticket numbers.'
                    : lang === 'id'
                      ? 'Ubah kategori atau kosongkan kata kunci pencarian untuk menampilkan seluruh tiket.'
                      : 'Adjust the category filter or clear your search query to see all tickets.'}
                </p>
                {(categoryFilter !== 'all' || query.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter('all');
                      setQuery('');
                    }}
                    className="inline-flex items-center px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1A1F2B] cursor-pointer"
                  >
                    {lang === 'id' ? 'Reset Filter' : 'Reset Filters'}
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#232732]">
                {filteredReports.map((item) => {
                  const safeExternalUrl = sanitizeHref(item.targetUrl);
                  const isExternalSafe =
                    safeExternalUrl.startsWith('https://') ||
                    safeExternalUrl.startsWith('http://');
                  const isConfirming = confirmDeleteId === item.ticketId;
                  const isDeleting = deletingId === item.ticketId;

                  return (
                    <article
                      key={item.ticketId}
                      className="p-5 sm:p-6 hover:bg-[#FAFAFA] dark:hover:bg-[#161A22] transition-colors space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                              {item.ticketId}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {formatCategoryLabel(item.category, lang)}
                            </span>
                            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <time
                              dateTime={item.submittedAt}
                              className="font-mono text-slate-500 dark:text-slate-400 tabular-nums"
                            >
                              {formatTimestamp(item.submittedAt, lang)}
                            </time>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                            {isExternalSafe ? (
                              <a
                                href={safeExternalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 break-all"
                              >
                                <span>{item.targetUrl}</span>
                                <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                              </a>
                            ) : (
                              <span className="font-mono text-slate-900 dark:text-white break-all">
                                {item.targetUrl}
                              </span>
                            )}
                            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono text-slate-500 dark:text-slate-400">
                              {lang === 'id' ? 'Pelapor:' : 'Reporter:'} {item.reporterEmail}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `id:${item.ticketId}`,
                                item.ticketId,
                                lang === 'id'
                                  ? `Nomor tiket ${item.ticketId} disalin.`
                                  : `Ticket ${item.ticketId} copied.`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2432] whitespace-nowrap cursor-pointer"
                          >
                            {copiedKey === `id:${item.ticketId}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>ID</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              void handleCopy(
                                `url:${item.ticketId}`,
                                item.targetUrl,
                                lang === 'id' ? 'URL target disalin.' : 'Target URL copied.'
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2432] whitespace-nowrap cursor-pointer"
                          >
                            {copiedKey === `url:${item.ticketId}` ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>URL</span>
                          </button>

                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => void handleDelete(item.ticketId)}
                                className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                {isDeleting
                                  ? lang === 'id'
                                    ? 'Menghapus...'
                                    : 'Deleting...'
                                  : lang === 'id'
                                    ? 'Konfirmasi Hapus'
                                    : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2432] whitespace-nowrap cursor-pointer"
                              >
                                {lang === 'id' ? 'Batal' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.ticketId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{lang === 'id' ? 'Hapus' : 'Delete'}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap break-words max-w-4xl">
                        {item.details}
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
