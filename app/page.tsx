import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { BuilderShell } from '@/components/BuilderShell';
import { resolveAuth0Config } from '@/lib/auth0Helpers';
import {
  isLocalPreviewHost,
  verifyMediaSessionFromCookieHeader,
} from '@/lib/auth0ServerAuth';
import { PORTAL_SHORT_NAMES, withPwaAssetVersion } from '@/lib/pwaManifest';
import {
  buildPortalJsonLd,
  resolvePortalBrandFromHostHeader,
} from '@/lib/serviceBrand';
import {
  buildDualIdentityCandidates,
  canIdentityViewSite,
  matchesDualIdentityOwnership,
  type DualIdentityContext,
} from '@/lib/identityOwnership';
import { hydrateWorkspaceStoreFromEdge } from '@/lib/serverStore';
import type { SiteProject, WorkspaceStoreData } from '@/lib/types';

export const dynamic = 'force-dynamic';

type PageSearchParams = Promise<{ host?: string | string[] }>;

function canActorViewSiteSsr(site: SiteProject, identity: DualIdentityContext): boolean {
  return canIdentityViewSite(site, identity);
}

const EMPTY_WORKSPACE_STORE: WorkspaceStoreData = {
  sites: [],
  jobs: [],
  logs: [],
  media: [],
  mediaFolders: [],
  shortlinks: [],
  abuseReports: [],
  legalConsents: [],
};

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
  const icon64 = withPwaAssetVersion(brand.pwaIcon64Path);
  const icon192 = withPwaAssetVersion(brand.pwaIcon192Path);
  const icon512 = withPwaAssetVersion(brand.pwaIcon512Path);
  const apple180 = withPwaAssetVersion(brand.pwaIcon180Path);
  const shortAppTitle = PORTAL_SHORT_NAMES[brand.service];

  return {
    metadataBase: new URL(brand.canonicalUrl),
    title: brand.pageTitle,
    description: brand.seoDescription,
    applicationName: brand.brandName,
    manifest: `/api/pwa-manifest?portal=${brand.service}`,
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: shortAppTitle,
    },
    keywords: brand.keywords,
    alternates: {
      canonical: brand.canonicalUrl,
    },
    icons: {
      icon: [
        { url: icon64, sizes: '64x64', type: 'image/png' },
        { url: icon192, sizes: '192x192', type: 'image/png' },
        { url: icon512, sizes: '512x512', type: 'image/png' },
      ],
      shortcut: icon64,
      apple: [{ url: apple180, sizes: '180x180', type: 'image/png' }],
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
  const headerList = await headers();
  const auth0Config = resolveAuth0Config();
  const hostHeader = await resolveRequestHostHeader(searchParams);
  const brand = resolvePortalBrandFromHostHeader(hostHeader);
  const jsonLd = buildPortalJsonLd(brand);

  const isLocalPreview = isLocalPreviewHost(hostHeader);

  let store: WorkspaceStoreData = EMPTY_WORKSPACE_STORE;

  if (isLocalPreview) {
    const rawStore = await hydrateWorkspaceStoreFromEdge();
    store = {
      ...rawStore,
      sites: rawStore.sites.filter((s) => !s.deletedAt),
      media: (rawStore.media ?? []).filter((m) => !m.deletedAt),
    };
  } else {
    const cookieHeader = headerList.get('cookie');
    const session = await verifyMediaSessionFromCookieHeader(cookieHeader, hostHeader);
    if (session?.email) {
      const sessionIdentity: DualIdentityContext = {
        vzSub: session.sub ?? null,
        legacyAuth0Sub: session.legacySub ?? null,
        primaryEmail: session.email.trim().toLowerCase(),
        vzMail: session.vzMail ?? null,
      };
      const candidates = buildDualIdentityCandidates(sessionIdentity);
      const rawStore = await hydrateWorkspaceStoreFromEdge(sessionIdentity);
      const scopedSites = rawStore.sites.filter(
        (s) => !s.deletedAt && canActorViewSiteSsr(s, sessionIdentity)
      );
      const scopedSiteIds = new Set(scopedSites.map((s) => s.id));
      const scopedMedia = (rawStore.media ?? []).filter(
        (m) =>
          !m.deletedAt &&
          matchesDualIdentityOwnership({ ownerEmail: m.ownerEmail }, sessionIdentity)
      );
      store = {
        sites: scopedSites,
        jobs: rawStore.jobs.filter((j) => scopedSiteIds.has(j.siteId)),
        logs: rawStore.logs.filter((l) => scopedSiteIds.has(l.siteId)),
        media: scopedMedia,
        mediaFolders: rawStore.mediaFolders ?? [],
        shortlinks: (rawStore.shortlinks ?? []).filter(
          (sl) => !sl.siteId || scopedSiteIds.has(sl.siteId)
        ),
        abuseReports: [],
        legalConsents: (rawStore.legalConsents ?? []).filter((c) =>
          candidates.emails.includes(c.email.trim().toLowerCase())
        ),
      };
    }
  }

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
