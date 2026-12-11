import { NextRequest, NextResponse } from 'next/server';

/**
 * GET /api/auth/callback/vz
 * Backwards-compatible OIDC callback alias that forwards authorization code & state
 * parameters to `/auth/callback` on the exact same portal origin.
 */
export async function GET(req: NextRequest) {
  const target = new URL('/auth/callback', req.url);
  target.search = req.nextUrl.search;
  return NextResponse.redirect(target, {
    status: 302,
    headers: { 'Cache-Control': 'no-store' },
  });
}
