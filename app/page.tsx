import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { BuilderShell } from '@/components/BuilderShell';
import { resolveAuth0Config } from '@/lib/auth0Helpers';
import {
  buildPortalJsonLd,
  resolvePortalBrandFromHostHeader,
} from '@/lib/serviceBrand';
import { hydrateWorkspaceStoreFromEdge } from '@/lib/serverStore';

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
  const canonicalOrigin = brand.canonicalUrl.replace(/\/+$/, '');
  const absoluteOgUrl = `${canonicalOrigin}${brand.ogImagePath}`;
  const absoluteLogoUrl = `${canonicalOrigin}${brand.logoPath}`;
  const absolutePngIconUrl = `${canonicalOrigin}${brand.faviconPngPath}&size=64`;
  const absoluteAppleIconUrl = `${canonicalOrigin}${brand.faviconPngPath}&size=180`;

  return {
    metadataBase: new URL(brand.canonicalUrl),
    title: brand.pageTitle,
    description: brand.seoDescription,
    applicationName: brand.brandName,
    keywords: brand.keywords,
    alternates: {
      canonical: brand.canonicalUrl,
    },
    icons: {
      icon: [
        { url: absolutePngIconUrl, sizes: '64x64', type: 'image/png' },
        { url: absoluteLogoUrl, sizes: '512x512', type: 'image/jpeg' },
      ],
      shortcut: absolutePngIconUrl,
      apple: [{ url: absoluteAppleIconUrl, sizes: '180x180', type: 'image/png' }],
    },
    openGraph: {
      title: brand.pageTitle,
      description: brand.seoDescription,
      url: brand.canonicalUrl,
      siteName: `${brand.brandName} · vz.gay`,
      type: 'website',
      locale: 'id_ID',
      alternateLocale: 'en_US',
      images: [
        {
          url: absoluteOgUrl,
          secureUrl: absoluteOgUrl,
          width: 1200,
          height: 630,
          type: 'image/jpeg',
          alt: brand.ogImageAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: brand.pageTitle,
      description: brand.seoDescription,
      images: [
        {
          url: absoluteOgUrl,
          alt: brand.ogImageAlt,
        },
      ],
    },
    other: {
      'theme-color': brand.themeColor,
    },
  };
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: PageSearchParams;
}) {
  const rawStore = await hydrateWorkspaceStoreFromEdge();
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
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <BuilderShell
        initialData={store}
        initialHostHeader={hostHeader}
        auth0Config={auth0Config}
      />
    </>
  );
}
