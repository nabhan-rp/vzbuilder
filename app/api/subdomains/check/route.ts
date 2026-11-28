import { NextRequest, NextResponse } from 'next/server';
import {
  listAllClaimedHostnames,
  purgeExpiredRecycleBinOnServer,
} from '@/lib/serverStore';
import {
  checkSubdomainAvailability,
  isAllowedWildcardRootDomain,
} from '@/lib/subdomainChecker';
import type { BuilderAccountMode, ServiceType } from '@/lib/types';

export async function GET(req: NextRequest) {
  await purgeExpiredRecycleBinOnServer();

  const { searchParams } = req.nextUrl;
  const slug = searchParams.get('slug') ?? '';
  const rootDomainRaw = (searchParams.get('rootDomain') ?? '').trim().toLowerCase();

  if (!isAllowedWildcardRootDomain(rootDomainRaw)) {
    return NextResponse.json(
      {
        error:
          'rootDomain tidak valid. Pilih salah satu zona wildcard: kaca.blog, orgz.top, jajanan.online, atau kopi.pw.',
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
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

  const excludeHostname = searchParams.get('excludeHostname')?.trim() || undefined;
  const bypassBaselineCache = searchParams.get('fresh') === '1';
  const { activeHostnames, recycledHostnames } = await listAllClaimedHostnames();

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
    headers: { 'Cache-Control': 'no-store' },
  });
}
