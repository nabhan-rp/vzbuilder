import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTenantJsonLd,
  buildTenantRssXml,
  buildTenantSitemapXml,
  getAllowedDomainsForService,
  PORTAL_HOSTS,
  resolveIncomingHost,
  sanitizeHref,
  validateSiteSubdomain,
} from './domainRules';
import { computeNextRunIso, runDueAutoPostJobs } from './autopostEngine';
import type { SiteProject, WorkspaceStoreData } from './types';

test('subdomain rules enforce strict 3-way exclusivity: blog -> .kaca.blog only, marketplace -> .jajanan.online only, personal builder -> .orgz.top & .kopi.pw only', () => {
  const blogRules = getAllowedDomainsForService('blog', 'personal');
  assert.deepEqual(blogRules.allowedDomains, ['kaca.blog']);
  assert.equal(blogRules.defaultDomain, 'kaca.blog');
  assert.equal(blogRules.locked, true);

  const bizRules = getAllowedDomainsForService('business', 'business');
  assert.deepEqual(bizRules.allowedDomains, ['jajanan.online']);
  assert.equal(bizRules.defaultDomain, 'jajanan.online');
  assert.equal(bizRules.locked, true);

  const builderBizMode = getAllowedDomainsForService('builder', 'business');
  assert.deepEqual(builderBizMode.allowedDomains, ['jajanan.online']);
  assert.equal(builderBizMode.defaultDomain, 'jajanan.online');
  assert.equal(builderBizMode.locked, true);

  const builderPersonal = getAllowedDomainsForService('builder', 'personal');
  assert.deepEqual(builderPersonal.allowedDomains, ['orgz.top', 'kopi.pw']);
  assert.equal(builderPersonal.defaultDomain, 'orgz.top');
  assert.equal(builderPersonal.locked, false);
});

test('validateSiteSubdomain blocks disallowed domains (including personal on .jajanan.online/.kaca.blog & marketplace on .orgz.top), reserved slugs, and duplicates', () => {
  const badBlog = validateSiteSubdomain({
    slug: 'cerita-saya',
    rootDomain: 'orgz.top',
    service: 'blog',
    accountMode: 'personal',
  });
  assert.equal(badBlog.valid, false);
  assert.equal(badBlog.errorCode, 'DOMAIN_NOT_ALLOWED');

  const badPersonalJajanan = validateSiteSubdomain({
    slug: 'profil-pribadi',
    rootDomain: 'jajanan.online',
    service: 'builder',
    accountMode: 'personal',
  });
  assert.equal(badPersonalJajanan.valid, false);
  assert.equal(badPersonalJajanan.errorCode, 'DOMAIN_NOT_ALLOWED');

  const badPersonalKaca = validateSiteSubdomain({
    slug: 'profil-pribadi',
    rootDomain: 'kaca.blog',
    service: 'builder',
    accountMode: 'personal',
  });
  assert.equal(badPersonalKaca.valid, false);
  assert.equal(badPersonalKaca.errorCode, 'DOMAIN_NOT_ALLOWED');

  const badMarketplaceOrgz = validateSiteSubdomain({
    slug: 'toko-resmi',
    rootDomain: 'orgz.top',
    service: 'business',
    accountMode: 'business',
  });
  assert.equal(badMarketplaceOrgz.valid, false);
  assert.equal(badMarketplaceOrgz.errorCode, 'DOMAIN_NOT_ALLOWED');

  const reservedDemo = validateSiteSubdomain({
    slug: 'demo',
    rootDomain: 'jajanan.online',
    service: 'business',
    accountMode: 'business',
  });
  assert.equal(reservedDemo.valid, false);
  assert.equal(reservedDemo.errorCode, 'RESERVED_SLUG');

  const reservedLovelogicai = validateSiteSubdomain({
    slug: 'lovelogicai',
    rootDomain: 'kopi.pw',
    service: 'builder',
    accountMode: 'personal',
  });
  assert.equal(reservedLovelogicai.valid, false);
  assert.equal(reservedLovelogicai.errorCode, 'RESERVED_SLUG');

  const reservedWiyata = validateSiteSubdomain({
    slug: 'wiyataxlms',
    rootDomain: 'orgz.top',
    service: 'builder',
    accountMode: 'personal',
  });
  assert.equal(reservedWiyata.valid, false);
  assert.equal(reservedWiyata.errorCode, 'RESERVED_SLUG');

  const dup = validateSiteSubdomain({
    slug: 'kopisenja',
    rootDomain: 'jajanan.online',
    service: 'business',
    accountMode: 'business',
    existingHostnames: ['kopisenja.jajanan.online'],
  });
  assert.equal(dup.valid, false);
  assert.equal(dup.errorCode, 'DUPLICATE_HOSTNAME');

  const goodMarketplace = validateSiteSubdomain({
    slug: 'Warung Kopi 24!',
    rootDomain: 'jajanan.online',
    service: 'business',
    accountMode: 'business',
  });
  assert.equal(goodMarketplace.valid, true);
  assert.equal(goodMarketplace.hostname, 'warung-kopi-24.jajanan.online');

  const goodPersonal = validateSiteSubdomain({
    slug: 'portofolio-saya',
    rootDomain: 'kopi.pw',
    service: 'builder',
    accountMode: 'personal',
  });
  assert.equal(goodPersonal.valid, true);
  assert.equal(goodPersonal.hostname, 'portofolio-saya.kopi.pw');
});

test('resolveIncomingHost routes 3 canonical portal hosts and all 4 wildcard tenant domains (aliases delegated to vz-wildcard-proxy)', () => {
  assert.deepEqual([...PORTAL_HOSTS], [
    'builder.vz.gay',
    'business.vz.gay',
    'go-blog.vz.gay',
  ]);

  const builderRoute = resolveIncomingHost('builder.vz.gay');
  assert.equal(builderRoute.kind, 'portal');
  if (builderRoute.kind === 'portal') {
    assert.equal(builderRoute.host, 'builder.vz.gay');
  }

  const businessRoute = resolveIncomingHost('business.vz.gay');
  assert.equal(businessRoute.kind, 'portal');
  if (businessRoute.kind === 'portal') {
    assert.equal(businessRoute.host, 'business.vz.gay');
  }

  const blogRoute = resolveIncomingHost('go-blog.vz.gay');
  assert.equal(blogRoute.kind, 'portal');
  if (blogRoute.kind === 'portal') {
    assert.equal(blogRoute.host, 'go-blog.vz.gay');
    assert.equal(blogRoute.defaultServiceFilter, 'blog');
  }

  const tenantBlog = resolveIncomingHost('catatan.kaca.blog');
  assert.equal(tenantBlog.kind, 'tenant');
  if (tenantBlog.kind === 'tenant') {
    assert.equal(tenantBlog.inferredService, 'blog');
    assert.equal(tenantBlog.slug, 'catatan');
  }

  const tenantBiz = resolveIncomingHost('kopisenja.jajanan.online');
  assert.equal(tenantBiz.kind, 'tenant');
  if (tenantBiz.kind === 'tenant') {
    assert.equal(tenantBiz.inferredService, 'business');
  }

  const tenantOrgz = resolveIncomingHost('ruangkarya.orgz.top');
  assert.equal(tenantOrgz.kind, 'tenant');
  if (tenantOrgz.kind === 'tenant') {
    assert.equal(tenantOrgz.inferredService, 'builder');
  }

  const tenantKopi = resolveIncomingHost('kopikode.kopi.pw');
  assert.equal(tenantKopi.kind, 'tenant');
  if (tenantKopi.kind === 'tenant') {
    assert.equal(tenantKopi.inferredService, 'builder');
  }
});

test('sanitizeHref blocks javascript: and data: URIs while preserving safe URLs', () => {
  assert.equal(sanitizeHref('javascript:alert(1)'), '#');
  assert.equal(sanitizeHref('data:text/html,<script>alert(1)</script>'), '#');
  assert.equal(sanitizeHref('https://builder.vz.gay/docs'), 'https://builder.vz.gay/docs');
  assert.equal(sanitizeHref('#pricing'), '#pricing');
});

test('runDueAutoPostJobs publishes due blog articles and marketplace products and generates RSS/Sitemap/JSON-LD', () => {
  const blogSite: SiteProject = {
    id: 'site_blog_1',
    name: 'Catatan Edge',
    service: 'blog',
    accountMode: 'personal',
    slug: 'catatan',
    rootDomain: 'kaca.blog',
    hostname: 'catatan.kaca.blog',
    status: 'published',
    ownerEmail: 'dev@vz.gay',
    seoTitle: 'Catatan Edge — Go-Blog',
    seoDescription: 'Artikel teknis Cloudflare Workers & web modern.',
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'editorial', borderRadius: 'medium' },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_***991',
    rssEnabled: true,
    monthlyViews: 1200,
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    publishedAt: '2026-11-20T00:00:00.000Z',
  };

  const bizSite: SiteProject = {
    ...blogSite,
    id: 'site_biz_1',
    name: 'Kopi Senja Store',
    service: 'business',
    accountMode: 'business',
    slug: 'kopisenja',
    rootDomain: 'jajanan.online',
    hostname: 'kopisenja.jajanan.online',
  };

  const store: WorkspaceStoreData = {
    sites: [blogSite, bizSite],
    jobs: [
      {
        id: 'job_1',
        siteId: 'site_blog_1',
        siteHostname: 'catatan.kaca.blog',
        service: 'blog',
        payloadType: 'blog_article',
        title: 'Panduan Wildcard DNS Cloudflare',
        excerpt: 'Cara mengatur wildcard SSL dan routing multi-tenant.',
        body: 'Langkah pertama adalah menambahkan CNAME wildcard ke Cloudflare Workers.',
        tags: ['cloudflare', 'dns'],
        scheduledAt: '2026-11-25T10:00:00.000Z',
        recurrence: 'once',
        status: 'scheduled',
        lastRunAt: null,
        createdAt: '2026-11-24T00:00:00.000Z',
      },
      {
        id: 'job_2',
        siteId: 'site_biz_1',
        siteHostname: 'kopisenja.jajanan.online',
        service: 'business',
        payloadType: 'product_launch',
        title: 'Kopi Arabika Gayo 250g',
        excerpt: 'Roast mingguan segar langsung dari dataran tinggi Gayo.',
        body: 'Tersedia kemasan biji utuh dan giling medium.',
        tags: ['kopi', 'promo'],
        productPriceIdr: 85000,
        productCategory: 'Single Origin',
        productStock: 40,
        scheduledAt: '2026-11-25T11:00:00.000Z',
        recurrence: 'weekly',
        status: 'scheduled',
        lastRunAt: null,
        createdAt: '2026-11-24T00:00:00.000Z',
      },
    ],
    logs: [],
    abuseReports: [],
  };

  const result = runDueAutoPostJobs(store, {
    nowIso: '2026-11-25T12:00:00.000Z',
    trigger: 'cron',
  });

  assert.equal(result.publishedCount, 2);
  const updatedBlog = result.updatedStore.sites.find((s) => s.id === 'site_blog_1')!;
  const updatedBiz = result.updatedStore.sites.find((s) => s.id === 'site_biz_1')!;
  assert.equal(updatedBlog.posts.length, 1);
  assert.equal(updatedBlog.posts[0].slug, 'panduan-wildcard-dns-cloudflare');
  assert.equal(updatedBiz.products.length, 1);
  assert.equal(updatedBiz.products[0].priceIdr, 85000);

  // One-time job becomes published; weekly job reschedules +7 days
  assert.equal(result.updatedStore.jobs[0].status, 'published');
  assert.equal(result.updatedStore.jobs[1].status, 'scheduled');
  assert.equal(
    result.updatedStore.jobs[1].scheduledAt,
    computeNextRunIso('2026-11-25T12:00:00.000Z', 'weekly')
  );

  const rss = buildTenantRssXml(updatedBlog);
  assert.ok(rss.includes('<title>Panduan Wildcard DNS Cloudflare</title>'));
  assert.ok(rss.includes('https://catatan.kaca.blog/post/panduan-wildcard-dns-cloudflare'));

  const sitemap = buildTenantSitemapXml(updatedBiz);
  assert.ok(sitemap.includes('https://kopisenja.jajanan.online/'));

  const jsonLd = buildTenantJsonLd(updatedBiz);
  assert.equal(jsonLd['@type'], 'Store');
});
