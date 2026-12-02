'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderArchive,
  FolderOpen,
  GitBranch,
  GitPullRequestArrow,
  Info,
  Layers,
  Lock,
  Maximize2,
  Minimize2,
  Monitor,
  Play,
  RefreshCw,
  Replace,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  X,
} from 'lucide-react';
import {
  detectRemoteCommitDivergence,
  type IncomingTransferFile,
} from '@/lib/codeStudioTransfer';
import {
  buildSandboxedCodeSrcDoc,
  validateAllCustomCode,
  type CodeDiagnostic,
} from '@/lib/codeValidator';
import { formatBytesShort } from '@/lib/cowVersionEngine';
import {
  countVisibleCodeStudioPanes,
  DEFAULT_CODE_STUDIO_PANES,
  getCodeStudioPreviewDeviceSpec,
  toggleCodeStudioPane,
  type CodeStudioPaneId,
  type CodeStudioPaneVisibility,
  type CodeStudioPreviewDevice,
} from '@/lib/pwaManifest';
import {
  applyVirtualFileEditToSite,
  buildSiteVirtualFileTree,
  deleteVirtualCustomFile,
  findMatchesAcrossVirtualFiles,
  findMatchesInText,
  replaceInText,
  switchSiteCodeEditMode,
  type SiteVirtualFileNode,
} from '@/lib/siteVirtualFs';
import {
  DEFAULT_ADVANCED_DESIGN,
  DEFAULT_CUSTOM_CODE,
  isProtectedSystemConfigPath,
} from '@/lib/templates';
import type {
  AdvancedDesignConfig,
  CustomCodeConfig,
  Language,
  SandboxInspectedElement,
  SiteCodeEditMode,
  SiteGitHubSyncConfig,
  SiteMediaAsset,
  SiteProject,
} from '@/lib/types';
import CodeStudioGitHubModal, {
  type GitHubMemorySession,
} from './CodeStudioGitHubModal';
import CodeStudioZipModal from './CodeStudioZipModal';

export interface SandboxConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
  source: 'sandbox';
}

interface CodeStudioPanelProps {
  lang: Language;
  site: SiteProject;
  media?: SiteMediaAsset[];
  initialFilePath?: string;
  getAuthHeaders?: () => Promise<Record<string, string>>;
  onCreateCowSnapshot?: (site: SiteProject, summary: string) => Promise<boolean>;
  onUpdateCustomCode: (nextCode: CustomCodeConfig) => void;
  onUpdateSite?: (nextSite: SiteProject, toastMsg?: string) => void;
  onUpdateAdvancedDesign?: (nextDesign: AdvancedDesignConfig) => void;
  onSaveNow: () => void;
  onSandboxLog?: (entry: SandboxConsoleEntry) => void;
  onInspectElement?: (element: SandboxInspectedElement) => void;
}

const STARTER_SNIPPETS: Array<{
  id: string;
  labelId: string;
  labelEn: string;
  mode: SiteCodeEditMode;
  patch: Partial<CustomCodeConfig>;
}> = [
  {
    id: 'pure_diy_page',
    labelId: 'Kerangka Halaman Penuh DIY',
    labelEn: 'Full-Page DIY Skeleton',
    mode: 'pure_code',
    patch: {
      enabled: true,
      fullPageMode: true,
      editMode: 'pure_code',
      html: `<main class="page">\n  <header class="top">\n    <strong>Situs DIY Saya</strong>\n    <nav><a href="#tentang">Tentang</a> <a href="#kontak">Kontak</a></nav>\n  </header>\n  <section class="hero">\n    <h1>Dibangun 100% dari Nol</h1>\n    <p>Tanpa template bawaan — bebas atur struktur HTML, gaya CSS, dan interaksi JavaScript sendiri.</p>\n    <button id="diy-cta" type="button">Tes Interaksi JS</button>\n  </section>\n</main>`,
      css: `body {\n  margin: 0;\n  background: #fafafa;\n  color: #0f172a;\n  font-family: system-ui, -apple-system, sans-serif;\n}\n.page {\n  max-width: 960px;\n  margin: 0 auto;\n  padding: 32px 20px;\n}\n.top {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  padding-bottom: 16px;\n  border-bottom: 1px solid #e2e8f0;\n}\n.top a {\n  color: #475569;\n  text-decoration: none;\n  margin-left: 16px;\n  font-size: 14px;\n}\n.hero {\n  padding: 56px 0;\n}\n.hero h1 {\n  font-size: clamp(1.8rem, 4vw, 2.8rem);\n  margin: 0 0 12px;\n}\n#diy-cta {\n  margin-top: 16px;\n  padding: 10px 18px;\n  border: 0;\n  border-radius: 8px;\n  background: #0f172a;\n  color: #fff;\n  font-weight: 600;\n  cursor: pointer;\n}`,
      js: `const btn = document.getElementById('diy-cta');\nif (btn) {\n  let clicks = 0;\n  btn.addEventListener('click', () => {\n    clicks += 1;\n    console.log('Tombol DIY diklik ' + clicks + 'x');\n    btn.textContent = 'Aktif · Diklik ' + clicks + 'x';\n  });\n}`,
    },
  },
  {
    id: 'announcement',
    labelId: 'Widget Promo Hybrid',
    labelEn: 'Hybrid Promo Widget',
    mode: 'hybrid_tree',
    patch: {
      enabled: true,
      fullPageMode: false,
      editMode: 'hybrid_tree',
      html: `<section class="vz-widget">\n  <span class="vz-kicker">Rilis Khusus</span>\n  <h3 id="vz-title">Penawaran Akhir Pekan Aktif</h3>\n  <p id="vz-timer">Memuat penghitung waktu...</p>\n  <button id="vz-btn" type="button">Cek Kode Promo</button>\n</section>`,
      css: `.vz-widget {\n  padding: 20px;\n  border: 1px solid #cbd5e1;\n  border-radius: 12px;\n  background: #ffffff;\n  color: #0f172a;\n}\n.vz-kicker {\n  font-size: 11px;\n  font-family: monospace;\n  color: #2563eb;\n  text-transform: uppercase;\n}\n#vz-btn {\n  margin-top: 10px;\n  padding: 8px 14px;\n  border: 0;\n  border-radius: 8px;\n  background: #2563eb;\n  color: #fff;\n  cursor: pointer;\n}`,
      js: `const timerEl = document.getElementById('vz-timer');\nconst btnEl = document.getElementById('vz-btn');\nlet seconds = 3600;\nfunction renderTime() {\n  const m = Math.floor(seconds / 60);\n  const s = seconds % 60;\n  if (timerEl) timerEl.textContent = 'Sisa waktu sesi: ' + m + 'm ' + s + 'd';\n}\nrenderTime();\nconsole.info('VZ Sandbox widget aktif');\nif (btnEl) {\n  btnEl.addEventListener('click', () => {\n    console.log('Tombol promo diklik di sandbox terisolasi');\n    btnEl.textContent = 'Kode: VZHEMAT20';\n  });\n}`,
    },
  },
  {
    id: 'jsonld',
    labelId: 'Schema.org JSON-LD',
    labelEn: 'Schema.org JSON-LD',
    mode: 'hybrid_tree',
    patch: {
      headMeta: `<meta name="robots" content="index,follow" />\n<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "VZ Studio Tenant",\n  "url": "https://vz.gay"\n}\n</script>`,
    },
  },
];

export function CodeStudioPanel({
  lang,
  site,
  media = [],
  initialFilePath,
  getAuthHeaders,
  onCreateCowSnapshot,
  onUpdateCustomCode,
  onUpdateSite,
  onUpdateAdvancedDesign,
  onSaveNow,
  onSandboxLog,
  onInspectElement,
}: CodeStudioPanelProps) {
  const virtualFs = useMemo(
    () => buildSiteVirtualFileTree(site, media),
    [site, media]
  );

  const [selectionState, setSelectionState] = useState<{
    path: string;
    forInitial?: string;
  }>({
    path: initialFilePath || 'src/pages/index.html',
    forInitial: initialFilePath,
  });
  const selectedPath =
    initialFilePath &&
    initialFilePath !== selectionState.forInitial &&
    virtualFs.files.some((f) => f.path === initialFilePath)
      ? initialFilePath
      : selectionState.path;
  const setSelectedPath = (nextPath: string) =>
    setSelectionState({ path: nextPath, forInitial: initialFilePath });

  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [runVersion, setRunVersion] = useState(1);
  const [inspectMode, setInspectMode] = useState(false);

  // Find & Replace state
  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [useRegex, setUseRegex] = useState(false);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [searchScope, setSearchScope] = useState<'file' | 'tree'>('file');

  // New sparse file creator
  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [newFilePath, setNewFilePath] = useState('src/components/banner.html');

  // Show/Hide + Fullscreen layout controls for Tree, Code, Preview + Combined IDE Fullscreen
  const [visiblePanes, setVisiblePanes] = useState<CodeStudioPaneVisibility>(
    DEFAULT_CODE_STUDIO_PANES
  );
  const [fullscreenPane, setFullscreenPane] = useState<CodeStudioPaneId | null>(null);
  const [isIdeFullscreen, setIsIdeFullscreen] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<CodeStudioPreviewDevice>('desktop');

  // ZIP / Static Build / Import Diff & GitHub Sync Hub state
  const [zipModalOpen, setZipModalOpen] = useState(false);
  const [zipModalInitialTab, setZipModalInitialTab] = useState<'export' | 'import'>('export');
  const [pendingIncomingFiles, setPendingIncomingFiles] = useState<IncomingTransferFile[] | null>(null);
  const [pendingIncomingSource, setPendingIncomingSource] = useState<string | null>(null);
  const [githubModalOpen, setGithubModalOpen] = useState(false);
  const [githubSession, setGithubSession] = useState<GitHubMemorySession | null>(null);
  const [remoteUpdateBanner, setRemoteUpdateBanner] = useState<{
    headSha: string;
    message: string;
    repoLabel: string;
  } | null>(null);
  const [isPullingBanner, setIsPullingBanner] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Local editor draft buffer + cursor stability guard:
  // Keeps active typing 100% responsive and prevents React state round-trips
  // from overwriting textarea.value or resetting selectionStart/selectionEnd to EOF.
  // Tracks `baseContent` so any external change (Undo/Redo, Visual Canvas, remote collab)
  // supersedes the draft purely during render with zero cascading useEffect renders.
  const [localDraft, setLocalDraft] = useState<{
    path: string;
    content: string;
    baseContent: string;
  } | null>(null);

  const activeFile: SiteVirtualFileNode =
    virtualFs.files.find((f) => f.path === selectedPath) ??
    virtualFs.files[0];

  const isLocalDraftCurrent =
    localDraft !== null &&
    localDraft.path === activeFile.path &&
    (activeFile.content === localDraft.content ||
      activeFile.content === localDraft.baseContent);

  const editorValue = isLocalDraftCurrent ? localDraft.content : activeFile.content;

  const code: CustomCodeConfig = useMemo(
    () => ({
      ...DEFAULT_CUSTOM_CODE,
      ...(site.customCode ?? {}),
    }),
    [site.customCode]
  );

  const advDesign: AdvancedDesignConfig = useMemo(
    () => ({
      ...DEFAULT_ADVANCED_DESIGN,
      ...(site.advancedDesign ?? {}),
    }),
    [site.advancedDesign]
  );

  const channelId = useMemo(
    () => `vz_sb_${site.id}_${runVersion}`,
    [site.id, runVersion]
  );

  const { diagnostics, errorCount, warningCount } = useMemo(
    () => validateAllCustomCode(code),
    [code]
  );

  const fileMatches = useMemo(
    () =>
      findQuery
        ? findMatchesInText(editorValue, findQuery, {
            caseSensitive,
            wholeWord,
            useRegex,
          })
        : [],
    [editorValue, findQuery, caseSensitive, wholeWord, useRegex]
  );

  const treeMatches = useMemo(
    () =>
      findQuery && searchScope === 'tree'
        ? findMatchesAcrossVirtualFiles(virtualFs.files, findQuery, {
            caseSensitive,
            wholeWord,
            useRegex,
          })
        : [],
    [virtualFs.files, findQuery, searchScope, caseSensitive, wholeWord, useRegex]
  );

  const lineCount = Math.max(14, editorValue.split('\n').length + 1);
  const sandboxHeightPx = code.sandboxHeightPx ?? 420;

  const srcDoc = useMemo(
    () =>
      buildSandboxedCodeSrcDoc({
        html: virtualFs.renderedHtml,
        css: virtualFs.renderedCss,
        js: virtualFs.renderedJs,
        channelId,
        surfaceMode: site.theme.surfaceMode,
        accentHex: site.theme.accentHex,
        inspectMode,
      }),
    [
      virtualFs.renderedHtml,
      virtualFs.renderedCss,
      virtualFs.renderedJs,
      channelId,
      site.theme.surfaceMode,
      site.theme.accentHex,
      inspectMode,
    ]
  );

  // Sync live inspect toggle into already-mounted sandbox iframe
  useEffect(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'vz_toggle_inspect', channelId, enabled: inspectMode },
        '*'
      );
    } catch {
      // ignore cross-origin frame init timing
    }
  }, [inspectMode, channelId]);

  // Listen to sandbox console + inspect element postMessages
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        channelId?: string;
        level?: 'log' | 'info' | 'warn' | 'error';
        message?: string;
        element?: SandboxInspectedElement;
      } | null;
      if (!payload || payload.channelId !== channelId) return;

      if (payload.type === 'vz_sandbox_console') {
        onSandboxLog?.({
          id: `sblog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          level: payload.level ?? 'log',
          message: String(payload.message ?? '').slice(0, 500),
          timestamp: new Date().toISOString(),
          source: 'sandbox',
        });
      } else if (payload.type === 'vz_sandbox_inspect' && payload.element) {
        onInspectElement?.(payload.element);
        if (payload.element.blockId) {
          const matchingBlockFile = virtualFs.files.find(
            (f) => f.blockId === payload.element?.blockId
          );
          if (matchingBlockFile) {
            setSelectedPath(matchingBlockFile.path);
          }
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [channelId, onSandboxLog, onInspectElement, virtualFs.files]);

  // Keyboard shortcuts Ctrl+F / Ctrl+H and Escape to exit fullscreen inside Code Studio
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'h')) {
        const activeTag = document.activeElement?.tagName.toLowerCase();
        if (activeTag === 'textarea' || activeTag === 'body') {
          e.preventDefault();
          setShowFindBar(true);
        }
      } else if (e.key === 'Escape') {
        if (fullscreenPane) {
          setFullscreenPane(null);
        } else if (isIdeFullscreen) {
          setIsIdeFullscreen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreenPane, isIdeFullscreen]);

  const commitSiteChange = (nextSite: SiteProject, toastMsg?: string) => {
    if (onUpdateSite) {
      onUpdateSite(nextSite, toastMsg);
    } else if (nextSite.customCode) {
      onUpdateCustomCode(nextSite.customCode);
    }
  };

  const handleFileContentChange = (nextContent: string) => {
    if (activeFile.readOnly) return;
    setLocalDraft({
      path: activeFile.path,
      content: nextContent,
      baseContent: activeFile.content,
    });
    const nextSite = applyVirtualFileEditToSite(site, activeFile.path, nextContent);
    commitSiteChange(nextSite);
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (activeFile.readOnly) return;
    const el = e.currentTarget;
    const nextVal = el.value;
    const caretStart = el.selectionStart;
    const caretEnd = el.selectionEnd;
    const prevScrollTop = el.scrollTop;
    const prevScrollLeft = el.scrollLeft;

    handleFileContentChange(nextVal);

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        const ta = textareaRef.current;
        if (!ta || document.activeElement !== ta) return;
        if (ta.selectionStart !== caretStart || ta.selectionEnd !== caretEnd) {
          try {
            ta.setSelectionRange(caretStart, caretEnd);
          } catch {
            // ignore non-selectable state
          }
        }
        ta.scrollTop = prevScrollTop;
        ta.scrollLeft = prevScrollLeft;
      });
    }
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (activeFile.readOnly) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const current = editorValue;
      const nextVal = `${current.slice(0, start)}  ${current.slice(end)}`;
      const nextCaret = start + 2;
      const prevScrollTop = el.scrollTop;
      handleFileContentChange(nextVal);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          const ta = textareaRef.current;
          if (!ta) return;
          try {
            ta.setSelectionRange(nextCaret, nextCaret);
          } catch {
            // ignore
          }
          ta.scrollTop = prevScrollTop;
        });
      }
    }
  };

  const handleModeSwitch = (targetMode: SiteCodeEditMode) => {
    setLocalDraft(null);
    const nextSite = switchSiteCodeEditMode(site, targetMode);
    const labelMap: Record<SiteCodeEditMode, string> = {
      visual_blocks:
        lang === 'id'
          ? 'Beralih ke Mode Visual & Template (Blok aktif sinkron 2 arah di File Tree).'
          : 'Switched to Visual & Template Mode (2-way synced in File Tree).',
      hybrid_tree:
        lang === 'id'
          ? 'Beralih ke Mode Hybrid Blok + Kode (Blok visual & kode kustom tampil berdampingan).'
          : 'Switched to Hybrid Blocks + Code Mode.',
      pure_code:
        lang === 'id'
          ? 'Beralih ke Mode Pure Code DIY (Blok template dibersihkan — 100% kendali kode).'
          : 'Switched to Pure Code DIY Mode (template blocks cleared).',
    };
    commitSiteChange(nextSite, labelMap[targetMode]);
    setSelectedPath('src/pages/index.html');
    setRunVersion((v) => v + 1);
  };

  const handleCreateCustomFile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFilePath
      .trim()
      .replace(/^\/+/, '')
      .replace(/\.\.+/g, '')
      .replace(/[^a-zA-Z0-9_./-]/g, '');
    if (!cleaned || isProtectedSystemConfigPath(cleaned)) {
      onUpdateSite?.(
        site,
        lang === 'id'
          ? 'Folder config/ dan berkas manifest bawaan dikunci sistem — pilih jalur di bawah src/ atau content/.'
          : 'System config/ and manifest files are locked — choose a path under src/ or content/.'
      );
      return;
    }
    const starter = cleaned.endsWith('.css')
      ? `/* ${cleaned} */\n`
      : cleaned.endsWith('.js')
        ? `// ${cleaned}\nconsole.log('${cleaned} dimuat');\n`
        : `<!-- ${cleaned} -->\n<div class="vz-custom-part"></div>\n`;
    const nextSite = applyVirtualFileEditToSite(site, cleaned, starter);
    commitSiteChange(
      nextSite,
      lang === 'id'
        ? `Berkas delta ${cleaned} dibuat (+${starter.length} B).`
        : `Sparse delta file ${cleaned} created.`
    );
    setSelectedPath(cleaned);
    setShowNewFileInput(false);
  };

  const handleDeleteCustomFile = (filePath: string) => {
    const nextSite = deleteVirtualCustomFile(site, filePath);
    commitSiteChange(
      nextSite,
      lang === 'id' ? `Berkas ${filePath} dihapus.` : `File ${filePath} deleted.`
    );
    if (selectedPath === filePath) {
      setSelectedPath('src/pages/index.html');
    }
  };

  const handleDownloadSingleFile = (file: SiteVirtualFileNode, contentOverride?: string) => {
    const content = contentOverride ?? file.content;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const handleUpdateGitHubSync = (nextConfig: SiteGitHubSyncConfig, statusMsg: string) => {
    commitSiteChange(
      {
        ...site,
        githubSync: nextConfig,
        updatedAt: new Date().toISOString(),
      },
      statusMsg
    );
  };

  // Auto-Detect GitHub Pull background checker when GitHub session is active in memory
  const ghOwner = site.githubSync?.owner || '';
  const ghRepo = site.githubSync?.repo || '';
  const ghBranch = site.githubSync?.branch || 'main';
  const ghLastSyncedSha = site.githubSync?.lastSyncedCommitSha || '';
  const ghAutoDetect = Boolean(site.githubSync?.autoDetectPull);
  const ghToken = githubSession?.token || '';

  useEffect(() => {
    if (!ghToken || !ghOwner || !ghRepo || !ghAutoDetect) {
      return;
    }

    let cancelled = false;
    const checkHead = async () => {
      try {
        const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
        const res = await fetch('/api/github/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-github-token': ghToken,
            ...authHeaders,
          },
          body: JSON.stringify({
            action: 'check_head',
            owner: ghOwner,
            repo: ghRepo,
            branch: ghBranch,
          }),
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { headSha?: string | null; message?: string };
        const divergence = detectRemoteCommitDivergence(ghLastSyncedSha, data.headSha);
        if (!cancelled && divergence.hasRemoteUpdate && data.headSha) {
          setRemoteUpdateBanner({
            headSha: data.headSha,
            message: data.message || 'Commit terbaru tersedia di GitHub',
            repoLabel: `${ghOwner}/${ghRepo}@${ghBranch}`,
          });
        } else if (!cancelled) {
          setRemoteUpdateBanner(null);
        }
      } catch {
        // Silent background check
      }
    };

    void checkHead();
    const timer = window.setInterval(() => void checkHead(), 90_000);
    const onFocus = () => void checkHead();
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [ghToken, ghOwner, ghRepo, ghBranch, ghLastSyncedSha, ghAutoDetect, getAuthHeaders]);

  const activeRemoteUpdateBanner =
    ghToken && ghOwner && ghRepo && ghAutoDetect ? remoteUpdateBanner : null;

  const handleQuickPullFromBanner = async () => {
    if (!ghToken || !ghOwner || !ghRepo) return;
    setIsPullingBanner(true);
    try {
      const authHeaders = getAuthHeaders ? await getAuthHeaders() : {};
      const res = await fetch('/api/github/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-github-token': ghToken,
          ...authHeaders,
        },
        body: JSON.stringify({
          action: 'pull',
          owner: ghOwner,
          repo: ghRepo,
          branch: ghBranch,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        headSha: string;
        commitMessage?: string;
        files: Array<{ path: string; content: string }>;
      };
      setPendingIncomingFiles(data.files || []);
      setPendingIncomingSource(`GitHub Pull: ${ghOwner}/${ghRepo}@${ghBranch} (${data.headSha.slice(0, 7)})`);
      setZipModalInitialTab('import');
      setZipModalOpen(true);
      setRemoteUpdateBanner(null);
      if (site.githubSync) {
        handleUpdateGitHubSync(
          {
            ...site.githubSync,
            lastSyncedCommitSha: data.headSha,
            lastSyncedCommitMessage: data.commitMessage || '',
            lastSyncedAt: new Date().toISOString(),
          },
          `Tarik perubahan GitHub (${data.headSha.slice(0, 7)}) siap ditinjau di Diff Importer.`
        );
      }
    } finally {
      setIsPullingBanner(false);
    }
  };

  const jumpToMatch = (idx: number) => {
    if (fileMatches.length === 0) return;
    const safeIdx = ((idx % fileMatches.length) + fileMatches.length) % fileMatches.length;
    setActiveMatchIdx(safeIdx);
    const match = fileMatches[safeIdx];
    const ta = textareaRef.current;
    if (ta && match) {
      ta.focus();
      ta.setSelectionRange(match.start, match.end);
    }
  };

  const handleReplaceOne = () => {
    if (activeFile.readOnly || !findQuery) return;
    const { nextContent, replacedCount } = replaceInText(
      editorValue,
      findQuery,
      replaceQuery,
      {
        caseSensitive,
        wholeWord,
        useRegex,
        replaceAll: false,
        matchIndex: activeMatchIdx,
      }
    );
    if (replacedCount > 0) {
      handleFileContentChange(nextContent);
    }
  };

  const handleReplaceAllInFile = () => {
    if (activeFile.readOnly || !findQuery) return;
    const { nextContent, replacedCount } = replaceInText(
      editorValue,
      findQuery,
      replaceQuery,
      { caseSensitive, wholeWord, useRegex, replaceAll: true }
    );
    if (replacedCount > 0) {
      handleFileContentChange(nextContent);
    }
  };

  const handleReplaceAllInTree = () => {
    if (!findQuery) return;
    setLocalDraft(null);
    let workingSite = site;
    let totalReplaced = 0;
    for (const node of virtualFs.files) {
      if (node.readOnly) continue;
      const res = replaceInText(node.content, findQuery, replaceQuery, {
        caseSensitive,
        wholeWord,
        useRegex,
        replaceAll: true,
      });
      if (res.replacedCount > 0) {
        workingSite = applyVirtualFileEditToSite(workingSite, node.path, res.nextContent);
        totalReplaced += res.replacedCount;
      }
    }
    if (totalReplaced > 0) {
      commitSiteChange(
        workingSite,
        lang === 'id'
          ? `${totalReplaced} kecocokan diganti di seluruh File Tree.`
          : `Replaced ${totalReplaced} matches across the File Tree.`
      );
    }
  };

  const filesByFolder = useMemo(() => {
    const grouped = new Map<string, SiteVirtualFileNode[]>();
    for (const file of virtualFs.files) {
      const list = grouped.get(file.folder) ?? [];
      list.push(file);
      grouped.set(file.folder, list);
    }
    return Array.from(grouped.entries());
  }, [virtualFs.files]);

  const renderSeverityIcon = (sev: CodeDiagnostic['severity']) => {
    if (sev === 'error') return <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />;
    if (sev === 'warning') return <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
    return <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />;
  };

  const visiblePaneCount = countVisibleCodeStudioPanes(visiblePanes);
  const previewDeviceSpec = getCodeStudioPreviewDeviceSpec(previewDevice);

  const handleTogglePaneVisibility = (pane: CodeStudioPaneId) => {
    if (fullscreenPane === pane) {
      setFullscreenPane(null);
    }
    setVisiblePanes((prev) => toggleCodeStudioPane(prev, pane));
  };

  const handleTogglePaneFullscreen = (pane: CodeStudioPaneId) => {
    setVisiblePanes((prev) => ({ ...prev, [pane]: true }));
    setFullscreenPane((prev) => (prev === pane ? null : pane));
  };

  const showTreePane = fullscreenPane ? fullscreenPane === 'tree' : visiblePanes.tree;
  const showCodePane = fullscreenPane ? fullscreenPane === 'code' : visiblePanes.code;
  const showPreviewPane = fullscreenPane ? fullscreenPane === 'preview' : visiblePanes.preview;

  const treeColClass = fullscreenPane === 'tree'
    ? 'xl:col-span-12'
    : showCodePane && showPreviewPane
      ? 'xl:col-span-3'
      : showCodePane || showPreviewPane
        ? 'xl:col-span-4'
        : 'xl:col-span-12';

  const codeColClass = fullscreenPane === 'code'
    ? 'xl:col-span-12'
    : showTreePane && showPreviewPane
      ? 'xl:col-span-5'
      : showTreePane && !showPreviewPane
        ? 'xl:col-span-8'
        : !showTreePane && showPreviewPane
          ? 'xl:col-span-7'
          : 'xl:col-span-12';

  const previewColClass = fullscreenPane === 'preview'
    ? 'xl:col-span-12'
    : showTreePane && showCodePane
      ? 'xl:col-span-4'
      : showTreePane && !showCodePane
        ? 'xl:col-span-8'
        : !showTreePane && showCodePane
          ? 'xl:col-span-5'
          : 'xl:col-span-12';

  const activeIframeHeight =
    isIdeFullscreen || fullscreenPane === 'preview'
      ? Math.max(sandboxHeightPx, 580)
      : sandboxHeightPx;

  return (
    <div
      data-testid="code-studio-root"
      data-ide-fullscreen={isIdeFullscreen ? 'true' : 'false'}
      data-fullscreen-pane={fullscreenPane ?? 'none'}
      className={
        isIdeFullscreen
          ? 'fixed inset-0 z-[70] bg-[#FAFAFA] dark:bg-[#0B0D11] p-3 sm:p-4 overflow-y-auto flex flex-col gap-3'
          : 'max-w-7xl mx-auto space-y-4'
      }
    >
      {/* Top IDE Control Header + Explicit Mode Switcher */}
      <div className="p-3.5 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-3 shrink-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Code2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">
                {lang === 'id'
                  ? `Code Studio IDE & Virtual File Tree (${site.hostname})`
                  : `Code Studio IDE & Virtual File Tree (${site.hostname})`}
              </span>
            </h3>
            <p className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Master Data: {formatBytesShort(virtualFs.masterBytes)} · Incremental Delta Override:{' '}
              +{formatBytesShort(virtualFs.incrementalOverrideBytes)} · {virtualFs.files.length}{' '}
              berkas aktif
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowFindBar((prev) => !prev)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                showFindBar
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:border-blue-500'
              }`}
              title="Find & Replace (Ctrl+F / Ctrl+H)"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Find &amp; Replace</span>
            </button>

            <button
              type="button"
              onClick={() => setInspectMode((prev) => !prev)}
              aria-pressed={inspectMode}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                inspectMode
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:border-emerald-500'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{inspectMode ? 'Inspect: ON' : 'Inspect Element'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsIdeFullscreen((prev) => !prev)}
              aria-pressed={isIdeFullscreen}
              data-testid="code-studio-ide-fullscreen-btn"
              title={
                isIdeFullscreen
                  ? lang === 'id'
                    ? 'Keluar Fullscreen IDE (Esc)'
                    : 'Exit IDE Fullscreen (Esc)'
                  : lang === 'id'
                    ? 'Mode Layar Penuh IDE Gabungan'
                    : 'Combined IDE Fullscreen Mode'
              }
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isIdeFullscreen
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:border-indigo-500'
              }`}
            >
              {isIdeFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
              <span>
                {isIdeFullscreen
                  ? lang === 'id'
                    ? 'Keluar Fullscreen'
                    : 'Exit Fullscreen'
                  : lang === 'id'
                    ? 'Fullscreen IDE'
                    : 'IDE Fullscreen'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPendingIncomingFiles(null);
                setPendingIncomingSource(null);
                setZipModalInitialTab('export');
                setZipModalOpen(true);
              }}
              data-testid="code-studio-zip-btn"
              title={
                lang === 'id'
                  ? 'Ekspor ZIP (1:1 / Static Hosting / Server Build Terisolasi) & Impor ZIP/Berkas'
                  : 'Export ZIP (1:1 / Static Hosting / Isolated Server Build) & Import ZIP/Files'
              }
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:border-blue-500 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <FolderArchive className="w-3.5 h-3.5 text-sky-500" />
              <span>ZIP &amp; File</span>
            </button>

            <button
              type="button"
              onClick={() => setGithubModalOpen(true)}
              data-testid="code-studio-github-btn"
              title={
                lang === 'id'
                  ? 'GitHub Sync: Push, Buat Repo Baru, & Auto-Detect Pull'
                  : 'GitHub Sync: Push, Create Repo, & Auto-Detect Pull'
              }
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activeRemoteUpdateBanner
                  ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  : githubSession
                    ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-[#2A303E] text-slate-700 dark:text-slate-200 hover:border-blue-500'
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>
                {activeRemoteUpdateBanner
                  ? 'GitHub (Update Baru!)'
                  : site.githubSync?.repo
                    ? `GitHub · ${site.githubSync.repo.slice(0, 14)}`
                    : 'GitHub Sync'}
              </span>
            </button>

            <button
              type="button"
              onClick={onSaveNow}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'id' ? 'Simpan Kode' : 'Save Code'}
            </button>
          </div>
        </div>

        {activeRemoteUpdateBanner && (
          <div
            data-testid="github-autodetect-pull-banner"
            className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200"
          >
            <div className="flex items-center gap-2 min-w-0">
              <GitPullRequestArrow className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="truncate">
                Commit baru terdeteksi di <strong>{activeRemoteUpdateBanner.repoLabel}</strong> (
                <code className="font-mono">{activeRemoteUpdateBanner.headSha.slice(0, 7)}</code>):{' '}
                {activeRemoteUpdateBanner.message}
              </span>
            </div>
            <button
              type="button"
              disabled={isPullingBanner}
              onClick={handleQuickPullFromBanner}
              className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-500 text-white font-semibold text-[11px] shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isPullingBanner ? 'Menarik...' : 'Tarik (Pull) ke Diff Importer'}
            </button>
          </div>
        )}

        {/* Explicit 3-Way Mode Switcher (Fixes Block <-> Code Conflict) */}
        <div className="pt-2.5 border-t border-slate-100 dark:border-[#1E2330] flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mr-1">
              {lang === 'id' ? 'Mode Sinkronisasi:' : 'Sync Mode:'}
            </span>
            {(
              [
                {
                  id: 'visual_blocks',
                  labelId: 'Visual & Template',
                  labelEn: 'Visual & Template',
                },
                {
                  id: 'hybrid_tree',
                  labelId: 'Hybrid Blok + Kode',
                  labelEn: 'Hybrid Blocks + Code',
                },
                {
                  id: 'pure_code',
                  labelId: 'Pure Code DIY',
                  labelEn: 'Pure Code DIY',
                },
              ] as const
            ).map((m) => {
              const active = virtualFs.editMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeSwitch(m.id)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-slate-700 dark:text-slate-300 hover:border-blue-500'
                  }`}
                >
                  {lang === 'id' ? m.labelId : m.labelEn}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {virtualFs.editMode === 'hybrid_tree' && (
              <button
                type="button"
                onClick={() =>
                  onUpdateCustomCode({
                    ...code,
                    customHtmlPlacement:
                      code.customHtmlPlacement === 'before_blocks'
                        ? 'after_blocks'
                        : 'before_blocks',
                  })
                }
                className="px-2 py-1 rounded border border-slate-200 dark:border-[#2A303E] font-mono text-slate-600 dark:text-slate-300 hover:border-blue-500 cursor-pointer"
              >
                Posisi HTML Kustom:{' '}
                {code.customHtmlPlacement === 'before_blocks' ? 'Atas Blok' : 'Bawah Blok'}
              </button>
            )}
            {virtualFs.editMode === 'pure_code' && onUpdateAdvancedDesign && (
              <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={advDesign.showSiteHeader !== false}
                  onChange={(e) =>
                    onUpdateAdvancedDesign({
                      ...advDesign,
                      showSiteHeader: e.target.checked,
                      showSiteFooter: e.target.checked,
                    })
                  }
                  className="rounded border-slate-300"
                />
                <span>Header/Footer Bawaan</span>
              </label>
            )}
            <span className="inline-flex items-center gap-1 font-mono text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>sandbox=&quot;allow-scripts&quot;</span>
            </span>
          </div>
        </div>
      </div>

      {/* Starter Snippets Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{lang === 'id' ? 'Snippet Cepat:' : 'Quick Snippets:'}</span>
          </span>
          {STARTER_SNIPPETS.map((sn) => (
            <button
              key={sn.id}
              type="button"
              onClick={() => {
                setLocalDraft(null);
                const switched =
                  sn.mode === 'pure_code'
                    ? switchSiteCodeEditMode(site, 'pure_code')
                    : switchSiteCodeEditMode(site, 'hybrid_tree');
                const nextOverrides = { ...(switched.customCode?.fileOverrides ?? {}) };
                delete nextOverrides['src/pages/index.html'];
                delete nextOverrides['src/styles/theme.css'];
                delete nextOverrides['src/scripts/main.js'];
                delete nextOverrides['src/head/meta-jsonld.html'];
                commitSiteChange(
                  {
                    ...switched,
                    customCode: {
                      ...DEFAULT_CUSTOM_CODE,
                      ...(switched.customCode ?? {}),
                      ...sn.patch,
                      fileOverrides: nextOverrides,
                    },
                  },
                  `Snippet "${sn.labelId}" diterapkan.`
                );
                setSelectedPath(
                  sn.id === 'jsonld' ? 'src/head/meta-jsonld.html' : 'src/pages/index.html'
                );
                setRunVersion((v) => v + 1);
              }}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
            >
              {lang === 'id' ? sn.labelId : sn.labelEn}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Show / Hide Panel Controls for Tree, Code & Preview */}
          <div
            role="group"
            aria-label={lang === 'id' ? 'Tampilkan atau sembunyikan panel IDE' : 'Show or hide IDE panes'}
            className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11]"
          >
            {(
              [
                { id: 'tree', labelId: 'Tree', labelEn: 'Tree' },
                { id: 'code', labelId: 'Code', labelEn: 'Code' },
                { id: 'preview', labelId: 'Preview', labelEn: 'Preview' },
              ] as const
            ).map((pane) => {
              const isShown = fullscreenPane ? fullscreenPane === pane.id : visiblePanes[pane.id];
              const isLastVisible = !fullscreenPane && visiblePanes[pane.id] && visiblePaneCount <= 1;
              return (
                <button
                  key={pane.id}
                  type="button"
                  disabled={isLastVisible}
                  aria-pressed={isShown}
                  data-testid={`code-pane-toggle-${pane.id}`}
                  onClick={() => handleTogglePaneVisibility(pane.id)}
                  title={
                    isLastVisible
                      ? lang === 'id'
                        ? 'Minimal 1 panel harus tetap tampil'
                        : 'At least 1 pane must remain visible'
                      : isShown
                        ? lang === 'id'
                          ? `Sembunyikan panel ${pane.labelId}`
                          : `Hide ${pane.labelEn} pane`
                        : lang === 'id'
                          ? `Tampilkan panel ${pane.labelId}`
                          : `Show ${pane.labelEn} pane`
                  }
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                    isShown
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isShown ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>{lang === 'id' ? pane.labelId : pane.labelEn}</span>
                </button>
              );
            })}
            {fullscreenPane && (
              <button
                type="button"
                onClick={() => setFullscreenPane(null)}
                className="px-2 py-1 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-semibold hover:bg-amber-500/25 cursor-pointer"
              >
                {lang === 'id' ? 'Reset Layout' : 'Reset Layout'}
              </button>
            )}
          </div>

          <div className="font-mono text-[11px] tabular-nums">
            {errorCount === 0 ? (
              <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{lang === 'id' ? '0 error sintaks' : '0 syntax errors'}</span>
              </span>
            ) : (
              <span className="text-red-600 dark:text-red-400 inline-flex items-center gap-1 font-semibold">
                <AlertCircle className="w-3.5 h-3.5" />
                <span>
                  {errorCount} error · {warningCount} warn
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Find & Replace Bar */}
      {showFindBar && (
        <div className="p-3 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/50 dark:bg-[#131823] space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={findQuery}
                onChange={(e) => {
                  setFindQuery(e.target.value);
                  setActiveMatchIdx(0);
                }}
                placeholder={lang === 'id' ? 'Cari teks atau regex...' : 'Find text or regex...'}
                aria-label="Cari teks di kode"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="relative flex-1 min-w-[180px]">
              <Replace className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={replaceQuery}
                onChange={(e) => setReplaceQuery(e.target.value)}
                placeholder={lang === 'id' ? 'Ganti dengan...' : 'Replace with...'}
                aria-label="Ganti teks di kode"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="inline-flex items-center gap-1 font-mono">
              <button
                type="button"
                onClick={() => setCaseSensitive((v) => !v)}
                aria-pressed={caseSensitive}
                title="Match Case"
                className={`px-2 py-1 rounded border cursor-pointer ${
                  caseSensitive
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-slate-600 dark:text-slate-300'
                }`}
              >
                Aa
              </button>
              <button
                type="button"
                onClick={() => setWholeWord((v) => !v)}
                aria-pressed={wholeWord}
                title="Whole Word"
                className={`px-2 py-1 rounded border cursor-pointer ${
                  wholeWord
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-slate-600 dark:text-slate-300'
                }`}
              >
                ab
              </button>
              <button
                type="button"
                onClick={() => setUseRegex((v) => !v)}
                aria-pressed={useRegex}
                title="Regular Expression"
                className={`px-2 py-1 rounded border cursor-pointer ${
                  useRegex
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-slate-600 dark:text-slate-300'
                }`}
              >
                .*
              </button>
            </div>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSearchScope(searchScope === 'file' ? 'tree' : 'file')}
                className="px-2 py-1 rounded border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] font-mono text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {searchScope === 'file' ? 'File Aktif' : 'Semua File'}
              </button>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 px-1">
                {fileMatches.length > 0
                  ? `${Math.min(activeMatchIdx + 1, fileMatches.length)}/${fileMatches.length}`
                  : '0 hasil'}
              </span>
              <button
                type="button"
                disabled={fileMatches.length === 0}
                onClick={() => jumpToMatch(activeMatchIdx - 1)}
                className="px-2 py-1 rounded border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] disabled:opacity-40 cursor-pointer"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={fileMatches.length === 0}
                onClick={() => jumpToMatch(activeMatchIdx + 1)}
                className="px-2 py-1 rounded border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] disabled:opacity-40 cursor-pointer"
              >
                ↓
              </button>
              <button
                type="button"
                disabled={activeFile.readOnly || fileMatches.length === 0}
                onClick={handleReplaceOne}
                className="px-2.5 py-1 rounded bg-slate-900 dark:bg-[#232938] text-white font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Ganti
              </button>
              <button
                type="button"
                disabled={activeFile.readOnly || fileMatches.length === 0}
                onClick={handleReplaceAllInFile}
                className="px-2.5 py-1 rounded bg-blue-600 text-white font-semibold disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                Ganti Semua
              </button>
              {searchScope === 'tree' && treeMatches.length > 0 && (
                <button
                  type="button"
                  onClick={handleReplaceAllInTree}
                  className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold cursor-pointer whitespace-nowrap"
                >
                  Ganti Lintas Tree
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFindBar(false)}
                aria-label="Tutup Find & Replace"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {searchScope === 'tree' && findQuery && (
            <div className="pt-2 border-t border-blue-200/70 dark:border-blue-900/40 max-h-28 overflow-y-auto space-y-1 font-mono text-[11px]">
              {treeMatches.length === 0 ? (
                <div className="text-slate-500">Tidak ada kecocokan di seluruh File Tree.</div>
              ) : (
                treeMatches.map((tm) => (
                  <button
                    key={tm.path}
                    type="button"
                    onClick={() => setSelectedPath(tm.path)}
                    className="w-full text-left px-2 py-1 rounded hover:bg-blue-100/70 dark:hover:bg-blue-950/40 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="text-blue-700 dark:text-blue-300 truncate">{tm.path}</span>
                    <span className="text-slate-500 shrink-0 tabular-nums">
                      {tm.matches.length} cocok · L{tm.matches[0]?.line}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* 3-Pane IDE Layout: Explorer Tree + Editor + Sandbox Preview (Dynamic Show/Hide & Fullscreen) */}
      <div
        className={`grid grid-cols-1 xl:grid-cols-12 gap-4 ${isIdeFullscreen ? 'flex-1 min-h-0' : ''}`}
      >
        {/* Pane 1: Virtual File Tree Explorer */}
        {showTreePane && (
        <aside
          data-testid="code-pane-tree"
          className={`${treeColClass} rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col ${
            isIdeFullscreen || fullscreenPane === 'tree' ? 'min-h-[65vh]' : 'max-h-[600px]'
          }`}
        >
          <div className="px-3 py-2 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-1.5 bg-[#FAFAFA] dark:bg-[#0F1218]">
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 truncate">
              File Tree
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowNewFileInput((v) => !v)}
                title="Tambah berkas delta kustom"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-[#2A303E] text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
              >
                <FilePlus2 className="w-3 h-3" />
                <span>File</span>
              </button>
              <button
                type="button"
                onClick={() => handleTogglePaneFullscreen('tree')}
                aria-label={
                  fullscreenPane === 'tree'
                    ? 'Keluar layar penuh Explorer File Tree'
                    : 'Layar penuh Explorer File Tree'
                }
                title={
                  fullscreenPane === 'tree'
                    ? lang === 'id'
                      ? 'Keluar Fullscreen Tree'
                      : 'Exit Tree Fullscreen'
                    : lang === 'id'
                      ? 'Fullscreen File Tree'
                      : 'Fullscreen File Tree'
                }
                data-testid="code-pane-fullscreen-tree"
                className={`p-1 rounded border cursor-pointer transition-colors ${
                  fullscreenPane === 'tree'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:border-blue-500'
                }`}
              >
                {fullscreenPane === 'tree' ? (
                  <Minimize2 className="w-3 h-3" />
                ) : (
                  <Maximize2 className="w-3 h-3" />
                )}
              </button>
              <button
                type="button"
                disabled={!fullscreenPane && visiblePaneCount <= 1}
                onClick={() => handleTogglePaneVisibility('tree')}
                aria-label="Sembunyikan panel Explorer File Tree"
                title={lang === 'id' ? 'Sembunyikan File Tree' : 'Hide File Tree'}
                data-testid="code-pane-hide-tree"
                className="p-1 rounded border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:border-red-400 hover:text-red-500 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <EyeOff className="w-3 h-3" />
              </button>
            </div>
          </div>

          {showNewFileInput && (
            <form
              onSubmit={handleCreateCustomFile}
              className="p-2.5 border-b border-slate-200 dark:border-[#232732] bg-blue-50/40 dark:bg-[#131823] space-y-2"
            >
              <input
                type="text"
                value={newFilePath}
                onChange={(e) => setNewFilePath(e.target.value)}
                placeholder="src/components/widget.html"
                aria-label="Path berkas baru"
                className="w-full px-2 py-1 rounded border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] font-mono text-[11px] text-slate-900 dark:text-white"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowNewFileInput(false)}
                  className="px-2 py-0.5 rounded text-[11px] text-slate-500 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-2.5 py-0.5 rounded bg-blue-600 text-white text-[11px] font-semibold cursor-pointer"
                >
                  Buat
                </button>
              </div>
            </form>
          )}

          <div className="flex-1 overflow-y-auto p-2 space-y-1.5 font-mono text-xs">
            {filesByFolder.map(([folder, folderFiles]) => {
              const isCollapsed = Boolean(collapsedFolders[folder]);
              return (
                <div key={folder} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedFolders((prev) => ({
                        ...prev,
                        [folder]: !prev[folder],
                      }))
                    }
                    className="w-full flex items-center gap-1.5 px-1.5 py-1 rounded hover:bg-slate-100 dark:hover:bg-[#1A1F2B] text-slate-600 dark:text-slate-300 font-semibold text-[11px] cursor-pointer"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-3 h-3 shrink-0" />
                    ) : (
                      <ChevronDown className="w-3 h-3 shrink-0" />
                    )}
                    {isCollapsed ? (
                      <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    ) : (
                      <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    )}
                    <span className="truncate">{folder}</span>
                    <span className="ml-auto text-[10px] opacity-60 tabular-nums">
                      {folderFiles.length}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <div className="pl-3 space-y-0.5">
                      {folderFiles.map((file) => {
                        const isSelected = file.path === activeFile.path;
                        return (
                          <div
                            key={file.path}
                            className={`group flex items-center justify-between gap-1 px-2 py-1.5 rounded-md cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-blue-600 text-white'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1A1F2B]'
                            }`}
                            onClick={() => setSelectedPath(file.path)}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {file.origin === 'block_section' ? (
                                <Layers className="w-3.5 h-3.5 shrink-0 opacity-85" />
                              ) : file.readOnly ? (
                                <Lock className="w-3 h-3 shrink-0 opacity-75" />
                              ) : file.language === 'markdown' ? (
                                <FileText className="w-3.5 h-3.5 shrink-0 opacity-85" />
                              ) : (
                                <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                              )}
                              <span className="truncate text-[11px]">{file.name}</span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {file.isModified && (
                                <span
                                  className={`text-[10px] font-bold ${
                                    isSelected ? 'text-white' : 'text-amber-500'
                                  }`}
                                  title="Delta termodifikasi"
                                >
                                  M
                                </span>
                              )}
                              <span
                                className={`text-[10px] tabular-nums ${
                                  isSelected ? 'text-blue-100' : 'text-slate-400'
                                }`}
                              >
                                {formatBytesShort(file.byteSize)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadSingleFile(
                                    file,
                                    isSelected ? editorValue : file.content
                                  );
                                }}
                                aria-label={`Unduh berkas ${file.name}`}
                                title={lang === 'id' ? `Unduh ${file.name}` : `Download ${file.name}`}
                                data-testid="file-tree-download-btn"
                                className={`p-0.5 rounded cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'text-blue-100 hover:bg-white/20 hover:text-white'
                                    : 'text-slate-400 hover:bg-blue-500/15 hover:text-blue-500 opacity-75 group-hover:opacity-100'
                                }`}
                              >
                                <Download className="w-3 h-3" />
                              </button>
                              {file.origin === 'sparse_override' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteCustomFile(file.path);
                                  }}
                                  aria-label={`Hapus ${file.name}`}
                                  className="p-0.5 rounded hover:bg-red-500/20 text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
        )}

        {/* Pane 2: Active File Code Editor + Diagnostics */}
        {showCodePane && (
        <div
          data-testid="code-pane-code"
          className={`${codeColClass} rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col ${
            isIdeFullscreen || fullscreenPane === 'code' ? 'min-h-[65vh]' : ''
          }`}
        >
          <div className="px-3 py-2 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-2 bg-[#FAFAFA] dark:bg-[#0F1218]">
            <div className="flex items-center gap-2 min-w-0 font-mono text-xs">
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {activeFile.path}
              </span>
              {activeFile.origin === 'block_section' && (
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 shrink-0">
                  · Sinkron 2 Arah Blok
                </span>
              )}
              {activeFile.readOnly && (
                <span className="text-[10px] text-slate-500 shrink-0">· Read-Only</span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="font-mono text-[10px] text-slate-500 tabular-nums shrink-0">
                {activeFile.language.toUpperCase()} · {formatBytesShort(activeFile.byteSize)}
              </span>
              <button
                type="button"
                onClick={() => handleDownloadSingleFile(activeFile, editorValue)}
                aria-label={`Unduh file aktif ${activeFile.name}`}
                title={
                  lang === 'id'
                    ? `Unduh ${activeFile.name} (1-per-1)`
                    : `Download ${activeFile.name}`
                }
                data-testid="editor-download-active-file"
                className="p-1 rounded border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:border-blue-500 hover:text-blue-500 cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleTogglePaneFullscreen('code')}
                aria-label={
                  fullscreenPane === 'code'
                    ? 'Keluar layar penuh Editor Kode'
                    : 'Layar penuh Editor Kode'
                }
                title={
                  fullscreenPane === 'code'
                    ? lang === 'id'
                      ? 'Keluar Fullscreen Editor'
                      : 'Exit Code Fullscreen'
                    : lang === 'id'
                      ? 'Fullscreen Editor Kode'
                      : 'Fullscreen Code Editor'
                }
                data-testid="code-pane-fullscreen-code"
                className={`p-1 rounded border cursor-pointer transition-colors ${
                  fullscreenPane === 'code'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:border-blue-500'
                }`}
              >
                {fullscreenPane === 'code' ? (
                  <Minimize2 className="w-3 h-3" />
                ) : (
                  <Maximize2 className="w-3 h-3" />
                )}
              </button>
              <button
                type="button"
                disabled={!fullscreenPane && visiblePaneCount <= 1}
                onClick={() => handleTogglePaneVisibility('code')}
                aria-label="Sembunyikan panel Editor Kode"
                title={lang === 'id' ? 'Sembunyikan Editor Kode' : 'Hide Code Editor'}
                data-testid="code-pane-hide-code"
                className="p-1 rounded border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:border-red-400 hover:text-red-500 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <EyeOff className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex bg-[#0F1218] text-slate-100 font-mono text-xs min-h-[380px] flex-1">
            <div
              aria-hidden="true"
              className="select-none py-3 px-2.5 text-right text-slate-500 border-r border-slate-800 bg-[#0B0D11] leading-6 tabular-nums min-w-[40px]"
            >
              {Array.from({ length: Math.min(lineCount, 220) }).map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              ref={textareaRef}
              data-testid="code-studio-textarea"
              data-file-path={activeFile.path}
              aria-label={`Editor berkas ${activeFile.path}`}
              spellCheck={false}
              readOnly={activeFile.readOnly}
              value={editorValue}
              onChange={handleTextareaChange}
              onKeyDown={handleTextareaKeyDown}
              className="flex-1 p-3 bg-transparent text-slate-100 focus:outline-none leading-6 resize-y min-h-[380px] whitespace-pre overflow-x-auto read-only:opacity-70 read-only:cursor-not-allowed"
            />
          </div>

          {/* Live Syntax Diagnostics */}
          <div className="border-t border-slate-200 dark:border-[#232732] p-3 bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
              <span>
                {lang === 'id'
                  ? `Diagnostik Sintaks (${diagnostics.length})`
                  : `Syntax Diagnostics (${diagnostics.length})`}
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                HTML · CSS · JS · JSON-LD
              </span>
            </div>

            {diagnostics.length === 0 ? (
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                {lang === 'id'
                  ? 'Semua struktur kode & blok lolos verifikasi sintaks real-time.'
                  : 'All code files passed real-time syntax verification.'}
              </p>
            ) : (
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {diagnostics.map((d, idx) => (
                  <button
                    key={`${d.language}-${d.line}-${idx}`}
                    type="button"
                    onClick={() => {
                      const targetPath =
                        d.language === 'css'
                          ? 'src/styles/theme.css'
                          : d.language === 'js'
                            ? 'src/scripts/main.js'
                            : d.language === 'headMeta'
                              ? 'src/head/meta-jsonld.html'
                              : 'src/pages/index.html';
                      setSelectedPath(targetPath);
                    }}
                    className="w-full text-left p-2 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] hover:border-blue-500 flex items-start gap-2 cursor-pointer"
                  >
                    {renderSeverityIcon(d.severity)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-mono text-[10px]">
                        <span className="uppercase font-semibold text-slate-700 dark:text-slate-200">
                          {d.language}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          L{d.line}:C{d.column}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">
                        {d.message}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        )}

        {/* Pane 3: Live Sandboxed Preview + 3-Mode Instant Viewport Switcher + Inspect Element */}
        {showPreviewPane && (
        <div
          data-testid="code-pane-preview"
          className={`${previewColClass} rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col ${
            isIdeFullscreen || fullscreenPane === 'preview' ? 'min-h-[65vh]' : ''
          }`}
        >
          {/* Top Header Row: Title + Pane Fullscreen & Hide */}
          <div className="px-3 py-2 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-2 bg-[#FAFAFA] dark:bg-[#0F1218]">
            <div className="flex items-center gap-1.5 min-w-0">
              <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {lang === 'id' ? 'Pratinjau Sandbox' : 'Sandbox Preview'}
              </span>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                ({previewDeviceSpec.widthBadge})
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleTogglePaneFullscreen('preview')}
                aria-label={
                  fullscreenPane === 'preview'
                    ? 'Keluar layar penuh Pratinjau Sandbox'
                    : 'Layar penuh Pratinjau Sandbox'
                }
                title={
                  fullscreenPane === 'preview'
                    ? lang === 'id'
                      ? 'Keluar Fullscreen Pratinjau'
                      : 'Exit Preview Fullscreen'
                    : lang === 'id'
                      ? 'Fullscreen Pratinjau'
                      : 'Fullscreen Preview'
                }
                data-testid="code-pane-fullscreen-preview"
                className={`p-1 rounded border cursor-pointer transition-colors ${
                  fullscreenPane === 'preview'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:border-blue-500'
                }`}
              >
                {fullscreenPane === 'preview' ? (
                  <Minimize2 className="w-3 h-3" />
                ) : (
                  <Maximize2 className="w-3 h-3" />
                )}
              </button>

              <button
                type="button"
                disabled={!fullscreenPane && visiblePaneCount <= 1}
                onClick={() => handleTogglePaneVisibility('preview')}
                aria-label="Sembunyikan panel Pratinjau Sandbox"
                title={lang === 'id' ? 'Sembunyikan Pratinjau' : 'Hide Preview'}
                data-testid="code-pane-hide-preview"
                className="p-1 rounded border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300 hover:border-red-400 hover:text-red-500 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <EyeOff className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Dedicated Device Viewport Bar: Desktop / Tab / Mobile + Height + Run */}
          <div className="px-3 py-1.5 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#13161C]">
            <div
              role="group"
              aria-label={lang === 'id' ? 'Mode tampilan perangkat pratinjau' : 'Preview device viewport mode'}
              className="inline-flex items-center rounded-md border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] p-0.5"
            >
              {(
                [
                  { id: 'desktop', Icon: Monitor, label: 'Desktop' },
                  { id: 'tablet', Icon: Tablet, label: 'Tab' },
                  { id: 'mobile', Icon: Smartphone, label: 'Mobile' },
                ] as const
              ).map(({ id, Icon, label }) => {
                const active = previewDevice === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    aria-label={`Pratinjau ${label}`}
                    title={`Pratinjau ${label}`}
                    data-testid={`code-preview-device-${id}`}
                    onClick={() => setPreviewDevice(id)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <label className="text-[10px] font-mono text-slate-500 flex items-center gap-1">
                <span>H:</span>
                <input
                  type="number"
                  min={220}
                  max={800}
                  step={20}
                  value={sandboxHeightPx}
                  onChange={(e) =>
                    onUpdateCustomCode({
                      ...code,
                      sandboxHeightPx: Math.max(
                        220,
                        Math.min(800, Number(e.target.value) || 420)
                      ),
                    })
                  }
                  className="w-13 px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#0B0D11] text-[11px] text-slate-800 dark:text-slate-200 tabular-nums"
                />
              </label>

              <button
                type="button"
                onClick={() => setRunVersion((v) => v + 1)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-[#2A303E] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Run</span>
              </button>
            </div>
          </div>

          {inspectMode && (
            <div className="px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/30 border-b border-emerald-200 dark:border-emerald-900/50 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-center justify-between gap-2">
              <span>
                Mode Inspect aktif — arahkan &amp; klik elemen di pratinjau untuk melihat DOM &amp; CSS di DevTools.
              </span>
              <button
                type="button"
                onClick={() => setInspectMode(false)}
                className="font-semibold underline cursor-pointer shrink-0"
              >
                Matikan
              </button>
            </div>
          )}

          <div
            data-testid="code-preview-stage"
            data-preview-device={previewDevice}
            className="p-2.5 bg-slate-100/80 dark:bg-[#0B0D11] flex-1 overflow-x-auto flex justify-center items-start"
          >
            <div
              data-testid="code-preview-frame-shell"
              style={{
                width: previewDeviceSpec.widthCss,
                minWidth: previewDevice === 'desktop' ? '100%' : undefined,
              }}
              className={`shrink-0 ${
                previewDevice === 'desktop'
                  ? 'w-full'
                  : 'rounded-2xl border-2 border-slate-300 dark:border-[#2C3344] bg-slate-200/70 dark:bg-[#141822] p-1.5 shadow-md'
              }`}
            >
              {previewDevice !== 'desktop' && (
                <div className="flex items-center justify-between px-2 pb-1 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  <span>{previewDevice === 'tablet' ? 'Tablet Viewport' : 'Mobile Viewport'}</span>
                  <span className="tabular-nums">{previewDeviceSpec.widthBadge}</span>
                </div>
              )}
              <iframe
                ref={iframeRef}
                key={runVersion}
                title={`VZ Sandbox ${site.hostname}`}
                sandbox="allow-scripts"
                srcDoc={srcDoc}
                style={{ height: `${activeIframeHeight}px` }}
                className="w-full rounded-lg border border-slate-200 dark:border-[#232732] bg-white"
              />
            </div>
          </div>

          <div className="px-3 py-2 border-t border-slate-200 dark:border-[#232732] text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Pratinjau sinkron langsung dengan File Tree & blok aktif. Log runtime dan elemen ter-inspect mengalir ke DevTools di bawah.'
              : 'Preview mirrors your active File Tree & blocks. Console logs and inspected elements stream to the bottom DevTools.'}
          </div>
        </div>
        )}
      </div>

      {/* ZIP, Isolated Server Build & Diff/Rename Importer Modal */}
      {zipModalOpen && (
        <CodeStudioZipModal
          open={zipModalOpen}
          initialTab={zipModalInitialTab}
          site={site}
          allMedia={media}
          isDark={
            typeof document !== 'undefined'
              ? document.documentElement.classList.contains('dark')
              : true
          }
          getAuthHeaders={getAuthHeaders}
          onCreateCowSnapshot={onCreateCowSnapshot}
          onApplySite={(nextSite, statusMessage) => {
            setLocalDraft(null);
            commitSiteChange(nextSite, statusMessage);
            setRunVersion((v) => v + 1);
          }}
          initialIncomingFiles={pendingIncomingFiles}
          initialSourceLabel={pendingIncomingSource}
          onImportCommitted={() => {
            setPendingIncomingFiles(null);
            setPendingIncomingSource(null);
          }}
          onClose={() => {
            setZipModalOpen(false);
            setPendingIncomingFiles(null);
            setPendingIncomingSource(null);
          }}
        />
      )}

      {/* GitHub Sync Hub Modal (PAT + OAuth Popup, Personal & Orgs, Create Repo + Desc, Push & Auto-Detect Pull) */}
      {githubModalOpen && (
        <CodeStudioGitHubModal
          open={githubModalOpen}
          site={site}
          allMedia={media}
          isDark={
            typeof document !== 'undefined'
              ? document.documentElement.classList.contains('dark')
              : true
          }
          session={githubSession}
          onSessionChange={setGithubSession}
          getAuthHeaders={getAuthHeaders}
          onUpdateGitHubSync={handleUpdateGitHubSync}
          onPulledFilesReady={(files, meta) => {
            setGithubModalOpen(false);
            setPendingIncomingFiles(files);
            setPendingIncomingSource(meta.sourceLabel);
            setZipModalInitialTab('import');
            setZipModalOpen(true);
          }}
          onClose={() => setGithubModalOpen(false)}
        />
      )}
    </div>
  );
}
