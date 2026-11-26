import { sanitizeSlug } from './domainRules';
import type {
  AutoPostJob,
  AutoPostLog,
  AutoPostRecurrence,
  BlogPost,
  MarketplaceProduct,
  SiteProject,
  WorkspaceStoreData,
} from './types';

export function computeNextRunIso(currentIso: string, recurrence: AutoPostRecurrence): string | null {
  if (recurrence === 'once') return null;
  const base = new Date(currentIso);
  if (Number.isNaN(base.getTime())) return null;
  const next = new Date(base.getTime());
  if (recurrence === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (recurrence === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
  }
  return next.toISOString();
}

export interface AutoPostRunResult {
  updatedStore: WorkspaceStoreData;
  publishedCount: number;
  executedJobIds: string[];
  newLogs: AutoPostLog[];
}

/**
 * Pure deterministic scheduler engine shared between:
 * - Next.js /api/autopost/run endpoint
 * - Cloudflare Worker scheduled(event, env, ctx) Cron Trigger
 * - Unit tests
 */
export function runDueAutoPostJobs(
  store: WorkspaceStoreData,
  options: {
    nowIso?: string;
    trigger: 'cron' | 'manual_run';
    targetJobId?: string;
    forceImmediate?: boolean;
  }
): AutoPostRunResult {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const nowMs = new Date(nowIso).getTime();

  const sitesMap = new Map<string, SiteProject>(
    store.sites.map((s) => [s.id, structuredClone(s)])
  );
  const nextJobs: AutoPostJob[] = [];
  const newLogs: AutoPostLog[] = [];
  const executedJobIds: string[] = [];
  let publishedCount = 0;

  for (const job of store.jobs) {
    const isTarget = options.targetJobId ? job.id === options.targetJobId : true;
    const isEligibleStatus = job.status === 'scheduled';
    const scheduledMs = new Date(job.scheduledAt).getTime();
    const isDue = options.forceImmediate || (!Number.isNaN(scheduledMs) && scheduledMs <= nowMs);

    if (!isTarget || !isEligibleStatus || !isDue) {
      nextJobs.push(job);
      continue;
    }

    const site = sitesMap.get(job.siteId);
    if (!site) {
      nextJobs.push({ ...job, status: 'failed', lastRunAt: nowIso });
      newLogs.push({
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        jobId: job.id,
        siteId: job.siteId,
        siteHostname: job.siteHostname,
        trigger: options.trigger,
        outcome: 'error',
        message: `Target site "${job.siteHostname}" tidak ditemukan.`,
        executedAt: nowIso,
      });
      continue;
    }

    // Apply payload to target site based on payloadType
    if (job.payloadType === 'product_launch') {
      const skuBase = sanitizeSlug(job.title).toUpperCase().replace(/-/g, '').slice(0, 8) || 'SKU';
      const newProduct: MarketplaceProduct = {
        id: `prod_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sku: `${skuBase}-${Math.floor(100 + Math.random() * 899)}`,
        name: job.title,
        category: job.productCategory || 'Promo Auto-Post',
        priceIdr: typeof job.productPriceIdr === 'number' && job.productPriceIdr > 0 ? job.productPriceIdr : 49000,
        stock: typeof job.productStock === 'number' && job.productStock >= 0 ? job.productStock : 25,
        summary: job.excerpt || job.body.slice(0, 140),
        checkoutUrl: `https://${site.hostname}/#checkout`,
        qrisNote: 'QRIS & Transfer Instan (SaaS jajanan.online)',
        status: 'active',
        featured: true,
        publishedAt: nowIso,
      };
      site.products = [newProduct, ...site.products];
    } else {
      const slugBase = sanitizeSlug(job.title) || `post-${Date.now()}`;
      const existingSlugs = new Set(site.posts.map((p) => p.slug));
      let finalSlug = slugBase;
      let counter = 2;
      while (existingSlugs.has(finalSlug)) {
        finalSlug = `${slugBase}-${counter}`;
        counter += 1;
      }

      const newPost: BlogPost = {
        id: `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        slug: finalSlug,
        title: job.title,
        excerpt: job.excerpt || job.body.slice(0, 160),
        content: job.body,
        authorName: site.ownerEmail.split('@')[0] || 'editor',
        tags: job.tags.length > 0 ? job.tags : [site.service, 'auto-post'],
        status: 'published',
        publishedAt: nowIso,
        scheduledAt: job.scheduledAt,
        source: 'cron_autopost',
        updatedAt: nowIso,
      };
      site.posts = [newPost, ...site.posts];

      // For site_announcement on standard builder, also ensure a blog_feed or announcement notice reflects freshness
      if (job.payloadType === 'site_announcement') {
        const hasFeed = site.blocks.some((b) => b.type === 'blog_feed');
        if (!hasFeed) {
          site.blocks.push({
            id: `blk_feed_${Date.now()}`,
            type: 'blog_feed',
            visible: true,
            eyebrow: 'Auto-Post Updates',
            heading: 'Pembaruan & Pengumuman Terbaru',
            subheading: 'Dipublikasikan otomatis melalui Cloudflare Cron & Webhook Auto-Posting.',
            alignment: 'left',
          });
        }
      }
    }

    site.status = 'published';
    site.publishedAt = site.publishedAt ?? nowIso;
    site.updatedAt = nowIso;
    sitesMap.set(site.id, site);

    const nextScheduledIso = computeNextRunIso(nowIso, job.recurrence);
    if (nextScheduledIso) {
      nextJobs.push({
        ...job,
        status: 'scheduled',
        scheduledAt: nextScheduledIso,
        lastRunAt: nowIso,
      });
    } else {
      nextJobs.push({
        ...job,
        status: 'published',
        lastRunAt: nowIso,
      });
    }

    publishedCount += 1;
    executedJobIds.push(job.id);
    newLogs.push({
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      jobId: job.id,
      siteId: site.id,
      siteHostname: site.hostname,
      trigger: options.trigger,
      outcome: 'success',
      message: `Auto-post "${job.title}" berhasil dipublikasikan ke https://${site.hostname}`,
      executedAt: nowIso,
    });
  }

  return {
    updatedStore: {
      ...store,
      sites: Array.from(sitesMap.values()),
      jobs: nextJobs,
      logs: [...newLogs, ...store.logs].slice(0, 100),
    },
    publishedCount,
    executedJobIds,
    newLogs,
  };
}
