'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Info,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  buildSandboxedCodeSrcDoc,
  validateAllCustomCode,
  type CodeDiagnostic,
} from '@/lib/codeValidator';
import { DEFAULT_ADVANCED_DESIGN, DEFAULT_CUSTOM_CODE } from '@/lib/templates';
import type {
  AdvancedDesignConfig,
  CustomCodeConfig,
  Language,
  SiteProject,
} from '@/lib/types';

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
  initialTab?: 'html' | 'css' | 'js' | 'headMeta';
  onUpdateCustomCode: (nextCode: CustomCodeConfig) => void;
  onUpdateAdvancedDesign?: (nextDesign: AdvancedDesignConfig) => void;
  onSaveNow: () => void;
  onSandboxLog?: (entry: SandboxConsoleEntry) => void;
}

const STARTER_SNIPPETS: Array<{
  id: string;
  labelId: string;
  labelEn: string;
  patch: Partial<CustomCodeConfig>;
}> = [
  {
    id: 'pure_diy_page',
    labelId: 'Kerangka Halaman Penuh DIY',
    labelEn: 'Full-Page DIY Skeleton',
    patch: {
      enabled: true,
      fullPageMode: true,
      html: `<main class="page">\n  <header class="top">\n    <strong>Situs DIY Saya</strong>\n    <nav><a href="#tentang">Tentang</a> <a href="#kontak">Kontak</a></nav>\n  </header>\n  <section class="hero">\n    <h1>Dibangun 100% dari Nol</h1>\n    <p>Tanpa template bawaan — bebas atur struktur HTML, gaya CSS, dan interaksi JavaScript sendiri.</p>\n    <button id="diy-cta" type="button">Tes Interaksi JS</button>\n  </section>\n</main>`,
      css: `body {\n  margin: 0;\n  background: #fafafa;\n  color: #0f172a;\n  font-family: system-ui, -apple-system, sans-serif;\n}\n.page {\n  max-width: 960px;\n  margin: 0 auto;\n  padding: 32px 20px;\n}\n.top {\n  display: flex;\n  justify-content: space-between;\n  align-items: center;\n  padding-bottom: 16px;\n  border-bottom: 1px solid #e2e8f0;\n}\n.top a {\n  color: #475569;\n  text-decoration: none;\n  margin-left: 16px;\n  font-size: 14px;\n}\n.hero {\n  padding: 64px 0;\n}\n.hero h1 {\n  font-size: clamp(2rem, 5vw, 3rem);\n  margin: 0 0 12px;\n}\n#diy-cta {\n  margin-top: 16px;\n  padding: 10px 18px;\n  border: 0;\n  border-radius: 8px;\n  background: #0f172a;\n  color: #fff;\n  font-weight: 600;\n  cursor: pointer;\n}`,
      js: `const btn = document.getElementById('diy-cta');\nif (btn) {\n  let clicks = 0;\n  btn.addEventListener('click', () => {\n    clicks += 1;\n    btn.textContent = 'Aktif · Diklik ' + clicks + 'x';\n  });\n}`,
    },
  },
  {
    id: 'announcement',
    labelId: 'Widget Hitung Mundur Promo',
    labelEn: 'Promo Countdown Widget',
    patch: {
      enabled: true,
      html: `<section class="vz-widget">\n  <span class="vz-kicker">Rilis Khusus</span>\n  <h3 id="vz-title">Penawaran Akhir Pekan Aktif</h3>\n  <p id="vz-timer">Memuat penghitung waktu...</p>\n  <button id="vz-btn" type="button">Cek Kode Promo</button>\n</section>`,
      css: `.vz-widget {\n  padding: 20px;\n  border: 1px solid #cbd5e1;\n  border-radius: 12px;\n  background: #ffffff;\n  font-family: system-ui, sans-serif;\n}\n.vz-kicker {\n  font-size: 11px;\n  font-family: monospace;\n  color: #2563eb;\n  text-transform: uppercase;\n}\n#vz-btn {\n  margin-top: 10px;\n  padding: 8px 14px;\n  border: 0;\n  border-radius: 8px;\n  background: #2563eb;\n  color: #fff;\n  cursor: pointer;\n}`,
      js: `const timerEl = document.getElementById('vz-timer');\nconst btnEl = document.getElementById('vz-btn');\nlet seconds = 3600;\nfunction renderTime() {\n  const m = Math.floor(seconds / 60);\n  const s = seconds % 60;\n  if (timerEl) timerEl.textContent = 'Sisa waktu sesi: ' + m + 'm ' + s + 'd';\n}\nrenderTime();\nconsole.info('VZ Sandbox widget aktif');\nif (btnEl) {\n  btnEl.addEventListener('click', () => {\n    console.log('Tombol promo diklik di sandbox terisolasi');\n    btnEl.textContent = 'Kode: VZHEMAT20';\n  });\n}`,
    },
  },
  {
    id: 'jsonld',
    labelId: 'Schema.org JSON-LD + Meta',
    labelEn: 'Schema.org JSON-LD + Meta',
    patch: {
      headMeta: `<meta name="robots" content="index,follow" />\n<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "VZ Studio Tenant",\n  "url": "https://vz.gay"\n}\n</script>`,
    },
  },
];

export function CodeStudioPanel({
  lang,
  site,
  initialTab = 'html',
  onUpdateCustomCode,
  onUpdateAdvancedDesign,
  onSaveNow,
  onSandboxLog,
}: CodeStudioPanelProps) {
  const [activeTab, setActiveTab] = useState<'html' | 'css' | 'js' | 'headMeta'>(initialTab);
  const [runVersion, setRunVersion] = useState(1);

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

  const channelId = useMemo(() => `vz_sb_${site.id}_${runVersion}`, [site.id, runVersion]);

  const { diagnostics, errorCount, warningCount } = useMemo(
    () => validateAllCustomCode(code),
    [code]
  );

  const activeValue = code[activeTab];
  const lineCount = Math.max(12, activeValue.split('\n').length + 1);
  const sandboxHeightPx = code.sandboxHeightPx ?? 320;

  const srcDoc = useMemo(
    () =>
      buildSandboxedCodeSrcDoc({
        html: code.html,
        css: code.css,
        js: code.js,
        channelId,
        surfaceMode: site.theme.surfaceMode,
        accentHex: site.theme.accentHex,
      }),
    [code.html, code.css, code.js, channelId, site.theme.surfaceMode, site.theme.accentHex]
  );

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        channelId?: string;
        level?: 'log' | 'info' | 'warn' | 'error';
        message?: string;
      } | null;
      if (
        !payload ||
        payload.type !== 'vz_sandbox_console' ||
        payload.channelId !== channelId
      ) {
        return;
      }
      onSandboxLog?.({
        id: `sblog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        level: payload.level ?? 'log',
        message: String(payload.message ?? '').slice(0, 500),
        timestamp: new Date().toISOString(),
        source: 'sandbox',
      });
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [channelId, onSandboxLog]);

  const updateField = (patch: Partial<CustomCodeConfig>) => {
    onUpdateCustomCode({ ...code, ...patch });
  };

  const renderSeverityIcon = (sev: CodeDiagnostic['severity']) => {
    if (sev === 'error') return <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />;
    if (sev === 'warning') return <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />;
    return <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" />;
  };

  return (
    <div className="max-w-6xl mx-auto space-y-5">
      {/* Header & Security Notice */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Code2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>
              {lang === 'id'
                ? `Editor Kode Lanjutan & Sandbox Terisolasi (${site.hostname})`
                : `Advanced Code Studio & Isolated Sandbox (${site.hostname})`}
            </span>
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            {lang === 'id'
              ? 'Tulis HTML, CSS, JavaScript, dan Head/Meta JSON-LD secara langsung dengan verifikasi sintaks real-time. Eksekusi selalu berjalan di iframe sandbox terisolasi tanpa akses cookie/sesi.'
              : 'Write HTML, CSS, JavaScript, and Head/Meta JSON-LD with live syntax verification. Execution runs strictly inside an isolated sandbox iframe without session/cookie access.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            role="switch"
            aria-checked={code.enabled}
            onClick={() => updateField({ enabled: !code.enabled })}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border whitespace-nowrap shrink-0 ${
              code.enabled
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
            }`}
          >
            {code.enabled
              ? lang === 'id'
                ? 'Kode Aktif di Situs'
                : 'Custom Code Active'
              : lang === 'id'
                ? 'Aktifkan di Halaman Situs'
                : 'Enable on Live Site'}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={Boolean(code.fullPageMode)}
            onClick={() =>
              updateField({
                enabled: !code.fullPageMode ? true : code.enabled,
                fullPageMode: !code.fullPageMode,
              })
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border whitespace-nowrap shrink-0 ${
              code.fullPageMode
                ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                : 'border-slate-300 dark:border-[#2A303E] text-slate-700 dark:text-slate-300'
            }`}
          >
            {code.fullPageMode
              ? lang === 'id'
                ? 'Mode Halaman Penuh DIY: Aktif'
                : 'Full-Page DIY: On'
              : lang === 'id'
                ? 'Jadikan Halaman Penuh (Pure DIY)'
                : 'Use Full-Page DIY Mode'}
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

      {/* Pure DIY Chrome Quick Toggles when Full-Page DIY is active */}
      {code.fullPageMode && onUpdateAdvancedDesign && (
        <div className="p-3 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900/50 flex flex-wrap items-center justify-between gap-3 text-xs">
          <p className="text-slate-700 dark:text-slate-200">
            {lang === 'id'
              ? 'Mode Pure HTML/CSS/JS DIY aktif — kode Anda mengisi seluruh halaman publik tanpa bergantung pada blok template.'
              : 'Pure HTML/CSS/JS DIY mode active — your code fills the entire live page independently of template blocks.'}
          </p>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={advDesign.showSiteHeader !== false}
                onChange={(e) =>
                  onUpdateAdvancedDesign({
                    ...advDesign,
                    showSiteHeader: e.target.checked,
                  })
                }
                className="rounded border-slate-300"
              />
              <span>{lang === 'id' ? 'Header Bawaan' : 'Default Header'}</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={advDesign.showSiteFooter !== false}
                onChange={(e) =>
                  onUpdateAdvancedDesign({
                    ...advDesign,
                    showSiteFooter: e.target.checked,
                  })
                }
                className="rounded border-slate-300"
              />
              <span>{lang === 'id' ? 'Footer Bawaan' : 'Default Footer'}</span>
            </label>
          </div>
        </div>
      )}

      {/* Quick Starter Snippets */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{lang === 'id' ? 'Snippet Siap Pakai:' : 'Starter Snippets:'}</span>
          </span>
          {STARTER_SNIPPETS.map((sn) => (
            <button
              key={sn.id}
              type="button"
              onClick={() => {
                updateField(sn.patch);
                setRunVersion((v) => v + 1);
              }}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
            >
              {lang === 'id' ? sn.labelId : sn.labelEn}
            </button>
          ))}
        </div>

        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>sandbox=&quot;allow-scripts&quot; (no same-origin)</span>
        </div>
      </div>

      {/* Main Split: Code Editor + Diagnostics & Sandboxed Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 7 cols: Multi-tab line-numbered editor */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-[#232732] flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1">
              {(
                [
                  ['html', 'HTML'],
                  ['css', 'CSS'],
                  ['js', 'JavaScript'],
                  ['headMeta', 'Head / Meta & JSON-LD'],
                ] as const
              ).map(([tabId, tabLabel]) => {
                const tabErrors = diagnostics.filter(
                  (d) => d.language === tabId && d.severity === 'error'
                ).length;
                return (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setActiveTab(tabId)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-medium cursor-pointer transition-colors ${
                      activeTab === tabId
                        ? 'bg-slate-900 dark:bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2330]'
                    }`}
                  >
                    {tabLabel}
                    {tabErrors > 0 ? ` (${tabErrors})` : ''}
                  </button>
                );
              })}
            </div>

            <div className="font-mono text-[11px] tabular-nums">
              {errorCount === 0 ? (
                <span className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {lang === 'id' ? '0 error sintaks' : '0 syntax errors'}
                </span>
              ) : (
                <span className="text-red-600 dark:text-red-400 inline-flex items-center gap-1 font-semibold">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {errorCount} error · {warningCount} warn
                </span>
              )}
            </div>
          </div>

          {/* Line-Numbered Monospace Editor */}
          <div className="flex bg-[#0F1218] text-slate-100 font-mono text-xs min-h-[340px]">
            <div
              aria-hidden="true"
              className="select-none py-3 px-2.5 text-right text-slate-500 border-r border-slate-800 bg-[#0B0D11] leading-6 tabular-nums min-w-[40px]"
            >
              {Array.from({ length: lineCount }).map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>
            <textarea
              aria-label={`Editor ${activeTab}`}
              spellCheck={false}
              value={activeValue}
              onChange={(e) => updateField({ [activeTab]: e.target.value })}
              placeholder={
                activeTab === 'html'
                  ? '<section class="card">\n  <h2>Komponen HTML Kustom</h2>\n</section>'
                  : activeTab === 'css'
                    ? '.card {\n  padding: 16px;\n  border-radius: 12px;\n}'
                    : activeTab === 'js'
                      ? "console.log('Halo dari VZ Sandbox');"
                      : '<meta name="author" content="Tim Anda" />'
              }
              className="flex-1 p-3 bg-transparent text-slate-100 focus:outline-none leading-6 resize-y min-h-[340px] whitespace-pre overflow-x-auto"
            />
          </div>

          {/* Live Syntax Diagnostics Panel */}
          <div className="border-t border-slate-200 dark:border-[#232732] p-3 bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
              <span>
                {lang === 'id'
                  ? `Verifikasi Sintaks Lanjutan (${diagnostics.length} temuan)`
                  : `Live Syntax Verification (${diagnostics.length} findings)`}
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                HTML · CSS · JS · JSON-LD
              </span>
            </div>

            {diagnostics.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                {lang === 'id'
                  ? 'Semua struktur tag HTML, kurung CSS, sintaks JavaScript, dan tag Meta/JSON-LD lolos verifikasi.'
                  : 'All HTML tags, CSS braces, JavaScript syntax, and Meta/JSON-LD blocks passed verification.'}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {diagnostics.map((d, idx) => (
                  <button
                    key={`${d.language}-${d.line}-${idx}`}
                    type="button"
                    onClick={() => setActiveTab(d.language)}
                    className="w-full text-left p-2 rounded-lg border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] hover:border-blue-500 flex items-start gap-2 cursor-pointer"
                  >
                    {renderSeverityIcon(d.severity)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="uppercase font-semibold text-slate-700 dark:text-slate-200">
                          {d.language}
                        </span>
                        <span className="text-slate-500 tabular-nums">
                          L{d.line}:C{d.column}
                        </span>
                        <span className="text-slate-400">{d.code}</span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                        {d.message}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 5 cols: Sandboxed Live Runner */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] overflow-hidden flex flex-col">
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-[#232732] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                {lang === 'id' ? 'Pratinjau Sandbox Terisolasi' : 'Isolated Sandbox Preview'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                <span>H:</span>
                <input
                  type="number"
                  min={140}
                  max={800}
                  step={20}
                  value={sandboxHeightPx}
                  onChange={(e) =>
                    updateField({
                      sandboxHeightPx: Math.max(
                        140,
                        Math.min(800, Number(e.target.value) || 320)
                      ),
                    })
                  }
                  className="w-16 px-1.5 py-0.5 rounded border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs text-slate-800 dark:text-slate-200 tabular-nums"
                />
                <span>px</span>
              </label>
              <button
                type="button"
                onClick={() => setRunVersion((v) => v + 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-[#2A303E] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{lang === 'id' ? 'Jalankan' : 'Run'}</span>
              </button>
            </div>
          </div>

          <div className="p-3 bg-[#FAFAFA] dark:bg-[#0B0D11] flex-1">
            {code.html.trim() || code.js.trim() || code.css.trim() ? (
              <iframe
                key={runVersion}
                title={`VZ Sandbox ${site.hostname}`}
                sandbox="allow-scripts"
                srcDoc={srcDoc}
                style={{ height: `${sandboxHeightPx}px` }}
                className="w-full rounded-lg border border-slate-200 dark:border-[#232732] bg-white"
              />
            ) : (
              <div className="h-[260px] rounded-lg border border-dashed border-slate-300 dark:border-[#2A303E] flex flex-col items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                <Code2 className="w-6 h-6 mb-2 opacity-60" />
                <p>
                  {lang === 'id'
                    ? 'Tulis kode HTML/CSS/JS di sebelah kiri atau klik salah satu Snippet Siap Pakai untuk melihat hasil eksekusi di iframe sandbox terisolasi.'
                    : 'Write HTML/CSS/JS on the left or pick a starter snippet to run inside the isolated sandbox iframe.'}
                </p>
              </div>
            )}
          </div>

          <div className="px-3.5 py-2.5 border-t border-slate-200 dark:border-[#232732] text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'id'
              ? 'Semua output console.log, console.warn, console.error, dan uncaught error otomatis masuk ke panel DevTools Box di bawah.'
              : 'All console.log, console.warn, console.error, and runtime errors stream directly to the bottom DevTools Box.'}
          </div>
        </div>
      </div>
    </div>
  );
}
