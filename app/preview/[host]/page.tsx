import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { TenantSiteRenderer } from '@/components/TenantSiteRenderer';
import { buildTenantSeoMetadata } from '@/lib/seoEngine';
import { findSiteByHostnameFromEdge } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

async function loadTenantForPreview(decodedHost: string) {
  const reqHeaders = await headers();
  const isPublicSubdomainTraffic = Boolean(reqHeaders.get('x-vz-tenant-host'));
  return findSiteByHostnameFromEdge(decodedHost, {
    includeDeleted: false,
    includeDrafts: !isPublicSubdomainTraffic,
  });
}

export async function generateMetadata(props: {
  params: Promise<{ host: string }>;
  searchParams: Promise<{ post?: string | string[] }>;
}): Promise<Metadata> {
  const { host } = await props.params;
  const search = await props.searchParams;
  const postSlug = Array.isArray(search.post) ? search.post[0] : search.post;
  const decodedHost = decodeURIComponent(host).toLowerCase();
  const site = await loadTenantForPreview(decodedHost);

  if (!site) {
    return {
      title: `${decodedHost} — Subdomain Tidak Ditemukan · VZ Builder`,
      robots: { index: false, follow: false },
      other: {
        'vz-tenant-status': 'unclaimed',
      },
    };
  }

  const origin = process.env.APP_URL || `https://${site.hostname}`;
  const seo = buildTenantSeoMetadata(site, { postSlug, origin });

  return {
    title: seo.title,
    description: seo.description,
    applicationName: seo.siteName,
    alternates: {
      canonical: seo.canonicalUrl,
    },
    icons: {
      icon: [{ url: seo.favicon.url, type: 'image/png' }],
      shortcut: seo.favicon.url,
      apple: [{ url: seo.favicon.url, type: 'image/png' }],
    },
    openGraph: {
      title: seo.title,
      description: seo.description,
      url: seo.canonicalUrl,
      siteName: seo.siteName,
      locale: seo.locale,
      type: seo.ogType,
      ...(seo.ogType === 'article' && seo.publishedTime
        ? {
            publishedTime: seo.publishedTime,
            modifiedTime: seo.modifiedTime,
            authors: seo.authorName ? [seo.authorName] : undefined,
            tags: seo.tags,
          }
        : {}),
      images: [
        {
          url: seo.ogImage.url,
          secureUrl: seo.ogImage.url,
          width: seo.ogImage.width,
          height: seo.ogImage.height,
          type: seo.ogImage.mimeType,
          alt: seo.ogImage.alt,
        },
      ],
    },
    twitter: {
      card: seo.twitterCard,
      title: seo.title,
      description: seo.description,
      images: [
        {
          url: seo.ogImage.url,
          alt: seo.ogImage.alt,
        },
      ],
    },
    other: {
      'theme-color': seo.themeColor,
      'vz-tenant-status': 'active',
    },
  };
}

export default async function TenantPreviewPage(props: {
  params: Promise<{ host: string }>;
  searchParams: Promise<{ post?: string | string[] }>;
}) {
  const { host } = await props.params;
  const search = await props.searchParams;
  const postSlug = Array.isArray(search.post) ? search.post[0] : search.post;
  const decodedHost = decodeURIComponent(host).toLowerCase();
  const site = await loadTenantForPreview(decodedHost);

  if (!site) {
    notFound();
  }

  const origin = process.env.APP_URL || `https://${site.hostname}`;
  const seo = buildTenantSeoMetadata(site, { postSlug, origin });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(seo.jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <TenantSiteRenderer site={site} initialPostSlug={postSlug} />
    </>
  );
}
