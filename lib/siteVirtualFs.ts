import {
  DEFAULT_CUSTOM_CODE,
  detachTemplateToScratch,
  sanitizeCustomCode,
} from './templates';
import type {
  SiteBlock,
  SiteCodeEditMode,
  SiteMediaAsset,
  SiteProject,
} from './types';

export type VirtualFileLanguage = 'html' | 'css' | 'js' | 'markdown' | 'manifest';

export type VirtualFileOrigin =
  | 'page_index'
  | 'block_section'
  | 'theme_styles'
  | 'custom_script'
  | 'head_meta'
  | 'blog_post'
  | 'product_item'
  | 'site_manifest'
  | 'sparse_override';

export interface SiteVirtualFileNode {
  path: string;
  folder: string;
  name: string;
  language: VirtualFileLanguage;
  origin: VirtualFileOrigin;
  content: string;
  readOnly: boolean;
  isModified: boolean;
  byteSize: number;
  blockId?: string;
  postId?: string;
  productId?: string;
}

export interface SiteVirtualFsSnapshot {
  editMode: SiteCodeEditMode;
  files: SiteVirtualFileNode[];
  folders: string[];
  masterBytes: number;
  incrementalOverrideBytes: number;
  overrideFileCount: number;
  renderedHtml: string;
  renderedCss: string;
  renderedJs: string;
}

export interface FindReplaceOptions {
  caseSensitive?: boolean;
  wholeWord?: boolean;
  useRegex?: boolean;
}

export interface TextMatchRange {
  start: number;
  end: number;
  line: number;
  column: number;
  matchText: string;
  linePreview: string;
}

export interface VirtualFileSearchMatch {
  path: string;
  matches: TextMatchRange[];
}

function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlBody(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function unescapeHtmlBody(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

export function resolveSiteCodeEditMode(site: SiteProject): SiteCodeEditMode {
  const code = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);
  if (code.fullPageMode || code.editMode === 'pure_code') {
    return 'pure_code';
  }
  if (
    code.editMode === 'hybrid_tree' ||
    (code.enabled &&
      Boolean(
        code.html.trim() ||
          code.css.trim() ||
          code.js.trim() ||
          Object.keys(code.fileOverrides ?? {}).length > 0
      ))
  ) {
    return 'hybrid_tree';
  }
  return 'visual_blocks';
}

export function serializeBlockToVirtualHtml(block: SiteBlock, index: number): string {
  const order = String(index + 1).padStart(2, '0');
  const lines: string[] = [
    `<!-- @vz-block:id=${block.id} type=${block.type} visible=${block.visible ? 'true' : 'false'} -->`,
    `<section id="${escapeHtmlAttr(block.id)}" data-vz-block-id="${escapeHtmlAttr(block.id)}" data-vz-block-type="${escapeHtmlAttr(block.type)}" data-vz-order="${order}" class="vz-section vz-section--${escapeHtmlAttr(block.type)}">`,
  ];

  if (block.eyebrow) {
    lines.push(`  <p data-vz-field="eyebrow" class="vz-eyebrow">${escapeHtmlBody(block.eyebrow)}</p>`);
  }
  lines.push(`  <h2 data-vz-field="heading" class="vz-heading">${escapeHtmlBody(block.heading || '')}</h2>`);
  if (block.subheading) {
    lines.push(
      `  <p data-vz-field="subheading" class="vz-subheading">${escapeHtmlBody(block.subheading)}</p>`
    );
  }
  if (block.body) {
    lines.push(`  <div data-vz-field="body" class="vz-body">${escapeHtmlBody(block.body)}</div>`);
  }
  if (block.ctaLabel) {
    lines.push(
      `  <a data-vz-field="cta" class="vz-cta" href="${escapeHtmlAttr(block.ctaHref || '#')}">${escapeHtmlBody(block.ctaLabel)}</a>`
    );
  }
  if (block.items && block.items.length > 0) {
    lines.push('  <div class="vz-grid">');
    for (const item of block.items) {
      lines.push(`    <article data-vz-item-id="${escapeHtmlAttr(item.id)}" class="vz-card">`);
      if (item.meta) {
        lines.push(`      <span class="vz-card-meta">${escapeHtmlBody(item.meta)}</span>`);
      }
      lines.push(`      <h3 class="vz-card-title">${escapeHtmlBody(item.title)}</h3>`);
      lines.push(`      <p class="vz-card-desc">${escapeHtmlBody(item.description)}</p>`);
      lines.push('    </article>');
    }
    lines.push('  </div>');
  }

  lines.push('</section>');
  return lines.join('\n');
}

function extractFieldFromHtml(html: string, fieldName: string): string | null {
  const regex = new RegExp(
    `<([a-z0-9]+)[^>]*data-vz-field=["']${fieldName}["'][^>]*>([\\s\\S]*?)<\\/\\1>`,
    'i'
  );
  const match = regex.exec(html);
  if (!match) return null;
  return unescapeHtmlBody(match[2].replace(/<[^>]+>/g, '').trim());
}

function extractCtaHrefFromHtml(html: string): string | null {
  const regex = /<a[^>]*data-vz-field=["']cta["'][^>]*href=["']([^"']+)["'][^>]*>/i;
  const match = regex.exec(html);
  return match ? unescapeHtmlBody(match[1].trim()) : null;
}

export function applyHtmlFragmentToBlock(block: SiteBlock, html: string): SiteBlock {
  const next: SiteBlock = { ...block };
  const eyebrow = extractFieldFromHtml(html, 'eyebrow');
  const heading = extractFieldFromHtml(html, 'heading');
  const subheading = extractFieldFromHtml(html, 'subheading');
  const body = extractFieldFromHtml(html, 'body');
  const ctaLabel = extractFieldFromHtml(html, 'cta');
  const ctaHref = extractCtaHrefFromHtml(html);

  if (eyebrow !== null) next.eyebrow = eyebrow;
  if (heading !== null) next.heading = heading;
  if (subheading !== null) next.subheading = subheading;
  if (body !== null) next.body = body;
  if (ctaLabel !== null) next.ctaLabel = ctaLabel;
  if (ctaHref !== null) next.ctaHref = ctaHref;

  const visibleMatch = /visible=(true|false)/i.exec(html);
  if (visibleMatch) {
    next.visible = visibleMatch[1].toLowerCase() === 'true';
  }
  return next;
}

function buildSynthesizedIndexHtml(site: SiteProject, editMode: SiteCodeEditMode): string {
  const code = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);
  if (editMode === 'pure_code') {
    return (
      code.html ||
      `<!-- Pure Code DIY · ${site.hostname} -->\n<main class="vz-diy-page">\n  <h1>${escapeHtmlBody(site.name)}</h1>\n  <p>Tulis halaman penuh HTML/CSS/JS Anda di sini. Semua blok template telah dibersihkan.</p>\n</main>`
    );
  }

  const visibleBlocks = site.blocks;
  const blockSections = visibleBlocks
    .map((block, idx) => serializeBlockToVirtualHtml(block, idx))
    .join('\n\n');

  const customSnippet = code.html.trim();
  const customBlockSection = [
    '<!-- @vz-custom-html:start -->',
    customSnippet ||
      `<!-- Tambahkan widget HTML kustom di sini; blok visual di atas tetap sinkron 2 arah -->`,
    '<!-- @vz-custom-html:end -->',
  ].join('\n');

  const parts =
    code.customHtmlPlacement === 'before_blocks'
      ? [customBlockSection, blockSections]
      : [blockSections, customBlockSection];

  return [
    `<!-- VZ Code Studio · ${site.hostname} · Mode: ${editMode} -->`,
    `<main id="vz-page-root" data-service="${site.service}" data-template="${escapeHtmlAttr(site.templateId || 'scratch')}">`,
    parts.filter((p) => p.trim().length > 0).join('\n\n'),
    '</main>',
  ].join('\n');
}

function buildThemeCssFile(site: SiteProject): string {
  const code = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);
  const bgHex =
    site.advancedDesign?.customBgHex ||
    (site.theme.surfaceMode === 'dark' ? '#0B0D11' : '#FFFFFF');
  const fgHex =
    site.advancedDesign?.customTextHex ||
    (site.theme.surfaceMode === 'dark' ? '#F1F5F9' : '#0F172A');
  const radiusPx =
    site.theme.borderRadius === 'sharp'
      ? '4px'
      : site.theme.borderRadius === 'soft'
        ? '18px'
        : '10px';

  const baseTokens = [
    '/* @vz-theme-tokens:start */',
    ':root {',
    `  --vz-accent: ${site.theme.accentHex};`,
    `  --vz-bg: ${bgHex};`,
    `  --vz-fg: ${fgHex};`,
    `  --vz-radius: ${radiusPx};`,
    '}',
    '/* @vz-theme-tokens:end */',
  ].join('\n');

  const baseScaffold = [
    '.vz-section { padding: 20px 18px; border-bottom: 1px solid rgba(148, 163, 184, 0.22); }',
    '.vz-eyebrow { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--vz-accent); font-weight: 700; margin: 0 0 6px; }',
    '.vz-heading { font-size: 22px; line-height: 1.25; margin: 0 0 8px; }',
    '.vz-subheading { font-size: 14px; opacity: 0.8; margin: 0 0 12px; }',
    '.vz-cta { display: inline-block; padding: 8px 14px; border-radius: var(--vz-radius); background: var(--vz-accent); color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; }',
    '.vz-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-top: 12px; }',
    '.vz-card { border: 1px solid rgba(148, 163, 184, 0.28); border-radius: var(--vz-radius); padding: 12px; }',
    '.vz-card-meta { font-size: 11px; color: var(--vz-accent); font-weight: 600; }',
    '.vz-card-title { font-size: 14px; margin: 4px 0; }',
    '.vz-card-desc { font-size: 12px; opacity: 0.8; margin: 0; }',
  ].join('\n');

  const userCss = code.css.trim();
  return [
    baseTokens,
    '',
    '/* @vz-custom-css:start */',
    userCss || '/* Tambahkan aturan CSS kustom situs Anda di sini */',
    '/* @vz-custom-css:end */',
    '',
    '/* Base preview helper classes */',
    baseScaffold,
  ].join('\n');
}

function buildManifestText(site: SiteProject, mediaCount: number): string {
  return JSON.stringify(
    {
      schema: 'vz-builder-site-manifest/v2',
      siteId: site.id,
      name: site.name,
      hostname: site.hostname,
      service: site.service,
      creationMode: site.creationMode ?? 'template',
      templateId: site.templateId ?? null,
      editMode: resolveSiteCodeEditMode(site),
      counts: {
        blocks: site.blocks.length,
        posts: site.posts.length,
        products: site.products.length,
        media: mediaCount,
        sparseOverrides: Object.keys(site.customCode?.fileOverrides ?? {}).length,
      },
      storageStrategy: 'master_data_plus_incremental_byte_delta',
    },
    null,
    2
  );
}

/**
 * Materializes a deterministic AI-Studio / VZ-Games-style Virtual File Tree directly
 * from Master Site Data + sparse `customCode.fileOverrides` (incremental bytes only).
 */
export function buildSiteVirtualFileTree(
  site: SiteProject,
  allMedia: SiteMediaAsset[] = []
): SiteVirtualFsSnapshot {
  const editMode = resolveSiteCodeEditMode(site);
  const code = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);
  const files: SiteVirtualFileNode[] = [];
  const siteMediaCount = allMedia.filter(
    (m) => !m.deletedAt && (m.siteId === site.id || m.siteId === 'account_shared')
  ).length;

  const pushFile = (node: Omit<SiteVirtualFileNode, 'folder' | 'name' | 'byteSize'>) => {
    const cleanPath = node.path.replace(/^\/+/, '');
    const segments = cleanPath.split('/');
    const name = segments[segments.length - 1] || cleanPath;
    const folder = segments.length > 1 ? segments.slice(0, -1).join('/') : '/';
    files.push({
      ...node,
      path: cleanPath,
      folder,
      name,
      byteSize: utf8Bytes(node.content),
    });
  };

  // 1. Primary Page Entrypoint
  const indexHtmlContent = buildSynthesizedIndexHtml(site, editMode);
  pushFile({
    path: 'src/pages/index.html',
    language: 'html',
    origin: 'page_index',
    content: indexHtmlContent,
    readOnly: false,
    isModified: Boolean(code.html.trim()),
  });

  // 2. Live Block Component Files (visible in visual_blocks & hybrid_tree modes)
  if (editMode !== 'pure_code') {
    site.blocks.forEach((block, idx) => {
      const order = String(idx + 1).padStart(2, '0');
      const safeId = block.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28) || `b${idx + 1}`;
      const path = `src/blocks/${order}-${block.type}-${safeId}.html`;
      const content = serializeBlockToVirtualHtml(block, idx);
      pushFile({
        path,
        language: 'html',
        origin: 'block_section',
        content,
        readOnly: false,
        isModified: false,
        blockId: block.id,
      });
    });
  }

  // 3. Theme & Custom CSS
  const themeCssContent = buildThemeCssFile(site);
  pushFile({
    path: 'src/styles/theme.css',
    language: 'css',
    origin: 'theme_styles',
    content: themeCssContent,
    readOnly: false,
    isModified: Boolean(code.css.trim()),
  });

  // 4. Sandbox Script
  const mainJsContent =
    code.js ||
    `// Sandbox JS · ${site.hostname}\nconsole.log("VZ Code Studio aktif untuk ${site.hostname}");\n`;
  pushFile({
    path: 'src/scripts/main.js',
    language: 'js',
    origin: 'custom_script',
    content: mainJsContent,
    readOnly: false,
    isModified: Boolean(code.js.trim()),
  });

  // 5. Head Meta & JSON-LD
  const headMetaContent =
    code.headMeta ||
    `<!-- Meta & JSON-LD untuk ${site.hostname} -->\n<meta name="theme-color" content="${site.theme.accentHex}" />`;
  pushFile({
    path: 'src/head/meta-jsonld.html',
    language: 'html',
    origin: 'head_meta',
    content: headMetaContent,
    readOnly: false,
    isModified: Boolean(code.headMeta.trim()),
  });

  // 6. Content Files (Posts for Go-Blog / Products for VZ Business)
  if (site.service === 'blog' && site.posts.length > 0) {
    site.posts.slice(0, 12).forEach((post) => {
      const slug = post.slug.replace(/[^a-z0-9-_]/gi, '-').slice(0, 40) || post.id;
      const mdContent = [
        '---',
        `title: "${post.title.replace(/"/g, '\\"')}"`,
        `slug: "${post.slug}"`,
        `status: "${post.status}"`,
        `author: "${post.authorName}"`,
        '---',
        '',
        post.content,
      ].join('\n');
      pushFile({
        path: `content/posts/${slug}.md`,
        language: 'markdown',
        origin: 'blog_post',
        content: mdContent,
        readOnly: false,
        isModified: false,
        postId: post.id,
      });
    });
  }

  if (site.service === 'business' && site.products.length > 0) {
    site.products.slice(0, 12).forEach((prod) => {
      const safeSku = prod.sku.toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 32) || prod.id;
      pushFile({
        path: `content/products/${safeSku}.jsonl.txt`,
        language: 'manifest',
        origin: 'product_item',
        content: JSON.stringify(
          {
            id: prod.id,
            sku: prod.sku,
            name: prod.name,
            category: prod.category,
            priceIdr: prod.priceIdr,
            stock: prod.stock,
            status: prod.status,
            summary: prod.summary,
          },
          null,
          2
        ),
        readOnly: true,
        isModified: false,
        productId: prod.id,
      });
    });
  }

  // 7. Site Manifest (Read-only master metadata, .jsonl.txt per project convention)
  pushFile({
    path: 'config/site.manifest.jsonl.txt',
    language: 'manifest',
    origin: 'site_manifest',
    content: buildManifestText(site, siteMediaCount),
    readOnly: true,
    isModified: false,
  });

  // 8. Sparse user custom override files (stored as incremental byte overrides)
  const overrides = code.fileOverrides ?? {};
  const overridePaths = Object.keys(overrides).sort();
  let incrementalOverrideBytes =
    utf8Bytes(code.html) + utf8Bytes(code.css) + utf8Bytes(code.js) + utf8Bytes(code.headMeta);

  for (const overridePath of overridePaths) {
    const content = overrides[overridePath] ?? '';
    incrementalOverrideBytes += utf8Bytes(content);
    const ext = overridePath.split('.').pop()?.toLowerCase() ?? '';
    const language: VirtualFileLanguage =
      ext === 'css'
        ? 'css'
        : ext === 'js' || ext === 'ts'
          ? 'js'
          : ext === 'md'
            ? 'markdown'
            : ext === 'txt'
              ? 'manifest'
              : 'html';
    pushFile({
      path: overridePath,
      language,
      origin: 'sparse_override',
      content,
      readOnly: false,
      isModified: true,
    });
  }

  const folders = Array.from(new Set(files.map((f) => f.folder))).sort();
  const masterBytes = files
    .filter((f) => f.origin !== 'sparse_override')
    .reduce((acc, f) => acc + f.byteSize, 0);

  // Build effective sandbox preview bundle that mirrors actual page composition
  const extraOverrideHtml = overridePaths
    .filter((p) => p.endsWith('.html'))
    .map((p) => `<!-- ${p} -->\n${overrides[p]}`)
    .join('\n');
  const extraOverrideCss = overridePaths
    .filter((p) => p.endsWith('.css'))
    .map((p) => overrides[p])
    .join('\n');
  const extraOverrideJs = overridePaths
    .filter((p) => p.endsWith('.js'))
    .map((p) => overrides[p])
    .join('\n');

  const renderedHtml = [indexHtmlContent, extraOverrideHtml].filter(Boolean).join('\n\n');
  const renderedCss = [themeCssContent, extraOverrideCss].filter(Boolean).join('\n\n');
  const renderedJs = [code.js, extraOverrideJs].filter(Boolean).join('\n\n');

  return {
    editMode,
    files,
    folders,
    masterBytes,
    incrementalOverrideBytes,
    overrideFileCount: overridePaths.length,
    renderedHtml,
    renderedCss,
    renderedJs,
  };
}

/**
 * Bidirectional writer: edits to virtual files sync cleanly back to Master Site Data
 * (`site.blocks`, `site.posts`, `site.theme`, `site.customCode`) without order-dependent
 * overwrites between Visual Blocks and Code Studio!
 */
export function applyVirtualFileEditToSite(
  site: SiteProject,
  filePath: string,
  nextContent: string
): SiteProject {
  const cleanPath = filePath.trim().replace(/^\/+/, '');
  const nowIso = new Date().toISOString();
  const prevCode = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);
  const editMode = resolveSiteCodeEditMode(site);

  // 1. Block section file -> 2-way sync directly into matching SiteBlock!
  if (cleanPath.startsWith('src/blocks/')) {
    const idCommentMatch = /@vz-block:id=([^\s]+)/.exec(nextContent);
    const attrMatch = /data-vz-block-id=["']([^"']+)["']/.exec(nextContent);
    const targetBlockId = idCommentMatch?.[1] ?? attrMatch?.[1] ?? null;

    const updatedBlocks = site.blocks.map((block, idx) => {
      const order = String(idx + 1).padStart(2, '0');
      const safeId = block.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28) || `b${idx + 1}`;
      const expectedPath = `src/blocks/${order}-${block.type}-${safeId}.html`;
      if (block.id === targetBlockId || expectedPath === cleanPath) {
        return applyHtmlFragmentToBlock(block, nextContent);
      }
      return block;
    });

    return {
      ...site,
      blocks: updatedBlocks,
      updatedAt: nowIso,
    };
  }

  // 2. Primary index page -> handles both Pure Code DIY and Hybrid 2-way sync!
  if (cleanPath === 'src/pages/index.html') {
    if (editMode === 'pure_code') {
      return {
        ...site,
        creationMode: 'scratch_code',
        customCode: {
          ...prevCode,
          enabled: true,
          fullPageMode: true,
          editMode: 'pure_code',
          html: nextContent.slice(0, 30_000),
        },
        updatedAt: nowIso,
      };
    }

    // Sync any inline edited blocks back into site.blocks
    let nextBlocks = site.blocks;
    const sectionRegex =
      /<section[^>]*data-vz-block-id=["']([^"']+)["'][^>]*>[\s\S]*?<\/section>/gi;
    let secMatch: RegExpExecArray | null;
    const patchedById = new Map<string, string>();
    while ((secMatch = sectionRegex.exec(nextContent)) !== null) {
      patchedById.set(secMatch[1], secMatch[0]);
    }
    if (patchedById.size > 0) {
      nextBlocks = site.blocks.map((block) => {
        const frag = patchedById.get(block.id);
        return frag ? applyHtmlFragmentToBlock(block, frag) : block;
      });
    }

    // Extract custom HTML region between markers (if present)
    const customMatch =
      /<!--\s*@vz-custom-html:start\s*-->([\s\S]*?)<!--\s*@vz-custom-html:end\s*-->/i.exec(
        nextContent
      );
    let nextCustomHtml = prevCode.html;
    if (customMatch) {
      const extracted = customMatch[1].trim();
      const isPlaceholderOnly = /^<!--[\s\S]*?-->$/.test(extracted);
      nextCustomHtml = isPlaceholderOnly ? '' : extracted.slice(0, 30_000);
    } else if (patchedById.size === 0) {
      // User replaced whole index with custom markup while in hybrid mode
      nextCustomHtml = nextContent.slice(0, 30_000);
    }

    const hasCustomCode = Boolean(
      nextCustomHtml.trim() ||
        prevCode.css.trim() ||
        prevCode.js.trim() ||
        Object.keys(prevCode.fileOverrides ?? {}).length > 0
    );

    return {
      ...site,
      blocks: nextBlocks,
      customCode: {
        ...prevCode,
        enabled: hasCustomCode ? true : prevCode.enabled,
        fullPageMode: false,
        editMode: hasCustomCode ? 'hybrid_tree' : 'visual_blocks',
        html: nextCustomHtml,
      },
      updatedAt: nowIso,
    };
  }

  // 3. Theme CSS -> sync custom CSS section + --vz-accent token back to site.theme
  if (cleanPath === 'src/styles/theme.css') {
    const accentMatch = /--vz-accent:\s*(#[0-9a-fA-F]{6})/.exec(nextContent);
    const customCssMatch =
      /\/\*\s*@vz-custom-css:start\s*\*\/([\s\S]*?)\/\*\s*@vz-custom-css:end\s*\*\//i.exec(
        nextContent
      );
    const extractedCss = customCssMatch ? customCssMatch[1].trim() : nextContent.trim();
    const isCommentOnly = /^\/\*[\s\S]*?\*\/$/.test(extractedCss);
    const cleanCss = isCommentOnly ? '' : extractedCss.slice(0, 20_000);

    return {
      ...site,
      theme: accentMatch
        ? { ...site.theme, accentHex: accentMatch[1] }
        : site.theme,
      customCode: {
        ...prevCode,
        enabled: cleanCss ? true : prevCode.enabled,
        editMode:
          editMode === 'pure_code'
            ? 'pure_code'
            : cleanCss
              ? 'hybrid_tree'
              : prevCode.editMode,
        css: cleanCss,
      },
      updatedAt: nowIso,
    };
  }

  // 4. Sandbox JS
  if (cleanPath === 'src/scripts/main.js') {
    const cleanJs = nextContent.slice(0, 20_000);
    return {
      ...site,
      customCode: {
        ...prevCode,
        enabled: true,
        editMode: editMode === 'pure_code' ? 'pure_code' : 'hybrid_tree',
        js: cleanJs,
      },
      updatedAt: nowIso,
    };
  }

  // 5. Head Meta & JSON-LD
  if (cleanPath === 'src/head/meta-jsonld.html') {
    return {
      ...site,
      customCode: {
        ...prevCode,
        headMeta: nextContent.slice(0, 10_000),
      },
      updatedAt: nowIso,
    };
  }

  // 6. Blog Post Markdown 2-way sync
  if (cleanPath.startsWith('content/posts/') && cleanPath.endsWith('.md')) {
    const slugFromPath = cleanPath.replace(/^content\/posts\//, '').replace(/\.md$/, '');
    const frontmatterMatch = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(nextContent);
    const bodyText = frontmatterMatch ? frontmatterMatch[2].trim() : nextContent.trim();
    const titleMatch = frontmatterMatch
      ? /title:\s*"([^"]+)"/.exec(frontmatterMatch[1])
      : null;

    const updatedPosts = site.posts.map((post) => {
      const normalized = post.slug.replace(/[^a-z0-9-_]/gi, '-').slice(0, 40) || post.id;
      if (normalized === slugFromPath) {
        return {
          ...post,
          title: titleMatch ? titleMatch[1].replace(/\\"/g, '"') : post.title,
          content: bodyText,
          updatedAt: nowIso,
        };
      }
      return post;
    });

    return {
      ...site,
      posts: updatedPosts,
      updatedAt: nowIso,
    };
  }

  // 7. Sparse custom file override (stored strictly as incremental delta in customCode.fileOverrides)
  const safeOverridePath = cleanPath
    .replace(/\.\.+/g, '')
    .replace(/[^a-zA-Z0-9_./-]/g, '')
    .slice(0, 96);
  if (!safeOverridePath || safeOverridePath.startsWith('config/')) {
    return site;
  }

  const nextOverrides = {
    ...(prevCode.fileOverrides ?? {}),
    [safeOverridePath]: nextContent.slice(0, 20_000),
  };

  return {
    ...site,
    customCode: {
      ...prevCode,
      enabled: true,
      editMode: editMode === 'pure_code' ? 'pure_code' : 'hybrid_tree',
      fileOverrides: nextOverrides,
    },
    updatedAt: nowIso,
  };
}

export function deleteVirtualCustomFile(site: SiteProject, filePath: string): SiteProject {
  const prevCode = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);
  const overrides = { ...(prevCode.fileOverrides ?? {}) };
  if (!(filePath in overrides)) return site;
  delete overrides[filePath];
  return {
    ...site,
    customCode: {
      ...prevCode,
      fileOverrides: overrides,
    },
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Explicit mode switcher eliminating any ambiguity between:
 * - `visual_blocks`: Template & Visual Blocks primary mode (tree reflects blocks live)
 * - `hybrid_tree`: Visual Blocks + Custom HTML/CSS/JS coexisting side by side
 * - `pure_code`: Pure Code DIY (clears template blocks cleanly so user owns 100% HTML/CSS/JS)
 */
export function switchSiteCodeEditMode(
  site: SiteProject,
  targetMode: SiteCodeEditMode
): SiteProject {
  const nowIso = new Date().toISOString();
  const prevCode = sanitizeCustomCode(site.customCode, DEFAULT_CUSTOM_CODE);

  if (targetMode === 'pure_code') {
    const detached = detachTemplateToScratch(site, 'scratch_code', {
      clearBlocks: true,
      hideChrome: true,
    });
    const starterHtml =
      prevCode.html.trim() ||
      `<main class="vz-diy-page">\n  <h1>${escapeHtmlBody(site.name)}</h1>\n  <p>Halaman Pure Code DIY untuk ${escapeHtmlBody(site.hostname)}. Seluruh blok template telah dibersihkan.</p>\n</main>`;
    return {
      ...detached,
      customCode: {
        ...sanitizeCustomCode(detached.customCode, DEFAULT_CUSTOM_CODE),
        enabled: true,
        fullPageMode: true,
        editMode: 'pure_code',
        html: starterHtml,
      },
      updatedAt: nowIso,
    };
  }

  if (targetMode === 'hybrid_tree') {
    return {
      ...site,
      creationMode: site.templateId ? 'template' : 'scratch_blocks',
      customCode: {
        ...prevCode,
        enabled: true,
        fullPageMode: false,
        editMode: 'hybrid_tree',
      },
      updatedAt: nowIso,
    };
  }

  // visual_blocks
  return {
    ...site,
    creationMode: site.templateId ? 'template' : 'scratch_blocks',
    customCode: {
      ...prevCode,
      fullPageMode: false,
      editMode: 'visual_blocks',
    },
    updatedAt: nowIso,
  };
}

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchRegex(query: string, opts: FindReplaceOptions = {}): RegExp | null {
  if (!query) return null;
  let pattern = opts.useRegex ? query : escapeRegExp(query);
  if (opts.wholeWord) {
    pattern = `\\b(?:${pattern})\\b`;
  }
  const flags = opts.caseSensitive ? 'g' : 'gi';
  try {
    return new RegExp(pattern, flags);
  } catch {
    return null;
  }
}

export function findMatchesInText(
  content: string,
  query: string,
  opts: FindReplaceOptions = {}
): TextMatchRange[] {
  const regex = buildSearchRegex(query, opts);
  if (!regex) return [];
  const matches: TextMatchRange[] = [];
  const lines = content.split('\n');
  let match: RegExpExecArray | null;
  let guard = 0;

  while ((match = regex.exec(content)) !== null && guard < 1000) {
    guard++;
    const matchText = match[0];
    if (matchText.length === 0) {
      regex.lastIndex += 1;
      continue;
    }
    const start = match.index;
    const end = start + matchText.length;
    const prefix = content.slice(0, start);
    const prefixLines = prefix.split('\n');
    const line = prefixLines.length;
    const column = prefixLines[prefixLines.length - 1].length + 1;
    matches.push({
      start,
      end,
      line,
      column,
      matchText,
      linePreview: (lines[line - 1] ?? '').trim().slice(0, 120),
    });
  }
  return matches;
}

export function replaceInText(
  content: string,
  query: string,
  replacement: string,
  opts: FindReplaceOptions & { replaceAll?: boolean; matchIndex?: number } = {}
): { nextContent: string; replacedCount: number } {
  const matches = findMatchesInText(content, query, opts);
  if (matches.length === 0) {
    return { nextContent: content, replacedCount: 0 };
  }
  if (opts.replaceAll) {
    const regex = buildSearchRegex(query, opts);
    if (!regex) return { nextContent: content, replacedCount: 0 };
    const nextContent = content.replace(regex, replacement);
    return { nextContent, replacedCount: matches.length };
  }
  const idx = Math.max(0, Math.min(matches.length - 1, opts.matchIndex ?? 0));
  const target = matches[idx];
  const nextContent = content.slice(0, target.start) + replacement + content.slice(target.end);
  return { nextContent, replacedCount: 1 };
}

export function findMatchesAcrossVirtualFiles(
  files: readonly SiteVirtualFileNode[],
  query: string,
  opts: FindReplaceOptions = {}
): VirtualFileSearchMatch[] {
  if (!query) return [];
  const results: VirtualFileSearchMatch[] = [];
  for (const file of files) {
    const matches = findMatchesInText(file.content, query, opts);
    if (matches.length > 0) {
      results.push({ path: file.path, matches });
    }
  }
  return results;
}
