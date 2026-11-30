import { NextRequest, NextResponse } from 'next/server';
import { findSiteByHostnameFromEdge } from '@/lib/serverStore';
import { buildSiteRestApiV1Response } from '@/lib/siteAddonsEngine';
import type { SiteRestApiEndpointKey } from '@/lib/types';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ host: string }> }
) {
  const { host } = await context.params;
  const normalizedHost = decodeURIComponent(host).toLowerCase().trim();

  const site = await findSiteByHostnameFromEdge(normalizedHost, {
    includeDeleted: false,
    includeDrafts: false,
  });

  if (!site) {
    return NextResponse.json(
      {
        error: 'TENANT_NOT_FOUND',
        message: `Situs publik "${normalizedHost}" tidak ditemukan.`,
      },
      { status: 404 }
    );
  }

  const rawResource = req.nextUrl.searchParams.get('resource') || 'site_profile';
  const endpoint: SiteRestApiEndpointKey =
    rawResource === 'posts' ||
    rawResource === 'products' ||
    rawResource === 'reviews' ||
    rawResource === 'tickets'
      ? rawResource
      : 'site_profile';

  const providedKey =
    req.headers.get('x-api-key')?.trim() ||
    req.nextUrl.searchParams.get('api_key')?.trim() ||
    '';

  const result = buildSiteRestApiV1Response(site, endpoint, providedKey);
  return NextResponse.json(result.payload, {
    status: result.status,
    headers: {
      'Cache-Control': 'no-store',
    },
  });
}
