import type { AuditActionType, AutoPostLog, Language, SiteProject } from './types';

export type AuditLogCategory =
  | 'all'
  | 'publish'
  | 'content'
  | 'design'
  | 'seo'
  | 'automation'
  | 'site';

export interface NormalizedAuditLogItem {
  id: string;
  actionType: AuditActionType;
  actionLabel: string;
  category: Exclude<AuditLogCategory, 'all'>;
  siteId: string;
  siteHostname: string;
  siteName: string;
  actorEmail: string;
  trigger: AutoPostLog['trigger'];
  outcome: AutoPostLog['outcome'];
  message: string;
  executedAt: string;
}

const MAX_STORED_LOGS = 200;

function sanitizeLogText(raw: string | undefined | null, maxLen = 280): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function makeLogId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `log_${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function getAuditActionLabel(actionType: AuditActionType, lang: Language = 'en'): string {
  const map: Record<AuditActionType, Record<Language, string>> = {
    site_created: { id: 'Situs Dibuat', en: 'Site Created' },
    site_published: { id: 'Situs Dipublikasikan', en: 'Site Published' },
    site_draft_saved: { id: 'Draf Disimpan', en: 'Draft Saved' },
    site_deleted: { id: 'Situs Dipindahkan ke Trash', en: 'Site Deleted' },
    site_restored: { id: 'Situs Dipulihkan', en: 'Site Restored' },
    post_created: { id: 'Artikel Dibuat', en: 'Post Created' },
    post_updated: { id: 'Artikel Diperbarui', en: 'Post Updated' },
    product_created: { id: 'Produk Ditambahkan', en: 'Product Created' },
    template_changed: { id: 'Template Diubah', en: 'Template Changed' },
    seo_updated: { id: 'SEO Diperbarui', en: 'SEO Updated' },
    payment_updated: { id: 'Pembayaran Diperbarui', en: 'Payment Config Updated' },
    addons_updated: { id: 'Modul Situs Diperbarui', en: 'Site Add-ons Updated' },
    content_imported: { id: 'Konten Diimpor', en: 'Content Imported' },
    backup_restored: { id: 'Cadangan Dipulihkan', en: 'Backup Restored' },
    version_restored: { id: 'Versi Situs Dipulihkan', en: 'Version Restored' },
    domain_updated: { id: 'Subdomain Diperbarui', en: 'Domain Updated' },
    ownership_transfer_initiated: {
      id: 'Transfer Kepemilikan Diajukan',
      en: 'Ownership Transfer Initiated',
    },
    ownership_transferred: {
      id: 'Kepemilikan Situs Dipindahkan',
      en: 'Ownership Transferred',
    },
    ownership_transfer_cancelled: {
      id: 'Transfer Kepemilikan Dibatalkan',
      en: 'Ownership Transfer Cancelled',
    },
    autopost_published: { id: 'Auto-Post Terbit', en: 'Auto-Post Published' },
    webhook_triggered: { id: 'Webhook Dieksekusi', en: 'Webhook Triggered' },
  };
  return map[actionType]?.[lang] ?? map[actionType]?.en ?? 'Activity';
}

export function getAuditActionCategory(
  actionType: AuditActionType
): Exclude<AuditLogCategory, 'all'> {
  switch (actionType) {
    case 'site_published':
    case 'site_draft_saved':
      return 'publish';
    case 'post_created':
    case 'post_updated':
    case 'product_created':
    case 'payment_updated':
    case 'addons_updated':
    case 'content_imported':
    case 'backup_restored':
    case 'version_restored':
      return 'content';
    case 'template_changed':
      return 'design';
    case 'seo_updated':
      return 'seo';
    case 'autopost_published':
    case 'webhook_triggered':
      return 'automation';
    case 'site_created':
    case 'site_deleted':
    case 'site_restored':
    case 'domain_updated':
    case 'ownership_transfer_initiated':
    case 'ownership_transferred':
    case 'ownership_transfer_cancelled':
    default:
      return 'site';
  }
}

export function createSiteAuditLogEntry(params: {
  siteId: string;
  siteHostname: string;
  siteName?: string;
  actionType: AuditActionType;
  actionLabel?: string;
  message: string;
  actorEmail?: string;
  trigger?: AutoPostLog['trigger'];
  outcome?: AutoPostLog['outcome'];
  executedAt?: string;
}): AutoPostLog {
  const executedAt = params.executedAt || new Date().toISOString();
  return {
    id: makeLogId(params.actionType.slice(0, 6)),
    jobId: null,
    siteId: sanitizeLogText(params.siteId, 80),
    siteHostname: sanitizeLogText(params.siteHostname, 140),
    siteName: params.siteName ? sanitizeLogText(params.siteName, 90) : undefined,
    trigger: params.trigger ?? 'studio',
    actionType: params.actionType,
    actionLabel: sanitizeLogText(
      params.actionLabel ?? getAuditActionLabel(params.actionType, 'en'),
      64
    ),
    actorEmail: params.actorEmail ? sanitizeLogText(params.actorEmail, 120) : undefined,
    outcome: params.outcome ?? 'success',
    message: sanitizeLogText(params.message, 280),
    executedAt,
  };
}

function stableSeoSnapshot(site: SiteProject): string {
  return JSON.stringify({
    seoTitle: site.seoTitle || '',
    seoDescription: site.seoDescription || '',
    seoConfig: site.seoConfig || {},
    ogImageUrl: site.advancedDesign?.ogImageUrl || '',
    faviconUrl: site.advancedDesign?.faviconUrl || '',
  });
}

function stablePaymentSnapshot(site: SiteProject): string {
  return JSON.stringify(site.paymentConfig || {});
}

function stableAddonsSnapshot(site: SiteProject): string {
  return JSON.stringify(site.addonsConfig || {});
}

/**
 * Compares previous and updated SiteProject snapshots to emit accurate,
 * human-readable audit log entries (Site Published, Post Created, Template Changed,
 * SEO Updated, Product Created, Domain Updated, Draft Saved).
 */
export function detectSiteMutationAuditEvents(
  previousSite: SiteProject,
  updatedSite: SiteProject,
  actorEmail: string,
  nowIso: string = new Date().toISOString()
): AutoPostLog[] {
  const events: AutoPostLog[] = [];
  const base = {
    siteId: updatedSite.id,
    siteHostname: updatedSite.hostname,
    siteName: updatedSite.name,
    actorEmail,
    trigger: 'studio' as const,
    outcome: 'success' as const,
    executedAt: nowIso,
  };

  // 1. Newly created blog posts
  const prevPostIds = new Set(previousSite.posts.map((p) => p.id));
  const newPosts = updatedSite.posts.filter((p) => !prevPostIds.has(p.id));
  for (const post of newPosts.slice(0, 3)) {
    events.push(
      createSiteAuditLogEntry({
        ...base,
        actionType: 'post_created',
        actionLabel: 'Post Created',
        message: `Artikel "${post.title}" (${post.status === 'published' ? 'terbit' : 'draf'}) dibuat pada ${updatedSite.hostname}.`,
      })
    );
  }

  // 2. Updated existing blog posts (if no new post was added)
  if (newPosts.length === 0) {
    const prevById = new Map(previousSite.posts.map((p) => [p.id, p]));
    const updatedPost = updatedSite.posts.find((p) => {
      const prev = prevById.get(p.id);
      if (!prev) return false;
      return (
        prev.title !== p.title ||
        prev.content !== p.content ||
        prev.status !== p.status ||
        prev.slug !== p.slug
      );
    });
    if (updatedPost) {
      events.push(
        createSiteAuditLogEntry({
          ...base,
          actionType: 'post_updated',
          actionLabel: 'Post Updated',
          message: `Artikel "${updatedPost.title}" diperbarui (${updatedPost.status}) pada ${updatedSite.hostname}.`,
        })
      );
    }
  }

  // 3. Newly created marketplace products
  const prevProdIds = new Set(previousSite.products.map((p) => p.id));
  const newProducts = updatedSite.products.filter((p) => !prevProdIds.has(p.id));
  for (const prod of newProducts.slice(0, 3)) {
    events.push(
      createSiteAuditLogEntry({
        ...base,
        actionType: 'product_created',
        actionLabel: 'Product Created',
        message: `Produk "${prod.name}" (SKU ${prod.sku}) ditambahkan ke katalog ${updatedSite.hostname}.`,
      })
    );
  }

  // 4. Template changed
  if ((previousSite.templateId || '') !== (updatedSite.templateId || '')) {
    const nextTplLabel = updatedSite.templateId || 'DIY / Tanpa Template';
    events.push(
      createSiteAuditLogEntry({
        ...base,
        actionType: 'template_changed',
        actionLabel: 'Template Changed',
        message: `Template situs "${updatedSite.name}" diubah menjadi "${nextTplLabel}".`,
      })
    );
  }

  // 5. SEO & Open Graph configuration updated
  if (stableSeoSnapshot(previousSite) !== stableSeoSnapshot(updatedSite)) {
    const canonicalHint = updatedSite.seoConfig?.canonicalUrl
      ? ` · Canonical: ${updatedSite.seoConfig.canonicalUrl}`
      : '';
    events.push(
      createSiteAuditLogEntry({
        ...base,
        actionType: 'seo_updated',
        actionLabel: 'SEO Updated',
        message: `Konfigurasi SEO & Open Graph "${updatedSite.name}" diperbarui${canonicalHint}.`,
      })
    );
  }

  // 5b. Merchant Payment & Checkout configuration updated
  if (stablePaymentSnapshot(previousSite) !== stablePaymentSnapshot(updatedSite)) {
    const flowLabel = updatedSite.paymentConfig?.checkoutFlowMode || 'modal_assisted';
    events.push(
      createSiteAuditLogEntry({
        ...base,
        actionType: 'payment_updated',
        actionLabel: 'Payment Config Updated',
        message: `Konfigurasi pembayaran & checkout "${updatedSite.name}" (${updatedSite.hostname}) diperbarui [mode: ${flowLabel}].`,
      })
    );
  }

  // 5c. Per-Site Opt-In Add-ons configuration updated
  if (stableAddonsSnapshot(previousSite) !== stableAddonsSnapshot(updatedSite)) {
    events.push(
      createSiteAuditLogEntry({
        ...base,
        actionType: 'addons_updated',
        actionLabel: 'Site Add-ons Updated',
        message: `Modul & add-on opsional situs "${updatedSite.name}" (${updatedSite.hostname}) diperbarui.`,
      })
    );
  }

  // 6. Subdomain / hostname changed
  if (previousSite.hostname !== updatedSite.hostname) {
    events.push(
      createSiteAuditLogEntry({
        ...base,
        actionType: 'domain_updated',
        actionLabel: 'Domain Updated',
        message: `Subdomain diubah dari ${previousSite.hostname} menjadi ${updatedSite.hostname}.`,
      })
    );
  }

  // 7. Site Published or Draft Saved
  if (updatedSite.status === 'published') {
    const becamePublished = previousSite.status !== 'published';
    if (becamePublished || events.length === 0) {
      events.push(
        createSiteAuditLogEntry({
          ...base,
          actionType: 'site_published',
          actionLabel: 'Site Published',
          message: becamePublished
            ? `Situs "${updatedSite.name}" resmi dipublikasikan ke https://${updatedSite.hostname}.`
            : `Pembaruan situs "${updatedSite.name}" dipublikasikan ke https://${updatedSite.hostname}.`,
        })
      );
    }
  } else if (updatedSite.status === 'draft' && events.length === 0) {
    events.push(
      createSiteAuditLogEntry({
        ...base,
        actionType: 'site_draft_saved',
        actionLabel: 'Draft Saved',
        message: `Draf perubahan situs "${updatedSite.name}" (${updatedSite.hostname}) tersimpan.`,
      })
    );
  }

  return events;
}

export function appendAuditLogs(
  existingLogs: AutoPostLog[],
  newEntries: AutoPostLog[],
  maxItems: number = MAX_STORED_LOGS
): AutoPostLog[] {
  if (newEntries.length === 0) return existingLogs;
  const seen = new Set<string>();
  const merged: AutoPostLog[] = [];
  for (const item of [...newEntries, ...existingLogs]) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    merged.push(item);
    if (merged.length >= maxItems) break;
  }
  return merged;
}

export function inferActionTypeFromLegacyLog(log: AutoPostLog): AuditActionType {
  if (log.actionType) return log.actionType;
  if (log.trigger === 'webhook') return 'webhook_triggered';
  if (log.trigger === 'cron' || log.trigger === 'manual_run') return 'autopost_published';
  const msg = (log.message || '').toLowerCase();
  if (msg.includes('template')) return 'template_changed';
  if (msg.includes('seo') || msg.includes('canonical') || msg.includes('open graph')) {
    return 'seo_updated';
  }
  if (msg.includes('pembayaran') || msg.includes('payment') || msg.includes('qris') || msg.includes('tripay')) {
    return 'payment_updated';
  }
  if (msg.includes('artikel') || msg.includes('post')) return 'post_created';
  if (msg.includes('produk') || msg.includes('product')) return 'product_created';
  if (msg.includes('draf') || msg.includes('draft')) return 'site_draft_saved';
  return 'site_published';
}

export function normalizeAuditLogForDisplay(
  log: AutoPostLog,
  lang: Language = 'id',
  siteNameLookup?: Map<string, string>
): NormalizedAuditLogItem {
  const actionType = inferActionTypeFromLegacyLog(log);
  return {
    id: log.id,
    actionType,
    actionLabel: getAuditActionLabel(actionType, lang),
    category: getAuditActionCategory(actionType),
    siteId: log.siteId,
    siteHostname: log.siteHostname,
    siteName: log.siteName || siteNameLookup?.get(log.siteId) || log.siteHostname,
    actorEmail:
      log.actorEmail ||
      (log.trigger === 'cron'
        ? 'Cloudflare Cron'
        : log.trigger === 'webhook'
          ? 'Webhook API'
          : 'Workspace Owner'),
    trigger: log.trigger,
    outcome: log.outcome,
    message: log.message,
    executedAt: log.executedAt,
  };
}

export function filterAuditLogs(
  items: NormalizedAuditLogItem[],
  options: {
    category?: AuditLogCategory;
    siteId?: string;
    query?: string;
  } = {}
): NormalizedAuditLogItem[] {
  const category = options.category ?? 'all';
  const siteId = options.siteId?.trim() || '';
  const query = options.query?.trim().toLowerCase() || '';

  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (siteId && item.siteId !== siteId) return false;
    if (!query) return true;
    const haystack = [
      item.actionLabel,
      item.actionType,
      item.siteName,
      item.siteHostname,
      item.actorEmail,
      item.message,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });
}
