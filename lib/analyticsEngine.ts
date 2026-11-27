import type {
  AnalyticsEventRecord,
  SiteAnalyticsConfig,
  SiteProject,
} from './types';

export const DEFAULT_ANALYTICS_CONFIG: SiteAnalyticsConfig = {
  enabled: true,
  ga4MeasurementId: '',
  cloudflareBeaconToken: '',
  umamiWebsiteId: '',
  umamiScriptUrl: '',
};

export function isValidGa4Id(val: string | undefined | null): boolean {
  if (!val || !val.trim()) return true;
  return /^G-[A-Z0-9]{6,14}$/i.test(val.trim());
}

export function isValidCloudflareBeaconToken(val: string | undefined | null): boolean {
  if (!val || !val.trim()) return true;
  return /^[a-f0-9]{32}$/i.test(val.trim());
}

export function isValidUmamiWebsiteId(val: string | undefined | null): boolean {
  if (!val || !val.trim()) return true;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    val.trim()
  );
}

export function isValidHttpsScriptUrl(val: string | undefined | null): boolean {
  if (!val || !val.trim()) return true;
  try {
    const u = new URL(val.trim());
    return u.protocol === 'https:' && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname);
  } catch {
    return false;
  }
}

export function sanitizeAnalyticsConfig(
  input: Partial<SiteAnalyticsConfig> | undefined
): SiteAnalyticsConfig {
  const ga4 = typeof input?.ga4MeasurementId === 'string' ? input.ga4MeasurementId.trim().toUpperCase() : '';
  const cf = typeof input?.cloudflareBeaconToken === 'string' ? input.cloudflareBeaconToken.trim().toLowerCase() : '';
  const umamiId = typeof input?.umamiWebsiteId === 'string' ? input.umamiWebsiteId.trim().toLowerCase() : '';
  const umamiUrl = typeof input?.umamiScriptUrl === 'string' ? input.umamiScriptUrl.trim() : '';

  return {
    enabled: typeof input?.enabled === 'boolean' ? input.enabled : true,
    ga4MeasurementId: isValidGa4Id(ga4) ? ga4 : '',
    cloudflareBeaconToken: isValidCloudflareBeaconToken(cf) ? cf : '',
    umamiWebsiteId: isValidUmamiWebsiteId(umamiId) ? umamiId : '',
    umamiScriptUrl: isValidHttpsScriptUrl(umamiUrl) ? umamiUrl : '',
  };
}

export interface DailyAnalyticsPoint {
  date: string; // YYYY-MM-DD
  pageviews: number;
  interactions: number;
}

export interface SiteAnalyticsSummary {
  rangeDays: 7 | 30 | 90;
  totalPageviews: number;
  totalInteractions: number;
  conversionRatePct: number;
  dailySeries: DailyAnalyticsPoint[];
  topPaths: Array<{ path: string; views: number }>;
  topReferrers: Array<{ referrer: string; visits: number }>;
  devices: { desktop: number; mobile: number; tablet: number };
  eventBreakdown: {
    cta_click: number;
    article_read: number;
    cart_add: number;
    checkout_start: number;
    rss_hit: number;
  };
}

export type AnalyticsSummary = SiteAnalyticsSummary;

export function aggregateSiteAnalytics(
  site: SiteProject,
  allEvents: AnalyticsEventRecord[],
  rangeDays: 7 | 30 | 90 = 7,
  nowMs: number = Date.now()
): SiteAnalyticsSummary {
  const cutoffMs = nowMs - rangeDays * 24 * 60 * 60 * 1000;
  const siteEvents = allEvents.filter(
    (ev) => ev.siteId === site.id && Date.parse(ev.timestamp) >= cutoffMs
  );

  // Build continuous daily date buckets
  const buckets = new Map<string, DailyAnalyticsPoint>();
  for (let i = rangeDays - 1; i >= 0; i--) {
    const d = new Date(nowMs - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    buckets.set(d, { date: d, pageviews: 0, interactions: 0 });
  }

  const pathCounts = new Map<string, number>();
  const refCounts = new Map<string, number>();
  const devices = { desktop: 0, mobile: 0, tablet: 0 };
  const eventBreakdown = {
    cta_click: 0,
    article_read: 0,
    cart_add: 0,
    checkout_start: 0,
    rss_hit: 0,
  };

  let totalPageviews = 0;
  let totalInteractions = 0;

  for (const ev of siteEvents) {
    const day = ev.timestamp.slice(0, 10);
    const bucket = buckets.get(day);
    if (ev.eventType === 'pageview') {
      totalPageviews++;
      if (bucket) bucket.pageviews++;
      pathCounts.set(ev.path || '/', (pathCounts.get(ev.path || '/') ?? 0) + 1);
      const ref = ev.referrer || 'Direct / Tanpa Perujuk';
      refCounts.set(ref, (refCounts.get(ref) ?? 0) + 1);
      if (ev.device === 'mobile') devices.mobile++;
      else if (ev.device === 'tablet') devices.tablet++;
      else devices.desktop++;
    } else {
      totalInteractions++;
      if (bucket) bucket.interactions++;
      if (ev.eventType in eventBreakdown) {
        eventBreakdown[ev.eventType as keyof typeof eventBreakdown]++;
      }
    }
  }

  const conversionRatePct =
    totalPageviews > 0
      ? Number(((totalInteractions / totalPageviews) * 100).toFixed(1))
      : 0;

  return {
    rangeDays,
    totalPageviews,
    totalInteractions,
    conversionRatePct,
    dailySeries: Array.from(buckets.values()),
    topPaths: Array.from(pathCounts.entries())
      .map(([path, views]) => ({ path, views }))
      .sort((a, b) => b.views - a.views)
      .slice(0, 8),
    topReferrers: Array.from(refCounts.entries())
      .map(([referrer, visits]) => ({ referrer, visits }))
      .sort((a, b) => b.visits - a.visits)
      .slice(0, 6),
    devices,
    eventBreakdown,
  };
}

export function buildAnalyticsCsv(
  hostname: string,
  summary: SiteAnalyticsSummary
): string {
  const header = 'date,hostname,pageviews,interactions';
  const rows = summary.dailySeries.map(
    (pt) => `${pt.date},"${hostname.replace(/"/g, '""')}",${pt.pageviews},${pt.interactions}`
  );
  return [header, ...rows].join('\n');
}
