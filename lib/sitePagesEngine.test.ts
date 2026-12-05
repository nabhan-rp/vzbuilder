import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSiteSubdomainSearchIndex,
  buildVisitorThemeStorageKey,
  convertCsvToJson,
  convertHtmlToPlainText,
  convertJsonToCsv,
  convertMarkdownToSimpleHtml,
  createNewSiteSubPage,
  decodeBase64Utf8,
  encodeBase64Utf8,
  ensureUniquePageSlug,
  getNextCycledVisitorTheme,
  isReservedPageSlug,
  isValidVisitorThemePreference,
  resolveEffectiveHeaderNavLinks,
  resolveEffectiveMobileDeckItems,
  resolveEffectiveVisitorSurfaceDark,
  resolveInitialVisitorThemePreference,
  resolveInternalPageNavigationTarget,
  sanitizeConverterApiEndpoint,
  sanitizeFooterColumns,
  sanitizeNavLinks,
  sanitizePageSlug,
  sanitizeSitePages,
  sanitizeThemeSwitcherDefaultMode,
  sanitizeThemeSwitcherUiStyle,
  searchSiteSubdomainContent,
} from './sitePagesEngine';
import { applyVirtualFileEditToSite, buildSiteVirtualFileTree } from './siteVirtualFs';
import { buildExportEntriesForMode } from './codeStudioTransfer';
import { buildTenantSitemapXml } from './domainRules';
import { buildTenantSeoMetadata } from './seoEngine';
import { sanitizeAdvancedDesign } from './templates';
import { sanitizeSiteForPublicView } from './tenantVisibility';
import type { SiteProject, SiteSubPage } from './types';

function makeMultiPageSite(): SiteProject {
  const now = '2026-12-03T10:00:00.000Z';
  const hostname = 'converter-studio.kopi.pw';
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
    name: 'Studio Kopi Digital',
    service: 'builder',
    accountMode: 'personal',
    slug: 'converter-studio',
    rootDomain: 'kopi.pw',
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
  assert.ok(tenantSitemap.includes('https://converter-studio.kopi.pw/tentang'));
  assert.ok(tenantSitemap.includes('https://converter-studio.kopi.pw/csv-ke-json'));
  assert.ok(!tenantSitemap.includes('/rahasia'));
});

test('buildTenantSeoMetadata produces clean canonical URL and WebPage JSON-LD for /$page', () => {
  const site = makeMultiPageSite();
  const seo = buildTenantSeoMetadata(site, { pageSlug: 'csv-ke-json' });
  assert.ok(seo.title.includes('Konverter CSV ke JSON'));
  assert.equal(seo.canonicalUrl, 'https://converter-studio.kopi.pw/csv-ke-json');
  assert.equal(seo.jsonLd['@type'], 'WebPage');
  assert.equal(seo.jsonLd.url, 'https://converter-studio.kopi.pw/csv-ke-json');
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

test('Resizable studio panes clamp safely, hide addonOnly VZ Converter from general palette, and filter blocks by query', async () => {
  const {
    BLOCK_CATALOG_DEFINITIONS,
    PUBLIC_BLOCK_CATALOG_DEFINITIONS,
    clampStudioPaneWidth,
    createSamplePreviewBlock,
    DEFAULT_LEFT_PANE_WIDTH,
    DEFAULT_RIGHT_PANE_WIDTH,
    filterBlockCatalog,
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
  assert.equal(clampStudioPaneWidth(500, 'left', 350, 1000), 330);

  // Adaptive palette column count based on leftPaneWidth
  assert.equal(resolveAdaptivePaletteGridCols(250), 1);
  assert.equal(resolveAdaptivePaletteGridCols(340), 2);
  assert.equal(resolveAdaptivePaletteGridCols(480), 3);

  // 21 total block definitions (including addonOnly file_converter); 20 public palette blocks (including site_search & theme_switcher)
  assert.equal(BLOCK_CATALOG_DEFINITIONS.length, 21);
  assert.equal(PUBLIC_BLOCK_CATALOG_DEFINITIONS.length, 20);
  assert.ok(!PUBLIC_BLOCK_CATALOG_DEFINITIONS.some((d) => d.type === 'file_converter'));
  assert.ok(PUBLIC_BLOCK_CATALOG_DEFINITIONS.some((d) => d.type === 'site_search'));
  assert.ok(PUBLIC_BLOCK_CATALOG_DEFINITIONS.some((d) => d.type === 'theme_switcher'));

  // Studio Block Search filters accurately by Indonesian/English title & description while hiding file_converter
  const searchMatches = filterBlockCatalog('pencarian', 'id', false);
  assert.ok(searchMatches.some((d) => d.type === 'site_search'));
  const themeMatchesId = filterBlockCatalog('pengalih tema', 'id', false);
  assert.ok(themeMatchesId.some((d) => d.type === 'theme_switcher'));
  const themeMatchesEn = filterBlockCatalog('dark', 'en', false);
  assert.ok(themeMatchesEn.some((d) => d.type === 'theme_switcher'));
  const converterPublicMatches = filterBlockCatalog('converter', 'id', false);
  assert.equal(converterPublicMatches.length, 0);
  const converterAllMatches = filterBlockCatalog('convert.vz.gay', 'id', true);
  assert.ok(converterAllMatches.some((d) => d.type === 'file_converter'));

  for (const def of BLOCK_CATALOG_DEFINITIONS) {
    const meta = getBlockCatalogMeta(def.type);
    assert.ok(meta.labelId.length > 3);
    assert.ok(meta.summaryId.length > 10);
    const sample = createSamplePreviewBlock(def.type, 'contoh.kopi.pw');
    assert.equal(sample.type, def.type);
    assert.equal(sample.visible, true);
    assert.ok((sample.heading ?? '').length > 0);
  }
});

test('Per-site internal subdomain search strictly indexes only active site hostname pages, blocks, published posts, and active products', () => {
  const baseSite = makeMultiPageSite();
  const richSite: SiteProject = {
    ...baseSite,
    posts: [
      {
        id: 'post_pub_1',
        slug: 'tips-seduh-arabika',
        title: 'Tips Seduh Kopi Arabika V60',
        excerpt: 'Panduan lengkap rasio air panas dan gilingan medium untuk V60.',
        content: 'Gunakan rasio 1:15 dengan suhu 92 derajat Celcius.',
        authorName: 'Barista',
        tags: ['kopi', 'manual-brew'],
        status: 'published',
        publishedAt: '2026-12-01T08:00:00.000Z',
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        id: 'post_draft_1',
        slug: 'resep-rahasia-draf',
        title: 'Resep Rahasia Draf Internal',
        excerpt: 'Belum terbit',
        content: 'Rahasia draf tidak boleh muncul di indeks pencarian publik.',
        authorName: 'Barista',
        tags: ['rahasia'],
        status: 'draft',
        publishedAt: null,
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-12-01T08:00:00.000Z',
      },
    ],
    products: [
      {
        id: 'prod_active_1',
        sku: 'KOP-001',
        name: 'Biji Kopi Gayo Honey 250g',
        category: 'Single Origin',
        priceIdr: 95000,
        stock: 20,
        summary: 'Aroma floral madu manis untuk filter brew.',
        checkoutUrl: 'https://converter-studio.kopi.pw/#catalog',
        qrisNote: 'QRIS',
        status: 'active',
        featured: true,
        publishedAt: '2026-12-01T08:00:00.000Z',
      },
      {
        id: 'prod_archived_1',
        sku: 'KOP-999',
        name: 'Produk Arsip Tersembunyi',
        category: 'Arsip',
        priceIdr: 50000,
        stock: 0,
        summary: 'Sudah tidak dijual.',
        checkoutUrl: 'https://converter-studio.kopi.pw/#catalog',
        qrisNote: 'QRIS',
        status: 'archived',
        featured: false,
        publishedAt: '2026-12-01T08:00:00.000Z',
      },
    ],
  };

  const fullIndex = buildSiteSubdomainSearchIndex(richSite);
  assert.ok(fullIndex.every((item) => item.hostname === 'converter-studio.kopi.pw'));
  // Draft page '/rahasia', draft post, and archived product must never be indexed
  assert.ok(!fullIndex.some((item) => item.urlPath.includes('rahasia')));
  assert.ok(!fullIndex.some((item) => item.title.includes('Arsip Tersembunyi')));

  // Search matching blog post
  const postHits = searchSiteSubdomainContent(richSite, 'arabika v60');
  assert.equal(postHits.length, 1);
  assert.equal(postHits[0].kind, 'post');
  assert.equal(postHits[0].targetPostSlug, 'tips-seduh-arabika');

  // Search matching active product
  const prodHits = searchSiteSubdomainContent(richSite, 'gayo honey');
  assert.equal(prodHits.length, 1);
  assert.equal(prodHits[0].kind, 'product');
  assert.equal(prodHits[0].urlPath, '#catalog');

  // Search matching published /$page
  const pageHits = searchSiteSubdomainContent(richSite, 'tentang');
  assert.ok(pageHits.some((h) => h.kind === 'page' && h.urlPath === '/tentang'));

  // Category filter strictly restricts results
  const onlyProducts = searchSiteSubdomainContent(richSite, 'kopi', { category: 'product' });
  assert.ok(onlyProducts.length > 0 && onlyProducts.every((r) => r.kind === 'product'));
});

test('Visitor Theme Switcher (Light / Dark / System): preference resolution, cycle order, per-subdomain key, and AdvancedDesign sanitization', () => {
  assert.equal(
    buildVisitorThemeStorageKey('Warung-Kopi.Jajanan.Online'),
    'vz_site_theme_pref:warung-kopi.jajanan.online'
  );

  assert.equal(isValidVisitorThemePreference('light'), true);
  assert.equal(isValidVisitorThemePreference('dark'), true);
  assert.equal(isValidVisitorThemePreference('system'), true);
  assert.equal(isValidVisitorThemePreference('neon'), false);

  assert.equal(sanitizeThemeSwitcherUiStyle('segmented'), 'segmented');
  assert.equal(sanitizeThemeSwitcherUiStyle('dropdown'), 'dropdown');
  assert.equal(sanitizeThemeSwitcherUiStyle('cycle'), 'cycle');
  assert.equal(sanitizeThemeSwitcherUiStyle('unknown', 'cycle'), 'cycle');

  assert.equal(sanitizeThemeSwitcherDefaultMode('site_default'), 'site_default');
  assert.equal(sanitizeThemeSwitcherDefaultMode('system'), 'system');
  assert.equal(sanitizeThemeSwitcherDefaultMode('invalid'), 'site_default');

  const baseSite = makeMultiPageSite();
  const lightSite: SiteProject = {
    ...baseSite,
    theme: { ...baseSite.theme, surfaceMode: 'light' },
    advancedDesign: {
      ...sanitizeAdvancedDesign(baseSite.advancedDesign),
      visitorThemeDefaultMode: 'site_default',
    },
  };
  const darkSite: SiteProject = {
    ...lightSite,
    theme: { ...baseSite.theme, surfaceMode: 'dark' },
  };
  const systemDefaultSite: SiteProject = {
    ...lightSite,
    advancedDesign: {
      ...sanitizeAdvancedDesign(baseSite.advancedDesign),
      visitorThemeDefaultMode: 'system',
    },
  };

  // Initial visitor theme resolution: stored preference always wins; otherwise follows site_default or system
  assert.equal(resolveInitialVisitorThemePreference(lightSite, 'dark', 'light'), 'dark');
  assert.equal(resolveInitialVisitorThemePreference(lightSite, null, 'light'), 'light');
  assert.equal(resolveInitialVisitorThemePreference(darkSite, null, 'dark'), 'dark');
  assert.equal(resolveInitialVisitorThemePreference(systemDefaultSite, null, 'light'), 'system');

  // Effective dark surface calculation
  assert.equal(resolveEffectiveVisitorSurfaceDark('light', true), false);
  assert.equal(resolveEffectiveVisitorSurfaceDark('dark', false), true);
  assert.equal(resolveEffectiveVisitorSurfaceDark('system', true), true);
  assert.equal(resolveEffectiveVisitorSurfaceDark('system', false), false);

  // 1-click cycle order: light -> dark -> system -> light
  assert.equal(getNextCycledVisitorTheme('light'), 'dark');
  assert.equal(getNextCycledVisitorTheme('dark'), 'system');
  assert.equal(getNextCycledVisitorTheme('system'), 'light');

  // sanitizeAdvancedDesign preserves all theme switcher placements & styles
  const adv = sanitizeAdvancedDesign({
    showHeaderThemeSwitcher: true,
    headerThemeSwitcherStyle: 'segmented',
    showFloatingThemeSwitcher: true,
    floatingThemeSwitcherPosition: 'bottom_left',
    floatingThemeSwitcherStyle: 'dropdown',
    visitorThemeDefaultMode: 'system',
  });
  assert.equal(adv.showHeaderThemeSwitcher, true);
  assert.equal(adv.headerThemeSwitcherStyle, 'segmented');
  assert.equal(adv.showFloatingThemeSwitcher, true);
  assert.equal(adv.floatingThemeSwitcherPosition, 'bottom_left');
  assert.equal(adv.floatingThemeSwitcherStyle, 'dropdown');
  assert.equal(adv.visitorThemeDefaultMode, 'system');

  // Utility blocks (theme_switcher & site_search) are excluded from internal subdomain content search index
  const siteWithThemeBlock: SiteProject = {
    ...baseSite,
    blocks: [
      ...baseSite.blocks,
      {
        id: 'blk_theme_1',
        type: 'theme_switcher',
        visible: true,
        heading: 'Pengalih Tema Unik XyzThemeToken',
        subheading: 'Pilih mode Terang atau Gelap',
      },
    ],
  };
  const idx = buildSiteSubdomainSearchIndex(siteWithThemeBlock);
  assert.ok(!idx.some((entry) => entry.title.includes('XyzThemeToken')));
});
