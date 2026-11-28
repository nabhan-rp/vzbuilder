import { NextRequest, NextResponse } from 'next/server';
import {
  buildMediaSessionClearCookieHeader,
  buildMediaSessionSetCookieHeader,
  createSignedMediaSessionCookieValue,
  isLocalPreviewHost,
  isSameOriginRequest,
  verifyUserAuth0Request,
} from '@/lib/auth0ServerAuth';

/**
 * POST /api/auth/session
 * Exchanges a verified Auth0 Bearer token for a signed HttpOnly cookie so browser-native
 * GET requests (<img>, <audio>, PDF preview, "Open in New Tab" on private /api/media/[id])
 * authenticate cleanly for the asset owner without leaking private files to strangers.
 */
export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization');

  if (authHeader) {
    const verified = await verifyUserAuth0Request(req);
    if (!verified.ok) {
      return NextResponse.json(
        { error: verified.error },
        { status: verified.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const cookieValue = await createSignedMediaSessionCookieValue({
      email: verified.email,
      name: verified.name,
    });

    const res = NextResponse.json(
      { ok: true, email: verified.email, authenticated: true },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
    res.headers.set('Set-Cookie', buildMediaSessionSetCookieHeader(cookieValue, req));
    return res;
  }

  // Localhost dev preview fallback only when Auth0 is unconfigured
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const auth0Configured = Boolean((process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID || '').trim());
  if (isLocalPreviewHost(host) && !auth0Configured) {
    const localHeaderEmail = (req.headers.get('x-vz-actor-email') || '').trim().toLowerCase();
    const fallbackEmail =
      localHeaderEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(localHeaderEmail)
        ? localHeaderEmail
        : 'nabhan@vz.gay';
    const cookieValue = await createSignedMediaSessionCookieValue({
      email: fallbackEmail,
      name: fallbackEmail.split('@')[0] || 'Local Owner',
    });
    const res = NextResponse.json(
      { ok: true, email: fallbackEmail, authenticated: true, mode: 'local_preview' },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
    res.headers.set('Set-Cookie', buildMediaSessionSetCookieHeader(cookieValue, req));
    return res;
  }

  return NextResponse.json(
    { error: 'Token Auth0 SSO diperlukan untuk membuat sesi media.' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}

/**
 * DELETE /api/auth/session
 * Clears the signed HttpOnly media session cookie on logout.
 */
export async function DELETE(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: 'Origin tidak valid.' }, { status: 403 });
  }
  const res = NextResponse.json(
    { ok: true, cleared: true },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  res.headers.set('Set-Cookie', buildMediaSessionClearCookieHeader(req));
  return res;
}
