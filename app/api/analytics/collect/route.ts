import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';
import { canActorViewSite } from '@/lib/tenantVisibility';
import type { AnalyticsEventRecord } from '@/lib/types';

const ALLOWED_EVENTS = new Set<AnalyticsEventRecord['eventType']>([
  'pageview',
  'cta_click',
  'article_read',
  'cart_add',
  'checkout_start',
  'rss_hit',
]);

function detectDevice(userAgent: string): AnalyticsEventRecord['device'] {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return 'tablet';
  if (/mobile|android|iphone/.test(ua)) return 'mobile';
  return 'desktop';
}

function normalizeReferrerHost(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'direct') return 'direct';
  if (/^[a-z0-9.-]+$/i.test(trimmed)) return trimmed.toLowerCase().slice(0, 80);
  try {
    const u = new URL(trimmed);
    return u.hostname.toLowerCase().slice(0, 80) || 'direct';
  } catch {
    return 'direct';
  }
}

/**
 * Privacy-first, cookie-free first-party analytics beacon.
 * Stores no cookies, IP addresses, or personal fingerprints.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      siteId?: string;
      path?: string;
      referrer?: string;
      device?: AnalyticsEventRecord['device'];
      eventType?: AnalyticsEventRecord['eventType'];
    };

    const siteId = String(body.siteId ?? '').trim();
    if (!siteId) {
      return NextResponse.json({ error: 'siteId wajib diisi.' }, { status: 400 });
    }

    const store = readWorkspaceStore();
    const siteIndex = store.sites.findIndex((s) => s.id === siteId && !s.deletedAt);
    if (siteIndex === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const site = store.sites[siteIndex];
    if (site.status !== 'published') {
      const actor = await resolveRequestActor(req);
      if (!canActorViewSite(site, actor)) {
        return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
      }
    }

    if (site.analyticsConfig && site.analyticsConfig.enabled === false) {
      return NextResponse.json({ ok: true, recorded: false, reason: 'disabled' });
    }

    const eventType: AnalyticsEventRecord['eventType'] =
      body.eventType && ALLOWED_EVENTS.has(body.eventType)
        ? body.eventType
        : 'pageview';

    const rawPath = String(body.path ?? '/').trim();
    const cleanPath = (rawPath.startsWith('/') ? rawPath : `/${rawPath}`).slice(0, 120);
    const referrer = normalizeReferrerHost(
      String(body.referrer ?? req.headers.get('referer') ?? 'direct')
    );
    const device: AnalyticsEventRecord['device'] =
      body.device === 'desktop' || body.device === 'mobile' || body.device === 'tablet'
        ? body.device
        : detectDevice(req.headers.get('user-agent') ?? '');

    const record: AnalyticsEventRecord = {
      id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      siteId,
      hostname: site.hostname,
      path: cleanPath,
      referrer,
      device,
      eventType,
      timestamp: new Date().toISOString(),
    };

    store.analyticsEvents = [...(store.analyticsEvents ?? []), record].slice(-5000);
    if (eventType === 'pageview') {
      store.sites[siteIndex] = {
        ...site,
        monthlyViews: (site.monthlyViews || 0) + 1,
      };
    }

    writeWorkspaceStore(store);

    return NextResponse.json({ ok: true, recorded: true, event: record }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Gagal mencatat event analytics.' },
      { status: 400 }
    );
  }
}
