import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { TenantSiteRenderer } from '@/components/TenantSiteRenderer';
import { verifyMediaSessionFromCookieHeader } from '@/lib/auth0ServerAuth';
import { buildTenantSeoMetadata } from '@/lib/seoEngine';
import {
  findClaimedTenantStatusFromEdge,
  findSiteByHostnameFromEdge,
} from '@/lib/serverStore';
import {
  evaluatePreviewSiteAccess,
  sanitizeSiteForPublicView,
  type SiteAccessActor,
} from '@/lib/tenantVisibility';
import type { SiteProject } from '@/lib/types';

export const dynamic = 'force-dynamic';

function isLocalDevHost(rawHost: string | null | undefined): boolean {
  const clean = (rawHost ?? '').split(',')[0].trim().toLowerCase().split(':')[0];
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '::1';
}

async function resolvePreviewActor(
  reqHeaders: Headers,
  isPublicSubdomainTraffic: boolean
): Promise<SiteAccessActor> {
  if (isPublicSubdomainTraffic) {
    return { authenticated: false, email: null, isLocalPreviewFallback: false };
  }

  const hostHeader = reqHeaders.get('x-forwarded-host') || reqHeaders.get('host');
  const cookieHeader = reqHeaders.get('cookie');
  const session = await verifyMediaSessionFromCookieHeader(cookieHeader, hostHeader);
  if (session?.email) {
    return {
      authenticated: true,
      email: session.email,
      identity: {
        vzSub: session.sub ?? null,
        legacyAuth0Sub: session.legacySub ?? null,
        primaryEmail: session.email,
        vzMail: session.vzMail ?? null,
      },
      isLocalPreviewFallback: false,
    };
  }

  // Strictly limit unconfigured local dev preview fallback to localhost without OIDC explicitly configured
  const oidcConfigured = Boolean(
    (process.env.NEXT_PUBLIC_VZ_OIDC_CLIENT_ID || process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID || '').trim()
  );
  if (isLocalDevHost(hostHeader) && !oidcConfigured) {
    return {
      authenticated: true,
      email: 'nabhan@vz.gay',
      identity: { primaryEmail: 'nabhan@vz.gay' },
      isLocalPreviewFallback: true,
    };
  }

  return { authenticated: false, email: null, isLocalPreviewFallback: false };
}

async function loadAuthorizedTenantForPreview(decodedHost: string): Promise<{
  site: SiteProject;
  isDraftPreview: boolean;
  isPublicSubdomainTraffic: boolean;
} | null> {
  const reqHeaders = await headers();
  const isPublicSubdomainTraffic = Boolean(reqHeaders.get('x-vz-tenant-host'));
  const actor = await resolvePreviewActor(reqHeaders, isPublicSubdomainTraffic);

  // Only inspect draft records when a verified owner/collaborator session exists on portal preview
  const candidate = await findSiteByHostnameFromEdge(decodedHost, {
    includeDeleted: false,
    includeDrafts: !isPublicSubdomainTraffic && actor.authenticated,
  });

  const decision = evaluatePreviewSiteAccess(candidate, actor, {
    isPublicSubdomainTraffic,
  });

  if (!decision.allowed || !candidate) {
    return null;
  }

  // Always strip private owner emails, webhook previews, and collab share tokens before rendering.
  // Unpublished posts/products are only included for verified owner/collaborator draft previews.
  const sanitized = sanitizeSiteForPublicView(candidate, {
    allowDraftContent: decision.isDraftPreview,
  });

  return {
    site: sanitized,
    isDraftPreview: decision.isDraftPreview,
    isPublicSubdomainTraffic,
  };
}

export async function generateMetadata(props: {
  params: Promise<{ host: string }>;
  searchParams: Promise<{ post?: string | string[]; page?: string | string[] }>;
}): Promise<Metadata> {
  const { host } = await props.params;
  const search = await props.searchParams;
  const postSlug = Array.isArray(search.post) ? search.post[0] : search.post;
  const pageSlug = Array.isArray(search.page) ? search.page[0] : search.page;
  const decodedHost = decodeURIComponent(host).toLowerCase();
  const resolved = await loadAuthorizedTenantForPreview(decodedHost);

  if (!resolved) {
    const claimStatus = await findClaimedTenantStatusFromEdge(decodedHost);
    if (claimStatus === 'draft' || claimStatus === 'recycled') {
      const statusTag = claimStatus === 'recycled' ? 'claimed-recycled' : 'claimed-draft';
      return {
        title: `${decodedHost} — ${
          claimStatus === 'recycled'
            ? 'Subdomain Ditahan (Recycle Bin)'
            : 'Mode Draf Privat — Subdomain Sudah Diklaim'
        } · VZ Builder`,
        manifest: null,
        robots: { index: false, follow: false },
        other: {
          'vz-tenant-status': statusTag,
        },
      };
    }

    return {
      title: `${decodedHost} — Subdomain Tidak Ditemukan · VZ Builder`,
      manifest: null,
      robots: { index: false, follow: false },
      other: {
        'vz-tenant-status': 'unclaimed',
      },
    };
  }

  const { site, isDraftPreview, isPublicSubdomainTraffic } = resolved;
  const origin = process.env.APP_URL || `https://${site.hostname}`;
  const seo = buildTenantSeoMetadata(site, {
    postSlug,
    pageSlug,
    origin,
    allowDraftPosts: isDraftPreview,
  });

  // Never allow search engines to index /preview/* URLs, private draft previews, or sites marked noIndex
  const shouldNoIndex = isDraftPreview || !isPublicSubdomainTraffic || seo.noIndex;
  const nextOgType: 'website' | 'article' | 'profile' =
    seo.ogType === 'article' || seo.ogType === 'profile' ? seo.ogType : 'website';

  const otherMeta: Record<string, string> = {
    'theme-color': seo.themeColor,
    'vz-tenant-status': isDraftPreview ? 'draft-preview' : 'active',
  };
  if (seo.ogType === 'product') {
    otherMeta['og:type'] = 'product';
  }

  return {
    title: seo.title,
    description: seo.description,
    keywords: seo.keywords.length > 0 ? seo.keywords : undefined,
    applicationName: seo.siteName,
    manifest: null,
    robots: shouldNoIndex ? { index: false, follow: false } : undefined,
    alternates: {
      canonical: seo.canonicalUrl,
    },
    icons: {
      icon: [{ url: seo.favicon.url, type: 'image/png' }],
      shortcut: seo.favicon.url,
      apple: [{ url: seo.favicon.url, type: 'image/png' }],
    },
    openGraph: {
      title: seo.ogTitle,
      description: seo.ogDescription,
      url: seo.canonicalUrl,
      siteName: seo.siteName,
      locale: seo.locale,
      type: nextOgType,
      ...(nextOgType === 'article' && seo.publishedTime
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
      site: seo.twitterHandle,
      title: seo.ogTitle,
      description: seo.ogDescription,
      images: [
        {
          url: seo.ogImage.url,
          alt: seo.ogImage.alt,
        },
      ],
    },
    other: otherMeta,
  };
}

export default async function TenantPreviewPage(props: {
  params: Promise<{ host: string }>;
  searchParams: Promise<{ post?: string | string[]; page?: string | string[] }>;
}) {
  const { host } = await props.params;
  const search = await props.searchParams;
  const postSlug = Array.isArray(search.post) ? search.post[0] : search.post;
  const pageSlug = Array.isArray(search.page) ? search.page[0] : search.page;
  const decodedHost = decodeURIComponent(host).toLowerCase();
  const resolved = await loadAuthorizedTenantForPreview(decodedHost);

  if (!resolved) {
    const claimStatus = await findClaimedTenantStatusFromEdge(decodedHost);
    if (claimStatus === 'draft' || claimStatus === 'recycled') {
      const statusTag = claimStatus === 'recycled' ? 'claimed-recycled' : 'claimed-draft';
      const isRecycled = claimStatus === 'recycled';
      return (
        <main
          data-vz-tenant-status={statusTag}
          className="min-h-screen flex items-center justify-center bg-[#FAFAFA] dark:bg-[#0B0D11] text-slate-900 dark:text-slate-100 px-4 py-10"
        >
          <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-[#232732] bg-white dark:bg-[#13161C] p-7 text-center shadow-sm space-y-4">
            <div className="inline-block px-3 py-1 rounded-full border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 font-mono text-xs font-semibold text-amber-800 dark:text-amber-300">
              {decodedHost}
            </div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {isRecycled
                ? 'Subdomain Ditahan (Recycle Bin)'
                : 'Mode Draf Privat — Subdomain Sudah Diklaim'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {isRecycled
                ? 'Subdomain ini sedang berada dalam masa tahan pemulihan 14 hari oleh pemiliknya dan terkunci dari klaim ulang publik.'
                : 'Subdomain ini telah diklaim dan sedang disiapkan oleh pemiliknya dalam mode Draf Privat. Subdomain terkunci aman dan tidak dapat diambil alih oleh pihak lain.'}
            </p>
            <div className="pt-2">
              <a
                href="https://builder.vz.gay"
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
              >
                Masuk sebagai Pemilik di VZ Builder
              </a>
            </div>
          </div>
        </main>
      );
    }
    notFound();
  }

  const { site, isDraftPreview } = resolved;
  const origin = process.env.APP_URL || `https://${site.hostname}`;
  const seo = buildTenantSeoMetadata(site, {
    postSlug,
    pageSlug,
    origin,
    allowDraftPosts: isDraftPreview,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(seo.jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <TenantSiteRenderer
        site={site}
        initialPostSlug={postSlug}
        initialPageSlug={pageSlug}
      />
    </>
  );
}
