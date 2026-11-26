import type { Metadata } from 'next';
import { DM_Sans, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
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

const APP_TITLE = 'VZ Builder — Web Builder, Go-Blog & Marketplace · builder.vz.gay';
const APP_DESCRIPTION =
  'Bangun website, blog (*.kaca.blog), dan marketplace SaaS (*.jajanan.online) dengan auto-posting terjadwal dan subdomain wildcard instan dalam ekosistem Cloudflare vz.gay.';

export const metadata: Metadata = {
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  authors: [{ name: 'PT Galeri Langkah Bahagia Yuwana (galbay)', url: 'https://vz.gay' }],
  openGraph: {
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    siteName: 'VZ Builder · vz.gay',
    type: 'website',
    locale: 'id_ID',
    alternateLocale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: APP_TITLE,
    description: APP_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': 'https://builder.vz.gay/#app',
      name: 'VZ Builder (builder.vz.gay)',
      alternateName: ['VZ Business', 'Go-Blog'],
      url: 'https://builder.vz.gay/',
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'All',
      inLanguage: ['id', 'en'],
      description: APP_DESCRIPTION,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'IDR',
      },
      publisher: {
        '@type': 'Organization',
        name: 'PT Galeri Langkah Bahagia Yuwana (galbay)',
        url: 'https://vz.gay',
      },
    },
  ],
};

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
            __html: `(function(){try{var s=localStorage.getItem('vz_builder_theme')||'system';var d=window.matchMedia('(prefers-color-scheme: dark)').matches;if(s==='dark'||(s==='system'&&d)){document.documentElement.classList.add('dark');}else{document.documentElement.classList.remove('dark');}}catch(e){}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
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
