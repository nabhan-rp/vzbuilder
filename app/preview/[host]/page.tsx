import type { Metadata } from 'next';
import { TenantSiteRenderer } from '@/components/TenantSiteRenderer';
import { buildTenantSeoMetadata } from '@/lib/seoEngine';
import { readWorkspaceStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props: {
  params: Promise<{ host: string }>;
  searchParams: Promise<{ post?: string | string[] }>;
}): Promise<Metadata> {
  const { host } = await props.params;
  const search = await props.searchParams;
  const postSlug = Array.isArray(search.post) ? search.post[0] : search.post;
  const decodedHost = decodeURIComponent(host).toLowerCase();
  const store = readWorkspaceStore();
  const site = store.sites.find(
    (s) => !s.deletedAt && s.hostname.toLowerCase() === decodedHost
  );

  if (!site) {
    return {
      title: `${decodedHost} — Subdomain Tidak Ditemukan · VZ Builder`,
      robots: { index: false, follow: false },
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
  const store = readWorkspaceStore();
  const site = store.sites.find(
    (s) => !s.deletedAt && s.hostname.toLowerCase() === decodedHost
  );

  if (!site) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 bg-[#FAFAFA] dark:bg-[#0B0D11]">
        <div className="max-w-md w-full p-6 rounded-xl bg-white dark:bg-[#13161C] border border-slate-200 dark:border-[#232732] space-y-4 text-center">
          <p className="font-mono text-xs text-blue-600 dark:text-blue-400">
            {decodedHost}
          </p>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Subdomain Belum Terdaftar
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Subdomain ini tersedia untuk diklaim melalui VZ Builder (builder.vz.gay).
          </p>
          <a
            href="https://builder.vz.gay"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            Kembali ke VZ Builder
          </a>
        </div>
      </main>
    );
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
      <TenantSiteRenderer site={site} />
    </>
  );
}
