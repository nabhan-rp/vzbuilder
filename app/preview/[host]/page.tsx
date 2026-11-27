import type { Metadata } from 'next';
import { TenantSiteRenderer } from '@/components/TenantSiteRenderer';
import { buildTenantJsonLd } from '@/lib/domainRules';
import { readWorkspaceStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props: {
  params: Promise<{ host: string }>;
}): Promise<Metadata> {
  const { host } = await props.params;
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

  return {
    title: site.seoTitle || `${site.name} · ${site.hostname}`,
    description: site.seoDescription,
    alternates: {
      canonical: `https://${site.hostname}/`,
    },
    openGraph: {
      title: site.seoTitle || site.name,
      description: site.seoDescription,
      url: `https://${site.hostname}/`,
      type: 'website',
    },
  };
}

export default async function TenantPreviewPage(props: {
  params: Promise<{ host: string }>;
}) {
  const { host } = await props.params;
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

  const jsonLd = buildTenantJsonLd(site);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <TenantSiteRenderer site={site} />
    </>
  );
}
