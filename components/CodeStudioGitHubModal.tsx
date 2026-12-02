'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitPullRequestArrow,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  PlusCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import {
  buildDefaultGitHubRepoDescription,
  buildDefaultGitHubRepoName,
  buildExportEntriesForMode,
  detectRemoteCommitDivergence,
  sanitizeGitHubRepoName,
  type IncomingTransferFile,
} from '@/lib/codeStudioTransfer';
import type {
  SiteGitHubExportMode,
  SiteGitHubSyncConfig,
  SiteMediaAsset,
  SiteProject,
} from '@/lib/types';

export interface GitHubSessionUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubSessionOrg {
  login: string;
  avatarUrl: string;
  description: string;
}

export interface GitHubMemorySession {
  token: string;
  authMethod: 'oauth' | 'pat';
  user: GitHubSessionUser;
  orgs: GitHubSessionOrg[];
  orgSettingsUrl?: string;
}

interface GitHubRepoItem {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  ownerType: 'personal' | 'org';
  description: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
}

interface CodeStudioGitHubModalProps {
  open: boolean;
  site: SiteProject;
  allMedia: SiteMediaAsset[];
  isDark: boolean;
  session: GitHubMemorySession | null;
  onSessionChange: (next: GitHubMemorySession | null) => void;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onUpdateGitHubSync: (nextConfig: SiteGitHubSyncConfig, statusMessage: string) => void;
  onPulledFilesReady: (files: IncomingTransferFile[], meta: { headSha: string; sourceLabel: string }) => void;
  onClose: () => void;
}

export default function CodeStudioGitHubModal({
  open,
  site,
  allMedia,
  isDark,
  session,
  onSessionChange,
  getAuthHeaders,
  onUpdateGitHubSync,
  onPulledFilesReady,
  onClose,
}: CodeStudioGitHubModalProps) {
  const [patInput, setPatInput] = useState('');
  const [oauthMeta, setOauthMeta] = useState<{
    configured: boolean;
    callbackUrl?: string;
    orgSettingsUrl?: string;
    message?: string;
  } | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
    linkUrl?: string;
    linkLabel?: string;
  } | null>(null);

  // Account & Repo selection vs Create New Repo mode
  const [selectedOwnerKey, setSelectedOwnerKey] = useState<string>(
    site.githubSync?.ownerType === 'org' && site.githubSync.owner
      ? site.githubSync.owner
      : 'personal'
  );
  const [repoMode, setRepoMode] = useState<'existing' | 'create'>('existing');
  const [repos, setRepos] = useState<GitHubRepoItem[]>([]);
  const [repoSearch, setRepoSearch] = useState('');
  const [reposLoading, setReposLoading] = useState(false);

  const [selectedRepo, setSelectedRepo] = useState<string>(site.githubSync?.repo || '');
  const [selectedBranch, setSelectedBranch] = useState<string>(site.githubSync?.branch || 'main');
  const [branches, setBranches] = useState<string[]>([]);

  // Create New Repo (AI Studio-style)
  const [newRepoName, setNewRepoName] = useState<string>(() => buildDefaultGitHubRepoName(site));
  const [newRepoDesc, setNewRepoDesc] = useState<string>(() => buildDefaultGitHubRepoDescription(site));
  const [newRepoPrivate, setNewRepoPrivate] = useState<boolean>(true);
  const [pushImmediatelyAfterCreate, setPushImmediatelyAfterCreate] = useState<boolean>(true);

  // Push / Pull settings
  const [exportMode, setExportMode] = useState<SiteGitHubExportMode>(
    site.githubSync?.exportMode || 'raw_tree'
  );
  const [commitMessage, setCommitMessage] = useState<string>(
    `Update ${site.hostname} via VZ Code Studio`
  );
  const [autoDetectPull, setAutoDetectPull] = useState<boolean>(
    site.githubSync?.autoDetectPull ?? true
  );
  const [remoteHeadInfo, setRemoteHeadInfo] = useState<{
    headSha: string | null;
    message?: string;
    author?: string;
    committedAt?: string;
  } | null>(null);
  const [syncBusy, setSyncBusy] = useState<'create' | 'push' | 'pull' | 'check' | null>(null);

  const oauthStateRef = useRef<string | null>(null);

  const activeOwner = useMemo(() => {
    if (!session) return { login: '', type: 'personal' as const };
    if (selectedOwnerKey === 'personal') {
      return { login: session.user.login, type: 'personal' as const };
    }
    return { login: selectedOwnerKey, type: 'org' as const };
  }, [session, selectedOwnerKey]);

  const callGitHubSyncApi = useCallback(
    async <T,>(payload: Record<string, unknown>, explicitToken?: string): Promise<T> => {
      const token = explicitToken ?? session?.token ?? '';
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/github/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-github-token': token,
          ...authHeaders,
        },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || `GitHub Sync gagal (${res.status})`);
      }
      return json;
    },
    [getAuthHeaders, session?.token]
  );

  // Check OAuth configuration availability when modal mounts
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch('/api/github/oauth/url')
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setOauthMeta(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  // Listen for OAuth popup postMessage completion
  useEffect(() => {
    if (!open) return;
    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin || '';
      const allowedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.endsWith('.vz.gay') ||
        origin.includes('localhost');
      if (!allowedOrigin) return;
      const data = event.data as
        | {
            type?: string;
            state?: string;
            token?: string;
            user?: GitHubSessionUser;
            orgs?: GitHubSessionOrg[];
            error?: string;
          }
        | undefined;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'VZ_GITHUB_OAUTH_SUCCESS' && data.token && data.user) {
        if (oauthStateRef.current && data.state && data.state !== oauthStateRef.current) {
          return;
        }
        onSessionChange({
          token: data.token,
          authMethod: 'oauth',
          user: data.user,
          orgs: Array.isArray(data.orgs) ? data.orgs : [],
          orgSettingsUrl: oauthMeta?.orgSettingsUrl,
        });
        setAuthBusy(false);
        setStatusMessage({
          kind: 'success',
          text: `Terhubung ke GitHub sebagai @${data.user.login}${
            data.orgs && data.orgs.length > 0
              ? ` (+ ${data.orgs.length} organisasi terotorisasi)`
              : ' (Akun Personal)'
          }.`,
        });
      } else if (data.type === 'VZ_GITHUB_OAUTH_ERROR') {
        setAuthBusy(false);
        setStatusMessage({
          kind: 'error',
          text: data.error || 'Otorisasi GitHub OAuth dibatalkan atau gagal.',
        });
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [open, onSessionChange, oauthMeta?.orgSettingsUrl]);

  // Load repositories whenever session or selected owner (Personal / Org) changes
  const fetchReposForActiveOwner = useCallback(async () => {
    if (!session || !activeOwner.login) return;
    setReposLoading(true);
    try {
      const res = await callGitHubSyncApi<{ repos: GitHubRepoItem[] }>({
        action: 'list_repos',
        owner: activeOwner.login,
        ownerType: activeOwner.type,
      });
      setRepos(res.repos || []);
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal memuat daftar repositori GitHub.',
      });
    } finally {
      setReposLoading(false);
    }
  }, [session, activeOwner.login, activeOwner.type, callGitHubSyncApi]);

  useEffect(() => {
    if (!open || !session || !activeOwner.login) return;
    let cancelled = false;
    callGitHubSyncApi<{ repos: GitHubRepoItem[] }>({
      action: 'list_repos',
      owner: activeOwner.login,
      ownerType: activeOwner.type,
    })
      .then((res) => {
        if (!cancelled) setRepos(res.repos || []);
      })
      .catch((err) => {
        if (!cancelled) {
          setStatusMessage({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Gagal memuat daftar repositori GitHub.',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, session, activeOwner.login, activeOwner.type, callGitHubSyncApi]);

  // Load branches when an existing repo is selected
  useEffect(() => {
    if (!open || !session || !activeOwner.login || !selectedRepo || repoMode !== 'existing') {
      return;
    }
    callGitHubSyncApi<{ branches: Array<{ name: string }> }>({
      action: 'list_branches',
      owner: activeOwner.login,
      repo: selectedRepo,
    })
      .then((res) => {
        const names = (res.branches || []).map((b) => b.name);
        setBranches(names);
        if (names.length > 0 && !names.includes(selectedBranch)) {
          setSelectedBranch(names[0]);
        }
      })
      .catch(() => setBranches([]));
  }, [open, session, activeOwner.login, selectedRepo, repoMode, callGitHubSyncApi, selectedBranch]);

  if (!open) return null;

  const surfaceCls = isDark
    ? 'bg-[#0F1218] border-[#262B36] text-[#F1F5F9]'
    : 'bg-white border-slate-200 text-slate-900';
  const cardCls = isDark ? 'bg-[#151922] border-[#262B36]' : 'bg-slate-50 border-slate-200';
  const inputCls = isDark
    ? 'bg-[#0B0D11] border-[#303746] text-slate-100 placeholder:text-slate-500'
    : 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400';
  const mutedCls = isDark ? 'text-slate-400' : 'text-slate-600';

  const handleStartOAuthPopup = async (forceConsent = false) => {
    setAuthBusy(true);
    setStatusMessage(null);
    try {
      const nonce = crypto.randomUUID();
      oauthStateRef.current = nonce;
      const query = new URLSearchParams({ state: nonce });
      if (forceConsent) query.set('prompt', 'consent');
      const res = await fetch(`/api/github/oauth/url?${query.toString()}`);
      const data = (await res.json()) as {
        configured?: boolean;
        url?: string | null;
        orgSettingsUrl?: string;
        message?: string;
        callbackUrl?: string;
      };
      setOauthMeta({
        configured: Boolean(data.configured),
        callbackUrl: data.callbackUrl,
        orgSettingsUrl: data.orgSettingsUrl,
        message: data.message,
      });

      if (!data.configured || !data.url) {
        setAuthBusy(false);
        setStatusMessage({
          kind: 'info',
          text:
            data.message ||
            'GitHub OAuth belum dikonfigurasi di environment server. Silakan gunakan Personal Access Token (PAT) di bawah.',
        });
        return;
      }

      // Open GitHub's authorize URL directly in popup (required by iframe constraints)
      const popup = window.open(
        data.url,
        'vz_github_oauth_popup',
        'width=640,height=740,noopener=no,noreferrer=no'
      );
      if (!popup) {
        setAuthBusy(false);
        setStatusMessage({
          kind: 'error',
          text: 'Popup diblokir browser. Izinkan popup untuk situs ini lalu klik kembali.',
        });
      }
    } catch {
      setAuthBusy(false);
      setStatusMessage({
        kind: 'error',
        text: 'Gagal memulai autentikasi GitHub OAuth.',
      });
    }
  };

  const handleConnectPat = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = patInput.trim();
    if (!token) return;
    setAuthBusy(true);
    setStatusMessage(null);
    try {
      const res = await callGitHubSyncApi<{
        user: GitHubSessionUser;
        orgs: GitHubSessionOrg[];
      }>({ action: 'verify_token' }, token);

      onSessionChange({
        token,
        authMethod: 'pat',
        user: res.user,
        orgs: res.orgs || [],
        orgSettingsUrl: 'https://github.com/settings/tokens',
      });
      setPatInput('');
      setStatusMessage({
        kind: 'success',
        text: `Token PAT terverifikasi untuk @${res.user.login}${
          res.orgs && res.orgs.length > 0 ? ` (+ ${res.orgs.length} organisasi)` : ''
        }. Token hanya disimpan di memori sesi aktif.`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal memverifikasi Personal Access Token.',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const executePushToTarget = async (
    targetOwner: string,
    targetOwnerType: 'personal' | 'org',
    targetRepo: string,
    targetBranch: string,
    repoHtmlUrl?: string
  ) => {
    const bundle = buildExportEntriesForMode(site, allMedia, exportMode, {
      minify: exportMode !== 'raw_tree',
    });
    const files = bundle.entries.map((entry) => ({
      path: entry.path,
      content: typeof entry.content === 'string' ? entry.content : new TextDecoder().decode(entry.content),
    }));

    const pushRes = await callGitHubSyncApi<{
      pushed: boolean;
      commitSha: string;
      commitUrl: string;
      filesCount: number;
      branch: string;
    }>({
      action: 'push',
      owner: targetOwner,
      repo: targetRepo,
      branch: targetBranch,
      commitMessage: commitMessage.trim() || `Update ${site.hostname} via VZ Code Studio`,
      files,
    });

    const nextConfig: SiteGitHubSyncConfig = {
      owner: targetOwner,
      ownerType: targetOwnerType,
      repo: targetRepo,
      branch: pushRes.branch || targetBranch,
      exportMode,
      autoDetectPull,
      lastSyncedCommitSha: pushRes.commitSha,
      lastSyncedCommitMessage: commitMessage.trim() || `Update ${site.hostname}`,
      lastSyncedAt: new Date().toISOString(),
      repoHtmlUrl: repoHtmlUrl || `https://github.com/${targetOwner}/${targetRepo}`,
    };

    onUpdateGitHubSync(
      nextConfig,
      `Push GitHub berhasil (${pushRes.filesCount} berkas → ${targetOwner}/${targetRepo}@${nextConfig.branch})`
    );
    setRemoteHeadInfo({
      headSha: pushRes.commitSha,
      message: nextConfig.lastSyncedCommitMessage || '',
    });
    setStatusMessage({
      kind: 'success',
      text: `Berhasil Push ${pushRes.filesCount} berkas ke ${targetOwner}/${targetRepo} (${nextConfig.branch}) · Commit ${pushRes.commitSha.slice(0, 7)}.`,
      linkUrl: pushRes.commitUrl,
      linkLabel: 'Buka Commit di GitHub',
    });
  };

  const handleCreateNewRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !activeOwner.login) return;
    const cleanName = sanitizeGitHubRepoName(newRepoName);
    if (!cleanName) {
      setStatusMessage({ kind: 'error', text: 'Masukkan nama repositori yang valid terlebih dahulu.' });
      return;
    }

    setSyncBusy('create');
    setStatusMessage(null);
    try {
      const created = await callGitHubSyncApi<{ repo: GitHubRepoItem }>({
        action: 'create_repo',
        owner: activeOwner.login,
        ownerType: activeOwner.type,
        repo: cleanName,
        description: newRepoDesc.trim(),
        isPrivate: newRepoPrivate,
      });

      const createdRepo = created.repo;
      setSelectedRepo(createdRepo.name);
      setSelectedBranch(createdRepo.defaultBranch || 'main');
      setRepos((prev) => [createdRepo, ...prev.filter((r) => r.fullName !== createdRepo.fullName)]);

      if (pushImmediatelyAfterCreate) {
        await executePushToTarget(
          createdRepo.owner || activeOwner.login,
          createdRepo.ownerType || activeOwner.type,
          createdRepo.name,
          createdRepo.defaultBranch || 'main',
          createdRepo.htmlUrl
        );
      } else {
        onUpdateGitHubSync(
          {
            owner: createdRepo.owner || activeOwner.login,
            ownerType: createdRepo.ownerType || activeOwner.type,
            repo: createdRepo.name,
            branch: createdRepo.defaultBranch || 'main',
            exportMode,
            autoDetectPull,
            repoHtmlUrl: createdRepo.htmlUrl,
          },
          `Repositori baru ${createdRepo.fullName} berhasil dibuat & ditautkan.`
        );
        setStatusMessage({
          kind: 'success',
          text: `Repositori ${createdRepo.fullName} berhasil dibuat!`,
          linkUrl: createdRepo.htmlUrl,
          linkLabel: 'Lihat Repositori',
        });
      }
      setRepoMode('existing');
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuat repositori baru di GitHub.',
      });
    } finally {
      setSyncBusy(null);
    }
  };

  const handlePushExisting = async () => {
    if (!session || !activeOwner.login || !selectedRepo) {
      setStatusMessage({ kind: 'error', text: 'Pilih repositori tujuan terlebih dahulu.' });
      return;
    }
    setSyncBusy('push');
    setStatusMessage(null);
    try {
      const matched = repos.find((r) => r.name === selectedRepo);
      await executePushToTarget(
        activeOwner.login,
        activeOwner.type,
        selectedRepo,
        selectedBranch || 'main',
        matched?.htmlUrl
      );
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal Push ke GitHub.',
      });
    } finally {
      setSyncBusy(null);
    }
  };

  const handleCheckRemoteHead = async () => {
    if (!session || !activeOwner.login || !selectedRepo) return;
    setSyncBusy('check');
    setStatusMessage(null);
    try {
      const res = await callGitHubSyncApi<{
        emptyRepo?: boolean;
        headSha: string | null;
        message?: string;
        author?: string;
        committedAt?: string;
      }>({
        action: 'check_head',
        owner: activeOwner.login,
        repo: selectedRepo,
        branch: selectedBranch || 'main',
      });
      setRemoteHeadInfo(res);
      const divergence = detectRemoteCommitDivergence(
        site.githubSync?.lastSyncedCommitSha,
        res.headSha
      );
      setStatusMessage({
        kind: divergence.hasRemoteUpdate ? 'info' : 'success',
        text: res.emptyRepo
          ? 'Repositori masih kosong. Jalankan Push pertama untuk mengisi kode.'
          : divergence.hasRemoteUpdate
            ? `Commit baru terdeteksi (${res.headSha?.slice(0, 7)}): "${res.message || 'Tanpa pesan'}". Klik Tarik Perubahan (Pull) untuk meninjau Diff.`
            : `Branch ${selectedBranch} sudah sinkron (${res.headSha?.slice(0, 7)}).`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal memeriksa commit terbaru GitHub.',
      });
    } finally {
      setSyncBusy(null);
    }
  };

  const handlePullFromGitHub = async () => {
    if (!session || !activeOwner.login || !selectedRepo) return;
    setSyncBusy('pull');
    setStatusMessage(null);
    try {
      const res = await callGitHubSyncApi<{
        pulled: boolean;
        headSha: string;
        commitMessage: string;
        files: Array<{ path: string; content: string }>;
      }>({
        action: 'pull',
        owner: activeOwner.login,
        repo: selectedRepo,
        branch: selectedBranch || 'main',
      });

      const nextConfig: SiteGitHubSyncConfig = {
        owner: activeOwner.login,
        ownerType: activeOwner.type,
        repo: selectedRepo,
        branch: selectedBranch || 'main',
        exportMode,
        autoDetectPull,
        lastSyncedCommitSha: res.headSha,
        lastSyncedCommitMessage: res.commitMessage,
        lastSyncedAt: new Date().toISOString(),
        repoHtmlUrl: `https://github.com/${activeOwner.login}/${selectedRepo}`,
      };
      onUpdateGitHubSync(nextConfig, `Tarik perubahan GitHub (${res.headSha.slice(0, 7)}) siap ditinjau.`);
      onPulledFilesReady(res.files, {
        headSha: res.headSha,
        sourceLabel: `GitHub Pull: ${activeOwner.login}/${selectedRepo}@${selectedBranch} (${res.headSha.slice(0, 7)})`,
      });
    } catch (err) {
      setStatusMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Gagal menarik berkas dari GitHub.',
      });
    } finally {
      setSyncBusy(null);
    }
  };

  const filteredRepos = repos.filter((r) => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      r.name.toLowerCase().includes(q) ||
      r.fullName.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q)
    );
  });

  const divergence = detectRemoteCommitDivergence(
    site.githubSync?.lastSyncedCommitSha,
    remoteHeadInfo?.headSha
  );

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="GitHub Sync Hub"
      data-testid="code-studio-github-modal"
    >
      <div
        className={`w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden ${surfaceCls}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 px-5 py-3.5 border-b ${
            isDark ? 'border-[#262B36] bg-[#131720]' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-800 text-white flex items-center justify-center shrink-0">
              <GitBranch className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">
                GitHub Sync Hub — Push, Buat Repo &amp; Auto-Detect Pull
              </h2>
              <p className={`text-[11px] truncate ${mutedCls}`}>
                Dukungan Akun Personal &amp; Organisasi (OAuth / PAT) · Memori Sesi Aman
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal GitHub Sync"
            className={`p-1.5 rounded-lg border transition-colors ${
              isDark
                ? 'border-[#262B36] text-slate-400 hover:text-white hover:bg-[#1E2330]'
                : 'border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!session ? (
            /* AUTHENTICATION VIEW: OAuth Popup + Personal/Org Guidance + PAT */
            <div className="space-y-4">
              <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-xs font-semibold flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-500" />
                      1. Masuk dengan GitHub OAuth Popup (Personal &amp; Organisasi)
                    </h3>
                    <p className={`text-xs leading-relaxed ${mutedCls}`}>
                      OAuth meminta izin <code className="font-mono">repo read:org read:user</code>. Saat jendela GitHub terbuka, Anda dapat memilih akses ke <strong>Akun Personal</strong> saja maupun mencentang/menyetujui <strong>Organisasi (Orgs)</strong> tertentu yang tergabung dalam akun GitHub Anda.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => handleStartOAuthPopup(false)}
                    data-testid="github-oauth-connect-btn"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 disabled:opacity-50"
                  >
                    {authBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <GitBranch className="w-3.5 h-3.5" />
                    )}
                    Hubungkan via GitHub OAuth
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => handleStartOAuthPopup(true)}
                    data-testid="github-oauth-reconsent-btn"
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border ${
                      isDark
                        ? 'border-[#333B4B] bg-[#1A1F2B] hover:bg-[#232938] text-slate-200'
                        : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    Pilih Ulang Izin Personal / Organisasi
                  </button>
                </div>
                {oauthMeta && !oauthMeta.configured && (
                  <p className={`text-[11px] ${mutedCls}`}>
                    Info: Environment server belum menyetel <code className="font-mono">GITHUB_OAUTH_CLIENT_ID</code> / <code className="font-mono">GITHUB_OAUTH_CLIENT_SECRET</code>. Anda bisa langsung pakai Personal Access Token (PAT) di bawah.
                  </p>
                )}
              </div>

              <form onSubmit={handleConnectPat} className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-blue-500" />
                    2. Atau Hubungkan dengan Personal Access Token (PAT)
                  </h3>
                  <p className={`text-xs leading-relaxed ${mutedCls}`}>
                    Mendukung Fine-Grained PAT (pilih Resource Owner Personal atau Organisasi, izin <em>Contents: Read &amp; Write</em> + <em>Administration: Write</em> untuk buat repo baru) maupun Classic PAT (<code className="font-mono">repo</code> + <code className="font-mono">read:org</code>). Token hanya hidup di memori browser &amp; tidak pernah disimpan ke berkas ekspor.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="password"
                    value={patInput}
                    onChange={(e) => setPatInput(e.target.value)}
                    placeholder="ghp_... atau github_pat_..."
                    aria-label="GitHub Personal Access Token"
                    data-testid="github-pat-input"
                    className={`flex-1 rounded-lg border px-3 py-2 text-xs font-mono ${inputCls}`}
                  />
                  <button
                    type="submit"
                    disabled={authBusy || !patInput.trim()}
                    data-testid="github-pat-submit-btn"
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
                  >
                    {authBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    Verifikasi Token
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* CONNECTED VIEW */
            <div className="space-y-4">
              {/* Connected User & Personal/Organization Switcher */}
              <div className={`rounded-xl border p-3.5 space-y-3 ${cardCls}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center text-xs font-bold">
                      {session.user.login.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-xs font-semibold">
                        @{session.user.login}{' '}
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono">
                          {session.authMethod === 'oauth' ? 'OAuth' : 'PAT'}
                        </span>
                      </p>
                      <p className={`text-[11px] ${mutedCls}`}>
                        {session.orgs.length > 0
                          ? `Personal + ${session.orgs.length} Organisasi terdeteksi`
                          : 'Akun Personal aktif'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {session.orgSettingsUrl && (
                      <a
                        href={session.orgSettingsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
                          isDark
                            ? 'border-[#333B4B] text-slate-300 hover:bg-[#1E2433]'
                            : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <Building2 className="w-3 h-3" />
                        Kelola Izin Org di GitHub
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onSessionChange(null)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border ${
                        isDark
                          ? 'border-rose-500/30 text-rose-300 hover:bg-rose-500/10'
                          : 'border-rose-300 text-rose-700 hover:bg-rose-50'
                      }`}
                    >
                      <LogOut className="w-3 h-3" />
                      Putus Sesi
                    </button>
                  </div>
                </div>

                {/* Personal vs Organization Account Picker */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/5">
                  <label
                    htmlFor="vz-gh-owner-select"
                    className={`text-[11px] font-semibold flex items-center gap-1 ${mutedCls}`}
                  >
                    <User className="w-3.5 h-3.5" />
                    Ruang Akun (Personal / Organisasi):
                  </label>
                  <select
                    id="vz-gh-owner-select"
                    value={selectedOwnerKey}
                    onChange={(e) => {
                      setSelectedOwnerKey(e.target.value);
                      setSelectedRepo('');
                    }}
                    data-testid="github-owner-select"
                    className={`flex-1 min-w-[200px] rounded-lg border px-2.5 py-1.5 text-xs ${inputCls}`}
                  >
                    <option value="personal">Personal — @{session.user.login}</option>
                    {session.orgs.map((org) => (
                      <option key={org.login} value={org.login}>
                        Organisasi — {org.login}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => fetchReposForActiveOwner()}
                    disabled={reposLoading}
                    aria-label="Muat ulang daftar repositori"
                    className={`p-1.5 rounded-lg border ${
                      isDark
                        ? 'border-[#333B4B] text-slate-300 hover:bg-[#1E2433]'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${reposLoading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Repo Mode Switcher: Existing Repo OR Auto-Create New Repo */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRepoMode('existing')}
                  data-testid="github-mode-existing"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    repoMode === 'existing'
                      ? 'bg-blue-600 text-white'
                      : isDark
                        ? 'bg-[#171C27] text-slate-300 hover:bg-[#202636]'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Search className="w-3.5 h-3.5" />
                  Pilih Repo yang Ada
                </button>
                <button
                  type="button"
                  onClick={() => setRepoMode('create')}
                  data-testid="github-mode-create"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    repoMode === 'create'
                      ? 'bg-emerald-600 text-white'
                      : isDark
                        ? 'bg-[#171C27] text-slate-300 hover:bg-[#202636]'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  Buat Repo Baru + Deskripsi
                </button>
              </div>

              {repoMode === 'create' ? (
                /* CREATE NEW REPO FORM (AI Studio-style) */
                <form onSubmit={handleCreateNewRepo} className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="vz-gh-new-name" className="text-xs font-semibold block">
                        Nama Repositori Baru ({activeOwner.login}/...)
                      </label>
                      <input
                        id="vz-gh-new-name"
                        type="text"
                        value={newRepoName}
                        onChange={(e) => setNewRepoName(e.target.value)}
                        placeholder="vz-situs-saya"
                        data-testid="github-new-repo-name"
                        className={`w-full rounded-lg border px-3 py-2 text-xs font-mono ${inputCls}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-xs font-semibold block">Visibilitas</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setNewRepoPrivate(true)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                            newRepoPrivate
                              ? 'border-blue-500 bg-blue-500/15 text-blue-400'
                              : isDark
                                ? 'border-[#303746] text-slate-400'
                                : 'border-slate-300 text-slate-600'
                          }`}
                        >
                          <Lock className="w-3.5 h-3.5" />
                          Private
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewRepoPrivate(false)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium border ${
                            !newRepoPrivate
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-400'
                              : isDark
                                ? 'border-[#303746] text-slate-400'
                                : 'border-slate-300 text-slate-600'
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" />
                          Public
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="vz-gh-new-desc" className="text-xs font-semibold block">
                      Deskripsi Repositori
                    </label>
                    <input
                      id="vz-gh-new-desc"
                      type="text"
                      value={newRepoDesc}
                      onChange={(e) => setNewRepoDesc(e.target.value)}
                      placeholder="Deskripsi singkat proyek situs Anda..."
                      data-testid="github-new-repo-desc"
                      className={`w-full rounded-lg border px-3 py-2 text-xs ${inputCls}`}
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pushImmediatelyAfterCreate}
                      onChange={(e) => setPushImmediatelyAfterCreate(e.target.checked)}
                      className="rounded accent-emerald-500"
                    />
                    Langsung Push seluruh kode situs ke repositori baru setelah dibuat
                  </label>

                  <button
                    type="submit"
                    disabled={syncBusy !== null || !newRepoName.trim()}
                    data-testid="github-create-repo-submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
                  >
                    {syncBusy === 'create' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <PlusCircle className="w-3.5 h-3.5" />
                    )}
                    {pushImmediatelyAfterCreate
                      ? `Buat Repo "${sanitizeGitHubRepoName(newRepoName) || '...'}" & Push Sekarang`
                      : `Buat Repositori di ${activeOwner.login}`}
                  </button>
                </form>
              ) : (
                /* SELECT EXISTING REPO & BRANCH */
                <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2 space-y-1">
                      <label htmlFor="vz-gh-repo-search" className="text-xs font-semibold block">
                        Pilih Repositori ({activeOwner.login})
                      </label>
                      <input
                        id="vz-gh-repo-search"
                        type="text"
                        value={repoSearch}
                        onChange={(e) => setRepoSearch(e.target.value)}
                        placeholder="Cari nama repositori..."
                        className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${inputCls}`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="vz-gh-branch-input" className="text-xs font-semibold block">
                        Branch
                      </label>
                      {branches.length > 0 ? (
                        <select
                          id="vz-gh-branch-input"
                          value={selectedBranch}
                          onChange={(e) => setSelectedBranch(e.target.value)}
                          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
                        >
                          {branches.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id="vz-gh-branch-input"
                          type="text"
                          value={selectedBranch}
                          onChange={(e) => setSelectedBranch(e.target.value)}
                          className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono ${inputCls}`}
                        />
                      )}
                    </div>
                  </div>

                  <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                    {reposLoading ? (
                      <div className={`py-4 text-center text-xs ${mutedCls}`}>
                        Memuat repositori {activeOwner.login}...
                      </div>
                    ) : filteredRepos.length === 0 ? (
                      <div className={`py-4 text-center text-xs ${mutedCls}`}>
                        Belum ada repositori di {activeOwner.login}. Klik <strong>Buat Repo Baru + Deskripsi</strong> di atas.
                      </div>
                    ) : (
                      filteredRepos.map((repo) => {
                        const active = selectedRepo === repo.name;
                        return (
                          <button
                            key={repo.id}
                            type="button"
                            onClick={() => {
                              setSelectedRepo(repo.name);
                              setSelectedBranch(repo.defaultBranch || 'main');
                            }}
                            className={`w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors ${
                              active
                                ? 'border-blue-500 bg-blue-500/15'
                                : isDark
                                  ? 'border-transparent hover:bg-[#1E2433]'
                                  : 'border-transparent hover:bg-slate-200/70'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-mono font-semibold truncate">{repo.fullName}</p>
                              {repo.description && (
                                <p className={`text-[11px] truncate ${mutedCls}`}>{repo.description}</p>
                              )}
                            </div>
                            <span className="text-[10px] font-mono opacity-75 shrink-0">
                              {repo.isPrivate ? 'Private' : 'Public'} · {repo.defaultBranch}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* Push Structure + Auto-Detect Pull Controls */}
              <div className={`rounded-xl border p-4 space-y-3 ${cardCls}`}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="vz-gh-export-mode" className="text-xs font-semibold block">
                      Struktur Berkas saat Push
                    </label>
                    <select
                      id="vz-gh-export-mode"
                      value={exportMode}
                      onChange={(e) => setExportMode(e.target.value as SiteGitHubExportMode)}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${inputCls}`}
                    >
                      <option value="raw_tree">src/ 1:1 Virtual File Tree (Direkomendasikan untuk Pull)</option>
                      <option value="static_dist">dist/ Static Hosting Siap Deploy</option>
                      <option value="combined_src_dist">Gabungan src/ + dist/ (Terisolasi)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="vz-gh-commit-msg" className="text-xs font-semibold block">
                      Pesan Commit
                    </label>
                    <input
                      id="vz-gh-commit-msg"
                      type="text"
                      value={commitMessage}
                      onChange={(e) => setCommitMessage(e.target.value)}
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-xs ${inputCls}`}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoDetectPull}
                      onChange={(e) => {
                        setAutoDetectPull(e.target.checked);
                        if (site.githubSync) {
                          onUpdateGitHubSync(
                            { ...site.githubSync, autoDetectPull: e.target.checked },
                            `Auto-Detect Pull ${e.target.checked ? 'diaktifkan' : 'dinonaktifkan'}.`
                          );
                        }
                      }}
                      className="rounded accent-blue-600"
                    />
                    Aktifkan Auto-Detect Pull saat ada commit baru di GitHub
                  </label>

                  {site.githubSync?.lastSyncedCommitSha && (
                    <span className={`text-[11px] font-mono flex items-center gap-1 ${mutedCls}`}>
                      <GitCommitHorizontal className="w-3.5 h-3.5" />
                      Last Sync: {site.githubSync.lastSyncedCommitSha.slice(0, 7)}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={syncBusy !== null || !selectedRepo}
                    onClick={handlePushExisting}
                    data-testid="github-push-btn"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-50"
                  >
                    {syncBusy === 'push' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="w-3.5 h-3.5" />
                    )}
                    Push ke GitHub
                  </button>

                  <button
                    type="button"
                    disabled={syncBusy !== null || !selectedRepo}
                    onClick={handleCheckRemoteHead}
                    data-testid="github-check-head-btn"
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border disabled:opacity-50 ${
                      isDark
                        ? 'border-[#333B4B] bg-[#1A1F2B] hover:bg-[#232938] text-slate-200'
                        : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    {syncBusy === 'check' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Cek Commit Terbaru
                  </button>

                  <button
                    type="button"
                    disabled={syncBusy !== null || !selectedRepo}
                    onClick={handlePullFromGitHub}
                    data-testid="github-pull-btn"
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold disabled:opacity-50 ${
                      divergence.hasRemoteUpdate
                        ? 'bg-amber-600 hover:bg-amber-500 text-white'
                        : isDark
                          ? 'bg-violet-600/20 border border-violet-500/40 text-violet-300 hover:bg-violet-600/30'
                          : 'bg-violet-50 border border-violet-300 text-violet-800 hover:bg-violet-100'
                    }`}
                  >
                    {syncBusy === 'pull' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <GitPullRequestArrow className="w-3.5 h-3.5" />
                    )}
                    Tarik Perubahan (Pull ke Diff)
                  </button>
                </div>
              </div>
            </div>
          )}

          {statusMessage && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs flex items-start justify-between gap-3 ${
                statusMessage.kind === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : statusMessage.kind === 'error'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              <div className="flex items-start gap-2">
                {statusMessage.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{statusMessage.text}</span>
              </div>
              {statusMessage.linkUrl && (
                <a
                  href={statusMessage.linkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline font-semibold shrink-0"
                >
                  {statusMessage.linkLabel || 'Buka'}
                  <ExternalLink className="w-3 h-3" />
                </a>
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
            {site.githubSync?.repo
              ? `Tertaut: ${site.githubSync.owner}/${site.githubSync.repo}@${site.githubSync.branch}`
              : 'Belum tertaut ke repositori GitHub'}
          </span>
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
        </div>
      </div>
    </div>
  );
}
