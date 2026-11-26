import { NextRequest, NextResponse } from 'next/server';
import {
  buildTenantJsonLd,
  buildTenantRssXml,
  buildTenantSitemapXml,
} from '@/lib/domainRules';
import { readWorkspaceStore } from '@/lib/serverStore';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ host: string }> }
) {
  const { host } = await context.params;
  const normalizedHost = decodeURIComponent(host).toLowerCase().trim();
  const store = readWorkspaceStore();
  const site = store.sites.find((s) => s.hostname.toLowerCase() === normalizedHost);

  if (!site) {
    return NextResponse.json(
      { error: `Subdomain "${normalizedHost}" tidak terdaftar.` },
      { status: 404 }
    );
  }

  const format = req.nextUrl.searchParams.get('format');
  if (format === 'rss') {
    const xml = buildTenantRssXml(site);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=120',
      },
    });
  }

  if (format === 'sitemap') {
    const xml = buildTenantSitemapXml(site);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    });
  }

  return NextResponse.json(
    {
      site,
      jsonLd: buildTenantJsonLd(site),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
