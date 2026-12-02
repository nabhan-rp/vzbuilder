import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyImportPlanToSite,
  buildDefaultGitHubRepoDescription,
  buildDefaultGitHubRepoName,
  buildExportEntriesForMode,
  computeSimpleLineDiff,
  detectCommonRootPrefix,
  detectRemoteCommitDivergence,
  generateAutoNumberedPath,
  normalizeIncomingFilePath,
  planImportReconciliation,
  sanitizeGitHubRepoName,
} from './codeStudioTransfer';
import { createZipArchive, extractZipArchive, sanitizeArchiveEntryPath } from './zipCodec';
import type { SiteProject } from './types';

function makeSampleBusinessSite(): SiteProject {
  const now = '2026-12-01T10:00:00.000Z';
  return {
    id: 'site_bus_test_01',
    name: 'Warung Kopi Nusantara',
    service: 'business',
    accountMode: 'business',
    slug: 'warung-kopi',
    rootDomain: 'jajanan.online',
    hostname: 'warung-kopi.jajanan.online',
    status: 'published',
    ownerEmail: 'owner@example.com',
    seoTitle: 'Warung Kopi Nusantara',
    seoDescription: 'Kopi segar langsung dari petani Indonesia.',
    theme: {
      accentHex: '#B45309',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    blocks: [
      {
        id: 'blk_hero_1',
        type: 'hero',
        visible: true,
        eyebrow: 'ETALASE RESMI',
        heading: 'Warung Kopi — Segar Setiap Hari',
        subheading: 'Pesan langsung dari dapur kami.',
        ctaLabel: 'Belanja Sekarang',
        ctaHref: '#catalog',
      },
    ],
    posts: [],
    products: [
      {
        id: 'prod_1',
        sku: 'KOPI-GAYO',
        name: 'Kopi Arabika Gayo 250g',
        category: 'Biji Kopi',
        priceIdr: 85000,
        stock: 20,
        summary: 'Sangrai medium-light dari dataran tinggi Gayo.',
        checkoutUrl: '#checkout',
        qrisNote: 'Scan QRIS Warung Kopi',
        status: 'active',
        featured: true,
        publishedAt: now,
      },
    ],
    webhookEnabled: false,
    webhookTokenPreview: '',
    rssEnabled: false,
    monthlyViews: 120,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
  };
}

function makeSampleBlogSite(): SiteProject {
  const now = '2026-12-01T10:00:00.000Z';
  return {
    ...makeSampleBusinessSite(),
    id: 'site_blog_test_01',
    name: 'Catatan Teknologi',
    service: 'blog',
    accountMode: 'personal',
    slug: 'catatan',
    rootDomain: 'kaca.blog',
    hostname: 'catatan.kaca.blog',
    products: [],
    posts: [
      {
        id: 'post_1',
        slug: 'halo-dunia',
        title: 'Halo Dunia',
        excerpt: 'Artikel perdana',
        content: 'Isi artikel pertama untuk pengujian ekspor statis.',
        authorName: 'Admin',
        tags: ['rilis'],
        status: 'published',
        publishedAt: now,
        scheduledAt: null,
        source: 'manual',
        updatedAt: now,
      },
    ],
  };
}

test('zipCodec round-trips STORE and DEFLATE entries cleanly with UTF-8 content', async () => {
  const largeHtml = '<section>' + 'Halo Warung Kopi Nusantara! '.repeat(60) + '</section>';
  const archive = await createZipArchive([
    { path: 'src/pages/index.html', content: largeHtml },
    { path: 'src/styles/theme.css', content: ':root { --vz-accent: #b45309; }' },
    { path: 'content/products/kopi-gayo.jsonl.txt', content: '{"sku":"KOPI-GAYO"}' },
  ]);

  const extracted = await extractZipArchive(archive);
  assert.equal(extracted.skippedUnsafePaths.length, 0);
  assert.equal(extracted.files.length, 3);
  assert.equal(extracted.files[0].path, 'src/pages/index.html');
  assert.equal(extracted.files[0].text, largeHtml);
  assert.equal(extracted.files[2].path, 'content/products/kopi-gayo.jsonl.txt');
});

test('zipCodec rejects Zip-Slip traversal and macOS junk paths', () => {
  assert.equal(sanitizeArchiveEntryPath('../etc/passwd'), null);
  assert.equal(sanitizeArchiveEntryPath('/absolute/path.html'), null);
  assert.equal(sanitizeArchiveEntryPath('C:\\Windows\\evil.js'), null);
  assert.equal(sanitizeArchiveEntryPath('__MACOSX/._index.html'), null);
  assert.equal(sanitizeArchiveEntryPath('src/pages/index.html'), 'src/pages/index.html');
});

test('buildExportEntriesForMode isolates only target site data across all 4 modes', () => {
  const site = makeSampleBusinessSite();

  const rawBundle = buildExportEntriesForMode(site, [], 'raw_tree');
  assert.equal(rawBundle.isolatedTenantOnly, true);
  assert.ok(rawBundle.entries.some((e) => e.path === 'src/pages/index.html'));
  assert.ok(rawBundle.entries.some((e) => e.path === 'config/site.manifest.jsonl.txt'));
  assert.ok(rawBundle.entries.some((e) => e.path === 'content/products/kopi-gayo.jsonl.txt'));

  const distBundle = buildExportEntriesForMode(site, [], 'server_dist_only', { minify: true });
  assert.ok(distBundle.entries.some((e) => e.path === 'index.html'));
  assert.ok(distBundle.entries.some((e) => e.path === 'assets/theme.css'));
  assert.ok(distBundle.entries.some((e) => e.path === 'products/catalog.jsonl.txt'));
  assert.ok(distBundle.entries.some((e) => e.path === 'robots.txt'));
  assert.ok(distBundle.entries.some((e) => e.path === 'sitemap.xml'));
  // Ensure no builder internal paths leak into dist
  assert.ok(!distBundle.entries.some((e) => e.path.includes('BuilderShell')));
  assert.ok(!distBundle.entries.some((e) => e.path.includes('package.json')));

  const combinedBundle = buildExportEntriesForMode(site, [], 'combined_src_dist', {
    minify: true,
    builtOnServer: true,
  });
  assert.ok(combinedBundle.entries.some((e) => e.path === 'src/pages/index.html'));
  assert.ok(combinedBundle.entries.some((e) => e.path === 'dist/index.html'));
  assert.ok(combinedBundle.entries.some((e) => e.path === 'BUILD-INFO.txt'));
});

test('static dist build generates per-post HTML pages for Go-Blog sites', () => {
  const blog = makeSampleBlogSite();
  const dist = buildExportEntriesForMode(blog, [], 'static_dist');
  const postEntry = dist.entries.find((e) => e.path === 'posts/halo-dunia.html');
  assert.ok(postEntry);
  assert.ok(String(postEntry.content).includes('Halo Dunia'));
});

test('generateAutoNumberedPath handles compound .jsonl.txt and increments cleanly', () => {
  const existing = new Set([
    'content/products/kopi-gayo.jsonl.txt',
    'content/products/kopi-gayo-2.jsonl.txt',
    'src/components/banner.html',
  ]);
  assert.equal(
    generateAutoNumberedPath('content/products/kopi-gayo.jsonl.txt', existing),
    'content/products/kopi-gayo-3.jsonl.txt'
  );
  assert.equal(
    generateAutoNumberedPath('src/components/banner.html', existing),
    'src/components/banner-2.html'
  );
});

test('normalizeIncomingFilePath strips GitHub archive root wrapper and maps loose files', () => {
  const prefix = detectCommonRootPrefix([
    'my-site-main/src/pages/index.html',
    'my-site-main/src/styles/theme.css',
  ]);
  assert.equal(prefix, 'my-site-main/');
  assert.equal(
    normalizeIncomingFilePath('my-site-main/src/pages/index.html', prefix),
    'src/pages/index.html'
  );
  assert.equal(normalizeIncomingFilePath('index.html', null), 'src/pages/index.html');
  assert.equal(normalizeIncomingFilePath('kopi-baru.json', null), 'content/products/kopi-baru.jsonl.txt');
  assert.equal(normalizeIncomingFilePath('../secret.txt', null), null);
});

test('computeSimpleLineDiff counts added and removed lines accurately', () => {
  const diff = computeSimpleLineDiff('line1\noldLine\nline3', 'line1\nnewLine\nline3\nline4');
  assert.equal(diff.removedCount, 1);
  assert.equal(diff.addedCount, 2);
});

test('planImportReconciliation + applyImportPlanToSite supports renamed product creating new catalog entry', () => {
  const site = makeSampleBusinessSite();
  const incomingJson = JSON.stringify(
    {
      sku: 'KOPI-GAYO',
      name: 'Kopi Arabika Gayo Edisi Baru',
      category: 'Biji Kopi',
      priceIdr: 99000,
      stock: 15,
      status: 'active',
      summary: 'Panen terbaru.',
    },
    null,
    2
  );

  const plan = planImportReconciliation(site, [], [
    { path: 'content/products/kopi-gayo.jsonl.txt', content: incomingJson },
  ]);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].status, 'conflict');

  // User clicks Auto-Number Rename so original product is NOT overwritten!
  const renamedPlan = [
    {
      ...plan[0],
      targetPath: 'content/products/kopi-gayo-2.jsonl.txt',
      action: 'rename_new' as const,
    },
  ];
  const applied = applyImportPlanToSite(site, renamedPlan, 'diff_review');
  assert.equal(applied.appliedCount, 1);
  assert.equal(applied.renamedCount, 1);
  assert.equal(applied.nextSite.products.length, 2);
  assert.equal(applied.nextSite.products[0].sku, 'KOPI-GAYO');
  assert.equal(applied.nextSite.products[1].sku, 'KOPI-GAYO-2');
  assert.equal(applied.nextSite.products[1].priceIdr, 99000);
});

test('GitHub repo name helper and Auto-Detect Pull divergence detection work accurately', () => {
  const site = makeSampleBusinessSite();
  assert.equal(sanitizeGitHubRepoName('  My Awesome!! Repo  '), 'my-awesome-repo');
  assert.equal(buildDefaultGitHubRepoName(site), 'vz-warung-kopi-jajanan-online');
  assert.ok(buildDefaultGitHubRepoDescription(site).includes('Kopi segar'));

  assert.equal(detectRemoteCommitDivergence('abc123', 'abc123').hasRemoteUpdate, false);
  assert.equal(detectRemoteCommitDivergence('abc123', 'def456').hasRemoteUpdate, true);
  assert.equal(detectRemoteCommitDivergence(null, 'def456').reason, 'first_sync_needed');
  assert.equal(detectRemoteCommitDivergence('abc123', null).hasRemoteUpdate, false);
});
