export type Language = 'id' | 'en';
export type ThemeMode = 'light' | 'dark';

export type ServiceType = 'blog' | 'builder' | 'business';
export type BuilderAccountMode = 'personal' | 'business';

export type WildcardRootDomain =
  | 'kaca.blog'
  | 'orgz.top'
  | 'jajanan.online'
  | 'kopi.pw';

export type PortalHost =
  | 'builder.vz.gay'
  | 'business.vz.gay'
  | 'go-blog.vz.gay';

export type SiteStatus = 'published' | 'draft';

export type BlockType =
  | 'hero'
  | 'features'
  | 'catalog'
  | 'blog_feed'
  | 'pricing'
  | 'testimonials'
  | 'faq'
  | 'cta'
  | 'richtext'
  | 'flipbook'
  | 'quiz'
  | 'booking'
  | 'calendar_downloads'
  | 'member_card'
  | 'hybrid_map'
  | 'custom_header'
  | 'custom_footer'
  | 'page_directory'
  | 'file_converter'
  | 'site_search'
  | 'theme_switcher';

export type VisitorThemePreference = 'light' | 'dark' | 'system';
export type ThemeSwitcherUiStyle = 'segmented' | 'dropdown' | 'cycle';
export type ThemeSwitcherDefaultMode = 'site_default' | 'system';
export type FloatingThemeSwitcherPosition = 'bottom_right' | 'bottom_left';

export type FlipbookTransitionStyle = 'curl' | 'fade' | 'zoom' | 'slide';
export type FlipbookSoundEffect = 'paper-crisp' | 'wood-tap' | 'chime-soft' | 'silent';
export type MultiCdnProviderId =
  | 'cloudflare_r2'
  | 's3_compatible'
  | 'gdrive_cdn'
  | 'cloudinary';
export type SiteBackupMode =
  | 'full'
  | 'partial'
  | 'incremental'
  | 'text_code'
  | 'media';

export type MediaQualityPreset = 'high' | 'standard' | 'saver' | 'jxl';
export type MediaAssetKind = 'image' | 'audio' | 'pdf' | 'svg' | 'font';
export type MediaAssetVisibility = 'private' | 'shared' | 'public_site';

export type SpellCheckLangCode =
  | 'id'
  | 'en'
  | 'jv'
  | 'su'
  | 'ja'
  | 'es'
  | 'fr'
  | 'de'
  | 'zh'
  | 'ko'
  | 'ar'
  | 'hi';

export type TextCaseTransformMode =
  | 'lowercase'
  | 'UPPERCASE'
  | 'title_case'
  | 'sentence_case'
  | 'toggle_case';

export type AcademicCitationStyle =
  | 'apa'
  | 'ieee'
  | 'mla'
  | 'chicago'
  | 'APA'
  | 'IEEE'
  | 'MLA'
  | 'Chicago';

export interface SiteCitationItem {
  id: string;
  citeKey?: string;
  key?: string;
  type?: string;
  title: string;
  authors?: string;
  author?: string;
  year: string;
  sourceOrJournal?: string;
  publisherOrJournal?: string;
  urlOrDoi?: string;
  doiOrUrl?: string;
}

export interface SiteCustomFontRecord {
  id: string;
  name: string;
  familyName: string;
  fileName: string;
  filename?: string;
  folderPath: string; // e.g. "/fonts/MyBrandFont.woff2"
  format: 'woff2' | 'ttf' | 'otf';
  url: string;
  dataUrl?: string;
  sha256: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface MemberCardSocialLinks {
  instagram?: string;
  twitter?: string;
  discord?: string;
  tiktok?: string;
  youtube?: string;
  github?: string;
  website?: string;
}

export interface CommunityTimelinePost {
  id: string;
  authorName: string;
  authorHandle?: string;
  roleBadge?: string;
  authorBadge?: string;
  locationLabel?: string;
  caption: string;
  imageUrl: string;
  imageMimeType: string;
  likesCount: number;
  createdAt: string;
}

export interface CommunityChatMessage {
  id: string;
  channel: string; // e.g. "#alun-alun-ngawi" | "#umum"
  senderName: string;
  senderRole: 'owner' | 'admin' | 'member' | 'guest' | 'Member' | string;
  text?: string;
  message?: string;
  createdAt: string;
}

export interface MediaAssetShareEntry {
  email: string;
  role: 'view' | 'use';
  sharedAt: string;
  sharedBy: string;
}

export interface MediaFolder {
  id: string;
  name: string;
  parentId: string | null;
  path: string; // e.g. "/Brand/Logo"
  ownerEmail?: string;
  isSystemBuiltIn?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface SiteMediaAsset {
  id: string;
  siteId: string;
  filename: string;
  url: string;
  mimeType: string;
  originalMimeType: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  durationSeconds?: number;
  bitrateKbps?: number;
  preset: MediaQualityPreset;
  assetKind?: MediaAssetKind;
  codecLabel?: string;
  usedFallbackCodec?: boolean;
  folderId?: string | null;
  folderPath?: string; // e.g. "/" or "/Brand/Logo"
  originalSha256?: string;
  compressedSha256?: string;
  ownerEmail?: string;
  visibility?: MediaAssetVisibility;
  sharedWith?: MediaAssetShareEntry[];
  deletedAt?: string | null;
  purgeAt?: string | null;
  deletedBy?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface StorageUsageSummary {
  ownerEmail: string;
  quotaBytes: number;
  usedBytes: number;
  activeBytes: number;
  trashBytes: number;
  savedByCompressionBytes: number;
  usagePercent: number;
  counts: {
    totalActive: number;
    images: number;
    audio: number;
    documents: number;
    trashed: number;
    sharedByMe: number;
    sharedWithMe: number;
  };
  breakdownBytes: {
    images: number;
    audio: number;
    documents: number;
    trash: number;
  };
}

export interface ShortlinkEntry {
  slug: string;
  shortUrl: string;
  targetUrl: string;
  title: string;
  siteId?: string;
  createdAt: string;
}

export interface BlogPostLimitConfig {
  mode: 'unlimited_fair_use' | 'fixed_cap';
  dailyFairUseLimit: number;
  maxTotalPosts: number;
}

export interface SiteBlockItem {
  id: string;
  title: string;
  description: string;
  meta?: string;
  imageUrl?: string;
  options?: string[];
  correctIndex?: number;
  explanation?: string;
  cdnProvider?: MultiCdnProviderId;
  downloadUrl?: string;
  fileSizeLabel?: string;
  // Hybrid Map & Member Card optional item properties
  mapLayer?: 'real' | 'fictional';
  lat?: number;
  lng?: number;
  pinLat?: number;
  pinLng?: number;
  atlasXPercent?: number;
  atlasYPercent?: number;
  pinXPercent?: number;
  pinYPercent?: number;
  pinCategory?: string;
  realmOrCity?: string;
  socialLinks?: MemberCardSocialLinks;
}

export interface SiteBlock {
  id: string;
  type: BlockType;
  visible: boolean;
  eyebrow?: string;
  heading: string;
  subheading?: string;
  body?: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  alignment?: 'left' | 'center';
  flipbookTransition?: FlipbookTransitionStyle;
  flipbookSoundEffect?: FlipbookSoundEffect;
  memberCardPrefix?: string;
  memberCardDefaultLocation?: string;
  memberCardFactionLabel?: string;
  memberCardDefaultRole?: string;
  hybridMapDefaultLayer?: 'real' | 'fictional';
  mapMode?: 'hybrid' | 'store_locator' | 'community_atlas' | string;
  // Custom Header / Footer / Navigation block options
  navStyle?: HeaderNavStyle;
  mobileTriggerStyle?: MobileNavTriggerStyle;
  navLinks?: CustomNavLink[];
  footerColumns?: SiteFooterColumn[];
  // VZ Converter & Tool Utility block options
  converterMode?: 'auto_hybrid' | 'image' | 'data_text' | 'document_api';
  converterSourceFormat?: string;
  converterTargetFormat?: string;
  converterLockPreset?: boolean;
  converterApiEndpoint?: string;
  converterMaxFileMb?: number;
  // Internal Subdomain Site Search block options
  searchPlaceholder?: string;
  searchIncludePages?: boolean;
  searchIncludePosts?: boolean;
  searchIncludeProducts?: boolean;
  // Visitor Theme Switcher (Light / Dark / System) block options
  themeSwitcherStyle?: ThemeSwitcherUiStyle;
  themeSwitcherDefaultMode?: ThemeSwitcherDefaultMode;
  themeSwitcherShowLabels?: boolean;
  themeSwitcherShowSystemHint?: boolean;
  items?: SiteBlockItem[];
}

export interface SiteThemeConfig {
  accentHex: string;
  surfaceMode: 'light' | 'dark';
  fontStyle: 'editorial' | 'modern' | 'mono';
  borderRadius: 'sharp' | 'medium' | 'soft';
}

export type TemplateStyleFamily =
  | 'standard'
  | 'elementor'
  | 'nuxt'
  | 'php_classic'
  | 'editorial_docs'
  | 'brutalist_retro'
  | 'split';

export type BuilderLayoutStyle =
  | 'classic_stack'
  | 'elementor_bands'
  | 'nuxt_bento'
  | 'php_classic_portal'
  | 'docs_sidebar'
  | 'neo_brutalist'
  | 'retro_terminal'
  | 'split_viewport'
  | 'editorial_monograph';

export type BusinessLayoutStyle =
  | 'classic_stack'
  | 'elementor_store'
  | 'nuxt_showcase'
  | 'php_katalog_klasik'
  | 'marketplace_portal'
  | 'editorial_boutique'
  | 'neo_brutalist_drop'
  | 'retro_mart'
  | 'split_lookbook';

export type BlogLayoutStyle =
  | 'classic_stack'
  | 'elementor_magazine'
  | 'nuxt_devblog'
  | 'php_portal_berita'
  | 'koran_broadsheet'
  | 'docs_handbook'
  | 'neo_brutalist_zine'
  | 'retro_weblog'
  | 'split_journal';

export interface BuilderTemplateSettings {
  layoutStyle?: BuilderLayoutStyle;
  containerWidth: 'compact' | 'standard' | 'wide';
  heroVariant: 'split' | 'centered' | 'editorial';
  showSectionIndex: boolean;
  ctaStyle: 'solid' | 'outline';
}

export interface BusinessTemplateSettings {
  layoutStyle?: BusinessLayoutStyle;
  catalogColumns: 2 | 3;
  showStockCount: boolean;
  showSku: boolean;
  buyButtonLabel: string;
  promoBanner: string;
}

export interface BlogTemplateSettings {
  layoutStyle?: BlogLayoutStyle;
  feedLayout: 'grid' | 'list' | 'magazine';
  showReadingTime: boolean;
  showAuthorMeta: boolean;
  showTags: boolean;
  showRssButton: boolean;
}

export type HeaderNavStyle =
  | 'hybrid_responsive'
  | 'inline_dropdown'
  | 'hamburger'
  | 'kebab_dots';

export type MobileNavTriggerStyle = 'hamburger' | 'kebab_dots' | 'both';

export type MobileBottomDeckStyle = 'docked_bar' | 'floating_pill';

export type NavMenuIconName =
  | 'home'
  | 'file'
  | 'grid'
  | 'sparkles'
  | 'wand'
  | 'layers'
  | 'mail'
  | 'phone'
  | 'globe'
  | 'book'
  | 'bag'
  | 'compass';

export interface CustomNavLink {
  id: string;
  label: string;
  href: string;
  iconName?: NavMenuIconName;
  badge?: string;
  openInNewTab?: boolean;
  children?: CustomNavLink[];
}

export interface SiteFooterColumn {
  id: string;
  title: string;
  links: CustomNavLink[];
}

export interface HeaderCtaConfig {
  enabled: boolean;
  label: string;
  href: string;
  openInNewTab?: boolean;
}

export interface MobileBottomDeckConfig {
  enabled: boolean;
  style: MobileBottomDeckStyle;
  showLabels: boolean;
  items: CustomNavLink[];
}

export interface SiteSubPage {
  id: string;
  slug: string;
  title: string;
  description?: string;
  status: 'published' | 'draft';
  iconName?: NavMenuIconName;
  showInHeader?: boolean;
  showInFooter?: boolean;
  showInMobileBar?: boolean;
  blocks: SiteBlock[];
  updatedAt: string;
}

export interface AdvancedDesignConfig {
  customBgHex?: string;
  customSurfaceHex?: string;
  customHeaderHex?: string;
  customCardHex?: string;
  customTextHex?: string;
  secondaryAccentHex?: string;
  customSwatches?: string[];
  headingFontId?: string;
  bodyFontId?: string;
  monoFontId?: string;
  customFonts?: SiteCustomFontRecord[];
  fontScale: 'compact' | 'normal' | 'relaxed';
  sectionSpacing: 'compact' | 'comfortable' | 'airy';
  customNavLinks: CustomNavLink[];
  headerNavStyle?: HeaderNavStyle;
  mobileTriggerStyle?: MobileNavTriggerStyle;
  headerCta?: HeaderCtaConfig;
  mobileBottomDeck?: MobileBottomDeckConfig;
  footerColumns?: SiteFooterColumn[];
  showHeaderSearch?: boolean;
  showHeaderThemeSwitcher?: boolean;
  headerThemeSwitcherStyle?: ThemeSwitcherUiStyle;
  showFloatingThemeSwitcher?: boolean;
  floatingThemeSwitcherPosition?: FloatingThemeSwitcherPosition;
  floatingThemeSwitcherStyle?: ThemeSwitcherUiStyle;
  visitorThemeDefaultMode?: ThemeSwitcherDefaultMode;
  customFooterText: string;
  faviconUrl?: string;
  ogImageUrl?: string;
  showSiteHeader?: boolean;
  showSiteFooter?: boolean;
}

export type SeoOgType = 'website' | 'article' | 'product' | 'profile';
export type SeoTwitterCardType = 'summary_large_image' | 'summary';

export interface SiteSeoConfig {
  canonicalUrl?: string;
  keywords?: string;
  noIndex?: boolean;
  ogTitle?: string;
  ogDescription?: string;
  ogImageUrl?: string;
  ogType?: SeoOgType;
  ogSiteName?: string;
  twitterCard?: SeoTwitterCardType;
  twitterHandle?: string;
}

export type SiteCodeEditMode = 'visual_blocks' | 'hybrid_tree' | 'pure_code';

export interface CustomCodeConfig {
  enabled: boolean;
  html: string;
  css: string;
  js: string;
  headMeta: string;
  sandboxHeightPx?: number;
  fullPageMode?: boolean;
  editMode?: SiteCodeEditMode;
  /**
   * Sparse incremental user file overrides (only modified/custom virtual files
   * beyond the deterministic master site tree are stored here, keeping D1/KV tiny).
   */
  fileOverrides?: Record<string, string>;
  /**
   * Chronological placement of custom HTML snippet relative to visual blocks when
   * in hybrid mode ('after_blocks' | 'before_blocks').
   */
  customHtmlPlacement?: 'after_blocks' | 'before_blocks';
}

export interface SandboxInspectedElement {
  tagName: string;
  id: string;
  classes: string[];
  selector: string;
  textPreview: string;
  outerHtmlPreview: string;
  width: number;
  height: number;
  blockId?: string | null;
  attributes?: Record<string, string>;
  computedStyles: {
    display: string;
    position?: string;
    color: string;
    backgroundColor: string;
    fontSize: string;
    fontFamily: string;
    padding: string;
    margin: string;
    borderRadius?: string;
  };
  timestamp: string;
}

export type CowRevisionActionType =
  | 'site_created'
  | 'blocks_updated'
  | 'code_updated'
  | 'design_updated'
  | 'template_applied'
  | 'content_updated'
  | 'settings_updated'
  | 'mode_switched'
  | 'version_restored'
  | 'manual_checkpoint';

export interface CowDeltaOperation {
  path: string;
  op: 'set' | 'delete';
  value?: unknown;
}

export interface CowRevisionRecord {
  versionNumber: number;
  id: string;
  siteId: string;
  createdAt: string;
  actorEmail: string;
  actionType: CowRevisionActionType;
  summary: string;
  snapshotHash: string;
  changedPaths: string[];
  addedBytes: number;
  removedBytes: number;
  deltaBytes: number;
  storageTier: 'master_base' | 'hot_delta' | 'r2_gzip';
  archiveKey?: string;
  coalescedCount?: number;
  operations?: CowDeltaOperation[];
}

export interface CowArchiveChunkRecord {
  archiveKey: string;
  fromVersion: number;
  toVersion: number;
  revisionCount: number;
  rawBytes: number;
  gzipBytes: number;
  createdAt: string;
  inlineGzipBase64?: string;
}

export interface SiteCowVersionHistory {
  siteId: string;
  masterBaseVersion: number;
  masterBaseHash: string;
  masterBaseSnapshotJson: string;
  latestVersion: number;
  totalRawBytes: number;
  totalStoredBytes: number;
  revisions: CowRevisionRecord[];
  archiveChunks: CowArchiveChunkRecord[];
  updatedAt: string;
}

export type SiteCreationMode = 'scratch_blocks' | 'scratch_code' | 'template';

export interface CustomDomainDnsSnapshot {
  txtRecords: string[];
  cnameRecords: string[];
  aRecords: string[];
  checkedVia: string;
}

export type CloudflareCustomHostnameStatus =
  | 'active'
  | 'pending'
  | 'moved'
  | 'deleted'
  | 'unconfigured'
  | 'error';

export type CloudflareCustomSslStatus =
  | 'active'
  | 'pending_validation'
  | 'pending_issuance'
  | 'pending_deployment'
  | 'initializing'
  | 'unconfigured'
  | 'error';

export interface CustomDomainRecord {
  id: string;
  hostname: string;
  isSubdomain: boolean;
  status: 'pending' | 'verified' | 'error';
  verificationToken: string;
  cnameTarget: string;
  txtHost: string;
  txtVerified: boolean;
  cnameVerified: boolean;
  isPrimary: boolean;
  lastCheckedAt: string | null;
  lastError?: string | null;
  dnsSnapshot?: CustomDomainDnsSnapshot;
  cloudflareCustomHostnameId?: string | null;
  cloudflareZoneId?: string | null;
  cloudflareHostnameStatus?: CloudflareCustomHostnameStatus | null;
  cloudflareSslStatus?: CloudflareCustomSslStatus | null;
  cloudflareSslError?: string | null;
  createdAt: string;
}

export interface SiteAnalyticsConfig {
  enabled: boolean;
  ga4MeasurementId?: string;
  cloudflareBeaconToken?: string;
  umamiWebsiteId?: string;
  umamiScriptUrl?: string;
}

export type AnalyticsEventType =
  | 'pageview'
  | 'cta_click'
  | 'article_read'
  | 'cart_add'
  | 'checkout_start'
  | 'rss_hit';

export interface AnalyticsEventRecord {
  id: string;
  siteId: string;
  hostname: string;
  eventType: AnalyticsEventType;
  path: string;
  referrer: string;
  device: 'desktop' | 'tablet' | 'mobile';
  label?: string;
  timestamp: string;
}

export type AdSlotPlacement =
  | 'header_banner'
  | 'in_content'
  | 'post_footer'
  | 'bottom_banner';

export interface SiteAdSlot {
  id: string;
  placement: AdSlotPlacement;
  enabled: boolean;
  label: string;
  provider: 'external' | 'vz_ads_coming_soon';
  codeHtml: string;
  maxHeightPx: number;
}

export interface SiteAdsConfig {
  enabled: boolean;
  externalProviderName: string;
  slots: SiteAdSlot[];
  vzAdsWaitlistEnabled: boolean;
}

export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  imageUrl?: string;
  shortUrl?: string;
  authorName: string;
  tags: string[];
  status: 'published' | 'scheduled' | 'draft';
  publishedAt: string | null;
  scheduledAt: string | null;
  source: 'manual' | 'cron_autopost' | 'webhook';
  showAutoToc?: boolean;
  autoTocEnabled?: boolean;
  citationStyle?: AcademicCitationStyle;
  citations?: SiteCitationItem[];
  updatedAt: string;
}

export interface MarketplaceProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  priceIdr: number;
  stock: number;
  summary: string;
  imageUrl?: string;
  shortUrl?: string;
  checkoutUrl: string;
  qrisNote: string;
  status: 'active' | 'scheduled' | 'archived';
  featured: boolean;
  publishedAt: string;
}

export type PublicShareAccessMode = 'view' | 'edit';
export type CollaboratorRole = 'editor' | 'viewer' | 'owner';

export interface SiteCollaborator {
  id: string;
  email: string;
  role: CollaboratorRole;
  invitedByEmail: string;
  invitedAt: string;
  addedAt?: string;
  invitedBy?: string;
  emailDeliveryStatus?: 'sent_brevo' | 'sent' | 'skipped_unconfigured' | 'failed';
}

export interface SiteCollabShareConfig {
  shareEnabled: boolean;
  shareToken: string;
  publicAccessMode: PublicShareAccessMode;
  collaborators: SiteCollaborator[];
  collabVersion: number;
  updatedAt: string;
}

export interface CollabParticipantPresence {
  clientId: string;
  displayName: string;
  email?: string;
  color: string;
  colorHex: string;
  role: CollaboratorRole;
  activeTab: string;
  selectedBlockId?: string | null;
  lastSeenAt: string;
}

export type CommunityTemplateStatus = 'pending' | 'approved' | 'rejected';

export interface CommunityTemplateRecord {
  id: string;
  service: ServiceType;
  name: string;
  category: string;
  description: string;
  tagline?: string;
  submittedByName: string;
  submittedByEmail: string;
  authorName?: string;
  authorEmail?: string;
  sourceSiteId: string;
  sourceSiteHostname: string;
  sourceHostname?: string;
  status: CommunityTemplateStatus;
  reviewNote?: string | null;
  reviewedByEmail?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  submittedAt: string;
  theme: SiteThemeConfig;
  advancedDesign?: AdvancedDesignConfig;
  builderSettings?: BuilderTemplateSettings;
  businessSettings?: BusinessTemplateSettings;
  blogSettings?: BlogTemplateSettings;
  blocks: SiteBlock[];
}

export type MerchantCheckoutFlowMode =
  | 'modal_assisted'
  | 'direct_redirect'
  | 'store_invoice_proof';

export type MerchantPaymentChannelId =
  | 'vz_pay_tripay'
  | 'qris_static'
  | 'bank_transfer'
  | 'whatsapp_checkout'
  | 'external_link'
  | 'cod_pickup';

export type ExternalPaymentProviderPreset =
  | 'lynkid'
  | 'saweria'
  | 'midtrans'
  | 'xendit'
  | 'mayar'
  | 'tripay_direct'
  | 'custom_api';

export interface MerchantBankAccount {
  id: string;
  providerType: 'bank' | 'ewallet';
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  note?: string;
}

export interface MerchantExternalApiConfig {
  apiEnabled: boolean;
  provider: 'tripay' | 'midtrans' | 'xendit' | 'mayar' | 'custom_rest';
  environment: 'sandbox' | 'production';
  apiEndpointUrl: string;
  merchantCode: string;
  publicClientKey: string;
  authHeaderName: string;
  paymentChannelCode: string;
  callbackWebhookUrl: string;
  returnRedirectUrl: string;
  customHeadersJson?: string;
}

export interface MerchantPaymentChannelMatrix {
  vz_pay_tripay: {
    enabled: boolean;
    waitlistJoined: boolean;
    merchantRefPrefix: string;
    selectedTripayChannels: string[];
    autoCallbackWebhook: boolean;
  };
  qris_static: {
    enabled: boolean;
    merchantName: string;
    nmid: string;
    qrisImageUrl: string;
    instructions: string;
  };
  bank_transfer: {
    enabled: boolean;
    accounts: MerchantBankAccount[];
    instructions: string;
  };
  whatsapp_checkout: {
    enabled: boolean;
    whatsappNumber: string;
    adminName: string;
    greetingTemplate: string;
    askShippingAddress: boolean;
  };
  external_link: {
    enabled: boolean;
    providerPreset: ExternalPaymentProviderPreset;
    checkoutUrl: string;
    buttonLabel: string;
    openInNewTab: boolean;
    apiConfig: MerchantExternalApiConfig;
  };
  cod_pickup: {
    enabled: boolean;
    allowCod: boolean;
    allowStorePickup: boolean;
    coverageArea: string;
    storeAddress: string;
    instructions: string;
  };
}

export interface MerchantDynamicQrisConfig {
  enabled: boolean;
  staticPayload: string;
  feeType: 'none' | 'fixed_idr' | 'percent';
  feeValue: number;
}

export interface MerchantDownPaymentConfig {
  enabled: boolean;
  mode: 'percentage' | 'fixed_idr';
  percentage: number;
  fixedAmountIdr: number;
  minOrderIdr: number;
  label: string;
}

export type WhatsappGatewayProvider =
  | 'direct_wa_me'
  | 'fonnte'
  | 'wablas'
  | 'wa_cloud_api';

export interface MerchantWhatsappGatewayConfig {
  provider: WhatsappGatewayProvider;
  apiEndpointUrl: string;
  apiTokenPreview: string;
  senderNumber: string;
  autoSendReminder: boolean;
  reminderTemplate: string;
}

export interface SitePaymentConfig {
  checkoutFlowMode: MerchantCheckoutFlowMode;
  directRedirectTarget: 'whatsapp' | 'external_link' | 'custom_api';
  defaultChannel: MerchantPaymentChannelId;
  invoicePrefix: string;
  requireBuyerPhone: boolean;
  channels: MerchantPaymentChannelMatrix;
  dynamicQris?: MerchantDynamicQrisConfig;
  downPayment?: MerchantDownPaymentConfig;
  whatsappGateway?: MerchantWhatsappGatewayConfig;
}

export interface SiteReaderReviewReply {
  id: string;
  authorName: string;
  isOwner: boolean;
  comment: string;
  createdAt: string;
}

export interface SiteReaderReviewEntry {
  id: string;
  authorName: string;
  rating: number; // 1 to 5
  comment: string;
  targetSlug?: string;
  createdAt: string;
  replies: SiteReaderReviewReply[];
}

export interface SiteSupportTicketEntry {
  ticketId: string; // TKT-YYYYMMDD-XXXX
  visitorName: string;
  visitorContact: string;
  category: 'general' | 'order_payment' | 'booking' | 'technical';
  subject: string;
  message: string;
  status: 'open' | 'answered' | 'resolved';
  ownerReply?: string;
  createdAt: string;
  updatedAt: string;
}

export type SiteRestApiEndpointKey =
  | 'site_profile'
  | 'posts'
  | 'products'
  | 'reviews'
  | 'tickets';

export interface SiteAddonsConfig {
  readerReviews: {
    enabled: boolean;
    allowReplies: boolean;
    heading: string;
    entries: SiteReaderReviewEntry[];
  };
  supportTickets: {
    enabled: boolean;
    departmentLabel: string;
    slaNote: string;
    tickets: SiteSupportTicketEntry[];
  };
  restApi: {
    enabled: boolean;
    apiKey: string;
    allowPublicRead: boolean;
    allowedEndpoints: SiteRestApiEndpointKey[];
  };
  multiCdn: {
    preferredProvider: MultiCdnProviderId;
    r2PublicDomain: string;
    s3EndpointUrl: string;
    cloudinaryCloudName: string;
    gdriveFolderId: string;
  };
  spellCheck?: {
    enabled: boolean;
    lang: SpellCheckLangCode;
    personalDictionary: string[];
    customDicName?: string;
    customDicWords?: string[];
  };
  communityTimeline?: {
    enabled: boolean;
    heading: string;
    allowVisitorUpload?: boolean;
    allowVisitorPosts?: boolean;
    posts: CommunityTimelinePost[];
  };
  communityChat?: {
    enabled: boolean;
    heading: string;
    channels: string[];
    messages: CommunityChatMessage[];
  };
  vzConverterWaitlistEnabled?: boolean;
  lastBackupMeta?: {
    lastBackupAt: string;
    lastBackupMode: SiteBackupMode;
    lastBackupSha256: string;
  };
}

export type SiteOwnershipTransferMode = 'invite_accept' | 'direct_handover';
export type SiteOwnershipTransferStatus =
  | 'pending'
  | 'completed'
  | 'cancelled'
  | 'declined'
  | 'expired';

export interface SitePendingOwnershipTransfer {
  id: string;
  token: string;
  fromEmail: string;
  toEmail: string;
  mode: SiteOwnershipTransferMode;
  retainPreviousOwnerAsEditor: boolean;
  transferSiteMedia: boolean;
  rotateSecurityTokens: boolean;
  note?: string;
  initiatedByEmail: string;
  createdAt: string;
  expiresAt: string;
  emailDeliveryStatus?: 'sent_brevo' | 'skipped_unconfigured' | 'failed';
}

export interface SiteOwnershipTransferHistoryEntry {
  id: string;
  fromEmail: string;
  toEmail: string;
  mode: SiteOwnershipTransferMode;
  status: Exclude<SiteOwnershipTransferStatus, 'pending'>;
  retainPreviousOwnerAsEditor: boolean;
  transferSiteMedia: boolean;
  transferredMediaCount?: number;
  note?: string;
  actorEmail: string;
  initiatedAt: string;
  resolvedAt: string;
}

export interface SiteOwnershipTransferState {
  pending: SitePendingOwnershipTransfer | null;
  history: SiteOwnershipTransferHistoryEntry[];
}

export interface IncomingSiteTransferSummary {
  siteId: string;
  siteName: string;
  siteHostname: string;
  service: ServiceType;
  transferId: string;
  token: string;
  fromEmail: string;
  toEmail: string;
  retainPreviousOwnerAsEditor: boolean;
  transferSiteMedia: boolean;
  rotateSecurityTokens: boolean;
  note?: string;
  createdAt: string;
  expiresAt: string;
}

export type SiteGitHubExportMode = 'raw_tree' | 'static_dist' | 'combined_src_dist';

export interface SiteGitHubSyncConfig {
  owner: string;
  ownerType: 'personal' | 'org';
  repo: string;
  branch: string;
  exportMode: SiteGitHubExportMode;
  autoDetectPull: boolean;
  lastSyncedCommitSha?: string | null;
  lastSyncedCommitMessage?: string | null;
  lastSyncedAt?: string | null;
  repoHtmlUrl?: string | null;
}

export interface SiteProject {
  id: string;
  name: string;
  service: ServiceType;
  accountMode: BuilderAccountMode;
  slug: string;
  rootDomain: WildcardRootDomain;
  hostname: string; // e.g. catatan.kaca.blog
  status: SiteStatus;
  ownerSub?: string;
  ownerEmail: string;
  seoTitle: string;
  seoDescription: string;
  seoConfig?: SiteSeoConfig;
  shortUrl?: string;
  creationMode?: SiteCreationMode;
  templateId?: string;
  blogLimitConfig?: BlogPostLimitConfig;
  builderSettings?: BuilderTemplateSettings;
  businessSettings?: BusinessTemplateSettings;
  blogSettings?: BlogTemplateSettings;
  paymentConfig?: SitePaymentConfig;
  addonsConfig?: SiteAddonsConfig;
  advancedDesign?: AdvancedDesignConfig;
  customCode?: CustomCodeConfig;
  customDomains?: CustomDomainRecord[];
  analyticsConfig?: SiteAnalyticsConfig;
  adsConfig?: SiteAdsConfig;
  collabShare?: SiteCollabShareConfig;
  ownershipTransfer?: SiteOwnershipTransferState;
  githubSync?: SiteGitHubSyncConfig;
  theme: SiteThemeConfig;
  blocks: SiteBlock[];
  pages?: SiteSubPage[];
  posts: BlogPost[];
  products: MarketplaceProduct[];
  webhookEnabled: boolean;
  webhookTokenPreview: string;
  rssEnabled: boolean;
  monthlyViews: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  deletedAt?: string | null;
  purgeAt?: string | null;
  deletedBy?: string | null;
}

export type AutoPostPayloadType = 'blog_article' | 'site_announcement' | 'product_launch';
export type AutoPostRecurrence = 'once' | 'daily' | 'weekly';
export type AutoPostJobStatus = 'scheduled' | 'published' | 'failed' | 'paused';

export interface AutoPostJob {
  id: string;
  siteId: string;
  siteHostname: string;
  service: ServiceType;
  payloadType: AutoPostPayloadType;
  title: string;
  excerpt: string;
  body: string;
  tags: string[];
  productPriceIdr?: number;
  productCategory?: string;
  productStock?: number;
  scheduledAt: string; // ISO timestamp
  recurrence: AutoPostRecurrence;
  status: AutoPostJobStatus;
  lastRunAt: string | null;
  createdAt: string;
}

export type AuditActionType =
  | 'site_created'
  | 'site_published'
  | 'site_draft_saved'
  | 'site_deleted'
  | 'site_restored'
  | 'post_created'
  | 'post_updated'
  | 'product_created'
  | 'template_changed'
  | 'seo_updated'
  | 'payment_updated'
  | 'addons_updated'
  | 'content_imported'
  | 'backup_restored'
  | 'version_restored'
  | 'domain_updated'
  | 'ownership_transfer_initiated'
  | 'ownership_transferred'
  | 'ownership_transfer_cancelled'
  | 'autopost_published'
  | 'webhook_triggered';

export interface AutoPostLog {
  id: string;
  jobId: string | null;
  siteId: string;
  siteHostname: string;
  siteName?: string;
  trigger: 'cron' | 'manual_run' | 'webhook' | 'studio' | 'dashboard';
  actionType?: AuditActionType;
  actionLabel?: string;
  actorEmail?: string;
  outcome: 'success' | 'skipped' | 'error';
  message: string;
  executedAt: string;
}

export interface AbuseReportRecord {
  ticketId: string;
  category: string;
  targetUrl: string;
  reporterEmail: string;
  details: string;
  submittedAt: string;
}

export interface AbuseEmailDeliverySummary {
  status: 'sent' | 'partial' | 'skipped_unconfigured' | 'failed';
  moderationSent: boolean;
  reporterReceiptSent: boolean;
}

export interface LegalConsentRecord {
  email: string;
  legalVersion: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
  acceptedAt: string;
  source: 'sso_onboarding' | 'create_site';
}

export interface WorkspaceStoreData {
  sites: SiteProject[];
  jobs: AutoPostJob[];
  logs: AutoPostLog[];
  abuseReports: AbuseReportRecord[];
  media?: SiteMediaAsset[];
  mediaFolders?: MediaFolder[];
  shortlinks?: ShortlinkEntry[];
  analyticsEvents?: AnalyticsEventRecord[];
  communityTemplates?: CommunityTemplateRecord[];
  legalConsents?: LegalConsentRecord[];
  cowVersionHistories?: Record<string, SiteCowVersionHistory>;
}

export interface AuthSessionUser {
  isAuthenticated: boolean;
  email: string;
  name: string;
  sub: string;
  legacySub?: string | null;
  vzMail?: string | null;
  username?: string | null;
  picture?: string;
  emailVerified?: boolean;
  provider: 'vz_accounts' | 'auth0_galbay' | 'local_preview';
}

export type SubdomainAvailabilityStatus =
  | 'available'
  | 'taken'
  | 'reserved'
  | 'invalid'
  | 'warning';

export interface SubdomainDnsProbeSummary {
  checked: boolean;
  ok: boolean;
  timedOut: boolean;
  hasRecords: boolean;
  aRecords: string[];
  aaaaRecords: string[];
  cnameRecords: string[];
  matchesWildcardBaseline: boolean;
  retried?: boolean;
  latencyMs: number;
}

export interface SubdomainHttpProbeSummary {
  checked: boolean;
  ok: boolean;
  timedOut: boolean;
  statusCode: number | null;
  hasContent: boolean;
  bodyBytes: number;
  titlePreview?: string | null;
  redirectLocation?: string | null;
  serverHeader?: string | null;
  vzTenantStatus?: 'unclaimed' | 'active' | 'claimed-draft' | 'claimed-recycled' | null;
  isVzUnclaimedPage?: boolean;
  retried?: boolean;
  matchesWildcardBaseline: boolean;
  latencyMs: number;
}

export interface SubdomainAvailabilityResult {
  hostname: string;
  normalizedSlug: string;
  rootDomain: WildcardRootDomain;
  status: SubdomainAvailabilityStatus;
  canProceed: boolean;
  reasonCode:
    | 'AVAILABLE'
    | 'INVALID_SLUG'
    | 'DOMAIN_NOT_ALLOWED'
    | 'RESERVED_SYSTEM'
    | 'TAKEN_INTERNAL_STORE'
    | 'HELD_IN_RECYCLE_BIN'
    | 'TAKEN_LIVE_HTTP'
    | 'TAKEN_LIVE_REDIRECT'
    | 'TAKEN_LIVE_DNS'
    | 'PROBE_TIMEOUT_WARNING';
  message: string;
  reservedMatchRule?: string | null;
  internalTaken: boolean;
  wildcardDetected: boolean;
  dns: SubdomainDnsProbeSummary;
  http: SubdomainHttpProbeSummary;
  suggestions: string[];
  checkedAt: string;
}

export type ServiceHealthStatus = 'operational' | 'degraded' | 'outage';

export interface ServiceHealthItem {
  id: string;
  category: 'wildcard_dns' | 'worker_portal' | 'api_endpoint';
  name: string;
  target: string;
  status: ServiceHealthStatus;
  latencyMs: number;
  httpStatus?: number | null;
  detail: string;
  records?: string[];
  checkedAt: string;
}

export interface ServiceHealthSnapshot {
  overallStatus: ServiceHealthStatus;
  checkedAt: string;
  summary: {
    total: number;
    operational: number;
    degraded: number;
    outage: number;
    avgLatencyMs: number;
  };
  wildcardDns: ServiceHealthItem[];
  workers: ServiceHealthItem[];
  apiEndpoints: ServiceHealthItem[];
}

export type ActiveWorkspaceView =
  | 'hub'
  | 'assets'
  | 'autopost'
  | 'audit'
  | 'trash'
  | 'health'
  | 'editor'
  | 'legal'
  | 'changelog'
  | 'moderation'
  | 'preview';

export type LegalTabId = 'terms' | 'privacy' | 'storage' | 'abuse';
