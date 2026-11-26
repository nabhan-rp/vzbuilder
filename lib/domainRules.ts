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
    'auth',
    'accounts',
    'mail',
    'smtp',
    'ftp',
    'ns1',
    'ns2',
    'cdn',
    'static',
    'assets',
    'status',
    'support',
    'billing',
    'root',
    'system',
    'vz',
  ],
  'jajanan.online': ['demo', 'selfhost', 'reseller-demo'],
  'kaca.blog': ['go-blog', 'goblog', 'blog'],
  'kopi.pw': ['lovelogicai', 'lovelogicalai', 'bladegenerator'],
  'orgz.top': ['wiyataxlms', 'myvault', 'qioslink-demo', 'semangatliterasi'],
};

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
}

export function validateSiteSubdomain(params: {
  slug: string;
  rootDomain: WildcardRootDomain;
  service: ServiceType;
  accountMode: BuilderAccountMode;
  existingHostnames?: string[];
  excludeHostname?: string;
}): SubdomainValidationResult {
  const normalizedSlug = sanitizeSlug(params.slug);
  const rules = getAllowedDomainsForService(params.service, params.accountMode);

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

  const globalReserved = RESERVED_SLUGS['*'] ?? [];
  const domainReserved = RESERVED_SLUGS[params.rootDomain] ?? [];
  if (globalReserved.includes(normalizedSlug) || domainReserved.includes(normalizedSlug)) {
    return {
      valid: false,
      normalizedSlug,
      hostname: `${normalizedSlug}.${params.rootDomain}`,
      errorCode: 'RESERVED_SLUG',
      errorMessage: `Subdomain "${normalizedSlug}.${params.rootDomain}" dicadangkan oleh sistem ekosistem vz.gay.`,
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
