import { NextRequest, NextResponse } from 'next/server';
import {
  buildMediaSessionClearCookieHeaders,
  buildMediaSessionSetCookieHeader,
  createSignedMediaSessionCookieValue,
  HOST_MEDIA_SESSION_COOKIE_NAME,
  isLocalPreviewHost,
  isSameOriginRequest,
  MEDIA_SESSION_COOKIE_NAME,
  verifyUserAuth0Request,
} from '@/lib/auth0ServerAuth';

function attachFreshSessionCookies(res: NextResponse, cookieValue: string, req: NextRequest): void {
  const setCookie = buildMediaSessionSetCookieHeader(cookieValue, req);
  res.headers.append('Set-Cookie', setCookie);
  const expired = 'Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';
  // Actively expire legacy un-prefixed cookies from older builds so stale cookies can never collide.
  if (setCookie.startsWith('__Host-')) {
    res.headers.append(
      'Set-Cookie',
      `${HOST_MEDIA_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; ${expired}`
    );
    res.headers.append(
      'Set-Cookie',
      `${HOST_MEDIA_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; ${expired}`
    );
    res.headers.append(
      'Set-Cookie',
      `${MEDIA_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; ${expired}`
    );
    res.headers.append(
      'Set-Cookie',
      `${MEDIA_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; ${expired}`
    );
  } else {
    res.headers.append(
      'Set-Cookie',
      `${MEDIA_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; ${expired}`
    );
  }
}

/**
 * POST /api/auth/session
 * Exchanges a verified Auth0 Bearer token for a signed HttpOnly host-only cookie so
 * browser-native GET requests (<img>, <audio>, PDF preview, "Open in New Tab" on private
 * /api/media/[id]) authenticate cleanly across all Worker isolates without leaking files.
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
      sub: verified.sub,
      legacySub: verified.legacySub,
      vzMail: verified.vzMail,
    });

    const res = NextResponse.json(
      { ok: true, email: verified.email, authenticated: true },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
    attachFreshSessionCookies(res, cookieValue, req);
    return res;
  }

  // Localhost dev preview fallback only when explicit OIDC client override is unconfigured
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const oidcConfigured = Boolean(
    (process.env.NEXT_PUBLIC_VZ_OIDC_CLIENT_ID || process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID || '').trim()
  );
  if (isLocalPreviewHost(host) && !oidcConfigured) {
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
    attachFreshSessionCookies(res, cookieValue, req);
    return res;
  }

  return NextResponse.json(
    { error: 'Token Akun VZ diperlukan untuk membuat sesi media.' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}

/**
 * DELETE /api/auth/session
 * Clears all variants of the signed HttpOnly media session cookie on logout.
 */
export async function DELETE(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: 'Origin tidak valid.' }, { status: 403 });
  }
  const res = NextResponse.json(
    { ok: true, cleared: true },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  for (const header of buildMediaSessionClearCookieHeaders(req)) {
    res.headers.append('Set-Cookie', header);
  }
  return res;
}
