'use client';

import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  Crosshair,
  ExternalLink,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import {
  estimateSitePayloadBytes,
  runSiteSelfAudit,
  validateAllCustomCode,
  type SiteAuditIssue,
} from '@/lib/codeValidator';
import { formatBytesCompact } from '@/lib/imageCompressor';
import { resolveSiteCodeEditMode } from '@/lib/siteVirtualFs';
import type {
  Language,
  SandboxInspectedElement,
  SiteMediaAsset,
  SiteProject,
} from '@/lib/types';
import type { SandboxConsoleEntry } from './CodeStudioPanel';

interface DevToolsDrawerProps {
  lang: Language;
  site: SiteProject;
  media: SiteMediaAsset[];
  consoleLogs: SandboxConsoleEntry[];
  inspectedElement?: SandboxInspectedElement | null;
  onClearConsole: () => void;
  onClearInspected?: () => void;
  onJumpToCodeFile?: (filePath: string) => void;
  onJumpToTab: (
    tab:
      | 'canvas'
      | 'templates'
      | 'seo'
      | 'code'
      | 'media'
      | 'posts'
      | 'products'
      | 'analytics'
      | 'ads'
      | 'settings'
  ) => void;
}

type DevToolsTab = 'console' | 'syntax' | 'audit' | 'inspector';

export function DevToolsDrawer({
  lang,
  site,
  media,
  consoleLogs,
  inspectedElement,
  onClearConsole,
  onClearInspected,
  onJumpToCodeFile,
  onJumpToTab,
}: DevToolsDrawerProps) {
  const [openState, setOpenState] = useState(false);
  const [activeTabState, setActiveTabState] = useState<DevToolsTab>('audit');
  const [ackInspectTs, setAckInspectTs] = useState<string>('');
  const [consoleLevelFilter, setConsoleLevelFilter] = useState<
    'all' | 'log' | 'warn' | 'error'
  >('all');

  // Auto-open DOM Inspector tab whenever user inspects a new element inside Sandbox (derived, no setState in effect)
  const inspectedTimestamp = inspectedElement?.timestamp ?? '';
  const hasUnreadInspect = Boolean(inspectedTimestamp && inspectedTimestamp !== ackInspectTs);
  const open = openState || hasUnreadInspect;
  const activeTab: DevToolsTab = hasUnreadInspect ? 'inspector' : activeTabState;

  const setOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(open) : next;
    if (inspectedTimestamp) setAckInspectTs(inspectedTimestamp);
    setOpenState(resolved);
  };

  const setActiveTab = (next: DevToolsTab) => {
    if (inspectedTimestamp) setAckInspectTs(inspectedTimestamp);
    setActiveTabState(next);
  };

  const { diagnostics, errorCount: syntaxErrors, warningCount: syntaxWarns } = useMemo(
    () => validateAllCustomCode(site.customCode),
    [site.customCode]
  );
  const auditItems = useMemo(() => runSiteSelfAudit(site, media), [site, media]);
  const payload = useMemo(() => estimateSitePayloadBytes(site, media), [site, media]);
  const codeEditMode = useMemo(() => resolveSiteCodeEditMode(site), [site]);

  const filteredConsoleLogs = useMemo(
    () =>
      consoleLevelFilter === 'all'
        ? consoleLogs
        : consoleLogs.filter((l) =>
            consoleLevelFilter === 'log'
              ? l.level === 'log' || l.level === 'info'
              : l.level === consoleLevelFilter
          ),
    [consoleLogs, consoleLevelFilter]
  );

  const consoleErrors = consoleLogs.filter((l) => l.level === 'error').length;
  const auditErrors = auditItems.filter((a) => a.severity === 'error').length;
  const auditWarns = auditItems.filter((a) => a.severity === 'warning').length;
  const auditScore = Math.max(0, 100 - auditErrors * 25 - auditWarns * 10);

  const mapAuditTargetToTab = (target: SiteAuditIssue['targetTab']) => target;

  return (
    <div className="border-t border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] shrink-0">
      {/* Compact Always-Visible DevTools Bar */}
      <div className="px-3 sm:px-4 py-1.5 flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0F1218] overflow-x-auto">
        <div className="flex items-center gap-2.5 sm:gap-3 text-[11px] font-mono whitespace-nowrap shrink-0">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Terminal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span className="sm:hidden">DevTools</span>
            <span className="hidden sm:inline">DevTools &amp; Self-Debug</span>
            {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>

          <span className="text-slate-300 dark:text-slate-700">|</span>

          <button
            type="button"
            onClick={() => {
              setActiveTab('console');
              setOpen(true);
            }}
            className={`cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
              consoleErrors > 0
                ? 'text-red-600 dark:text-red-400 font-semibold'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span className="sm:hidden">Log ({consoleLogs.length})</span>
            <span className="hidden sm:inline">Console ({consoleLogs.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('syntax');
              setOpen(true);
            }}
            className={`cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
              syntaxErrors > 0
                ? 'text-red-600 dark:text-red-400 font-semibold'
                : syntaxWarns > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            <span className="sm:hidden">
              {syntaxErrors}E/{syntaxWarns}W
            </span>
            <span className="hidden sm:inline">
              Syntax ({syntaxErrors}E / {syntaxWarns}W)
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('audit');
              setOpen(true);
            }}
            className="text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer tabular-nums whitespace-nowrap shrink-0"
          >
            <span className="sm:hidden">Audit {auditScore}%</span>
            <span className="hidden sm:inline">Self-Audit {auditScore}%</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('inspector');
              setOpen(true);
            }}
            className={`cursor-pointer tabular-nums whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
              inspectedElement
                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Crosshair className="w-3 h-3" />
            <span>
              {inspectedElement
                ? `<${inspectedElement.tagName}> ${inspectedElement.width}×${inspectedElement.height}`
                : `Inspect · ${formatBytesCompact(payload.totalBytes)}`}
            </span>
          </button>
        </div>

        <div className="text-[10px] font-mono text-slate-400 hidden md:block shrink-0">
          {site.service.toUpperCase()} · {codeEditMode} · {site.hostname}
        </div>
      </div>

      {/* Expandable DevTools Drawer Body */}
      {open && (
        <div className="border-t border-slate-200 dark:border-[#232732] h-[270px] flex flex-col">
          {/* Drawer Tab Bar */}
          <div className="px-4 py-1.5 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-2 bg-white dark:bg-[#13161C] overflow-x-auto">
            <div className="inline-flex items-center gap-1 shrink-0">
              {(
                [
                  ['console', Terminal, `Console (${consoleLogs.length})`],
                  ['syntax', Code2, `Syntax (${diagnostics.length})`],
                  ['audit', Activity, `Self-Audit (${auditScore}%)`],
                  ['inspector', Cpu, 'Inspect & Payload'],
                ] as const
              ).map(([tabId, Icon, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    activeTab === tabId
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {activeTab === 'console' && (
              <div className="inline-flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
                {(['all', 'log', 'warn', 'error'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setConsoleLevelFilter(lvl)}
                    className={`px-2 py-0.5 rounded border cursor-pointer ${
                      consoleLevelFilter === lvl
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lvl.toUpperCase()}
                  </button>
                ))}
                {consoleLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearConsole}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-slate-500 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>{lang === 'id' ? 'Bersihkan' : 'Clear'}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Drawer Content */}
          <div className="flex-1 overflow-y-auto p-3.5 bg-[#FAFAFA] dark:bg-[#0B0D11]">
            {activeTab === 'console' && (
              <div className="space-y-1.5 font-mono text-xs">
                {filteredConsoleLogs.length === 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">
                    {lang === 'id'
                      ? 'Belum ada output runtime pada filter ini. Jalankan kode di tab "Kode & Sandbox" untuk memantau console.log, warn, dan error secara langsung.'
                      : 'No runtime console logs matching this filter yet.'}
                  </p>
                ) : (
                  filteredConsoleLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className={`px-2.5 py-1.5 rounded border flex items-start justify-between gap-2 ${
                        entry.level === 'error'
                          ? 'border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                          : entry.level === 'warn'
                            ? 'border-amber-300 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                            : 'border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div className="min-w-0 break-words">
                        <span className="uppercase font-bold mr-2">[{entry.level}]</span>
                        <span>{entry.message}</span>
                      </div>
                      <span className="text-[10px] opacity-60 shrink-0 tabular-nums">
                        {entry.timestamp.slice(11, 19)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'syntax' && (
              <div className="space-y-1.5">
                {diagnostics.length === 0 ? (
                  <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {lang === 'id'
                        ? 'Tidak ada error sintaks pada HTML, CSS, JavaScript, maupun Head/Meta JSON-LD.'
                        : 'Zero syntax errors across HTML, CSS, JavaScript, and Head/Meta JSON-LD.'}
                    </span>
                  </div>
                ) : (
                  diagnostics.map((d, idx) => (
                    <div
                      key={`${d.language}-${idx}`}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] flex items-center gap-2">
                          <span
                            className={`uppercase font-bold ${
                              d.severity === 'error'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {d.language} · L{d.line}:C{d.column}
                          </span>
                          <span className="text-slate-400">{d.code}</span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                          {d.message}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onJumpToTab('code')}
                        className="px-2.5 py-1 rounded-md bg-blue-600 text-white text-[11px] font-medium shrink-0 cursor-pointer"
                      >
                        {lang === 'id' ? 'Perbaiki' : 'Fix'}
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'audit' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {auditItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex items-start justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {item.id === 'audit_all_clear' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : item.severity === 'error' ? (
                        <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {item.title}
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                          {item.detail}
                        </p>
                      </div>
                    </div>
                    {item.id !== 'audit_all_clear' && (
                      <button
                        type="button"
                        onClick={() => onJumpToTab(mapAuditTargetToTab(item.targetTab))}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-[#2A303E] text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 shrink-0 cursor-pointer"
                      >
                        {lang === 'id' ? 'Buka' : 'Open'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'inspector' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
                {/* Sandboxed Inspect Element Result */}
                <div className="lg:col-span-6 p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Sandboxed Inspect Element</span>
                    </div>
                    {inspectedElement && (
                      <div className="flex items-center gap-1.5">
                        {onJumpToCodeFile && (
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToTab('code');
                              onJumpToCodeFile('src/pages/index.html');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Buka Kode</span>
                          </button>
                        )}
                        {onClearInspected && (
                          <button
                            type="button"
                            onClick={onClearInspected}
                            aria-label="Hapus pilihan inspect"
                            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {inspectedElement ? (
                    <div className="space-y-2 font-mono text-[11px]">
                      <div className="text-blue-700 dark:text-blue-300 font-semibold break-all">
                        {inspectedElement.selector}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-400 tabular-nums">
                        <span>
                          Dimensi: {inspectedElement.width}×{inspectedElement.height}px
                        </span>
                        <span>·</span>
                        <span>display: {inspectedElement.computedStyles.display}</span>
                        {inspectedElement.blockId && (
                          <>
                            <span>·</span>
                            <span className="text-emerald-600 dark:text-emerald-400">
                              block: {inspectedElement.blockId}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10px] text-slate-600 dark:text-slate-400 p-2 rounded bg-[#FAFAFA] dark:bg-[#0B0D11] border border-slate-200/80 dark:border-[#232732]">
                        <div>color: {inspectedElement.computedStyles.color}</div>
                        <div>bg: {inspectedElement.computedStyles.backgroundColor}</div>
                        <div>font-size: {inspectedElement.computedStyles.fontSize}</div>
                        <div>padding: {inspectedElement.computedStyles.padding}</div>
                      </div>
                      {inspectedElement.outerHtmlPreview && (
                        <pre className="p-2 rounded bg-[#0B0D11] text-slate-200 text-[10px] overflow-x-auto max-h-16">
                          {inspectedElement.outerHtmlPreview}
                        </pre>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Aktifkan tombol <strong>Inspect Element</strong> di tab Kode &amp; Sandbox lalu
                      klik elemen mana pun di pratinjau untuk memeriksa selector DOM, ukuran box,
                      blok sumber, dan computed CSS secara aman di dalam sandbox.
                    </p>
                  )}
                </div>

                {/* Payload Budget */}
                <div className="lg:col-span-3 p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'id' ? 'Anggaran Ukuran Halaman' : 'Page Payload Breakdown'}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 space-y-1 tabular-nums">
                    <div>Blocks &amp; Konten: {formatBytesCompact(payload.htmlBytes)}</div>
                    <div>Kode Kustom: {formatBytesCompact(payload.codeBytes)}</div>
                    <div>Media Terhubung: {formatBytesCompact(payload.mediaBytes)}</div>
                    <div className="pt-1 border-t border-slate-200 dark:border-[#232732] font-semibold text-slate-900 dark:text-white">
                      Total Estimasi: {formatBytesCompact(payload.totalBytes)}
                    </div>
                  </div>
                </div>

                {/* Active Block Tree & Isolation */}
                <div className="lg:col-span-3 p-3 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-1.5">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'id'
                      ? `Pohon Blok (${site.blocks.length}) · ${codeEditMode}`
                      : `Block Tree (${site.blocks.length})`}
                  </div>
                  <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 space-y-1 max-h-32 overflow-y-auto">
                    {site.blocks.length === 0 ? (
                      <div className="opacity-70">0 blok (Pure Code / 0-Block DIY)</div>
                    ) : (
                      site.blocks.map((b, i) => (
                        <div key={b.id} className="truncate">
                          {String(i + 1).padStart(2, '0')} · [{b.visible ? 'ON' : 'OFF'}] {b.type}:{' '}
                          {b.heading}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
