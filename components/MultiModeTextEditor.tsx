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
import {
  parseSafeMarkdownBlocks,
  type InlineMarkdownToken,
} from '@/lib/safeMarkdown';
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

function renderPreviewInlineTokens(tokens: InlineMarkdownToken[]) {
  return tokens.map((tok, i) => {
    switch (tok.type) {
      case 'text':
        return <span key={i}>{tok.text}</span>;
      case 'bold':
        return (
          <strong key={i} className="font-semibold text-slate-900 dark:text-white">
            {tok.text}
          </strong>
        );
      case 'italic':
        return (
          <em key={i} className="italic">
            {tok.text}
          </em>
        );
      case 'strike':
        return (
          <del key={i} className="line-through opacity-75">
            {tok.text}
          </del>
        );
      case 'code':
        return (
          <code
            key={i}
            className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono text-[11px]"
          >
            {tok.text}
          </code>
        );
      case 'link': {
        const isExternal = /^https?:\/\//i.test(tok.href);
        return (
          <a
            key={i}
            href={tok.href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="text-blue-600 dark:text-blue-400 underline"
          >
            {tok.label}
          </a>
        );
      }
      case 'image':
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={tok.src}
            alt={tok.alt}
            referrerPolicy="no-referrer"
            className="my-2 block max-w-full max-h-48 object-contain rounded-lg border border-slate-200 dark:border-[#232732]"
          />
        );
    }
  });
}

function renderSafeMarkdownPreview(text: string) {
  const blocks = parseSafeMarkdownBlocks(text);
  if (blocks.length === 0) {
    return (
      <p className="text-xs text-slate-400 italic">Pratinjau konten akan muncul di sini...</p>
    );
  }

  return (
    <div className="space-y-2.5">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading':
            if (block.level === 1) {
              return (
                <h2 key={idx} className="font-display text-lg font-bold text-slate-900 dark:text-white pt-1">
                  {renderPreviewInlineTokens(block.tokens)}
                </h2>
              );
            }
            if (block.level === 2) {
              return (
                <h3 key={idx} className="font-display text-base font-bold text-slate-900 dark:text-white pt-1">
                  {renderPreviewInlineTokens(block.tokens)}
                </h3>
              );
            }
            return (
              <h4 key={idx} className="font-display text-sm font-semibold text-slate-900 dark:text-white pt-1">
                {renderPreviewInlineTokens(block.tokens)}
              </h4>
            );
          case 'image':
            return (
              <div key={idx} className="rounded-lg overflow-hidden border border-slate-200 dark:border-[#232732] bg-slate-50 dark:bg-[#0B0D11]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={block.src}
                  alt={block.alt}
                  referrerPolicy="no-referrer"
                  className="w-full max-h-52 object-contain"
                />
              </div>
            );
          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="pl-3 border-l-2 border-blue-600 text-xs italic text-slate-600 dark:text-slate-300"
              >
                {renderPreviewInlineTokens(block.tokens)}
              </blockquote>
            );
          case 'unordered_list':
            return (
              <ul key={idx} className="space-y-1 pl-4 list-disc text-xs text-slate-700 dark:text-slate-300">
                {block.items.map((item, li) => (
                  <li key={li}>{renderPreviewInlineTokens(item)}</li>
                ))}
              </ul>
            );
          case 'ordered_list':
            return (
              <ol key={idx} className="space-y-1 pl-4 list-decimal text-xs text-slate-700 dark:text-slate-300">
                {block.items.map((item, li) => (
                  <li key={li}>{renderPreviewInlineTokens(item.tokens)}</li>
                ))}
              </ol>
            );
          case 'code':
            return (
              <pre
                key={idx}
                className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs overflow-x-auto"
              >
                <code>{block.code}</code>
              </pre>
            );
          case 'table':
            return (
              <div key={idx} className="overflow-x-auto border border-slate-200 dark:border-[#232732] rounded-lg">
                <table className="w-full text-left text-[11px] font-mono border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#232732] bg-slate-50 dark:bg-[#181C26]">
                      {block.headers.map((cell, ci) => (
                        <th key={ci} className="px-2 py-1 font-semibold">
                          {renderPreviewInlineTokens(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, ri) => (
                      <tr key={ri} className="border-b last:border-b-0 border-slate-200 dark:border-[#232732]">
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-2 py-1">
                            {renderPreviewInlineTokens(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'hr':
            return <hr key={idx} className="border-slate-200 dark:border-[#232732]" />;
          case 'paragraph':
            return (
              <p key={idx} className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {renderPreviewInlineTokens(block.tokens)}
              </p>
            );
        }
      })}
    </div>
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
