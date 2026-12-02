import { NextRequest, NextResponse } from 'next/server';
import { getActiveCloudflareEnv } from '@/lib/cloudflareContext';

async function readEnvString(key: string): Promise<string> {
  const cfEnv = await getActiveCloudflareEnv();
  const fromCf = cfEnv && typeof cfEnv[key] === 'string' ? (cfEnv[key] as string).trim() : '';
  if (fromCf) return fromCf;
  const fromProc = typeof process.env[key] === 'string' ? process.env[key]!.trim() : '';
  return fromProc;
}

function resolveCallbackBaseUrl(req: NextRequest, envAppUrl: string): string {
  if (envAppUrl) {
    return envAppUrl.replace(/\/+$/, '');
  }
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`.replace(/\/+$/, '');
  }
  return req.nextUrl.origin.replace(/\/+$/, '');
}

/**
 * Returns the GitHub OAuth authorize URL for Popup-based login.
 * Requests `repo read:org read:user` scopes so users with both Personal & Organization
 * accounts can explicitly select and grant Organization access on GitHub's consent screen.
 */
export async function GET(req: NextRequest) {
  try {
    const clientId = await readEnvString('GITHUB_OAUTH_CLIENT_ID');
    const clientSecret = await readEnvString('GITHUB_OAUTH_CLIENT_SECRET');
    const envAppUrl = await readEnvString('APP_URL');

    const baseUrl = resolveCallbackBaseUrl(req, envAppUrl);
    const callbackUrl = `${baseUrl}/api/github/oauth/callback`;
    const state = req.nextUrl.searchParams.get('state')?.trim() || crypto.randomUUID();
    const forceConsent = req.nextUrl.searchParams.get('prompt') === 'consent';

    const scopes = 'repo read:org read:user';
    const configured = Boolean(clientId && clientSecret);

    if (!configured) {
      return NextResponse.json(
        {
          configured: false,
          url: null,
          clientId: null,
          callbackUrl,
          scopes,
          orgSettingsUrl: 'https://github.com/settings/applications',
          message:
            'GitHub OAuth App belum dikonfigurasi di environment server (GITHUB_OAUTH_CLIENT_ID & GITHUB_OAUTH_CLIENT_SECRET). Anda tetap dapat langsung terhubung menggunakan Personal Access Token (PAT).',
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      scope: scopes,
      state,
      allow_signup: 'true',
    });
    if (forceConsent) {
      params.set('prompt', 'consent');
    }

    const url = `https://github.com/login/oauth/authorize?${params.toString()}`;
    return NextResponse.json(
      {
        configured: true,
        url,
        clientId,
        callbackUrl,
        scopes,
        state,
        orgSettingsUrl: `https://github.com/settings/connections/applications/${encodeURIComponent(clientId)}`,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Gagal menyiapkan URL GitHub OAuth.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
