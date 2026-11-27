'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bold,
  CheckCircle2,
  Code2,
  Columns2,
  Eye,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Strikethrough,
  Table2,
  X,
} from 'lucide-react';
import { validateHtmlSyntax } from '@/lib/codeValidator';
import { sanitizeMediaImageUrl } from '@/lib/domainRules';
import type { Language, SiteMediaAsset } from '@/lib/types';

export type TextEditorMode = 'visual' | 'source' | 'split';

interface MultiModeTextEditorProps {
  lang: Language;
  value: string;
  onChange: (nextValue: string) => void;
  placeholder?: string;
  minRows?: number;
  mediaAssets?: SiteMediaAsset[];
  label?: string;
  id?: string;
}

function renderSafeMarkdownPreview(text: string) {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];

  const flushCode = (key: string) => {
    if (codeLines.length === 0) return;
    elements.push(
      <pre
        key={key}
        className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto"
      >
        <code>{codeLines.join('\n')}</code>
      </pre>
    );
    codeLines = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        flushCode(`code_${idx}`);
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      return;
    }
    if (inCodeBlock) {
      codeLines.push(rawLine);
      return;
    }
    if (!trimmed) return;

    if (trimmed.startsWith('### ')) {
      elements.push(
        <h4 key={idx} className="font-display text-sm font-semibold text-slate-900 dark:text-white pt-1">
          {trimmed.slice(4)}
        </h4>
      );
      return;
    }
    if (trimmed.startsWith('## ')) {
      elements.push(
        <h3 key={idx} className="font-display text-base font-bold text-slate-900 dark:text-white pt-2">
          {trimmed.slice(3)}
        </h3>
      );
      return;
    }
    if (trimmed.startsWith('> ')) {
      elements.push(
        <blockquote
          key={idx}
          className="pl-3 border-l-2 border-blue-600 text-xs italic text-slate-600 dark:text-slate-300"
        >
          {trimmed.slice(2)}
        </blockquote>
      );
      return;
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      elements.push(
        <div key={idx} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 pl-1">
          <span aria-hidden="true">•</span>
          <span>{trimmed.slice(2)}</span>
        </div>
      );
      return;
    }
    if (/^\d+\.\s+/.test(trimmed)) {
      const m = trimmed.match(/^(\d+\.)\s+(.*)$/);
      if (m) {
        elements.push(
          <div key={idx} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 pl-1">
            <span className="font-mono text-[11px] opacity-70">{m[1]}</span>
            <span>{m[2]}</span>
          </div>
        );
        return;
      }
    }
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      if (cells.every((c) => /^-+$/.test(c))) return;
      elements.push(
        <div
          key={idx}
          className="grid gap-2 px-2 py-1 border-b border-slate-200 dark:border-[#232732] text-xs font-mono"
          style={{ gridTemplateColumns: `repeat(${Math.max(1, cells.length)}, minmax(0, 1fr))` }}
        >
          {cells.map((cell, ci) => (
            <span key={ci} className="truncate">
              {cell}
            </span>
          ))}
        </div>
      );
      return;
    }

    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      const safeUrl = sanitizeMediaImageUrl(imgMatch[2]);
      if (safeUrl) {
        elements.push(
          <div key={idx} className="rounded-lg overflow-hidden border border-slate-200 dark:border-[#232732]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={safeUrl}
              alt={imgMatch[1] || 'Media'}
              referrerPolicy="no-referrer"
              className="w-full max-h-48 object-cover"
            />
          </div>
        );
        return;
      }
    }

    elements.push(
      <p key={idx} className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
        {trimmed}
      </p>
    );
  });

  if (inCodeBlock) {
    flushCode('code_end');
  }

  return elements.length > 0 ? (
    <div className="space-y-2">{elements}</div>
  ) : (
    <p className="text-xs text-slate-400 italic">Pratinjau konten akan muncul di sini...</p>
  );
}

export function MultiModeTextEditor({
  lang,
  value,
  onChange,
  placeholder,
  minRows = 8,
  mediaAssets = [],
  label,
  id,
}: MultiModeTextEditorProps) {
  const [mode, setMode] = useState<TextEditorMode>('visual');
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const stats = useMemo(() => {
    const trimmed = value.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    const chars = value.length;
    const readMin = Math.max(1, Math.round(words / 180));
    const hasHtml = /<[a-zA-Z][^>]*>/.test(value);
    const htmlDiagnostics = hasHtml ? validateHtmlSyntax(value) : [];
    const errorCount = htmlDiagnostics.filter((d) => d.severity === 'error').length;
    return { words, chars, readMin, hasHtml, htmlDiagnostics, errorCount };
  }, [value]);

  const insertAroundSelection = (before: string, after = '', fallbackText = '') => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${fallbackText}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorPos = start + before.length + selected.length + after.length;
      el.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const toolbarSpecs = [
    { label: 'H2', Icon: Heading2, before: '\n## ', after: '\n', fallback: 'Subjudul Bagian' },
    { label: 'H3', Icon: Heading3, before: '\n### ', after: '\n', fallback: 'Judul Poin' },
    { label: 'Bold', Icon: Bold, before: '**', after: '**', fallback: 'teks tebal' },
    { label: 'Italic', Icon: Italic, before: '*', after: '*', fallback: 'teks miring' },
    { label: 'Strike', Icon: Strikethrough, before: '~~', after: '~~', fallback: 'coret' },
    {
      label: 'Quote',
      Icon: Quote,
      before: '\n> ',
      after: '\n',
      fallback: 'Kutipan penting atau catatan editorial.',
    },
    {
      label: 'Bullet List',
      Icon: List,
      before: '\n- ',
      after: '\n- Poin kedua\n',
      fallback: 'Poin pertama',
    },
    {
      label: 'Numbered List',
      Icon: ListOrdered,
      before: '\n1. ',
      after: '\n2. Langkah berikutnya\n',
      fallback: 'Langkah pertama',
    },
    {
      label: 'Code Block',
      Icon: Code2,
      before: '\n```html\n',
      after: '\n```\n',
      fallback: '<div>Contoh kode</div>',
    },
    {
      label: 'Table',
      Icon: Table2,
      before:
        '\n| Fitur | Paket Dasar | Paket Pro |\n| --- | --- | --- |\n| Subdomain | Aktif | Custom Domain |\n',
      after: '',
      fallback: '',
    },
    {
      label: 'Link',
      Icon: LinkIcon,
      before: '[',
      after: '](https://vz.gay)',
      fallback: 'Tautan Referensi',
    },
  ] as const;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] overflow-hidden">
      {/* Header Bar: Label + Mode Switcher */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {label && (
            <label
              htmlFor={id}
              className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate"
            >
              {label}
            </label>
          )}
          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
            Markdown + HTML
          </span>
        </div>

        <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-[#181C26]">
          {(
            [
              ['visual', Eye, lang === 'id' ? 'Toolbar Visual' : 'Visual'],
              ['source', Code2, lang === 'id' ? 'Sumber MD/HTML' : 'MD/HTML Source'],
              ['split', Columns2, lang === 'id' ? 'Split Preview' : 'Split Preview'],
            ] as const
          ).map(([m, Icon, text]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                mode === m
                  ? 'bg-white dark:bg-[#232938] text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{text}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Formatting Toolbar */}
      <div className="px-2.5 py-1.5 border-b border-slate-200 dark:border-[#232732] bg-slate-50/70 dark:bg-[#101319] flex flex-wrap items-center gap-1">
        {toolbarSpecs.map(({ label: btnLabel, Icon, before, after, fallback }) => (
          <button
            key={btnLabel}
            type="button"
            title={btnLabel}
            aria-label={btnLabel}
            onClick={() => insertAroundSelection(before, after, fallback)}
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E2330] hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        ))}

        <div className="h-4 w-px bg-slate-300 dark:bg-[#2A303E] mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setAssetPickerOpen((prev) => !prev)}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
            assetPickerOpen
              ? 'bg-blue-600 text-white'
              : 'text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>
            {lang === 'id'
              ? `Sisipkan Aset (${mediaAssets.length})`
              : `Insert Asset (${mediaAssets.length})`}
          </span>
        </button>
      </div>

      {/* Reusable Asset Quick Picker */}
      {assetPickerOpen && (
        <div className="p-3 border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'id'
                ? 'Pilih Gambar dari Pustaka Aset Akun (Reusable)'
                : 'Pick Image from Account Reusable Assets'}
            </span>
            <button
              type="button"
              onClick={() => setAssetPickerOpen(false)}
              aria-label="Tutup pemilih aset"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-[#1E2330] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {mediaAssets.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'id'
                ? 'Belum ada gambar di Manajer Aset. Unggah sekali di tab Aset & Media agar bisa dipakai ulang di sini.'
                : 'No assets uploaded yet. Upload once in Assets & Media to reuse here.'}
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-40 overflow-y-auto">
              {mediaAssets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => {
                    insertAroundSelection(`\n![${asset.filename}](${asset.url})\n`, '');
                    setAssetPickerOpen(false);
                  }}
                  className="text-left p-1.5 rounded-lg border border-slate-200 dark:border-[#232732] hover:border-blue-500 bg-[#FAFAFA] dark:bg-[#0B0D11] cursor-pointer"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.url}
                    alt={asset.filename}
                    referrerPolicy="no-referrer"
                    className="w-full h-14 object-cover rounded-xs mb-1"
                  />
                  <div className="text-[10px] font-medium text-slate-800 dark:text-slate-200 truncate">
                    {asset.filename}
                  </div>
                  <div className="font-mono text-[9px] text-slate-500 truncate">
                    {asset.folderPath || '/'}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Editor Body */}
      <div className={mode === 'split' ? 'grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-[#232732]' : ''}>
        <div className="relative">
          <textarea
            ref={textareaRef}
            id={id}
            rows={minRows}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              placeholder ??
              (lang === 'id'
                ? 'Tulis dengan Markdown atau HTML terstruktur...\n## Judul Seksi\nParagraf pembuka Anda di sini.'
                : 'Write using Markdown or structured HTML...')
            }
            className={`w-full p-3 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none resize-y ${
              mode === 'source' ? 'font-mono leading-relaxed' : 'leading-relaxed'
            }`}
          />
        </div>

        {mode === 'split' && (
          <div className="p-3 bg-white dark:bg-[#13161C] max-h-[320px] overflow-y-auto">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">
              {lang === 'id' ? 'Pratinjau Langsung' : 'Live Preview'}
            </div>
            {renderSafeMarkdownPreview(value)}
          </div>
        )}
      </div>

      {/* Footer Status Bar: Word Count, Read Time, Syntax Status */}
      <div className="px-3 py-1.5 border-t border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
        <div className="flex items-center gap-3">
          <span>
            {stats.words} {lang === 'id' ? 'kata' : 'words'}
          </span>
          <span>
            {stats.chars} {lang === 'id' ? 'karakter' : 'chars'}
          </span>
          <span>~{stats.readMin} {lang === 'id' ? 'mnt baca' : 'min read'}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {stats.errorCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>
                {stats.errorCount} {lang === 'id' ? 'error sintaks HTML' : 'HTML syntax error(s)'}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {stats.hasHtml
                  ? lang === 'id'
                    ? 'HTML/Markdown Valid'
                    : 'HTML/Markdown Valid'
                  : lang === 'id'
                    ? 'Sintaks Bersih'
                    : 'Clean Syntax'}
              </span>
            </span>
          )}
        </div>
      </div>

      {stats.htmlDiagnostics.length > 0 && (
        <div className="px-3 py-2 border-t border-slate-200 dark:border-[#232732] bg-amber-50/70 dark:bg-amber-950/20 space-y-1">
          {stats.htmlDiagnostics.slice(0, 3).map((d, i) => (
            <div
              key={`${d.line}-${i}`}
              className="text-[11px] font-mono text-amber-800 dark:text-amber-300"
            >
              [L{d.line}:C{d.column}] {d.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
