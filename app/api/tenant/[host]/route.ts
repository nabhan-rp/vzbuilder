import { NextRequest, NextResponse } from 'next/server';
import {
  buildTenantJsonLd,
  buildTenantRssXml,
  buildTenantSitemapXml,
} from '@/lib/domainRules';
import { findSiteByHostnameFromEdge } from '@/lib/serverStore';
import { sanitizeSiteForPublicView } from '@/lib/tenantVisibility';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ host: string }> }
) {
  const { host } = await context.params;
  const normalizedHost = decodeURIComponent(host).toLowerCase().trim();

  // Strictly serve published, non-deleted sites only (never leak drafts via /api/tenant/[host])
  const site = await findSiteByHostnameFromEdge(normalizedHost, {
    includeDeleted: false,
    includeDrafts: false,
  });

  if (!site) {
    return NextResponse.json(
      { error: `Subdomain "${normalizedHost}" tidak terdaftar.` },
      {
        status: 404,
        headers: {
          'Cache-Control': 'no-store',
          'X-VZ-Tenant-Status': 'unclaimed',
        },
      }
    );
  }

  const publicSite = sanitizeSiteForPublicView(site, { allowDraftContent: false });

  const format = req.nextUrl.searchParams.get('format');
  if (format === 'rss') {
    const xml = buildTenantRssXml(publicSite);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/rss+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=120',
      },
    });
  }

  if (format === 'sitemap') {
    const xml = buildTenantSitemapXml(publicSite);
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
      site: publicSite,
      jsonLd: buildTenantJsonLd(publicSite),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
