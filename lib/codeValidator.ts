import type {
  CustomCodeConfig,
  SiteMediaAsset,
  SiteProject,
} from './types';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';
export type CodeLanguageTab = 'html' | 'css' | 'js' | 'headMeta';

export interface CodeDiagnostic {
  id: string;
  language: CodeLanguageTab;
  severity: DiagnosticSeverity;
  line: number;
  column: number;
  code: string;
  message: string;
}

export interface SiteAuditIssue {
  id: string;
  category: 'seo' | 'accessibility' | 'performance' | 'domains' | 'syntax' | 'ads' | 'content';
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  targetTab: 'canvas' | 'templates' | 'code' | 'media' | 'posts' | 'products' | 'analytics' | 'ads' | 'settings';
}

export const DEFAULT_CUSTOM_CODE: CustomCodeConfig = {
  enabled: false,
  html: '',
  css: '',
  js: '',
  headMeta: '',
};

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const DEPRECATED_HTML_TAGS = new Set(['font', 'center', 'marquee', 'blink', 'big', 'strike']);

function offsetToLineCol(source: string, offset: number): { line: number; column: number } {
  const safeOffset = Math.max(0, Math.min(source.length, offset));
  const slice = source.slice(0, safeOffset);
  const lines = slice.split('\n');
  return {
    line: lines.length,
    column: lines[lines.length - 1].length + 1,
  };
}

/**
 * Advanced HTML syntax & safety validator.
 * Checks balanced tag nesting, unclosed tags, mismatched closing tags,
 * duplicate element IDs, missing image alt attributes, deprecated tags,
 * and unsafe javascript: URLs.
 */
export function validateHtmlSyntax(html: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = [];
  if (!html.trim()) return diagnostics;

  // Strip HTML comments while preserving newlines so line numbers stay accurate
  const stripped = html.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
  const stack: Array<{ tag: string; line: number; column: number }> = [];
  const seenIds = new Map<string, number>();

  const tagRegex = /<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g;
  let match: RegExpExecArray | null;
  let diagIdx = 0;

  while ((match = tagRegex.exec(stripped)) !== null) {
    const isClosing = match[1] === '/';
    const tagName = match[2].toLowerCase();
    const attrs = match[3] || '';
    const isSelfClosing = /\/\s*$/.test(attrs) || VOID_HTML_TAGS.has(tagName);
    const pos = offsetToLineCol(stripped, match.index);

    if (!isClosing) {
      if (DEPRECATED_HTML_TAGS.has(tagName)) {
        diagnostics.push({
          id: `html_${++diagIdx}`,
          language: 'html',
          severity: 'warning',
          line: pos.line,
          column: pos.column,
          code: 'HTML_DEPRECATED_TAG',
          message: `Tag <${tagName}> sudah usang (deprecated). Gunakan CSS modern sebagai gantinya.`,
        });
      }

      if (tagName === 'img' && !/\balt\s*=/i.test(attrs)) {
        diagnostics.push({
          id: `html_${++diagIdx}`,
          language: 'html',
          severity: 'warning',
          line: pos.line,
          column: pos.column,
          code: 'HTML_IMG_ALT',
          message: 'Elemen <img> tidak memiliki atribut alt untuk aksesibilitas dan SEO.',
        });
      }

      if (/(?:href|src)\s*=\s*["']?\s*javascript:/i.test(attrs)) {
        diagnostics.push({
          id: `html_${++diagIdx}`,
          language: 'html',
          severity: 'error',
          line: pos.line,
          column: pos.column,
          code: 'HTML_UNSAFE_JS_URI',
          message: 'URL javascript: dilarang demi keamanan. Gunakan event listener di tab JS sandbox.',
        });
      }

      const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(attrs);
      if (idMatch) {
        const elId = idMatch[1].trim();
        if (seenIds.has(elId)) {
          diagnostics.push({
            id: `html_${++diagIdx}`,
            language: 'html',
            severity: 'warning',
            line: pos.line,
            column: pos.column,
            code: 'HTML_DUPLICATE_ID',
            message: `Atribut id="${elId}" duplikat (sebelumnya dipakai pada baris ${seenIds.get(elId)}).`,
          });
        } else {
          seenIds.set(elId, pos.line);
        }
      }

      if (!isSelfClosing) {
        stack.push({ tag: tagName, line: pos.line, column: pos.column });
      }
    } else {
      if (VOID_HTML_TAGS.has(tagName)) {
        diagnostics.push({
          id: `html_${++diagIdx}`,
          language: 'html',
          severity: 'warning',
          line: pos.line,
          column: pos.column,
          code: 'HTML_VOID_CLOSE',
          message: `Void tag </${tagName}> tidak memerlukan tag penutup.`,
        });
        continue;
      }

      const last = stack[stack.length - 1];
      if (!last) {
        diagnostics.push({
          id: `html_${++diagIdx}`,
          language: 'html',
          severity: 'error',
          line: pos.line,
          column: pos.column,
          code: 'HTML_UNEXPECTED_CLOSE',
          message: `Tag penutup </${tagName}> tidak memiliki tag pembuka yang cocok.`,
        });
      } else if (last.tag === tagName) {
        stack.pop();
      } else {
        const foundIdx = stack.map((s) => s.tag).lastIndexOf(tagName);
        if (foundIdx === -1) {
          diagnostics.push({
            id: `html_${++diagIdx}`,
            language: 'html',
            severity: 'error',
            line: pos.line,
            column: pos.column,
            code: 'HTML_MISMATCH_CLOSE',
            message: `Tag penutup </${tagName}> tidak cocok; mengharapkan </${last.tag}> (dibuka di baris ${last.line}).`,
          });
        } else {
          while (stack.length - 1 > foundIdx) {
            const unclosed = stack.pop()!;
            diagnostics.push({
              id: `html_${++diagIdx}`,
              language: 'html',
              severity: 'error',
              line: unclosed.line,
              column: unclosed.column,
              code: 'HTML_UNCLOSED_TAG',
              message: `Tag <${unclosed.tag}> tidak ditutup sebelum </${tagName}> (baris ${pos.line}).`,
            });
          }
          stack.pop();
        }
      }
    }
  }

  for (const unclosed of stack) {
    diagnostics.push({
      id: `html_${++diagIdx}`,
      language: 'html',
      severity: 'error',
      line: unclosed.line,
      column: unclosed.column,
      code: 'HTML_UNCLOSED_TAG',
      message: `Tag <${unclosed.tag}> dibuka tetapi belum ditutup hingga akhir dokumen.`,
    });
  }

  // Check for dangling unclosed '<' tag
  const lastLt = stripped.lastIndexOf('<');
  const lastGt = stripped.lastIndexOf('>');
  if (lastLt > lastGt) {
    const pos = offsetToLineCol(stripped, lastLt);
    diagnostics.push({
      id: `html_${++diagIdx}`,
      language: 'html',
      severity: 'error',
      line: pos.line,
      column: pos.column,
      code: 'HTML_UNTERMINATED_TAG',
      message: 'Ditemukan tanda "<" yang belum ditutup dengan ">".',
    });
  }

  return diagnostics;
}

/**
 * Advanced CSS syntax validator checking brace/paren balance, unclosed comments/strings,
 * missing colons in declarations, and unsafe CSS expressions.
 */
export function validateCssSyntax(css: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = [];
  if (!css.trim()) return diagnostics;

  let diagIdx = 0;
  let line = 1;
  let col = 1;
  let inComment = false;
  let commentStart = { line: 1, col: 1 };
  let inQuote: '"' | "'" | null = null;
  let quoteStart = { line: 1, col: 1 };
  const braceStack: Array<{ line: number; col: number }> = [];
  const parenStack: Array<{ line: number; col: number }> = [];

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];

    if (ch === '\n') {
      if (inQuote) {
        diagnostics.push({
          id: `css_${++diagIdx}`,
          language: 'css',
          severity: 'error',
          line: quoteStart.line,
          column: quoteStart.col,
          code: 'CSS_UNCLOSED_STRING',
          message: `String CSS (${inQuote}) belum ditutup sebelum pindah baris.`,
        });
        inQuote = null;
      }
      line++;
      col = 1;
      continue;
    }

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
        col += 2;
      } else {
        col++;
      }
      continue;
    }

    if (inQuote) {
      if (ch === '\\') {
        i++;
        col += 2;
        continue;
      }
      if (ch === inQuote) {
        inQuote = null;
      }
      col++;
      continue;
    }

    if (ch === '/' && next === '*') {
      inComment = true;
      commentStart = { line, col };
      i++;
      col += 2;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inQuote = ch;
      quoteStart = { line, col };
      col++;
      continue;
    }

    if (ch === '{') {
      braceStack.push({ line, col });
    } else if (ch === '}') {
      if (braceStack.length === 0) {
        diagnostics.push({
          id: `css_${++diagIdx}`,
          language: 'css',
          severity: 'error',
          line,
          column: col,
          code: 'CSS_EXTRA_CLOSE_BRACE',
          message: 'Tanda "}" berlebih tanpa kurung pembuka "{" yang cocok.',
        });
      } else {
        braceStack.pop();
      }
    } else if (ch === '(') {
      parenStack.push({ line, col });
    } else if (ch === ')') {
      if (parenStack.length === 0) {
        diagnostics.push({
          id: `css_${++diagIdx}`,
          language: 'css',
          severity: 'error',
          line,
          column: col,
          code: 'CSS_EXTRA_CLOSE_PAREN',
          message: 'Tanda ")" berlebih tanpa "(" yang cocok.',
        });
      } else {
        parenStack.pop();
      }
    }

    col++;
  }

  if (inComment) {
    diagnostics.push({
      id: `css_${++diagIdx}`,
      language: 'css',
      severity: 'error',
      line: commentStart.line,
      column: commentStart.col,
      code: 'CSS_UNCLOSED_COMMENT',
      message: 'Komentar CSS /* belum ditutup dengan */.',
    });
  }

  if (inQuote) {
    diagnostics.push({
      id: `css_${++diagIdx}`,
      language: 'css',
      severity: 'error',
      line: quoteStart.line,
      column: quoteStart.col,
      code: 'CSS_UNCLOSED_STRING',
      message: `String CSS (${inQuote}) belum ditutup hingga akhir berkas.`,
    });
  }

  for (const unclosed of braceStack) {
    diagnostics.push({
      id: `css_${++diagIdx}`,
      language: 'css',
      severity: 'error',
      line: unclosed.line,
      column: unclosed.col,
      code: 'CSS_UNCLOSED_BRACE',
      message: 'Blok CSS "{" belum ditutup dengan "}".',
    });
  }

  for (const unclosed of parenStack) {
    diagnostics.push({
      id: `css_${++diagIdx}`,
      language: 'css',
      severity: 'error',
      line: unclosed.line,
      column: unclosed.col,
      code: 'CSS_UNCLOSED_PAREN',
      message: 'Fungsi CSS "(" belum ditutup dengan ")".',
    });
  }

  // Line-level declaration & safety checks
  const lines = css.split('\n');
  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (/expression\s*\(|javascript\s*:/i.test(trimmed)) {
      diagnostics.push({
        id: `css_${++diagIdx}`,
        language: 'css',
        severity: 'error',
        line: idx + 1,
        column: 1,
        code: 'CSS_UNSAFE_EXPR',
        message: 'Ekspresi CSS expression() atau url(javascript:) diblokir demi keamanan.',
      });
    }
    // Detect property declaration inside block that ends with ';' but lacks ':'
    if (
      trimmed.endsWith(';') &&
      !trimmed.startsWith('@') &&
      !trimmed.startsWith('/*') &&
      !trimmed.includes(':') &&
      trimmed.length > 2
    ) {
      diagnostics.push({
        id: `css_${++diagIdx}`,
        language: 'css',
        severity: 'error',
        line: idx + 1,
        column: 1,
        code: 'CSS_MISSING_COLON',
        message: `Deklarasi "${trimmed}" tidak memiliki tanda titik dua (:) antara properti dan nilai.`,
      });
    }
  });

  return diagnostics;
}

/**
 * Advanced JavaScript syntax validator.
 * Performs lexical bracket/quote matching AND real JS syntax parsing via
 * Function constructor (compiled ONLY — never executed!) plus safety lint rules.
 */
export function validateJsSyntax(js: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = [];
  if (!js.trim()) return diagnostics;

  let diagIdx = 0;

  // 1. Lexical bracket & string check for precise line/column reporting
  const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
  const openStack: Array<{ ch: string; line: number; col: number }> = [];
  let line = 1;
  let col = 1;
  let inSingleLineComment = false;
  let inBlockComment = false;
  let quote: '"' | "'" | '`' | null = null;
  let quoteStart = { line: 1, col: 1 };

  for (let i = 0; i < js.length; i++) {
    const ch = js[i];
    const next = js[i + 1];

    if (ch === '\n') {
      if (quote === '"' || quote === "'") {
        diagnostics.push({
          id: `js_${++diagIdx}`,
          language: 'js',
          severity: 'error',
          line: quoteStart.line,
          column: quoteStart.col,
          code: 'JS_UNTERMINATED_STRING',
          message: `Literal string (${quote}) belum ditutup sebelum akhir baris.`,
        });
        quote = null;
      }
      inSingleLineComment = false;
      line++;
      col = 1;
      continue;
    }

    if (inSingleLineComment) {
      col++;
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
        col += 2;
      } else {
        col++;
      }
      continue;
    }

    if (quote) {
      if (ch === '\\') {
        i++;
        col += 2;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      col++;
      continue;
    }

    if (ch === '/' && next === '/') {
      inSingleLineComment = true;
      i++;
      col += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      col += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      quoteStart = { line, col };
      col++;
      continue;
    }

    if (ch === '(' || ch === '[' || ch === '{') {
      openStack.push({ ch, line, col });
    } else if (ch === ')' || ch === ']' || ch === '}') {
      const top = openStack[openStack.length - 1];
      if (!top || pairs[top.ch] !== ch) {
        diagnostics.push({
          id: `js_${++diagIdx}`,
          language: 'js',
          severity: 'error',
          line,
          column: col,
          code: 'JS_UNMATCHED_BRACKET',
          message: `Tanda "${ch}" tidak cocok dengan pembuka sebelumnya.`,
        });
      } else {
        openStack.pop();
      }
    }

    col++;
  }

  if (quote) {
    diagnostics.push({
      id: `js_${++diagIdx}`,
      language: 'js',
      severity: 'error',
      line: quoteStart.line,
      column: quoteStart.col,
      code: 'JS_UNTERMINATED_STRING',
      message: `Literal string (${quote}) belum ditutup.`,
    });
  }

  for (const unclosed of openStack) {
    diagnostics.push({
      id: `js_${++diagIdx}`,
      language: 'js',
      severity: 'error',
      line: unclosed.line,
      column: unclosed.col,
      code: 'JS_UNCLOSED_BRACKET',
      message: `Tanda pembuka "${unclosed.ch}" belum ditutup dengan "${pairs[unclosed.ch]}".`,
    });
  }

  // 2. Native JS syntax parser validation (compiled only, never executed)
  if (diagnostics.length === 0) {
    try {
      new Function(`"use strict";\n${js}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Kesalahan sintaks JavaScript.';
      const lineMatch = /line\s+(\d+)/i.exec(msg);
      diagnostics.push({
        id: `js_${++diagIdx}`,
        language: 'js',
        severity: 'error',
        line: lineMatch ? Math.max(1, Number(lineMatch[1]) - 1) : 1,
        column: 1,
        code: 'JS_SYNTAX_ERROR',
        message: `SyntaxError: ${msg}`,
      });
    }
  }

  // 3. Static quality & safety lint warnings
  const lines = js.split('\n');
  lines.forEach((rawLine, idx) => {
    if (/\bdocument\.write\s*\(/.test(rawLine)) {
      diagnostics.push({
        id: `js_${++diagIdx}`,
        language: 'js',
        severity: 'warning',
        line: idx + 1,
        column: 1,
        code: 'JS_NO_DOCUMENT_WRITE',
        message: 'Hindari document.write() karena memblokir render. Gunakan DOM API atau textContent.',
      });
    }
    if (/\beval\s*\(/.test(rawLine)) {
      diagnostics.push({
        id: `js_${++diagIdx}`,
        language: 'js',
        severity: 'warning',
        line: idx + 1,
        column: 1,
        code: 'JS_NO_EVAL',
        message: 'Pemakaian eval() berisiko tinggi dan tidak disarankan meski di dalam sandbox.',
      });
    }
    if (/\bwhile\s*\(\s*true\s*\)/.test(rawLine)) {
      diagnostics.push({
        id: `js_${++diagIdx}`,
        language: 'js',
        severity: 'warning',
        line: idx + 1,
        column: 1,
        code: 'JS_INFINITE_LOOP',
        message: 'Terdeteksi while(true) — pastikan ada kondisi break agar tab pratinjau tidak membeku.',
      });
    }
  });

  return diagnostics;
}

/**
 * Validates Head/Meta snippet including JSON-LD blocks.
 */
export function validateHeadMetaSyntax(headMeta: string): CodeDiagnostic[] {
  const diagnostics: CodeDiagnostic[] = [];
  if (!headMeta.trim()) return diagnostics;

  let diagIdx = 0;

  // Validate JSON inside any <script type="application/ld+json">...</script>
  const jsonLdRegex =
    /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = jsonLdRegex.exec(headMeta)) !== null) {
    const jsonBody = match[1].trim();
    const pos = offsetToLineCol(headMeta, match.index);
    if (!jsonBody) {
      diagnostics.push({
        id: `meta_${++diagIdx}`,
        language: 'headMeta',
        severity: 'warning',
        line: pos.line,
        column: pos.column,
        code: 'META_EMPTY_JSONLD',
        message: 'Blok JSON-LD kosong.',
      });
      continue;
    }
    try {
      JSON.parse(jsonBody);
    } catch (err) {
      diagnostics.push({
        id: `meta_${++diagIdx}`,
        language: 'headMeta',
        severity: 'error',
        line: pos.line,
        column: pos.column,
        code: 'META_INVALID_JSONLD',
        message: `JSON-LD tidak valid: ${err instanceof Error ? err.message : 'Format JSON rusak.'}`,
      });
    }
  }

  // Flag inline executable scripts in headMeta (direct users to JS sandbox tab)
  const scriptRegex = /<script(?![^>]*application\/ld\+json)[^>]*>/gi;
  while ((match = scriptRegex.exec(headMeta)) !== null) {
    const pos = offsetToLineCol(headMeta, match.index);
    diagnostics.push({
      id: `meta_${++diagIdx}`,
      language: 'headMeta',
      severity: 'warning',
      line: pos.line,
      column: pos.column,
      code: 'META_SCRIPT_IN_HEAD',
      message: 'Skrip eksekusi sebaiknya ditaruh di tab JavaScript (Sandbox) atau tab Analytics agar aman.',
    });
  }

  return diagnostics;
}

export function validateAllCustomCode(code: CustomCodeConfig | undefined): {
  diagnostics: CodeDiagnostic[];
  errorCount: number;
  warningCount: number;
  infoCount: number;
} {
  if (!code) {
    return { diagnostics: [], errorCount: 0, warningCount: 0, infoCount: 0 };
  }
  const diagnostics: CodeDiagnostic[] = [
    ...validateHtmlSyntax(code.html || ''),
    ...validateCssSyntax(code.css || ''),
    ...validateJsSyntax(code.js || ''),
    ...validateHeadMetaSyntax(code.headMeta || ''),
  ];
  return {
    diagnostics,
    errorCount: diagnostics.filter((d) => d.severity === 'error').length,
    warningCount: diagnostics.filter((d) => d.severity === 'warning').length,
    infoCount: diagnostics.filter((d) => d.severity === 'info').length,
  };
}

/**
 * Estimates total rendered page weight (KB) across blocks, custom code, and referenced assets.
 */
export function estimateSitePayloadBytes(
  site: SiteProject,
  allMedia: SiteMediaAsset[]
): {
  htmlBytes: number;
  codeBytes: number;
  mediaBytes: number;
  totalBytes: number;
} {
  const blocksJson = JSON.stringify(site.blocks ?? []);
  const htmlBytes = new TextEncoder().encode(blocksJson).byteLength + 4_200;
  const code = site.customCode;
  const codeText = code ? `${code.html}${code.css}${code.js}${code.headMeta}` : '';
  const codeBytes = new TextEncoder().encode(codeText).byteLength;

  const referencedUrls = new Set<string>();
  const collectMediaRefs = (raw: string | undefined) => {
    if (!raw) return;
    if (raw.startsWith('/api/media/') || raw.startsWith('http')) {
      referencedUrls.add(raw);
    }
    const matches = raw.match(/\/api\/media\/[a-zA-Z0-9_-]+/g);
    if (matches) {
      for (const m of matches) referencedUrls.add(m);
    }
  };
  for (const b of site.blocks) {
    collectMediaRefs(b.imageUrl);
    collectMediaRefs(b.body);
  }
  for (const p of site.posts) {
    collectMediaRefs(p.imageUrl);
    collectMediaRefs(p.content);
  }
  for (const pr of site.products) {
    collectMediaRefs(pr.imageUrl);
    collectMediaRefs(pr.summary);
  }
  collectMediaRefs(site.customCode?.html);

  let mediaBytes = 0;
  for (const asset of allMedia) {
    if (referencedUrls.has(asset.url)) {
      mediaBytes += asset.compressedBytes;
    }
  }

  return {
    htmlBytes,
    codeBytes,
    mediaBytes,
    totalBytes: htmlBytes + codeBytes + mediaBytes,
  };
}

/**
 * Built-in Self-Debugger audit across all 3 services (SEO, syntax, accessibility, domains, ads, content).
 */
export function runSiteSelfAudit(
  site: SiteProject,
  allMedia: SiteMediaAsset[]
): SiteAuditIssue[] {
  const issues: SiteAuditIssue[] = [];

  // 1. Custom Code Syntax Check
  const codeCheck = validateAllCustomCode(site.customCode);
  if (codeCheck.errorCount > 0) {
    issues.push({
      id: 'audit_code_errors',
      category: 'syntax',
      severity: 'error',
      title: `${codeCheck.errorCount} kesalahan sintaks di Code Studio`,
      detail: 'Perbaiki kesalahan sintaks HTML/CSS/JS agar pratinjau sandbox berjalan tanpa error.',
      targetTab: 'code',
    });
  } else if (codeCheck.warningCount > 0) {
    issues.push({
      id: 'audit_code_warnings',
      category: 'syntax',
      severity: 'warning',
      title: `${codeCheck.warningCount} peringatan kualitas kode`,
      detail: 'Tinjau peringatan aksesibilitas atau praktik terbaik di tab Code Studio.',
      targetTab: 'code',
    });
  }

  // 2. SEO checks
  if (!site.seoTitle || site.seoTitle.trim().length < 10) {
    issues.push({
      id: 'audit_seo_title_short',
      category: 'seo',
      severity: 'warning',
      title: 'Judul SEO terlalu singkat (< 10 karakter)',
      detail: 'Gunakan 30–65 karakter yang deskriptif agar tampil optimal di hasil pencarian.',
      targetTab: 'settings',
    });
  }
  if (!site.seoDescription || site.seoDescription.trim().length < 40) {
    issues.push({
      id: 'audit_seo_desc_short',
      category: 'seo',
      severity: 'warning',
      title: 'Meta Description belum optimal (< 40 karakter)',
      detail: 'Tulis ringkasan 80–160 karakter agar CTR pencarian meningkat.',
      targetTab: 'settings',
    });
  }

  // 3. Service-specific content & publishing health
  const publishedPostCount = site.posts.filter((p) => p.status === 'published').length;
  const activeProductCount = site.products.filter((p) => p.status === 'active').length;

  if (site.status === 'draft' && (publishedPostCount > 0 || activeProductCount > 0)) {
    issues.push({
      id: 'audit_site_draft_with_live_content',
      category: 'content',
      severity: 'warning',
      title: 'Situs masih berstatus DRAF meski ada konten terbit',
      detail: `Subdomain ${site.hostname} belum tampil ke publik sebelum Anda menekan tombol "Publikasikan" di bilah atas.`,
      targetTab: site.service === 'blog' ? 'posts' : site.service === 'business' ? 'products' : 'canvas',
    });
  }

  const seenPostSlugs = new Set<string>();
  const duplicateSlugs = new Set<string>();
  for (const post of site.posts) {
    const normalized = post.slug.trim().toLowerCase();
    if (!normalized) continue;
    if (seenPostSlugs.has(normalized)) {
      duplicateSlugs.add(normalized);
    } else {
      seenPostSlugs.add(normalized);
    }
  }
  if (duplicateSlugs.size > 0) {
    issues.push({
      id: 'audit_duplicate_post_slugs',
      category: 'content',
      severity: 'error',
      title: `Ditemukan ${duplicateSlugs.size} slug artikel duplikat`,
      detail: `Edit salah satu artikel agar slug /${Array.from(duplicateSlugs).join(', /')} tidak saling menimpa.`,
      targetTab: 'posts',
    });
  }

  if (site.service === 'blog' && publishedPostCount === 0) {
    issues.push({
      id: 'audit_blog_empty',
      category: 'content',
      severity: 'warning',
      title: 'Belum ada artikel Go-Blog yang terbit',
      detail: 'Tambahkan minimal 1 artikel terbit agar feed blog dan RSS 2.0 terisi.',
      targetTab: 'posts',
    });
  }
  if (site.service === 'business' && activeProductCount === 0) {
    issues.push({
      id: 'audit_biz_empty',
      category: 'content',
      severity: 'warning',
      title: 'Etalase Marketplace belum memiliki produk aktif',
      detail: 'Tambahkan produk pertama dengan harga & stok agar tombol keranjang QRIS aktif.',
      targetTab: 'products',
    });
  }
  const isPureCodeFullPage = Boolean(site.customCode?.enabled && site.customCode?.fullPageMode);
  if (!isPureCodeFullPage && site.blocks.filter((b) => b.visible).length === 0) {
    issues.push({
      id: 'audit_blocks_hidden',
      category: 'content',
      severity: 'error',
      title: 'Semua blok halaman sedang disembunyikan',
      detail: 'Aktifkan minimal satu blok di Kanvas Visual agar pengunjung tidak melihat halaman kosong.',
      targetTab: 'canvas',
    });
  }

  // 4. Custom domain DNS readiness
  const pendingDomains = (site.customDomains ?? []).filter((d) => d.status !== 'verified');
  if (pendingDomains.length > 0) {
    issues.push({
      id: 'audit_domains_pending',
      category: 'domains',
      severity: 'info',
      title: `${pendingDomains.length} custom domain menunggu verifikasi DNS`,
      detail: `Selesaikan pemasangan CNAME + TXT untuk ${pendingDomains.map((d) => d.hostname).join(', ')}.`,
      targetTab: 'settings',
    });
  }

  // 5. Ad slots layout safety
  const enabledSlots = (site.adsConfig?.slots ?? []).filter(
    (s) => s.enabled && s.provider === 'external'
  );
  if (site.adsConfig?.enabled && enabledSlots.some((s) => !s.codeHtml.trim())) {
    issues.push({
      id: 'audit_ads_empty_code',
      category: 'ads',
      severity: 'warning',
      title: 'Ada slot iklan eksternal aktif tanpa kode tag',
      detail: 'Isi kode iklan eksternal atau nonaktifkan slot yang kosong agar ruang halaman tetap rapi.',
      targetTab: 'ads',
    });
  }

  // 6. Performance payload check
  const payload = estimateSitePayloadBytes(site, allMedia);
  if (payload.totalBytes > 1_200_000) {
    issues.push({
      id: 'audit_payload_large',
      category: 'performance',
      severity: 'warning',
      title: `Estimasi ukuran halaman ${(payload.totalBytes / 1024).toFixed(0)} KB`,
      detail: 'Gunakan preset kompresi AVIF Hemat di Manajer Aset untuk menjaga kecepatan muat edge.',
      targetTab: 'media',
    });
  }

  if (issues.length === 0) {
    issues.push({
      id: 'audit_all_clear',
      category: 'performance',
      severity: 'info',
      title: 'Semua pemeriksaan Self-Debugger lulus bersih',
      detail: `Situs ${site.hostname} siap dipublikasikan dengan estimasi muatan ${(payload.totalBytes / 1024).toFixed(1)} KB.`,
      targetTab: 'canvas',
    });
  }

  return issues;
}

/**
 * Builds an isolated HTML srcDoc for executing user custom HTML/CSS/JS inside a
 * sandboxed iframe (without allow-same-origin). Forwards console.* & runtime errors
 * back to the parent DevTools via scoped postMessage channelId.
 */
export function buildSandboxedCodeSrcDoc(opts: {
  html: string;
  css: string;
  js: string;
  channelId: string;
  surfaceMode?: 'light' | 'dark';
  accentHex?: string;
  inspectMode?: boolean;
}): string {
  const safeChannel = opts.channelId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeAccent =
    opts.accentHex && /^#[0-9a-fA-F]{6}$/.test(opts.accentHex) ? opts.accentHex : '#2563EB';
  const bg = opts.surfaceMode === 'dark' ? '#0B0D11' : '#FFFFFF';
  const fg = opts.surfaceMode === 'dark' ? '#F1F5F9' : '#0F172A';
  const initialInspect = Boolean(opts.inspectMode);
  // Prevent premature </script> termination inside inline JS
  const safeJs = (opts.js || '').replace(/<\/script>/gi, '<\\/script>');
  const safeCss = (opts.css || '').replace(/<\/style>/gi, '<\\/style>');

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    :root { --vz-accent: ${safeAccent}; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: ${bg};
      color: ${fg};
      line-height: 1.6;
    }
    .__vz_inspect_box {
      position: fixed;
      pointer-events: none;
      z-index: 2147483646;
      border: 2px solid #2563EB;
      background: rgba(37, 99, 235, 0.12);
      border-radius: 3px;
      display: none;
    }
    .__vz_inspect_tip {
      position: fixed;
      pointer-events: none;
      z-index: 2147483647;
      background: #0F172A;
      color: #F8FAFC;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      line-height: 1.25;
      padding: 3px 7px;
      border-radius: 4px;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.28);
      display: none;
    }
    ${safeCss}
  </style>
  <script>
    (function () {
      var CHANNEL = "${safeChannel}";
      var inspectActive = ${initialInspect ? 'true' : 'false'};
      function serialize(arg) {
        if (arg instanceof Error) return arg.name + ": " + arg.message;
        if (typeof arg === "string") return arg;
        try { return JSON.stringify(arg); } catch (e) { return String(arg); }
      }
      function send(level, args) {
        try {
          window.parent.postMessage({
            type: "vz_sandbox_console",
            channelId: CHANNEL,
            level: level,
            message: Array.prototype.map.call(args, serialize).join(" "),
            timestamp: new Date().toISOString()
          }, "*");
        } catch (e) {}
      }
      ["log", "info", "warn", "error"].forEach(function (lvl) {
        var orig = console[lvl];
        console[lvl] = function () {
          send(lvl, arguments);
          if (orig) return orig.apply(console, arguments);
        };
      });
      window.addEventListener("error", function (ev) {
        send("error", [ev.message + " (line " + (ev.lineno || 0) + ")"]);
      });
      window.addEventListener("unhandledrejection", function (ev) {
        send("error", ["UnhandledPromiseRejection: " + serialize(ev.reason)]);
      });

      function buildSelector(el) {
        var parts = [];
        var cur = el;
        while (cur && cur.nodeType === 1 && parts.length < 5) {
          var tag = cur.tagName.toLowerCase();
          if (cur.id) {
            parts.unshift(tag + "#" + cur.id);
            break;
          }
          var cls = typeof cur.className === "string"
            ? cur.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).join(".")
            : "";
          parts.unshift(cls ? tag + "." + cls : tag);
          cur = cur.parentElement;
        }
        return parts.join(" > ");
      }

      function setupInspector() {
        var box = document.createElement("div");
        box.className = "__vz_inspect_box";
        var tip = document.createElement("div");
        tip.className = "__vz_inspect_tip";
        document.body.appendChild(box);
        document.body.appendChild(tip);

        function hideOverlay() {
          box.style.display = "none";
          tip.style.display = "none";
        }

        function updateCursor() {
          document.documentElement.style.cursor = inspectActive ? "crosshair" : "";
          if (!inspectActive) hideOverlay();
        }
        updateCursor();

        window.addEventListener("message", function (ev) {
          var data = ev && ev.data;
          if (!data || data.channelId !== CHANNEL) return;
          if (data.type === "vz_toggle_inspect") {
            inspectActive = Boolean(data.enabled);
            updateCursor();
          }
        });

        document.addEventListener("mousemove", function (ev) {
          if (!inspectActive) return;
          var target = ev.target;
          if (!target || target === box || target === tip || target === document.documentElement) {
            hideOverlay();
            return;
          }
          var rect = target.getBoundingClientRect();
          box.style.display = "block";
          box.style.top = rect.top + "px";
          box.style.left = rect.left + "px";
          box.style.width = rect.width + "px";
          box.style.height = rect.height + "px";

          var tag = target.tagName.toLowerCase();
          var idPart = target.id ? "#" + target.id : "";
          tip.textContent = tag + idPart + " · " + Math.round(rect.width) + "×" + Math.round(rect.height);
          tip.style.display = "block";
          tip.style.left = Math.max(4, Math.min(window.innerWidth - 180, rect.left)) + "px";
          tip.style.top = (rect.top > 28 ? rect.top - 24 : rect.bottom + 4) + "px";
        }, true);

        document.addEventListener("mouseleave", hideOverlay);

        document.addEventListener("click", function (ev) {
          if (!inspectActive) return;
          var target = ev.target;
          if (!target || target === box || target === tip) return;
          ev.preventDefault();
          ev.stopPropagation();

          var rect = target.getBoundingClientRect();
          var cs = window.getComputedStyle(target);
          var blockEl = target.closest ? target.closest("[data-vz-block-id]") : null;
          var classes = typeof target.className === "string"
            ? target.className.trim().split(/\\s+/).filter(Boolean).slice(0, 8)
            : [];
          var attrs = {};
          if (target.attributes) {
            for (var i = 0; i < Math.min(target.attributes.length, 10); i++) {
              var a = target.attributes[i];
              attrs[a.name] = String(a.value || "").slice(0, 120);
            }
          }
          try {
            window.parent.postMessage({
              type: "vz_sandbox_inspect",
              channelId: CHANNEL,
              element: {
                tagName: target.tagName.toLowerCase(),
                id: target.id || "",
                classes: classes,
                selector: buildSelector(target),
                textPreview: String(target.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 160),
                outerHtmlPreview: String(target.outerHTML || "").slice(0, 320),
                width: Math.round(rect.width),
                height: Math.round(rect.height),
                blockId: blockEl ? blockEl.getAttribute("data-vz-block-id") || undefined : undefined,
                attributes: attrs,
                computedStyles: {
                  display: cs.display,
                  position: cs.position,
                  color: cs.color,
                  backgroundColor: cs.backgroundColor,
                  fontSize: cs.fontSize,
                  fontFamily: cs.fontFamily,
                  padding: cs.padding,
                  margin: cs.margin,
                  borderRadius: cs.borderRadius
                },
                timestamp: new Date().toISOString()
              }
            }, "*");
          } catch (e) {}
        }, true);
      }

      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupInspector);
      } else {
        setupInspector();
      }
    })();
  </script>
</head>
<body>
  ${opts.html || '<p style="opacity:0.65;font-size:13px;">Area HTML Kustom Sandbox siap.</p>'}
  <script>
    try {
      ${safeJs}
    } catch (err) {
      console.error(err);
    }
  </script>
</body>
</html>`;
}

/**
 * Builds an isolated sandboxed iframe srcDoc for external ad slots.
 */
export function buildSandboxedAdSrcDoc(codeHtml: string, maxHeightPx: number): string {
  const clampedHeight = Math.max(60, Math.min(600, Math.floor(maxHeightPx || 120)));
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      max-height: ${clampedHeight}px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: transparent;
      font-family: system-ui, -apple-system, sans-serif;
    }
  </style>
</head>
<body>${codeHtml}</body>
</html>`;
}
