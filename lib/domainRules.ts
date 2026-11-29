import type {
  BuilderAccountMode,
  PortalHost,
  ServiceType,
  SiteProject,
  WildcardRootDomain,
} from './types';

export const WILDCARD_DOMAINS: readonly WildcardRootDomain[] = [
  'kaca.blog',
  'orgz.top',
  'jajanan.online',
  'kopi.pw',
] as const;

export const PORTAL_HOSTS: readonly PortalHost[] = [
  'builder.vz.gay',
  'business.vz.gay',
  'go-blog.vz.gay',
] as const;

export const RESERVED_SLUGS: Readonly<Record<string, readonly string[]>> = {
  '*': [
    'www',
    'api',
    'admin',
    'administrator',
    'auth',
    'accounts',
    'account',
    'login',
    'signin',
    'signup',
    'sso',
    'oauth',
    'mail',
    'webmail',
    'email',
    'smtp',
    'imap',
    'pop',
    'pop3',
    'mx',
    'ftp',
    'sftp',
    'ssh',
    'vpn',
    'cpanel',
    'whm',
    'plesk',
    'panel',
    'dashboard',
    'console',
    'ns1',
    'ns2',
    'ns3',
    'ns4',
    'dns',
    'doh',
    'cdn',
    'static',
    'assets',
    'media',
    'files',
    'storage',
    'r2',
    's3',
    'status',
    'health',
    'monitor',
    'metrics',
    'support',
    'help',
    'docs',
    'billing',
    'pay',
    'payment',
    'checkout',
    'root',
    'system',
    'sys',
    'internal',
    'localhost',
    'local',
    'dev',
    'staging',
    'stage',
    'test',
    'sandbox',
    'beta',
    'alpha',
    'preview',
    'security',
    'abuse',
    'dmca',
    'legal',
    'privacy',
    'terms',
    'tos',
    'whois',
    'postmaster',
    'hostmaster',
    'webmaster',
    'noreply',
    'no-reply',
    'autodiscover',
    'autoconfig',
    'mta-sts',
    'vz',
    'vz-builder',
    'builder',
    'business',
    'desk',
    'links',
    'proxy',
    'worker',
    'workers',
    'edge',
    'gateway',
    'webhook',
    'webhooks',
    'cron',
    'rss',
    'sitemap',
    'robots',
  ],
  'jajanan.online': ['demo', 'selfhost', 'reseller-demo', 'marketplace', 'store-admin'],
  'kaca.blog': ['go-blog', 'goblog', 'blog', 'editorial-admin'],
  'kopi.pw': ['lovelogicai', 'lovelogicalai', 'bladegenerator'],
  'orgz.top': ['wiyataxlms', 'myvault', 'qioslink-demo', 'semangatliterasi'],
};

const RESERVED_PATTERN_RULES: ReadonlyArray<{
  id: string;
  regex: RegExp;
  label: string;
}> = [
  { id: 'underscore_service', regex: /^_/, label: 'Prefiks record layanan DNS (_dmarc, _acme-challenge, dll.)' },
  { id: 'punycode', regex: /^xn--/, label: 'Prefiks IDN Punycode (xn--) dicadangkan sistem' },
  { id: 'vz_brand_prefix', regex: /^vz-/, label: 'Prefiks brand ekosistem (vz-*) dicadangkan sistem' },
  { id: 'nameserver_pattern', regex: /^ns\d+$/, label: 'Pola nameserver (ns1, ns2, ...) dicadangkan sistem' },
  {
    id: 'infra_suffix',
    regex: /-(admin|auth|sso|internal|system|api|mail|webmail|status|health|cpanel)$/,
    label: 'Akhiran infrastruktur/keamanan (-admin, -auth, -api, -status, dll.) dicadangkan sistem',
  },
  {
    id: 'infra_prefix',
    regex: /^(admin|auth|sso|internal|system|cpanel|webmail)-/,
    label: 'Prefiks infrastruktur/keamanan (admin-, auth-, sso-, system-, dll.) dicadangkan sistem',
  },
];

export interface ReservedGuardResult {
  reserved: boolean;
  ruleId?: string;
  reason?: string;
}

/**
 * Multi-layer guard blocking exact global reserved names, per-domain active system/project names,
 * and structural DNS/security patterns (e.g. `_acme-challenge`, `xn--`, `vz-*`, `*-admin`).
 */
export function checkReservedSubdomainGuard(
  rawSlug: string,
  rootDomain: WildcardRootDomain
): ReservedGuardResult {
  const loweredRaw = rawSlug.toLowerCase().trim();
  if (loweredRaw.startsWith('_')) {
    return {
      reserved: true,
      ruleId: 'underscore_service',
      reason: 'Prefiks underscore (_) dicadangkan khusus untuk record layanan DNS sistem.',
    };
  }
  if (loweredRaw.startsWith('xn--')) {
    return {
      reserved: true,
      ruleId: 'punycode',
      reason: 'Prefiks IDN Punycode (xn--) dicadangkan oleh sistem dan tidak diperbolehkan sebagai subdomain.',
    };
  }

  const normalized = sanitizeSlug(rawSlug);
  if (!normalized) {
    return { reserved: false };
  }

  const globalReserved = RESERVED_SLUGS['*'] ?? [];
  if (globalReserved.includes(normalized)) {
    return {
      reserved: true,
      ruleId: 'global_reserved',
      reason: `Subdomain "${normalized}.${rootDomain}" termasuk daftar cadangan sistem global ekosistem vz.gay.`,
    };
  }

  const domainReserved = RESERVED_SLUGS[rootDomain] ?? [];
  if (domainReserved.includes(normalized)) {
    return {
      reserved: true,
      ruleId: 'domain_reserved',
      reason: `Subdomain "${normalized}.${rootDomain}" dicadangkan khusus untuk layanan aktif pada zona .${rootDomain}.`,
    };
  }

  for (const rule of RESERVED_PATTERN_RULES) {
    if (rule.regex.test(normalized)) {
      return {
        reserved: true,
        ruleId: rule.id,
        reason: `Subdomain "${normalized}.${rootDomain}" ditolak oleh guard sistem: ${rule.label}.`,
      };
    }
  }

  return { reserved: false };
}

export interface DomainRuleDescriptor {
  allowedDomains: WildcardRootDomain[];
  defaultDomain: WildcardRootDomain;
  locked: boolean;
  reasonId: string;
  reasonEn: string;
}

/**
 * Enforces vz.gay's strict 3-way mutually exclusive wildcard subdomain rules:
 * - blog (go-blog.vz.gay) -> STRICTLY *.kaca.blog only (locked)
 * - business / marketplace (business.vz.gay OR builder.vz.gay in business/marketplace mode) -> STRICTLY *.jajanan.online only (locked)
 * - builder (builder.vz.gay in individual/personal mode) -> STRICTLY *.orgz.top and *.kopi.pw only (cannot use *.jajanan.online or *.kaca.blog)
 */
export function getAllowedDomainsForService(
  service: ServiceType,
  accountMode: BuilderAccountMode = 'personal'
): DomainRuleDescriptor {
  if (service === 'blog') {
    return {
      allowedDomains: ['kaca.blog'],
      defaultDomain: 'kaca.blog',
      locked: true,
      reasonId:
        'Go-Blog (go-blog.vz.gay) terkunci eksklusif pada subdomain wildcard *.kaca.blog.',
      reasonEn:
        'Go-Blog (go-blog.vz.gay) is strictly locked to *.kaca.blog wildcard subdomains.',
    };
  }

  if (service === 'business' || accountMode === 'business') {
    return {
      allowedDomains: ['jajanan.online'],
      defaultDomain: 'jajanan.online',
      locked: true,
      reasonId:
        'Marketplace / VZ Business terkunci eksklusif pada subdomain *.jajanan.online (edisi SaaS, sponsor jajanserver.com; demo.jajanan.online dicadangkan untuk kode self-hosted).',
      reasonEn:
        'Marketplace / VZ Business is strictly locked to *.jajanan.online (SaaS edition, sponsored by jajanserver.com; demo.jajanan.online is reserved for self-hosted code).',
    };
  }

  return {
    allowedDomains: ['orgz.top', 'kopi.pw'],
    defaultDomain: 'orgz.top',
    locked: false,
    reasonId:
      'VZ Web Builder (Individual / Personal) hanya mendukung *.orgz.top dan *.kopi.pw. Domain *.jajanan.online khusus Marketplace dan *.kaca.blog khusus Go-Blog.',
    reasonEn:
      'VZ Web Builder (Individual / Personal) supports *.orgz.top and *.kopi.pw only. *.jajanan.online is reserved exclusively for Marketplace and *.kaca.blog for Go-Blog.',
  };
}

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export interface SubdomainValidationResult {
  valid: boolean;
  normalizedSlug: string;
  hostname: string;
  errorCode?:
    | 'INVALID_SLUG'
    | 'RESERVED_SLUG'
    | 'DOMAIN_NOT_ALLOWED'
    | 'DUPLICATE_HOSTNAME';
  errorMessage?: string;
  reservedRuleId?: string;
}

export function validateSiteSubdomain(params: {
  slug: string;
  rootDomain: WildcardRootDomain;
  service: ServiceType;
  accountMode: BuilderAccountMode;
  existingHostnames?: string[];
  excludeHostname?: string;
}): SubdomainValidationResult {
  const rawSlugTrimmed = params.slug.toLowerCase().trim();
  const normalizedSlug = sanitizeSlug(params.slug);
  const rules = getAllowedDomainsForService(params.service, params.accountMode);

  // Guard leading underscore / DNS service labels before stripping characters
  if (rawSlugTrimmed.startsWith('_')) {
    return {
      valid: false,
      normalizedSlug,
      hostname: normalizedSlug ? `${normalizedSlug}.${params.rootDomain}` : '',
      errorCode: 'RESERVED_SLUG',
      reservedRuleId: 'underscore_service',
      errorMessage:
        'Prefiks underscore (_) dicadangkan khusus untuk record layanan DNS sistem.',
    };
  }

  if (!normalizedSlug || normalizedSlug.length < 3) {
    return {
      valid: false,
      normalizedSlug,
      hostname: '',
      errorCode: 'INVALID_SLUG',
      errorMessage: 'Slug subdomain minimal 3 karakter huruf kecil, angka, atau tanda hubung.',
    };
  }

  if (!rules.allowedDomains.includes(params.rootDomain)) {
    return {
      valid: false,
      normalizedSlug,
      hostname: `${normalizedSlug}.${params.rootDomain}`,
      errorCode: 'DOMAIN_NOT_ALLOWED',
      errorMessage: `Domain .${params.rootDomain} tidak diizinkan untuk layanan ${params.service}. Pilihan valid: ${rules.allowedDomains.map((d) => `.${d}`).join(', ')}.`,
    };
  }

  const reservedGuard = checkReservedSubdomainGuard(params.slug, params.rootDomain);
  if (reservedGuard.reserved) {
    return {
      valid: false,
      normalizedSlug,
      hostname: `${normalizedSlug}.${params.rootDomain}`,
      errorCode: 'RESERVED_SLUG',
      reservedRuleId: reservedGuard.ruleId,
      errorMessage:
        reservedGuard.reason ??
        `Subdomain "${normalizedSlug}.${params.rootDomain}" dicadangkan oleh sistem ekosistem vz.gay.`,
    };
  }

  const hostname = `${normalizedSlug}.${params.rootDomain}`;
  const existing = (params.existingHostnames ?? []).map((h) => h.toLowerCase());
  const excluded = params.excludeHostname?.toLowerCase();
  if (existing.includes(hostname) && hostname !== excluded) {
    return {
      valid: false,
      normalizedSlug,
      hostname,
      errorCode: 'DUPLICATE_HOSTNAME',
      errorMessage: `Subdomain "${hostname}" sudah digunakan oleh situs lain.`,
    };
  }

  return {
    valid: true,
    normalizedSlug,
    hostname,
  };
}

export type ResolvedHostRoute =
  | {
      kind: 'portal';
      host: PortalHost;
      defaultServiceFilter: ServiceType | 'all';
      brandTitle: string;
      brandSubtitleId: string;
      brandSubtitleEn: string;
    }
  | {
      kind: 'tenant';
      hostname: string;
      slug: string;
      rootDomain: WildcardRootDomain;
      inferredService: ServiceType;
    };

export function resolveIncomingHost(rawHost: string): ResolvedHostRoute {
  const host = rawHost.toLowerCase().trim().split(':')[0];

  // Primary 3-in-1 Worker canonical portal hosts
  // Note: alias/root 301 redirects (goblog.vz.gay, blog.vz.gay, kaca.blog -> go-blog.vz.gay)
  // are handled separately by the dedicated vz-wildcard-proxy Worker.
  if (host === 'business.vz.gay') {
    return {
      kind: 'portal',
      host: 'business.vz.gay',
      defaultServiceFilter: 'business',
      brandTitle: 'VZ Business',
      brandSubtitleId: 'Marketplace & Storefront Builder · *.jajanan.online',
      brandSubtitleEn: 'SaaS Marketplace & Storefront Builder · *.jajanan.online',
    };
  }

  if (host === 'go-blog.vz.gay') {
    return {
      kind: 'portal',
      host: 'go-blog.vz.gay',
      defaultServiceFilter: 'blog',
      brandTitle: 'Go-Blog',
      brandSubtitleId: 'Platform Blogging & Auto-Posting · *.kaca.blog',
      brandSubtitleEn: 'Blogging & Auto-Posting Platform · *.kaca.blog',
    };
  }

  // Wildcard tenant subdomains (*.kaca.blog, *.orgz.top, *.jajanan.online, *.kopi.pw)
  for (const rootDomain of WILDCARD_DOMAINS) {
    const suffix = `.${rootDomain}`;
    if (host.endsWith(suffix) && host.length > suffix.length) {
      const slug = host.slice(0, -suffix.length);
      if (!slug.includes('.') && slug.length >= 2) {
        const inferredService: ServiceType =
          rootDomain === 'kaca.blog'
            ? 'blog'
            : rootDomain === 'jajanan.online'
              ? 'business'
              : 'builder';
        return {
          kind: 'tenant',
          hostname: host,
          slug,
          rootDomain,
          inferredService,
        };
      }
    }
  }

  // Default hub: builder.vz.gay (also handles localhost / preview hosts)
  return {
    kind: 'portal',
    host: 'builder.vz.gay',
    defaultServiceFilter: 'all',
    brandTitle: 'VZ Builder',
    brandSubtitleId: '3-in-1 Web Builder, Go-Blog & Marketplace',
    brandSubtitleEn: '3-in-1 Web Builder, Go-Blog & Marketplace',
  };
}

export type PortalNavigationAction =
  | { mode: 'redirect'; href: string; host: PortalHost }
  | { mode: 'local_switch'; host: PortalHost };

/**
 * Mirrors nabhan-rp/vzmail's dedicated-subdomain navigation pattern:
 * - On live production vz.gay / tenant hosts, switching portal in the dropdown
 *   navigates directly to the target dedicated subdomain (e.g. https://business.vz.gay)
 *   so each service runs on its own origin & session.
 * - On localhost / preview hosts, switches the active workspace view in-place.
 */
export function resolvePortalNavigationAction(
  currentHostname: string,
  targetHost: PortalHost
): PortalNavigationAction {
  const normalizedCurrent = currentHostname.toLowerCase().trim().split(':')[0];
  const isProductionEcosystemHost =
    PORTAL_HOSTS.includes(normalizedCurrent as PortalHost) ||
    normalizedCurrent === 'vz.gay' ||
    normalizedCurrent.endsWith('.vz.gay') ||
    WILDCARD_DOMAINS.some(
      (domain) => normalizedCurrent === domain || normalizedCurrent.endsWith(`.${domain}`)
    );

  if (isProductionEcosystemHost && normalizedCurrent !== targetHost) {
    return {
      mode: 'redirect',
      href: `https://${targetHost}`,
      host: targetHost,
    };
  }

  return {
    mode: 'local_switch',
    host: targetHost,
  };
}

export const DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT = 25;
export const LEGACY_BLOG_DAILY_FAIR_USE_LIMIT = 10;
export const DEFAULT_BLOG_FIXED_CAP_FALLBACK = 50;
export const MAX_BLOG_POST_BODY_CHARS = 50_000;

export function getEffectiveBlogLimitConfig(site: SiteProject): {
  mode: 'unlimited_fair_use' | 'fixed_cap';
  dailyFairUseLimit: number;
  maxTotalPosts: number;
} {
  const cfg = site.blogLimitConfig;
  const mode = cfg?.mode === 'fixed_cap' ? 'fixed_cap' : 'unlimited_fair_use';
  const dailyFairUseLimit = Math.max(
    1,
    Math.min(100, Math.floor(cfg?.dailyFairUseLimit ?? DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT))
  );
  const maxTotalPosts = Math.max(
    1,
    Math.min(10_000, Math.floor(cfg?.maxTotalPosts ?? DEFAULT_BLOG_FIXED_CAP_FALLBACK))
  );
  return { mode, dailyFairUseLimit, maxTotalPosts };
}

export interface BlogPostQuotaCheck {
  allowed: boolean;
  mode: 'unlimited_fair_use' | 'fixed_cap';
  totalPosts: number;
  maxTotalPosts: number | null;
  postsPublishedToday: number;
  dailyFairUseLimit: number;
  errorMessage?: string;
}

/**
 * Evaluates Go-Blog post limits:
 * - Default mode (`unlimited_fair_use`): Unlimited total articles, guarded by a fair-use
 *   daily publishing rate limit (default 25 posts/day) and max 50,000 chars per article.
 * - Optional `fixed_cap` mode: Enforces an explicit total article ceiling configured per blog.
 */
export function evaluateBlogPostQuota(params: {
  site: SiteProject;
  nextPosts: SiteProject['posts'];
  nowIso?: string;
}): BlogPostQuotaCheck {
  const { site, nextPosts } = params;
  const todayPrefix = (params.nowIso ?? new Date().toISOString()).slice(0, 10);
  const cfg = getEffectiveBlogLimitConfig(site);

  const existingIds = new Set(site.posts.map((p) => p.id));
  const newlyAdded = nextPosts.filter((p) => !existingIds.has(p.id));

  const postsToday = nextPosts.filter((p) =>
    (p.publishedAt ?? p.updatedAt).slice(0, 10) === todayPrefix
  ).length;

  for (const post of newlyAdded) {
    if (post.content.length > MAX_BLOG_POST_BODY_CHARS) {
      return {
        allowed: false,
        mode: cfg.mode,
        totalPosts: nextPosts.length,
        maxTotalPosts: cfg.mode === 'fixed_cap' ? cfg.maxTotalPosts : null,
        postsPublishedToday: postsToday,
        dailyFairUseLimit: cfg.dailyFairUseLimit,
        errorMessage: `Panjang isi artikel melebihi batas wajar ${MAX_BLOG_POST_BODY_CHARS.toLocaleString('id-ID')} karakter.`,
      };
    }
  }

  if (site.service !== 'blog' || newlyAdded.length === 0) {
    return {
      allowed: true,
      mode: cfg.mode,
      totalPosts: nextPosts.length,
      maxTotalPosts: cfg.mode === 'fixed_cap' ? cfg.maxTotalPosts : null,
      postsPublishedToday: postsToday,
      dailyFairUseLimit: cfg.dailyFairUseLimit,
    };
  }

  if (cfg.mode === 'fixed_cap' && nextPosts.length > cfg.maxTotalPosts) {
    return {
      allowed: false,
      mode: cfg.mode,
      totalPosts: nextPosts.length,
      maxTotalPosts: cfg.maxTotalPosts,
      postsPublishedToday: postsToday,
      dailyFairUseLimit: cfg.dailyFairUseLimit,
      errorMessage: `Batas maksimal ${cfg.maxTotalPosts} artikel untuk blog ini telah tercapai. Hapus artikel lama atau ubah ke mode Unlimited (Fair-Use) di Pengaturan.`,
    };
  }

  if (postsToday > cfg.dailyFairUseLimit) {
    return {
      allowed: false,
      mode: cfg.mode,
      totalPosts: nextPosts.length,
      maxTotalPosts: cfg.mode === 'fixed_cap' ? cfg.maxTotalPosts : null,
      postsPublishedToday: postsToday,
      dailyFairUseLimit: cfg.dailyFairUseLimit,
      errorMessage: `Batas wajar harian Go-Blog (${cfg.dailyFairUseLimit} artikel/hari) telah tercapai untuk mencegah spam. Total artikel tetap unlimited — silakan lanjutkan besok atau jadwalkan lewat Auto-Post.`,
    };
  }

  return {
    allowed: true,
    mode: cfg.mode,
    totalPosts: nextPosts.length,
    maxTotalPosts: cfg.mode === 'fixed_cap' ? cfg.maxTotalPosts : null,
    postsPublishedToday: postsToday,
    dailyFairUseLimit: cfg.dailyFairUseLimit,
  };
}

/**
 * Validates URLs before forwarding to links.vz.gay (imy.li) shortlink API.
 * Strictly permits only HTTPS URLs within the vz.gay multi-tenant ecosystem.
 */
export function validateShortlinkTargetUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) {
    return { valid: false, error: 'URL tujuan tidak boleh kosong.' };
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== 'https:') {
      return { valid: false, error: 'Hanya alamat https:// yang diperbolehkan untuk tautan pendek imy.li.' };
    }
    const host = parsed.hostname.toLowerCase();
    const isAllowedEcosystem =
      host === 'vz.gay' ||
      host.endsWith('.vz.gay') ||
      WILDCARD_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));

    if (!isAllowedEcosystem) {
      return {
        valid: false,
        error: 'Pemendek tautan imy.li di VZ Builder hanya menerima domain situs ekosistem vz.gay (*.kaca.blog, *.jajanan.online, *.orgz.top, *.kopi.pw, *.vz.gay).',
      };
    }

    return { valid: true, normalizedUrl: parsed.toString() };
  } catch {
    return { valid: false, error: 'Format URL tujuan tidak valid.' };
  }
}

export interface BuildVzLinksUpstreamHeadersInput {
  actorEmail: string;
  incomingAuthHeader?: string | null;
  incomingOrigin?: string | null;
  ecosystemApiKey?: string | null;
}

/**
 * Builds the server-to-server request headers forwarded from VZ Builder
 * (`app/api/shortlinks/route.ts`) to `https://links.vz.gay/api/links/shortlinks`
 * so authenticated SSO users bypass Turnstile and bind shortlink ownership (`ownerUser`).
 */
export function buildVzLinksUpstreamHeaders(
  input: BuildVzLinksUpstreamHeadersInput
): Record<string, string> {
  const incomingAuthHeader = (input.incomingAuthHeader ?? '').trim();
  const incomingOrigin = (input.incomingOrigin ?? '').trim() || 'https://builder.vz.gay';
  const ecosystemApiKey = (input.ecosystemApiKey ?? '').trim();

  const upstreamHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Origin: incomingOrigin.startsWith('https://') ? incomingOrigin : 'https://builder.vz.gay',
    Referer: 'https://builder.vz.gay/',
    'X-VZ-Actor-Email': input.actorEmail.trim().toLowerCase(),
  };
  if (incomingAuthHeader) {
    upstreamHeaders.Authorization = incomingAuthHeader;
  }
  if (ecosystemApiKey) {
    upstreamHeaders['X-VZ-Ecosystem-Key'] = ecosystemApiKey;
  }
  return upstreamHeaders;
}

/**
 * Allows only safe raster image URLs (internal media proxy, local assets, https URLs,
 * or safe non-SVG raster data URIs). Explicitly blocks javascript: and image/svg+xml.
 */
export function sanitizeMediaImageUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/media/') || trimmed.startsWith('/assets/')) {
    return trimmed;
  }
  if (/^data:image\/(webp|avif|jpeg|jpg|png|gif);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Strict URL sanitizer blocking javascript:, data:, vbscript: schemes.
 */
export function sanitizeHref(rawUrl: string | undefined, fallback = '#'): string {
  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
  } catch {
    return fallback;
  }
  return fallback;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildTenantRssXml(site: SiteProject): string {
  const publishedPosts = site.posts
    .filter((p) => p.status === 'published')
    .sort((a, b) => (b.publishedAt ?? b.updatedAt).localeCompare(a.publishedAt ?? a.updatedAt));

  const itemsXml = publishedPosts
    .map((post) => {
      const link = `https://${site.hostname}/post/${encodeURIComponent(post.slug)}`;
      const pubDate = new Date(post.publishedAt ?? post.updatedAt).toUTCString();
      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <description>${escapeXml(post.excerpt || post.content.slice(0, 180))}</description>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    `    <title>${escapeXml(site.seoTitle || site.name)}</title>`,
    `    <link>https://${escapeXml(site.hostname)}/</link>`,
    `    <description>${escapeXml(site.seoDescription || site.name)}</description>`,
    `    <lastBuildDate>${escapeXml(new Date(site.updatedAt).toUTCString())}</lastBuildDate>`,
    itemsXml,
    '  </channel>',
    '</rss>',
  ].join('\n');
}

export function buildTenantSitemapXml(site: SiteProject): string {
  const baseUrl = `https://${site.hostname}`;
  const urls: Array<{ loc: string; lastmod: string; priority: string }> = [
    { loc: `${baseUrl}/`, lastmod: site.updatedAt.slice(0, 10), priority: '1.0' },
  ];

  for (const post of site.posts.filter((p) => p.status === 'published')) {
    urls.push({
      loc: `${baseUrl}/post/${encodeURIComponent(post.slug)}`,
      lastmod: (post.publishedAt ?? post.updatedAt).slice(0, 10),
      priority: '0.8',
    });
  }

  for (const product of site.products.filter((p) => p.status === 'active')) {
    urls.push({
      loc: `${baseUrl}/product/${encodeURIComponent(product.sku.toLowerCase())}`,
      lastmod: product.publishedAt.slice(0, 10),
      priority: '0.8',
    });
  }

  const entries = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>`;
}

export function buildTenantJsonLd(site: SiteProject): Record<string, unknown> {
  if (site.service === 'blog') {
    return {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: site.seoTitle || site.name,
      description: site.seoDescription,
      url: `https://${site.hostname}/`,
      publisher: {
        '@type': 'Organization',
        name: 'Go-Blog · PT Galeri Langkah Bahagia Yuwana (galbay)',
      },
      blogPost: site.posts
        .filter((p) => p.status === 'published')
        .slice(0, 10)
        .map((p) => ({
          '@type': 'BlogPosting',
          headline: p.title,
          description: p.excerpt,
          datePublished: p.publishedAt ?? p.updatedAt,
          author: { '@type': 'Person', name: p.authorName },
          url: `https://${site.hostname}/post/${p.slug}`,
        })),
    };
  }

  if (site.service === 'business') {
    return {
      '@context': 'https://schema.org',
      '@type': 'Store',
      name: site.seoTitle || site.name,
      description: site.seoDescription,
      url: `https://${site.hostname}/`,
      hasOfferCatalog: {
        '@type': 'OfferCatalog',
        name: `${site.name} Catalog`,
        itemListElement: site.products
          .filter((p) => p.status === 'active')
          .slice(0, 12)
          .map((p) => ({
            '@type': 'Offer',
            priceCurrency: 'IDR',
            price: p.priceIdr,
            availability:
              p.stock > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            itemOffered: {
              '@type': 'Product',
              name: p.name,
              sku: p.sku,
              description: p.summary,
            },
          })),
      },
    };
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: site.seoTitle || site.name,
    description: site.seoDescription,
    url: `https://${site.hostname}/`,
  };
}
