import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { BuilderShell } from '@/components/BuilderShell';
import { resolveAuth0Config } from '@/lib/auth0Helpers';
import {
  buildPortalJsonLd,
  resolvePortalBrandFromHostHeader,
} from '@/lib/serviceBrand';
import { readWorkspaceStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

type PageSearchParams = Promise<{ host?: string | string[] }>;

async function resolveRequestHostHeader(searchParams: PageSearchParams): Promise<string> {
  const headerList = await headers();
  const resolvedSearchParams = await searchParams;
  const hostQuery = Array.isArray(resolvedSearchParams.host)
    ? resolvedSearchParams.host[0]
    : resolvedSearchParams.host;

  return (
    hostQuery ||
    headerList.get('x-vz-portal-host') ||
    headerList.get('x-forwarded-host') ||
    headerList.get('host') ||
    'builder.vz.gay'
  );
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: PageSearchParams;
}): Promise<Metadata> {
  const hostHeader = await resolveRequestHostHeader(searchParams);
  const brand = resolvePortalBrandFromHostHeader(hostHeader);

  return {
    title: brand.pageTitle,
    description: brand.seoDescription,
    alternates: {
      canonical: brand.canonicalUrl,
    },
    openGraph: {
      title: brand.pageTitle,
      description: brand.seoDescription,
      url: brand.canonicalUrl,
      siteName: `${brand.brandName} · vz.gay`,
      type: 'website',
      locale: 'id_ID',
      alternateLocale: 'en_US',
    },
    twitter: {
      card: 'summary_large_image',
      title: brand.pageTitle,
      description: brand.seoDescription,
    },
  };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: PageSearchParams;
}) {
  const rawStore = readWorkspaceStore();
  const store = {
    ...rawStore,
    sites: rawStore.sites.filter((s) => !s.deletedAt),
    media: (rawStore.media ?? []).filter((m) => !m.deletedAt),
  };
  const auth0Config = resolveAuth0Config();
  const hostHeader = await resolveRequestHostHeader(searchParams);
  const brand = resolvePortalBrandFromHostHeader(hostHeader);
  const jsonLd = buildPortalJsonLd(brand);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <BuilderShell
        initialData={store}
        initialHostHeader={hostHeader}
        auth0Config={auth0Config}
      />
    </>
  );
}
