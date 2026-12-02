import { NextRequest, NextResponse } from 'next/server';
import { buildPortalWebManifest } from '@/lib/pwaManifest';

export const dynamic = 'force-dynamic';

/**
 * GET /api/pwa-manifest?portal=builder|business|blog
 * Serves a dynamic W3C Web App Manifest tailored to the active portal domain
 * (builder.vz.gay, business.vz.gay, or go-blog.vz.gay).
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const portalQuery = searchParams.get('portal');
  const hostHeader =
    req.headers.get('x-vz-portal-host') ||
    req.headers.get('x-forwarded-host') ||
    req.headers.get('host') ||
    'builder.vz.gay';

  const manifest = buildPortalWebManifest({
    portalQuery,
    hostHeader,
  });

  return new NextResponse(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
      Vary: 'Host, X-Forwarded-Host, X-VZ-Portal-Host',
    },
  });
}
