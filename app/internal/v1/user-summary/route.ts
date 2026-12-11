import { NextRequest, NextResponse } from 'next/server';
import { hasAnyBoundD1 } from '@/lib/d1Router';
import type { DualIdentityContext } from '@/lib/identityOwnership';
import {
  computeUserServiceSummaryFromStore,
  normalizeInternalSummaryServiceId,
  queryUserServiceSummaryFromD1,
} from '@/lib/internalUserSummary';
import { getCloudflareBindings, readWorkspaceStore } from '@/lib/serverStore';
import { constantTimeSecretEqual } from '@/lib/vzOidcServer';

export const dynamic = 'force-dynamic';

const INTERNAL_NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

async function resolveExpectedInternalSecret(): Promise<string> {
  try {
    const mod = await import('@opennextjs/cloudflare');
    if (typeof mod.getCloudflareContext === 'function') {
      const ctx = await mod.getCloudflareContext({ async: true });
      const cfEnv = ctx?.env as Record<string, unknown> | undefined;
      if (typeof cfEnv?.INTERNAL_RPC_SECRET === 'string' && cfEnv.INTERNAL_RPC_SECRET.trim()) {
        return cfEnv.INTERNAL_RPC_SECRET.trim();
      }
    }
  } catch {
    // Non-Cloudflare runtime fallback
  }
  return (process.env.INTERNAL_RPC_SECRET ?? '').trim();
}

/**
 * Internal Read-Only User Summary Endpoint for `myaccount.vz.gay` (`vzdashboard`).
 *
 * GET /internal/v1/user-summary?serviceId=<builder|go-blog|business>&domain=<domain>
 * Headers:
 * - X-VZ-Internal-Secret: shared internal RPC secret (constant-time verified)
 * - X-VZ-User-Sub: Akun VZ OIDC `sub`
 * - X-VZ-Legacy-Sub: legacy Auth0 `sub` (if migrated)
 * - X-VZ-User-Email: primary email
 * - X-VZ-Mail / X-VZ-User-VzMail: active `@imy.li` VZ Mail address
 */
export async function GET(req: NextRequest) {
  const expectedSecret = await resolveExpectedInternalSecret();
  const providedSecret = req.headers.get('x-vz-internal-secret') ?? '';

  if (!expectedSecret || !constantTimeSecretEqual(expectedSecret, providedSecret)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized internal request.' },
      { status: 401, headers: INTERNAL_NO_CACHE_HEADERS }
    );
  }

  const serviceId = normalizeInternalSummaryServiceId(
    req.nextUrl.searchParams.get('serviceId')
  );

  const identity: DualIdentityContext = {
    vzSub: req.headers.get('x-vz-user-sub')?.trim() || null,
    legacyAuth0Sub: req.headers.get('x-vz-legacy-sub')?.trim() || null,
    primaryEmail: req.headers.get('x-vz-user-email')?.trim() || null,
    vzMail:
      req.headers.get('x-vz-mail')?.trim() ||
      req.headers.get('x-vz-user-vzmail')?.trim() ||
      null,
  };

  try {
    const { d1 } = await getCloudflareBindings();
    if (d1 && hasAnyBoundD1(d1)) {
      const summary = await queryUserServiceSummaryFromD1(d1, serviceId, identity);
      return NextResponse.json(summary, {
        status: 200,
        headers: INTERNAL_NO_CACHE_HEADERS,
      });
    }

    const fallbackSummary = computeUserServiceSummaryFromStore(
      readWorkspaceStore(),
      serviceId,
      identity
    );
    return NextResponse.json(fallbackSummary, {
      status: 200,
      headers: INTERNAL_NO_CACHE_HEADERS,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Failed to compute user activity summary.' },
      { status: 500, headers: INTERNAL_NO_CACHE_HEADERS }
    );
  }
}
