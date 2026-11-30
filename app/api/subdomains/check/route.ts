import { NextRequest, NextResponse } from 'next/server';
import {
  listAllClaimedHostnames,
  purgeExpiredRecycleBinOnServer,
  readWorkspaceStore,
} from '@/lib/serverStore';
import {
  checkSubdomainAvailability,
  evaluateSubdomainFastPathGuard,
  isAllowedWildcardRootDomain,
} from '@/lib/subdomainChecker';
import type { BuilderAccountMode, ServiceType } from '@/lib/types';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' };

function readLocalFallbackClaimedHostnames(): {
  activeHostnames: string[];
  recycledHostnames: string[];
} {
  try {
    const store = readWorkspaceStore();
    const activeHostnames: string[] = [];
    const recycledHostnames: string[] = [];
    for (const s of store.sites) {
      const h = s.hostname.trim().toLowerCase();
      if (!h) continue;
      if (s.deletedAt) {
        recycledHostnames.push(h);
      } else {
        activeHostnames.push(h);
      }
    }
    return { activeHostnames, recycledHostnames };
  } catch {
    return { activeHostnames: [], recycledHostnames: [] };
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const slug = searchParams.get('slug') ?? '';
    const rootDomainRaw = (searchParams.get('rootDomain') ?? '').trim().toLowerCase();

    if (!isAllowedWildcardRootDomain(rootDomainRaw)) {
      return NextResponse.json(
        {
          error:
            'rootDomain tidak valid. Pilih salah satu zona wildcard: kaca.blog, orgz.top, jajanan.online, atau kopi.pw.',
          code: 'INVALID_ROOT_DOMAIN',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const serviceParam = searchParams.get('service');
    const service: ServiceType | undefined =
      serviceParam === 'blog' || serviceParam === 'builder' || serviceParam === 'business'
        ? serviceParam
        : undefined;

    const accountModeParam = searchParams.get('accountMode');
    const accountMode: BuilderAccountMode | undefined =
      accountModeParam === 'business' || accountModeParam === 'personal'
        ? accountModeParam
        : undefined;

    // Stage 1: Fast-Path Synchronous Guard (0 D1/KV subrequests)
    // Rejects invalid slugs, disallowed service-domain pairs, and System Reserved labels (e.g. test.kaca.blog) instantly.
    const fastPathResult = evaluateSubdomainFastPathGuard({
      slug,
      rootDomain: rootDomainRaw,
      service,
      accountMode,
    });
    if (fastPathResult) {
      return NextResponse.json(fastPathResult, {
        status: 200,
        headers: NO_STORE_HEADERS,
      });
    }

    const excludeHostname = searchParams.get('excludeHostname')?.trim() || undefined;
    const bypassBaselineCache = searchParams.get('fresh') === '1';

    // Stage 2: Full Check Preserved with Isolated try/catch Boundaries
    // Keeps Recycle Bin auto-purge & full D1/KV/local hostname inventory without letting transient edge hiccups cause HTTP 500 HTML crashes.
    try {
      await purgeExpiredRecycleBinOnServer();
    } catch {
      // Non-fatal: continue availability verification even if background recycle purge hits a transient edge error
    }

    let activeHostnames: string[] = [];
    let recycledHostnames: string[] = [];
    try {
      const claimed = await listAllClaimedHostnames();
      activeHostnames = claimed.activeHostnames;
      recycledHostnames = claimed.recycledHostnames;
    } catch {
      const localFallback = readLocalFallbackClaimedHostnames();
      activeHostnames = localFallback.activeHostnames;
      recycledHostnames = localFallback.recycledHostnames;
    }

    // Stage 3: Full Internal Duplicate + 14-Day Recycle Hold + Live DNS/HTTP Anti-Flapping Probe
    const result = await checkSubdomainAvailability({
      slug,
      rootDomain: rootDomainRaw,
      service,
      accountMode,
      existingHostnames: activeHostnames,
      recycledHostnames,
      excludeHostname,
      bypassBaselineCache,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch (err) {
    const safeReason =
      err instanceof Error
        ? err.name || 'RuntimeError'
        : 'UnexpectedError';
    return NextResponse.json(
      {
        error: 'Layanan pengecekan subdomain mengalami kendala sementara. Silakan klik Cek Ulang.',
        code: 'SUBDOMAIN_CHECK_INTERNAL_ERROR',
        detail: `Edge handler exception (${safeReason})`,
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
