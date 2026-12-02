import { resolveIncomingHost } from './domainRules';
import type { PortalHost, ServiceType } from './types';

export interface PortalBrandMeta {
  host: PortalHost;
  service: ServiceType;
  brandName: string;
  shortMark: string;
  tagline: string;
  pageTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  schemaCategory: string;
  wildcardSummary: string;
  accentHex: string;
  themeColor: string;
  logoPath: string;
  faviconPngPath: string;
  pwaIcon64Path: string;
  pwaIcon180Path: string;
  pwaIcon192Path: string;
  pwaIcon512Path: string;
  pwaIconMaskable512Path: string;
  ogImagePath: string;
  ogImageAlt: string;
  keywords: string[];
}

export const PORTAL_BRANDS: Record<PortalHost, PortalBrandMeta> = {
  'builder.vz.gay': {
    host: 'builder.vz.gay',
    service: 'builder',
    brandName: 'VZ Web Builder',
    shortMark: 'VB',
    tagline: 'a-Nice web builder service',
    pageTitle: 'VZ Web Builder — a-Nice web builder service',
    seoDescription:
      'VZ Web Builder — a-Nice web builder service untuk membangun website, landing page, dan portofolio instan di *.orgz.top & *.kopi.pw.',
    canonicalUrl: 'https://builder.vz.gay/',
    schemaCategory: 'DeveloperApplication',
    wildcardSummary: '*.orgz.top, *.kopi.pw',
    accentHex: '#2563EB',
    themeColor: '#0B1220',
    logoPath: '/brand/logo-builder.jpg',
    faviconPngPath: '/brand/pwa/builder-64.png',
    pwaIcon64Path: '/brand/pwa/builder-64.png',
    pwaIcon180Path: '/brand/pwa/builder-apple-180.png',
    pwaIcon192Path: '/brand/pwa/builder-192.png',
    pwaIcon512Path: '/brand/pwa/builder-512.png',
    pwaIconMaskable512Path: '/brand/pwa/builder-maskable-512.png',
    ogImagePath: '/brand/og-builder.jpg',
    ogImageAlt: 'VZ Web Builder — a-Nice web builder service (builder.vz.gay)',
    keywords: [
      'VZ Web Builder',
      'website builder gratis',
      'landing page builder',
      'orgz.top',
      'kopi.pw',
      'vz.gay',
    ],
  },
  'go-blog.vz.gay': {
    host: 'go-blog.vz.gay',
    service: 'blog',
    brandName: 'Go-Blog',
    shortMark: 'GB',
    tagline: 'a-Nice blogging platform',
    pageTitle: 'Go-Blog — a-Nice blogging platform',
    seoDescription:
      'Go-Blog — a-Nice blogging platform untuk menulis, menjadwalkan, dan menerbitkan artikel SEO-ready otomatis di subdomain *.kaca.blog.',
    canonicalUrl: 'https://go-blog.vz.gay/',
    schemaCategory: 'CommunicationApplication',
    wildcardSummary: '*.kaca.blog',
    accentHex: '#4F46E5',
    themeColor: '#141236',
    logoPath: '/brand/logo-goblog.jpg',
    faviconPngPath: '/brand/pwa/blog-64.png',
    pwaIcon64Path: '/brand/pwa/blog-64.png',
    pwaIcon180Path: '/brand/pwa/blog-apple-180.png',
    pwaIcon192Path: '/brand/pwa/blog-192.png',
    pwaIcon512Path: '/brand/pwa/blog-512.png',
    pwaIconMaskable512Path: '/brand/pwa/blog-maskable-512.png',
    ogImagePath: '/brand/og-goblog.jpg',
    ogImageAlt: 'Go-Blog — a-Nice blogging platform (go-blog.vz.gay)',
    keywords: [
      'Go-Blog',
      'platform blog Indonesia',
      'kaca.blog',
      'auto posting blog',
      'RSS SEO blog',
      'vz.gay',
    ],
  },
  'business.vz.gay': {
    host: 'business.vz.gay',
    service: 'business',
    brandName: 'VZ Business',
    shortMark: 'BZ',
    tagline: 'a-Nice marketplace landing page creation!',
    pageTitle: 'VZ Business — a-Nice marketplace landing page creation!',
    seoDescription:
      'VZ Business — a-Nice marketplace landing page creation! Bangun etalase toko online SaaS, katalog produk, dan promo otomatis di *.jajanan.online.',
    canonicalUrl: 'https://business.vz.gay/',
    schemaCategory: 'BusinessApplication',
    wildcardSummary: '*.jajanan.online',
    accentHex: '#059669',
    themeColor: '#04261E',
    logoPath: '/brand/logo-business.jpg',
    faviconPngPath: '/brand/pwa/business-64.png',
    pwaIcon64Path: '/brand/pwa/business-64.png',
    pwaIcon180Path: '/brand/pwa/business-apple-180.png',
    pwaIcon192Path: '/brand/pwa/business-192.png',
    pwaIcon512Path: '/brand/pwa/business-512.png',
    pwaIconMaskable512Path: '/brand/pwa/business-maskable-512.png',
    ogImagePath: '/brand/og-business.jpg',
    ogImageAlt: 'VZ Business — a-Nice marketplace landing page creation! (business.vz.gay)',
    keywords: [
      'VZ Business',
      'marketplace landing page',
      'etalase toko online',
      'jajanan.online',
      'katalog produk QRIS',
      'vz.gay',
    ],
  },
};

export const SERVICE_BRANDS: Record<ServiceType, PortalBrandMeta> = {
  builder: PORTAL_BRANDS['builder.vz.gay'],
  blog: PORTAL_BRANDS['go-blog.vz.gay'],
  business: PORTAL_BRANDS['business.vz.gay'],
};

export function getPortalBrandMeta(host: PortalHost): PortalBrandMeta {
  return PORTAL_BRANDS[host] ?? PORTAL_BRANDS['builder.vz.gay'];
}

export function getServiceBrandMeta(service: ServiceType): PortalBrandMeta {
  return SERVICE_BRANDS[service] ?? SERVICE_BRANDS.builder;
}

export function resolvePortalBrandFromHostHeader(hostHeader: string): PortalBrandMeta {
  const resolved = resolveIncomingHost(hostHeader);
  if (resolved.kind === 'portal') {
    return getPortalBrandMeta(resolved.host);
  }
  return PORTAL_BRANDS['builder.vz.gay'];
}

export function buildPortalJsonLd(meta: PortalBrandMeta): Record<string, unknown> {
  const origin = meta.canonicalUrl.replace(/\/+$/, '');
  const ogUrl = `${origin}${meta.ogImagePath}`;
  const logoUrl = `${origin}${meta.logoPath}`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        '@id': `${meta.canonicalUrl}#app`,
        name: `${meta.brandName} (${meta.host})`,
        slogan: meta.tagline,
        alternateName: ['VZ Web Builder', 'Go-Blog', 'VZ Business'],
        url: meta.canonicalUrl,
        image: ogUrl,
        thumbnailUrl: ogUrl,
        applicationCategory: meta.schemaCategory,
        operatingSystem: 'All',
        inLanguage: ['id', 'en'],
        description: meta.seoDescription,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'IDR',
        },
        publisher: {
          '@type': 'Organization',
          name: 'PT Galeri Langkah Bahagia Yuwana (galbay)',
          url: 'https://vz.gay',
          logo: {
            '@type': 'ImageObject',
            url: logoUrl,
          },
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${meta.canonicalUrl}#website`,
        url: meta.canonicalUrl,
        name: meta.brandName,
        description: meta.seoDescription,
        inLanguage: 'id-ID',
        publisher: {
          '@type': 'Organization',
          name: 'PT Galeri Langkah Bahagia Yuwana (galbay)',
          url: 'https://vz.gay',
        },
      },
    ],
  };
}
