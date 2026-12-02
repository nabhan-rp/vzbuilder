import type { Metadata, Viewport } from 'next';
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

const APP_TITLE = 'VZ Web Builder — a-Nice web builder service';
const APP_DESCRIPTION =
  'VZ Web Builder (a-Nice web builder service), Go-Blog (a-Nice blogging platform), dan VZ Business (a-Nice marketplace landing page creation!) dalam ekosistem vz.gay.';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FAFAFA' },
    { media: '(prefers-color-scheme: dark)', color: '#0B0D11' },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL || 'https://builder.vz.gay'),
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  applicationName: 'VZ Ecosystem · vz.gay',
  manifest: '/api/pwa-manifest?portal=builder',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'VZ Builder',
  },
  authors: [{ name: 'PT Galeri Langkah Bahagia Yuwana (galbay)', url: 'https://vz.gay' }],
  icons: {
    icon: [
      { url: '/api/site-icon?portal=builder&size=64', sizes: '64x64', type: 'image/png' },
      { url: '/api/site-icon?portal=builder&size=192', sizes: '192x192', type: 'image/png' },
      { url: '/api/site-icon?portal=builder&size=512', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: '/api/site-icon?portal=builder&size=64',
    apple: [{ url: '/api/site-icon?portal=builder&size=180', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    siteName: 'VZ Ecosystem · vz.gay',
    type: 'website',
    locale: 'id_ID',
    alternateLocale: 'en_US',
    images: [
      {
        url: '/brand/og-builder.jpg',
        width: 1200,
        height: 630,
        alt: APP_TITLE,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: ['/brand/og-builder.jpg'],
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
