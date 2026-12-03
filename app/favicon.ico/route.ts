import { NextRequest, NextResponse } from 'next/server';
import { PWA_ASSET_VERSION } from '@/lib/pwaManifest';
import { resolvePortalBrandFromHostHeader } from '@/lib/serviceBrand';

export const dynamic = 'force-dynamic';

/**
 * GET /favicon.ico
 * Dynamically redirects each portal host (builder.vz.gay, business.vz.gay, go-blog.vz.gay)
 * to its own crisp 64x64 PNG brand icon so legacy/OS favicon lookups stay portal-isolated.
 */
export async function GET(req: NextRequest) {
  const hostHeader =
    req.headers.get('x-vz-portal-host') ||
    req.headers.get('x-forwarded-host') ||
    req.headers.get('host') ||
    'builder.vz.gay';

  const brand = resolvePortalBrandFromHostHeader(hostHeader);
  const targetUrl = new URL(`${brand.pwaIcon64Path}?v=${PWA_ASSET_VERSION}`, req.url);

  const response = NextResponse.redirect(targetUrl, 307);
  response.headers.set('Cache-Control', 'public, max-age=300, must-revalidate');
  response.headers.set('Vary', 'Host, X-Forwarded-Host, X-VZ-Portal-Host');
  return response;
}
