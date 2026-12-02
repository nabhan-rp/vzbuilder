import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getActiveCloudflareEnv } from './cloudflareContext';
import {
  buildTenantJsonLd,
  buildTenantRssXml,
  buildTenantSitemapXml,
  buildVzLinksUpstreamHeaders,
  checkReservedSubdomainGuard,
  DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT,
  evaluateBlogPostQuota,
  getAllowedDomainsForService,
  NO_SUGGESTION_RULE_IDS,
  PORTAL_HOSTS,
  resolveIncomingHost,
  resolvePortalNavigationAction,
  sanitizeHref,
  sanitizeMediaImageUrl,
  shouldSuppressSubdomainSuggestions,
  validateShortlinkTargetUrl,
  validateSiteSubdomain,
} from './domainRules';
import {
  buildSubdomainSuggestions,
  checkSubdomainAvailability,
  clearWildcardBaselineCache,
  detectVzClaimedPrivateResponse,
  detectVzUnclaimedResponse,
  evaluateSubdomainFastPathGuard,
  evaluateSubdomainSignals,
} from './subdomainChecker';
import {
  fetchSubdomainAvailabilityWithRetry,
  isTransientSubdomainHttpStatus,
} from './subdomainClient';
import { summarizeServiceHealth } from './serviceHealth';
import {
  CURRENT_LEGAL_VERSION,
  evaluateScrollToBottomState,
  findValidLegalConsentRecord,
  isValidConsentEmail,
  normalizeConsentEmail,
  upsertLegalConsentRecord,
} from './legalConsent';
import { computeNextRunIso, runDueAutoPostJobs } from './autopostEngine';
import {
  classifyAllowedMediaAsset,
  computeScaledDimensions,
  evaluateMediaUploadGate,
  getCompressionPresetSpec,
  isAcceptedImageFileMime,
  MAX_RAW_AUDIO_BYTES,
  MAX_RAW_IMAGE_BYTES,
  sanitizeSvgContent,
  VZ_FILES_EMBED_POLICY,
  VZ_FILES_TRANSFER_URL,
} from './imageCompressor';
import {
  computePreservedCaretPosition,
  mergeRemoteSiteSnapshot,
} from './collabSync';
import {
  buildSoftDeleteMetadata,
  canUserAccessMediaAsset,
  computeAccountStorageUsage,
  computeDaysRemainingBeforePurge,
  EMPTY_TRASH_CONFIRMATION_PHRASE,
  isEligibleForAutoPurge,
  RECYCLE_BIN_RETENTION_DAYS,
  validateEmptyTrashConfirmation,
} from './recycleBin';
import {
  deleteMediaFromCloudflareD1AndR2,
  detectSafeAudioMagicMime,
  detectSafeImageMagicMime,
  detectSafePdfMagicMime,
  findMediaByIdFromEdge,
  findSiteByHostnameFromEdge,
  hydrateMediaStoreFromEdge,
  pickNewestSiteCandidate,
  readMediaBinary,
  resetIsolateMemoryStoreForTests,
  saveMediaBinary,
  setCloudflareBindingsOverrideForTests,
  syncMediaFoldersToCloudflareEdge,
  syncMediaToCloudflareEdge,
  type CloudflareD1Like,
  type CloudflareKVLike,
  type CloudflareR2BucketLike,
} from './serverStore';
import {
  canActorEditSite,
  canActorViewSite,
  evaluatePreviewSiteAccess,
  sanitizeSiteForPublicView,
} from './tenantVisibility';
import {
  buildOwnershipTransferEmailPayload,
  createPendingOwnershipTransfer,
  executeOwnershipTransferCompletion,
  getEffectiveOwnershipTransferState,
  listIncomingSiteTransfersForActor,
  resolvePendingOwnershipTransferRejection,
  validateOwnershipTransferRequest,
} from './siteOwnershipTransfer';
import {
  applyCommunityTemplateToSite,
  buildCollaboratorInviteEmailPayload,
  buildSanitizedCommunityTemplateSubmission,
  evaluateSharedEditorAccess,
  generateShareToken,
  validateCollaboratorSsoEmail,
} from './collabEngine';
import {
  mapAuth0UserProfile,
  parseAuth0CallbackParams,
  resolveAuth0Config,
  sanitizeAuth0PictureUrl,
} from './auth0Helpers';
import {
  buildPortalJsonLd,
  PORTAL_BRANDS,
  resolvePortalBrandFromHostHeader,
  SERVICE_BRANDS,
} from './serviceBrand';
import {
  applyTemplateToSite,
  buildTemplatePreviewSite,
  detachTemplateToScratch,
  duplicateBlockAt,
  filterTemplatesCatalog,
  findTemplateForService,
  getTemplateCategoriesForService,
  getTemplateCategoryCounts,
  getTemplatesForService,
  getThemePresetsForService,
  paginateTemplatesCatalog,
  reorderBlocks,
  resolveSiteCreationMode,
  sanitizeAdvancedDesign,
  sanitizeBlogSettings,
  sanitizeBuilderSettings,
  sanitizeBusinessSettings,
  sanitizeCustomCode,
  SITE_TEMPLATES,
} from './templates';
import {
  applyVirtualFileEditToSite,
  buildSiteVirtualFileTree,
  deleteVirtualCustomFile,
  findMatchesAcrossVirtualFiles,
  findMatchesInText,
  replaceInText,
  switchSiteCodeEditMode,
} from './siteVirtualFs';
import {
  archiveColdCowRevisions,
  commitSiteCowRevision,
  describeSiteDiff,
  gunzipBytesToString,
  gzipStringToBytes,
  initializeSiteCowHistory,
  reconstructSiteAtVersion,
} from './cowVersionEngine';
import {
  BLOG_LAYOUT_STYLES,
  BUILDER_LAYOUT_STYLES,
  BUSINESS_LAYOUT_STYLES,
  getContrastTextHex,
  getLayoutStyleLabel,
} from './creativeTemplates';
import {
  buildModerationEmailPayload,
  buildReporterReceiptEmailPayload,
  DEFAULT_BREVO_SENDER_EMAIL,
  DEFAULT_BREVO_SENDER_NAME,
  escapeEmailHtml,
  parseModerationRecipients,
  sendAbuseReportEmails,
  stripEmailHeaderControlChars,
} from './brevoAbuseMailer';
import { isValidAbuseTicketId } from './abuseStore';
import {
  buildMediaSessionClearCookieHeaders,
  buildMediaSessionSetCookieHeader,
  createSignedMediaSessionCookieValue,
  DEFAULT_ABUSE_OWNER_EMAIL,
  extractBearerToken,
  extractCookieValue,
  getScopedMediaSessionCookieNames,
  HOST_MEDIA_SESSION_COOKIE_NAME,
  isVerifiedOwnerProfile,
  MEDIA_SESSION_COOKIE_NAME,
  resetClusterSessionSecretCacheForTests,
  signSessionCookieValue,
  verifyMediaSessionFromCookieHeader,
  verifySessionCookieValue,
} from './auth0ServerAuth';
import {
  buildScopedCookieName,
  buildScopedStorageKey,
  clearScopedStorageForHost,
  COOKIE_BASE_MEDIA_SESSION,
  normalizeHostnameForScope,
  readScopedStorageItem,
  STORAGE_KEY_EDITOR_SIDEBAR,
  STORAGE_KEY_LEGAL_CONSENTS,
  STORAGE_KEY_THEME,
  writeScopedStorageItem,
  type StorageLike,
} from './scopedStorage';
import {
  computeBlogPostStoreSignature,
  computeProductStoreSignature,
  createEmptyBlogDraftForm,
  createEmptyProductDraftForm,
  populateBlogDraftFormFromPost,
  populateProductDraftFormFromStore,
  resolveBlogDraftEditorSync,
  resolveProductEditorSync,
} from './editorDraftSync';
import {
  ensureUniquePostSlug,
  parseSafeMarkdownBlocks,
  renderSafeMarkdownToHtml,
} from './safeMarkdown';
import {
  buildSandboxedAdSrcDoc,
  buildSandboxedCodeSrcDoc,
  runSiteSelfAudit,
  validateCssSyntax,
  validateHeadMetaSyntax,
  validateHtmlSyntax,
  validateJsSyntax,
} from './codeValidator';
import {
  ALLOWED_CUSTOM_CNAME_TARGETS,
  cleanupSiteCloudflareCustomHostnames,
  createCustomDomainRecord,
  DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID,
  DEFAULT_CF_ZONE_ID_VZ_GAY,
  DEFAULT_CUSTOM_CNAME_TARGET,
  deleteCloudflareCustomHostname,
  extractCloudflareValidationErrors,
  isSubdomainHostname,
  provisionOrSyncCloudflareCustomHostname,
  resolveZoneIdForCnameTarget,
  sanitizeCustomCnameTarget,
  validateCustomDomainInput,
  verifyCustomDomainViaDoH,
} from './customDomains';
import {
  buildChildFolderPath,
  computeSha256HexFromBytes,
  findDuplicateMediaByHash,
  normalizeFolderPath,
} from './mediaManager';
import {
  buildDefaultQrisSvgDataUri,
  buildExternalApiCheckoutPayload,
  buildWhatsappCheckoutUrl,
  EXTERNAL_PROVIDER_PRESETS,
  generateStoreInvoiceNumber,
  getDefaultSitePaymentConfig,
  getEnabledPaymentChannels,
  normalizeSitePaymentConfig,
  sanitizeExternalPaymentUrl,
  sanitizeQrisImageUrl,
  sanitizeWhatsappNumber,
  TRIPAY_AUTOMATED_CHANNEL_CATALOG,
} from './paymentEngine';
import {
  aggregateSiteAnalytics,
  buildAnalyticsCsv,
  isValidCloudflareBeaconToken,
  isValidGa4Id,
} from './analyticsEngine';
import {
  buildTenantSeoMetadata,
  evaluateSeoReadiness,
  parseSeoKeywords,
  renderSocialMetaHeadTags,
  resolveAbsolutePublicUrl,
  sanitizeCanonicalUrl,
  sanitizeSiteSeoConfig,
  sanitizeTwitterHandle,
  stripMarkupForSnippet,
} from './seoEngine';
import {
  appendAuditLogs,
  createSiteAuditLogEntry,
  detectSiteMutationAuditEvents,
  filterAuditLogs,
  inferActionTypeFromLegacyLog,
  normalizeAuditLogForDisplay,
} from './auditLog';
import { CHANGELOG_ENTRIES } from './legalData';
import {
  BACKUP_MODE_META,
  buildDynamicQrisPayload,
  buildSiteRestApiV1Response,
  buildStandardStaticQrisPayload,
  buildWhatsappReminderMessage,
  calculateCheckoutDownPayment,
  computeCrc16Ccitt,
  computeMerchantFinancialSummary,
  computeSha256HexSync,
  createSiteBackupBundle,
  exportSiteThemeSkin,
  generateSiteRestApiKey,
  generateSupportTicketNumber,
  getDefaultSiteAddonsConfig,
  gradeInteractiveQuiz,
  importSiteThemeSkin,
  normalizeSiteAddonsConfig,
  parseMultiDocumentImport,
  parseWordPressImport,
  verifyAndRestoreSiteBackup,
  verifyQrisCrc16,
  WHATSAPP_GATEWAY_PRESETS,
} from './siteAddonsEngine';
import {
  buildMemberCardQrPayload,
  BUILTIN_SITE_FONTS,
  cmykToRgba,
  DEFAULT_COMMUNITY_LOCATIONS,
  detectCustomFontFormat,
  EMOJI_AND_TECHNICAL_SYMBOLS,
  extractCitedKeysFromContent,
  extractMarkdownAutoToc,
  formatAcademicCitation,
  generateMemberCardSerial,
  hexToRgba,
  parseBibtexOrRisInput,
  parseCssColorToRgba,
  parseHunspellDictionaryUpload,
  resolveSiteFontStack,
  rgbaToCmyk,
  rgbaToCss,
  rgbaToHex,
  runHunspellSpellCheck,
  SPELLCHECK_LANGUAGES,
  transformTextCase,
  validateAndBuildCustomFontRecord,
  validateCdnSafeCommunityImageMime,
} from './vzDeskAndJomokertoEngine';
import type { SiteMediaAsset, SiteProject, WorkspaceStoreData } from './types';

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

test('resolvePortalNavigationAction redirects across live vz.gay dedicated subdomains and switches locally on preview/localhost', () => {
  const prodRedirect = resolvePortalNavigationAction('builder.vz.gay', 'business.vz.gay');
  assert.deepEqual(prodRedirect, {
    mode: 'redirect',
    href: 'https://business.vz.gay',
    host: 'business.vz.gay',
  });

  const prodBlog = resolvePortalNavigationAction('business.vz.gay', 'go-blog.vz.gay');
  assert.deepEqual(prodBlog, {
    mode: 'redirect',
    href: 'https://go-blog.vz.gay',
    host: 'go-blog.vz.gay',
  });

  const sameHost = resolvePortalNavigationAction('builder.vz.gay', 'builder.vz.gay');
  assert.equal(sameHost.mode, 'local_switch');

  const localPreview = resolvePortalNavigationAction('localhost', 'go-blog.vz.gay');
  assert.equal(localPreview.mode, 'local_switch');
});

test('templates gallery and block reorder/duplicate helpers work deterministically', () => {
  assert.ok(SITE_TEMPLATES.some((t) => t.service === 'builder'));
  assert.ok(SITE_TEMPLATES.some((t) => t.service === 'business'));
  assert.ok(SITE_TEMPLATES.some((t) => t.service === 'blog'));

  const baseSite: SiteProject = {
    id: 'site_tpl_1',
    name: 'Kopi Pagi',
    service: 'business',
    accountMode: 'business',
    slug: 'kopipagi',
    rootDomain: 'jajanan.online',
    hostname: 'kopipagi.jajanan.online',
    status: 'published',
    ownerEmail: 'owner@vz.gay',
    seoTitle: 'Kopi Pagi',
    seoDescription: 'Toko kopi',
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'modern', borderRadius: 'medium' },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***123',
    rssEnabled: false,
    monthlyViews: 0,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    publishedAt: null,
  };

  const applied = applyTemplateToSite(baseSite, 'biz-kuliner-store');
  assert.equal(applied.templateId, 'biz-kuliner-store');
  assert.ok(applied.blocks.length >= 3);
  assert.equal(applied.hostname, 'kopipagi.jajanan.online');

  const firstId = applied.blocks[0].id;
  const secondId = applied.blocks[1].id;
  const reordered = reorderBlocks(applied.blocks, 0, 1);
  assert.equal(reordered[0].id, secondId);
  assert.equal(reordered[1].id, firstId);

  const duped = duplicateBlockAt(reordered, 0);
  assert.equal(duped.blocks.length, reordered.length + 1);
  assert.ok(duped.duplicatedId);
  assert.equal(duped.blocks[1].id, duped.duplicatedId);
});

test('evaluateBlogPostQuota enforces Unlimited + Fair-Use daily limit and optional fixed cap mode', () => {
  const makePost = (i: number, dateStr: string) => ({
    id: `p_${i}`,
    slug: `post-${i}`,
    title: `Artikel ${i}`,
    excerpt: 'Ringkasan',
    content: 'Isi artikel singkat.',
    authorName: 'penulis',
    tags: ['blog'],
    status: 'published' as const,
    publishedAt: `${dateStr}T08:00:00.000Z`,
    scheduledAt: null,
    source: 'manual' as const,
    updatedAt: `${dateStr}T08:00:00.000Z`,
  });

  const blogSite: SiteProject = {
    id: 'blog_quota_1',
    name: 'Catatan Harian',
    service: 'blog',
    accountMode: 'personal',
    slug: 'harian',
    rootDomain: 'kaca.blog',
    hostname: 'harian.kaca.blog',
    status: 'published',
    ownerEmail: 'penulis@vz.gay',
    seoTitle: 'Catatan',
    seoDescription: 'Blog',
    blogLimitConfig: { mode: 'unlimited_fair_use', dailyFairUseLimit: 2, maxTotalPosts: 50 },
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'editorial', borderRadius: 'medium' },
    blocks: [],
    posts: [
      makePost(1, '2026-11-25'),
      makePost(2, '2026-11-26'),
      makePost(3, '2026-11-26'),
    ],
    products: [],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_***1',
    rssEnabled: true,
    monthlyViews: 0,
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    publishedAt: null,
  };

  // Adding a 3rd post on the same day exceeds dailyFairUseLimit=2
  const blockedDaily = evaluateBlogPostQuota({
    site: blogSite,
    nextPosts: [makePost(4, '2026-11-26'), ...blogSite.posts],
    nowIso: '2026-11-26T12:00:00.000Z',
  });
  assert.equal(blockedDaily.allowed, false);

  // Next day is allowed (total posts remain unlimited)
  const allowedNextDay = evaluateBlogPostQuota({
    site: blogSite,
    nextPosts: [makePost(4, '2026-11-27'), ...blogSite.posts],
    nowIso: '2026-11-27T09:00:00.000Z',
  });
  assert.equal(allowedNextDay.allowed, true);
  assert.equal(allowedNextDay.maxTotalPosts, null);

  // Fixed cap mode blocks when exceeding maxTotalPosts
  const fixedSite: SiteProject = {
    ...blogSite,
    blogLimitConfig: { mode: 'fixed_cap', dailyFairUseLimit: 10, maxTotalPosts: 3 },
  };
  const blockedCap = evaluateBlogPostQuota({
    site: fixedSite,
    nextPosts: [makePost(5, '2026-11-27'), ...fixedSite.posts],
    nowIso: '2026-11-27T09:00:00.000Z',
  });
  assert.equal(blockedCap.allowed, false);
});

test('validateShortlinkTargetUrl allows ecosystem HTTPS URLs and blocks external/non-HTTPS/private hosts', () => {
  assert.equal(validateShortlinkTargetUrl('https://catatan.kaca.blog/post/halo').valid, true);
  assert.equal(validateShortlinkTargetUrl('https://kopisenja.jajanan.online').valid, true);
  assert.equal(validateShortlinkTargetUrl('https://portofolio.kopi.pw').valid, true);
  assert.equal(validateShortlinkTargetUrl('https://studio.orgz.top').valid, true);
  assert.equal(validateShortlinkTargetUrl('http://catatan.kaca.blog').valid, false);
  assert.equal(validateShortlinkTargetUrl('https://evil.example.com/phish').valid, false);
  assert.equal(validateShortlinkTargetUrl('https://127.0.0.1/admin').valid, false);
});

test('image compressor specs, MIME checks, magic-byte verification, and media URL sanitizer reject unsafe formats', () => {
  assert.equal(getCompressionPresetSpec('high').targetMime, 'image/webp');
  assert.equal(getCompressionPresetSpec('standard').targetMime, 'image/webp');
  assert.equal(getCompressionPresetSpec('saver').targetMime, 'image/avif');
  assert.deepEqual(computeScaledDimensions(4000, 2000, 1080), { width: 1080, height: 540 });

  assert.equal(isAcceptedImageFileMime('image/png'), true);
  assert.equal(isAcceptedImageFileMime('image/jpeg'), true);
  assert.equal(isAcceptedImageFileMime('application/pdf'), false);

  // Valid PNG magic header
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.equal(detectSafeImageMagicMime(pngBytes), 'image/png');

  // Valid WebP magic header ("RIFF....WEBP")
  const webpBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  assert.equal(detectSafeImageMagicMime(webpBytes), 'image/webp');

  // Spoofed SVG/HTML payload must return null
  const svgBytes = new TextEncoder().encode('<svg onload=alert(1)></svg>');
  assert.equal(detectSafeImageMagicMime(svgBytes), null);

  assert.equal(sanitizeMediaImageUrl('/api/media/med_123'), '/api/media/med_123');
  assert.equal(sanitizeMediaImageUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(sanitizeMediaImageUrl('javascript:alert(1)'), null);
});

test('Auth0 helpers normalize config, parse redirect callbacks/errors, sanitize avatars, and map profiles', () => {
  const cfg = resolveAuth0Config({
    domain: 'https://galbay.eu.auth0.com/',
    clientId: '4IL73jyKVqyeEjCDCNwFppA1wPHbftsf',
  });
  assert.equal(cfg.domain, 'galbay.eu.auth0.com');
  assert.equal(cfg.clientId, '4IL73jyKVqyeEjCDCNwFppA1wPHbftsf');

  assert.deepEqual(parseAuth0CallbackParams(''), { kind: 'none' });
  assert.deepEqual(parseAuth0CallbackParams('?code=abc123&state=xyz789'), {
    kind: 'callback',
    code: 'abc123',
    state: 'xyz789',
  });
  assert.deepEqual(
    parseAuth0CallbackParams('?error=access_denied&error_description=User+cancelled'),
    {
      kind: 'error',
      error: 'access_denied',
      description: 'User cancelled',
    }
  );

  assert.equal(
    sanitizeAuth0PictureUrl('https://s.gravatar.com/avatar/123'),
    'https://s.gravatar.com/avatar/123'
  );
  assert.equal(sanitizeAuth0PictureUrl('http://insecure.example/a.png'), undefined);
  assert.equal(sanitizeAuth0PictureUrl('javascript:alert(1)'), undefined);

  const mapped = mapAuth0UserProfile({
    sub: 'auth0|12345',
    email: 'nabhan@vz.gay',
    name: 'Nabhan RP',
    picture: 'https://cdn.auth0.com/avatars/nr.png',
    email_verified: true,
  });
  assert.equal(mapped.isAuthenticated, true);
  assert.equal(mapped.email, 'nabhan@vz.gay');
  assert.equal(mapped.emailVerified, true);
  assert.equal(mapped.provider, 'auth0_galbay');
  assert.equal(mapped.picture, 'https://cdn.auth0.com/avatars/nr.png');

  const emptyMapped = mapAuth0UserProfile(undefined);
  assert.equal(emptyMapped.isAuthenticated, false);
});

test('serviceBrand maps all three consistent a-Nice taglines across portals, SEO metadata, and JSON-LD', () => {
  assert.equal(SERVICE_BRANDS.builder.tagline, 'a-Nice web builder service');
  assert.equal(SERVICE_BRANDS.blog.tagline, 'a-Nice blogging platform');
  assert.equal(
    SERVICE_BRANDS.business.tagline,
    'a-Nice marketplace landing page creation!'
  );

  assert.equal(
    resolvePortalBrandFromHostHeader('builder.vz.gay').pageTitle,
    'VZ Web Builder — a-Nice web builder service'
  );
  assert.equal(
    resolvePortalBrandFromHostHeader('go-blog.vz.gay').pageTitle,
    'Go-Blog — a-Nice blogging platform'
  );
  assert.equal(
    resolvePortalBrandFromHostHeader('business.vz.gay').pageTitle,
    'VZ Business — a-Nice marketplace landing page creation!'
  );

  const jsonLd = buildPortalJsonLd(PORTAL_BRANDS['business.vz.gay']);
  const graph = jsonLd['@graph'] as Array<Record<string, unknown>>;
  assert.equal(graph[0].slogan, 'a-Nice marketplace landing page creation!');
  assert.equal(graph[0].url, 'https://business.vz.gay/');
});

test('Auth0 default domain resolves to accounts.vz.gay and owner SSO verification enforces verified owner email', () => {
  const defaultCfg = resolveAuth0Config({ domain: '' });
  assert.equal(defaultCfg.domain, 'accounts.vz.gay');

  assert.equal(extractBearerToken(null), null);
  assert.equal(extractBearerToken('Basic abc123'), null);
  assert.equal(extractBearerToken('Bearer short'), null);
  assert.equal(
    extractBearerToken('Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.validtoken'),
    'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.validtoken'
  );

  assert.equal(
    isVerifiedOwnerProfile({
      email: 'NABHANRAFLIPRATAMA.ID@GMAIL.COM',
      email_verified: true,
    }),
    true
  );
  assert.equal(
    isVerifiedOwnerProfile({
      email: DEFAULT_ABUSE_OWNER_EMAIL,
      email_verified: false,
    }),
    false
  );
  assert.equal(
    isVerifiedOwnerProfile({
      email: 'other.user@example.com',
      email_verified: true,
    }),
    false
  );
});

test('Brevo abuse mailer sanitizes HTML/headers, builds escalation + reporter receipt payloads, and validates ticket IDs', async () => {
  assert.equal(isValidAbuseTicketId('VZB-2026-A1B2C3'), true);
  assert.equal(isValidAbuseTicketId('VZB-2026-abcdef'), false);
  assert.equal(isValidAbuseTicketId('../etc/passwd'), false);
  assert.equal(isValidAbuseTicketId("VZB-2026-A1B2C3' OR 1=1--"), false);

  assert.equal(
    escapeEmailHtml('<script>alert("xss")</script>'),
    '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'
  );
  assert.equal(
    stripEmailHeaderControlChars("Hello\r\nBcc: evil@attacker.tld\nWorld"),
    'Hello Bcc: evil@attacker.tld World'
  );

  const recipients = parseModerationRecipients(undefined);
  assert.deepEqual(recipients, [
    { email: 'abuse@imy.li' },
    { email: 'legal@vz.gay' },
  ]);

  const sampleReport = {
    ticketId: 'VZB-2026-9F8E7D',
    category: 'dmca_copyright',
    targetUrl: 'https://contoh.kaca.blog/post/salinan',
    reporterEmail: 'pelapor@contoh.id',
    details: 'Konten <script>alert(1)</script> menyalin artikel asli tanpa izin.',
    submittedAt: '2026-11-26T15:00:00.000Z',
  };

  const modPayload = buildModerationEmailPayload(sampleReport, {
    senderEmail: DEFAULT_BREVO_SENDER_EMAIL,
    senderName: DEFAULT_BREVO_SENDER_NAME,
    moderationRecipients: recipients,
  });
  assert.equal(modPayload.sender.email, 'noreply@imy.li');
  assert.deepEqual(modPayload.to, [{ email: 'abuse@imy.li' }, { email: 'legal@vz.gay' }]);
  assert.equal(modPayload.replyTo?.email, 'pelapor@contoh.id');
  assert.ok(modPayload.htmlContent.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!modPayload.htmlContent.includes('<script>alert(1)</script>'));

  const receiptPayload = buildReporterReceiptEmailPayload(sampleReport, {
    senderEmail: DEFAULT_BREVO_SENDER_EMAIL,
    senderName: DEFAULT_BREVO_SENDER_NAME,
    moderationRecipients: recipients,
  });
  assert.deepEqual(receiptPayload.to, [{ email: 'pelapor@contoh.id' }]);
  assert.ok(receiptPayload.subject.includes('VZB-2026-9F8E7D'));

  const unconfigured = await sendAbuseReportEmails(sampleReport, { BREVO_API_KEY: '' });
  assert.equal(unconfigured.status, 'skipped_unconfigured');
  assert.equal(unconfigured.moderationSent, false);
  assert.equal(unconfigured.reporterReceiptSent, false);
});

test('expanded template catalogs provide 40 templates + 5 theme presets + 8 canonical categories per service (120 total) with strict cross-service isolation', () => {
  const builderTemplates = getTemplatesForService('builder');
  const businessTemplates = getTemplatesForService('business');
  const blogTemplates = getTemplatesForService('blog');

  assert.equal(builderTemplates.length, 40);
  assert.equal(businessTemplates.length, 40);
  assert.equal(blogTemplates.length, 40);
  assert.equal(SITE_TEMPLATES.length, 120);

  // Unique IDs across entire catalog and strict service ownership
  const allIds = new Set(SITE_TEMPLATES.map((t) => t.id));
  assert.equal(allIds.size, 120);
  assert.ok(builderTemplates.every((t) => t.service === 'builder'));
  assert.ok(businessTemplates.every((t) => t.service === 'business'));
  assert.ok(blogTemplates.every((t) => t.service === 'blog'));

  // Per-service theme presets are isolated (5 each) and canonical categories are consolidated to 8
  for (const svc of ['builder', 'business', 'blog'] as const) {
    const presets = getThemePresetsForService(svc);
    assert.equal(presets.length, 5);
    assert.ok(presets.every((p) => p.service === svc));
    const cats = getTemplateCategoriesForService(svc);
    assert.equal(cats.length, 8);
    const counts = getTemplateCategoryCounts(getTemplatesForService(svc));
    const totalCounted = Object.values(counts).reduce((acc, c) => acc + c, 0);
    assert.equal(totalCounted, 40);
  }

  // Cross-service template lookups must return null
  assert.equal(findTemplateForService('blog', 'biz-kuliner-store'), null);
  assert.equal(findTemplateForService('business', 'builder-saas-product'), null);
  assert.equal(findTemplateForService('builder', 'blog-newsletter-digest'), null);

  const blogSite: SiteProject = {
    id: 'site_iso_blog',
    name: 'Buletin Mingguan',
    service: 'blog',
    accountMode: 'personal',
    slug: 'buletin',
    rootDomain: 'kaca.blog',
    hostname: 'buletin.kaca.blog',
    status: 'published',
    ownerEmail: 'author@vz.gay',
    seoTitle: 'Buletin Mingguan',
    seoDescription: 'Catatan mingguan',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_***22',
    rssEnabled: true,
    monthlyViews: 0,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    publishedAt: null,
  };

  // Attempting to apply a Marketplace or Builder template to a Go-Blog site must be rejected
  const blockedCrossApply = applyTemplateToSite(blogSite, 'biz-digital-goods');
  assert.equal(blockedCrossApply, blogSite);
  assert.equal(blockedCrossApply.templateId, undefined);
  assert.equal(blockedCrossApply.businessSettings, undefined);

  // Applying a valid Go-Blog template sets ONLY blogSettings and leaves builder/business settings undefined
  const appliedBlog = applyTemplateToSite(blogSite, 'blog-newsletter-digest');
  assert.equal(appliedBlog.templateId, 'blog-newsletter-digest');
  assert.equal(appliedBlog.blogSettings?.feedLayout, 'magazine');
  assert.equal(appliedBlog.blogSettings?.showTags, false);
  assert.equal(appliedBlog.builderSettings, undefined);
  assert.equal(appliedBlog.businessSettings, undefined);
  assert.ok(appliedBlog.blocks.some((b) => b.type === 'blog_feed'));
  assert.ok(!appliedBlog.blocks.some((b) => b.type === 'catalog'));

  // Applying a valid Marketplace template sets ONLY businessSettings
  const bizSite: SiteProject = {
    ...blogSite,
    id: 'site_iso_biz',
    service: 'business',
    accountMode: 'business',
    rootDomain: 'jajanan.online',
    hostname: 'toko.jajanan.online',
    blogSettings: {
      feedLayout: 'magazine',
      showReadingTime: true,
      showAuthorMeta: true,
      showTags: true,
      showRssButton: true,
    },
  };
  const appliedBiz = applyTemplateToSite(bizSite, 'biz-florist-hampers');
  assert.equal(appliedBiz.templateId, 'biz-florist-hampers');
  assert.equal(appliedBiz.businessSettings?.catalogColumns, 2);
  assert.equal(appliedBiz.businessSettings?.buyButtonLabel, 'Pesan & Tulis Kartu');
  assert.equal(appliedBiz.blogSettings, undefined);
  assert.equal(appliedBiz.builderSettings, undefined);
  assert.ok(appliedBiz.blocks.some((b) => b.type === 'catalog'));

  // Applying a valid Web Builder template sets ONLY builderSettings
  const builderSite: SiteProject = {
    ...blogSite,
    id: 'site_iso_builder',
    service: 'builder',
    rootDomain: 'orgz.top',
    hostname: 'arsitek.orgz.top',
  };
  const appliedBuilder = applyTemplateToSite(builderSite, 'builder-architecture-studio');
  assert.equal(appliedBuilder.templateId, 'builder-architecture-studio');
  assert.equal(appliedBuilder.builderSettings?.containerWidth, 'wide');
  assert.equal(appliedBuilder.builderSettings?.ctaStyle, 'outline');
  assert.equal(appliedBuilder.businessSettings, undefined);
  assert.equal(appliedBuilder.blogSettings, undefined);
});

test('codeValidator catches HTML/CSS/JS/HeadMeta syntax errors, runs self-audit, and produces sandboxed srcDoc', () => {
  const htmlErrs = validateHtmlSyntax('<section><div><p>Unclosed</section>');
  assert.ok(htmlErrs.some((d) => d.severity === 'error'));

  const htmlClean = validateHtmlSyntax('<section class="hero"><h2>Halo</h2><img src="/a.webp" alt="A" /></section>');
  assert.equal(htmlClean.filter((d) => d.severity === 'error').length, 0);

  const cssErrs = validateCssSyntax('.card { color: #2563EB; background: white');
  assert.ok(cssErrs.some((d) => d.severity === 'error'));

  const jsErrs = validateJsSyntax('function broken( { return 1; }');
  assert.ok(jsErrs.some((d) => d.severity === 'error'));

  const jsValid = validateJsSyntax('const total = [1, 2, 3].reduce((a, b) => a + b, 0); console.log(total);');
  assert.equal(jsValid.filter((d) => d.severity === 'error').length, 0);

  const headErrs = validateHeadMetaSyntax('<script type="application/ld+json">{ invalid json }</script>');
  assert.ok(headErrs.some((d) => d.severity === 'error'));

  const sandboxDoc = buildSandboxedCodeSrcDoc({
    html: '<div id="x">Hi</div>',
    css: '#x { color: blue; }',
    js: 'console.log("ok")',
    channelId: 'ch_test_1',
    surfaceMode: 'light',
    accentHex: '#2563EB',
  });
  assert.ok(sandboxDoc.includes('vz_sandbox_console'));
  assert.ok(sandboxDoc.includes('#x { color: blue; }'));

  const adDoc = buildSandboxedAdSrcDoc('<a href="https://example.com">Promo</a>', 120);
  assert.ok(adDoc.includes('Promo'));

  const auditItems = runSiteSelfAudit(
    {
      id: 'site_audit_1',
      name: 'Audit Demo',
      service: 'builder',
      accountMode: 'personal',
      slug: 'audit',
      rootDomain: 'orgz.top',
      hostname: 'audit.orgz.top',
      status: 'draft',
      ownerEmail: 'dev@vz.gay',
      seoTitle: 'Ok',
      seoDescription: 'Short',
      theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'modern', borderRadius: 'medium' },
      blocks: [],
      posts: [],
      products: [],
      webhookEnabled: false,
      webhookTokenPreview: 'vzb_***1',
      rssEnabled: false,
      monthlyViews: 0,
      createdAt: '2026-11-26T00:00:00.000Z',
      updatedAt: '2026-11-26T00:00:00.000Z',
      publishedAt: null,
    },
    []
  );
  assert.ok(auditItems.length >= 2);
  assert.ok(auditItems.some((item) => item.severity === 'error' || item.severity === 'warning'));
});

test('customDomains supports both root/apex and multi-level custom subdomains, blocks system domains/IPs, and verifies CNAME+TXT via DoH', async () => {
  assert.equal(isSubdomainHostname('brandkamu.id'), false);
  assert.equal(isSubdomainHostname('brandkamu.co.id'), false);
  assert.equal(isSubdomainHostname('toko.brandkamu.id'), true);
  assert.equal(isSubdomainHostname('blog.toko.brandkamu.co.id'), true);

  const okApex = validateCustomDomainInput('https://BrandKamu.id/');
  assert.equal(okApex.valid, true);
  assert.equal(okApex.hostname, 'brandkamu.id');
  assert.equal(okApex.isSubdomain, false);

  const okSub = validateCustomDomainInput('toko.brandkamu.id');
  assert.equal(okSub.valid, true);
  assert.equal(okSub.hostname, 'toko.brandkamu.id');
  assert.equal(okSub.isSubdomain, true);

  assert.equal(validateCustomDomainInput('shop.vz.gay').valid, false);
  assert.equal(validateCustomDomainInput('test.kaca.blog').valid, false);
  assert.equal(validateCustomDomainInput('192.168.1.10').valid, false);
  assert.equal(validateCustomDomainInput('localhost').valid, false);

  const rec = createCustomDomainRecord('toko.brandkamu.id', 'deadbeef123456', true);
  assert.equal(rec.isSubdomain, true);
  assert.equal(rec.txtHost, '_vz-verify.toko.brandkamu.id');
  assert.ok(rec.verificationToken.startsWith('vz-site-verify='));

  const mockFetchVerified = (async (input: string | URL) => {
    const url = String(input);
    if (url.includes('type=TXT')) {
      return new Response(
        JSON.stringify({
          Status: 0,
          Answer: [{ type: 16, data: `"${rec.verificationToken}"` }],
        }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({
        Status: 0,
        Answer: [{ type: 5, data: `${rec.cnameTarget}.` }],
      }),
      { status: 200 }
    );
  }) as unknown as typeof fetch;

  const verified = await verifyCustomDomainViaDoH(rec, mockFetchVerified);
  assert.equal(verified.verified, true);
  assert.equal(verified.txtVerified, true);
  assert.equal(verified.cnameVerified, true);
});

test('mediaManager normalizes folders, strips traversal, computes SHA-256, and reports exact same-name vs different-name duplicates with folder path', async () => {
  assert.equal(normalizeFolderPath('/Brand/Logo/'), '/Brand/Logo');
  assert.equal(normalizeFolderPath('../../../etc/passwd'), '/etc/passwd');
  assert.equal(buildChildFolderPath('/Produk', 'Promo 2026'), '/Produk/Promo 2026');

  const bytes = new TextEncoder().encode('vz-reusable-asset-sample-bytes');
  const hash = await computeSha256HexFromBytes(bytes);
  assert.equal(hash.length, 64);

  const existing: SiteMediaAsset[] = [
    {
      id: 'med_1',
      siteId: 'site_1',
      filename: 'hero-kopi.webp',
      mimeType: 'image/webp',
      originalMimeType: 'image/png',
      compressedBytes: 12000,
      originalBytes: 50000,
      width: 1200,
      height: 800,
      preset: 'standard',
      url: '/api/media/med_1',
      originalSha256: hash,
      folderPath: '/Produk',
      createdAt: '2026-11-26T00:00:00.000Z',
    },
  ];

  const sameName = findDuplicateMediaByHash(existing, hash, 'hero-kopi.webp');
  assert.ok(sameName);
  assert.equal(sameName.kind, 'same_name');
  assert.ok(sameName.messageId.includes('sudah ada'));
  assert.ok(sameName.messageId.includes('/Produk'));

  const diffName = findDuplicateMediaByHash(existing, hash, 'salinan-baru.webp');
  assert.ok(diffName);
  assert.equal(diffName.kind, 'different_name');
  assert.ok(diffName.messageId.includes('hero-kopi.webp'));
  assert.ok(diffName.messageId.includes('/Produk'));
});

test('analyticsEngine validates GA4/CF tokens, aggregates cookie-free events, and generates CSV', () => {
  assert.equal(isValidGa4Id('G-ABC1234567'), true);
  assert.equal(isValidGa4Id('UA-12345-1'), false);
  assert.equal(isValidCloudflareBeaconToken('a1b2c3d4e5f60718293a4b5c6d7e8f90'), true);
  assert.equal(isValidCloudflareBeaconToken('invalid-token'), false);

  const demoSite: SiteProject = {
    id: 's1',
    name: 'Demo',
    service: 'builder',
    accountMode: 'personal',
    slug: 'demo',
    rootDomain: 'orgz.top',
    hostname: 'demo.orgz.top',
    status: 'published',
    ownerEmail: 'dev@vz.gay',
    seoTitle: 'Demo',
    seoDescription: 'Demo desc',
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'modern', borderRadius: 'medium' },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***1',
    rssEnabled: false,
    monthlyViews: 10,
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    publishedAt: '2026-11-20T00:00:00.000Z',
  };

  const nowMs = Date.parse('2026-11-26T12:00:00.000Z');
  const summary = aggregateSiteAnalytics(
    demoSite,
    [
      {
        id: 'ev_1',
        siteId: 's1',
        hostname: 'demo.orgz.top',
        eventType: 'pageview',
        path: '/',
        referrer: 'google.com',
        device: 'desktop',
        timestamp: '2026-11-26T10:00:00.000Z',
      },
      {
        id: 'ev_2',
        siteId: 's1',
        hostname: 'demo.orgz.top',
        eventType: 'cta_click',
        path: '/pricing',
        referrer: 'direct',
        device: 'mobile',
        timestamp: '2026-11-26T11:00:00.000Z',
      },
    ],
    7,
    nowMs
  );

  assert.equal(summary.totalPageviews, 1);
  assert.equal(summary.totalInteractions, 1);
  assert.equal(summary.dailySeries.length, 7);

  const csv = buildAnalyticsCsv(demoSite.hostname, summary);
  assert.ok(csv.includes('date,hostname,pageviews,interactions'));
  assert.ok(csv.includes('2026-11-26,"demo.orgz.top",1,1'));
});

test('Phase 4: JPEG XL preset, 10MB Image/PDF/SVG gatekeeper, VZ Files (files.vz.gay) handoff, SVG XSS sanitizer, and JXL/PDF magic bytes', () => {
  assert.equal(getCompressionPresetSpec('jxl').targetMime, 'image/jxl');
  assert.equal(MAX_RAW_IMAGE_BYTES, 10 * 1024 * 1024);

  // Allowed: 4MB PNG image, 8MB PDF, 200KB SVG
  const okImg = evaluateMediaUploadGate({
    filename: 'hero.png',
    mimeType: 'image/png',
    sizeBytes: 4 * 1024 * 1024,
  });
  assert.equal(okImg.allowed, true);
  assert.equal(okImg.assetKind, 'image');

  const okPdf = evaluateMediaUploadGate({
    filename: 'katalog-menu.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 8 * 1024 * 1024,
  });
  assert.equal(okPdf.allowed, true);
  assert.equal(okPdf.assetKind, 'pdf');

  const okSvg = evaluateMediaUploadGate({
    filename: 'logo.svg',
    mimeType: 'image/svg+xml',
    sizeBytes: 120 * 1024,
  });
  assert.equal(okSvg.allowed, true);
  assert.equal(okSvg.assetKind, 'svg');

  // Blocked > 10MB -> Handoff to VZ Files (https://files.vz.gay)
  const over10Mb = evaluateMediaUploadGate({
    filename: 'brosur-besar.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 12 * 1024 * 1024,
  });
  assert.equal(over10Mb.allowed, false);
  assert.equal(over10Mb.requiresVzFilesHandoff, true);
  assert.equal(over10Mb.vzFilesUrl, VZ_FILES_TRANSFER_URL);

  // Blocked non-web format (MP4 / ZIP) -> Handoff to VZ Files (https://files.vz.gay)
  const videoFile = evaluateMediaUploadGate({
    filename: 'teaser.mp4',
    mimeType: 'video/mp4',
    sizeBytes: 3 * 1024 * 1024,
  });
  assert.equal(videoFile.allowed, false);
  assert.equal(videoFile.requiresVzFilesHandoff, true);
  assert.equal(videoFile.vzFilesUrl, 'https://files.vz.gay');

  // JPEG XL bare codestream (FF 0A) & ISO-BMFF container magic byte verification
  const jxlCodestream = new Uint8Array([0xff, 0x0a, 0x00, 0x00, 0x00, 0x00, 0, 0, 0, 0, 0, 0]);
  assert.equal(detectSafeImageMagicMime(jxlCodestream), 'image/jxl');

  const jxlContainer = new Uint8Array([
    0x00, 0x00, 0x00, 0x0c, 0x4a, 0x58, 0x4c, 0x20, 0x0d, 0x0a, 0x87, 0x0a,
  ]);
  assert.equal(detectSafeImageMagicMime(jxlContainer), 'image/jxl');

  // PDF magic byte verification (%PDF-)
  const pdfHeader = new TextEncoder().encode('%PDF-1.7\n%sample');
  assert.equal(detectSafePdfMagicMime(pdfHeader), 'application/pdf');
  assert.equal(detectSafePdfMagicMime(jxlCodestream), null);

  // SVG XSS Sanitizer strips <script>, inline on* handlers, javascript: hrefs, and <foreignObject>
  const dirtySvg =
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><foreignObject><div>bad</div></foreignObject><a href="javascript:evil()"><circle cx="10" cy="10" r="8" onclick="steal()" /></a></svg>';
  const cleanSvg = sanitizeSvgContent(dirtySvg);
  assert.ok(cleanSvg);
  assert.ok(!cleanSvg.includes('<script'));
  assert.ok(!cleanSvg.includes('onload'));
  assert.ok(!cleanSvg.includes('onclick'));
  assert.ok(!cleanSvg.includes('javascript:'));
  assert.ok(!cleanSvg.includes('foreignObject'));
  assert.ok(cleanSvg.includes('<circle'));
});

test('Phase 4: validateCollaboratorSsoEmail accepts SSO login emails and rejects @imy.li & mail.vz.gay mailboxes', () => {
  const validGmail = validateCollaboratorSsoEmail('Rina.Putri.Dev@gmail.com');
  assert.equal(validGmail.valid, true);
  assert.equal(validGmail.normalizedEmail, 'rina.putri.dev@gmail.com');

  const blockedImyli = validateCollaboratorSsoEmail('staff@imy.li');
  assert.equal(blockedImyli.valid, false);
  assert.equal(blockedImyli.errorCode, 'DISALLOWED_INTERNAL_MAIL_DOMAIN');

  const blockedMailVz = validateCollaboratorSsoEmail('user@mail.vz.gay');
  assert.equal(blockedMailVz.valid, false);
  assert.equal(blockedMailVz.errorCode, 'DISALLOWED_INTERNAL_MAIL_DOMAIN');
});

test('Phase 4: evaluateSharedEditorAccess enforces View-Only vs Can Edit public link permissions and SSO collaborator overrides', () => {
  const token = generateShareToken();
  assert.ok(token.startsWith('vze_'));

  const site: SiteProject = {
    id: 'site_collab_1',
    name: 'Catatan Kolaborasi',
    service: 'blog',
    accountMode: 'personal',
    slug: 'kolab',
    rootDomain: 'kaca.blog',
    hostname: 'kolab.kaca.blog',
    status: 'published',
    ownerEmail: 'nabhanraflipratama.id@gmail.com',
    seoTitle: 'Kolab',
    seoDescription: 'Kolab',
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'editorial', borderRadius: 'medium' },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***1',
    rssEnabled: true,
    monthlyViews: 0,
    collabShare: {
      shareToken: token,
      shareEnabled: true,
      publicAccessMode: 'view',
      collaborators: [
        {
          id: 'c1',
          email: 'editor.tim@gmail.com',
          role: 'editor',
          invitedByEmail: 'nabhanraflipratama.id@gmail.com',
          invitedAt: '2026-11-26T00:00:00.000Z',
          emailDeliveryStatus: 'sent_brevo',
        },
      ],
      collabVersion: 1,
      updatedAt: '2026-11-26T00:00:00.000Z',
    },
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    publishedAt: null,
  };

  // Anonymous visitor on View-Only link -> allowed to view, cannot edit
  const publicView = evaluateSharedEditorAccess({
    site,
    providedToken: token,
  });
  assert.equal(publicView.allowed, true);
  assert.equal(publicView.canEdit, false);

  // Invited SSO editor on View-Only public link -> upgraded to Can Edit
  const invitedEditor = evaluateSharedEditorAccess({
    site,
    providedToken: token,
    visitorSsoEmail: 'editor.tim@gmail.com',
  });
  assert.equal(invitedEditor.allowed, true);
  assert.equal(invitedEditor.canEdit, true);

  // Wrong token -> denied
  const badToken = evaluateSharedEditorAccess({
    site,
    providedToken: 'vze_wrong_token',
  });
  assert.equal(badToken.allowed, false);

  // Invite email payload builder uses noreply@imy.li and includes share link
  const inviteMail = buildCollaboratorInviteEmailPayload({
    site,
    collaboratorEmail: 'editor.tim@gmail.com',
    role: 'editor',
    invitedByEmail: 'nabhanraflipratama.id@gmail.com',
    shareEditorUrl: `https://builder.vz.gay/edit/${token}`,
  });
  assert.equal(inviteMail.sender.email, 'noreply@imy.li');
  assert.equal(inviteMail.to[0].email, 'editor.tim@gmail.com');
  assert.ok(inviteMail.htmlContent.includes(`/edit/${token}`));
});

test('Phase 4: buildSanitizedCommunityTemplateSubmission strips custom code/ads/domains and applyCommunityTemplateToSite enforces strict cross-service isolation', () => {
  const sourceSite: SiteProject = {
    id: 'site_src_builder',
    name: 'Studio Rahasia',
    service: 'builder',
    accountMode: 'personal',
    slug: 'rahasia',
    rootDomain: 'orgz.top',
    hostname: 'rahasia.orgz.top',
    status: 'published',
    ownerEmail: 'creator@gmail.com',
    seoTitle: 'Studio',
    seoDescription: 'Desc',
    theme: { accentHex: '#2563EB', surfaceMode: 'dark', fontStyle: 'modern', borderRadius: 'sharp' },
    blocks: [
      {
        id: 'b1',
        type: 'hero',
        visible: true,
        eyebrow: 'HERO',
        heading: 'Judul Template',
        ctaHref: 'javascript:alert(1)',
      },
    ],
    posts: [],
    products: [],
    customCode: {
      enabled: true,
      headMeta: '<meta name="secret" content="1">',
      css: 'body { display:none }',
      html: '<script>steal()</script>',
      js: 'fetch("https://evil.tld")',
    },
    builderSettings: {
      containerWidth: 'wide',
      heroVariant: 'centered',
      ctaStyle: 'outline',
      showSectionIndex: true,
    },
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_secret',
    rssEnabled: false,
    monthlyViews: 100,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    publishedAt: null,
  };

  const submission = buildSanitizedCommunityTemplateSubmission({
    site: sourceSite,
    name: 'Template Studio Publik',
    category: 'Agensi',
    description: 'Template bersih siap pakai',
    submittedByEmail: 'creator@gmail.com',
    submittedByName: 'Creator Studio',
  });

  assert.equal(submission.status, 'pending');
  assert.equal(submission.service, 'builder');
  // Unsafe javascript: href in block CTA is stripped to '#'
  assert.equal(submission.blocks[0].ctaHref, '#');
  assert.equal(submission.businessSettings, undefined);
  assert.equal(submission.blogSettings, undefined);

  // Attempting to apply a 'builder' community template to a 'blog' site is strictly rejected
  const blogSite: SiteProject = {
    ...sourceSite,
    id: 'site_blog_target',
    service: 'blog',
    rootDomain: 'kaca.blog',
    hostname: 'jurnal.kaca.blog',
  };
  const crossServiceBlocked = applyCommunityTemplateToSite(blogSite, {
    ...submission,
    status: 'approved',
  });
  assert.equal(crossServiceBlocked, blogSite);

  // Applying an approved 'builder' community template to a 'builder' site succeeds
  const applied = applyCommunityTemplateToSite(sourceSite, {
    ...submission,
    status: 'approved',
  });
  assert.equal(applied.templateId, submission.id);
  assert.equal(applied.blocks[0].heading, 'Judul Template');
});

test('Go-Blog default daily fair-use quota is 25 articles/day and blocks the 26th post on the same day', () => {
  assert.equal(DEFAULT_BLOG_DAILY_FAIR_USE_LIMIT, 25);

  const makePost = (n: number) => ({
    id: `post_25_${n}`,
    slug: `artikel-25-${n}`,
    title: `Artikel ${n}`,
    excerpt: 'Ringkasan',
    content: 'Isi artikel',
    authorName: 'Nabhan',
    tags: ['test'],
    status: 'published' as const,
    publishedAt: '2026-11-26T09:00:00.000Z',
    scheduledAt: null,
    source: 'manual' as const,
    updatedAt: '2026-11-26T09:00:00.000Z',
  });

  const blogWithoutConfig: SiteProject = {
    id: 'blog_default_25',
    name: 'Blog Default 25',
    service: 'blog',
    accountMode: 'personal',
    slug: 'default25',
    rootDomain: 'kaca.blog',
    hostname: 'default25.kaca.blog',
    status: 'published',
    ownerEmail: 'penulis@vz.gay',
    seoTitle: 'Default 25',
    seoDescription: 'Blog',
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'editorial', borderRadius: 'medium' },
    blocks: [],
    posts: Array.from({ length: 15 }, (_, idx) => makePost(idx + 1)),
    products: [],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_***25',
    rssEnabled: true,
    monthlyViews: 0,
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    publishedAt: null,
  };

  // 16th post on same day is well within 25/day limit
  const allowed16 = evaluateBlogPostQuota({
    site: blogWithoutConfig,
    nextPosts: [makePost(16), ...blogWithoutConfig.posts],
    nowIso: '2026-11-26T12:00:00.000Z',
  });
  assert.equal(allowed16.allowed, true);
  assert.equal(allowed16.dailyFairUseLimit, 25);

  // 25th post on same day is allowed; 26th post is blocked
  const twentyFivePosts = Array.from({ length: 25 }, (_, idx) => makePost(idx + 1));
  const allowed25 = evaluateBlogPostQuota({
    site: blogWithoutConfig,
    nextPosts: twentyFivePosts,
    nowIso: '2026-11-26T12:00:00.000Z',
  });
  assert.equal(allowed25.allowed, true);

  const blocked26 = evaluateBlogPostQuota({
    site: blogWithoutConfig,
    nextPosts: [makePost(26), ...twentyFivePosts],
    nowIso: '2026-11-26T12:00:00.000Z',
  });
  assert.equal(blocked26.allowed, false);
  assert.equal(blocked26.dailyFairUseLimit, 25);
});

test('Windows-style EULA scroll-to-bottom check unlocks only at bottom and legal consent store normalizes SSO emails', () => {
  const topState = evaluateScrollToBottomState({
    scrollTop: 0,
    clientHeight: 200,
    scrollHeight: 1000,
  });
  assert.equal(topState.reachedBottom, false);
  assert.equal(topState.progressPct, 0);

  const midState = evaluateScrollToBottomState({
    scrollTop: 400,
    clientHeight: 200,
    scrollHeight: 1000,
  });
  assert.equal(midState.reachedBottom, false);
  assert.equal(midState.progressPct, 50);

  const nearBottomUnlocked = evaluateScrollToBottomState({
    scrollTop: 786,
    clientHeight: 200,
    scrollHeight: 1000,
  });
  assert.equal(nearBottomUnlocked.reachedBottom, true);
  assert.equal(nearBottomUnlocked.progressPct, 100);

  assert.equal(normalizeConsentEmail('  User.Demo@Gmail.COM\r\n '), 'user.demo@gmail.com');
  assert.equal(isValidConsentEmail('user.demo@gmail.com'), true);
  assert.equal(isValidConsentEmail('invalid-email'), false);

  const saved = upsertLegalConsentRecord([], {
    email: 'User.Demo@Gmail.COM',
    legalVersion: CURRENT_LEGAL_VERSION,
    acceptedTerms: true,
    acceptedPrivacy: true,
    acceptedAt: '2026-11-26T10:00:00.000Z',
    source: 'sso_onboarding',
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].email, 'user.demo@gmail.com');

  const hit = findValidLegalConsentRecord(saved, 'user.demo@gmail.com', CURRENT_LEGAL_VERSION);
  assert.ok(hit);
  assert.equal(hit?.source, 'sso_onboarding');

  const stale = findValidLegalConsentRecord(saved, 'user.demo@gmail.com', '2027-01-01');
  assert.equal(stale, null);
});

test('System Reserved Subdomain Guard blocks global, per-domain, underscore, punycode, and infra patterns', () => {
  assert.equal(checkReservedSubdomainGuard('admin', 'kaca.blog').reserved, true);
  assert.equal(checkReservedSubdomainGuard('cpanel', 'orgz.top').reserved, true);
  assert.equal(checkReservedSubdomainGuard('webmail', 'kopi.pw').reserved, true);
  assert.equal(checkReservedSubdomainGuard('demo', 'jajanan.online').reserved, true);
  assert.equal(checkReservedSubdomainGuard('_dmarc', 'kaca.blog').reserved, true);
  assert.equal(checkReservedSubdomainGuard('_acme-challenge', 'orgz.top').reserved, true);
  assert.equal(checkReservedSubdomainGuard('xn--p1ai', 'kopi.pw').reserved, true);
  assert.equal(checkReservedSubdomainGuard('vz-official', 'kaca.blog').reserved, true);
  assert.equal(checkReservedSubdomainGuard('toko-admin', 'jajanan.online').reserved, true);
  assert.equal(checkReservedSubdomainGuard('auth-portal', 'orgz.top').reserved, true);
  assert.equal(checkReservedSubdomainGuard('ns99', 'kopi.pw').reserved, true);

  // Regular user slug is allowed
  assert.equal(checkReservedSubdomainGuard('kopi-nusantara', 'jajanan.online').reserved, false);

  const suggestions = buildSubdomainSuggestions('admin', 'kaca.blog', ['admin-id.kaca.blog']);
  assert.equal(suggestions.length, 3);
  assert.ok(!suggestions.includes('admin'));
  assert.ok(!suggestions.includes('admin-id'));
});

test('Subdomain Availability Checker distinguishes wildcard baseline fallback vs live HTTP 200 content, redirect, dedicated DNS, and timeout warning', async () => {
  const wildcardBaseline = {
    rootDomain: 'kaca.blog' as const,
    probeHostname: 'vz-wildprobe-9x7k4m2q.kaca.blog',
    hasWildcardDns: true,
    capturedAt: Date.now(),
    dns: {
      ok: true,
      timedOut: false,
      aRecords: ['104.21.10.1', '172.67.20.2'],
      aaaaRecords: [],
      cnameRecords: [],
      hasRecords: true,
      latencyMs: 25,
    },
    http: {
      ok: true,
      timedOut: false,
      statusCode: 404,
      hasContent: true,
      bodyBytes: 120,
      titlePreview: 'Subdomain Not Found',
      redirectLocation: null,
      serverHeader: 'cloudflare',
      fingerprint: '404|loc:|title:subdomain not found|body:not found for <host>',
      latencyMs: 40,
    },
  };

  // 1. Matches wildcard baseline -> AVAILABLE (no false positive!)
  const availableViaBaseline = evaluateSubdomainSignals({
    slug: 'jurnal-baru',
    rootDomain: 'kaca.blog',
    baseline: wildcardBaseline,
    dns: { ...wildcardBaseline.dns },
    http: { ...wildcardBaseline.http },
  });
  assert.equal(availableViaBaseline.status, 'available');
  assert.equal(availableViaBaseline.canProceed, true);
  assert.equal(availableViaBaseline.wildcardDetected, true);

  // 2. Live HTTP 200 with unique real content -> TAKEN
  const takenHttp200 = evaluateSubdomainSignals({
    slug: 'catatan-aktif',
    rootDomain: 'kaca.blog',
    baseline: wildcardBaseline,
    dns: { ...wildcardBaseline.dns },
    http: {
      ok: true,
      timedOut: false,
      statusCode: 200,
      hasContent: true,
      bodyBytes: 2480,
      titlePreview: 'Blog Catatan Aktif',
      redirectLocation: null,
      serverHeader: 'cloudflare',
      fingerprint: '200|loc:|title:blog catatan aktif|body:<h1>welcome</h1>',
      latencyMs: 65,
    },
  });
  assert.equal(takenHttp200.status, 'taken');
  assert.equal(takenHttp200.reasonCode, 'TAKEN_LIVE_HTTP');
  assert.equal(takenHttp200.canProceed, false);

  // 3. Live HTTP 301 redirect differing from baseline -> TAKEN
  const takenRedirect = evaluateSubdomainSignals({
    slug: 'promo-lama',
    rootDomain: 'kaca.blog',
    baseline: wildcardBaseline,
    dns: { ...wildcardBaseline.dns },
    http: {
      ok: true,
      timedOut: false,
      statusCode: 301,
      hasContent: false,
      bodyBytes: 0,
      titlePreview: null,
      redirectLocation: 'https://go-blog.vz.gay/',
      serverHeader: 'cloudflare',
      fingerprint: '301|loc:https://go-blog.vz.gay/',
      latencyMs: 32,
    },
  });
  assert.equal(takenRedirect.status, 'taken');
  assert.equal(takenRedirect.reasonCode, 'TAKEN_LIVE_REDIRECT');
  assert.equal(takenRedirect.canProceed, false);

  // 4. Dedicated CNAME / IP distinct from wildcard baseline -> TAKEN
  const takenDedicatedDns = evaluateSubdomainSignals({
    slug: 'external-app',
    rootDomain: 'kaca.blog',
    baseline: wildcardBaseline,
    dns: {
      ok: true,
      timedOut: false,
      aRecords: ['203.0.113.42'],
      aaaaRecords: [],
      cnameRecords: ['custom-app.pages.dev'],
      hasRecords: true,
      latencyMs: 28,
    },
    http: { ...wildcardBaseline.http, ok: false, statusCode: null, hasContent: false, bodyBytes: 0, fingerprint: '' },
  });
  assert.equal(takenDedicatedDns.status, 'taken');
  assert.equal(takenDedicatedDns.reasonCode, 'TAKEN_LIVE_DNS');
  assert.equal(takenDedicatedDns.canProceed, false);

  // 5. Both DNS & HTTP timed out -> WARNING (fail-closed: mandatory re-check per user choice)
  const timeoutWarning = evaluateSubdomainSignals({
    slug: 'uji-timeout',
    rootDomain: 'kaca.blog',
    baseline: null,
    dns: {
      ok: false,
      timedOut: true,
      aRecords: [],
      aaaaRecords: [],
      cnameRecords: [],
      hasRecords: false,
      latencyMs: 3200,
    },
    http: {
      ok: false,
      timedOut: true,
      statusCode: null,
      hasContent: false,
      bodyBytes: 0,
      titlePreview: null,
      redirectLocation: null,
      serverHeader: null,
      fingerprint: '',
      latencyMs: 3200,
    },
  });
  assert.equal(timeoutWarning.status, 'warning');
  assert.equal(timeoutWarning.reasonCode, 'PROBE_TIMEOUT_WARNING');
  assert.equal(timeoutWarning.canProceed, false);

  // 6. Full pipeline short-circuits reserved & internal store without network
  const reservedDirect = await checkSubdomainAvailability({
    slug: 'cpanel',
    rootDomain: 'orgz.top',
    existingHostnames: [],
  });
  assert.equal(reservedDirect.status, 'reserved');
  assert.equal(reservedDirect.canProceed, false);
  assert.equal(reservedDirect.dns.checked, false);

  const internalDup = await checkSubdomainAvailability({
    slug: 'catatan',
    rootDomain: 'kaca.blog',
    existingHostnames: ['catatan.kaca.blog'],
  });
  assert.equal(internalDup.status, 'taken');
  assert.equal(internalDup.internalTaken, true);
  assert.equal(internalDup.canProceed, false);
});

test('Service Health summarizer computes overall status and average latency accurately', () => {
  const mk = (id: string, status: 'operational' | 'degraded' | 'outage', latencyMs: number) => ({
    id,
    category: 'wildcard_dns' as const,
    name: id,
    target: id,
    status,
    latencyMs,
    detail: 'ok',
    checkedAt: '2026-11-27T00:00:00.000Z',
  });

  const allHealthy = summarizeServiceHealth(
    [mk('dns1', 'operational', 20), mk('dns2', 'operational', 40)],
    [mk('w1', 'operational', 60)],
    [mk('api1', 'operational', 10)]
  );
  assert.equal(allHealthy.overallStatus, 'operational');
  assert.equal(allHealthy.summary.operational, 4);
  assert.equal(allHealthy.summary.avgLatencyMs, 33);

  const partialDegraded = summarizeServiceHealth(
    [mk('dns1', 'operational', 20), mk('dns2', 'degraded', 2100)],
    [mk('w1', 'operational', 80)],
    [mk('api1', 'operational', 10)]
  );
  assert.equal(partialDegraded.overallStatus, 'degraded');
  assert.equal(partialDegraded.summary.degraded, 1);

  const majorOutage = summarizeServiceHealth(
    [mk('dns1', 'outage', 3500), mk('dns2', 'outage', 3500)],
    [mk('w1', 'outage', 3500)],
    [mk('api1', 'operational', 10)]
  );
  assert.equal(majorOutage.overallStatus, 'outage');
  assert.equal(majorOutage.summary.outage, 3);
});

test('QA Audit Fix: collaborative cursor preservation and field-guarded remote merge prevent cursor jumping', () => {
  assert.deepEqual(
    computePreservedCaretPosition('Dunia cepat', 'Halo Dunia cepat', 6),
    { start: 11, end: 11 }
  );
  assert.deepEqual(
    computePreservedCaretPosition('Dunia', 'Dunia baru!', 5),
    { start: 5, end: 5 }
  );

  const localSite: SiteProject = {
    id: 'site_collab_1',
    name: 'Lokal Sedang Diketik',
    service: 'builder',
    accountMode: 'personal',
    slug: 'lokal',
    rootDomain: 'orgz.top',
    hostname: 'lokal.orgz.top',
    status: 'draft',
    ownerEmail: 'owner@vz.gay',
    seoTitle: 'Judul Lokal',
    seoDescription: 'Deskripsi lokal',
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'modern', borderRadius: 'medium' },
    blocks: [
      { id: 'b1', type: 'hero', visible: true, heading: 'Teks lokal tengah diketik', subheading: 'Sub lokal' },
      { id: 'b2', type: 'cta', visible: true, heading: 'CTA Lama', subheading: 'Sub CTA' },
    ],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***1',
    rssEnabled: false,
    monthlyViews: 0,
    createdAt: '2026-11-26T00:00:00.000Z',
    updatedAt: '2026-11-26T00:00:00.000Z',
    publishedAt: null,
  };

  const remoteSite: SiteProject = {
    ...localSite,
    name: 'Remote Nama Baru',
    blocks: [
      { id: 'b1', type: 'hero', visible: true, heading: 'Remote Hero Stale', subheading: 'Remote Sub Baru' },
      { id: 'b2', type: 'cta', visible: true, heading: 'CTA Diperbarui Rekan', subheading: 'Sub CTA' },
    ],
  };

  const merged = mergeRemoteSiteSnapshot(localSite, remoteSite, {
    focusedFieldKey: 'block:b1:heading',
    isActivelyTyping: true,
  });
  assert.equal(merged.blocks[0].heading, 'Teks lokal tengah diketik');
  assert.equal(merged.blocks[0].subheading, 'Remote Sub Baru');
  assert.equal(merged.blocks[1].heading, 'CTA Diperbarui Rekan');
  assert.equal(merged.name, 'Remote Nama Baru');
});

test('QA Audit Fix: Recycle Bin 14-day retention, GitHub-style confirmation, media isolation, and account storage meter', () => {
  assert.equal(RECYCLE_BIN_RETENTION_DAYS, 14);
  const now = Date.parse('2026-11-27T00:00:00.000Z');
  const meta = buildSoftDeleteMetadata('owner@vz.gay', now);
  assert.equal(meta.deletedBy, 'owner@vz.gay');
  assert.equal(computeDaysRemainingBeforePurge(meta, now), 14);
  assert.equal(isEligibleForAutoPurge(meta, now + 13 * 86_400_000), false);
  assert.equal(isEligibleForAutoPurge(meta, now + 14 * 86_400_000 + 1000), true);

  assert.equal(validateEmptyTrashConfirmation(EMPTY_TRASH_CONFIRMATION_PHRASE), true);
  assert.equal(validateEmptyTrashConfirmation('salah frasa'), false);
  assert.equal(validateEmptyTrashConfirmation(''), false);

  const privateAsset: SiteMediaAsset = {
    id: 'med_priv',
    siteId: 's1',
    ownerEmail: 'alice@vz.gay',
    visibility: 'private',
    sharedWith: [
      {
        email: 'bob@vz.gay',
        role: 'use',
        sharedAt: '2026-11-27T00:00:00.000Z',
        sharedBy: 'alice@vz.gay',
      },
    ],
    assetKind: 'image',
    filename: 'secret.webp',
    mimeType: 'image/webp',
    originalMimeType: 'image/png',
    compressedBytes: 400_000,
    originalBytes: 1_000_000,
    width: 1200,
    height: 800,
    preset: 'standard',
    url: '/api/media/med_priv',
    createdAt: '2026-11-27T00:00:00.000Z',
  };
  assert.equal(canUserAccessMediaAsset(privateAsset, 'alice@vz.gay').allowed, true);
  assert.equal(canUserAccessMediaAsset(privateAsset, 'bob@vz.gay').allowed, true);
  assert.equal(canUserAccessMediaAsset(privateAsset, 'bob@vz.gay').accessRole, 'shared_use');
  assert.equal(canUserAccessMediaAsset(privateAsset, 'eve@vz.gay').allowed, false);
  assert.equal(canUserAccessMediaAsset(privateAsset, null).allowed, false);

  const publicAsset: SiteMediaAsset = {
    ...privateAsset,
    id: 'med_pub',
    visibility: 'public_site',
    assetKind: 'audio',
    mimeType: 'audio/mpeg',
    compressedBytes: 1_200_000,
    originalBytes: 3_000_000,
  };
  assert.equal(canUserAccessMediaAsset(publicAsset, null).allowed, true);
  assert.equal(
    canUserAccessMediaAsset({ ...publicAsset, deletedAt: '2026-11-27T00:00:00.000Z' }, 'eve@vz.gay')
      .allowed,
    false
  );

  const summary = computeAccountStorageUsage([
    privateAsset,
    publicAsset,
    { ...privateAsset, id: 'med_trash', deletedAt: '2026-11-27T00:00:00.000Z', compressedBytes: 300_000 },
  ]);
  assert.equal(summary.breakdownBytes.images, 400_000);
  assert.equal(summary.breakdownBytes.audio, 1_200_000);
  assert.equal(summary.trashBytes, 300_000);
  assert.equal(summary.usedBytes, 1_900_000);
  assert.equal(summary.counts.totalActive, 2);
});

test('QA Audit Fix: Audio upload gatekeeper, magic-byte validation, VZ Files non-embed policy, and Recycle Bin subdomain hold', async () => {
  assert.equal(MAX_RAW_AUDIO_BYTES, 15 * 1024 * 1024);
  assert.equal(VZ_FILES_EMBED_POLICY.allowsDirectAssetEmbed, false);
  assert.deepEqual([...VZ_FILES_EMBED_POLICY.allowedModes], ['download_link', 'iframe_embed']);

  assert.equal(classifyAllowedMediaAsset('audio/mpeg', 'podcast.mp3'), 'audio');
  assert.equal(classifyAllowedMediaAsset('audio/wav', 'jingle.wav'), 'audio');

  const okAudio = evaluateMediaUploadGate({
    filename: 'episode1.mp3',
    mimeType: 'audio/mpeg',
    sizeBytes: 12 * 1024 * 1024,
  });
  assert.equal(okAudio.allowed, true);
  assert.equal(okAudio.assetKind, 'audio');

  const hugeAudio = evaluateMediaUploadGate({
    filename: 'concert.wav',
    mimeType: 'audio/wav',
    sizeBytes: 25 * 1024 * 1024,
  });
  assert.equal(hugeAudio.allowed, false);
  assert.equal(hugeAudio.requiresVzFilesHandoff, true);
  assert.equal(hugeAudio.vzFilesUrl, VZ_FILES_TRANSFER_URL);

  const mp3Id3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(detectSafeAudioMagicMime(mp3Id3), 'audio/mpeg');
  const wavHeader = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]);
  assert.equal(detectSafeAudioMagicMime(wavHeader), 'audio/wav');
  const oggHeader = new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(detectSafeAudioMagicMime(oggHeader), 'audio/ogg');

  const recycledHold = await checkSubdomainAvailability({
    slug: 'catatan',
    rootDomain: 'kaca.blog',
    existingHostnames: [],
    recycledHostnames: ['catatan.kaca.blog'],
  });
  assert.equal(recycledHold.status, 'taken');
  assert.equal(recycledHold.reasonCode, 'HELD_IN_RECYCLE_BIN');
  assert.equal(recycledHold.canProceed, false);
});

test('SEO & Brand Identity: distinct 3-domain assets, social share meta tags for sites & posts, readiness score, and v0.5.0-dev changelog', () => {
  // 1. All 3 platform maker domains must have unique logos, favicons, OG banners, and accents
  const hosts = ['builder.vz.gay', 'business.vz.gay', 'go-blog.vz.gay'] as const;
  const logoPaths = new Set(hosts.map((h) => PORTAL_BRANDS[h].logoPath));
  const faviconPaths = new Set(hosts.map((h) => PORTAL_BRANDS[h].faviconPngPath));
  const ogPaths = new Set(hosts.map((h) => PORTAL_BRANDS[h].ogImagePath));
  const accents = new Set(hosts.map((h) => PORTAL_BRANDS[h].accentHex));
  assert.equal(logoPaths.size, 3);
  assert.equal(faviconPaths.size, 3);
  assert.equal(ogPaths.size, 3);
  assert.equal(accents.size, 3);

  // 2. Public URL resolver rejects data:/javascript:/blob: and resolves relative media paths
  assert.equal(
    resolveAbsolutePublicUrl('/api/media/med_01', 'https://catatan.kaca.blog'),
    'https://catatan.kaca.blog/api/media/med_01'
  );
  assert.equal(
    resolveAbsolutePublicUrl('data:image/png;base64,AAAA', 'https://catatan.kaca.blog'),
    null
  );
  assert.equal(
    resolveAbsolutePublicUrl('javascript:alert(1)', 'https://catatan.kaca.blog'),
    null
  );
  assert.equal(
    resolveAbsolutePublicUrl('blob:https://catatan.kaca.blog/123', 'https://catatan.kaca.blog'),
    null
  );

  // 3. Markup stripper produces clean social snippet within maxLength
  const snippet = stripMarkupForSnippet(
    '## Halo **Dunia**!\nKunjungi [Situs Kami](https://catatan.kaca.blog) dan lihat <b>artikel</b> menarik ini.',
    70
  );
  assert.ok(!snippet.includes('**'));
  assert.ok(!snippet.includes('<b>'));
  assert.ok(snippet.includes('Halo Dunia!'));
  assert.ok(snippet.length <= 70);

  // 4. Tenant site & Go-Blog article SEO metadata + social head tags
  const blogSite: SiteProject = {
    id: 'site_seo_1',
    name: 'Catatan Kopi & Kode',
    service: 'blog',
    accountMode: 'personal',
    slug: 'kopikode',
    rootDomain: 'kaca.blog',
    hostname: 'kopikode.kaca.blog',
    status: 'published',
    ownerEmail: 'author@vz.gay',
    seoTitle: 'Catatan Kopi & Kode — Blog Teknologi Indonesia',
    seoDescription:
      'Tulisan mendalam seputar pengembangan web modern, edge computing, dan ritual menyeduh kopi Nusantara.',
    theme: {
      accentHex: '#4F46E5',
      surfaceMode: 'light',
      fontStyle: 'editorial',
      borderRadius: 'medium',
    },
    advancedDesign: {
      fontScale: 'normal',
      sectionSpacing: 'comfortable',
      customNavLinks: [],
      customFooterText: '',
      faviconUrl: '/api/media/med_fav_1',
      ogImageUrl: '/api/media/med_og_1',
    },
    blocks: [],
    posts: [
      {
        id: 'post_seo_1',
        slug: 'optimasi-seo-whatsapp-telegram',
        title: 'Cara Membuat Preview Link WhatsApp & Telegram Tampil Rapi',
        excerpt: 'Panduan lengkap OpenGraph, Twitter Card, dan rasio 1200x630 agar gambar tampil sempurna.',
        content: 'Isi artikel lengkap mengenai OpenGraph dan Schema.org.',
        imageUrl: 'https://cdn.example.com/posts/og-guide.jpg',
        authorName: 'Raka Pratama',
        tags: ['seo', 'opengraph', 'whatsapp'],
        status: 'published',
        publishedAt: '2026-11-27T08:00:00.000Z',
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-11-27T09:00:00.000Z',
      },
    ],
    products: [],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_***seo',
    rssEnabled: true,
    monthlyViews: 500,
    createdAt: '2026-11-25T00:00:00.000Z',
    updatedAt: '2026-11-27T09:00:00.000Z',
    publishedAt: '2026-11-25T00:00:00.000Z',
  };

  // Site homepage metadata uses custom OG image & favicon
  const homeMeta = buildTenantSeoMetadata(blogSite);
  assert.equal(homeMeta.ogType, 'website');
  assert.equal(homeMeta.ogImage.source, 'custom_og');
  assert.equal(homeMeta.ogImage.url, 'https://kopikode.kaca.blog/api/media/med_og_1');
  assert.equal(homeMeta.favicon.source, 'custom_favicon');
  assert.equal(homeMeta.favicon.url, 'https://kopikode.kaca.blog/api/media/med_fav_1');

  // Specific article metadata overrides OG image with post cover and emits BlogPosting JSON-LD
  const postMeta = buildTenantSeoMetadata(blogSite, {
    postSlug: 'optimasi-seo-whatsapp-telegram',
  });
  assert.equal(postMeta.ogType, 'article');
  assert.equal(postMeta.ogImage.source, 'post_cover');
  assert.equal(postMeta.ogImage.url, 'https://cdn.example.com/posts/og-guide.jpg');
  assert.equal(postMeta.ogImage.mimeType, 'image/jpeg');
  assert.equal(postMeta.canonicalUrl, 'https://kopikode.kaca.blog/post/optimasi-seo-whatsapp-telegram');
  assert.equal(postMeta.jsonLd['@type'], 'BlogPosting');

  const headHtml = renderSocialMetaHeadTags(postMeta);
  assert.ok(headHtml.includes('property="og:title"'));
  assert.ok(headHtml.includes('property="og:description"'));
  assert.ok(headHtml.includes('property="og:image"'));
  assert.ok(headHtml.includes('property="og:image:secure_url"'));
  assert.ok(headHtml.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(headHtml.includes('itemprop="image"'));
  assert.ok(headHtml.includes('rel="icon"'));
  assert.ok(headHtml.includes('property="article:published_time"'));

  // Dynamic fallback when no custom OG/favicon/content images are set
  const bareSite: SiteProject = {
    ...blogSite,
    advancedDesign: undefined,
    posts: [],
  };
  const fallbackMeta = buildTenantSeoMetadata(bareSite);
  assert.equal(fallbackMeta.ogImage.source, 'dynamic_og');
  assert.ok(fallbackMeta.ogImage.url.includes('/api/og?host=kopikode.kaca.blog'));
  assert.equal(fallbackMeta.favicon.source, 'dynamic_site_icon');
  assert.ok(fallbackMeta.favicon.url.includes('/api/site-icon?host=kopikode.kaca.blog'));

  // 5. SEO readiness checklist returns 0-100 score and 5 checks
  const readiness = evaluateSeoReadiness(blogSite);
  assert.equal(readiness.checks.length, 5);
  assert.equal(readiness.score, 100);

  // 6. Changelog includes v0.5.0-dev entry
  const v050 = CHANGELOG_ENTRIES.find((c) => c.version === 'v0.5.0-dev');
  assert.ok(v050);
  assert.equal(v050.category, 'seo');
});

test('24 new creative templates enforce per-service layoutStyle isolation, safe style_only vs replace_blocks switching, and v0.6.0-dev changelog', () => {
  // 1. Each service defines 9 distinct layout styles (classic + 8 new creative architectures)
  assert.equal(BUILDER_LAYOUT_STYLES.length, 9);
  assert.equal(BUSINESS_LAYOUT_STYLES.length, 9);
  assert.equal(BLOG_LAYOUT_STYLES.length, 9);

  // 2. Sanitizers strictly reject cross-service or invalid layoutStyle values
  const badBuilder = sanitizeBuilderSettings({
    layoutStyle: 'koran_broadsheet' as never,
  });
  assert.equal(badBuilder.layoutStyle, 'classic_stack');

  const badBusiness = sanitizeBusinessSettings({
    layoutStyle: 'nuxt_bento' as never,
  });
  assert.equal(badBusiness.layoutStyle, 'classic_stack');

  const badBlog = sanitizeBlogSettings({
    layoutStyle: 'marketplace_portal' as never,
  });
  assert.equal(badBlog.layoutStyle, 'classic_stack');

  assert.equal(
    sanitizeBuilderSettings({ layoutStyle: 'nuxt_bento' }).layoutStyle,
    'nuxt_bento'
  );
  assert.equal(
    sanitizeBusinessSettings({ layoutStyle: 'marketplace_portal' }).layoutStyle,
    'marketplace_portal'
  );
  assert.equal(
    sanitizeBlogSettings({ layoutStyle: 'koran_broadsheet' }).layoutStyle,
    'koran_broadsheet'
  );

  // 3. Cross-service creative template lookups & applies are strictly rejected
  assert.equal(findTemplateForService('blog', 'bld-nuxt-bento'), null);
  assert.equal(findTemplateForService('builder', 'biz-portal-grosir'), null);
  assert.equal(findTemplateForService('business', 'blog-koran-broadsheet'), null);

  // 4. Safe switching: style_only preserves existing custom blocks, posts & products
  const existingBlocks = [
    {
      id: 'blk_custom_1',
      type: 'hero' as const,
      visible: true,
      heading: 'Judul Kustom Pengguna',
      subheading: 'Konten asli tidak boleh hilang saat ganti gaya.',
    },
    {
      id: 'blk_custom_2',
      type: 'blog_feed' as const,
      visible: true,
      heading: 'Tulisan Pilihan Saya',
    },
  ];
  const blogSite: SiteProject = {
    id: 'site_creative_blog',
    name: 'Harian Senja',
    service: 'blog',
    accountMode: 'personal',
    slug: 'hariansenja',
    rootDomain: 'kaca.blog',
    hostname: 'hariansenja.kaca.blog',
    status: 'published',
    ownerEmail: 'editor@vz.gay',
    seoTitle: 'Harian Senja',
    seoDescription: 'Catatan harian independen.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    blocks: existingBlocks,
    posts: [
      {
        id: 'p_keep_1',
        slug: 'esai-pertama',
        title: 'Esai Pertama',
        excerpt: 'Ringkasan esai.',
        content: 'Isi lengkap.',
        authorName: 'Ayu',
        tags: ['esai'],
        status: 'published',
        publishedAt: '2026-11-28T00:00:00.000Z',
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-11-28T00:00:00.000Z',
      },
    ],
    products: [],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_***cr',
    rssEnabled: true,
    monthlyViews: 10,
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt: '2026-11-28T00:00:00.000Z',
    publishedAt: '2026-11-28T00:00:00.000Z',
  };

  // Cross-service apply rejected
  assert.equal(applyTemplateToSite(blogSite, 'bld-elementor-agency', { mode: 'style_only' }), blogSite);

  // Style-only switch updates templateId, theme, layoutStyle while preserving custom blocks & posts
  const styledOnly = applyTemplateToSite(blogSite, 'blog-koran-broadsheet', {
    mode: 'style_only',
  });
  assert.equal(styledOnly.templateId, 'blog-koran-broadsheet');
  assert.equal(styledOnly.blogSettings?.layoutStyle, 'koran_broadsheet');
  assert.equal(styledOnly.builderSettings, undefined);
  assert.equal(styledOnly.businessSettings, undefined);
  assert.equal(styledOnly.blocks[0].heading, 'Judul Kustom Pengguna');
  assert.equal(styledOnly.posts.length, 1);

  // Replace-blocks switch refreshes blocks while still preserving posts
  const replacedBlocks = applyTemplateToSite(blogSite, 'blog-php-portal', {
    mode: 'replace_blocks',
  });
  assert.equal(replacedBlocks.templateId, 'blog-php-portal');
  assert.equal(replacedBlocks.blogSettings?.layoutStyle, 'php_portal_berita');
  assert.notEqual(replacedBlocks.blocks[0].heading, 'Judul Kustom Pengguna');
  assert.equal(replacedBlocks.posts.length, 1);

  // Human-readable labels & WCAG contrast helper resolve cleanly
  assert.ok(getLayoutStyleLabel('builder', 'nuxt_bento', 'id').includes('Nuxt'));
  assert.ok(getLayoutStyleLabel('business', 'marketplace_portal', 'id').includes('3-Kolom'));
  assert.ok(getLayoutStyleLabel('blog', 'koran_broadsheet', 'id').includes('Broadsheet'));
  assert.equal(getContrastTextHex('#00DC82'), '#090D16');
  assert.equal(getContrastTextHex('#22C55E'), '#090D16');
  assert.equal(getContrastTextHex('#2563EB'), '#FFFFFF');
  assert.equal(getContrastTextHex('#0F766E'), '#FFFFFF');

  // 5. Changelog includes v0.6.0-dev
  assert.ok(CHANGELOG_ENTRIES.some((entry) => entry.version === 'v0.6.0-dev'));
});

test('Start from Scratch (DIY) mode: detachTemplateToScratch, chrome toggles, fullPageMode sanitization, and v0.7.0-dev changelog', () => {
  // 1. Advanced design sanitizes showSiteHeader & showSiteFooter booleans with true defaults
  const advDefault = sanitizeAdvancedDesign({});
  assert.equal(advDefault.showSiteHeader, true);
  assert.equal(advDefault.showSiteFooter, true);

  const advHidden = sanitizeAdvancedDesign({
    showSiteHeader: false,
    showSiteFooter: false,
  });
  assert.equal(advHidden.showSiteHeader, false);
  assert.equal(advHidden.showSiteFooter, false);

  // 2. Custom code sanitizes fullPageMode boolean & allows up to 1600px height
  const codePure = sanitizeCustomCode({
    enabled: true,
    fullPageMode: true,
    html: '<main><h1>Pure DIY</h1></main>',
    sandboxHeightPx: 1400,
  });
  assert.equal(codePure.enabled, true);
  assert.equal(codePure.fullPageMode, true);
  assert.equal(codePure.sandboxHeightPx, 1400);

  // 3. Existing templated site detaches cleanly to 0-block DIY while preserving posts/products
  const templatedShop: SiteProject = {
    id: 'site_diy_test',
    name: 'Toko DIY',
    service: 'business',
    accountMode: 'business',
    slug: 'tokodiy',
    rootDomain: 'jajanan.online',
    hostname: 'tokodiy.jajanan.online',
    status: 'published',
    ownerEmail: 'owner@vz.gay',
    seoTitle: 'Toko DIY',
    seoDescription: 'Deskripsi toko DIY.',
    creationMode: 'template',
    templateId: 'biz-php-katalog',
    businessSettings: {
      layoutStyle: 'marketplace_portal',
      catalogColumns: 2,
      showStockCount: true,
      showSku: true,
      buyButtonLabel: 'Beli',
      promoBanner: 'Promo',
    },
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'sharp',
    },
    blocks: [
      {
        id: 'b_tpl_1',
        type: 'hero',
        visible: true,
        heading: 'Blok Bawaan Template',
      },
    ],
    posts: [],
    products: [
      {
        id: 'prod_keep_1',
        sku: 'DIY-01',
        name: 'Produk Asli User',
        category: 'Kerajinan',
        priceIdr: 50000,
        stock: 10,
        summary: 'Harus tetap aman saat lepas template.',
        checkoutUrl: 'https://tokodiy.jajanan.online/#checkout',
        qrisNote: 'QRIS',
        status: 'active',
        featured: true,
        publishedAt: '2026-11-28T00:00:00.000Z',
      },
    ],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_***diy',
    rssEnabled: false,
    monthlyViews: 5,
    createdAt: '2026-11-28T00:00:00.000Z',
    updatedAt: '2026-11-28T00:00:00.000Z',
    publishedAt: '2026-11-28T00:00:00.000Z',
  };

  assert.equal(resolveSiteCreationMode(templatedShop), 'template');

  const detachedBlocks = detachTemplateToScratch(templatedShop, 'scratch_blocks');
  assert.equal(resolveSiteCreationMode(detachedBlocks), 'scratch_blocks');
  assert.equal(detachedBlocks.templateId, undefined);
  assert.equal(detachedBlocks.blocks.length, 0);
  assert.equal(detachedBlocks.products.length, 1);
  assert.equal(detachedBlocks.businessSettings?.layoutStyle, 'classic_stack');
  assert.equal(detachedBlocks.advancedDesign?.showSiteHeader, true);
  assert.equal(detachedBlocks.advancedDesign?.showSiteFooter, true);
  assert.equal(detachedBlocks.customCode?.fullPageMode, false);

  const detachedPureCode = detachTemplateToScratch(templatedShop, 'scratch_code');
  assert.equal(resolveSiteCreationMode(detachedPureCode), 'scratch_code');
  assert.equal(detachedPureCode.templateId, undefined);
  assert.equal(detachedPureCode.blocks.length, 0);
  assert.equal(detachedPureCode.products.length, 1);
  assert.equal(detachedPureCode.customCode?.enabled, true);
  assert.equal(detachedPureCode.customCode?.fullPageMode, true);
  assert.equal(detachedPureCode.advancedDesign?.showSiteHeader, false);
  assert.equal(detachedPureCode.advancedDesign?.showSiteFooter, false);

  // Re-applying a service template later switches cleanly back to template mode and restores chrome
  const reTemplated = applyTemplateToSite(detachedPureCode, 'biz-nuxt-drop');
  assert.equal(resolveSiteCreationMode(reTemplated), 'template');
  assert.equal(reTemplated.templateId, 'biz-nuxt-drop');
  assert.equal(reTemplated.customCode?.fullPageMode, false);
  assert.equal(reTemplated.advancedDesign?.showSiteHeader, true);
  assert.equal(reTemplated.advancedDesign?.showSiteFooter, true);
  assert.ok(reTemplated.blocks.length > 0);

  // 4. v0.7.0-dev changelog entry is present
  assert.ok(CHANGELOG_ENTRIES.some((entry) => entry.version === 'v0.7.0-dev'));
});

test('Anti-Flapping Subdomain Checker: HTTP 404 unclaimed, >4KB streaming unclaimed, unpoisoned baseline cache, 1x auto-retry, and fail-closed timeout', async () => {
  clearWildcardBaselineCache();

  // 1. Explicit HTTP 404 + X-VZ-Tenant-Status: unclaimed header detection
  assert.equal(
    detectVzUnclaimedResponse({
      statusCode: 404,
      vzTenantStatusHeader: 'unclaimed',
      openNextHeader: '1',
      titlePreview: null,
      rawHtml: '',
    }),
    true
  );

  // 2. Active header overrides HTML heuristics -> NOT unclaimed
  assert.equal(
    detectVzUnclaimedResponse({
      statusCode: 200,
      vzTenantStatusHeader: 'active',
      openNextHeader: '1',
      titlePreview: 'My Active Site',
      rawHtml: '<h1>Subdomain Belum Terdaftar</h1><a href="https://builder.vz.gay">Ref</a>',
    }),
    false
  );

  // 3. Legacy HTTP 200 streaming HTML where "Subdomain Belum Terdaftar" appears past 4 KB (10 KB script padding) -> AVAILABLE (zero flapping!)
  const streamingLegacyHtml =
    '<!doctype html><html><head>' +
    '<script>/* ' +
    'x'.repeat(9500) +
    ' */</script></head><body><main><h1>Subdomain Belum Terdaftar</h1><p>Subdomain ini tersedia untuk diklaim melalui VZ Builder (builder.vz.gay).</p></main></body></html>';

  const mockLegacyFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('cloudflare-dns.com/dns-query')) {
      return new Response(JSON.stringify({ Status: 0, Answer: [{ data: '104.21.17.147' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/dns-json' },
      });
    }
    return new Response(streamingLegacyHtml, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'x-opennext': '1',
      },
    });
  };

  const legacyUnclaimed = await checkSubdomainAvailability({
    slug: 'brand-baru-test',
    rootDomain: 'orgz.top',
    existingHostnames: [],
    fetchImpl: mockLegacyFetch,
    timeoutMs: 100,
    bypassBaselineCache: true,
  });
  assert.equal(legacyUnclaimed.status, 'available');
  assert.equal(legacyUnclaimed.canProceed, true);
  assert.equal(legacyUnclaimed.http.isVzUnclaimedPage, true);

  // 4. New HTTP 404 + X-VZ-Tenant-Status: unclaimed response -> AVAILABLE with 404 status
  const mock404Fetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('cloudflare-dns.com/dns-query')) {
      return new Response(JSON.stringify({ Status: 0, Answer: [{ data: '104.21.17.147' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/dns-json' },
      });
    }
    return new Response('<main data-vz-tenant-status="unclaimed">Subdomain Belum Terdaftar</main>', {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'X-VZ-Tenant-Status': 'unclaimed',
      },
    });
  };

  const unclaimed404 = await checkSubdomainAvailability({
    slug: 'situs-kosong-404',
    rootDomain: 'kopi.pw',
    existingHostnames: [],
    fetchImpl: mock404Fetch,
    timeoutMs: 100,
    bypassBaselineCache: true,
  });
  assert.equal(unclaimed404.status, 'available');
  assert.equal(unclaimed404.canProceed, true);
  assert.equal(unclaimed404.http.statusCode, 404);
  assert.equal(unclaimed404.http.vzTenantStatus, 'unclaimed');

  // 5. Automatic 1x retry recovers from 1st-attempt HTTP failure -> AVAILABLE with retried = true
  const attemptCounts = new Map<string, number>();
  const mockRetrySuccessFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('cloudflare-dns.com/dns-query')) {
      return new Response(JSON.stringify({ Status: 0, Answer: [{ data: '104.21.17.147' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/dns-json' },
      });
    }
    const prev = attemptCounts.get(url) ?? 0;
    attemptCounts.set(url, prev + 1);
    if (url.includes('retry-ok.orgz.top') && prev === 0) {
      throw Object.assign(new Error('timeout'), { name: 'AbortError' });
    }
    return new Response('Subdomain Belum Terdaftar — VZ Builder', {
      status: 404,
      headers: { 'X-VZ-Tenant-Status': 'unclaimed' },
    });
  };

  const retriedRes = await checkSubdomainAvailability({
    slug: 'retry-ok',
    rootDomain: 'orgz.top',
    existingHostnames: [],
    fetchImpl: mockRetrySuccessFetch,
    timeoutMs: 100,
    bypassBaselineCache: true,
  });
  assert.equal(retriedRes.status, 'available');
  assert.equal(retriedRes.canProceed, true);
  assert.equal(retriedRes.http.retried, true);

  // 6. Persistent timeout on HTTP even when DNS matches wildcard -> WARNING with canProceed = false (mandatory re-check)
  const mockPersistentTimeoutFetch: typeof fetch = async (input) => {
    const url = String(input);
    if (url.includes('cloudflare-dns.com/dns-query')) {
      return new Response(JSON.stringify({ Status: 0, Answer: [{ data: '104.21.17.147' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/dns-json' },
      });
    }
    throw Object.assign(new Error('timeout'), { name: 'AbortError' });
  };

  const persistentTimeout = await checkSubdomainAvailability({
    slug: 'lambat-terus',
    rootDomain: 'orgz.top',
    existingHostnames: [],
    fetchImpl: mockPersistentTimeoutFetch,
    timeoutMs: 100,
    bypassBaselineCache: true,
  });
  assert.equal(persistentTimeout.status, 'warning');
  assert.equal(persistentTimeout.reasonCode, 'PROBE_TIMEOUT_WARNING');
  assert.equal(persistentTimeout.canProceed, false);
  assert.equal(persistentTimeout.http.retried, true);

  // 7. Failed wildcard baseline NEVER causes false TAKEN_LIVE_HTTP on an unknown 200 host -> WARNING (canProceed = false)
  const failedBaselineGuard = evaluateSubdomainSignals({
    slug: 'toko-uji',
    rootDomain: 'orgz.top',
    baseline: {
      rootDomain: 'orgz.top',
      probeHostname: 'vz-wildprobe-9x7k4m2q.orgz.top',
      hasWildcardDns: true,
      capturedAt: Date.now(),
      dns: {
        ok: true,
        timedOut: false,
        aRecords: ['104.21.17.147'],
        aaaaRecords: [],
        cnameRecords: [],
        hasRecords: true,
        latencyMs: 30,
      },
      http: {
        ok: false,
        timedOut: true,
        statusCode: null,
        hasContent: false,
        bodyBytes: 0,
        titlePreview: null,
        redirectLocation: null,
        serverHeader: null,
        fingerprint: '',
        latencyMs: 4500,
      },
    },
    dns: {
      ok: true,
      timedOut: false,
      aRecords: ['104.21.17.147'],
      aaaaRecords: [],
      cnameRecords: [],
      hasRecords: true,
      latencyMs: 28,
    },
    http: {
      ok: true,
      timedOut: false,
      statusCode: 200,
      hasContent: true,
      bodyBytes: 2400,
      titlePreview: 'Some Page',
      redirectLocation: null,
      serverHeader: 'cloudflare',
      isVzUnclaimedPage: false,
      fingerprint: '200|loc:|title:some page|body:hello',
      latencyMs: 180,
    },
  });
  assert.equal(failedBaselineGuard.status, 'warning');
  assert.equal(failedBaselineGuard.canProceed, false);

  // 8. Non-wildcard NXDOMAIN where DNS has 0 records and HTTP cannot connect -> AVAILABLE
  const nxAvailable = evaluateSubdomainSignals({
    slug: 'belum-ada-dns',
    rootDomain: 'kopi.pw',
    baseline: null,
    dns: {
      ok: true,
      timedOut: false,
      aRecords: [],
      aaaaRecords: [],
      cnameRecords: [],
      hasRecords: false,
      latencyMs: 22,
    },
    http: {
      ok: false,
      timedOut: false,
      statusCode: null,
      hasContent: false,
      bodyBytes: 0,
      titlePreview: null,
      redirectLocation: null,
      serverHeader: null,
      fingerprint: '',
      latencyMs: 40,
    },
  });
  assert.equal(nxAvailable.status, 'available');
  assert.equal(nxAvailable.canProceed, true);

  // 9. Changelog contains v0.7.1-dev
  assert.ok(CHANGELOG_ENTRIES.some((e) => e.version === 'v0.7.1-dev'));
});

test('v0.7.2-dev: Dual-Sync D1 auto-init + KV fallback persists uploaded media, custom folders, and Recycle Bin across cold Worker isolates and fails closed on storage outage', async () => {
  const ddlExecuted: string[] = [];
  const d1MediaRows = new Map<string, Record<string, unknown>>();
  const d1FolderRows = new Map<string, Record<string, unknown>>();
  const kvStore = new Map<string, string>();
  const r2Store = new Map<string, { bytes: Uint8Array; contentType: string }>();

  const createMockD1 = (failAll = false): CloudflareD1Like => ({
    prepare(query: string) {
      let boundValues: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          boundValues = values;
          return stmt;
        },
        async run() {
          if (failAll) throw new Error('Simulated D1 outage');
          const trimmed = query.trim();
          if (trimmed.startsWith('CREATE TABLE IF NOT EXISTS') || trimmed.startsWith('CREATE INDEX IF NOT EXISTS')) {
            ddlExecuted.push(trimmed);
            return { success: true };
          }
          if (trimmed.startsWith('INSERT INTO media_assets')) {
            const [
              id,
              site_id,
              owner_email,
              filename,
              url,
              mime_type,
              original_mime_type,
              original_bytes,
              compressed_bytes,
              asset_kind,
              visibility,
              shared_with_json,
              metadata_json,
              created_at,
              deleted_at,
              purge_at,
              deleted_by,
            ] = boundValues;
            d1MediaRows.set(String(id), {
              id,
              site_id,
              owner_email,
              filename,
              url,
              mime_type,
              original_mime_type,
              original_bytes,
              compressed_bytes,
              asset_kind,
              visibility,
              shared_with_json,
              metadata_json,
              created_at,
              deleted_at,
              purge_at,
              deleted_by,
            });
            return { success: true };
          }
          if (trimmed.startsWith('DELETE FROM media_assets WHERE id = ?')) {
            d1MediaRows.delete(String(boundValues[0]));
            return { success: true };
          }
          if (trimmed.startsWith('INSERT INTO media_folders')) {
            const [id, owner_email, name, parent_id, path, created_at, updated_at] = boundValues;
            d1FolderRows.set(String(id), {
              id,
              owner_email,
              name,
              parent_id,
              path,
              created_at,
              updated_at,
            });
            return { success: true };
          }
          if (trimmed.startsWith('DELETE FROM media_folders WHERE id = ?')) {
            d1FolderRows.delete(String(boundValues[0]));
            return { success: true };
          }
          return { success: true };
        },
        async all<T = Record<string, unknown>>() {
          if (failAll) throw new Error('Simulated D1 outage');
          const trimmed = query.trim();
          if (trimmed.includes('FROM media_assets')) {
            return { results: Array.from(d1MediaRows.values()) as T[] };
          }
          if (trimmed.includes('FROM media_folders WHERE owner_email = ?')) {
            const owner = String(boundValues[0] || '').toLowerCase();
            return {
              results: Array.from(d1FolderRows.values()).filter(
                (r) => String(r.owner_email || '').toLowerCase() === owner
              ) as T[],
            };
          }
          if (trimmed.includes('FROM media_folders')) {
            return { results: Array.from(d1FolderRows.values()) as T[] };
          }
          return { results: [] };
        },
        async first<T = Record<string, unknown>>() {
          if (failAll) throw new Error('Simulated D1 outage');
          if (query.includes('FROM media_assets WHERE id = ?')) {
            return (d1MediaRows.get(String(boundValues[0])) as T | undefined) ?? null;
          }
          return null;
        },
      };
      return stmt;
    },
  });

  const createMockKv = (failAll = false): CloudflareKVLike => ({
    async get(key: string, type?: 'text' | 'json') {
      if (failAll) throw new Error('Simulated KV outage');
      const val = kvStore.get(key);
      if (val === undefined) return null;
      return type === 'json' ? JSON.parse(val) : val;
    },
    async put(key: string, value: string) {
      if (failAll) throw new Error('Simulated KV outage');
      kvStore.set(key, value);
    },
    async delete(key: string) {
      if (failAll) throw new Error('Simulated KV outage');
      kvStore.delete(key);
    },
    async list(options?: { prefix?: string; limit?: number }) {
      if (failAll) throw new Error('Simulated KV outage');
      const prefix = options?.prefix ?? '';
      const keys = Array.from(kvStore.keys())
        .filter((k) => k.startsWith(prefix))
        .slice(0, options?.limit ?? 500)
        .map((name) => ({ name }));
      return { keys };
    },
  });

  const createMockR2 = (failPut = false): CloudflareR2BucketLike => ({
    async put(key: string, value: ArrayBuffer | Uint8Array, options) {
      if (failPut) throw new Error('Simulated R2 write error');
      const bytes = value instanceof Uint8Array ? new Uint8Array(value) : new Uint8Array(value);
      r2Store.set(key, {
        bytes,
        contentType: options?.httpMetadata?.contentType || 'image/webp',
      });
    },
    async get(key: string) {
      const hit = r2Store.get(key);
      if (!hit) return null;
      return {
        async arrayBuffer() {
          return hit.bytes.buffer.slice(
            hit.bytes.byteOffset,
            hit.bytes.byteOffset + hit.bytes.byteLength
          );
        },
        httpMetadata: { contentType: hit.contentType },
      };
    },
    async delete(key: string) {
      r2Store.delete(key);
    },
  });

  const sampleWebpBytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
  ]);
  const owner = 'cloudtest@vz.gay';
  const testAssetId = `med_cloud_${Date.now().toString(36)}`;
  const testAsset: SiteMediaAsset = {
    id: testAssetId,
    siteId: 'account_shared',
    filename: 'foto-produk.webp',
    url: `/api/media/${testAssetId}`,
    mimeType: 'image/webp',
    originalMimeType: 'image/png',
    originalBytes: 364700,
    compressedBytes: 47000,
    width: 1200,
    height: 800,
    preset: 'standard',
    assetKind: 'image',
    codecLabel: 'WEBP',
    folderId: 'fld_promo_2026',
    folderPath: '/Promo 2026',
    originalSha256: 'a'.repeat(64),
    compressedSha256: 'b'.repeat(64),
    ownerEmail: owner,
    visibility: 'private',
    sharedWith: [],
    deletedAt: null,
    purgeAt: null,
    deletedBy: null,
    createdAt: '2026-11-28T10:00:00.000Z',
    updatedAt: '2026-11-28T10:00:00.000Z',
  };

  try {
    // 1. Dual-Sync (D1 auto-init + KV + R2) on Isolate A -> Cold Isolate B still sees asset + folder + binary!
    setCloudflareBindingsOverrideForTests({
      r2: createMockR2(false),
      kv: createMockKv(false),
      db: createMockD1(false),
    });

    const backend = await saveMediaBinary(testAsset, sampleWebpBytes);
    assert.equal(backend, 'r2');

    const syncRes = await syncMediaToCloudflareEdge(testAsset);
    assert.equal(syncRes.d1Synced, true);
    assert.equal(syncRes.kvSynced, true);
    assert.equal(syncRes.persisted, true);
    assert.ok(
      ddlExecuted.some((q) => q.includes('CREATE TABLE IF NOT EXISTS media_assets')),
      'D1 auto-init must create media_assets table'
    );
    assert.ok(
      ddlExecuted.some((q) => q.includes('CREATE TABLE IF NOT EXISTS media_folders')),
      'D1 auto-init must create media_folders table'
    );

    const folderSync = await syncMediaFoldersToCloudflareEdge(
      [
        {
          id: 'fld_promo_2026',
          name: 'Promo 2026',
          parentId: null,
          path: '/Promo 2026',
          ownerEmail: owner,
          createdAt: '2026-11-28T09:55:00.000Z',
          updatedAt: '2026-11-28T09:55:00.000Z',
        },
      ],
      owner
    );
    assert.equal(folderSync.d1Synced, true);
    assert.equal(folderSync.kvSynced, true);

    // Simulate switching to a brand-new cold Worker isolate (empty memory!)
    resetIsolateMemoryStoreForTests();

    const hydrated = await hydrateMediaStoreFromEdge(owner);
    const recovered = (hydrated.media ?? []).find((m) => m.id === testAssetId);
    assert.ok(recovered, 'Uploaded asset must survive cold Worker isolate hydration');
    assert.equal(recovered?.folderId, 'fld_promo_2026');
    assert.equal(recovered?.folderPath, '/Promo 2026');
    assert.equal(recovered?.originalSha256, 'a'.repeat(64));
    assert.ok(
      (hydrated.mediaFolders ?? []).some((f) => f.id === 'fld_promo_2026' && f.path === '/Promo 2026'),
      'Custom folder must survive cold Worker isolate hydration'
    );

    const byId = await findMediaByIdFromEdge(testAssetId);
    assert.equal(byId?.filename, 'foto-produk.webp');
    const binary = await readMediaBinary(testAssetId);
    assert.ok(binary);
    assert.equal(binary?.bytes.byteLength, sampleWebpBytes.byteLength);

    // 2. Soft-delete to Recycle Bin & Restore across cold isolates
    const softDel = buildSoftDeleteMetadata(owner);
    const trashed: SiteMediaAsset = {
      ...testAsset,
      ...softDel,
      updatedAt: '2026-11-28T10:05:00.000Z',
    };
    const trashSync = await syncMediaToCloudflareEdge(trashed);
    assert.equal(trashSync.persisted, true);

    resetIsolateMemoryStoreForTests();
    const afterTrash = await hydrateMediaStoreFromEdge(owner);
    const trashedFound = (afterTrash.media ?? []).find((m) => m.id === testAssetId);
    assert.ok(trashedFound?.deletedAt, 'Soft-deleted asset must remain in Recycle Bin across isolates');

    const restored: SiteMediaAsset = {
      ...trashed,
      deletedAt: null,
      purgeAt: null,
      deletedBy: null,
      updatedAt: '2026-11-28T10:06:00.000Z',
    };
    await syncMediaToCloudflareEdge(restored);
    resetIsolateMemoryStoreForTests();
    const afterRestore = await hydrateMediaStoreFromEdge(owner);
    assert.equal(
      (afterRestore.media ?? []).find((m) => m.id === testAssetId)?.deletedAt,
      null,
      'Restored asset must return to active library across isolates'
    );

    // 3. KV Fallback when D1 experiences an outage
    setCloudflareBindingsOverrideForTests({
      r2: createMockR2(false),
      kv: createMockKv(false),
      db: createMockD1(true),
    });
    const kvOnlyAssetId = `med_kvonly_${Date.now().toString(36)}`;
    const kvOnlyAsset: SiteMediaAsset = {
      ...testAsset,
      id: kvOnlyAssetId,
      url: `/api/media/${kvOnlyAssetId}`,
      filename: 'kv-fallback.webp',
    };
    const kvFallbackSync = await syncMediaToCloudflareEdge(kvOnlyAsset);
    assert.equal(kvFallbackSync.d1Synced, false);
    assert.equal(kvFallbackSync.kvSynced, true);
    assert.equal(kvFallbackSync.persisted, true);

    resetIsolateMemoryStoreForTests();
    const kvHydrated = await hydrateMediaStoreFromEdge(owner);
    assert.ok(
      (kvHydrated.media ?? []).some((m) => m.id === kvOnlyAssetId),
      'KV fallback must recover uploaded asset when D1 is down'
    );

    // 4. Fail-closed when BOTH D1 and KV fail, and when R2 write throws
    setCloudflareBindingsOverrideForTests({
      r2: createMockR2(true),
      kv: createMockKv(true),
      db: createMockD1(true),
    });
    await assert.rejects(
      () => saveMediaBinary(testAsset, sampleWebpBytes),
      /Simulated R2 write error/,
      'R2 write failure must throw instead of silently faking success'
    );
    const doubleFailureSync = await syncMediaToCloudflareEdge(testAsset);
    assert.equal(doubleFailureSync.cloudRequired, true);
    assert.equal(doubleFailureSync.d1Synced, false);
    assert.equal(doubleFailureSync.kvSynced, false);
    assert.equal(doubleFailureSync.persisted, false);

    // 5. Permanent delete wipes R2 + D1 + KV so item NEVER resurrects
    setCloudflareBindingsOverrideForTests({
      r2: createMockR2(false),
      kv: createMockKv(false),
      db: createMockD1(false),
    });
    await deleteMediaFromCloudflareD1AndR2(testAssetId);
    resetIsolateMemoryStoreForTests();
    const afterPurge = await hydrateMediaStoreFromEdge(owner);
    assert.equal(
      (afterPurge.media ?? []).some((m) => m.id === testAssetId),
      false,
      'Permanently deleted asset must not resurrect after edge hydration'
    );
    assert.equal(await readMediaBinary(testAssetId), null);

    // 6. Changelog retains v0.7.2-dev history
    assert.ok(CHANGELOG_ENTRIES.some((entry) => entry.version === 'v0.7.2-dev'));
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetIsolateMemoryStoreForTests();
  }
});

test('v0.7.3-dev: signed HttpOnly media session cookies, safe Markdown image rendering, unique post slugs, D1 freshness, and Self-Audit', () => {
  // 1. Signed HttpOnly session cookie round-trip, tamper rejection, expiry rejection, cookie parsing
  const secret = 'test-signing-secret-32bytes-minimum-value';
  const nowMs = Date.parse('2026-11-28T12:00:00.000Z');
  const signed = signSessionCookieValue(
    {
      email: 'Creator@VZ.gay',
      name: 'Creator User',
    },
    secret,
    nowMs,
    3600_000
  );
  assert.ok(signed.includes('.'));

  const verified = verifySessionCookieValue(signed, secret, nowMs + 60_000);
  assert.ok(verified);
  assert.equal(verified?.email, 'creator@vz.gay');
  assert.equal(verified?.name, 'Creator User');

  // Tampered signature or payload must fail closed
  const [payloadPart, sigPart] = signed.split('.');
  const tamperedSig = `${payloadPart}.${sigPart.slice(0, -1)}${sigPart.endsWith('a') ? 'b' : 'a'}`;
  assert.equal(verifySessionCookieValue(tamperedSig, secret, nowMs + 60_000), null);
  assert.equal(verifySessionCookieValue(signed, 'wrong-secret', nowMs + 60_000), null);

  // Expired token must fail closed
  assert.equal(verifySessionCookieValue(signed, secret, nowMs + 4_000_000), null);

  // Cookie header extraction
  const cookieHeader = `foo=bar; ${MEDIA_SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}; theme=dark`;
  assert.equal(extractCookieValue(cookieHeader, MEDIA_SESSION_COOKIE_NAME), signed);
  assert.equal(extractCookieValue(cookieHeader, 'missing_cookie'), null);

  // 2. Safe Markdown block parsing & XSS-resistant HTML rendering (with embedded /api/media/ images)
  const markdownSample = [
    '## Judul Artikel',
    '',
    '![Foto Produk](/api/media/med_abc123)',
    '',
    'Paragraf dengan **tebal**, *miring*, ~~coret~~, `kode`, dan [tautan](https://kaca.blog) plus [jahat](javascript:alert(1)).',
    '',
    '![XSS](javascript:alert(1))',
    '',
    '<script>alert("xss")</script>',
    '',
    '| Kolom A | Kolom B |',
    '| --- | --- |',
    '| Nilai 1 | Nilai 2 |',
  ].join('\n');

  const blocks = parseSafeMarkdownBlocks(markdownSample);
  assert.ok(blocks.some((b) => b.type === 'heading' && b.level === 2));
  assert.ok(
    blocks.some(
      (b) => b.type === 'image' && b.src === '/api/media/med_abc123' && b.alt === 'Foto Produk'
    ),
    'Embedded /api/media/ image must parse into a dedicated image block'
  );
  assert.ok(blocks.some((b) => b.type === 'table' && b.headers.length === 2));

  const renderedHtml = renderSafeMarkdownToHtml(markdownSample);
  assert.ok(renderedHtml.includes('<img src="/api/media/med_abc123" alt="Foto Produk"'));
  assert.ok(renderedHtml.includes('<strong>tebal</strong>'));
  assert.ok(renderedHtml.includes('<em>miring</em>'));
  assert.ok(renderedHtml.includes('<del>coret</del>'));
  assert.ok(renderedHtml.includes('<a href="https://kaca.blog/"'));
  assert.ok(!renderedHtml.includes('javascript:alert(1)'), 'javascript: links/images must be stripped');
  assert.ok(!renderedHtml.includes('<script>alert("xss")</script>'), 'raw script tags must be escaped');
  assert.ok(renderedHtml.includes('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;'));

  // 3. Unique post slug deduplication (new posts vs editing existing post)
  const existingPosts = [
    { id: 'p_1', slug: 'diary-hari-senin' },
    { id: 'p_2', slug: 'diary-hari-senin-2' },
  ];
  assert.equal(ensureUniquePostSlug('Diary Hari Senin', existingPosts), 'diary-hari-senin-3');
  assert.equal(
    ensureUniquePostSlug('diary-hari-senin', existingPosts, 'p_1'),
    'diary-hari-senin',
    'Editing an existing post should preserve its own slug'
  );

  // 4. D1 vs KV freshness resolution (strongly consistent D1 beats stale KV cache)
  const baseSite: SiteProject = {
    id: 'site_fresh_1',
    name: 'Catatan Labubu',
    service: 'blog',
    accountMode: 'personal',
    slug: 'catatanlabubu',
    rootDomain: 'kaca.blog',
    hostname: 'catatanlabubu.kaca.blog',
    status: 'published',
    ownerEmail: 'creator@vz.gay',
    seoTitle: 'Catatan Labubu',
    seoDescription: 'Blog catatan harian dan dokumentasi foto.',
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'editorial', borderRadius: 'medium' },
    blocks: [
      {
        id: 'blk_1',
        type: 'blog_feed',
        title: 'Artikel Terbaru',
        subtitle: 'Catatan',
        visible: true,
      },
    ],
    posts: [
      {
        id: 'p_1',
        slug: 'halo',
        title: 'Halo',
        excerpt: 'Ringkas',
        content: 'Isi 1',
        authorName: 'Creator',
        tags: [],
        status: 'published',
        publishedAt: '2026-11-28T09:00:00.000Z',
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-11-28T09:00:00.000Z',
      },
    ],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***1',
    rssEnabled: true,
    monthlyViews: 0,
    createdAt: '2026-11-28T08:00:00.000Z',
    updatedAt: '2026-11-28T09:00:00.000Z',
    publishedAt: '2026-11-28T08:00:00.000Z',
  };

  const newerD1Site: SiteProject = {
    ...baseSite,
    posts: [
      ...baseSite.posts,
      {
        id: 'p_2',
        slug: 'postingan-baru',
        title: 'Postingan Baru',
        excerpt: 'Baru terbit',
        content: '![Gambar](/api/media/med_1)',
        authorName: 'Creator',
        tags: [],
        status: 'published',
        publishedAt: '2026-11-28T10:00:00.000Z',
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-11-28T10:00:00.000Z',
      },
    ],
    updatedAt: '2026-11-28T10:00:00.000Z',
  };

  const pickedD1 = pickNewestSiteCandidate(newerD1Site, baseSite);
  assert.equal(pickedD1?.posts.length, 2, 'Fresher D1 snapshot must beat stale KV snapshot');
  assert.equal(pickNewestSiteCandidate(baseSite, newerD1Site)?.posts.length, 2);
  assert.equal(pickNewestSiteCandidate(null, baseSite)?.id, baseSite.id);

  // 5. Self-Audit catches draft site with published posts, duplicate slugs, and skips hidden blocks in DIY pure code mode
  const draftSiteWithLiveAndDupes: SiteProject = {
    ...newerD1Site,
    status: 'draft',
    posts: [
      newerD1Site.posts[0],
      { ...newerD1Site.posts[1], slug: 'halo' },
    ],
  };
  const auditIssues = runSiteSelfAudit(draftSiteWithLiveAndDupes, []);
  assert.ok(
    auditIssues.some((i) => i.id === 'audit_site_draft_with_live_content'),
    'Self-Audit must warn when a draft site has published posts'
  );
  assert.ok(
    auditIssues.some((i) => i.id === 'audit_duplicate_post_slugs' && i.severity === 'error'),
    'Self-Audit must flag duplicate post slugs as an error'
  );

  const pureCodeDiySite: SiteProject = {
    ...baseSite,
    blocks: [],
    customCode: {
      enabled: true,
      fullPageMode: true,
      placement: 'bottom',
      html: '<main><h1>Pure DIY</h1></main>',
      css: 'main { padding: 24px; }',
      js: '',
      headMeta: '',
    },
  };
  const diyAudit = runSiteSelfAudit(pureCodeDiySite, []);
  assert.equal(
    diyAudit.some((i) => i.id === 'audit_blocks_hidden'),
    false,
    'Pure Code DIY full-page site should not emit false audit_blocks_hidden error'
  );

  // 6. Changelog includes v0.7.3-dev
  assert.ok(CHANGELOG_ENTRIES.some((entry) => entry.version === 'v0.7.3-dev'));
});

test('v0.7.4-dev: cluster-shared D1+KV session key survives isolate cold starts, __Host- cookie isolates from sibling *.vz.gay apps, and logout clears all cookie variants', async () => {
  const kvMap = new Map<string, string>();
  const d1Meta = new Map<string, string>();

  const mockKv: CloudflareKVLike = {
    async get(key) {
      return kvMap.get(key) ?? null;
    },
    async put(key, value) {
      kvMap.set(key, value);
    },
    async delete(key) {
      kvMap.delete(key);
    },
  };

  const mockD1: CloudflareD1Like = {
    prepare(query: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...values: unknown[]) {
          bound = values;
          return stmt;
        },
        async first<T = Record<string, unknown>>() {
          if (query.includes('FROM builder_system_meta')) {
            const key = String(bound[0] ?? '');
            const val = d1Meta.get(key);
            return (val ? { meta_value: val } : null) as T | null;
          }
          return null;
        },
        async all<T = Record<string, unknown>>() {
          return { results: [] as T[] };
        },
        async run() {
          if (query.includes('INSERT OR IGNORE INTO builder_system_meta')) {
            const key = String(bound[0] ?? '');
            const val = String(bound[1] ?? '');
            if (!d1Meta.has(key)) {
              d1Meta.set(key, val);
            }
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };

  setCloudflareBindingsOverrideForTests({ db: mockD1, kv: mockKv });
  resetClusterSessionSecretCacheForTests();

  try {
    // Isolate A signs a session cookie without any static env secret configured
    const signedCookieValue = await createSignedMediaSessionCookieValue({
      email: 'creator@vz.gay',
      name: 'Creator 74',
    });
    assert.ok(signedCookieValue.includes('.'));
    assert.ok(
      d1Meta.size === 1 || kvMap.size === 1,
      'Cluster session signing key must be persisted to D1/KV'
    );

    // Simulate a cold Isolate B by clearing in-memory cached secret
    resetClusterSessionSecretCacheForTests();

    const prodCookieHeader = `${HOST_MEDIA_SESSION_COOKIE_NAME}=${encodeURIComponent(signedCookieValue)}`;
    const verifiedOnIsolateB = await verifyMediaSessionFromCookieHeader(prodCookieHeader);
    assert.ok(verifiedOnIsolateB, 'Isolate B must verify cookie signed by Isolate A without 403');
    assert.equal(verifiedOnIsolateB?.email, 'creator@vz.gay');
    assert.equal(verifiedOnIsolateB?.name, 'Creator 74');

    // Legacy cookie fallback must also verify cleanly
    const legacyHeader = `${MEDIA_SESSION_COOKIE_NAME}=${encodeURIComponent(signedCookieValue)}`;
    const verifiedLegacy = await verifyMediaSessionFromCookieHeader(legacyHeader);
    assert.equal(verifiedLegacy?.email, 'creator@vz.gay');

    // Production top-level HTTPS request -> hostname-prefixed host-only __Host- cookie with SameSite=Lax; Secure (no Domain=)
    const prodReq = new Request('https://builder.vz.gay/api/auth/session', {
      headers: { host: 'builder.vz.gay', 'sec-fetch-site': 'same-origin' },
    });
    const prodCookieNames = getScopedMediaSessionCookieNames('builder.vz.gay');
    const prodSetCookie = buildMediaSessionSetCookieHeader(signedCookieValue, prodReq);
    assert.ok(prodSetCookie.startsWith(`${prodCookieNames.hostScoped}=`));
    assert.ok(prodSetCookie.includes('HttpOnly'));
    assert.ok(prodSetCookie.includes('Secure'));
    assert.ok(prodSetCookie.includes('SameSite=Lax'));
    assert.ok(!prodSetCookie.includes('Domain='), '__Host- cookie must never specify Domain=');

    // Cross-site HTTPS iframe (AI Studio preview) -> SameSite=None; Partitioned
    const iframeReq = new Request('https://ais-dev.run.app/api/auth/session', {
      headers: { host: 'ais-dev.run.app', 'sec-fetch-site': 'cross-site' },
    });
    const iframeCookieNames = getScopedMediaSessionCookieNames('ais-dev.run.app');
    const iframeSetCookie = buildMediaSessionSetCookieHeader(signedCookieValue, iframeReq);
    assert.ok(iframeSetCookie.startsWith(`${iframeCookieNames.hostScoped}=`));
    assert.ok(iframeSetCookie.includes('SameSite=None'));
    assert.ok(iframeSetCookie.includes('Partitioned'));

    // Plain local HTTP -> hostname-prefixed localhost cookie without Secure
    const localReq = new Request('http://localhost:3000/api/auth/session', {
      headers: { host: 'localhost:3000' },
    });
    const localCookieNames = getScopedMediaSessionCookieNames('localhost:3000');
    const localSetCookie = buildMediaSessionSetCookieHeader(signedCookieValue, localReq);
    assert.ok(localSetCookie.startsWith(`${localCookieNames.plainScoped}=`));
    assert.ok(localSetCookie.includes('SameSite=Lax'));
    assert.ok(!localSetCookie.includes('; Secure'));

    // Logout must emit clear headers for hostname-prefixed AND legacy variants
    const prodClearHeaders = buildMediaSessionClearCookieHeaders(prodReq);
    assert.ok(prodClearHeaders.length >= 6);
    assert.ok(
      prodClearHeaders.some(
        (h) => h.startsWith(`${prodCookieNames.hostScoped}=;`) && h.includes('Max-Age=0')
      )
    );
    assert.ok(
      prodClearHeaders.some(
        (h) => h.startsWith(`${HOST_MEDIA_SESSION_COOKIE_NAME}=;`) && h.includes('Max-Age=0')
      )
    );
    assert.ok(
      prodClearHeaders.some(
        (h) => h.startsWith(`${MEDIA_SESSION_COOKIE_NAME}=;`) && h.includes('Max-Age=0')
      )
    );

    // v0.7.4-dev changelog entry exists
    assert.ok(CHANGELOG_ENTRIES.some((entry) => entry.version === 'v0.7.4-dev'));
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetClusterSessionSecretCacheForTests();
  }
});

test('39. v0.7.5-dev: hostname-scoped storage/cookies prevent desk/games/builder collisions & editor draft sync populates all fields', async () => {
  // 1. Distinct hostname scopes for desk.vz.gay, games.vz.gay, builder.vz.gay, business.vz.gay, go-blog.vz.gay, localhost
  assert.equal(normalizeHostnameForScope('desk.vz.gay'), 'desk_vz_gay');
  assert.equal(normalizeHostnameForScope('games.vz.gay:443'), 'games_vz_gay');
  assert.equal(normalizeHostnameForScope('https://builder.vz.gay/studio'), 'builder_vz_gay');
  assert.equal(normalizeHostnameForScope('business.vz.gay'), 'business_vz_gay');
  assert.equal(normalizeHostnameForScope('go-blog.vz.gay'), 'go_blog_vz_gay');
  assert.equal(normalizeHostnameForScope('localhost:3000'), 'localhost');

  const deskThemeKey = buildScopedStorageKey(STORAGE_KEY_THEME, 'desk.vz.gay');
  const gamesThemeKey = buildScopedStorageKey(STORAGE_KEY_THEME, 'games.vz.gay');
  const builderThemeKey = buildScopedStorageKey(STORAGE_KEY_THEME, 'builder.vz.gay');
  assert.equal(deskThemeKey, 'desk_vz_gay::vz_builder_theme');
  assert.equal(gamesThemeKey, 'games_vz_gay::vz_builder_theme');
  assert.equal(builderThemeKey, 'builder_vz_gay::vz_builder_theme');
  assert.notEqual(deskThemeKey, builderThemeKey);
  assert.notEqual(gamesThemeKey, builderThemeKey);

  const deskCookie = buildScopedCookieName(COOKIE_BASE_MEDIA_SESSION, 'desk.vz.gay', { hostPrefix: true });
  const gamesCookie = buildScopedCookieName(COOKIE_BASE_MEDIA_SESSION, 'games.vz.gay', { hostPrefix: true });
  const builderCookie = buildScopedCookieName(COOKIE_BASE_MEDIA_SESSION, 'builder.vz.gay', { hostPrefix: true });
  assert.equal(deskCookie, '__Host-desk_vz_gay__vz_session');
  assert.equal(gamesCookie, '__Host-games_vz_gay__vz_session');
  assert.equal(builderCookie, '__Host-builder_vz_gay__vz_session');
  assert.notEqual(deskCookie, builderCookie);
  assert.notEqual(gamesCookie, builderCookie);

  // 2. Scoped storage read/write/clear isolation on an in-memory StorageLike mock
  const storeMap = new Map<string, string>();
  const mockStorage: StorageLike = {
    get length() {
      return storeMap.size;
    },
    key(index: number) {
      return Array.from(storeMap.keys())[index] ?? null;
    },
    getItem(key: string) {
      return storeMap.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      storeMap.set(key, value);
    },
    removeItem(key: string) {
      storeMap.delete(key);
    },
  };

  writeScopedStorageItem(mockStorage, STORAGE_KEY_THEME, 'dark', 'builder.vz.gay');
  writeScopedStorageItem(mockStorage, STORAGE_KEY_EDITOR_SIDEBAR, '1', 'builder.vz.gay');
  writeScopedStorageItem(mockStorage, STORAGE_KEY_LEGAL_CONSENTS, '{"user":"builder"}', 'builder.vz.gay');
  writeScopedStorageItem(mockStorage, STORAGE_KEY_LEGAL_CONSENTS, '{"user":"desk"}', 'desk.vz.gay');
  writeScopedStorageItem(mockStorage, STORAGE_KEY_LEGAL_CONSENTS, '{"user":"games"}', 'games.vz.gay');
  mockStorage.setItem('a0.spajs.txs.abc', 'stale-token');

  assert.equal(
    readScopedStorageItem(mockStorage, STORAGE_KEY_LEGAL_CONSENTS, { rawHost: 'builder.vz.gay' }),
    '{"user":"builder"}'
  );
  assert.equal(
    readScopedStorageItem(mockStorage, STORAGE_KEY_LEGAL_CONSENTS, { rawHost: 'desk.vz.gay' }),
    '{"user":"desk"}'
  );

  // Clearing builder.vz.gay wipes its scoped auth/legal state + a0.spajs.* while preserving UI theme and sibling hosts
  clearScopedStorageForHost(mockStorage, {
    rawHost: 'builder.vz.gay',
    preserveBaseKeys: [STORAGE_KEY_THEME, STORAGE_KEY_EDITOR_SIDEBAR],
    legacyKeysToRemove: [STORAGE_KEY_LEGAL_CONSENTS],
    legacyPrefixesToRemove: ['a0.spajs.'],
  });

  assert.equal(
    readScopedStorageItem(mockStorage, STORAGE_KEY_LEGAL_CONSENTS, { rawHost: 'builder.vz.gay' }),
    null,
    'builder.vz.gay scoped legal consent must be cleared on logout'
  );
  assert.equal(
    mockStorage.getItem('a0.spajs.txs.abc'),
    null,
    'Stale Auth0 SPA token must be cleared on logout'
  );
  assert.equal(
    readScopedStorageItem(mockStorage, STORAGE_KEY_THEME, { rawHost: 'builder.vz.gay' }),
    'dark',
    'Preserved builder theme preference must remain intact'
  );
  assert.equal(
    readScopedStorageItem(mockStorage, STORAGE_KEY_LEGAL_CONSENTS, { rawHost: 'desk.vz.gay' }),
    '{"user":"desk"}',
    'Sibling desk.vz.gay storage must never be touched'
  );
  assert.equal(
    readScopedStorageItem(mockStorage, STORAGE_KEY_LEGAL_CONSENTS, { rawHost: 'games.vz.gay' }),
    '{"user":"games"}',
    'Sibling games.vz.gay storage must never be touched'
  );

  // 3. Cross-host session cookie isolation: builder.vz.gay rejects cookies scoped to desk.vz.gay or games.vz.gay
  const signedVal = await createSignedMediaSessionCookieValue({
    email: 'author@vz.gay',
    name: 'VZ Author',
  });
  const deskCookieHeader = `${deskCookie}=${encodeURIComponent(signedVal)}`;
  const gamesCookieHeader = `${gamesCookie}=${encodeURIComponent(signedVal)}`;
  const builderCookieHeader = `${builderCookie}=${encodeURIComponent(signedVal)}`;

  assert.equal(
    await verifyMediaSessionFromCookieHeader(deskCookieHeader, 'builder.vz.gay'),
    null,
    'builder.vz.gay must reject a session cookie scoped for desk.vz.gay'
  );
  assert.equal(
    await verifyMediaSessionFromCookieHeader(gamesCookieHeader, 'builder.vz.gay'),
    null,
    'builder.vz.gay must reject a session cookie scoped for games.vz.gay'
  );
  const verifiedBuilder = await verifyMediaSessionFromCookieHeader(
    builderCookieHeader,
    'builder.vz.gay'
  );
  assert.equal(verifiedBuilder?.email, 'author@vz.gay');

  // 4. Reactive Editor Panel Draft Synchronization (Blog posts)
  const draftA = {
    id: 'post-draft-a',
    title: 'Diary Hari Senin',
    slug: 'diary-hari-senin',
    excerpt: 'Kenapa banyak orang tidak suka hari Senin?',
    content: '## Awal Pekan\n\nHalo kawan-kawan, mari produktif!',
    imageUrl: '/api/media/asset-cover-1',
    tags: ['diary', 'senin', 'catatan'],
    status: 'draft' as const,
    publishedAt: '2026-11-28T07:00:00.000Z',
    updatedAt: '2026-11-28T07:05:00.000Z',
    authorName: 'Nabhan R.',
    source: 'manual' as const,
  };
  const draftB = {
    id: 'post-draft-b',
    title: 'Catatan Selasa',
    slug: 'catatan-selasa',
    excerpt: 'Ringkasan catatan hari Selasa.',
    content: 'Konten lengkap hari Selasa.',
    imageUrl: '',
    tags: ['selasa'],
    status: 'published' as const,
    publishedAt: '2026-11-28T08:00:00.000Z',
    updatedAt: '2026-11-28T08:10:00.000Z',
    authorName: 'Tim Editorial',
    source: 'manual' as const,
  };

  // Selecting draft A from an empty editor populates ALL fields (title, slug, content, metadata)
  const emptyForm = createEmptyBlogDraftForm('Default Author');
  const selectASync = resolveBlogDraftEditorSync({
    selectedPostId: draftA.id,
    posts: [draftA, draftB],
    currentForm: emptyForm,
    isDirty: false,
    lastSyncedSignature: null,
    defaultAuthorName: 'Default Author',
  });
  assert.equal(selectASync.shouldUpdate, true);
  assert.equal(selectASync.resetSelection, false);
  assert.equal(selectASync.nextForm.editingPostId, 'post-draft-a');
  assert.equal(selectASync.nextForm.title, 'Diary Hari Senin');
  assert.equal(selectASync.nextForm.slug, 'diary-hari-senin');
  assert.equal(selectASync.nextForm.excerpt, 'Kenapa banyak orang tidak suka hari Senin?');
  assert.equal(selectASync.nextForm.content, '## Awal Pekan\n\nHalo kawan-kawan, mari produktif!');
  assert.equal(selectASync.nextForm.imageUrl, '/api/media/asset-cover-1');
  assert.equal(selectASync.nextForm.tags, 'diary, senin, catatan');
  assert.equal(selectASync.nextForm.authorName, 'Nabhan R.');
  assert.equal(selectASync.nextForm.status, 'draft');

  // Active unsaved typing on draft A is preserved when store hasn't switched selection
  const editedForm = { ...selectASync.nextForm, title: 'Diary Hari Senin (Revisi)' };
  const dirtyPreserve = resolveBlogDraftEditorSync({
    selectedPostId: draftA.id,
    posts: [{ ...draftA, updatedAt: '2026-11-28T07:15:00.000Z' }, draftB],
    currentForm: editedForm,
    isDirty: true,
    lastSyncedSignature: selectASync.nextSignature,
  });
  assert.equal(dirtyPreserve.shouldUpdate, false);
  assert.equal(dirtyPreserve.nextForm.title, 'Diary Hari Senin (Revisi)');

  // Store re-hydration (e.g., draft toggled to published) refreshes clean editor form
  const publishedDraftA = { ...draftA, status: 'published' as const, updatedAt: '2026-11-28T07:20:00.000Z' };
  const statusSync = resolveBlogDraftEditorSync({
    selectedPostId: draftA.id,
    posts: [publishedDraftA, draftB],
    currentForm: populateBlogDraftFormFromPost(draftA),
    isDirty: false,
    lastSyncedSignature: computeBlogPostStoreSignature(draftA),
  });
  assert.equal(statusSync.shouldUpdate, true);
  assert.equal(statusSync.nextForm.status, 'published');

  // Switching to draft B immediately replaces form fields even if previous form was dirty
  const switchBSync = resolveBlogDraftEditorSync({
    selectedPostId: draftB.id,
    posts: [draftA, draftB],
    currentForm: editedForm,
    isDirty: true,
    lastSyncedSignature: selectASync.nextSignature,
  });
  assert.equal(switchBSync.shouldUpdate, true);
  assert.equal(switchBSync.nextForm.editingPostId, 'post-draft-b');
  assert.equal(switchBSync.nextForm.title, 'Catatan Selasa');
  assert.equal(switchBSync.nextForm.authorName, 'Tim Editorial');

  // Deleting the selected draft cleanly resets the form
  const deletedSync = resolveBlogDraftEditorSync({
    selectedPostId: draftB.id,
    posts: [draftA],
    currentForm: switchBSync.nextForm,
    isDirty: false,
    lastSyncedSignature: switchBSync.nextSignature,
    defaultAuthorName: 'Fallback Author',
  });
  assert.equal(deletedSync.shouldUpdate, true);
  assert.equal(deletedSync.resetSelection, true);
  assert.equal(deletedSync.nextForm.editingPostId, null);
  assert.equal(deletedSync.nextForm.title, '');
  assert.equal(deletedSync.nextForm.authorName, 'Fallback Author');

  // 5. Product Editor Synchronization
  const productA = {
    id: 'prod-1',
    sku: 'SKU-01',
    name: 'Kopi Arabika Gayo',
    category: 'Minuman',
    priceIdr: 85000,
    stock: 15,
    imageUrl: '/api/media/kopi-1',
    summary: 'Single origin Aceh Gayo 250gr.',
    status: 'active' as const,
  };
  const prodSync = resolveProductEditorSync({
    selectedProductId: productA.id,
    products: [productA],
    currentForm: createEmptyProductDraftForm(),
    isDirty: false,
    lastSyncedSignature: null,
  });
  assert.equal(prodSync.shouldUpdate, true);
  assert.equal(prodSync.nextForm.name, 'Kopi Arabika Gayo');
  assert.equal(prodSync.nextForm.sku, 'SKU-01');
  assert.equal(prodSync.nextForm.price, '85000');
  assert.equal(
    computeProductStoreSignature(productA),
    prodSync.nextSignature
  );
  assert.equal(populateProductDraftFormFromStore(productA).summary, 'Single origin Aceh Gayo 250gr.');

  // 6. Changelog includes v0.7.5-dev
  assert.ok(CHANGELOG_ENTRIES.some((entry) => entry.version === 'v0.7.5-dev'));
});

test('v0.7.6-dev: Draft preview access control prevents anonymous/non-owner leaks & enumeration, sanitizes public site payloads, blocks draft post SEO leaks, and defaults edge lookup fail-closed', async () => {
  const draftSite: SiteProject = {
    id: 'site_sec_draft',
    name: 'Ayo Main (Rahasia)',
    service: 'builder',
    accountMode: 'personal',
    slug: 'ayo-main',
    rootDomain: 'kopi.pw',
    hostname: 'ayo-main.kopi.pw',
    status: 'draft',
    ownerEmail: 'pemilik@vz.gay',
    seoTitle: 'Ayo Main',
    seoDescription: 'Situs draf privat',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    blocks: [
      { id: 'b1', type: 'hero', visible: true, heading: 'Hero Draf Privat' },
    ],
    posts: [
      {
        id: 'p_pub',
        slug: 'artikel-terbit',
        title: 'Artikel Terbit',
        excerpt: 'Ringkasan terbit',
        content: 'Konten terbit',
        authorName: 'Pemilik',
        tags: ['publik'],
        status: 'published',
        publishedAt: '2026-11-28T06:00:00.000Z',
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-11-28T06:00:00.000Z',
      },
      {
        id: 'p_draft',
        slug: 'draf-rahasia',
        title: 'Judul Draf Rahasia Internal',
        excerpt: 'Ringkasan rahasia yang tidak boleh bocor ke OG/SEO publik.',
        content: 'Konten draf belum rilis',
        authorName: 'Pemilik',
        tags: ['internal'],
        status: 'draft',
        publishedAt: '2026-11-28T07:00:00.000Z',
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-11-28T07:00:00.000Z',
      },
    ],
    products: [
      {
        id: 'prod_active',
        sku: 'PUB-1',
        name: 'Produk Aktif',
        category: 'Umum',
        priceIdr: 50000,
        stock: 10,
        summary: 'Tersedia untuk publik.',
        checkoutUrl: 'https://ayo-main.kopi.pw/#checkout',
        qrisNote: 'QRIS',
        status: 'active',
        featured: true,
        publishedAt: '2026-11-28T06:00:00.000Z',
      },
      {
        id: 'prod_hidden',
        sku: 'HID-1',
        name: 'Produk Belum Rilis',
        category: 'Umum',
        priceIdr: 99000,
        stock: 0,
        summary: 'Draft internal.',
        checkoutUrl: 'https://ayo-main.kopi.pw/#checkout',
        qrisNote: 'QRIS',
        status: 'archived',
        featured: false,
        publishedAt: '2026-11-28T07:00:00.000Z',
      },
    ],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_***SECRET99',
    collabShare: {
      enabled: true,
      publicAccess: 'none',
      shareToken: 'super_secret_collab_token_123456',
      collaborators: [
        {
          id: 'col_1',
          email: 'rekan-editor@vz.gay',
          displayName: 'Rekan Editor',
          role: 'editor',
          addedAt: '2026-11-28T05:00:00.000Z',
          addedBy: 'pemilik@vz.gay',
        },
        {
          id: 'col_2',
          email: 'rekan-viewer@vz.gay',
          displayName: 'Rekan Viewer',
          role: 'viewer',
          addedAt: '2026-11-28T05:00:00.000Z',
          addedBy: 'pemilik@vz.gay',
        },
      ],
      collabVersion: 2,
      updatedAt: '2026-11-28T06:00:00.000Z',
    },
    rssEnabled: true,
    monthlyViews: 0,
    createdAt: '2026-11-28T05:00:00.000Z',
    updatedAt: '2026-11-28T07:00:00.000Z',
    publishedAt: null,
  };

  // 1. Unauthenticated visitor on portal /preview/<draft-host> is DENIED (uniform 404)
  const anonPortalDraft = evaluatePreviewSiteAccess(draftSite, null, {
    isPublicSubdomainTraffic: false,
  });
  assert.equal(anonPortalDraft.allowed, false);
  assert.equal(anonPortalDraft.reason, 'draft_unauthorized');

  // 2. Different logged-in user (non-owner, non-collaborator) is DENIED on portal /preview/<draft-host>
  const strangerPortalDraft = evaluatePreviewSiteAccess(
    draftSite,
    { authenticated: true, email: 'penyusup@vz.gay' },
    { isPublicSubdomainTraffic: false }
  );
  assert.equal(strangerPortalDraft.allowed, false);
  assert.equal(strangerPortalDraft.reason, 'draft_unauthorized');

  // 3. Even verified owner is DENIED when visiting the public subdomain directly while site is draft
  const ownerSubdomainDraft = evaluatePreviewSiteAccess(
    draftSite,
    { authenticated: true, email: 'pemilik@vz.gay' },
    { isPublicSubdomainTraffic: true }
  );
  assert.equal(ownerSubdomainDraft.allowed, false);
  assert.equal(ownerSubdomainDraft.reason, 'draft_public_subdomain');

  // 4. Verified owner & invited collaborators ARE ALLOWED on portal /preview/<draft-host>
  const ownerPortalDraft = evaluatePreviewSiteAccess(
    draftSite,
    { authenticated: true, email: 'PEMILIK@VZ.GAY' },
    { isPublicSubdomainTraffic: false }
  );
  assert.equal(ownerPortalDraft.allowed, true);
  assert.equal(ownerPortalDraft.isDraftPreview, true);

  const collabViewerPortalDraft = evaluatePreviewSiteAccess(
    draftSite,
    { authenticated: true, email: 'rekan-viewer@vz.gay' },
    { isPublicSubdomainTraffic: false }
  );
  assert.equal(collabViewerPortalDraft.allowed, true);
  assert.equal(collabViewerPortalDraft.isDraftPreview, true);

  // 5. Role-based view vs edit distinction
  assert.equal(canActorViewSite(draftSite, { authenticated: true, email: 'rekan-viewer@vz.gay' }), true);
  assert.equal(canActorEditSite(draftSite, { authenticated: true, email: 'rekan-viewer@vz.gay' }), false);
  assert.equal(canActorEditSite(draftSite, { authenticated: true, email: 'rekan-editor@vz.gay' }), true);

  // 6. Soft-deleted site is always blocked even for owner on preview
  const deletedSite: SiteProject = {
    ...draftSite,
    status: 'published',
    deletedAt: '2026-11-28T07:05:00.000Z',
  };
  const deletedDecision = evaluatePreviewSiteAccess(
    deletedSite,
    { authenticated: true, email: 'pemilik@vz.gay' },
    { isPublicSubdomainTraffic: false }
  );
  assert.equal(deletedDecision.allowed, false);
  assert.equal(deletedDecision.reason, 'deleted');

  // 7. Published site is publicly viewable via both portal preview and live subdomain
  const publishedSite: SiteProject = { ...draftSite, status: 'published', publishedAt: '2026-11-28T07:00:00.000Z' };
  const anonPublished = evaluatePreviewSiteAccess(publishedSite, null, {
    isPublicSubdomainTraffic: true,
  });
  assert.equal(anonPublished.allowed, true);
  assert.equal(anonPublished.isDraftPreview, false);

  // 8. Public sanitization ALWAYS strips ownerEmail, webhookTokenPreview, collabShare, deletedBy, and strips draft posts/inactive products
  const sanitizedPublic = sanitizeSiteForPublicView(publishedSite, { allowDraftContent: false });
  assert.equal(sanitizedPublic.ownerEmail, '');
  assert.equal(sanitizedPublic.webhookTokenPreview, '');
  assert.equal(sanitizedPublic.collabShare, undefined);
  assert.equal(sanitizedPublic.deletedBy, undefined);
  assert.equal(sanitizedPublic.posts.length, 1);
  assert.equal(sanitizedPublic.posts[0].slug, 'artikel-terbit');
  assert.equal(sanitizedPublic.products.length, 1);
  assert.equal(sanitizedPublic.products[0].id, 'prod_active');

  // Authorized draft preview retains draft posts & inactive products while still redacting secrets
  const sanitizedDraftPreview = sanitizeSiteForPublicView(draftSite, { allowDraftContent: true });
  assert.equal(sanitizedDraftPreview.ownerEmail, '');
  assert.equal(sanitizedDraftPreview.webhookTokenPreview, '');
  assert.equal(sanitizedDraftPreview.collabShare, undefined);
  assert.equal(sanitizedDraftPreview.posts.length, 2);
  assert.equal(sanitizedDraftPreview.products.length, 2);

  // 9. SEO metadata builder does NOT leak draft post title/excerpt via ?post=<draft-slug> unless allowDraftPosts=true
  const publicDraftPostSeo = buildTenantSeoMetadata(publishedSite, {
    postSlug: 'draf-rahasia',
  });
  assert.equal(publicDraftPostSeo.ogType, 'website');
  assert.ok(!publicDraftPostSeo.title.includes('Judul Draf Rahasia Internal'));
  assert.ok(!publicDraftPostSeo.description.includes('tidak boleh bocor'));

  const allowedDraftPostSeo = buildTenantSeoMetadata(publishedSite, {
    postSlug: 'draf-rahasia',
    allowDraftPosts: true,
  });
  assert.equal(allowedDraftPostSeo.ogType, 'article');
  assert.ok(allowedDraftPostSeo.title.includes('Judul Draf Rahasia Internal'));

  // 10. findSiteByHostnameFromEdge defaults to includeDrafts: false (fail-closed)
  const kvMock = new Map<string, string>();
  kvMock.set(`site:${draftSite.hostname}`, JSON.stringify(draftSite));
  const mockKv: CloudflareKVLike = {
    async get(key: string, type?: 'text' | 'json') {
      const val = kvMock.get(key);
      if (val === undefined) return null;
      return type === 'json' ? JSON.parse(val) : val;
    },
    async put(key: string, value: string) {
      kvMock.set(key, value);
    },
    async delete(key: string) {
      kvMock.delete(key);
    },
  };
  setCloudflareBindingsOverrideForTests({ r2: null, kv: mockKv, db: null });
  try {
    const defaultLookup = await findSiteByHostnameFromEdge(draftSite.hostname);
    assert.equal(defaultLookup, null);

    const explicitDraftLookup = await findSiteByHostnameFromEdge(draftSite.hostname, {
      includeDrafts: true,
    });
    assert.equal(explicitDraftLookup?.id, draftSite.id);
  } finally {
    setCloudflareBindingsOverrideForTests(null);
    resetIsolateMemoryStoreForTests();
  }

  // 11. Changelog includes v0.7.6-dev
  assert.ok(CHANGELOG_ENTRIES.some((e) => e.version === 'v0.7.6-dev'));
});

test('v0.7.7-dev template gallery filterTemplatesCatalog & buildTemplatePreviewSite cover all 120 templates across 3 services', () => {
  for (const service of ['builder', 'business', 'blog'] as const) {
    const allForService = getTemplatesForService(service);
    assert.equal(allForService.length, 40, `Expected 40 templates for ${service}`);

    // Default filter returns all 40 templates without clipping
    const unfiltered = filterTemplatesCatalog(allForService);
    assert.equal(unfiltered.length, 40);

    // Filter by each styleFamily matches exact count
    for (const family of [
      'standard',
      'elementor',
      'nuxt',
      'php_classic',
      'editorial_docs',
      'brutalist_retro',
      'split',
    ] as const) {
      const byFamily = filterTemplatesCatalog(allForService, { styleFamily: family });
      assert.ok(byFamily.length >= 1, `Expected at least 1 template in ${service} for family ${family}`);
      assert.ok(
        byFamily.every((t) => (t.styleFamily ?? 'standard') === family),
        `All filtered templates in ${service} must belong to family ${family}`
      );
    }

    // Filter by category
    const categories = getTemplateCategoriesForService(service);
    assert.ok(categories.length >= 4);
    for (const category of categories) {
      const byCat = filterTemplatesCatalog(allForService, { category });
      assert.ok(byCat.length >= 1);
      assert.ok(byCat.every((t) => t.category === category));
    }

    // Search query matches template name, tagline, or layout style
    const sampleTpl = allForService[15];
    const byNameQuery = filterTemplatesCatalog(allForService, {
      query: sampleTpl.name.slice(0, 6).toUpperCase(),
    });
    assert.ok(byNameQuery.some((t) => t.id === sampleTpl.id));

    // Combined styleFamily + category + query filter
    const combined = filterTemplatesCatalog(allForService, {
      styleFamily: sampleTpl.styleFamily ?? 'standard',
      category: sampleTpl.category,
      query: sampleTpl.name.slice(0, 5),
    });
    assert.ok(combined.some((t) => t.id === sampleTpl.id));

    // Non-matching search returns empty array cleanly
    const noMatch = filterTemplatesCatalog(allForService, {
      query: '__tidak_ada_template_xyz_999__',
    });
    assert.equal(noMatch.length, 0);

    // Build interactive live preview site snapshot for sample template
    const previewSite = buildTemplatePreviewSite(sampleTpl, {
      siteName: `Demo ${sampleTpl.name}`,
      slug: 'pratinjau-demo',
    });
    assert.equal(previewSite.service, service);
    assert.equal(previewSite.templateId, sampleTpl.id);
    assert.equal(previewSite.name, `Demo ${sampleTpl.name}`);
    assert.equal(previewSite.analyticsConfig?.enabled, false);
    assert.ok(previewSite.blocks.length >= 2, `Preview site for ${sampleTpl.id} should have starter blocks`);

    if (service === 'builder') {
      assert.ok(previewSite.builderSettings);
      assert.equal(previewSite.businessSettings, undefined);
      assert.equal(previewSite.blogSettings, undefined);
    } else if (service === 'business') {
      assert.ok(previewSite.businessSettings);
      assert.equal(previewSite.builderSettings, undefined);
      assert.equal(previewSite.blogSettings, undefined);
      assert.ok(previewSite.products.length >= 3);
    } else {
      assert.ok(previewSite.blogSettings);
      assert.equal(previewSite.builderSettings, undefined);
      assert.equal(previewSite.businessSettings, undefined);
      assert.ok(previewSite.posts.length >= 3);
    }
  }

  assert.ok(CHANGELOG_ENTRIES.some((e) => e.version === 'v0.7.7-dev'));
});

test('v0.7.8-dev shortlink upstream headers forward Authorization, HTTPS Origin, Referer, X-VZ-Actor-Email, and X-VZ-Ecosystem-Key to links.vz.gay', () => {
  // 1. Authenticated SSO request from https://builder.vz.gay with Bearer token and ecosystem key
  const fullHeaders = buildVzLinksUpstreamHeaders({
    actorEmail: 'nabhanraflipratama.publik@gmail.com',
    incomingAuthHeader: 'Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.test',
    incomingOrigin: 'https://business.vz.gay',
    ecosystemApiKey: 'vzek_live_secret_123',
  });
  assert.equal(fullHeaders['Content-Type'], 'application/json');
  assert.equal(fullHeaders.Accept, 'application/json');
  assert.equal(fullHeaders.Origin, 'https://business.vz.gay');
  assert.equal(fullHeaders.Referer, 'https://builder.vz.gay/');
  assert.equal(fullHeaders['X-VZ-Actor-Email'], 'nabhanraflipratama.publik@gmail.com');
  assert.equal(fullHeaders.Authorization, 'Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.test');
  assert.equal(fullHeaders['X-VZ-Ecosystem-Key'], 'vzek_live_secret_123');

  // 2. Non-HTTPS or missing incoming origin falls back to https://builder.vz.gay and omits empty optional headers
  const fallbackHeaders = buildVzLinksUpstreamHeaders({
    actorEmail: 'Nabhan@VZ.GAY',
    incomingAuthHeader: '   ',
    incomingOrigin: 'http://localhost:3000',
    ecosystemApiKey: '',
  });
  assert.equal(fallbackHeaders.Origin, 'https://builder.vz.gay');
  assert.equal(fallbackHeaders.Referer, 'https://builder.vz.gay/');
  assert.equal(fallbackHeaders['X-VZ-Actor-Email'], 'nabhan@vz.gay');
  assert.equal('Authorization' in fallbackHeaders, false);
  assert.equal('X-VZ-Ecosystem-Key' in fallbackHeaders, false);

  assert.ok(CHANGELOG_ENTRIES.some((e) => e.version === 'v0.7.8-dev'));
});

test('v0.7.9-dev dedicated SEO & Open Graph config sanitizes canonical/OG URLs and reflects custom tags in site renderer metadata', () => {
  assert.equal(
    sanitizeCanonicalUrl('https://katalog.jajanan.online/promo?ref=home'),
    'https://katalog.jajanan.online/promo?ref=home'
  );
  assert.equal(sanitizeCanonicalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeCanonicalUrl('data:text/html,<script>evil()</script>'), null);
  assert.equal(sanitizeTwitterHandle('vzbuilder_id'), '@vzbuilder_id');
  assert.equal(sanitizeTwitterHandle('@vz_official'), '@vz_official');
  assert.equal(sanitizeTwitterHandle('!!!@@@'), undefined);
  assert.deepEqual(parseSeoKeywords('Kopi,  Biji Arabika, kopi,   Roastery '), [
    'Kopi',
    'Biji Arabika',
    'Roastery',
  ]);

  const sanitizedCfg = sanitizeSiteSeoConfig({
    canonicalUrl: 'https://brand.custom.id/beranda',
    keywords: 'kopi, espresso, kopi, roastery',
    noIndex: true,
    ogTitle: 'Kopi Nusantara — Edisi Spesial <2026>',
    ogDescription: 'Pesan biji kopi pilihan langsung dari petani.',
    ogImageUrl: 'https://cdn.example.com/og-kopi.webp',
    ogType: 'product',
    ogSiteName: 'Roastery Nusantara',
    twitterCard: 'summary_large_image',
    twitterHandle: 'roasterynusantara',
  });
  assert.ok(sanitizedCfg);
  assert.equal(sanitizedCfg.canonicalUrl, 'https://brand.custom.id/beranda');
  assert.equal(sanitizedCfg.ogType, 'product');
  assert.equal(sanitizedCfg.twitterHandle, '@roasterynusantara');
  assert.equal(sanitizedCfg.noIndex, true);

  // Unsafe javascript: canonical and ogImageUrl are stripped
  const unsafeCfg = sanitizeSiteSeoConfig({
    canonicalUrl: 'javascript:alert(1)',
    ogImageUrl: 'javascript:evil()',
  });
  assert.equal(unsafeCfg?.canonicalUrl, undefined);
  assert.equal(unsafeCfg?.ogImageUrl, undefined);

  const siteWithSeo: SiteProject = {
    id: 'site_seo_panel_1',
    name: 'Roastery Nusantara',
    service: 'business',
    accountMode: 'business',
    slug: 'roastery',
    rootDomain: 'jajanan.online',
    hostname: 'roastery.jajanan.online',
    status: 'published',
    ownerEmail: 'owner@vz.gay',
    seoTitle: 'Roastery Nusantara — Kopi Pilihan',
    seoDescription: 'Deskripsi meta utama untuk mesin pencari Google.',
    seoConfig: sanitizedCfg,
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'modern', borderRadius: 'medium' },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***1',
    rssEnabled: true,
    monthlyViews: 0,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    publishedAt: '2026-11-29T00:00:00.000Z',
  };

  const seo = buildTenantSeoMetadata(siteWithSeo);
  assert.equal(seo.title, 'Roastery Nusantara — Kopi Pilihan');
  assert.equal(seo.description, 'Deskripsi meta utama untuk mesin pencari Google.');
  assert.equal(seo.canonicalUrl, 'https://brand.custom.id/beranda');
  assert.equal(seo.ogTitle, 'Kopi Nusantara — Edisi Spesial <2026>');
  assert.equal(seo.ogDescription, 'Pesan biji kopi pilihan langsung dari petani.');
  assert.equal(seo.siteName, 'Roastery Nusantara');
  assert.equal(seo.ogType, 'product');
  assert.equal(seo.ogImage.url, 'https://cdn.example.com/og-kopi.webp');
  assert.equal(seo.twitterCard, 'summary_large_image');
  assert.equal(seo.twitterHandle, '@roasterynusantara');
  assert.equal(seo.noIndex, true);
  assert.deepEqual(seo.keywords, ['kopi', 'espresso', 'roastery']);

  const headHtml = renderSocialMetaHeadTags(seo);
  assert.ok(headHtml.includes('<link rel="canonical" href="https://brand.custom.id/beranda" />'));
  assert.ok(headHtml.includes('<meta name="robots" content="noindex, nofollow" />'));
  assert.ok(headHtml.includes('<meta name="keywords" content="kopi, espresso, roastery" />'));
  assert.ok(
    headHtml.includes('property="og:title" content="Kopi Nusantara — Edisi Spesial &lt;2026&gt;"')
  );
  assert.ok(headHtml.includes('property="og:type" content="product"'));
  assert.ok(headHtml.includes('name="twitter:site" content="@roasterynusantara"'));
});

test('v0.7.9-dev Audit Log engine detects Site Published, Post Created, Template Changed, SEO Updated and filters legacy + studio logs accurately', () => {
  const baseSite: SiteProject = {
    id: 'site_audit_track',
    name: 'Catatan Teknologi',
    service: 'blog',
    accountMode: 'personal',
    slug: 'catatan-tek',
    rootDomain: 'kaca.blog',
    hostname: 'catatan-tek.kaca.blog',
    status: 'draft',
    templateId: 'blog-minimal-journal',
    ownerEmail: 'nabhan@vz.gay',
    seoTitle: 'Catatan Teknologi',
    seoDescription: 'Blog teknologi ringkas',
    theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'editorial', borderRadius: 'medium' },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***9',
    rssEnabled: true,
    monthlyViews: 0,
    createdAt: '2026-11-29T01:00:00.000Z',
    updatedAt: '2026-11-29T01:00:00.000Z',
    publishedAt: null,
  };

  const mutatedSite: SiteProject = {
    ...baseSite,
    status: 'published',
    templateId: 'blog-newsletter-digest',
    seoTitle: 'Catatan Teknologi Indonesia — Terbaru',
    seoConfig: { canonicalUrl: 'https://catatan-tek.kaca.blog/' },
    posts: [
      {
        id: 'post_new_1',
        slug: 'rilis-mobile-studio',
        title: 'Rilis Mobile Studio',
        excerpt: 'Ringkasan rilis mobile',
        content: 'Isi lengkap artikel.',
        authorName: 'Nabhan',
        tags: ['rilis'],
        status: 'published',
        publishedAt: '2026-11-29T02:00:00.000Z',
        scheduledAt: null,
        source: 'manual',
        updatedAt: '2026-11-29T02:00:00.000Z',
      },
    ],
  };

  const events = detectSiteMutationAuditEvents(
    baseSite,
    mutatedSite,
    'nabhan@vz.gay',
    '2026-11-29T02:05:00.000Z'
  );

  const actionTypes = events.map((e) => e.actionType);
  assert.ok(actionTypes.includes('site_published'));
  assert.ok(actionTypes.includes('template_changed'));
  assert.ok(actionTypes.includes('post_created'));
  assert.ok(actionTypes.includes('seo_updated'));
  assert.equal(events.find((e) => e.actionType === 'site_published')?.actionLabel, 'Site Published');
  assert.equal(events.find((e) => e.actionType === 'post_created')?.actionLabel, 'Post Created');
  assert.equal(events.find((e) => e.actionType === 'template_changed')?.actionLabel, 'Template Changed');
  assert.equal(events.find((e) => e.actionType === 'seo_updated')?.actionLabel, 'SEO Updated');

  // Legacy cron/webhook logs normalize cleanly
  const legacyCronLog = {
    id: 'log_legacy_cron',
    jobId: 'job_1',
    siteId: 'site_audit_track',
    siteHostname: 'catatan-tek.kaca.blog',
    trigger: 'cron' as const,
    outcome: 'success' as const,
    message: 'Artikel terjadwal diterbitkan via Cloudflare Cron.',
    executedAt: '2026-11-28T10:00:00.000Z',
  };
  assert.equal(inferActionTypeFromLegacyLog(legacyCronLog), 'autopost_published');
  const normLegacy = normalizeAuditLogForDisplay(legacyCronLog, 'en');
  assert.equal(normLegacy.actionLabel, 'Auto-Post Published');
  assert.equal(normLegacy.category, 'automation');

  // Append & deduplicate
  const createdEntry = createSiteAuditLogEntry({
    siteId: baseSite.id,
    siteHostname: baseSite.hostname,
    siteName: baseSite.name,
    actionType: 'site_created',
    actorEmail: 'nabhan@vz.gay',
    message: 'Situs baru dibuat.',
    executedAt: '2026-11-29T01:00:00.000Z',
  });
  const combined = appendAuditLogs([legacyCronLog], [...events, createdEntry]);
  assert.equal(combined.length, events.length + 2);
  // Deduplication keeps count unchanged when appending same IDs
  const deduped = appendAuditLogs(combined, events);
  assert.equal(deduped.length, combined.length);

  // Filter normalized entries by category and query
  const normalizedAll = combined.map((entry) => normalizeAuditLogForDisplay(entry, 'en'));
  const seoOnly = filterAuditLogs(normalizedAll, { category: 'seo' });
  assert.equal(seoOnly.length, 1);
  assert.equal(seoOnly[0].actionType, 'seo_updated');

  const queryHit = filterAuditLogs(normalizedAll, { query: 'Rilis Mobile Studio' });
  assert.equal(queryHit.length, 1);
  assert.equal(queryHit[0].actionType, 'post_created');

  assert.ok(CHANGELOG_ENTRIES.some((e) => e.version === 'v0.7.9-dev'));
});

test('v0.8.0-dev Merchant Payment & Checkout Engine validates 6-channel matrix, 3 checkout flow modes, Tripay Coming Soon catalog, WhatsApp formatter, Store Invoice, and Frontend Client API configurator', () => {
  assert.ok(CHANGELOG_ENTRIES.some((e) => e.version === 'v0.8.0-dev'));
  assert.ok(TRIPAY_AUTOMATED_CHANNEL_CATALOG.length >= 10);
  assert.ok(EXTERNAL_PROVIDER_PRESETS.some((p) => p.id === 'tripay_direct'));

  // 1. WhatsApp & External URL Sanitization
  assert.equal(sanitizeWhatsappNumber('0812-3456-7890'), '6281234567890');
  assert.equal(sanitizeWhatsappNumber('+62 813 9988 7766'), '6281399887766');
  assert.equal(
    sanitizeExternalPaymentUrl('https://tripay.co.id/api-sandbox/transaction/create'),
    'https://tripay.co.id/api-sandbox/transaction/create'
  );
  assert.equal(sanitizeExternalPaymentUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalPaymentUrl('http://localhost:8080/pay'), '');
  assert.equal(sanitizeExternalPaymentUrl('https://127.0.0.1/pay'), '');
  assert.equal(sanitizeExternalPaymentUrl('https://192.168.1.1/pay'), '');

  // 2. QRIS SVG & Image Sanitization
  const defaultSvgUri = buildDefaultQrisSvgDataUri('Warung Kopi', 'ID1026008899123');
  assert.ok(defaultSvgUri.startsWith('data:image/svg+xml;utf8,'));
  assert.equal(sanitizeQrisImageUrl(defaultSvgUri), defaultSvgUri);
  assert.equal(
    sanitizeQrisImageUrl('data:image/svg+xml;utf8,<svg onload="alert(1)"></svg>'),
    ''
  );

  // 3. Default & Normalized 6-Channel Matrix + 3 Checkout Flow Modes
  const storeSite: SiteProject = {
    id: 'site_warung_1',
    name: 'Warung Kopi',
    service: 'business',
    accountMode: 'business',
    slug: 'warung-kopi',
    rootDomain: 'jajanan.online',
    hostname: 'warung-kopi.jajanan.online',
    status: 'published',
    ownerEmail: 'merchant@vz.gay',
    seoTitle: 'Warung Kopi',
    seoDescription: 'Kopi segar harian',
    theme: { accentHex: '#059669', surfaceMode: 'light', fontStyle: 'modern', borderRadius: 'medium' },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***1',
    rssEnabled: false,
    monthlyViews: 0,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
    publishedAt: '2026-11-30T00:00:00.000Z',
  };

  const defCfg = getDefaultSitePaymentConfig(storeSite);
  assert.equal(defCfg.checkoutFlowMode, 'modal_assisted');
  assert.equal(defCfg.channels.qris_static.enabled, true);
  assert.equal(defCfg.channels.bank_transfer.enabled, true);
  assert.equal(defCfg.channels.whatsapp_checkout.enabled, true);
  assert.equal(defCfg.channels.cod_pickup.enabled, true);
  assert.equal(defCfg.channels.external_link.enabled, false);
  assert.equal(defCfg.channels.vz_pay_tripay.waitlistJoined, true);

  const enabledDefault = getEnabledPaymentChannels(defCfg);
  assert.equal(enabledDefault.length, 4);

  // Enable external_link with frontend API config and switch to store_invoice_proof mode
  const customCfg = normalizeSitePaymentConfig(
    {
      ...defCfg,
      checkoutFlowMode: 'store_invoice_proof',
      channels: {
        ...defCfg.channels,
        external_link: {
          ...defCfg.channels.external_link,
          enabled: true,
          providerPreset: 'tripay_direct',
          checkoutUrl: 'https://tripay.co.id/checkout/T0001-INV',
          buttonLabel: 'Bayar via Tripay API',
          openInNewTab: true,
          apiConfig: {
            ...defCfg.channels.external_link.apiConfig,
            apiEnabled: true,
            provider: 'tripay',
            environment: 'sandbox',
            apiEndpointUrl: 'https://tripay.co.id/api-sandbox/transaction/create',
            merchantCode: 'T9988',
            paymentChannelCode: 'QRIS2',
          },
        },
      },
    },
    storeSite
  );

  assert.equal(customCfg.checkoutFlowMode, 'store_invoice_proof');
  const enabledAll5 = getEnabledPaymentChannels(customCfg);
  assert.equal(enabledAll5.length, 5);
  assert.ok(enabledAll5.some((c) => c.id === 'external_link' && c.shortBadge === 'API:TRIPAY'));

  // 4. Store Invoice & WhatsApp Order Summary Builder
  const invNum = generateStoreInvoiceNumber('INV-WARUNG', 'warung-kopi.jajanan.online');
  assert.ok(invNum.startsWith('INV-WARUNG-WARU-'));

  const waResult = buildWhatsappCheckoutUrl({
    config: customCfg,
    siteName: storeSite.name,
    siteHostname: storeSite.hostname,
    items: [{ name: 'Paket Perdana Warung Kopi', sku: 'ITEM-001', qty: 2, priceIdr: 75000 }],
    buyerName: 'Budi Santoso',
    buyerPhone: '081234567890',
    buyerAddress: 'Jl. Sudirman No. 1',
    selectedMethodLabel: 'QRIS Statis Toko',
    invoiceNumber: invNum,
    proofRef: 'Ref BCA 99281',
  });
  assert.ok(waResult.url.startsWith('https://wa.me/6281288990011?text='));
  assert.ok(waResult.messageText.includes('Paket Perdana Warung Kopi'));
  assert.ok(waResult.messageText.includes('Rp 150.000'));
  assert.ok(waResult.messageText.includes('Ref BCA 99281'));

  // 5. Frontend Client API Payload Builder
  const apiPayload = buildExternalApiCheckoutPayload({
    config: customCfg,
    siteHostname: storeSite.hostname,
    siteName: storeSite.name,
    invoiceNumber: invNum,
    items: [{ sku: 'ITEM-001', name: 'Paket Perdana Warung Kopi', priceIdr: 75000, qty: 2 }],
    buyerName: 'Budi Santoso',
    buyerPhone: '081234567890',
  });
  assert.equal(apiPayload.provider, 'tripay');
  assert.equal(apiPayload.bodyPayload.merchant_code, 'T9988');
  assert.equal(apiPayload.bodyPayload.method, 'QRIS2');
  assert.equal(apiPayload.bodyPayload.amount, 150000);

  // 6. Audit Log detects payment_updated mutation
  const paymentMutatedSite: SiteProject = {
    ...storeSite,
    paymentConfig: customCfg,
  };
  const auditEvents = detectSiteMutationAuditEvents(
    storeSite,
    paymentMutatedSite,
    'merchant@vz.gay'
  );
  assert.ok(auditEvents.some((e) => e.actionType === 'payment_updated'));
});

test('v0.9.0-dev Per-Site Opt-In Modular Add-ons Engine validates EMVCo Dynamic QRIS CRC-16, Down Payment DP, Multi-Gateway WA, Interactive Quiz Grading, WordPress WXR/Doc Importer, 5-Mode SHA-256 Backup/Restore, Theme Skin Export/Import, and Open REST API v1', () => {
  assert.ok(CHANGELOG_ENTRIES.some((e) => e.version === 'v0.9.0-dev'));

  // 1. EMVCo QRIS Dinamis CRC-16/CCITT-FALSE verification & Tag 54 injection
  assert.equal(computeCrc16Ccitt('123456789'), '29B1');
  const staticQris = buildStandardStaticQrisPayload('Warung Kopi', 'ID1026008899123', 'JAKARTA');
  assert.equal(verifyQrisCrc16(staticQris), true);
  assert.equal(verifyQrisCrc16(`${staticQris.slice(0, -4)}0000`), false);

  const dynamicQris = buildDynamicQrisPayload({
    staticPayload: staticQris,
    merchantName: 'Warung Kopi',
    nmid: 'ID1026008899123',
    amountIdr: 175000,
    feeType: 'fixed_idr',
    feeValue: 2500,
  });
  assert.equal(dynamicQris.isValidEmv, true);
  assert.equal(dynamicQris.amountInjected, 175000);
  assert.equal(dynamicQris.feeInjected, 2500);
  assert.ok(dynamicQris.payload.startsWith('000201010212'));
  assert.ok(dynamicQris.payload.includes('5406175000'));
  assert.equal(verifyQrisCrc16(dynamicQris.payload), true);

  // 2. Down Payment (DP) & Multi-Gateway WhatsApp Reminder
  const dpPct = calculateCheckoutDownPayment({
    totalIdr: 200000,
    downPaymentConfig: {
      enabled: true,
      mode: 'percentage',
      percentage: 50,
      fixedAmountIdr: 50000,
      minOrderIdr: 50000,
      label: 'DP 50%',
    },
    selectedPayScheme: 'dp',
  });
  assert.equal(dpPct.isDpApplied, true);
  assert.equal(dpPct.payableNowIdr, 100000);
  assert.equal(dpPct.remainingBalanceIdr, 100000);

  const dpFull = calculateCheckoutDownPayment({
    totalIdr: 200000,
    downPaymentConfig: {
      enabled: true,
      mode: 'percentage',
      percentage: 50,
      fixedAmountIdr: 50000,
      minOrderIdr: 50000,
      label: 'DP 50%',
    },
    selectedPayScheme: 'full',
  });
  assert.equal(dpFull.isDpApplied, false);
  assert.equal(dpFull.payableNowIdr, 200000);
  assert.equal(dpFull.remainingBalanceIdr, 0);

  assert.equal(WHATSAPP_GATEWAY_PRESETS.length, 4);
  const waMsg = buildWhatsappReminderMessage({
    siteName: 'Studio Lensa',
    siteHostname: 'lensa.jajanan.online',
    invoiceNumber: 'INV-001',
    buyerName: 'Alya',
    buyerPhone: '081234567890',
    payableNowIdr: dpPct.payableNowIdr,
    remainingBalanceIdr: dpPct.remainingBalanceIdr,
  });
  assert.ok(waMsg.messageText.includes('Halo Alya'));
  assert.ok(waMsg.messageText.includes('Rp 100.000'));
  assert.ok(waMsg.messageText.includes('Sisa pelunasan: Rp 100.000'));

  // 3. Interactive Quiz Grader
  const quizResult = gradeInteractiveQuiz(
    [
      {
        id: 'q1',
        title: 'Soal 1',
        description: '',
        options: ['A', 'B', 'C'],
        correctIndex: 1,
        explanation: 'B benar',
      },
      {
        id: 'q2',
        title: 'Soal 2',
        description: '',
        options: ['X', 'Y'],
        correctIndex: 0,
        explanation: 'X benar',
      },
    ],
    { q1: 1, q2: 1 }
  );
  assert.equal(quizResult.totalQuestions, 2);
  assert.equal(quizResult.correctCount, 1);
  assert.equal(quizResult.scorePercent, 50);

  // 4. WordPress WXR XML / JSON & Document Importer
  const sampleWxr = `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:wp="http://wordpress.org/export/1.2/">
      <channel>
        <item>
          <title><![CDATA[Panduan Migrasi WordPress ke Go-Blog]]></title>
          <wp:post_name>panduan-migrasi-wp</wp:post_name>
          <wp:post_type>post</wp:post_type>
          <wp:status>publish</wp:status>
          <category domain="post_tag"><![CDATA[WordPress]]></category>
          <content:encoded><![CDATA[<h2>Langkah Pertama</h2><p>Impor WXR XML berlangsung cepat.</p><script>alert(1)</script>]]></content:encoded>
        </item>
      </channel>
    </rss>`;
  const wpParsed = parseWordPressImport({
    rawContent: sampleWxr,
    existingPosts: [],
    authorName: 'Editor',
  });
  assert.equal(wpParsed.formatDetected, 'wxr_xml');
  assert.equal(wpParsed.importedCount, 1);
  assert.equal(wpParsed.posts[0].slug, 'panduan-migrasi-wp');
  assert.ok(!wpParsed.posts[0].content.includes('<script'));
  assert.ok(wpParsed.posts[0].content.includes('## Langkah Pertama'));

  const docParsedPost = parseMultiDocumentImport({
    filename: 'katalog-edisi.md',
    rawContent: '# Koleksi Musim Hujan\n\nDeskripsi koleksi baru yang hangat dan nyaman.',
    targetMode: 'blog_post',
    existingPosts: [],
    authorName: 'Editor',
  });
  assert.equal(docParsedPost.post?.title, 'Koleksi Musim Hujan');

  const docParsedBlock = parseMultiDocumentImport({
    filename: 'katalog-edisi.md',
    rawContent: '# Koleksi Musim Hujan\n\nDeskripsi koleksi baru yang hangat dan nyaman.',
    targetMode: 'richtext_block',
    existingPosts: [],
  });
  assert.equal(docParsedBlock.block?.type, 'richtext');

  // 5. 5-Mode Site Backup & Restore with Deterministic SHA-256 + Theme Skin Export/Import
  assert.equal(BACKUP_MODE_META.length, 5);
  const sampleSite: SiteProject = {
    id: 'site_optin_1',
    name: 'Kopi Nusantara',
    service: 'business',
    accountMode: 'business',
    slug: 'kopi-nusantara',
    rootDomain: 'jajanan.online',
    hostname: 'kopi-nusantara.jajanan.online',
    status: 'published',
    ownerEmail: 'owner@vz.gay',
    seoTitle: 'Kopi Nusantara',
    seoDescription: 'Biji kopi sangrai segar',
    theme: { accentHex: '#B45309', surfaceMode: 'dark', fontStyle: 'editorial', borderRadius: 'soft' },
    blocks: [
      {
        id: 'blk_1',
        type: 'flipbook',
        visible: true,
        heading: 'Lookbook Kopi',
        flipbookTransition: 'curl',
        flipbookSoundEffect: 'paper-crisp',
      },
    ],
    posts: wpParsed.posts,
    products: [
      {
        id: 'p1',
        sku: 'KOPI-01',
        name: 'Arabika Gayo',
        category: 'Single Origin',
        priceIdr: 95000,
        stock: 20,
        summary: 'Arabika Aceh Gayo',
        checkoutUrl: 'https://kopi-nusantara.jajanan.online/#checkout',
        qrisNote: 'QRIS',
        status: 'active',
        featured: true,
        publishedAt: '2026-11-30T00:00:00.000Z',
      },
    ],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***1',
    rssEnabled: true,
    monthlyViews: 100,
    createdAt: '2026-11-30T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
    publishedAt: '2026-11-30T00:00:00.000Z',
  };

  const fin = computeMerchantFinancialSummary(sampleSite);
  assert.equal(fin.activeProductsCount, 1);
  assert.equal(fin.activeCatalogValueIdr, 95000 * 20);

  const hashAbc = computeSha256HexSync('abc');
  assert.equal(
    hashAbc,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );

  const fullBundle = createSiteBackupBundle(sampleSite, 'full');
  assert.equal(fullBundle.sha256.length, 64);

  const tamperedJson = JSON.stringify({
    ...fullBundle,
    data: { ...fullBundle.data, seoTitle: 'Tampered Title' },
  });
  const tamperedRestore = verifyAndRestoreSiteBackup(sampleSite, tamperedJson);
  assert.equal(tamperedRestore.ok, false);

  const validRestore = verifyAndRestoreSiteBackup(
    { ...sampleSite, seoTitle: 'Judul Lama', blocks: [] },
    JSON.stringify(fullBundle)
  );
  assert.equal(validRestore.ok, true);
  assert.equal(validRestore.restoredSite?.seoTitle, 'Kopi Nusantara');
  assert.equal(validRestore.restoredSite?.blocks.length, 1);

  // Theme Skin Export & Import (JSON and XML)
  const skinXml = exportSiteThemeSkin(sampleSite, 'xml');
  assert.ok(skinXml.includes('<vzThemeSkin'));
  const importedFromXml = importSiteThemeSkin(
    {
      ...sampleSite,
      theme: { accentHex: '#2563EB', surfaceMode: 'light', fontStyle: 'modern', borderRadius: 'sharp' },
    },
    skinXml
  );
  assert.equal(importedFromXml.ok, true);
  assert.equal(importedFromXml.theme?.accentHex, '#B45309');
  assert.equal(importedFromXml.theme?.surfaceMode, 'dark');

  // 6. Per-Site Opt-In Public Widgets & Open REST API v1
  const tktNo = generateSupportTicketNumber('kopi-nusantara.jajanan.online');
  assert.ok(tktNo.includes('-KOPI-'));
  const apiKey = generateSiteRestApiKey('site_optin_1', 'kopi-nusantara.jajanan.online');
  assert.ok(apiKey.startsWith('vzk_live_'));

  const defaultAddons = getDefaultSiteAddonsConfig(sampleSite);
  assert.equal(defaultAddons.readerReviews.enabled, false);
  assert.equal(defaultAddons.supportTickets.enabled, false);
  assert.equal(defaultAddons.restApi.enabled, false);

  // Disabled REST API returns 403
  const disabledApiRes = buildSiteRestApiV1Response(sampleSite, 'site_profile', '');
  assert.equal(disabledApiRes.status, 403);

  // Enable REST API with X-API-Key requirement (allowPublicRead: false)
  const siteWithApi: SiteProject = {
    ...sampleSite,
    addonsConfig: normalizeSiteAddonsConfig(
      {
        ...defaultAddons,
        restApi: {
          ...defaultAddons.restApi,
          enabled: true,
          allowPublicRead: false,
          apiKey,
        },
      },
      sampleSite
    ),
  };

  const unauthRes = buildSiteRestApiV1Response(siteWithApi, 'products', 'wrong_key');
  assert.equal(unauthRes.status, 401);

  const authRes = buildSiteRestApiV1Response(siteWithApi, 'products', apiKey);
  assert.equal(authRes.status, 200);
  assert.equal((authRes.payload.count as number), 1);

  // Audit Log detects addons_updated mutation
  const addonAudit = detectSiteMutationAuditEvents(sampleSite, siteWithApi, 'owner@vz.gay');
  assert.ok(addonAudit.some((e) => e.actionType === 'addons_updated'));
});

test('v0.9.5-dev VZ Desk & Republik Jomokerto Per-Site Engine validates RGBA/CMYK Color Studio, 18 Built-in Fonts + Custom Font /fonts/ Media Asset Builder, 12-Language Hunspell Spell Check + .dic/.aff Parser, 5-Mode Case Transform, Auto-TOC, Academic Citations (APA/IEEE/MLA/Chicago + BibTeX), Member Card PNG Serial/QR, and CDN-Safe Community Image Guard', () => {
  assert.ok(CHANGELOG_ENTRIES.some((entry) => entry.version === 'v0.9.5-dev'));

  // 1. VZ Desk Color Studio: HEX <-> RGBA <-> CMYK conversions
  assert.equal(rgbaToHex(hexToRgba('2563eb')), '#2563EB');
  assert.equal(rgbaToHex(hexToRgba('#f0a')), '#FF00AA');
  const rgba = parseCssColorToRgba('rgba(37, 99, 235, 0.85)');
  assert.deepEqual(rgba, { r: 37, g: 99, b: 235, a: 0.85 });
  assert.equal(rgbaToHex({ ...rgba, a: 1 }), '#2563EB');
  assert.equal(rgbaToCss(rgba), 'rgba(37, 99, 235, 0.85)');

  const cmyk = rgbaToCmyk(rgba);
  assert.ok(cmyk.c > 70 && cmyk.m > 50 && cmyk.y === 0 && cmyk.k < 15);
  const roundTripRgba = cmykToRgba(cmyk, 1);
  assert.ok(Math.abs(roundTripRgba.r - 37) <= 2);
  assert.ok(Math.abs(roundTripRgba.g - 99) <= 2);
  assert.ok(Math.abs(roundTripRgba.b - 235) <= 2);

  // 2. 18 Built-in Fonts + Custom Font (.woff2/.ttf/.otf) Magic Bytes & Media Library /fonts/ Asset
  assert.equal(BUILTIN_SITE_FONTS.length, 18);
  assert.ok(resolveSiteFontStack('jakarta', []).includes('Plus Jakarta Sans'));
  assert.ok(resolveSiteFontStack('mono', []).includes('JetBrains Mono'));

  // WOFF2 magic bytes: "wOF2" (0x77 0x4F 0x46 0x32) + dummy payload
  const woff2Bytes = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0x00, 0x01, 0x00, 0x00, 0x10, 0x20, 0x30, 0x40]);
  const woff2Format = detectCustomFontFormat('NusantaraDisplay-Bold.woff2', woff2Bytes);
  assert.equal(woff2Format, 'woff2');

  const fontBuild = validateAndBuildCustomFontRecord({
    siteId: 'site_font_1',
    ownerEmail: 'merchant@vz.gay',
    fileName: 'NusantaraDisplay-Bold.woff2',
    sizeBytes: woff2Bytes.length,
    bytes: woff2Bytes,
    dataUrl: 'data:font/woff2;base64,d09GMg==',
    existingFonts: [],
  });
  assert.equal(fontBuild.ok, true);
  assert.equal(fontBuild.status, 'uploaded_new');
  assert.ok(fontBuild.fontRecord);
  assert.ok(fontBuild.mediaAsset);
  assert.equal(fontBuild.mediaAsset.assetKind, 'font');
  assert.equal(fontBuild.mediaAsset.folderPath, '/fonts');
  assert.equal(fontBuild.mediaAsset.mimeType, 'font/woff2');
  assert.ok(
    resolveSiteFontStack(fontBuild.fontRecord.id, [fontBuild.fontRecord]).includes(
      fontBuild.fontRecord.familyName
    )
  );

  // Duplicate SHA-256 font detection reuses identical hash record cleanly
  const dupFontBuild = validateAndBuildCustomFontRecord({
    siteId: 'site_font_1',
    ownerEmail: 'merchant@vz.gay',
    fileName: 'NusantaraDisplay-Copy.woff2',
    sizeBytes: woff2Bytes.length,
    bytes: woff2Bytes,
    dataUrl: 'data:font/woff2;base64,d09GMg==',
    existingFonts: [fontBuild.fontRecord],
  });
  assert.equal(dupFontBuild.ok, true);
  assert.equal(dupFontBuild.status, 'reused_identical_hash');

  // 3. Hunspell 12-Language Spell Checker + PFX/SFX Affix Morphology + .dic/.aff Upload + 5-Mode Case Transform
  assert.equal(SPELLCHECK_LANGUAGES.length, 12);
  const idCheck = runHunspellSpellCheck({
    text: 'Kami mempublikasikan katalog produk digital dengan teknolgi mutakhir.',
    lang: 'id',
    personalDictionary: [],
  });
  // 'mempublikasikan' is valid via me-/mem- + -kan affix stripping on 'publikasi'; 'teknolgi' is flagged with suggestion 'teknologi'
  assert.ok(idCheck.issues.some((iss) => iss.word === 'teknolgi'));
  const typoIssue = idCheck.issues.find((iss) => iss.word === 'teknolgi')!;
  assert.ok(typoIssue.suggestions.includes('teknologi'));

  // Adding 'teknolgi' to Personal Dictionary clears the issue
  const idCheckWithPersonal = runHunspellSpellCheck({
    text: 'Kami mempublikasikan katalog produk digital dengan teknolgi mutakhir.',
    lang: 'id',
    personalDictionary: ['teknolgi'],
  });
  assert.equal(idCheckWithPersonal.issues.some((iss) => iss.word === 'teknolgi'), false);

  // Custom .dic upload parser
  const parsedDic = parseHunspellDictionaryUpload(
    'istilah_komunitas.dic',
    '3\njomokerto/SM\nsumeru\nmabar/K\n'
  );
  assert.equal(parsedDic.ok, true);
  assert.ok(parsedDic.words.includes('jomokerto'));
  assert.ok(parsedDic.words.includes('sumeru'));
  assert.ok(parsedDic.words.includes('mabar'));

  // 5-Mode Case Transform
  assert.equal(transformTextCase('Halo Dunia Web', 'lowercase'), 'halo dunia web');
  assert.equal(transformTextCase('Halo Dunia Web', 'UPPERCASE'), 'HALO DUNIA WEB');
  assert.equal(transformTextCase('panduan lengkap toko online', 'title_case'), 'Panduan Lengkap Toko Online');
  assert.equal(transformTextCase('HALO DUNIA. APA KABAR?', 'sentence_case'), 'Halo dunia. Apa kabar?');
  assert.equal(transformTextCase('Vz DeSk', 'toggle_case'), 'vZ dEsK');

  // 4. Auto-TOC, Emoji & Technical Symbols, and Academic Citation Manager (APA, IEEE, MLA, Chicago + BibTeX)
  assert.equal(EMOJI_AND_TECHNICAL_SYMBOLS.length, 3);
  const mdSample = '# Pendahuluan\nParagraf pembuka.\n## Arsitektur Sistem\nDetail teknis \\cite{pratama2026edge}.\n### Evaluasi Performa';
  const toc = extractMarkdownAutoToc(mdSample);
  assert.equal(toc.length, 3);
  assert.equal(toc[0].level, 1);
  assert.equal(toc[1].text, 'Arsitektur Sistem');
  assert.deepEqual(extractCitedKeysFromContent(mdSample), ['pratama2026edge']);

  const bibParsed = parseBibtexOrRisInput(`
    @article{pratama2026edge,
      author = {Pratama, Nabhan Rafli},
      title = {Multi-Tenant Edge Computing Architecture on Cloudflare Workers},
      journal = {Journal of Web Systems},
      year = {2026},
      volume = {14},
      number = {2},
      pages = {101-118},
      doi = {10.1000/jws.2026.01}
    }
  `);
  assert.equal(bibParsed.length, 1);
  assert.equal(bibParsed[0].citeKey, 'pratama2026edge');
  assert.ok(formatAcademicCitation(bibParsed[0], 'apa', 1).includes('(2026)'));
  assert.ok(formatAcademicCitation(bibParsed[0], 'ieee', 1).startsWith('[1]'));
  assert.ok(formatAcademicCitation(bibParsed[0], 'mla', 1).includes('2026'));
  assert.ok(formatAcademicCitation(bibParsed[0], 'chicago', 1).includes('2026'));

  // 5. Republik Jomokerto: Member Card PNG Serial & QR Payload + CDN-Safe Image Guard
  assert.ok(DEFAULT_COMMUNITY_LOCATIONS.some((loc) => loc.name.includes('Sumeru')));
  const serial = generateMemberCardSerial('JMK-SUM', 1, 2026);
  assert.equal(serial, 'JMK-SUM-2026-0001');

  const qrPayload = buildMemberCardQrPayload({
    siteHostname: 'komunitas.orgz.top',
    memberHandle: '@raka',
    serial,
    socialLinks: {
      website: 'https://komunitas.orgz.top/@raka',
    },
  });
  assert.equal(qrPayload, 'https://komunitas.orgz.top/@raka');

  assert.equal(validateCdnSafeCommunityImageMime('image/webp', 'poster.webp').ok, true);
  assert.equal(validateCdnSafeCommunityImageMime('image/avif', 'foto.avif').ok, true);
  assert.equal(validateCdnSafeCommunityImageMime('video/mp4', 'klip.mp4').ok, false);
  assert.equal(validateCdnSafeCommunityImageMime('application/pdf', 'dokumen.pdf').ok, false);
});

test('v0.9.6-dev Site Ownership Transfer supports all 3 services (builder, business, blog), enforces owner/SSO/hostname guards, handles 2-step invite & direct handover, transfers media, rotates tokens, and strips private transfer data from public views', () => {
  assert.ok(CHANGELOG_ENTRIES.some((e) => e.version === 'v0.9.6-dev'));

  const makeSite = (
    service: 'builder' | 'business' | 'blog',
    hostname: string,
    rootDomain: 'orgz.top' | 'jajanan.online' | 'kaca.blog'
  ): SiteProject => ({
    id: `site_trf_${service}`,
    name: `Demo ${service}`,
    service,
    accountMode: service === 'business' ? 'business' : 'personal',
    slug: `demo-${service}`,
    rootDomain,
    hostname,
    status: 'published',
    ownerEmail: 'owner-lama@gmail.com',
    seoTitle: `Demo ${service}`,
    seoDescription: 'Test transfer ownership',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    collabShare: {
      shareEnabled: true,
      shareToken: 'vze_oldtoken_123456',
      publicAccessMode: 'view',
      collaborators: [
        {
          id: 'col_recipient',
          email: 'pemilik-baru@gmail.com',
          role: 'editor',
          invitedByEmail: 'owner-lama@gmail.com',
          invitedAt: '2026-11-29T00:00:00.000Z',
        },
      ],
      collabVersion: 2,
      updatedAt: '2026-11-29T00:00:00.000Z',
    },
    blocks: [],
    posts: [],
    products: [],
    webhookEnabled: true,
    webhookTokenPreview: 'vzb_live_***aaaa',
    rssEnabled: service === 'blog',
    monthlyViews: 42,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    publishedAt: '2026-11-29T00:00:00.000Z',
  });

  const builderSite = makeSite('builder', 'ruang-studio.orgz.top', 'orgz.top');
  const businessSite = makeSite('business', 'toko-kopi.jajanan.online', 'jajanan.online');
  const blogSite = makeSite('blog', 'jurnal-tech.kaca.blog', 'kaca.blog');

  // 1. Validation guards
  assert.equal(
    validateOwnershipTransferRequest({
      site: builderSite,
      targetEmail: 'pemilik-baru@gmail.com',
      confirmationHostname: builderSite.hostname,
      actorEmail: 'stranger@gmail.com',
    }).errorCode,
    'NOT_SITE_OWNER'
  );
  assert.equal(
    validateOwnershipTransferRequest({
      site: builderSite,
      targetEmail: 'alias@imy.li',
      confirmationHostname: builderSite.hostname,
      actorEmail: 'owner-lama@gmail.com',
    }).errorCode,
    'DISALLOWED_INTERNAL_MAIL_DOMAIN'
  );
  assert.equal(
    validateOwnershipTransferRequest({
      site: businessSite,
      targetEmail: 'owner-lama@gmail.com',
      confirmationHostname: businessSite.hostname,
      actorEmail: 'owner-lama@gmail.com',
    }).errorCode,
    'SAME_AS_CURRENT_OWNER'
  );
  assert.equal(
    validateOwnershipTransferRequest({
      site: blogSite,
      targetEmail: 'pemilik-baru@gmail.com',
      confirmationHostname: 'salah.kaca.blog',
      actorEmail: 'owner-lama@gmail.com',
    }).errorCode,
    'HOSTNAME_CONFIRMATION_MISMATCH'
  );
  assert.equal(
    validateOwnershipTransferRequest({
      site: { ...blogSite, deletedAt: '2026-11-30T00:00:00.000Z' },
      targetEmail: 'pemilik-baru@gmail.com',
      confirmationHostname: blogSite.hostname,
      actorEmail: 'owner-lama@gmail.com',
    }).errorCode,
    'SITE_DELETED'
  );

  // Valid for all 3 services
  for (const s of [builderSite, businessSite, blogSite]) {
    const check = validateOwnershipTransferRequest({
      site: s,
      targetEmail: '  PEMILIK-BARU@GMAIL.COM ',
      confirmationHostname: s.hostname,
      actorEmail: 'owner-lama@gmail.com',
    });
    assert.equal(check.valid, true);
    assert.equal(check.normalizedTargetEmail, 'pemilik-baru@gmail.com');
  }

  // 2. Two-Step Pending Invitation + Incoming Listing + Public Sanitization + Completion with Media Transfer
  const { pending, nextState } = createPendingOwnershipTransfer({
    site: businessSite,
    toEmail: 'pemilik-baru@gmail.com',
    initiatedByEmail: 'owner-lama@gmail.com',
    mode: 'invite_accept',
    retainPreviousOwnerAsEditor: true,
    transferSiteMedia: true,
    rotateSecurityTokens: true,
    note: 'Serah terima toko <script>alert(1)</script>',
    token: 'vzt_secure_test_token_123456',
    nowIso: '2026-11-30T01:00:00.000Z',
  });
  const pendingBusinessSite: SiteProject = {
    ...businessSite,
    ownershipTransfer: nextState,
  };

  // Incoming transfer discovery for recipient
  const incomingForRecipient = listIncomingSiteTransfersForActor(
    [builderSite, pendingBusinessSite, blogSite],
    'pemilik-baru@gmail.com',
    { nowMs: Date.parse('2026-11-30T02:00:00.000Z') }
  );
  assert.equal(incomingForRecipient.length, 1);
  assert.equal(incomingForRecipient[0].siteId, businessSite.id);
  assert.equal(incomingForRecipient[0].service, 'business');

  // Stranger sees 0 incoming transfers
  assert.equal(
    listIncomingSiteTransfersForActor(
      [builderSite, pendingBusinessSite, blogSite],
      'other@gmail.com',
      { nowMs: Date.parse('2026-11-30T02:00:00.000Z') }
    ).length,
    0
  );

  // Public sanitization MUST strip ownershipTransfer completely
  const publicView = sanitizeSiteForPublicView(pendingBusinessSite);
  assert.equal(publicView.ownershipTransfer, undefined);
  assert.equal(publicView.ownerEmail, '');

  // Brevo email escapes HTML in note & fields
  const mailPayload = buildOwnershipTransferEmailPayload({
    site: pendingBusinessSite,
    transfer: pending,
    completed: false,
    portalOrigin: 'https://business.vz.gay',
  });
  assert.equal(mailPayload.to[0].email, 'pemilik-baru@gmail.com');
  assert.ok(!mailPayload.htmlContent.includes('<script>'));
  assert.ok(mailPayload.htmlContent.includes('&lt;script&gt;'));

  // Complete transfer & verify ownerEmail, collaborator retention, token rotation, media handover, and history
  const sampleMedia: SiteMediaAsset[] = [
    {
      id: 'med_shop_1',
      siteId: businessSite.id,
      filename: 'banner.webp',
      url: '/api/media/med_shop_1',
      mimeType: 'image/webp',
      originalMimeType: 'image/png',
      originalBytes: 10000,
      compressedBytes: 4000,
      width: 800,
      height: 600,
      preset: 'standard',
      ownerEmail: 'owner-lama@gmail.com',
      createdAt: '2026-11-29T00:00:00.000Z',
    },
    {
      id: 'med_other_site',
      siteId: blogSite.id,
      filename: 'cover.webp',
      url: '/api/media/med_other_site',
      mimeType: 'image/webp',
      originalMimeType: 'image/png',
      originalBytes: 8000,
      compressedBytes: 3000,
      width: 800,
      height: 600,
      preset: 'standard',
      ownerEmail: 'owner-lama@gmail.com',
      createdAt: '2026-11-29T00:00:00.000Z',
    },
  ];

  const completed = executeOwnershipTransferCompletion({
    site: pendingBusinessSite,
    transfer: pending,
    actorEmail: 'pemilik-baru@gmail.com',
    mediaList: sampleMedia,
    newWebhookSuffix: '9f8e',
    nowIso: '2026-11-30T03:00:00.000Z',
  });

  assert.equal(completed.updatedSite.ownerEmail, 'pemilik-baru@gmail.com');
  assert.equal(completed.updatedSite.ownershipTransfer?.pending, null);
  assert.equal(completed.updatedSite.ownershipTransfer?.history.length, 1);
  assert.equal(completed.updatedSite.ownershipTransfer?.history[0].status, 'completed');
  assert.equal(completed.updatedSite.ownershipTransfer?.history[0].transferredMediaCount, 1);
  // New owner removed from collaborators, old owner retained as editor
  assert.equal(
    completed.updatedSite.collabShare?.collaborators.some((c) => c.email === 'pemilik-baru@gmail.com'),
    false
  );
  assert.equal(
    completed.updatedSite.collabShare?.collaborators.some(
      (c) => c.email === 'owner-lama@gmail.com' && c.role === 'editor'
    ),
    true
  );
  // Security tokens rotated
  assert.notEqual(completed.updatedSite.collabShare?.shareToken, 'vze_oldtoken_123456');
  assert.equal(completed.updatedSite.webhookTokenPreview, 'vzb_live_***9f8e');
  // Only media belonging to businessSite transferred
  assert.deepEqual(completed.transferredMediaIds, ['med_shop_1']);
  assert.equal(completed.updatedMedia[0].ownerEmail, 'pemilik-baru@gmail.com');
  assert.equal(completed.updatedMedia[1].ownerEmail, 'owner-lama@gmail.com');

  // 3. Cancellation & Expiration transitions
  const blogPending = createPendingOwnershipTransfer({
    site: blogSite,
    toEmail: 'penulis-baru@gmail.com',
    initiatedByEmail: 'owner-lama@gmail.com',
    mode: 'invite_accept',
    retainPreviousOwnerAsEditor: false,
    transferSiteMedia: false,
    rotateSecurityTokens: false,
    token: 'vzt_blog_tok',
    nowIso: '2026-11-30T01:00:00.000Z',
  });
  const blogWithPending: SiteProject = { ...blogSite, ownershipTransfer: blogPending.nextState };
  // Expired after 8 days
  const expiredState = getEffectiveOwnershipTransferState(
    blogWithPending,
    Date.parse('2026-12-09T00:00:00.000Z')
  );
  assert.equal(expiredState.pending, null);
  assert.equal(expiredState.history[0].status, 'expired');

  // Cancelled before expiry
  const cancelled = resolvePendingOwnershipTransferRejection({
    site: blogWithPending,
    outcome: 'cancelled',
    actorEmail: 'owner-lama@gmail.com',
    nowIso: '2026-11-30T04:00:00.000Z',
  });
  assert.equal(cancelled.updatedSite.ownershipTransfer?.pending, null);
  assert.equal(cancelled.historyEntry?.status, 'cancelled');
});

test('Subdomain Checker Resilience: fast-path guard runs synchronously before D1/KV, client retries transient HTML 5xx once, and surfaces exact HTTP status diagnostics', async () => {
  // 1. Fast-path synchronous guard rejects reserved/invalid/mismatched slugs with 0 D1/KV/network calls
  const reservedTest = evaluateSubdomainFastPathGuard({
    slug: 'test',
    rootDomain: 'kaca.blog',
  });
  assert.ok(reservedTest);
  assert.equal(reservedTest.status, 'reserved');
  assert.equal(reservedTest.reasonCode, 'RESERVED_SYSTEM');
  assert.equal(reservedTest.dns.checked, false);
  assert.equal(reservedTest.http.checked, false);

  const underscoreGuard = evaluateSubdomainFastPathGuard({
    slug: '_dmarc',
    rootDomain: 'orgz.top',
  });
  assert.ok(underscoreGuard);
  assert.equal(underscoreGuard.status, 'reserved');
  assert.equal(underscoreGuard.reservedMatchRule, 'underscore_service');

  const shortInvalid = evaluateSubdomainFastPathGuard({
    slug: 'ab',
    rootDomain: 'kaca.blog',
  });
  assert.ok(shortInvalid);
  assert.equal(shortInvalid.status, 'invalid');
  assert.equal(shortInvalid.reasonCode, 'INVALID_SLUG');

  const wrongService = evaluateSubdomainFastPathGuard({
    slug: 'karya-baru',
    rootDomain: 'orgz.top',
    service: 'blog',
    accountMode: 'personal',
  });
  assert.ok(wrongService);
  assert.equal(wrongService.status, 'invalid');
  assert.equal(wrongService.reasonCode, 'DOMAIN_NOT_ALLOWED');

  // Valid, non-reserved slug passes fast-path guard (returns null -> proceeds to D1/KV + DNS/HTTP)
  const validPass = evaluateSubdomainFastPathGuard({
    slug: 'pmiiadhumergrrgfff',
    rootDomain: 'orgz.top',
    service: 'builder',
    accountMode: 'personal',
  });
  assert.equal(validPass, null);

  // 2. Transient HTTP status classification
  assert.equal(isTransientSubdomainHttpStatus(500), true);
  assert.equal(isTransientSubdomainHttpStatus(502), true);
  assert.equal(isTransientSubdomainHttpStatus(503), true);
  assert.equal(isTransientSubdomainHttpStatus(524), true);
  assert.equal(isTransientSubdomainHttpStatus(400), false);
  assert.equal(isTransientSubdomainHttpStatus(404), false);

  // 3. Client auto-retries once when Cloudflare returns an HTML 502 page on attempt 1 and JSON on attempt 2
  let attempts = 0;
  const flakyFetch = (async () => {
    attempts += 1;
    if (attempts === 1) {
      return new Response('<!DOCTYPE html><html><body>502 Bad Gateway</body></html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      });
    }
    return new Response(
      JSON.stringify({
        hostname: 'kopi-baru.kaca.blog',
        normalizedSlug: 'kopi-baru',
        rootDomain: 'kaca.blog',
        status: 'available',
        canProceed: true,
        reasonCode: 'AVAILABLE',
        message: 'Subdomain tersedia.',
        internalTaken: false,
        wildcardDetected: true,
        dns: { checked: true, ok: true, timedOut: false, hasRecords: true, aRecords: [], aaaaRecords: [], cnameRecords: [], matchesWildcardBaseline: true, latencyMs: 12 },
        http: { checked: true, ok: true, timedOut: false, statusCode: 404, hasContent: true, bodyBytes: 0, matchesWildcardBaseline: true, isVzUnclaimedPage: true, latencyMs: 40 },
        suggestions: [],
        checkedAt: '2026-11-30T12:00:00.000Z',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as unknown as typeof fetch;

  const recovered = await fetchSubdomainAvailabilityWithRetry({
    query: new URLSearchParams({ slug: 'kopi-baru', rootDomain: 'kaca.blog' }),
    lang: 'id',
    fetchImpl: flakyFetch,
    retryDelayMs: 0,
  });
  assert.equal(attempts, 2);
  assert.equal(recovered.ok, true);
  if (recovered.ok) {
    assert.equal(recovered.retried, true);
    assert.equal(recovered.data.status, 'available');
  }

  // 4. Persistent 503 HTML error surfaces exact HTTP 503 + diagnostic reason after 1x auto-retry (never dumps raw HTML)
  let failAttempts = 0;
  const persistent503Fetch = (async () => {
    failAttempts += 1;
    return new Response('<!DOCTYPE html><html><title>Error 1102</title></html>', {
      status: 503,
      headers: { 'Content-Type': 'text/html' },
    });
  }) as unknown as typeof fetch;

  const failed503 = await fetchSubdomainAvailabilityWithRetry({
    query: new URLSearchParams({ slug: 'cek-gagal', rootDomain: 'orgz.top' }),
    lang: 'id',
    fetchImpl: persistent503Fetch,
    retryDelayMs: 0,
  });
  assert.equal(failAttempts, 2);
  assert.equal(failed503.ok, false);
  if (!failed503.ok) {
    assert.equal(failed503.statusCode, 503);
    assert.equal(failed503.retried, true);
    assert.equal(failed503.errorCode, 'HTTP_503');
    assert.ok(!failed503.technicalReason.includes('<html'));
    assert.ok(failed503.errorMessage.includes('HTTP 503'));
  }

  // 5. Non-transient 400 JSON error does NOT retry and preserves server message + HTTP 400
  let badReqAttempts = 0;
  const badReqFetch = (async () => {
    badReqAttempts += 1;
    return new Response(
      JSON.stringify({
        error: 'rootDomain tidak valid.',
        code: 'INVALID_ROOT_DOMAIN',
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }) as unknown as typeof fetch;

  const failed400 = await fetchSubdomainAvailabilityWithRetry({
    query: new URLSearchParams({ slug: 'test', rootDomain: 'invalid.com' }),
    lang: 'id',
    fetchImpl: badReqFetch,
    retryDelayMs: 0,
  });
  assert.equal(badReqAttempts, 1);
  assert.equal(failed400.ok, false);
  if (!failed400.ok) {
    assert.equal(failed400.statusCode, 400);
    assert.equal(failed400.retried, false);
    assert.equal(failed400.errorCode, 'INVALID_ROOT_DOMAIN');
    assert.equal(failed400.errorMessage, 'rootDomain tidak valid.');
  }
});

test('Rule-aware subdomain suggestion suppression hides suggestions for abuse/impersonation/DNS/vz-*/numeric rules while preserving safe fallbacks', () => {
  const expectedSuppressedRules = [
    'judol_illegal_content',
    'brand_impersonation',
    'ecosystem_project_impersonation',
    'phishing_lure',
    'nested_subdomain',
    'underscore_service',
    'punycode',
    'vz_brand_prefix',
    'numeric_only',
  ];
  for (const ruleId of expectedSuppressedRules) {
    assert.equal(NO_SUGGESTION_RULE_IDS.has(ruleId), true, `Expected ${ruleId} in NO_SUGGESTION_RULE_IDS`);
    assert.equal(shouldSuppressSubdomainSuggestions(ruleId), true);
  }
  assert.equal(shouldSuppressSubdomainSuggestions('global_reserved'), false);
  assert.equal(shouldSuppressSubdomainSuggestions('domain_reserved'), false);

  const suppressedCases: Array<{
    slug: string;
    rootDomain: 'kaca.blog' | 'orgz.top' | 'jajanan.online' | 'kopi.pw';
    expectedRuleId: string;
  }> = [
    { slug: 'slotgacor', rootDomain: 'kaca.blog', expectedRuleId: 'judol_illegal_content' },
    { slug: 'porn', rootDomain: 'orgz.top', expectedRuleId: 'judol_illegal_content' },
    { slug: 'bca', rootDomain: 'jajanan.online', expectedRuleId: 'brand_impersonation' },
    { slug: 'bca-promo', rootDomain: 'orgz.top', expectedRuleId: 'brand_impersonation' },
    { slug: 'wisatamasalalu', rootDomain: 'orgz.top', expectedRuleId: 'ecosystem_project_impersonation' },
    { slug: 'wisatamasalalu-official', rootDomain: 'kopi.pw', expectedRuleId: 'ecosystem_project_impersonation' },
    { slug: 'cekbansos', rootDomain: 'kaca.blog', expectedRuleId: 'phishing_lure' },
    { slug: 'a.b', rootDomain: 'kaca.blog', expectedRuleId: 'nested_subdomain' },
    { slug: '_dmarc', rootDomain: 'kaca.blog', expectedRuleId: 'underscore_service' },
    { slug: 'xn--p1ai', rootDomain: 'kopi.pw', expectedRuleId: 'punycode' },
    { slug: 'vz-builder', rootDomain: 'orgz.top', expectedRuleId: 'vz_brand_prefix' },
    { slug: 'vz-official', rootDomain: 'kaca.blog', expectedRuleId: 'vz_brand_prefix' },
    { slug: '123456', rootDomain: 'jajanan.online', expectedRuleId: 'numeric_only' },
  ];

  for (const item of suppressedCases) {
    const guard = checkReservedSubdomainGuard(item.slug, item.rootDomain);
    assert.equal(guard.reserved, true, `${item.slug} should be reserved`);
    assert.equal(guard.ruleId, item.expectedRuleId, `${item.slug} should match ${item.expectedRuleId}`);

    const directSuggestions = buildSubdomainSuggestions(item.slug, item.rootDomain);
    assert.deepEqual(directSuggestions, [], `${item.slug} direct suggestions must be empty`);

    const fastPath = evaluateSubdomainFastPathGuard({
      slug: item.slug,
      rootDomain: item.rootDomain,
    });
    assert.ok(fastPath, `${item.slug} should be caught by fast-path guard`);
    assert.equal(fastPath?.status, 'reserved');
    assert.equal(fastPath?.reservedMatchRule, item.expectedRuleId);
    assert.deepEqual(fastPath?.suggestions, [], `${item.slug} fast-path suggestions must be empty`);
  }

  // General reserved slugs (domain_reserved / global_reserved non-abuse) still return safe generic fallbacks
  const demoFastPath = evaluateSubdomainFastPathGuard({
    slug: 'demo',
    rootDomain: 'jajanan.online',
  });
  assert.ok(demoFastPath);
  assert.equal(demoFastPath?.reservedMatchRule, 'domain_reserved');
  assert.deepEqual(demoFastPath?.suggestions, ['situs-id', 'situs-web', 'situs-hub']);

  const adminFastPath = evaluateSubdomainFastPathGuard({
    slug: 'admin',
    rootDomain: 'kaca.blog',
  });
  assert.ok(adminFastPath);
  assert.equal(adminFastPath?.reservedMatchRule, 'global_reserved');
  assert.deepEqual(adminFastPath?.suggestions, ['situs-id', 'situs-web', 'situs-hub']);

  // Normal slug already taken still generates slug-based suggestions
  const takenSuggestions = buildSubdomainSuggestions(
    'kopi-nusantara',
    'jajanan.online',
    ['kopi-nusantara.jajanan.online']
  );
  assert.deepEqual(takenSuggestions, [
    'kopi-nusantara-id',
    'kopi-nusantara-web',
    'kopi-nusantara-hub',
  ]);
});

test('Anti-Impersonation Guard blocks Indonesian ministries, state institutions (DPR/KPU/Bawaslu), and national public figures with ZERO suggestions', () => {
  const blockedGovCases = [
    'dpr',
    'dpr-ri',
    'mpr',
    'kpu',
    'bawaslu',
    'kpk',
    'kemnaker',
    'kemkes',
    'kemenkeu',
    'kemendikbud',
    'bmkg',
    'bpom',
  ];
  for (const slug of blockedGovCases) {
    const guard = checkReservedSubdomainGuard(slug, 'kaca.blog');
    assert.equal(guard.reserved, true, `${slug} must be blocked`);
    assert.equal(
      shouldSuppressSubdomainSuggestions(guard.ruleId),
      true,
      `${slug} (${guard.ruleId}) must suppress alternative suggestions`
    );
    const fastPath = evaluateSubdomainFastPathGuard({ slug, rootDomain: 'kaca.blog' });
    assert.ok(fastPath);
    assert.equal(fastPath?.status, 'reserved');
    assert.deepEqual(fastPath?.suggestions, [], `${slug} must return ZERO suggestions`);
  }

  const blockedFigureCases = [
    'prabowo',
    'prabowo-official',
    'jokowi',
    'megawati',
    'soekarno',
    'habibie',
    'gibran',
    'anies',
    'ganjar',
  ];
  for (const slug of blockedFigureCases) {
    const guard = checkReservedSubdomainGuard(slug, 'kaca.blog');
    assert.equal(guard.reserved, true, `${slug} must be blocked`);
    assert.equal(guard.ruleId, 'public_figure_impersonation');
    assert.equal(shouldSuppressSubdomainSuggestions(guard.ruleId), true);
    const fastPath = evaluateSubdomainFastPathGuard({ slug, rootDomain: 'kaca.blog' });
    assert.ok(fastPath);
    assert.deepEqual(fastPath?.suggestions, [], `${slug} must return ZERO suggestions`);
  }
});

test('Template Catalog 5-step pagination and See All handle 40 templates per service cleanly', () => {
  const bizAll = getTemplatesForService('business');
  assert.equal(bizAll.length, 40);

  const page1 = paginateTemplatesCatalog(bizAll, { page: 1, pageSize: 5, showAll: false });
  assert.equal(page1.items.length, 5);
  assert.equal(page1.totalItems, 40);
  assert.equal(page1.totalPages, 8);
  assert.equal(page1.hasPrevPage, false);
  assert.equal(page1.hasNextPage, true);

  const page2 = paginateTemplatesCatalog(bizAll, { page: 2, pageSize: 5, showAll: false });
  assert.equal(page2.items.length, 5);
  assert.notEqual(page2.items[0].id, page1.items[0].id);
  assert.equal(page2.hasPrevPage, true);

  const page15 = paginateTemplatesCatalog(bizAll, { page: 1, pageSize: 15, showAll: false });
  assert.equal(page15.items.length, 15);
  assert.equal(page15.totalPages, 3);

  const seeAll = paginateTemplatesCatalog(bizAll, { page: 1, pageSize: 5, showAll: true });
  assert.equal(seeAll.items.length, 40);
  assert.equal(seeAll.totalPages, 1);
  assert.equal(seeAll.hasNextPage, false);
});

test('Code Studio Virtual File Tree: 2-way Block<->Code sync, 3-way explicit mode switch, sparse overrides, and Find & Replace', () => {
  const site: SiteProject = {
    id: 'site_vfs_test',
    name: 'Studio Kreatif Nusantara',
    service: 'builder',
    accountMode: 'personal',
    slug: 'studio-kreatif',
    rootDomain: 'orgz.top',
    hostname: 'studio-kreatif.orgz.top',
    status: 'draft',
    ownerEmail: 'dev@vz.gay',
    seoTitle: 'Studio Kreatif',
    seoDescription: 'Portofolio kreatif.',
    theme: {
      accentHex: '#2563EB',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    blocks: [
      {
        id: 'blk_hero_1',
        type: 'hero',
        visible: true,
        eyebrow: 'STUDIO',
        heading: 'Bangun Situs Modern',
        subheading: 'Cepat, ringan, dan terstruktur.',
        ctaLabel: 'Mulai',
        ctaHref: '#start',
      },
      {
        id: 'blk_cta_2',
        type: 'cta',
        visible: true,
        heading: 'Siap Kolaborasi?',
        subheading: 'Hubungi tim kami sekarang.',
      },
    ],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***vfs',
    rssEnabled: false,
    monthlyViews: 0,
    createdAt: '2026-11-29T00:00:00.000Z',
    updatedAt: '2026-11-29T00:00:00.000Z',
    publishedAt: null,
  };

  // 1. Virtual File Tree generates deterministic explorer files including .jsonl.txt manifest & per-block files
  const vfs = buildSiteVirtualFileTree(site);
  assert.ok(vfs.files.some((f) => f.path === 'src/pages/index.html'));
  assert.ok(vfs.files.some((f) => f.path === 'src/styles/theme.css'));
  assert.ok(vfs.files.some((f) => f.path === 'src/scripts/main.js'));
  assert.ok(vfs.files.some((f) => f.path === 'config/site.manifest.jsonl.txt'));
  const heroFile = vfs.files.find((f) => f.blockId === 'blk_hero_1');
  assert.ok(heroFile, 'Block file should appear in Explorer tree');

  // 2. Editing a block file syncs bidirectionally back into site.blocks without wiping other blocks!
  const editedHeroHtml = heroFile!.content.replace('Bangun Situs Modern', 'Bangun Produk Hebat');
  const afterBlockEdit = applyVirtualFileEditToSite(site, heroFile!.path, editedHeroHtml);
  assert.equal(afterBlockEdit.blocks.length, 2);
  assert.equal(afterBlockEdit.blocks[0].heading, 'Bangun Produk Hebat');
  assert.equal(afterBlockEdit.blocks[1].heading, 'Siap Kolaborasi?');

  // 3. Switching to Hybrid mode & adding custom HTML preserves existing visual blocks (fixes Block -> Code -> Block overwrite!)
  const hybridSite = switchSiteCodeEditMode(afterBlockEdit, 'hybrid_tree');
  assert.equal(hybridSite.customCode?.editMode, 'hybrid_tree');
  assert.equal(hybridSite.customCode?.fullPageMode, false);
  assert.equal(hybridSite.blocks.length, 2);

  // 4. Adding a custom override file stores only sparse delta bytes
  const withCustomFile = applyVirtualFileEditToSite(
    hybridSite,
    'src/components/promo-banner.html',
    '<div class="promo">Diskon 25%</div>'
  );
  assert.equal(
    withCustomFile.customCode?.fileOverrides?.['src/components/promo-banner.html'],
    '<div class="promo">Diskon 25%</div>'
  );
  const vfsWithCustom = buildSiteVirtualFileTree(withCustomFile);
  assert.ok(vfsWithCustom.incrementalOverrideBytes < vfsWithCustom.masterBytes);

  // 5. Deleting custom override cleans up sparse override cleanly
  const afterDelete = deleteVirtualCustomFile(withCustomFile, 'src/components/promo-banner.html');
  assert.equal(afterDelete.customCode?.fileOverrides?.['src/components/promo-banner.html'], undefined);

  // 6. Explicit switch to Pure Code DIY clears template attachment and activates fullPageMode
  const pureCodeSite = switchSiteCodeEditMode(afterBlockEdit, 'pure_code');
  assert.equal(pureCodeSite.customCode?.editMode, 'pure_code');
  assert.equal(pureCodeSite.customCode?.fullPageMode, true);
  assert.equal(pureCodeSite.creationMode, 'scratch_code');

  // 7. Find & Replace across single file and entire Virtual File Tree
  const matches = findMatchesInText('Halo Dunia, halo dunia!', 'dunia', {
    caseSensitive: false,
    wholeWord: true,
    useRegex: false,
  });
  assert.equal(matches.length, 2);

  const replaced = replaceInText('Halo Dunia, halo dunia!', 'dunia', 'Nusantara', {
    caseSensitive: false,
    wholeWord: true,
    useRegex: false,
    replaceAll: true,
  });
  assert.equal(replaced.replacedCount, 2);
  assert.equal(replaced.nextContent, 'Halo Nusantara, halo Nusantara!');

  const treeHits = findMatchesAcrossVirtualFiles(vfsWithCustom.files, 'Diskon 25%', {
    caseSensitive: true,
    wholeWord: false,
    useRegex: false,
  });
  assert.equal(treeHits.length, 1);
  assert.equal(treeHits[0].path, 'src/components/promo-banner.html');
});

test('Btrfs-style CoW Version Engine: incremental delta storage, rapid autosave coalescing, Gzip archival, and multi-version reconstruction', async () => {
  const baseSite: SiteProject = {
    id: 'site_cow_test',
    name: 'Toko Kopi CoW',
    service: 'business',
    accountMode: 'business',
    slug: 'toko-kopi-cow',
    rootDomain: 'jajanan.online',
    hostname: 'toko-kopi-cow.jajanan.online',
    status: 'draft',
    ownerEmail: 'owner@vz.gay',
    seoTitle: 'Toko Kopi CoW',
    seoDescription: 'Kopi pilihan Nusantara.',
    theme: {
      accentHex: '#0F766E',
      surfaceMode: 'light',
      fontStyle: 'modern',
      borderRadius: 'medium',
    },
    blocks: [
      {
        id: 'blk_1',
        type: 'hero',
        visible: true,
        heading: 'Versi Pertama',
        subheading: 'Baseline v1',
      },
    ],
    posts: [],
    products: [],
    webhookEnabled: false,
    webhookTokenPreview: 'vzb_***cow',
    rssEnabled: false,
    monthlyViews: 0,
    createdAt: '2026-11-29T01:00:00.000Z',
    updatedAt: '2026-11-29T01:00:00.000Z',
    publishedAt: null,
  };

  let history = initializeSiteCowHistory(baseSite, 'owner@vz.gay', '2026-11-29T01:00:00.000Z');
  assert.equal(history.latestVersion, 1);
  assert.equal(history.revisions.length, 1);

  // Commit v2 (block heading changed)
  const v2Site: SiteProject = {
    ...baseSite,
    blocks: [{ ...baseSite.blocks[0], heading: 'Versi Kedua' }],
  };
  const c2 = await commitSiteCowRevision(history, v2Site, {
    actorEmail: 'owner@vz.gay',
    actionType: 'blocks_updated',
    summary: 'Ubah judul hero ke Versi Kedua',
    nowIso: '2026-11-29T01:01:00.000Z',
  });
  assert.equal(c2.committed, true);
  assert.equal(c2.coalesced, false);
  history = c2.history;
  assert.equal(history.latestVersion, 2);

  // Rapid autosave within 5 seconds of v2 -> coalesces into v2 instead of bloating revisions!
  const v2CoalescedSite: SiteProject = {
    ...v2Site,
    blocks: [{ ...v2Site.blocks[0], heading: 'Versi Kedua (Revisi Cepat)' }],
  };
  const c2Fast = await commitSiteCowRevision(history, v2CoalescedSite, {
    actorEmail: 'owner@vz.gay',
    actionType: 'blocks_updated',
    summary: 'Autosave cepat judul hero',
    nowIso: '2026-11-29T01:01:05.000Z',
  });
  assert.equal(c2Fast.committed, true);
  assert.equal(c2Fast.coalesced, true);
  history = c2Fast.history;
  assert.equal(history.latestVersion, 2);
  assert.equal(history.revisions[1].coalescedCount, 2);

  // Commit v3..v8 spaced apart by 2 minutes each so we can test Gzip cold archiving
  let rollingSite = v2CoalescedSite;
  for (let v = 3; v <= 8; v++) {
    rollingSite = {
      ...rollingSite,
      seoTitle: `Toko Kopi CoW — Edisi ${v}`,
      blocks: [{ ...rollingSite.blocks[0], heading: `Heading Edisi ${v}` }],
    };
    const commitRes = await commitSiteCowRevision(history, rollingSite, {
      actorEmail: 'owner@vz.gay',
      actionType: 'blocks_updated',
      summary: `Pembaruan edisi ${v}`,
      nowIso: new Date(Date.parse('2026-11-29T01:00:00.000Z') + v * 120_000).toISOString(),
    });
    history = commitRes.history;
  }
  assert.equal(history.latestVersion, 8);
  assert.ok(history.totalStoredBytes < history.totalRawBytes, 'CoW deltas must save space vs raw snapshots');

  // Archive cold revisions keeping only latest 3 hot -> v2..v5 move into Gzip R2 chunk
  const archived = await archiveColdCowRevisions(history, {
    keepHotCount: 3,
    embedInlineFallback: true,
    nowIso: '2026-11-29T02:00:00.000Z',
  });
  assert.ok(archived.createdChunk, 'Should create a Gzip archive chunk for cold revisions');
  assert.ok(archived.gzipBytes && archived.gzipBytes.byteLength > 0);
  history = archived.history;

  // Verify Gzip roundtrip helper directly
  const sampleText = 'VZ Builder CoW Gzip Test '.repeat(40);
  const gz = await gzipStringToBytes(sampleText);
  assert.ok(gz.byteLength < sampleText.length);
  assert.equal(await gunzipBytesToString(gz), sampleText);

  // Reconstruct v1, archived v4 (inside Gzip chunk), and latest v8 accurately
  const reconV1 = await reconstructSiteAtVersion(history, 1, rollingSite);
  assert.equal(reconV1.blocks[0].heading, 'Versi Pertama');

  const reconV4 = await reconstructSiteAtVersion(history, 4, rollingSite);
  assert.equal(reconV4.blocks[0].heading, 'Heading Edisi 4');
  assert.equal(reconV4.seoTitle, 'Toko Kopi CoW — Edisi 4');

  const reconV8 = await reconstructSiteAtVersion(history, 8, rollingSite);
  assert.equal(reconV8.blocks[0].heading, 'Heading Edisi 8');

  // Diff helper describes exact field changes between v1 and v4
  const diff = describeSiteDiff(reconV1, reconV4);
  assert.ok(diff.some((d) => d.field === 'seoTitle'));
  assert.ok(diff.some((d) => d.field === 'blocks'));
});

test('DNS & System Infrastructure Guard blocks cname, txt, srv, caa, soa, d1, kv, turnstile and affix variants across all 4 wildcard domains with ZERO suggestions', () => {
  const allFourDomains = ['kaca.blog', 'orgz.top', 'jajanan.online', 'kopi.pw'] as const;
  const blockedDnsAndSystemSlugs = [
    'cname',
    'cnames',
    'aname',
    'alias',
    'txt',
    'srv',
    'ptr',
    'soa',
    'caa',
    'dnssec',
    'ddns',
    'rdap',
    'd1',
    'kv',
    'r2',
    'turnstile',
    'cloudflared',
    'wrangler',
    'opennext',
    'well-known',
    'custom-domain',
    'phpmyadmin',
    'wp-admin',
    'cname-toko',
    'toko-cname',
    'dns-server',
    'server-dns',
    'txt-verify',
    'turnstile-auth',
    'd1-database',
  ];

  for (const domain of allFourDomains) {
    for (const slug of blockedDnsAndSystemSlugs) {
      const guard = checkReservedSubdomainGuard(slug, domain);
      assert.equal(guard.reserved, true, `${slug}.${domain} must be blocked`);
      assert.equal(
        guard.ruleId,
        'dns_system_infrastructure',
        `${slug}.${domain} must match dns_system_infrastructure`
      );
      assert.equal(shouldSuppressSubdomainSuggestions(guard.ruleId), true);

      const fastPath = evaluateSubdomainFastPathGuard({ slug, rootDomain: domain });
      assert.ok(fastPath, `${slug}.${domain} must trigger fast-path reserved guard`);
      assert.equal(fastPath?.status, 'reserved');
      assert.deepEqual(
        fastPath?.suggestions,
        [],
        `${slug}.${domain} must return ZERO suggestions`
      );
    }
  }
});

test('Custom Domains strictly isolate CNAME gateway to cname.jajanserver.web.id (protecting vz.gay apex reputation and jajanserver.biz.id CDN)', async () => {
  assert.equal(DEFAULT_CUSTOM_CNAME_TARGET, 'cname.jajanserver.web.id');
  assert.deepEqual(ALLOWED_CUSTOM_CNAME_TARGETS, [
    'cname.jajanserver.web.id',
  ]);

  assert.equal(sanitizeCustomCnameTarget(undefined), 'cname.jajanserver.web.id');
  assert.equal(sanitizeCustomCnameTarget('evil.attacker.com'), 'cname.jajanserver.web.id');
  assert.equal(
    sanitizeCustomCnameTarget('cname.vz.gay'),
    'cname.jajanserver.web.id'
  );
  assert.equal(
    sanitizeCustomCnameTarget('cname.jajanserver.biz.id'),
    'cname.jajanserver.web.id'
  );
  assert.equal(
    sanitizeCustomCnameTarget('CNAME.JAJANSERVER.WEB.ID.'),
    'cname.jajanserver.web.id'
  );

  // Gateway & CDN/R2 domains themselves cannot be claimed as user custom domains
  assert.equal(validateCustomDomainInput('cname.jajanserver.biz.id').valid, false);
  assert.equal(validateCustomDomainInput('games.vz.cdn.jajanserver.biz.id').valid, false);
  assert.equal(validateCustomDomainInput('toko.jajanserver.web.id').valid, false);
  assert.equal(validateCustomDomainInput('cname.vz.gay').valid, false);

  for (const gateway of ALLOWED_CUSTOM_CNAME_TARGETS) {
    const rec = createCustomDomainRecord(
      'store.merchantbrand.id',
      'aabbccddeeff001122334455',
      false,
      gateway
    );
    assert.equal(rec.cnameTarget, gateway);

    const mockDohFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('type=TXT')) {
        return new Response(
          JSON.stringify({
            Status: 0,
            Answer: [{ type: 16, data: `"${rec.verificationToken}"` }],
          }),
          { status: 200 }
        );
      }
      if (url.includes('type=CNAME')) {
        return new Response(
          JSON.stringify({
            Status: 0,
            Answer: [{ type: 5, data: `${gateway}.` }],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ Status: 0, Answer: [] }), { status: 200 });
    }) as typeof fetch;

    const result = await verifyCustomDomainViaDoH(rec, mockDohFetch);
    assert.equal(result.txtVerified, true, `TXT should verify for ${gateway}`);
    assert.equal(result.cnameVerified, true, `CNAME should verify for ${gateway}`);
    assert.equal(result.verified, true, `Full DoH verification should pass for ${gateway}`);
  }
});

test('getActiveCloudflareEnv safely avoids Miniflare proxy in Node.js while reading OpenNext context, and worker exports SiteCollabRoom extending DurableObject', async () => {
  const cfCtxSymbol = Symbol.for('__cloudflare-context__');
  const globalScope = globalThis as unknown as Record<symbol, unknown>;
  const previousValue = globalScope[cfCtxSymbol];

  try {
    delete globalScope[cfCtxSymbol];
    const nodeEnv = await getActiveCloudflareEnv();
    assert.equal(nodeEnv, undefined);

    const mockEnv = {
      APP_BUILDER_DOMAIN: 'builder.vz.gay',
      TEST_CF_FLAG: 'active',
    };
    globalScope[cfCtxSymbol] = { env: mockEnv };
    const activeEnv = await getActiveCloudflareEnv();
    assert.deepEqual(activeEnv, mockEnv);
  } finally {
    if (previousValue === undefined) {
      delete globalScope[cfCtxSymbol];
    } else {
      globalScope[cfCtxSymbol] = previousValue;
    }
  }

  const [workerSource, wranglerSource] = await Promise.all([
    readFile('cloudflare/worker-builder.ts', 'utf8'),
    readFile('wrangler.toml', 'utf8'),
  ]);
  assert.match(wranglerSource, /class_name\s*=\s*"SiteCollabRoom"/);
  assert.match(workerSource, /import\s*\{\s*DurableObject\s*\}\s*from\s*['"]cloudflare:workers['"]/);
  assert.match(workerSource, /export\s+class\s+SiteCollabRoom\s+extends\s+DurableObject\b/);
});

test('Cloudflare for SaaS (Custom Hostnames API v4) routes isolated cname.jajanserver.web.id zone, provisions HTTP Validation DV SSL, captures ssl.validation_errors, and cleans up on delete & Recycle Bin purge', async () => {
  // 1. Zone ID mapping strictly resolves to jajanserver.web.id (isolated SaaS gateway)
  assert.equal(
    resolveZoneIdForCnameTarget('cname.jajanserver.web.id'),
    DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID
  );
  assert.equal(
    resolveZoneIdForCnameTarget('cname.vz.gay'),
    DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID
  );
  assert.equal(
    DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID,
    '9ee87e893cc3a55e50511ea0460ac680'
  );

  // 2. Graceful fallback when CF_SAAS_API_TOKEN is unconfigured
  const recPrimary = createCustomDomainRecord(
    'toko.branduser.id',
    'aabbcc1122334455',
    true,
    'cname.jajanserver.web.id'
  );
  assert.equal(recPrimary.cnameTarget, 'cname.jajanserver.web.id');
  const unconfigRes = await provisionOrSyncCloudflareCustomHostname(recPrimary, {
    overrideEnv: { CF_SAAS_API_TOKEN: '' },
  });
  assert.equal(unconfigRes.configured, false);
  assert.equal(unconfigRes.action, 'skipped_unconfigured');
  assert.equal(unconfigRes.sslStatus, 'unconfigured');

  // 3. Provisioning new Custom Hostname uses HTTP Validation (method: "http", type: "dv", min_tls_version: "1.2")
  const apiCalls: Array<{ method: string; url: string; body?: string }> = [];
  const mockCreateFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? init.body : undefined;
    apiCalls.push({ method, url, body });

    if (method === 'GET' && url.includes('?hostname=')) {
      return new Response(JSON.stringify({ success: true, result: [] }), { status: 200 });
    }
    if (method === 'POST' && url.endsWith('/custom_hostnames')) {
      return new Response(
        JSON.stringify({
          success: true,
          result: {
            id: 'cf_ch_11112222333344445555666677778888',
            hostname: 'toko.branduser.id',
            status: 'active',
            ssl: {
              status: 'pending_validation',
              method: 'http',
              type: 'dv',
              validation_errors: [
                { message: 'CAA record prevents issuance from Let’s Encrypt' },
              ],
            },
          },
        }),
        { status: 201 }
      );
    }
    return new Response(JSON.stringify({ success: false }), { status: 404 });
  }) as typeof fetch;

  const createdRes = await provisionOrSyncCloudflareCustomHostname(recPrimary, {
    overrideEnv: { CF_SAAS_API_TOKEN: 'cf_test_token_123' },
    fetchImpl: mockCreateFetch,
  });
  assert.equal(createdRes.configured, true);
  assert.equal(createdRes.ok, true);
  assert.equal(createdRes.action, 'created');
  assert.equal(createdRes.zoneId, DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID);
  assert.equal(createdRes.customHostnameId, 'cf_ch_11112222333344445555666677778888');
  assert.equal(createdRes.hostnameStatus, 'active');
  assert.equal(createdRes.sslStatus, 'pending_validation');
  assert.equal(
    createdRes.sslError,
    'CAA record prevents issuance from Let’s Encrypt'
  );

  const postCall = apiCalls.find((c) => c.method === 'POST');
  assert.ok(postCall, 'Expected POST /custom_hostnames call');
  assert.ok(postCall!.url.includes(`/zones/${DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID}/custom_hostnames`));
  const parsedPostBody = JSON.parse(postCall!.body || '{}');
  assert.equal(parsedPostBody.hostname, 'toko.branduser.id');
  assert.equal(parsedPostBody.ssl.method, 'http');
  assert.equal(parsedPostBody.ssl.type, 'dv');
  assert.equal(parsedPostBody.ssl.settings.min_tls_version, '1.2');

  // 4. Refreshing an existing Custom Hostname on cname.jajanserver.web.id
  const recJajan: typeof recPrimary = {
    ...createCustomDomainRecord(
      'katalog.umkm.co.id',
      '9988776655443322',
      false,
      'cname.jajanserver.web.id'
    ),
    cloudflareCustomHostnameId: 'aaaa1111bbbb2222cccc3333dddd4444',
    cloudflareZoneId: DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID,
  };

  const mockRefreshFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    if (
      method === 'GET' &&
      url.includes(
        `/zones/${DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID}/custom_hostnames/aaaa1111bbbb2222cccc3333dddd4444`
      )
    ) {
      return new Response(
        JSON.stringify({
          success: true,
          result: {
            id: 'aaaa1111bbbb2222cccc3333dddd4444',
            hostname: 'katalog.umkm.co.id',
            status: 'active',
            ssl: {
              status: 'active',
              method: 'http',
              type: 'dv',
            },
          },
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ success: false }), { status: 404 });
  }) as typeof fetch;

  const refreshedRes = await provisionOrSyncCloudflareCustomHostname(recJajan, {
    overrideEnv: { CF_SAAS_API_TOKEN: 'cf_test_token_123' },
    fetchImpl: mockRefreshFetch,
  });
  assert.equal(refreshedRes.ok, true);
  assert.equal(refreshedRes.action, 'refreshed');
  assert.equal(refreshedRes.zoneId, DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID);
  assert.equal(refreshedRes.sslStatus, 'active');
  assert.equal(refreshedRes.sslError, null);

  // 5. extractCloudflareValidationErrors deduplicates ssl.validation_errors and verification_errors
  assert.equal(
    extractCloudflareValidationErrors({
      verification_errors: ['Custom hostname does not CNAME to this zone.'],
      ssl: {
        validation_errors: [
          { message: 'HTTP DCV returned 404' },
          { message: 'HTTP DCV returned 404' },
        ],
      },
    }),
    'HTTP DCV returned 404 · Custom hostname does not CNAME to this zone.'
  );

  // 6. Single domain delete & Recycle Bin bulk cleanup call DELETE on the proper zone
  const deletedUrls: string[] = [];
  const mockDeleteFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = (init?.method || 'GET').toUpperCase();
    if (method === 'GET' && url.includes('?hostname=toko.branduser.id')) {
      return new Response(
        JSON.stringify({
          success: true,
          result: [
            {
              id: 'cf_lookup_id_999',
              hostname: 'toko.branduser.id',
            },
          ],
        }),
        { status: 200 }
      );
    }
    if (method === 'DELETE') {
      deletedUrls.push(url);
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }
    return new Response(JSON.stringify({ success: false }), { status: 404 });
  }) as typeof fetch;

  const singleDel = await deleteCloudflareCustomHostname(recPrimary, {
    overrideEnv: { CF_SAAS_API_TOKEN: 'cf_test_token_123' },
    fetchImpl: mockDeleteFetch,
  });
  assert.equal(singleDel.deleted, true);
  assert.equal(singleDel.deletedId, 'cf_lookup_id_999');

  const bulkDeletedCount = await cleanupSiteCloudflareCustomHostnames(
    [recPrimary, recJajan],
    {
      overrideEnv: { CF_SAAS_API_TOKEN: 'cf_test_token_123' },
      fetchImpl: mockDeleteFetch,
    }
  );
  assert.equal(bulkDeletedCount, 2);
  assert.ok(
    deletedUrls.some((u) =>
      u.includes(`/zones/${DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID}/custom_hostnames/cf_lookup_id_999`)
    )
  );
  assert.ok(
    deletedUrls.some((u) =>
      u.includes(
        `/zones/${DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID}/custom_hostnames/aaaa1111bbbb2222cccc3333dddd4444`
      )
    )
  );
});

test('Anti-Takeover Draft Lock detects claimed-draft / claimed-recycled responses and NEVER marks them as available', () => {
  // Header detection
  assert.equal(
    detectVzClaimedPrivateResponse({ vzTenantStatusHeader: 'claimed-draft', rawHtml: '' }),
    'claimed-draft'
  );
  assert.equal(
    detectVzClaimedPrivateResponse({ vzTenantStatusHeader: 'claimed-recycled', rawHtml: '' }),
    'claimed-recycled'
  );
  // HTML meta fallback detection (Next.js /preview/[host] SSR)
  assert.equal(
    detectVzClaimedPrivateResponse({
      vzTenantStatusHeader: null,
      rawHtml:
        '<html><head><meta name="vz-tenant-status" content="claimed-draft" /></head><body>Mode Draf Privat</body></html>',
    }),
    'claimed-draft'
  );
  // Unclaimed detector MUST explicitly reject claimed-draft / claimed-recycled
  assert.equal(
    detectVzUnclaimedResponse({
      statusCode: 423,
      vzTenantStatusHeader: 'claimed-draft',
      openNextHeader: null,
      titlePreview: 'Mode Draf Privat',
      rawHtml: 'Mode Draf Privat',
    }),
    false
  );
  assert.equal(
    detectVzUnclaimedResponse({
      statusCode: 404,
      vzTenantStatusHeader: 'claimed-recycled',
      openNextHeader: null,
      titlePreview: 'Recycle Bin',
      rawHtml: 'Recycle Bin',
    }),
    false
  );

  const sharedWildcardDns = {
    ok: true,
    timedOut: false,
    hasRecords: true,
    aRecords: ['104.21.1.1'],
    aaaaRecords: ['2606:4700::1'],
    cnameRecords: [],
    retried: false,
    latencyMs: 12,
  };
  const wildcardBaseline = {
    rootDomain: 'vz.gay' as const,
    probeHostname: 'vz-wildprobe-9x7k4m2q.vz.gay',
    dns: sharedWildcardDns,
    http: {
      ok: true,
      timedOut: false,
      statusCode: 404,
      hasContent: true,
      bodyBytes: 512,
      titlePreview: 'Unclaimed',
      redirectLocation: null,
      serverHeader: 'cloudflare',
      vzTenantStatus: 'unclaimed' as const,
      isVzUnclaimedPage: true,
      retried: false,
      fingerprint: '404|unclaimed',
      latencyMs: 18,
    },
    hasWildcardDns: true,
    capturedAt: Date.now(),
  };

  // Full signal evaluation for a claimed draft subdomain
  const draftEval = evaluateSubdomainSignals({
    slug: 'draf-rahasia',
    rootDomain: 'vz.gay',
    dns: sharedWildcardDns,
    baseline: wildcardBaseline,
    http: {
      ok: true,
      timedOut: false,
      statusCode: 423,
      hasContent: true,
      bodyBytes: 640,
      titlePreview: 'Mode Draf Privat',
      redirectLocation: null,
      serverHeader: 'cloudflare',
      vzTenantStatus: 'claimed-draft',
      isVzUnclaimedPage: false,
      retried: false,
      fingerprint: '423|claimed-draft',
      latencyMs: 14,
    },
  });
  assert.equal(draftEval.status, 'taken');
  assert.equal(draftEval.canProceed, false);
  assert.equal(draftEval.reasonCode, 'TAKEN_INTERNAL_STORE');

  // Full signal evaluation for a claimed recycled subdomain
  const recycledEval = evaluateSubdomainSignals({
    slug: 'arsip-lama',
    rootDomain: 'vz.gay',
    dns: sharedWildcardDns,
    baseline: wildcardBaseline,
    http: {
      ok: true,
      timedOut: false,
      statusCode: 423,
      hasContent: true,
      bodyBytes: 640,
      titlePreview: 'Subdomain Ditahan di Recycle Bin',
      redirectLocation: null,
      serverHeader: 'cloudflare',
      vzTenantStatus: 'claimed-recycled',
      isVzUnclaimedPage: false,
      retried: false,
      fingerprint: '423|claimed-recycled',
      latencyMs: 15,
    },
  });
  assert.equal(recycledEval.status, 'taken');
  assert.equal(recycledEval.canProceed, false);
  assert.equal(recycledEval.reasonCode, 'HELD_IN_RECYCLE_BIN');
});

test('Code Studio IDE unlocks ALL files except config/site.manifest.jsonl.txt and preserves verbatim freeform edits without stripping or duplicating files', () => {
  const businessTemplate = getTemplatesForService('business')[0];
  assert.ok(businessTemplate, 'Expected at least one business template');
  const businessSite = buildTemplatePreviewSite(businessTemplate, 'id');
  businessSite.hostname = 'warung-kopi.jajanan.online';
  businessSite.slug = 'warung-kopi';
  businessSite.domain = 'jajanan.online';
  // Seed a product to verify content/products/*.jsonl.txt is editable too
  businessSite.products = [
    {
      id: 'prod_1',
      sku: 'ITEM-001',
      name: 'Kopi Susu Gula Aren',
      priceIdr: 22000,
      stock: 15,
      category: 'Minuman',
      summary: 'Kopi susu segar',
      status: 'active',
    },
  ];

  const tree = buildSiteVirtualFileTree(businessSite, []);
  const manifest = tree.files.find((f) => f.path === 'config/site.manifest.jsonl.txt');
  assert.ok(manifest, 'Manifest file must exist');
  assert.equal(manifest!.readOnly, true, 'ONLY site.manifest.jsonl.txt must be read-only');

  const editableFiles = tree.files.filter((f) => f.path !== 'config/site.manifest.jsonl.txt');
  assert.ok(editableFiles.length >= 6, 'Expected multiple editable files in tree');
  for (const file of editableFiles) {
    assert.equal(
      file.readOnly,
      false,
      `Expected ${file.path} to be freely editable (readOnly: false)`
    );
  }

  // 1. Freeform edit anywhere in src/pages/index.html (including custom comment outside blocks + heading tweak)
  const origIndex = tree.files.find((f) => f.path === 'src/pages/index.html')!;
  const insertedMarker = '<!-- freeform-cursor-edit-line-2 -->';
  const editedIndexContent = `${origIndex.content.slice(0, 45)}\n${insertedMarker}\n${origIndex.content.slice(45)}`;
  const afterIndexEdit = applyVirtualFileEditToSite(
    businessSite,
    'src/pages/index.html',
    editedIndexContent
  );
  const treeAfterIndex = buildSiteVirtualFileTree(afterIndexEdit, []);
  const indexMatches = treeAfterIndex.files.filter((f) => f.path === 'src/pages/index.html');
  assert.equal(indexMatches.length, 1, 'src/pages/index.html must never duplicate in Explorer');
  assert.equal(
    indexMatches[0].content,
    editedIndexContent,
    'src/pages/index.html must preserve exact user text verbatim so cursor never jumps'
  );
  assert.ok(
    treeAfterIndex.renderedHtml.includes(insertedMarker),
    'Sandbox preview HTML must reflect freeform index.html edits'
  );

  // 2. Freeform edit in src/scripts/main.js
  const customJs = '// Custom JS\nconst harga = 22000;\nconsole.log("OK", harga);';
  const afterJsEdit = applyVirtualFileEditToSite(afterIndexEdit, 'src/scripts/main.js', customJs);
  const treeAfterJs = buildSiteVirtualFileTree(afterJsEdit, []);
  const jsFile = treeAfterJs.files.find((f) => f.path === 'src/scripts/main.js')!;
  assert.equal(jsFile.content, customJs);

  // 3. Editing content/products/item-001.jsonl.txt syncs 2-way AND preserves partial JSON while typing
  const productPath = 'content/products/item-001.jsonl.txt';
  const partialJson = '{\n  "id": "prod_1",\n  "name": "Kopi Susu';
  const afterPartialProd = applyVirtualFileEditToSite(afterJsEdit, productPath, partialJson);
  const treeAfterPartial = buildSiteVirtualFileTree(afterPartialProd, []);
  assert.equal(
    treeAfterPartial.files.find((f) => f.path === productPath)!.content,
    partialJson,
    'Partial JSON while typing must stay intact verbatim'
  );

  const validProdJson = JSON.stringify(
    {
      id: 'prod_1',
      sku: 'ITEM-001',
      name: 'Kopi Aren Spesial',
      priceIdr: 25000,
      stock: 30,
      category: 'Signature',
      status: 'active',
    },
    null,
    2
  );
  const afterValidProd = applyVirtualFileEditToSite(afterPartialProd, productPath, validProdJson);
  assert.equal(afterValidProd.products[0].name, 'Kopi Aren Spesial');
  assert.equal(afterValidProd.products[0].priceIdr, 25000);

  // 4. Attempting to edit config/site.manifest.jsonl.txt stays locked (no-op)
  const afterManifestAttempt = applyVirtualFileEditToSite(
    afterValidProd,
    'config/site.manifest.jsonl.txt',
    '{"hacked":true}'
  );
  assert.equal(afterManifestAttempt, afterValidProd);
});
