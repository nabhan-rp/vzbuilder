import type {
  CustomNavLink,
  HeaderCtaConfig,
  HeaderNavStyle,
  MobileBottomDeckConfig,
  MobileNavTriggerStyle,
  NavMenuIconName,
  SiteBlock,
  SiteFooterColumn,
  SiteProject,
  SiteSubPage,
} from './types';

export const RESERVED_PAGE_SLUGS: ReadonlySet<string> = new Set([
  'api',
  'post',
  'posts',
  'product',
  'products',
  'preview',
  'assets',
  'brand',
  '_next',
  'rss',
  'rss.xml',
  'sitemap',
  'sitemap.xml',
  'robots.txt',
  'favicon.ico',
  'manifest.webmanifest',
  'sw.js',
  'index',
  'admin',
  'login',
  'auth',
  'oauth',
  'webhook',
]);

export const VALID_NAV_ICON_NAMES: ReadonlySet<NavMenuIconName> = new Set([
  'home',
  'file',
  'grid',
  'sparkles',
  'wand',
  'layers',
  'mail',
  'phone',
  'globe',
  'book',
  'bag',
  'compass',
]);

export const DEFAULT_HEADER_CTA: HeaderCtaConfig = {
  enabled: false,
  label: 'Mulai Sekarang',
  href: '#cta',
  openInNewTab: false,
};

export const DEFAULT_MOBILE_BOTTOM_DECK: MobileBottomDeckConfig = {
  enabled: false,
  style: 'docked_bar',
  showLabels: true,
  items: [],
};

export function isReservedPageSlug(rawSlug: string): boolean {
  const clean = rawSlug.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!clean) return true;
  if (RESERVED_PAGE_SLUGS.has(clean)) return true;
  const firstSegment = clean.split('/')[0];
  return RESERVED_PAGE_SLUGS.has(firstSegment);
}

/**
 * Normalizes any user input into a clean single-segment URL slug (e.g. "Tentang Kami" -> "tentang-kami").
 */
export function sanitizePageSlug(raw: string, fallback = 'halaman'): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  const candidate = cleaned || fallback;
  if (isReservedPageSlug(candidate)) {
    return `${candidate}-page`.slice(0, 60);
  }
  return candidate;
}

export function ensureUniquePageSlug(
  desiredRaw: string,
  existingPages: readonly SiteSubPage[],
  excludePageId?: string
): string {
  const base = sanitizePageSlug(desiredRaw);
  const taken = new Set(
    existingPages
      .filter((p) => p.id !== excludePageId)
      .map((p) => p.slug.toLowerCase())
  );
  if (!taken.has(base)) return base;
  let counter = 2;
  while (counter < 200) {
    const candidate = `${base.slice(0, 54)}-${counter}`;
    if (!taken.has(candidate) && !isReservedPageSlug(candidate)) {
      return candidate;
    }
    counter += 1;
  }
  return `${base.slice(0, 48)}-${Date.now().toString(36).slice(-4)}`;
}

export function sanitizeNavHref(rawUrl: unknown, fallback = '#'): string {
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim().slice(0, 260);
  if (!trimmed) return fallback;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('blob:')
  ) {
    return fallback;
  }
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    ) {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function sanitizeNavIconName(val: unknown): NavMenuIconName | undefined {
  if (typeof val === 'string' && VALID_NAV_ICON_NAMES.has(val as NavMenuIconName)) {
    return val as NavMenuIconName;
  }
  return undefined;
}

export function sanitizeNavLinks(
  rawLinks: unknown,
  maxTopLevel = 10,
  depth = 0
): CustomNavLink[] {
  if (!Array.isArray(rawLinks)) return [];
  return rawLinks
    .filter((item): item is Partial<CustomNavLink> => Boolean(item && typeof item === 'object'))
    .slice(0, maxTopLevel)
    .map((item, idx): CustomNavLink | null => {
      const label = typeof item.label === 'string' ? item.label.trim().slice(0, 40) : '';
      if (!label) return null;
      const id =
        typeof item.id === 'string' && item.id.trim()
          ? item.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36)
          : `nav_${depth}_${idx + 1}`;
      const href = sanitizeNavHref(item.href, '#');
      const iconName = sanitizeNavIconName(item.iconName);
      const badge =
        typeof item.badge === 'string' && item.badge.trim()
          ? item.badge.trim().slice(0, 16)
          : undefined;
      const openInNewTab = Boolean(item.openInNewTab);
      const children =
        depth < 1 && Array.isArray(item.children) && item.children.length > 0
          ? sanitizeNavLinks(item.children, 8, depth + 1)
          : undefined;
      return {
        id,
        label,
        href,
        ...(iconName ? { iconName } : {}),
        ...(badge ? { badge } : {}),
        ...(openInNewTab ? { openInNewTab: true } : {}),
        ...(children && children.length > 0 ? { children } : {}),
      };
    })
    .filter((x): x is CustomNavLink => x !== null);
}

export function sanitizeFooterColumns(rawCols: unknown): SiteFooterColumn[] {
  if (!Array.isArray(rawCols)) return [];
  return rawCols
    .filter((c): c is Partial<SiteFooterColumn> => Boolean(c && typeof c === 'object'))
    .slice(0, 4)
    .map((col, idx) => ({
      id:
        typeof col.id === 'string' && col.id.trim()
          ? col.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
          : `fcol_${idx + 1}`,
      title:
        typeof col.title === 'string' && col.title.trim()
          ? col.title.trim().slice(0, 48)
          : `Menu ${idx + 1}`,
      links: sanitizeNavLinks(col.links, 8, 1),
    }));
}

export function sanitizeHeaderNavStyle(
  val: unknown,
  fallback: HeaderNavStyle = 'hybrid_responsive'
): HeaderNavStyle {
  if (
    val === 'hybrid_responsive' ||
    val === 'inline_dropdown' ||
    val === 'hamburger' ||
    val === 'kebab_dots'
  ) {
    return val;
  }
  return fallback;
}

export function sanitizeMobileTriggerStyle(
  val: unknown,
  fallback: MobileNavTriggerStyle = 'hamburger'
): MobileNavTriggerStyle {
  if (val === 'hamburger' || val === 'kebab_dots' || val === 'both') {
    return val;
  }
  return fallback;
}

export function sanitizeHeaderCta(
  raw: unknown,
  fallback: HeaderCtaConfig = DEFAULT_HEADER_CTA
): HeaderCtaConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const input = raw as Partial<HeaderCtaConfig>;
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : fallback.enabled,
    label:
      typeof input.label === 'string' && input.label.trim()
        ? input.label.trim().slice(0, 32)
        : fallback.label,
    href: sanitizeNavHref(input.href ?? fallback.href, '#cta'),
    openInNewTab:
      typeof input.openInNewTab === 'boolean' ? input.openInNewTab : Boolean(fallback.openInNewTab),
  };
}

export function sanitizeMobileBottomDeck(
  raw: unknown,
  fallback: MobileBottomDeckConfig = DEFAULT_MOBILE_BOTTOM_DECK
): MobileBottomDeckConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const input = raw as Partial<MobileBottomDeckConfig>;
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : fallback.enabled,
    style:
      input.style === 'docked_bar' || input.style === 'floating_pill'
        ? input.style
        : fallback.style,
    showLabels: typeof input.showLabels === 'boolean' ? input.showLabels : fallback.showLabels,
    items: Array.isArray(input.items) ? sanitizeNavLinks(input.items, 5, 1) : fallback.items,
  };
}

export function sanitizeSitePages(rawPages: unknown): SiteSubPage[] {
  if (!Array.isArray(rawPages)) return [];
  const usedSlugs = new Set<string>();
  const nowIso = new Date().toISOString();

  return rawPages
    .filter((p): p is Partial<SiteSubPage> => Boolean(p && typeof p === 'object'))
    .slice(0, 40)
    .map((p, idx): SiteSubPage => {
      const id =
        typeof p.id === 'string' && p.id.trim()
          ? p.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)
          : `page_${idx + 1}_${Date.now().toString(36)}`;
      const title =
        typeof p.title === 'string' && p.title.trim()
          ? p.title.trim().slice(0, 90)
          : `Halaman ${idx + 1}`;
      const baseSlug = sanitizePageSlug(typeof p.slug === 'string' && p.slug.trim() ? p.slug : title);
      let slug = baseSlug;
      if (usedSlugs.has(slug)) {
        let suffix = 2;
        while (usedSlugs.has(`${baseSlug.slice(0, 54)}-${suffix}`)) {
          suffix += 1;
        }
        slug = `${baseSlug.slice(0, 54)}-${suffix}`;
      }
      usedSlugs.add(slug);
      const description =
        typeof p.description === 'string' ? p.description.trim().slice(0, 220) : '';
      const status: 'published' | 'draft' = p.status === 'draft' ? 'draft' : 'published';
      const iconName = sanitizeNavIconName(p.iconName) ?? 'file';
      const blocks: SiteBlock[] = Array.isArray(p.blocks)
        ? (p.blocks.filter((b) => b && typeof b === 'object' && typeof b.id === 'string') as SiteBlock[])
        : [];
      return {
        id,
        slug,
        title,
        description,
        status,
        iconName,
        showInHeader: p.showInHeader !== false,
        showInFooter: p.showInFooter !== false,
        showInMobileBar: Boolean(p.showInMobileBar),
        blocks,
        updatedAt: typeof p.updatedAt === 'string' && p.updatedAt ? p.updatedAt : nowIso,
      };
    });
}

export function createNewSiteSubPage(
  input: {
    title: string;
    slug?: string;
    description?: string;
    preset?: 'blank' | 'about' | 'contact' | 'converter';
    hostname: string;
    existingPages: readonly SiteSubPage[];
  }
): SiteSubPage {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 6);
  const cleanTitle = input.title.trim().slice(0, 90) || 'Halaman Baru';
  const slug = ensureUniquePageSlug(input.slug?.trim() || cleanTitle, input.existingPages);
  const nowIso = new Date().toISOString();

  let blocks: SiteBlock[] = [];
  if (input.preset === 'converter') {
    blocks = [
      {
        id: `blk_${stamp}_${rand}_conv`,
        type: 'file_converter',
        visible: true,
        eyebrow: 'VZ CONVERTER · UTILITY ENGINE',
        heading: cleanTitle,
        subheading:
          input.description?.trim() ||
          'Konversi berkas langsung di browser secara instan (Tier 1) atau melalui pipeline worker cloud untuk dokumen besar.',
        converterMode: 'auto_hybrid',
        converterSourceFormat: 'PNG',
        converterTargetFormat: 'WEBP',
        converterLockPreset: false,
        converterMaxFileMb: 25,
      },
      {
        id: `blk_${stamp}_${rand}_faq`,
        type: 'faq',
        visible: true,
        eyebrow: 'PANDUAN & PRIVASI',
        heading: 'Pertanyaan Umum Konversi',
        subheading: 'Seluruh proses konversi Tier 1 berjalan lokal di perangkat Anda tanpa mengunggah file sensitif.',
        items: [
          {
            id: `it_${stamp}_1`,
            title: 'Apakah berkas saya aman dan privat?',
            description: 'Konversi gambar (PNG/JPG/WEBP), CSV, JSON, Markdown, dan Base64 diproses 100% di memori browser Anda.',
          },
          {
            id: `it_${stamp}_2`,
            title: 'Bagaimana jika ingin konversi DOCX/PDF skala besar?',
            description: 'Pemilik situs dapat menautkan endpoint Cloudflare Worker / R2 Container milik VZ Converter di Inspektor Blok.',
          },
        ],
      },
    ];
  } else if (input.preset === 'about') {
    blocks = [
      {
        id: `blk_${stamp}_${rand}_hero`,
        type: 'hero',
        visible: true,
        eyebrow: `/${slug.toUpperCase()}`,
        heading: cleanTitle,
        subheading:
          input.description?.trim() ||
          `Mengenal lebih dekat visi, misi, dan perjalanan di balik ${input.hostname}.`,
        ctaLabel: 'Hubungi Kami',
        ctaHref: '/kontak',
      },
      {
        id: `blk_${stamp}_${rand}_feat`,
        type: 'features',
        visible: true,
        eyebrow: 'NILAI UTAMA',
        heading: 'Mengapa Memilih Kami',
        subheading: 'Komitmen kualitas layanan dan transparansi penuh.',
        items: [
          {
            id: `it_${stamp}_a1`,
            title: 'Cepat & Responsif',
            description: 'Dirancang ringan untuk akses mobile maupun desktop di seluruh jaringan.',
          },
          {
            id: `it_${stamp}_a2`,
            title: 'Terbuka & Fleksibel',
            description: 'Setiap halaman dapat disesuaikan bebas memakai blok visual maupun kode murni.',
          },
        ],
      },
    ];
  } else if (input.preset === 'contact') {
    blocks = [
      {
        id: `blk_${stamp}_${rand}_hero`,
        type: 'hero',
        visible: true,
        eyebrow: `/${slug.toUpperCase()}`,
        heading: cleanTitle,
        subheading:
          input.description?.trim() ||
          `Punya pertanyaan, kolaborasi, atau kebutuhan khusus? Tim ${input.hostname} siap membantu.`,
        ctaLabel: 'Kembali ke Beranda',
        ctaHref: '/',
      },
      {
        id: `blk_${stamp}_${rand}_cta`,
        type: 'cta',
        visible: true,
        eyebrow: 'SALURAN RESMI',
        heading: 'Terhubung Langsung dengan Tim Kami',
        subheading: 'Balasan cepat pada jam operasional Senin–Sabtu 09.00–17.00 WIB.',
        ctaLabel: 'Kirim Email',
        ctaHref: `mailto:halo@${input.hostname}`,
      },
    ];
  } else if (input.preset !== 'blank') {
    blocks = [
      {
        id: `blk_${stamp}_${rand}_hero`,
        type: 'hero',
        visible: true,
        eyebrow: `/${slug.toUpperCase()}`,
        heading: cleanTitle,
        subheading:
          input.description?.trim() ||
          `Halaman khusus /${slug} di ${input.hostname}. Susun dan tambahkan blok sesuai kebutuhan Anda.`,
        ctaLabel: 'Kembali ke Beranda',
        ctaHref: '/',
      },
    ];
  }

  return {
    id: `page_${stamp}_${rand}`,
    slug,
    title: cleanTitle,
    description:
      input.description?.trim() ||
      `${cleanTitle} — halaman resmi ${input.hostname}.`,
    status: 'published',
    iconName: input.preset === 'converter' ? 'wand' : input.preset === 'contact' ? 'mail' : 'file',
    showInHeader: true,
    showInFooter: true,
    showInMobileBar: input.existingPages.length < 3,
    blocks,
    updatedAt: nowIso,
  };
}

/**
 * Merges configured `advancedDesign.customNavLinks` with published `site.pages`
 * marked `showInHeader !== false`, preventing duplicate href entries.
 */
export function resolveEffectiveHeaderNavLinks(site: SiteProject): CustomNavLink[] {
  const manualLinks = site.advancedDesign?.customNavLinks ?? [];
  const publishedPages = (site.pages ?? []).filter(
    (p) => p.status === 'published' && p.showInHeader !== false
  );

  const seenHrefs = new Set<string>();
  const result: CustomNavLink[] = [];

  // Always allow returning home cleanly if there are subpages and manual links don't include '/'
  const hasHomeLink = manualLinks.some((l) => l.href.trim() === '/');
  if (publishedPages.length > 0 && !hasHomeLink) {
    seenHrefs.add('/');
    result.push({
      id: 'auto_home',
      label: 'Beranda',
      href: '/',
      iconName: 'home',
    });
  }

  for (const link of manualLinks) {
    const key = link.href.trim().toLowerCase();
    seenHrefs.add(key);
    result.push(link);
  }

  for (const page of publishedPages) {
    const pageHref = `/${page.slug}`;
    if (seenHrefs.has(pageHref.toLowerCase())) continue;
    seenHrefs.add(pageHref.toLowerCase());
    result.push({
      id: `auto_page_${page.id}`,
      label: page.title,
      href: pageHref,
      iconName: page.iconName ?? 'file',
    });
  }

  return result;
}

/**
 * Resolves items for the Mobile Bottom Bar / Deck (up to 5 touch-friendly destinations).
 */
export function resolveEffectiveMobileDeckItems(site: SiteProject): CustomNavLink[] {
  const configured = site.advancedDesign?.mobileBottomDeck?.items ?? [];
  if (configured.length > 0) {
    return configured.slice(0, 5);
  }

  const autoItems: CustomNavLink[] = [
    { id: 'deck_home', label: 'Beranda', href: '/', iconName: 'home' },
  ];

  const publishedPages = (site.pages ?? []).filter((p) => p.status === 'published');
  const preferredPages = publishedPages.filter((p) => p.showInMobileBar);
  const pagePool = preferredPages.length > 0 ? preferredPages : publishedPages;

  for (const page of pagePool.slice(0, 3)) {
    autoItems.push({
      id: `deck_page_${page.id}`,
      label: page.title.slice(0, 14),
      href: `/${page.slug}`,
      iconName: page.iconName ?? 'file',
    });
  }

  if (autoItems.length < 4 && site.service === 'blog') {
    autoItems.push({
      id: 'deck_blog',
      label: 'Artikel',
      href: '#blog-feed',
      iconName: 'book',
    });
  } else if (autoItems.length < 4 && site.service === 'business') {
    autoItems.push({
      id: 'deck_catalog',
      label: 'Katalog',
      href: '#catalog',
      iconName: 'bag',
    });
  }

  for (const nav of site.advancedDesign?.customNavLinks ?? []) {
    if (autoItems.length >= 5) break;
    if (autoItems.some((i) => i.href === nav.href)) continue;
    autoItems.push({
      id: `deck_nav_${nav.id}`,
      label: nav.label.slice(0, 14),
      href: nav.href,
      iconName: nav.iconName ?? 'compass',
      openInNewTab: nav.openInNewTab,
    });
  }

  return autoItems.slice(0, 5);
}

/**
 * Extracts a matching internal `/$page` slug from a link href if it points to one of the site's pages.
 * Returns `''` for root homepage `'/'`, the page slug string for `/$page`, or `null` for external/anchor URLs.
 */
export function resolveInternalPageNavigationTarget(
  href: string,
  pages: readonly SiteSubPage[]
): { kind: 'home' } | { kind: 'page'; slug: string; page: SiteSubPage } | null {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  if (trimmed === '/' || trimmed === '/index.html') {
    return { kind: 'home' };
  }
  if (/^(https?:|mailto:|tel:)/i.test(trimmed)) return null;

  const cleanSlug = trimmed
    .replace(/^\/+/, '')
    .replace(/\.html$/i, '')
    .replace(/\/+$/, '')
    .toLowerCase();

  const matched = pages.find((p) => p.slug.toLowerCase() === cleanSlug);
  if (matched) {
    return { kind: 'page', slug: matched.slug, page: matched };
  }
  return null;
}

// ============================================================================
// VZ CONVERTER TIER-1 ENGINE (Pure, Client-Side Instant Utilities)
// ============================================================================

export function sanitizeConverterApiEndpoint(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 300) return null;
  if (trimmed.startsWith('/api/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isPrivateHost =
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.');
    if (parsed.protocol === 'https:' && host && !isPrivateHost) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function convertCsvToJson(csvText: string): string {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return '[]';

  const parseCsvLine = (line: string): string[] => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cells.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current.trim());
    return cells;
  };

  const headers = parseCsvLine(lines[0]).map((h, i) => h || `kolom_${i + 1}`);
  const rows = lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? '';
    });
    return obj;
  });

  return JSON.stringify(rows, null, 2);
}

export function convertJsonToCsv(jsonText: string): string {
  const parsed = JSON.parse(jsonText) as unknown;
  const rows: Record<string, unknown>[] = Array.isArray(parsed)
    ? parsed.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    : parsed && typeof parsed === 'object'
      ? [parsed as Record<string, unknown>]
      : [];
  if (rows.length === 0) return '';

  const headers = Array.from(
    new Set(rows.flatMap((row) => Object.keys(row)))
  );
  const escapeCell = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val);
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  return [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ].join('\n');
}

export function convertMarkdownToSimpleHtml(markdown: string): string {
  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const inline = (txt: string) =>
      escapeHtml(txt)
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/`([^`]+)`/g, '<code>$1</code>');
    if (line.startsWith('### ')) {
      out.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      out.push(`<h2>${inline(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      out.push(`<h1>${inline(line.slice(2))}</h1>`);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      out.push(`<li>${inline(line.slice(2))}</li>`);
    } else {
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  return out.join('\n');
}

export function convertHtmlToPlainText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|li|tr|br)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeBase64Utf8(base64: string): string {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}
