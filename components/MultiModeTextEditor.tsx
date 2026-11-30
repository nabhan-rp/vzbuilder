'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bold,
  BookMarked,
  CaseSensitive,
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
  ListTree,
  Plus,
  Quote,
  Smile,
  SpellCheck,
  Strikethrough,
  Table2,
  UploadCloud,
  X,
} from 'lucide-react';
import { validateHtmlSyntax } from '@/lib/codeValidator';
import {
  parseSafeMarkdownBlocks,
  type InlineMarkdownToken,
} from '@/lib/safeMarkdown';
import {
  EMOJI_AND_TECHNICAL_SYMBOLS,
  extractCitedKeysFromContent,
  extractMarkdownAutoToc,
  formatAcademicCitation,
  parseBibtexOrRisInput,
  parseHunspellDictionaryUpload,
  runHunspellSpellCheck,
  SPELLCHECK_LANGUAGES,
  transformTextCase,
} from '@/lib/vzDeskAndJomokertoEngine';
import type {
  AcademicCitationStyle,
  Language,
  SiteCitationItem,
  SiteMediaAsset,
  SpellCheckLangCode,
  TextCaseTransformMode,
} from '@/lib/types';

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
  citations?: SiteCitationItem[];
  citationStyle?: AcademicCitationStyle;
  onCitationsChange?: (
    citations: SiteCitationItem[],
    style: AcademicCitationStyle
  ) => void;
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
  citations: externalCitations,
  citationStyle: externalCitationStyle,
  onCitationsChange,
}: MultiModeTextEditorProps) {
  const [mode, setMode] = useState<TextEditorMode>('visual');
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);

  // VZ Desk Editorial Panels State
  const [activeToolDrawer, setActiveToolDrawer] = useState<
    'none' | 'hunspell' | 'case' | 'emoji' | 'citations_toc'
  >('none');
  const [spellLang, setSpellLang] = useState<SpellCheckLangCode>('id');
  const [personalDictionary, setPersonalDictionary] = useState<string[]>([]);
  const [importedDicWords, setImportedDicWords] = useState<string[]>([]);
  const [dicUploadStatus, setDicUploadStatus] = useState<string | null>(null);

  // Academic Citation & Auto-TOC State
  const [localCitations, setLocalCitations] = useState<SiteCitationItem[]>([
    {
      id: 'cit_default_1',
      key: 'smith2026',
      type: 'article',
      author: 'Smith, J. & Pratama, N.',
      title: 'Arsitektur Web Edge Modern & Desentralisasi Konten',
      year: '2026',
      publisherOrJournal: 'Journal of Open Web Systems',
      doiOrUrl: 'https://doi.org/10.1000/vz.2026.01',
    },
  ]);
  const [localCitationStyle, setLocalCitationStyle] =
    useState<AcademicCitationStyle>('APA');
  const [bibtexInput, setBibtexInput] = useState('');
  const [newCitKey, setNewCitKey] = useState('');
  const [newCitAuthor, setNewCitAuthor] = useState('');
  const [newCitTitle, setNewCitTitle] = useState('');
  const [newCitYear, setNewCitYear] = useState('2026');
  const [newCitJournal, setNewCitJournal] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dicFileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveCitations = externalCitations ?? localCitations;
  const effectiveCitationStyle = externalCitationStyle ?? localCitationStyle;

  const updateCitationsList = (
    nextList: SiteCitationItem[],
    nextStyle: AcademicCitationStyle = effectiveCitationStyle
  ) => {
    setLocalCitations(nextList);
    setLocalCitationStyle(nextStyle);
    onCitationsChange?.(nextList, nextStyle);
  };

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

  const spellIssues = useMemo(() => {
    if (activeToolDrawer !== 'hunspell') return [];
    return runHunspellSpellCheck({
      text: value,
      lang: spellLang,
      personalDictionary,
      customDicWords: importedDicWords,
    }).issues;
  }, [value, activeToolDrawer, spellLang, personalDictionary, importedDicWords]);

  const autoTocHeadings = useMemo(() => extractMarkdownAutoToc(value), [value]);
  const citedKeysInText = useMemo(() => extractCitedKeysFromContent(value), [value]);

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

  const handleApplyCaseTransform = (modeTransform: TextCaseTransformMode) => {
    const el = textareaRef.current;
    if (el && el.selectionStart !== el.selectionEnd) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = value.slice(start, end);
      const transformed = transformTextCase(selected, modeTransform);
      onChange(`${value.slice(0, start)}${transformed}${value.slice(end)}`);
      return;
    }
    onChange(transformTextCase(value, modeTransform));
  };

  const handleReplaceMisspelledWord = (oldWord: string, replacement: string) => {
    const escaped = oldWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'g');
    onChange(value.replace(regex, replacement));
  };

  const handleDictionaryFileImport = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const rawText = await file.text();
      const parsed = parseHunspellDictionaryUpload(file.name, rawText);
      if (parsed.words.length === 0) {
        setDicUploadStatus(
          lang === 'id'
            ? `File ${file.name} diproses (aturan affix: ${parsed.affixRuleCount}).`
            : `Processed ${file.name} (${parsed.affixRuleCount} affix rules).`
        );
      } else {
        setImportedDicWords((prev) =>
          Array.from(new Set([...prev, ...parsed.words]))
        );
        setDicUploadStatus(
          lang === 'id'
            ? `Berhasil mengimpor ${parsed.words.length} kosakata dari ${file.name} (Hunspell LibreOffice .DIC/.AFF/.OXT).`
            : `Imported ${parsed.words.length} words from ${file.name} (Hunspell .DIC/.AFF/.OXT).`
        );
      }
    } finally {
      if (dicFileInputRef.current) {
        dicFileInputRef.current.value = '';
      }
    }
  };

  const handleInsertAutoTocMarkdown = () => {
    if (autoTocHeadings.length === 0) return;
    const tocLines = [
      '## Daftar Isi',
      ...autoTocHeadings.map((h) => {
        const indent = '  '.repeat(Math.max(0, h.level - 1));
        return `${indent}- [${h.text}](#${h.anchorId})`;
      }),
      '',
    ].join('\n');
    onChange(`${tocLines}\n${value}`);
  };

  const toggleDrawer = (
    target: 'hunspell' | 'case' | 'emoji' | 'citations_toc'
  ) => {
    setActiveToolDrawer((prev) => (prev === target ? 'none' : target));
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
            Markdown + HTML + Hunspell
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

      {/* Formatting Toolbar + VZ Desk Editorial Tools */}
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

        {/* VZ Desk Tool 1: Hunspell 12-Language Spell Checker */}
        <button
          type="button"
          onClick={() => toggleDrawer('hunspell')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
            activeToolDrawer === 'hunspell'
              ? 'bg-blue-600 text-white'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E2330]'
          }`}
        >
          <SpellCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>{lang === 'id' ? 'Ejaan Hunspell (12 Bhs)' : 'Hunspell (12 Lang)'}</span>
        </button>

        {/* VZ Desk Tool 2: 5-Mode Case Transformation */}
        <button
          type="button"
          onClick={() => toggleDrawer('case')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
            activeToolDrawer === 'case'
              ? 'bg-blue-600 text-white'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E2330]'
          }`}
        >
          <CaseSensitive className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>{lang === 'id' ? 'Kapitalisasi (5 Mode)' : 'Case (5 Modes)'}</span>
        </button>

        {/* VZ Desk Tool 3: Emoji & Technical Symbols */}
        <button
          type="button"
          onClick={() => toggleDrawer('emoji')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
            activeToolDrawer === 'emoji'
              ? 'bg-blue-600 text-white'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E2330]'
          }`}
        >
          <Smile className="w-3.5 h-3.5 text-amber-500" />
          <span>{lang === 'id' ? 'Emoji & Simbol' : 'Emoji & Symbols'}</span>
        </button>

        {/* VZ Desk Tool 4: Auto-TOC & Academic Citations (\cite{}) */}
        <button
          type="button"
          onClick={() => toggleDrawer('citations_toc')}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
            activeToolDrawer === 'citations_toc'
              ? 'bg-blue-600 text-white'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-[#1E2330]'
          }`}
        >
          <BookMarked className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
          <span>
            {lang === 'id'
              ? `Auto-TOC & Sitasi (${autoTocHeadings.length} Bab)`
              : `Auto-TOC & Citations (${autoTocHeadings.length})`}
          </span>
        </button>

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
              ? `Aset (${mediaAssets.length})`
              : `Assets (${mediaAssets.length})`}
          </span>
        </button>
      </div>

      {/* Drawer 1: Hunspell LibreOffice 12-Language Spell Checker + .DIC/.AFF/.OXT Importer */}
      {activeToolDrawer === 'hunspell' && (
        <div className="p-3 border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <SpellCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Hunspell LibreOffice Spell Checker:</span>
              </span>
              <select
                aria-label="Pilih bahasa kamus Hunspell"
                value={spellLang}
                onChange={(e) => setSpellLang(e.target.value as SpellCheckLangCode)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] text-xs font-medium text-slate-900 dark:text-white"
              >
                {SPELLCHECK_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.label} ({l.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={dicFileInputRef}
                type="file"
                accept=".dic,.aff,.oxt,.txt"
                onChange={(e) => void handleDictionaryFileImport(e)}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => dicFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] hover:border-blue-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>
                  {lang === 'id'
                    ? 'Impor Kamus .DIC / .AFF / .OXT'
                    : 'Import .DIC / .AFF / .OXT'}
                </span>
              </button>
              <span className="font-mono text-[10px] text-slate-500">
                Kamus Pribadi: {personalDictionary.length} · Impor: {importedDicWords.length}
              </span>
            </div>
          </div>

          {dicUploadStatus && (
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 text-[11px] text-emerald-800 dark:text-emerald-300">
              {dicUploadStatus}
            </div>
          )}

          {spellIssues.length === 0 ? (
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0D11] border border-slate-200 dark:border-[#232732] text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {lang === 'id'
                  ? 'Semua kata sesuai dengan kamus Hunspell & aturan imbuhan (affix PFX/SFX).'
                  : 'All words match the Hunspell dictionary and PFX/SFX affix rules.'}
              </span>
            </div>
          ) : (
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                {lang === 'id'
                  ? `Ditemukan ${spellIssues.length} kata di luar kamus standar (klik saran untuk mengganti atau simpan ke Kamus Pribadi):`
                  : `Found ${spellIssues.length} unknown words (click a suggestion to replace or add to Personal Dictionary):`}
              </div>
              {spellIssues.map((issue) => (
                <div
                  key={`${issue.word}-${issue.index}`}
                  className="p-2 rounded-lg border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-mono text-[11px] font-bold">
                      {issue.word}
                    </span>
                    {issue.suggestions.length > 0 ? (
                      issue.suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => handleReplaceMisspelledWord(issue.word, sug)}
                          className="px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[11px] font-medium hover:bg-blue-600 hover:text-white cursor-pointer"
                        >
                          → {sug}
                        </button>
                      ))
                    ) : (
                      <span className="text-[10px] text-slate-400 italic">
                        Tidak ada saran dekat
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPersonalDictionary((prev) =>
                        Array.from(new Set([...prev, issue.word.toLowerCase()]))
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-200 dark:border-[#2A303E] text-[10px] font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-emerald-600" />
                    <span>+ Kamus Pribadi</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Drawer 2: 5-Mode Text Case Transformation */}
      {activeToolDrawer === 'case' && (
        <div className="p-3 border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            {lang === 'id'
              ? 'Transformasi Kapitalisasi (blok teks tertentu atau terapkan ke seluruh teks):'
              : 'Transform Text Case (select text or apply to entire content):'}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['lowercase', 'huruf kecil (lowercase)'],
                ['UPPERCASE', 'HURUF BESAR (UPPERCASE)'],
                ['title_case', 'Setiap Awal Kata (Title Case)'],
                ['sentence_case', 'Awal kalimat (Sentence case)'],
                ['toggle_case', 'bALIK kAPITAL (tOGGLE)'],
              ] as const
            ).map(([caseKey, labelText]) => (
              <button
                key={caseKey}
                type="button"
                onClick={() => handleApplyCaseTransform(caseKey)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-600 text-[11px] font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {labelText}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Drawer 3: Emoji & Technical Symbols Picker */}
      {activeToolDrawer === 'emoji' && (
        <div className="p-3 border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-2.5 text-xs">
          {EMOJI_AND_TECHNICAL_SYMBOLS.map((group) => (
            <div key={group.category} className="space-y-1">
              <div className="text-[10px] font-mono text-slate-500 uppercase">
                {group.category}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {group.items.map((sym) => (
                  <button
                    key={sym.symbol}
                    type="button"
                    title={sym.label}
                    onClick={() => insertAroundSelection(sym.symbol, '')}
                    className="w-7 h-7 rounded-md border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] hover:border-blue-500 text-sm flex items-center justify-center cursor-pointer"
                  >
                    {sym.symbol}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Drawer 4: Auto-TOC (Daftar Isi Otomatis) & Academic Citation Manager (\cite{key}) */}
      {activeToolDrawer === 'citations_toc' && (
        <div className="p-3.5 border-b border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] space-y-3 text-xs">
          {/* Top: Auto-TOC Extractor */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ListTree className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>
                  {lang === 'id'
                    ? `Daftar Isi Otomatis / Auto-TOC (${autoTocHeadings.length})`
                    : `Automatic Table of Contents (${autoTocHeadings.length})`}
                </span>
              </span>
              {autoTocHeadings.length > 0 && (
                <button
                  type="button"
                  onClick={handleInsertAutoTocMarkdown}
                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold cursor-pointer"
                >
                  + Sisipkan Daftar Isi ke Artikel
                </button>
              )}
            </div>

            {autoTocHeadings.length === 0 ? (
              <p className="text-[11px] text-slate-500">
                Gunakan subjudul Markdown (<code>## Bab 1</code> atau <code>### Subbab</code>) agar Daftar Isi Otomatis terbentuk.
              </p>
            ) : (
              <ul className="space-y-1 max-h-32 overflow-y-auto font-mono text-[11px] text-slate-700 dark:text-slate-300">
                {autoTocHeadings.map((h, i) => (
                  <li
                    key={`${h.anchorId}-${i}`}
                    style={{ paddingLeft: `${Math.max(0, h.level - 1) * 12}px` }}
                    className="truncate"
                  >
                    <span className="text-blue-600 dark:text-blue-400">H{h.level}</span> ·{' '}
                    {h.text} <span className="text-slate-400">(#{h.anchorId})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Bottom: Academic Citation Manager (\cite{key} — APA, IEEE, MLA, Chicago + BibTeX) */}
          <div className="p-3 rounded-xl border border-slate-200 dark:border-[#232732] bg-[#FAFAFA] dark:bg-[#0B0D11] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <BookMarked className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>Manajer Sitasi Akademik (\cite&#123;key&#125;)</span>
              </span>
              <div className="inline-flex items-center gap-1">
                {(['APA', 'IEEE', 'MLA', 'Chicago'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => updateCitationsList(effectiveCitations, st)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold cursor-pointer ${
                      String(effectiveCitationStyle).toLowerCase() === st.toLowerCase()
                        ? 'bg-purple-600 text-white'
                        : 'border border-slate-200 dark:border-[#2A303E] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Add Citation Form */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <input
                type="text"
                value={newCitKey}
                onChange={(e) => setNewCitKey(e.target.value)}
                placeholder="Cite Key (mis. putra2026)"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-[11px]"
              />
              <input
                type="text"
                value={newCitAuthor}
                onChange={(e) => setNewCitAuthor(e.target.value)}
                placeholder="Nama Penulis (mis. Putra, A.)"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px]"
              />
              <input
                type="text"
                value={newCitTitle}
                onChange={(e) => setNewCitTitle(e.target.value)}
                placeholder="Judul Riset / Artikel / Buku"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px]"
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newCitJournal}
                  onChange={(e) => setNewCitJournal(e.target.value)}
                  placeholder="Jurnal / Penerbit"
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCitTitle.trim()) return;
                    const cleanKey =
                      (newCitKey.trim() || `ref${effectiveCitations.length + 1}`).replace(
                        /[^a-zA-Z0-9_-]/g,
                        ''
                      );
                    const nextItem: SiteCitationItem = {
                      id: `cit_${Date.now()}`,
                      key: cleanKey,
                      citeKey: cleanKey,
                      type: 'article',
                      author: newCitAuthor.trim() || 'Anonim',
                      authors: newCitAuthor.trim() || 'Anonim',
                      title: newCitTitle.trim(),
                      year: newCitYear.trim() || '2026',
                      publisherOrJournal: newCitJournal.trim() || 'Go-Blog Press',
                      sourceOrJournal: newCitJournal.trim() || 'Go-Blog Press',
                    };
                    updateCitationsList([...effectiveCitations, nextItem]);
                    setNewCitKey('');
                    setNewCitAuthor('');
                    setNewCitTitle('');
                    setNewCitJournal('');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                >
                  + Referensi
                </button>
              </div>
            </div>

            {/* BibTeX / RIS Quick Import */}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={bibtexInput}
                onChange={(e) => setBibtexInput(e.target.value)}
                placeholder="Tempel BibTeX (@article{key, title={...}, author={...}, year={2026}}) atau RIS..."
                className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-[#2A303E] bg-white dark:bg-[#13161C] font-mono text-[10px]"
              />
              <button
                type="button"
                onClick={() => {
                  const parsed = parseBibtexOrRisInput(bibtexInput);
                  if (parsed.length > 0) {
                    updateCitationsList([...effectiveCitations, ...parsed]);
                    setBibtexInput('');
                  }
                }}
                className="px-2.5 py-1 rounded border border-purple-400 text-purple-700 dark:text-purple-300 text-[10px] font-semibold cursor-pointer shrink-0"
              >
                Impor BibTeX/RIS
              </button>
            </div>

            {/* Citation List & Insert \cite{key} */}
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {effectiveCitations.map((cit, idx) => {
                const resolvedKey = cit.key ?? cit.citeKey ?? `ref${idx + 1}`;
                const isCited = citedKeysInText.includes(resolvedKey);
                return (
                  <div
                    key={cit.id}
                    className="p-1.5 rounded border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[10px] text-purple-600 dark:text-purple-400">
                        \cite&#123;{resolvedKey}&#125; {isCited ? '✓ dipakai' : ''}
                      </div>
                      <div className="text-[11px] text-slate-700 dark:text-slate-300 truncate">
                        {formatAcademicCitation(cit, effectiveCitationStyle, idx + 1)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => insertAroundSelection(` \\cite{${resolvedKey}}`, '')}
                      className="px-2 py-1 rounded bg-slate-900 dark:bg-purple-600 text-white text-[10px] font-mono font-semibold cursor-pointer shrink-0"
                    >
                      Sisipkan \cite
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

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
