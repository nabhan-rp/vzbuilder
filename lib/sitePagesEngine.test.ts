import assert from 'node:assert/strict';
import test from 'node:test';
import {
  convertCsvToJson,
  convertHtmlToPlainText,
  convertJsonToCsv,
  convertMarkdownToSimpleHtml,
  createNewSiteSubPage,
  decodeBase64Utf8,
  encodeBase64Utf8,
  ensureUniquePageSlug,
  isReservedPageSlug,
  resolveEffectiveHeaderNavLinks,
  resolveEffectiveMobileDeckItems,
  resolveInternalPageNavigationTarget,
  sanitizeConverterApiEndpoint,
  sanitizeFooterColumns,
  sanitizeNavLinks,
  sanitizePageSlug,
  sanitizeSitePages,
} from './sitePagesEngine';
import { applyVirtualFileEditToSite, buildSiteVirtualFileTree } from './siteVirtualFs';
import { buildExportEntriesForMode } from './codeStudioTransfer';
import { buildTenantSitemapXml } from './domainRules';
import { buildTenantSeoMetadata } from './seoEngine';
import { sanitizeSiteForPublicView } from './tenantVisibility';
import type { SiteProject, SiteSubPage } from './types';

function makeMultiPageSite(): SiteProject {
  const now = '2026-12-03T10:00:00.000Z';
  const hostname = 'converter-studio.vz.my.id';
  const aboutPage = createNewSiteSubPage({
    title: 'Tentang Kami',
    slug: 'tentang',
    preset: 'about',
    hostname,
    existingPages: [],
  });
  const converterPage = createNewSiteSubPage({
    title: 'Konverter CSV ke JSON',
    slug: 'csv-ke-json',
    preset: 'converter',
    hostname,
    existingPages: [aboutPage],
  });
  const draftPage: SiteSubPage = {
    ...createNewSiteSubPage({
      title: 'Halaman Draf Rahasia',
      slug: 'rahasia',
      preset: 'blank',
      hostname,
      existingPages: [aboutPage, converterPage],
    }),
    status: 'draft',
  };

  return {
    id: 'site_multipage_test_01',
    name: 'VZ Converter Studio',
    service: 'builder',
    accountMode: 'personal',
    slug: 'converter-studio',
    rootDomain: 'vz.my.id',
    hostname,
    status: 'published',
    ownerEmail: 'owner@example.com',
    seoTitle: 'VZ Converter Studio',
    seoDescription: 'Alat konversi dokumen cepat dan aman langsung di browser.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    blocks: [
      {
        id: 'blk_hero_home',
        type: 'hero',
        visible: true,
        heading: 'Selamat Datang di VZ Converter',
        subheading: 'Konversi file instan tanpa perlu instal aplikasi.',
      },
    ],
    pages: [aboutPage, converterPage, draftPage],
    posts: [],
    products: [],
    media: [],
    advancedDesign: {
      headerNavStyle: 'hybrid_responsive',
      mobileTriggerStyle: 'both',
      customNavLinks: [
        { id: 'nav_home', label: 'Beranda', href: '/', iconName: 'home' },
        {
          id: 'nav_tools',
          label: 'Alat Konversi',
          href: '/csv-ke-json',
          iconName: 'wand',
          children: [
            { id: 'nav_csv', label: 'CSV ke JSON', href: '/csv-ke-json', iconName: 'wand' },
            { id: 'nav_docs', label: 'Dokumentasi', href: 'https://docs.vz.gay', openInNewTab: true },
          ],
        },
      ],
      mobileBottomDeck: {
        enabled: true,
        style: 'floating_pill',
        showLabels: true,
        items: [],
      },
      footerColumns: [
        {
          id: 'fcol_1',
          title: 'Halaman Utama',
          links: [
            { id: 'fl_1', label: 'Tentang Kami', href: '/tentang' },
            { id: 'fl_2', label: 'CSV ke JSON', href: '/csv-ke-json' },
          ],
        },
      ],
    },
    createdAt: now,
    updatedAt: now,
  };
}

test('sanitizePageSlug normalizes slugs and protects reserved routes', () => {
  assert.equal(sanitizePageSlug('/Tentang Kami!!'), 'tentang-kami');
  assert.equal(sanitizePageSlug('  DOCX  ke   PDF  '), 'docx-ke-pdf');
  assert.equal(isReservedPageSlug('api'), true);
  assert.equal(isReservedPageSlug('post'), true);
  assert.equal(isReservedPageSlug('sitemap.xml'), true);
  assert.equal(isReservedPageSlug('tentang'), false);
  assert.equal(sanitizePageSlug('api'), 'api-page');

  const site = makeMultiPageSite();
  const secondTentang: SiteSubPage = {
    ...site.pages![0],
    id: 'p_tentang_2',
    slug: 'tentang-2',
  };
  assert.equal(ensureUniquePageSlug('tentang', [site.pages![0], secondTentang]), 'tentang-3');
});

test('sanitizeNavLinks preserves nested dropdown children and blocks unsafe URLs', () => {
  const cleaned = sanitizeNavLinks([
    {
      id: 'nav_1',
      label: 'Layanan',
      href: '/layanan',
      children: [
        { id: 'sub_1', label: 'Aman', href: 'https://vz.gay' },
        { id: 'sub_xss', label: 'XSS', href: 'javascript:alert(1)' },
        { id: 'sub_data', label: 'Data', href: 'data:text/html,<script>1</script>' },
      ],
    },
  ]);

  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].href, '/layanan');
  assert.equal(cleaned[0].children?.length, 3);
  assert.equal(cleaned[0].children?.[0].href, 'https://vz.gay/');
  assert.equal(cleaned[0].children?.[1].href, '#');
  assert.equal(cleaned[0].children?.[2].href, '#');
});

test('sanitizeFooterColumns sanitizes titles and nested links safely', () => {
  const cols = sanitizeFooterColumns([
    {
      id: 'c1',
      title: 'Produk',
      links: [
        { id: 'l1', label: 'Konverter', href: '/csv-ke-json' },
        { id: 'l2', label: 'Bad', href: 'javascript:void(0)' },
      ],
    },
    {
      id: 'c2',
      title: '   ',
      links: [],
    },
  ]);

  assert.equal(cols.length, 2);
  assert.equal(cols[0].title, 'Produk');
  assert.equal(cols[0].links[0].href, '/csv-ke-json');
  assert.equal(cols[0].links[1].href, '#');
  assert.equal(cols[1].title, 'Menu 2');
});

test('effective header nav, mobile bottom deck, and internal slug resolution work seamlessly', () => {
  const site = makeMultiPageSite();
  // Manual links has '/' and '/csv-ke-json'; published pages adds '/tentang' (draft '/rahasia' excluded)
  const headerLinks = resolveEffectiveHeaderNavLinks(site);
  assert.equal(headerLinks.length, 3);
  assert.equal(headerLinks[0].href, '/');
  assert.equal(headerLinks[1].children?.length, 2);
  assert.equal(headerLinks[2].href, '/tentang');

  const deckItems = resolveEffectiveMobileDeckItems(site);
  assert.ok(deckItems.length >= 2 && deckItems.length <= 5);
  assert.equal(deckItems[0].href, '/');

  const navHome = resolveInternalPageNavigationTarget('/', site.pages ?? []);
  assert.deepEqual(navHome, { kind: 'home' });

  const navSub = resolveInternalPageNavigationTarget('/csv-ke-json', site.pages ?? []);
  assert.equal(navSub?.kind, 'page');
  if (navSub?.kind === 'page') {
    assert.equal(navSub.slug, 'csv-ke-json');
  }

  const navExt = resolveInternalPageNavigationTarget('https://docs.vz.gay', site.pages ?? []);
  assert.equal(navExt, null);
});

test('sanitizeSiteForPublicView hides draft sub-pages for public visitors', () => {
  const site = makeMultiPageSite();
  const publicSite = sanitizeSiteForPublicView(site, { allowDraftContent: false });
  assert.equal(publicSite.pages?.length, 2);
  assert.ok(publicSite.pages?.every((p) => p.status === 'published'));

  const previewSite = sanitizeSiteForPublicView(site, { allowDraftContent: true });
  assert.equal(previewSite.pages?.length, 3);
});

test('virtual file tree syncs src/pages/$slug.html two-way and static dist emits standalone HTML + sitemap', () => {
  const site = makeMultiPageSite();
  const snapshot = buildSiteVirtualFileTree(site);
  const aboutFile = snapshot.files.find((node) => node.path === 'src/pages/tentang.html');
  assert.ok(aboutFile, 'Expected src/pages/tentang.html in virtual file tree');
  assert.equal(aboutFile?.origin, 'sub_page');

  const manifestFile = snapshot.files.find((node) => node.path === 'config/site.manifest.jsonl.txt');
  assert.ok(manifestFile?.content.includes('"pages": 3'));

  // Edit virtual file and verify 2-way writeback into site.pages blocks & fileOverrides
  const editedContent = aboutFile!.content.replace('Tentang Kami', 'Tentang Kami 2026');
  const patchedSite = applyVirtualFileEditToSite(site, 'src/pages/tentang.html', editedContent);
  const updatedAbout = patchedSite.pages?.find((p) => p.slug === 'tentang');
  assert.ok(updatedAbout);
  assert.ok(
    updatedAbout?.blocks.some((b) => (b.heading || '').includes('Tentang Kami 2026')) ||
      updatedAbout?.title.includes('Tentang Kami 2026')
  );
  assert.equal(patchedSite.customCode?.fileOverrides?.['src/pages/tentang.html'], editedContent);

  // Static dist export emits $slug/index.html, $slug.html, and sitemap URLs
  const distBundle = buildExportEntriesForMode(site, [], 'static_dist');
  const distEntries = distBundle.entries;
  const distPaths = new Set(distEntries.map((e) => e.path));
  assert.ok(distPaths.has('tentang/index.html'));
  assert.ok(distPaths.has('tentang.html'));
  assert.ok(distPaths.has('csv-ke-json/index.html'));
  assert.ok(!distPaths.has('rahasia/index.html'), 'Draft pages must not be exported to public dist');

  const sitemapEntry = distEntries.find((e) => e.path === 'sitemap.xml');
  const sitemapText = typeof sitemapEntry?.content === 'string' ? sitemapEntry.content : '';
  assert.ok(sitemapText.includes('/tentang/'));
  assert.ok(sitemapText.includes('/csv-ke-json/'));

  const tenantSitemap = buildTenantSitemapXml(site);
  assert.ok(tenantSitemap.includes('https://converter-studio.vz.my.id/tentang'));
  assert.ok(tenantSitemap.includes('https://converter-studio.vz.my.id/csv-ke-json'));
  assert.ok(!tenantSitemap.includes('/rahasia'));
});

test('buildTenantSeoMetadata produces clean canonical URL and WebPage JSON-LD for /$page', () => {
  const site = makeMultiPageSite();
  const seo = buildTenantSeoMetadata(site, { pageSlug: 'csv-ke-json' });
  assert.ok(seo.title.includes('Konverter CSV ke JSON'));
  assert.equal(seo.canonicalUrl, 'https://converter-studio.vz.my.id/csv-ke-json');
  assert.equal(seo.jsonLd['@type'], 'WebPage');
  assert.equal(seo.jsonLd.url, 'https://converter-studio.vz.my.id/csv-ke-json');
});

test('sanitizeSitePages preserves converter block config and enforces sequential unique slugs', () => {
  const pages = sanitizeSitePages([
    {
      id: 'p1',
      title: 'Halaman Satu',
      slug: 'layanan',
      status: 'published',
      blocks: [],
    },
    {
      id: 'p2',
      title: 'Halaman Duplikat',
      slug: 'layanan',
      status: 'published',
      blocks: [],
    },
  ]);

  assert.equal(pages.length, 2);
  assert.equal(pages[0].slug, 'layanan');
  assert.equal(pages[1].slug, 'layanan-2');
});

test('VZ Converter Tier-1 utilities accurately convert CSV, JSON, Markdown, HTML, Base64, and validate endpoints', () => {
  const csv = 'nama,kota,skor\nAndi,"Jakarta, ID",95\nBudi,Bandung,88';
  const jsonOut = convertCsvToJson(csv);
  const parsed = JSON.parse(jsonOut) as Array<Record<string, string>>;
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].nama, 'Andi');
  assert.equal(parsed[0].kota, 'Jakarta, ID');

  const csvBack = convertJsonToCsv(jsonOut);
  assert.ok(csvBack.includes('nama,kota,skor'));
  assert.ok(csvBack.includes('"Jakarta, ID"'));

  const html = convertMarkdownToSimpleHtml('# Judul Utama\n\nParagraf **tebal** dan *miring*.\n\n- Item 1\n- Item 2');
  assert.ok(html.includes('<h1>Judul Utama</h1>'));
  assert.ok(html.includes('<strong>tebal</strong>'));
  assert.ok(html.includes('<li>Item 1</li>'));

  const plain = convertHtmlToPlainText('<div><h1>Halo</h1><script>alert(1)</script><p>Dunia</p></div>');
  assert.ok(plain.includes('Halo'));
  assert.ok(plain.includes('Dunia'));
  assert.ok(!plain.includes('alert(1)'));

  const encoded = encodeBase64Utf8('Halo VZ Converter 🚀');
  assert.equal(decodeBase64Utf8(encoded), 'Halo VZ Converter 🚀');

  assert.equal(sanitizeConverterApiEndpoint('https://worker.vz.gay/convert'), 'https://worker.vz.gay/convert');
  assert.equal(sanitizeConverterApiEndpoint('http://localhost:8787/api'), null);
  assert.equal(sanitizeConverterApiEndpoint('https://127.0.0.1/internal'), null);
  assert.equal(sanitizeConverterApiEndpoint('javascript:alert(1)'), null);
});

test('Resizable studio panes clamp safely and adaptive block palette covers all 19 block types with previews', async () => {
  const {
    BLOCK_CATALOG_DEFINITIONS,
    clampStudioPaneWidth,
    createSamplePreviewBlock,
    DEFAULT_LEFT_PANE_WIDTH,
    DEFAULT_RIGHT_PANE_WIDTH,
    getBlockCatalogMeta,
    resolveAdaptivePaletteGridCols,
  } = await import('../components/BlockPreviewStudio');

  // Clamping left & right pane bounds while guaranteeing >=320px center canvas
  assert.equal(clampStudioPaneWidth(120, 'left'), 220);
  assert.equal(clampStudioPaneWidth(800, 'left'), 560);
  assert.equal(clampStudioPaneWidth(100, 'right'), 240);
  assert.equal(clampStudioPaneWidth(900, 'right'), 560);
  assert.equal(clampStudioPaneWidth(Number.NaN, 'left'), DEFAULT_LEFT_PANE_WIDTH);
  assert.equal(clampStudioPaneWidth(Number.NaN, 'right'), DEFAULT_RIGHT_PANE_WIDTH);
  // When container is 1000px and right pane is 350px, left pane cannot exceed 1000 - 350 - 320 = 330px
  assert.equal(clampStudioPaneWidth(500, 'left', 350, 1000), 330);

  // Adaptive palette column count based on leftPaneWidth
  assert.equal(resolveAdaptivePaletteGridCols(250), 1);
  assert.equal(resolveAdaptivePaletteGridCols(340), 2);
  assert.equal(resolveAdaptivePaletteGridCols(480), 3);

  // Every block type in catalog has non-empty labels, descriptions, and sample preview blocks
  assert.equal(BLOCK_CATALOG_DEFINITIONS.length, 19);
  for (const def of BLOCK_CATALOG_DEFINITIONS) {
    const meta = getBlockCatalogMeta(def.type);
    assert.ok(meta.labelId.length > 3);
    assert.ok(meta.summaryId.length > 10);
    const sample = createSamplePreviewBlock(def.type, 'contoh.vz.my.id');
    assert.equal(sample.type, def.type);
    assert.equal(sample.visible, true);
    assert.ok((sample.heading ?? '').length > 0);
  }
});
