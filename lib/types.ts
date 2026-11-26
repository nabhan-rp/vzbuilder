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
  | 'richtext';

export type MediaQualityPreset = 'high' | 'standard' | 'saver';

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
  preset: MediaQualityPreset;
  createdAt: string;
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
  items?: SiteBlockItem[];
}

export interface SiteThemeConfig {
  accentHex: string;
  surfaceMode: 'light' | 'dark';
  fontStyle: 'editorial' | 'modern' | 'mono';
  borderRadius: 'sharp' | 'medium' | 'soft';
}

export interface BuilderTemplateSettings {
  containerWidth: 'compact' | 'standard' | 'wide';
  heroVariant: 'split' | 'centered' | 'editorial';
  showSectionIndex: boolean;
  ctaStyle: 'solid' | 'outline';
}

export interface BusinessTemplateSettings {
  catalogColumns: 2 | 3;
  showStockCount: boolean;
  showSku: boolean;
  buyButtonLabel: string;
  promoBanner: string;
}

export interface BlogTemplateSettings {
  feedLayout: 'grid' | 'list' | 'magazine';
  showReadingTime: boolean;
  showAuthorMeta: boolean;
  showTags: boolean;
  showRssButton: boolean;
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

export interface SiteProject {
  id: string;
  name: string;
  service: ServiceType;
  accountMode: BuilderAccountMode;
  slug: string;
  rootDomain: WildcardRootDomain;
  hostname: string; // e.g. catatan.kaca.blog
  status: SiteStatus;
  ownerEmail: string;
  seoTitle: string;
  seoDescription: string;
  shortUrl?: string;
  templateId?: string;
  blogLimitConfig?: BlogPostLimitConfig;
  builderSettings?: BuilderTemplateSettings;
  businessSettings?: BusinessTemplateSettings;
  blogSettings?: BlogTemplateSettings;
  theme: SiteThemeConfig;
  blocks: SiteBlock[];
  posts: BlogPost[];
  products: MarketplaceProduct[];
  webhookEnabled: boolean;
  webhookTokenPreview: string;
  rssEnabled: boolean;
  monthlyViews: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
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

export interface AutoPostLog {
  id: string;
  jobId: string | null;
  siteId: string;
  siteHostname: string;
  trigger: 'cron' | 'manual_run' | 'webhook';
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

export interface WorkspaceStoreData {
  sites: SiteProject[];
  jobs: AutoPostJob[];
  logs: AutoPostLog[];
  abuseReports: AbuseReportRecord[];
  media?: SiteMediaAsset[];
  shortlinks?: ShortlinkEntry[];
}

export interface AuthSessionUser {
  isAuthenticated: boolean;
  email: string;
  name: string;
  sub: string;
  picture?: string;
  emailVerified?: boolean;
  provider: 'auth0_galbay' | 'local_preview';
}

export type ActiveWorkspaceView =
  | 'hub'
  | 'editor'
  | 'autopost'
  | 'legal'
  | 'changelog'
  | 'moderation'
  | 'preview';

export type LegalTabId = 'terms' | 'privacy' | 'storage' | 'abuse';
