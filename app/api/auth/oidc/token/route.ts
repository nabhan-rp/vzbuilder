import { NextRequest, NextResponse } from 'next/server';
import {
  buildMediaSessionSetCookieHeader,
  createSignedMediaSessionCookieValue,
  isLocalPreviewHost,
  isSameOriginRequest,
  resolveServerVzAccountsSettings,
} from '@/lib/auth0ServerAuth';
import {
  DEFAULT_VZ_TOKEN_PATH,
  extractDualIdentityFromClaims,
  fetchVzUserinfoProfile,
  verifyVzOidcJwt,
} from '@/lib/vzOidcServer';

const ALLOWED_PORTAL_HOSTS = new Set([
  'builder.vz.gay',
  'business.vz.gay',
  'go-blog.vz.gay',
]);

function isAllowedRedirectUri(rawRedirectUri: string, req: NextRequest): boolean {
  try {
    const parsed = new URL(rawRedirectUri);
    const reqHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const targetHost = parsed.host.toLowerCase();
    const targetHostname = parsed.hostname.toLowerCase();

    if (ALLOWED_PORTAL_HOSTS.has(targetHostname)) {
      return parsed.protocol === 'https:';
    }
    if (isLocalPreviewHost(targetHostname)) {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
    if (reqHost && targetHost === reqHost) {
      return parsed.protocol === 'https:' || isLocalPreviewHost(targetHostname);
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * POST /api/auth/oidc/token
 * Exchanges an OIDC PKCE (S256) authorization code with `https://accounts.vz.gay/oauth/token`
 * (preferring the zero-latency Cloudflare Service Binding `VZACCOUNTS` when bound),
 * verifies the returned JWT against JWKS, and mints the signed host-scoped session cookie.
 */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json(
      { ok: false, error: 'Origin permintaan tidak valid.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: {
    code?: unknown;
    codeVerifier?: unknown;
    redirectUri?: unknown;
    clientId?: unknown;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Format permintaan tidak valid.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const codeVerifier = typeof body.codeVerifier === 'string' ? body.codeVerifier.trim() : '';
  const redirectUri = typeof body.redirectUri === 'string' ? body.redirectUri.trim() : '';

  if (
    !code ||
    code.length > 512 ||
    !codeVerifier ||
    codeVerifier.length < 32 ||
    codeVerifier.length > 256 ||
    !redirectUri ||
    !isAllowedRedirectUri(redirectUri, req)
  ) {
    return NextResponse.json(
      { ok: false, error: 'Parameter pertukaran token PKCE tidak valid.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { issuerUrl, clientId, clientSecret, vzAccountsBinding } =
    await resolveServerVzAccountsSettings();
  const effectiveClientId =
    typeof body.clientId === 'string' && body.clientId.trim()
      ? body.clientId.trim().slice(0, 128)
      : clientId;

  const form = new URLSearchParams();
  form.set('grant_type', 'authorization_code');
  form.set('code', code);
  form.set('redirect_uri', redirectUri);
  form.set('client_id', effectiveClientId);
  form.set('code_verifier', codeVerifier);
  if (clientSecret) {
    form.set('client_secret', clientSecret);
  }

  const tokenUrl = `${issuerUrl}${DEFAULT_VZ_TOKEN_PATH}`;
  const tokenReqInit: RequestInit = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: form.toString(),
    cache: 'no-store',
  };

  let tokenRes: Response | null = null;
  if (vzAccountsBinding) {
    try {
      tokenRes = await vzAccountsBinding.fetch(tokenUrl, tokenReqInit);
    } catch {
      tokenRes = null;
    }
  }
  if (!tokenRes) {
    try {
      tokenRes = await fetch(tokenUrl, tokenReqInit);
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Tidak dapat menghubungi layanan Akun VZ saat ini.' },
        { status: 502, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  }

  const tokenPayload = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    id_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!tokenRes.ok || !tokenPayload.access_token) {
    return NextResponse.json(
      {
        ok: false,
        error:
          tokenPayload.error_description ||
          'Kode otorisasi tidak valid atau sudah kedaluwarsa. Silakan masuk ulang.',
      },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Verify the JWT cryptographically against JWKS (`VZACCOUNTS` binding or HTTPS)
  const primaryJwt = tokenPayload.id_token || tokenPayload.access_token;
  const verifiedJwt = await verifyVzOidcJwt(primaryJwt, {
    issuer: issuerUrl,
    expectedAudience: effectiveClientId,
    jwksFetcher: vzAccountsBinding,
  });

  if (!verifiedJwt.ok) {
    return NextResponse.json(
      { ok: false, error: 'Tanda tangan token Akun VZ tidak valid.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let profile: Record<string, unknown> = { ...verifiedJwt.claims };
  let identity = verifiedJwt.identity;

  if (!identity.primaryEmail || !identity.vzMail) {
    const userinfo = await fetchVzUserinfoProfile(tokenPayload.access_token, {
      issuer: issuerUrl,
      fetcher: vzAccountsBinding,
    });
    if (userinfo) {
      profile = { ...profile, ...userinfo };
      identity = extractDualIdentityFromClaims(profile);
    }
  }

  const email = identity.primaryEmail || identity.vzMail || '';
  const name =
    (typeof profile.name === 'string' && profile.name.trim()) ||
    (typeof profile.preferred_username === 'string' && profile.preferred_username.trim()) ||
    email ||
    'Anggota VZ';

  const res = NextResponse.json(
    {
      ok: true,
      accessToken: tokenPayload.id_token || tokenPayload.access_token,
      idToken: tokenPayload.id_token,
      expiresIn: typeof tokenPayload.expires_in === 'number' ? tokenPayload.expires_in : 3600,
      profile: {
        sub: identity.vzSub || verifiedJwt.claims.sub,
        legacy_auth0_sub: identity.legacyAuth0Sub || undefined,
        email: identity.primaryEmail || email,
        vz_mail: identity.vzMail || undefined,
        vz_mail_activated: Boolean(profile.vz_mail_activated),
        preferred_username:
          typeof profile.preferred_username === 'string'
            ? profile.preferred_username
            : undefined,
        name,
        picture: typeof profile.picture === 'string' ? profile.picture : undefined,
        email_verified: Boolean(profile.email_verified),
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );

  if (email) {
    const cookieValue = await createSignedMediaSessionCookieValue({
      email,
      name,
      sub: identity.vzSub || verifiedJwt.claims.sub,
      legacySub: identity.legacyAuth0Sub ?? null,
      vzMail: identity.vzMail ?? null,
    });
    res.headers.append('Set-Cookie', buildMediaSessionSetCookieHeader(cookieValue, req));
  }

  return res;
}
