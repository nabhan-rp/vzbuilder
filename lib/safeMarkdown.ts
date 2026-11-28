import { sanitizeHref, sanitizeMediaImageUrl, sanitizeSlug } from './domainRules';

export type InlineMarkdownToken =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'strike'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; label: string; href: string }
  | { type: 'image'; alt: string; src: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; tokens: InlineMarkdownToken[] }
  | { type: 'paragraph'; tokens: InlineMarkdownToken[] }
  | { type: 'blockquote'; tokens: InlineMarkdownToken[] }
  | { type: 'unordered_list'; items: InlineMarkdownToken[][] }
  | { type: 'ordered_list'; items: Array<{ marker: string; tokens: InlineMarkdownToken[] }> }
  | { type: 'code'; language: string; code: string }
  | { type: 'image'; alt: string; src: string }
  | { type: 'table'; headers: InlineMarkdownToken[][]; rows: InlineMarkdownToken[][][] }
  | { type: 'hr' };

export function isSafeMediaOrHttpImageUrl(raw: string | undefined | null): boolean {
  return Boolean(sanitizeMediaImageUrl(raw ?? undefined));
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Parses inline Markdown syntax (images, links, inline code, bold, italic, strikethrough)
 * into safe typed tokens without ever emitting raw HTML.
 */
export function parseInlineMarkdownTokens(input: string): InlineMarkdownToken[] {
  const tokens: InlineMarkdownToken[] = [];
  if (!input) return tokens;

  const pattern =
    /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|`([^`\n]+)`|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|\*([^*\n]+)\*/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'text', text: input.slice(lastIndex, match.index) });
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      // Inline image: ![alt](src)
      const safeSrc = sanitizeMediaImageUrl(match[2]);
      if (safeSrc) {
        tokens.push({ type: 'image', alt: match[1] || 'Media', src: safeSrc });
      } else {
        tokens.push({ type: 'text', text: match[1] || '' });
      }
    } else if (match[3] !== undefined && match[4] !== undefined) {
      // Inline link: [label](href)
      const safeHref = sanitizeHref(match[4]);
      if (safeHref && safeHref !== '#') {
        tokens.push({ type: 'link', label: match[3], href: safeHref });
      } else {
        tokens.push({ type: 'text', text: match[3] });
      }
    } else if (match[5] !== undefined) {
      tokens.push({ type: 'code', text: match[5] });
    } else if (match[6] !== undefined) {
      tokens.push({ type: 'bold', text: match[6] });
    } else if (match[7] !== undefined) {
      tokens.push({ type: 'strike', text: match[7] });
    } else if (match[8] !== undefined) {
      tokens.push({ type: 'italic', text: match[8] });
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: 'text', text: input.slice(lastIndex) });
  }

  return tokens;
}

function isTableSeparatorRow(line: string): boolean {
  const cells = line
    .trim()
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableCells(line: string): InlineMarkdownToken[][] {
  return line
    .trim()
    .slice(1, -1)
    .split('|')
    .map((cell) => parseInlineMarkdownTokens(cell.trim()));
}

/**
 * Parses Markdown into safe structured blocks suitable for both React rendering
 * and Cloudflare Worker SSR fallback HTML.
 */
export function parseSafeMarkdownBlocks(text: string): MarkdownBlock[] {
  const normalized = (text || '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block ```lang ... ```
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim().slice(0, 24);
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith('```')) {
        i += 1;
      }
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Standalone image line: ![alt](url)
    const standaloneImage = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(trimmed);
    if (standaloneImage) {
      const safeSrc = sanitizeMediaImageUrl(standaloneImage[2]);
      if (safeSrc) {
        blocks.push({
          type: 'image',
          alt: standaloneImage[1] || 'Media',
          src: safeSrc,
        });
      }
      i += 1;
      continue;
    }

    // Headings (#, ##, ###)
    if (trimmed.startsWith('### ')) {
      blocks.push({
        type: 'heading',
        level: 3,
        tokens: parseInlineMarkdownTokens(trimmed.slice(4).trim()),
      });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('## ')) {
      blocks.push({
        type: 'heading',
        level: 2,
        tokens: parseInlineMarkdownTokens(trimmed.slice(3).trim()),
      });
      i += 1;
      continue;
    }
    if (trimmed.startsWith('# ')) {
      blocks.push({
        type: 'heading',
        level: 1,
        tokens: parseInlineMarkdownTokens(trimmed.slice(2).trim()),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        quoteLines.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push({
        type: 'blockquote',
        tokens: parseInlineMarkdownTokens(quoteLines.join(' ')),
      });
      continue;
    }

    // Unordered list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: InlineMarkdownToken[][] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(parseInlineMarkdownTokens(lines[i].trim().replace(/^[-*]\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'unordered_list', items });
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: Array<{ marker: string; tokens: InlineMarkdownToken[] }> = [];
      while (i < lines.length) {
        const m = /^(\d+\.)\s+(.*)$/.exec(lines[i].trim());
        if (!m) break;
        items.push({
          marker: m[1],
          tokens: parseInlineMarkdownTokens(m[2]),
        });
        i += 1;
      }
      blocks.push({ type: 'ordered_list', items });
      continue;
    }

    // Markdown pipe table
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim().startsWith('|') &&
        lines[i].trim().endsWith('|')
      ) {
        tableLines.push(lines[i].trim());
        i += 1;
      }
      if (tableLines.length >= 1) {
        const nonSeparator = tableLines.filter((l) => !isTableSeparatorRow(l));
        if (nonSeparator.length > 0) {
          const headers = parseTableCells(nonSeparator[0]);
          const rows = nonSeparator.slice(1).map((l) => parseTableCells(l));
          blocks.push({ type: 'table', headers, rows });
        }
      }
      continue;
    }

    // Default paragraph line
    blocks.push({
      type: 'paragraph',
      tokens: parseInlineMarkdownTokens(trimmed),
    });
    i += 1;
  }

  return blocks;
}

function renderInlineTokensToHtml(tokens: InlineMarkdownToken[]): string {
  return tokens
    .map((tok) => {
      switch (tok.type) {
        case 'text':
          return escapeHtmlAttr(tok.text);
        case 'bold':
          return `<strong>${escapeHtmlAttr(tok.text)}</strong>`;
        case 'italic':
          return `<em>${escapeHtmlAttr(tok.text)}</em>`;
        case 'strike':
          return `<del>${escapeHtmlAttr(tok.text)}</del>`;
        case 'code':
          return `<code style="padding:2px 5px;border-radius:4px;background:#f1f5f9;font-family:monospace;font-size:0.9em">${escapeHtmlAttr(tok.text)}</code>`;
        case 'link': {
          const isExternal = /^https?:\/\//i.test(tok.href);
          const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
          return `<a href="${escapeHtmlAttr(tok.href)}"${relAttr} style="color:var(--accent,#2563EB);text-decoration:underline">${escapeHtmlAttr(tok.label)}</a>`;
        }
        case 'image':
          return `<img src="${escapeHtmlAttr(tok.src)}" alt="${escapeHtmlAttr(tok.alt)}" loading="lazy" style="max-width:100%;border-radius:10px;margin:12px 0;display:block" />`;
      }
    })
    .join('');
}

/**
 * Renders safe, XSS-resistant HTML from Markdown for Cloudflare Worker edge fallback pages.
 */
export function renderSafeMarkdownToHtml(text: string): string {
  const blocks = parseSafeMarkdownBlocks(text);
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'heading': {
          const tag = block.level === 1 ? 'h2' : block.level === 2 ? 'h3' : 'h4';
          return `<${tag}>${renderInlineTokensToHtml(block.tokens)}</${tag}>`;
        }
        case 'paragraph':
          return `<p>${renderInlineTokensToHtml(block.tokens)}</p>`;
        case 'blockquote':
          return `<blockquote style="margin:16px 0;padding:8px 16px;border-left:3px solid #2563EB;color:#475569;font-style:italic">${renderInlineTokensToHtml(block.tokens)}</blockquote>`;
        case 'unordered_list':
          return `<ul>${block.items
            .map((item) => `<li>${renderInlineTokensToHtml(item)}</li>`)
            .join('')}</ul>`;
        case 'ordered_list':
          return `<ol>${block.items
            .map((item) => `<li>${renderInlineTokensToHtml(item.tokens)}</li>`)
            .join('')}</ol>`;
        case 'code':
          return `<pre style="padding:14px;border-radius:10px;background:#0F172A;color:#F8FAFC;overflow-x:auto;font-size:13px"><code>${escapeHtmlAttr(block.code)}</code></pre>`;
        case 'image':
          return `<figure style="margin:18px 0"><img src="${escapeHtmlAttr(block.src)}" alt="${escapeHtmlAttr(block.alt)}" loading="lazy" style="width:100%;max-height:480px;object-fit:contain;border-radius:10px;background:#F8FAFC;border:1px solid #E2E8F0" />${block.alt ? `<figcaption style="margin-top:6px;font-size:12px;color:#64748B">${escapeHtmlAttr(block.alt)}</figcaption>` : ''}</figure>`;
        case 'table':
          return `<div style="overflow-x:auto;margin:16px 0"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr>${block.headers
            .map(
              (cell) =>
                `<th style="text-align:left;padding:8px 10px;border-bottom:2px solid #CBD5E1">${renderInlineTokensToHtml(cell)}</th>`
            )
            .join('')}</tr></thead><tbody>${block.rows
            .map(
              (row) =>
                `<tr>${row
                  .map(
                    (cell) =>
                      `<td style="padding:8px 10px;border-bottom:1px solid #E2E8F0">${renderInlineTokensToHtml(cell)}</td>`
                  )
                  .join('')}</tr>`
            )
            .join('')}</tbody></table></div>`;
        case 'hr':
          return '<hr style="border:0;border-top:1px solid #E2E8F0;margin:20px 0" />';
      }
    })
    .join('\n');
}

/**
 * Generates a unique URL slug within a site's posts array so two posts never collide on /post/<slug>.
 */
export function ensureUniquePostSlug(
  desired: string,
  existingPosts: Array<{ id: string; slug: string }>,
  excludePostId?: string | null
): string {
  const base = sanitizeSlug(desired) || `post-${Date.now().toString(36)}`;
  const taken = new Set(
    existingPosts
      .filter((p) => !excludePostId || p.id !== excludePostId)
      .map((p) => p.slug.trim().toLowerCase())
  );

  if (!taken.has(base)) {
    return base;
  }

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${base.slice(0, 56)}-${suffix}`;
    if (!taken.has(candidate)) {
      return candidate;
    }
  }

  return `${base.slice(0, 48)}-${Date.now().toString(36)}`;
}
