import { NextRequest, NextResponse } from 'next/server';
import { getActiveCloudflareEnv } from '@/lib/cloudflareContext';

async function readEnvString(key: string): Promise<string> {
  const cfEnv = await getActiveCloudflareEnv();
  const fromCf = cfEnv && typeof cfEnv[key] === 'string' ? (cfEnv[key] as string).trim() : '';
  if (fromCf) return fromCf;
  return typeof process.env[key] === 'string' ? process.env[key]!.trim() : '';
}

function safeJsonForInlineScript(payload: unknown): string {
  return JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function renderPopupCallbackHtml(payload: Record<string, unknown>, title: string, message: string) {
  const serialized = safeJsonForInlineScript(payload);
  const safeTitle = title.replace(/[<>&"]/g, '');
  const safeMsg = message.replace(/[<>&"]/g, '');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0b0d11; color: #f1f5f9; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 420px; width: 100%; background: #14171f; border: 1px solid #262b36; border-radius: 12px; padding: 20px; text-align: center; }
    h1 { font-size: 16px; margin: 0 0 8px; }
    p { font-size: 13px; color: #94a3b8; margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>${safeMsg}</p>
  </div>
  <script>
    (function () {
      var data = ${serialized};
      try {
        if (window.opener && typeof window.opener.postMessage === 'function') {
          window.opener.postMessage(data, '*');
          setTimeout(function () { window.close(); }, 180);
          return;
        }
      } catch (e) {}
    })();
  </script>
</body>
</html>`;
}

/**
 * GitHub OAuth Popup Callback Handler.
 * Exchanges the authorization code server-side using GITHUB_OAUTH_CLIENT_SECRET,
 * fetches the user's Personal profile + authorized Organizations, and returns them
 * cleanly via window.opener.postMessage before closing the popup.
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code')?.trim() ?? '';
  const state = req.nextUrl.searchParams.get('state')?.trim() ?? '';
  const oauthError = req.nextUrl.searchParams.get('error_description') || req.nextUrl.searchParams.get('error');

  if (oauthError) {
    return new NextResponse(
      renderPopupCallbackHtml(
        { type: 'VZ_GITHUB_OAUTH_ERROR', error: oauthError, state },
        'Autentikasi GitHub Dibatalkan',
        'Jendela ini akan tertutup otomatis.'
      ),
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
    );
  }

  if (!code) {
    return new NextResponse(
      renderPopupCallbackHtml(
        { type: 'VZ_GITHUB_OAUTH_ERROR', error: 'Kode otorisasi GitHub tidak ditemukan.', state },
        'Kode Tidak Valid',
        'Silakan tutup jendela ini dan ulangi koneksi GitHub dari Code Studio.'
      ),
      { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const clientId = await readEnvString('GITHUB_OAUTH_CLIENT_ID');
    const clientSecret = await readEnvString('GITHUB_OAUTH_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      return new NextResponse(
        renderPopupCallbackHtml(
          {
            type: 'VZ_GITHUB_OAUTH_ERROR',
            error: 'GITHUB_OAUTH_CLIENT_ID atau GITHUB_OAUTH_CLIENT_SECRET belum dikonfigurasi di server.',
            state,
          },
          'Konfigurasi OAuth Belum Lengkap',
          'Silakan periksa environment server atau gunakan Personal Access Token (PAT).'
        ),
        { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
      );
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'User-Agent': 'VZ-Code-Studio',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        state,
      }),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      scope?: string;
      error_description?: string;
      error?: string;
    };

    if (!tokenRes.ok || !tokenJson.access_token) {
      const reason = tokenJson.error_description || tokenJson.error || 'Gagal menukar kode OAuth GitHub.';
      return new NextResponse(
        renderPopupCallbackHtml(
          { type: 'VZ_GITHUB_OAUTH_ERROR', error: reason, state },
          'Gagal Terhubung ke GitHub',
          'Tutup jendela ini dan coba lagi.'
        ),
        { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
      );
    }

    const accessToken = tokenJson.access_token;
    const ghHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'VZ-Code-Studio',
    };

    const [userRes, orgsRes] = await Promise.all([
      fetch('https://api.github.com/user', { headers: ghHeaders }),
      fetch('https://api.github.com/user/orgs?per_page=100', { headers: ghHeaders }),
    ]);

    const rawUser = userRes.ok
      ? ((await userRes.json()) as { login?: string; name?: string; avatar_url?: string; html_url?: string })
      : {};
    const rawOrgs = orgsRes.ok
      ? ((await orgsRes.json()) as Array<{ login: string; avatar_url?: string; description?: string | null }>)
      : [];

    const payload = {
      type: 'VZ_GITHUB_OAUTH_SUCCESS',
      state,
      token: accessToken,
      scope: tokenJson.scope || 'repo read:org read:user',
      user: {
        login: rawUser.login || '',
        name: rawUser.name || rawUser.login || '',
        avatarUrl: rawUser.avatar_url || '',
        htmlUrl: rawUser.html_url || '',
      },
      orgs: Array.isArray(rawOrgs)
        ? rawOrgs.map((org) => ({
            login: org.login,
            avatarUrl: org.avatar_url || '',
            description: org.description || '',
          }))
        : [],
    };

    return new NextResponse(
      renderPopupCallbackHtml(
        payload,
        'GitHub Berhasil Terhubung',
        'Sesi akun Personal & Organisasi telah dikirim ke VZ Code Studio. Jendela ini akan tertutup otomatis.'
      ),
      { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
    );
  } catch {
    return new NextResponse(
      renderPopupCallbackHtml(
        { type: 'VZ_GITHUB_OAUTH_ERROR', error: 'Terjadi kesalahan jaringan saat autentikasi GitHub.', state },
        'Kesalahan Koneksi GitHub',
        'Silakan tutup jendela ini dan coba kembali.'
      ),
      { status: 500, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
    );
  }
}
