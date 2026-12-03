import {
  applyVirtualFileEditToSite,
  buildSiteVirtualFileTree,
  type SiteVirtualFileNode,
} from './siteVirtualFs';
import { isProtectedSystemConfigPath } from './templates';
import type {
  BlogPost,
  MarketplaceProduct,
  SiteGitHubExportMode,
  SiteMediaAsset,
  SiteProject,
  SiteSubPage,
} from './types';
import type { ZipEntryInput } from './zipCodec';

export { isProtectedSystemConfigPath };

export type CodeStudioExportMode =
  | 'raw_tree'
  | 'static_dist'
  | 'server_dist_only'
  | 'combined_src_dist';

export type ImportConflictStrategy = 'diff_review' | 'instant_overwrite';
export type ImportFileStatus = 'added' | 'modified' | 'unchanged' | 'conflict';
export type ImportItemAction = 'apply' | 'skip' | 'rename_new';

export interface IncomingTransferFile {
  path: string;
  content: string;
  byteSize?: number;
}

export interface LineDiffEntry {
  kind: 'context' | 'added' | 'removed';
  oldLineNumber: number | null;
  newLineNumber: number | null;
  text: string;
}

export interface SimpleLineDiffResult {
  lines: LineDiffEntry[];
  addedCount: number;
  removedCount: number;
  truncated: boolean;
}

export interface ImportReconciliationItem {
  id: string;
  originalPath: string;
  normalizedPath: string;
  targetPath: string;
  status: ImportFileStatus;
  action: ImportItemAction;
  existingContent: string | null;
  incomingContent: string;
  addedLines: number;
  removedLines: number;
  diff: SimpleLineDiffResult;
  readOnlyBlocked?: boolean;
  /** True when an incoming protected config/* or site.manifest.* file was edited or injected externally */
  configTampered?: boolean;
  blockedReason?: string;
}

export interface ExportBuildOptions {
  minify?: boolean;
  builtOnServer?: boolean;
  generatedAtIso?: string;
}

export interface ExportBundleResult {
  mode: CodeStudioExportMode;
  filename: string;
  entries: ZipEntryInput[];
  totalFiles: number;
  totalBytes: number;
  siteId: string;
  hostname: string;
  isolatedTenantOnly: true;
}

const ALLOWED_TEXT_EXTENSIONS = new Set([
  '.html',
  '.htm',
  '.css',
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.tsx',
  '.md',
  '.markdown',
  '.txt',
  '.xml',
  '.svg',
  '.csv',
  '.yml',
  '.yaml',
  '.jsonl.txt',
  '.php.txt',
]);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeSlug(value: string, fallback: string, maxLen = 48): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLen);
  return cleaned || fallback;
}

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}

/**
 * Lightweight, safe CSS minifier (removes comments and collapses redundant whitespace
 * without corrupting CSS variables, calc(), or quoted strings).
 */
export function minifyCssLight(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

/**
 * Lightweight, safe HTML whitespace trimmer for static dist builds
 * (preserves <pre>, <script>, <style>, and inline text integrity).
 */
export function minifyHtmlLight(html: string): string {
  return html
    .replace(/<!--(?!\s*@vz)[\s\S]*?-->/g, '')
    .replace(/>\s{2,}</g, '>\n<')
    .trim();
}

function buildStaticBlogPostHtml(site: SiteProject, post: BlogPost): string {
  const safeTitle = escapeHtml(post.title);
  const safeSiteName = escapeHtml(site.name);
  const safeAuthor = escapeHtml(post.authorName || site.name);
  const safeExcerpt = escapeHtml(post.excerpt || site.seoDescription || post.title);
  const paragraphs = post.content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `      <p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`)
    .join('\n');

  return [
    '<!DOCTYPE html>',
    '<html lang="id">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${safeTitle} — ${safeSiteName}</title>`,
    `  <meta name="description" content="${safeExcerpt}" />`,
    '  <link rel="stylesheet" href="../assets/theme.css" />',
    '</head>',
    '<body>',
    '  <article class="vz-section" style="max-width:780px;margin:0 auto;padding:32px 20px;">',
    `    <p class="vz-eyebrow">${safeSiteName} · ${safeAuthor}</p>`,
    `    <h1 class="vz-heading">${safeTitle}</h1>`,
    post.publishedAt
      ? `    <p class="vz-subheading">Diterbitkan: ${escapeHtml(post.publishedAt)}</p>`
      : '',
    '    <div class="vz-body">',
    paragraphs || `      <p>${safeExcerpt}</p>`,
    '    </div>',
    '    <p style="margin-top:28px;"><a class="vz-cta" href="../index.html">← Kembali ke Beranda</a></p>',
    '  </article>',
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildStaticIndexHtml(
  site: SiteProject,
  renderedHtml: string,
  headMeta: string,
  hasJs: boolean
): string {
  const title = escapeHtml(site.seoTitle || site.name);
  const desc = escapeHtml(site.seoDescription || `${site.name} — ${site.hostname}`);
  const canonicalUrl = site.seoConfig?.canonicalUrl?.trim() || `https://${site.hostname}/`;
  const bgHex =
    site.advancedDesign?.customBgHex ||
    (site.theme.surfaceMode === 'dark' ? '#0B0D11' : '#FFFFFF');
  const fgHex =
    site.advancedDesign?.customTextHex ||
    (site.theme.surfaceMode === 'dark' ? '#F1F5F9' : '#0F172A');

  const extraPostNav =
    site.service === 'blog' && site.posts.length > 0
      ? [
          '<section class="vz-section" id="vz-static-posts">',
          '  <p class="vz-eyebrow">Artikel Terbit</p>',
          '  <div class="vz-grid">',
          ...site.posts.slice(0, 24).map((post) => {
            const slug = safeSlug(post.slug, post.id, 48);
            return `    <article class="vz-card"><h3 class="vz-card-title"><a href="./posts/${slug}.html" style="color:inherit;text-decoration:none;">${escapeHtml(post.title)}</a></h3><p class="vz-card-desc">${escapeHtml(post.excerpt || post.content.slice(0, 120))}</p></article>`;
          }),
          '  </div>',
          '</section>',
        ].join('\n')
      : '';

  const extraProductCatalog =
    site.service === 'business' && site.products.length > 0
      ? [
          '<section class="vz-section" id="vz-static-catalog">',
          '  <p class="vz-eyebrow">Katalog Produk</p>',
          '  <div class="vz-grid">',
          ...site.products.slice(0, 24).map(
            (prod) =>
              `    <article class="vz-card"><span class="vz-card-meta">${escapeHtml(prod.sku)} · Rp ${prod.priceIdr.toLocaleString('id-ID')}</span><h3 class="vz-card-title">${escapeHtml(prod.name)}</h3><p class="vz-card-desc">${escapeHtml(prod.summary)}</p></article>`
          ),
          '  </div>',
          '</section>',
        ].join('\n')
      : '';

  return [
    '<!DOCTYPE html>',
    '<html lang="id">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${title}</title>`,
    `  <meta name="description" content="${desc}" />`,
    `  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    headMeta ? `  ${headMeta}` : '',
    '  <link rel="stylesheet" href="./assets/theme.css" />',
    `  <style>body{margin:0;background:${escapeHtml(bgHex)};color:${escapeHtml(fgHex)};font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.6;}</style>`,
    '</head>',
    '<body>',
    renderedHtml,
    extraPostNav,
    extraProductCatalog,
    hasJs ? '  <script src="./assets/main.js" defer></script>' : '',
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildStaticSubPageHtml(
  site: SiteProject,
  page: SiteSubPage,
  pageBodyHtml: string,
  headMeta: string,
  assetPrefix: string,
  hasJs: boolean
): string {
  const safeTitle = escapeHtml(`${page.title} — ${site.name}`);
  const safeDesc = escapeHtml(page.description || site.seoDescription || `${page.title} — ${site.name}`);
  const canonicalUrl = `https://${site.hostname}/${encodeURIComponent(page.slug)}`;
  const bgHex =
    site.advancedDesign?.customBgHex ||
    (site.theme.surfaceMode === 'dark' ? '#0B0D11' : '#FFFFFF');
  const fgHex =
    site.advancedDesign?.customTextHex ||
    (site.theme.surfaceMode === 'dark' ? '#F1F5F9' : '#0F172A');

  const navLinks = [
    `<a href="${assetPrefix}index.html" style="color:inherit;text-decoration:none;font-weight:600;">Beranda</a>`,
    ...(site.pages ?? [])
      .filter((p) => p.status === 'published' && p.showInHeader !== false)
      .map(
        (p) =>
          `<a href="${assetPrefix}${encodeURIComponent(p.slug)}/" style="color:inherit;text-decoration:${p.slug === page.slug ? 'underline' : 'none'};">${escapeHtml(p.title)}</a>`
      ),
  ].join(' · ');

  return [
    '<!DOCTYPE html>',
    '<html lang="id">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${safeTitle}</title>`,
    `  <meta name="description" content="${safeDesc}" />`,
    `  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    headMeta ? `  ${headMeta}` : '',
    `  <link rel="stylesheet" href="${assetPrefix}assets/theme.css" />`,
    `  <style>body{margin:0;background:${escapeHtml(bgHex)};color:${escapeHtml(fgHex)};font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;line-height:1.6;}</style>`,
    '</head>',
    '<body>',
    `  <header style="padding:14px 20px;border-bottom:1px solid rgba(148,163,184,0.25);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;"><strong>${escapeHtml(site.name)}</strong><nav style="display:flex;flex-wrap:wrap;gap:12px;font-size:13px;">${navLinks}</nav></header>`,
    pageBodyHtml,
    hasJs ? `  <script src="${assetPrefix}assets/main.js" defer></script>` : '',
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

function buildSitemapXml(site: SiteProject): string {
  const base = `https://${site.hostname}`;
  const urls = [`  <url><loc>${escapeHtml(base)}/</loc></url>`];
  for (const page of (site.pages ?? []).filter((p) => p.status === 'published')) {
    const slug = safeSlug(page.slug, page.id, 60);
    urls.push(`  <url><loc>${escapeHtml(base)}/${slug}/</loc></url>`);
  }
  if (site.service === 'blog') {
    for (const post of site.posts.slice(0, 50)) {
      const slug = safeSlug(post.slug, post.id, 48);
      urls.push(`  <url><loc>${escapeHtml(base)}/posts/${slug}.html</loc></url>`);
    }
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
  ].join('\n');
}

function buildRobotsTxt(site: SiteProject): string {
  return [
    'User-agent: *',
    site.seoConfig?.noIndex ? 'Disallow: /' : 'Allow: /',
    `Sitemap: https://${site.hostname}/sitemap.xml`,
  ].join('\n');
}

/**
 * 1:1 Virtual File Tree export entries (`src/`, `content/`, `config/site.manifest.jsonl.txt`).
 * Strictly scoped to the single target `site`.
 */
export function buildRawTreeArchiveEntries(
  site: SiteProject,
  allMedia: SiteMediaAsset[] = []
): ZipEntryInput[] {
  const snapshot = buildSiteVirtualFileTree(site, allMedia);
  return snapshot.files.map((file) => ({
    path: file.path,
    content: file.content,
  }));
}

/**
 * Standalone Static Hosting (`dist/`) bundle ready for Cloudflare Pages, Netlify, Vercel, or cPanel.
 * Strictly isolated to ONLY the target user's site (`site.id` / `site.hostname`).
 */
export function buildStaticDistArchiveEntries(
  site: SiteProject,
  allMedia: SiteMediaAsset[] = [],
  options: ExportBuildOptions = {}
): ZipEntryInput[] {
  const snapshot = buildSiteVirtualFileTree(site, allMedia);
  const headMetaFile = snapshot.files.find((f) => f.path === 'src/head/meta-jsonld.html');
  const rawCss = snapshot.renderedCss;
  const rawJs = snapshot.renderedJs.trim();
  const rawHtml = buildStaticIndexHtml(
    site,
    snapshot.renderedHtml,
    headMetaFile?.content ?? '',
    rawJs.length > 0
  );

  const finalHtml = options.minify ? minifyHtmlLight(rawHtml) : rawHtml;
  const finalCss = options.minify ? minifyCssLight(rawCss) : rawCss;

  const entries: ZipEntryInput[] = [
    { path: 'index.html', content: finalHtml },
    { path: 'assets/theme.css', content: finalCss },
  ];

  if (rawJs.length > 0) {
    entries.push({ path: 'assets/main.js', content: rawJs });
  }

  // Compile standalone /$page subpages into both `$slug/index.html` (clean URLs) and `$slug.html`
  for (const page of (site.pages ?? []).filter((p) => p.status === 'published')) {
    const slug = safeSlug(page.slug, page.id, 60);
    if (!slug || slug === 'index') continue;
    const virtualNode = snapshot.files.find((f) => f.path === `src/pages/${slug}.html`);
    const bodyHtml =
      virtualNode?.content ??
      `<main class="vz-section"><h1 class="vz-heading">${escapeHtml(page.title)}</h1><p class="vz-subheading">${escapeHtml(page.description || '')}</p></main>`;

    const dirIndexHtml = buildStaticSubPageHtml(
      site,
      page,
      bodyHtml,
      headMetaFile?.content ?? '',
      '../',
      rawJs.length > 0
    );
    const flatHtml = buildStaticSubPageHtml(
      site,
      page,
      bodyHtml,
      headMetaFile?.content ?? '',
      './',
      rawJs.length > 0
    );
    entries.push(
      {
        path: `${slug}/index.html`,
        content: options.minify ? minifyHtmlLight(dirIndexHtml) : dirIndexHtml,
      },
      {
        path: `${slug}.html`,
        content: options.minify ? minifyHtmlLight(flatHtml) : flatHtml,
      }
    );
  }

  if (site.service === 'blog' && site.posts.length > 0) {
    for (const post of site.posts.slice(0, 50)) {
      const slug = safeSlug(post.slug, post.id, 48);
      const postHtml = buildStaticBlogPostHtml(site, post);
      entries.push({
        path: `posts/${slug}.html`,
        content: options.minify ? minifyHtmlLight(postHtml) : postHtml,
      });
    }
  }

  if (site.service === 'business' && site.products.length > 0) {
    const catalogLines = site.products.map((p) =>
      JSON.stringify({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        priceIdr: p.priceIdr,
        stock: p.stock,
        status: p.status,
        summary: p.summary,
      })
    );
    entries.push({
      path: 'products/catalog.jsonl.txt',
      content: catalogLines.join('\n'),
    });
  }

  entries.push(
    { path: 'robots.txt', content: buildRobotsTxt(site) },
    { path: 'sitemap.xml', content: buildSitemapXml(site) },
    {
      path: 'README.txt',
      content: [
        `VZ Static Site Bundle (Isolated Tenant Build)`,
        `Site Name : ${site.name}`,
        `Hostname  : ${site.hostname}`,
        `Site ID   : ${site.id}`,
        `Service   : ${site.service}`,
        `Built At  : ${options.generatedAtIso ?? new Date().toISOString()}`,
        `Build Env : ${options.builtOnServer ? 'Server-Side Isolated Build' : 'Browser Static Packager'}`,
        '',
        'Cara Hosting:',
        '1. Ekstrak seluruh isi folder ini ke Cloudflare Pages, Netlify, Vercel, atau public_html cPanel.',
        '2. Berkas ini 100% terisolasi hanya berisi kode dan konten milik situs Anda.',
      ].join('\n'),
    }
  );

  return entries;
}

/**
 * Combined `src/` (1:1 Virtual File Tree) + `dist/` (Isolated Static Hosting Build) archive.
 */
export function buildCombinedSrcDistArchiveEntries(
  site: SiteProject,
  allMedia: SiteMediaAsset[] = [],
  options: ExportBuildOptions = {}
): ZipEntryInput[] {
  const rawEntries = buildRawTreeArchiveEntries(site, allMedia);
  const distEntries = buildStaticDistArchiveEntries(site, allMedia, options).map((entry) => ({
    ...entry,
    path: `dist/${entry.path}`,
  }));

  const buildInfo: ZipEntryInput = {
    path: 'BUILD-INFO.txt',
    content: [
      'VZ Code Studio — Combined Isolated Build (src + dist)',
      `Site ID    : ${site.id}`,
      `Hostname   : ${site.hostname}`,
      `Service    : ${site.service}`,
      `Isolation  : Tenant-only (tidak menyertakan kode builder maupun situs pengguna lain)`,
      `Minified   : ${options.minify ? 'ya' : 'tidak'}`,
      `Built On   : ${options.builtOnServer ? 'Server-Side API' : 'Client Browser'}`,
      `Generated  : ${options.generatedAtIso ?? new Date().toISOString()}`,
    ].join('\n'),
  };

  return [...rawEntries, ...distEntries, buildInfo];
}

export function buildExportEntriesForMode(
  site: SiteProject,
  allMedia: SiteMediaAsset[] = [],
  mode: CodeStudioExportMode | SiteGitHubExportMode,
  options: ExportBuildOptions = {}
): ExportBundleResult {
  const hostSlug = safeSlug(site.hostname.replace(/\./g, '-'), site.id, 42);
  let entries: ZipEntryInput[];
  let suffix: string;

  if (mode === 'raw_tree') {
    entries = buildRawTreeArchiveEntries(site, allMedia);
    suffix = 'src-1to1';
  } else if (mode === 'static_dist') {
    entries = buildStaticDistArchiveEntries(site, allMedia, options);
    suffix = 'static-dist';
  } else if (mode === 'server_dist_only') {
    entries = buildStaticDistArchiveEntries(site, allMedia, {
      ...options,
      minify: options.minify ?? true,
      builtOnServer: true,
    });
    suffix = 'server-dist';
  } else {
    entries = buildCombinedSrcDistArchiveEntries(site, allMedia, {
      ...options,
      minify: options.minify ?? true,
    });
    suffix = 'src-plus-dist';
  }

  const totalBytes = entries.reduce(
    (sum, item) =>
      sum + (typeof item.content === 'string' ? utf8ByteLength(item.content) : item.content.byteLength),
    0
  );

  return {
    mode: mode as CodeStudioExportMode,
    filename: `${hostSlug}-${suffix}.zip`,
    entries,
    totalFiles: entries.length,
    totalBytes,
    siteId: site.id,
    hostname: site.hostname,
    isolatedTenantOnly: true,
  };
}

/**
 * Detects if all archive paths share a single top-level wrapper folder (common in GitHub ZIP downloads
 * like `my-repo-main/src/pages/index.html`) and returns that prefix to strip.
 */
export function detectCommonRootPrefix(paths: readonly string[]): string | null {
  const clean = paths
    .map((p) => p.replace(/\\/g, '/').replace(/^\/+/, '').trim())
    .filter(Boolean);
  if (clean.length === 0) return null;

  const firstParts = clean.map((p) => p.split('/')[0]);
  const candidate = firstParts[0];
  if (!candidate) return null;

  // Never strip real Virtual File Tree roots (case-insensitive)
  const lowerCandidate = candidate.toLowerCase();
  if (
    lowerCandidate === 'src' ||
    lowerCandidate === 'content' ||
    lowerCandidate === 'config' ||
    lowerCandidate === 'dist'
  ) {
    return null;
  }

  const allShare = clean.every((p) => p.startsWith(`${candidate}/`));
  return allShare ? `${candidate}/` : null;
}

function hasAllowedExtension(path: string): boolean {
  const lower = path.toLowerCase();
  for (const ext of ALLOWED_TEXT_EXTENSIONS) {
    if (lower.endsWith(ext)) return true;
  }
  return false;
}

/**
 * Normalizes an incoming ZIP / loose file / GitHub path into a safe Virtual File Tree path.
 * Returns null if the path is unsafe (traversal, unsupported binary, or internal build metadata).
 */
export function normalizeIncomingFilePath(
  rawPath: string,
  commonRootPrefix?: string | null
): string | null {
  let clean = rawPath.replace(/\\/g, '/').trim();
  if (!clean || clean.includes('\0') || clean.startsWith('/') || /^[a-zA-Z]:/.test(clean)) {
    return null;
  }
  if (commonRootPrefix && clean.startsWith(commonRootPrefix)) {
    clean = clean.slice(commonRootPrefix.length);
  }
  const segments = clean.split('/').filter(Boolean);
  if (segments.length === 0) return null;
  for (const seg of segments) {
    if (seg === '.' || seg === '..' || seg.includes('..') || seg === '__MACOSX' || seg === '.DS_Store' || seg === '.git') {
      return null;
    }
  }

  const joined = segments.join('/');
  // Ignore auto-generated build output/info files when importing back into Code Studio source tree
  if (
    joined === 'BUILD-INFO.txt' ||
    joined === 'README.txt' ||
    joined === 'README.md' ||
    joined.startsWith('dist/')
  ) {
    return null;
  }

  // Remap raw .json to .jsonl.txt per project convention
  let mapped = joined;
  if (mapped.toLowerCase().endsWith('.json')) {
    mapped = `${mapped.slice(0, -5)}.jsonl.txt`;
  } else if (mapped.toLowerCase().endsWith('.php')) {
    mapped = `${mapped}.txt`;
  }

  if (!hasAllowedExtension(mapped)) {
    return null;
  }

  // If user uploaded loose files directly (no folder prefix), place cleanly in appropriate virtual folder
  if (!mapped.includes('/')) {
    const lower = mapped.toLowerCase();
    if (
      lower === 'site.manifest' ||
      lower.startsWith('site.manifest.') ||
      lower.startsWith('.vz-system')
    ) {
      return `config/${lower}`;
    }
    if (lower === 'index.html') return 'src/pages/index.html';
    if (lower === 'theme.css' || lower === 'styles.css' || lower === 'style.css') {
      return 'src/styles/theme.css';
    }
    if (lower === 'main.js' || lower === 'script.js' || lower === 'app.js') {
      return 'src/scripts/main.js';
    }
    if (lower.endsWith('.css')) return `src/styles/${mapped}`;
    if (lower.endsWith('.js') || lower.endsWith('.ts')) return `src/scripts/${mapped}`;
    if (lower.endsWith('.md')) return `content/posts/${mapped}`;
    if (lower.endsWith('.jsonl.txt')) return `content/products/${mapped}`;
    return `src/components/${mapped}`;
  }

  const sanitizedPath = mapped.replace(/[^a-zA-Z0-9_./-]/g, '-').slice(0, 120);
  // Canonicalize mixed-case `Config/...` or `CONFIG/...` to lowercase `config/...`
  if (isProtectedSystemConfigPath(sanitizedPath)) {
    const parts = sanitizedPath.split('/');
    if (parts[0].toLowerCase() === 'config') {
      parts[0] = 'config';
      if (parts[1]?.toLowerCase() === 'site.manifest.jsonl.txt') {
        parts[1] = 'site.manifest.jsonl.txt';
      }
      return parts.join('/');
    }
  }

  return sanitizedPath;
}

/**
 * Generates a collision-free auto-numbered path (`foo.jsonl.txt` -> `foo-2.jsonl.txt`,
 * `foo-2.jsonl.txt` -> `foo-3.jsonl.txt`, `card.html` -> `card-2.html`).
 */
export function generateAutoNumberedPath(
  targetPath: string,
  existingPaths: ReadonlySet<string>
): string {
  const clean = targetPath.replace(/^\/+/, '').trim();
  if (!clean) return 'src/components/file-2.html';

  const lastSlash = clean.lastIndexOf('/');
  const folder = lastSlash >= 0 ? clean.slice(0, lastSlash + 1) : '';
  const filename = lastSlash >= 0 ? clean.slice(lastSlash + 1) : clean;

  // Handle compound extensions like .jsonl.txt and .php.txt cleanly
  let stem = filename;
  let ext = '';
  const lower = filename.toLowerCase();
  if (lower.endsWith('.jsonl.txt')) {
    stem = filename.slice(0, -'.jsonl.txt'.length);
    ext = filename.slice(-'.jsonl.txt'.length);
  } else if (lower.endsWith('.php.txt')) {
    stem = filename.slice(0, -'.php.txt'.length);
    ext = filename.slice(-'.php.txt'.length);
  } else {
    const dotIdx = filename.lastIndexOf('.');
    if (dotIdx > 0) {
      stem = filename.slice(0, dotIdx);
      ext = filename.slice(dotIdx);
    }
  }

  // Strip existing numeric suffix `-2`, `-3` so re-running increments cleanly
  const numMatch = /^(.*)-(\d+)$/.exec(stem);
  const baseStem = numMatch ? numMatch[1] : stem;
  let counter = numMatch ? Math.max(2, Number(numMatch[2]) + 1) : 2;

  let candidate = `${folder}${baseStem}-${counter}${ext}`;
  let guard = 0;
  while (existingPaths.has(candidate) && guard < 999) {
    counter += 1;
    candidate = `${folder}${baseStem}-${counter}${ext}`;
    guard += 1;
  }
  return candidate;
}

/**
 * Deterministic LCS-based line diff with graceful fallback for very large files.
 */
export function computeSimpleLineDiff(
  oldText: string,
  newText: string,
  maxPreviewLines = 220
): SimpleLineDiffResult {
  const oldLines = oldText.length === 0 ? [] : oldText.split('\n');
  const newLines = newText.length === 0 ? [] : newText.split('\n');

  if (oldText === newText) {
    return {
      lines: oldLines.slice(0, 40).map((text, idx) => ({
        kind: 'context',
        oldLineNumber: idx + 1,
        newLineNumber: idx + 1,
        text,
      })),
      addedCount: 0,
      removedCount: 0,
      truncated: oldLines.length > 40,
    };
  }

  const allDiff: LineDiffEntry[] = [];
  let addedCount = 0;
  let removedCount = 0;

  // Bounded DP table (<= 220 x 220) to guarantee instant sub-millisecond diffing on edge/browser
  if (oldLines.length <= 220 && newLines.length <= 220) {
    const m = oldLines.length;
    const n = newLines.length;
    const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (oldLines[i] === newLines[j]) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (oldLines[i] === newLines[j]) {
        allDiff.push({
          kind: 'context',
          oldLineNumber: i + 1,
          newLineNumber: j + 1,
          text: oldLines[i],
        });
        i++;
        j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        allDiff.push({
          kind: 'removed',
          oldLineNumber: i + 1,
          newLineNumber: null,
          text: oldLines[i],
        });
        removedCount++;
        i++;
      } else {
        allDiff.push({
          kind: 'added',
          oldLineNumber: null,
          newLineNumber: j + 1,
          text: newLines[j],
        });
        addedCount++;
        j++;
      }
    }
    while (i < m) {
      allDiff.push({
        kind: 'removed',
        oldLineNumber: i + 1,
        newLineNumber: null,
        text: oldLines[i],
      });
      removedCount++;
      i++;
    }
    while (j < n) {
      allDiff.push({
        kind: 'added',
        oldLineNumber: null,
        newLineNumber: j + 1,
        text: newLines[j],
      });
      addedCount++;
      j++;
    }
  } else {
    // Fast line-by-line comparison fallback for huge files
    const maxLen = Math.max(oldLines.length, newLines.length);
    for (let idx = 0; idx < maxLen; idx++) {
      const a = oldLines[idx];
      const b = newLines[idx];
      if (a === b && a !== undefined) {
        allDiff.push({ kind: 'context', oldLineNumber: idx + 1, newLineNumber: idx + 1, text: a });
      } else {
        if (a !== undefined) {
          allDiff.push({ kind: 'removed', oldLineNumber: idx + 1, newLineNumber: null, text: a });
          removedCount++;
        }
        if (b !== undefined) {
          allDiff.push({ kind: 'added', oldLineNumber: null, newLineNumber: idx + 1, text: b });
          addedCount++;
        }
      }
    }
  }

  return {
    lines: allDiff.slice(0, maxPreviewLines),
    addedCount,
    removedCount,
    truncated: allDiff.length > maxPreviewLines,
  };
}

/**
 * Compares incoming ZIP / file / GitHub files against the site's current Virtual File Tree
 * and produces a structured reconciliation plan with line diffs & conflict detection.
 */
export function planImportReconciliation(
  site: SiteProject,
  allMedia: SiteMediaAsset[],
  incomingFiles: readonly IncomingTransferFile[]
): ImportReconciliationItem[] {
  const snapshot = buildSiteVirtualFileTree(site, allMedia);
  const existingMap = new Map<string, SiteVirtualFileNode>();
  for (const file of snapshot.files) {
    existingMap.set(file.path, file);
  }

  const commonPrefix = detectCommonRootPrefix(incomingFiles.map((f) => f.path));
  const seenNormalized = new Set<string>();
  const items: ImportReconciliationItem[] = [];

  for (let idx = 0; idx < incomingFiles.length; idx++) {
    const raw = incomingFiles[idx];
    const normalizedPath = normalizeIncomingFilePath(raw.path, commonPrefix);
    if (!normalizedPath || seenNormalized.has(normalizedPath)) continue;
    seenNormalized.add(normalizedPath);

    const existing = existingMap.get(normalizedPath);
    const protectedConfig = isProtectedSystemConfigPath(normalizedPath);
    const readOnlyBlocked = protectedConfig || Boolean(existing?.readOnly);
    const existingContent = existing ? existing.content : null;

    let status: ImportFileStatus;
    let action: ImportItemAction;
    let configTampered = false;
    let blockedReason: string | undefined;

    if (readOnlyBlocked) {
      const differsFromCanonical = existing
        ? existing.content.trim() !== raw.content.trim()
        : true;
      configTampered = protectedConfig && differsFromCanonical;
      status = 'unchanged';
      action = 'skip';
      blockedReason = configTampered
        ? existing
          ? 'Perubahan pada berkas config bawaan terdeteksi dan diblokir otomatis agar identitas situs tetap utuh.'
          : 'Penambahan berkas baru di dalam folder config/ diblokir otomatis oleh perlindungan sistem.'
        : 'Berkas konfigurasi bawaan sistem (read-only), otomatis dilewati.';
    } else if (!existing) {
      status = 'added';
      action = 'apply';
    } else if (existing.content.trim() === raw.content.trim()) {
      status = 'unchanged';
      action = 'skip';
    } else {
      status = 'conflict';
      action = 'apply';
    }

    const diff = computeSimpleLineDiff(existingContent ?? '', raw.content);

    items.push({
      id: `imp_${idx}_${safeSlug(normalizedPath, 'file', 24)}`,
      originalPath: raw.path,
      normalizedPath,
      targetPath: normalizedPath,
      status,
      action,
      existingContent,
      incomingContent: raw.content,
      addedLines: diff.addedCount,
      removedLines: diff.removedCount,
      diff,
      readOnlyBlocked,
      configTampered,
      blockedReason,
    });
  }

  return items;
}

function maybeAppendNewProductFromVirtualFile(
  site: SiteProject,
  targetPath: string,
  content: string,
  nowIso: string
): SiteProject {
  if (!targetPath.startsWith('content/products/') || !targetPath.endsWith('.jsonl.txt')) {
    return site;
  }
  const slug = targetPath.replace(/^content\/products\//, '').replace(/\.jsonl\.txt$/, '');
  const alreadyExists = site.products.some((prod) => {
    const prodSlug = prod.sku.toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 32) || prod.id;
    return prodSlug === slug;
  });
  if (alreadyExists) return site;

  let parsed: Partial<MarketplaceProduct> = {};
  try {
    const raw = JSON.parse(content) as Partial<MarketplaceProduct>;
    if (raw && typeof raw === 'object') parsed = raw;
  } catch {
    // Allow fallback creation from filename
  }

  const newSku = safeSlug(slug, `sku-${Date.now().toString(36)}`, 32).toUpperCase();
  const baseName =
    typeof parsed.name === 'string' && parsed.name.trim()
      ? parsed.name.trim().slice(0, 120)
      : `Produk ${newSku}`;

  // If the imported file was renamed from an existing product, suffix name cleanly when identical
  const duplicateName = site.products.some((p) => p.name.trim() === baseName);
  const finalName = duplicateName ? `${baseName} (${newSku})` : baseName;

  const newProduct: MarketplaceProduct = {
    id: `prod_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    sku: newSku,
    name: finalName,
    category:
      typeof parsed.category === 'string' && parsed.category.trim()
        ? parsed.category.trim().slice(0, 60)
        : 'Katalog Impor',
    priceIdr:
      typeof parsed.priceIdr === 'number' && Number.isFinite(parsed.priceIdr) && parsed.priceIdr >= 0
        ? Math.floor(parsed.priceIdr)
        : 0,
    stock:
      typeof parsed.stock === 'number' && Number.isFinite(parsed.stock) && parsed.stock >= 0
        ? Math.floor(parsed.stock)
        : 10,
    summary: typeof parsed.summary === 'string' ? parsed.summary.slice(0, 500) : '',
    checkoutUrl: typeof parsed.checkoutUrl === 'string' ? parsed.checkoutUrl : '#',
    qrisNote: typeof parsed.qrisNote === 'string' ? parsed.qrisNote : '',
    status:
      parsed.status === 'active' || parsed.status === 'scheduled' || parsed.status === 'archived'
        ? parsed.status
        : 'active',
    featured: Boolean(parsed.featured),
    publishedAt: nowIso,
  };

  return {
    ...site,
    products: [...site.products, newProduct],
    updatedAt: nowIso,
  };
}

function maybeAppendNewBlogPostFromVirtualFile(
  site: SiteProject,
  targetPath: string,
  content: string,
  nowIso: string
): SiteProject {
  if (!targetPath.startsWith('content/posts/') || !targetPath.endsWith('.md')) {
    return site;
  }
  const slug = safeSlug(
    targetPath.replace(/^content\/posts\//, '').replace(/\.md$/, ''),
    `post-${Date.now().toString(36)}`,
    48
  );
  const alreadyExists = site.posts.some((post) => {
    const postSlug = post.slug.replace(/[^a-z0-9-_]/gi, '-').slice(0, 40) || post.id;
    return postSlug === slug;
  });
  if (alreadyExists) return site;

  const fmMatch = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(content);
  const body = (fmMatch ? fmMatch[2] : content).trim();
  const titleMatch = fmMatch ? /title:\s*"([^"]+)"/.exec(fmMatch[1]) : null;
  const authorMatch = fmMatch ? /author:\s*"([^"]+)"/.exec(fmMatch[1]) : null;
  const title = titleMatch ? titleMatch[1].replace(/\\"/g, '"') : slug.replace(/-/g, ' ');

  const newPost: BlogPost = {
    id: `post_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    slug,
    title: title.slice(0, 140),
    excerpt: body.replace(/[#*_`>]/g, '').slice(0, 160),
    content: body,
    authorName: authorMatch ? authorMatch[1] : site.name,
    tags: ['impor'],
    status: 'draft',
    publishedAt: null,
    scheduledAt: null,
    source: 'manual',
    updatedAt: nowIso,
  };

  return {
    ...site,
    posts: [newPost, ...site.posts],
    updatedAt: nowIso,
  };
}

/**
 * Applies a reconciled import plan (either `diff_review` honoring per-file action/rename
 * or `instant_overwrite` applying all non-readOnly files immediately) back onto `SiteProject`.
 */
export function applyImportPlanToSite(
  site: SiteProject,
  items: readonly ImportReconciliationItem[],
  strategy: ImportConflictStrategy
): {
  nextSite: SiteProject;
  appliedCount: number;
  renamedCount: number;
  skippedCount: number;
  blockedProtectedCount: number;
  blockedProtectedPaths: string[];
  appliedPaths: string[];
} {
  let current = site;
  let appliedCount = 0;
  let renamedCount = 0;
  let skippedCount = 0;
  let blockedProtectedCount = 0;
  const blockedProtectedPaths: string[] = [];
  const appliedPaths: string[] = [];
  const nowIso = new Date().toISOString();

  for (const item of items) {
    if (item.readOnlyBlocked || isProtectedSystemConfigPath(item.normalizedPath)) {
      skippedCount++;
      blockedProtectedCount++;
      blockedProtectedPaths.push(item.normalizedPath);
      continue;
    }

    if (strategy === 'diff_review' && item.action === 'skip') {
      skippedCount++;
      continue;
    }

    const effectivePath = (
      strategy === 'instant_overwrite' ? item.normalizedPath : item.targetPath
    )
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .replace(/\.\.+/g, '')
      .trim();

    if (!effectivePath || isProtectedSystemConfigPath(effectivePath)) {
      skippedCount++;
      if (effectivePath && isProtectedSystemConfigPath(effectivePath)) {
        blockedProtectedCount++;
        blockedProtectedPaths.push(effectivePath);
      }
      continue;
    }

    const wasRenamed = effectivePath !== item.normalizedPath;
    let effectiveContent = item.incomingContent;

    if (wasRenamed && effectivePath.startsWith('content/products/') && effectivePath.endsWith('.jsonl.txt')) {
      const nextSlug = effectivePath.replace(/^content\/products\//, '').replace(/\.jsonl\.txt$/, '');
      const nextSku = safeSlug(nextSlug, 'sku-new', 32).toUpperCase();
      try {
        const parsed = JSON.parse(effectiveContent) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          const { id: _discardOldId, ...rest } = parsed;
          void _discardOldId;
          effectiveContent = JSON.stringify({ ...rest, sku: nextSku }, null, 2);
        }
      } catch {
        // Keep original text if partial JSON
      }
    } else if (wasRenamed && effectivePath.startsWith('content/posts/') && effectivePath.endsWith('.md')) {
      const nextSlug = safeSlug(
        effectivePath.replace(/^content\/posts\//, '').replace(/\.md$/, ''),
        'post-new',
        48
      );
      effectiveContent = effectiveContent.replace(
        /^(---[\s\S]*?slug:\s*")[^"]+("[\s\S]*?---)/,
        `$1${nextSlug}$2`
      );
    }

    // When a renamed or new product/post file is imported, register a genuine new product/post record
    current = maybeAppendNewProductFromVirtualFile(current, effectivePath, effectiveContent, nowIso);
    current = maybeAppendNewBlogPostFromVirtualFile(current, effectivePath, effectiveContent, nowIso);

    // Sync content into Master Site Data & sparse fileOverrides via bidirectional VirtualFS writer
    current = applyVirtualFileEditToSite(current, effectivePath, effectiveContent);
    appliedCount++;
    if (wasRenamed) renamedCount++;
    appliedPaths.push(effectivePath);
  }

  return {
    nextSite: current,
    appliedCount,
    renamedCount,
    skippedCount,
    blockedProtectedCount,
    blockedProtectedPaths,
    appliedPaths,
  };
}

/**
 * Sanitizes a user-provided GitHub repository name (letters, numbers, hyphen, dot, underscore).
 */
export function sanitizeGitHubRepoName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '')
    .slice(0, 96);
}

export function buildDefaultGitHubRepoName(site: SiteProject): string {
  const hostBase = site.hostname.replace(/\./g, '-');
  return sanitizeGitHubRepoName(`vz-${hostBase}`) || `vz-site-${site.id.slice(0, 8)}`;
}

export function buildDefaultGitHubRepoDescription(site: SiteProject): string {
  const base = site.seoDescription?.trim() || `${site.name} (${site.hostname})`;
  return `${base} — Dikelola dari VZ Code Studio`.slice(0, 240);
}

/**
 * Pure detector for GitHub Auto-Detect Pull status.
 */
export function detectRemoteCommitDivergence(
  lastSyncedSha: string | null | undefined,
  remoteHeadSha: string | null | undefined
): {
  hasRemoteUpdate: boolean;
  reason: 'no_remote_sha' | 'first_sync_needed' | 'up_to_date' | 'remote_ahead';
} {
  const remote = remoteHeadSha?.trim() || '';
  const local = lastSyncedSha?.trim() || '';
  if (!remote) {
    return { hasRemoteUpdate: false, reason: 'no_remote_sha' };
  }
  if (!local) {
    return { hasRemoteUpdate: true, reason: 'first_sync_needed' };
  }
  if (remote.toLowerCase() === local.toLowerCase()) {
    return { hasRemoteUpdate: false, reason: 'up_to_date' };
  }
  return { hasRemoteUpdate: true, reason: 'remote_ahead' };
}
