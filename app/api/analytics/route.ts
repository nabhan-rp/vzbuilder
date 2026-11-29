import { NextRequest, NextResponse } from 'next/server';
import {
  aggregateSiteAnalytics,
  buildAnalyticsCsv,
  DEFAULT_ANALYTICS_CONFIG,
} from '@/lib/analyticsEngine';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { hydrateWorkspaceStoreFromEdge } from '@/lib/serverStore';
import { canActorViewSite } from '@/lib/tenantVisibility';

export async function GET(req: NextRequest) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk melihat analitik situs.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const siteId = req.nextUrl.searchParams.get('siteId')?.trim();
  const rawRange = Number(req.nextUrl.searchParams.get('range') || 7);
  const rangeDays: 7 | 30 | 90 =
    rawRange === 90 ? 90 : rawRange === 30 ? 30 : 7;
  const format = req.nextUrl.searchParams.get('format') ?? 'json';

  if (!siteId) {
    return NextResponse.json(
      { error: 'Parameter siteId wajib disertakan.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const store = await hydrateWorkspaceStoreFromEdge(actor.email);
  const site = store.sites.find((s) => s.id === siteId && !s.deletedAt);
  if (!site) {
    return NextResponse.json(
      { error: 'Situs tidak ditemukan.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!canActorViewSite(site, actor)) {
    return NextResponse.json(
      { error: 'Akses ditolak. Hanya pemilik atau kolaborator situs yang dapat mengakses analitik.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const summary = aggregateSiteAnalytics(
    site,
    store.analyticsEvents ?? [],
    rangeDays
  );

  if (format === 'csv') {
    const csv = buildAnalyticsCsv(site.hostname, summary);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="analytics-${site.slug}-${rangeDays}d.csv"`,
        'Cache-Control': 'private, no-store',
      },
    });
  }

  return NextResponse.json(
    {
      siteId,
      hostname: site.hostname,
      monthlyViews: site.monthlyViews,
      analyticsConfig: site.analyticsConfig ?? DEFAULT_ANALYTICS_CONFIG,
      summary,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
