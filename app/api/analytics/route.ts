import { NextRequest, NextResponse } from 'next/server';
import {
  aggregateSiteAnalytics,
  buildAnalyticsCsv,
  DEFAULT_ANALYTICS_CONFIG,
} from '@/lib/analyticsEngine';
import { readWorkspaceStore } from '@/lib/serverStore';

export async function GET(req: NextRequest) {
  const siteId = req.nextUrl.searchParams.get('siteId')?.trim();
  const rawRange = Number(req.nextUrl.searchParams.get('range') || 7);
  const rangeDays: 7 | 30 | 90 =
    rawRange === 90 ? 90 : rawRange === 30 ? 30 : 7;
  const format = req.nextUrl.searchParams.get('format') ?? 'json';

  if (!siteId) {
    return NextResponse.json(
      { error: 'Parameter siteId wajib disertakan.' },
      { status: 400 }
    );
  }

  const store = readWorkspaceStore();
  const site = store.sites.find((s) => s.id === siteId);
  if (!site) {
    return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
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
        'Cache-Control': 'no-store',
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
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
