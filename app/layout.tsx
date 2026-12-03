import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import { PORTAL_SHORT_NAMES, withPwaAssetVersion } from '@/lib/pwaManifest';
import { resolvePortalBrandFromHostHeader } from '@/lib/serviceBrand';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains',
  display: 'swap',
});

async function resolveLayoutPortalBrand() {
  const headerList = await headers();
  const hostHeader =
    headerList.get('x-vz-portal-host') ||
    headerList.get('x-forwarded-host') ||
    headerList.get('host') ||
    'builder.vz.gay';
  return resolvePortalBrandFromHostHeader(hostHeader);
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await resolveLayoutPortalBrand();
  return {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: '#FAFAFA' },
      { media: '(prefers-color-scheme: dark)', color: brand.themeColor },
    ],
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const brand = await resolveLayoutPortalBrand();
  const shortAppTitle = PORTAL_SHORT_NAMES[brand.service];
  const icon64 = withPwaAssetVersion(brand.pwaIcon64Path);
  const icon192 = withPwaAssetVersion(brand.pwaIcon192Path);
  const icon512 = withPwaAssetVersion(brand.pwaIcon512Path);
  const apple180 = withPwaAssetVersion(brand.pwaIcon180Path);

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
    authors: [{ name: 'PT Galeri Langkah Bahagia Yuwana (galbay)', url: 'https://vz.gay' }],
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
      siteName: `${brand.brandName} · vz.gay`,
      type: 'website',
      locale: 'id_ID',
      alternateLocale: 'en_US',
      images: [
        {
          url: brand.ogImagePath,
          width: 1200,
          height: 630,
          alt: brand.ogImageAlt,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: brand.pageTitle,
      description: brand.seoDescription,
      images: [brand.ogImagePath],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
  };
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`${plusJakartaSans.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var h=(window.location.hostname||'default_host').toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,48)||'default_host';var s=localStorage.getItem(h+'::vz_builder_theme')||localStorage.getItem('vz_builder_theme')||'system';var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(s==='dark'||(s==='system'&&d)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body
        className="bg-[#FAFAFA] text-slate-900 dark:bg-[#0B0D11] dark:text-slate-100 antialiased selection:bg-blue-600 selection:text-white"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
