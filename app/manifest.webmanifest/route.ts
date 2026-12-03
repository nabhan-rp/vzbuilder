import { NextRequest, NextResponse } from 'next/server';
import { buildPortalWebManifest } from '@/lib/pwaManifest';

export const dynamic = 'force-dynamic';

/**
 * GET /manifest.webmanifest
 * Dynamic fallback manifest route that resolves the active portal
 * (builder.vz.gay, business.vz.gay, or go-blog.vz.gay) from request headers
 * so direct requests to /manifest.webmanifest never leak the VZ Builder identity
 * onto Go-Blog or VZ Business.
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
      'Cache-Control': 'public, max-age=60, must-revalidate',
      Vary: 'Host, X-Forwarded-Host, X-VZ-Portal-Host',
    },
  });
}
