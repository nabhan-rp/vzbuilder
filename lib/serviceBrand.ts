import { resolveIncomingHost } from './domainRules';
import type { PortalHost, ServiceType } from './types';

export interface PortalBrandMeta {
  host: PortalHost;
  service: ServiceType;
  brandName: string;
  tagline: string;
  pageTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  schemaCategory: string;
  wildcardSummary: string;
}

export const PORTAL_BRANDS: Record<PortalHost, PortalBrandMeta> = {
  'builder.vz.gay': {
    host: 'builder.vz.gay',
    service: 'builder',
    brandName: 'VZ Web Builder',
    tagline: 'a-Nice web builder service',
    pageTitle: 'VZ Web Builder — a-Nice web builder service',
    seoDescription:
      'VZ Web Builder — a-Nice web builder service untuk membangun website, landing page, dan portofolio instan di *.orgz.top & *.kopi.pw.',
    canonicalUrl: 'https://builder.vz.gay/',
    schemaCategory: 'DeveloperApplication',
    wildcardSummary: '*.orgz.top, *.kopi.pw',
  },
  'go-blog.vz.gay': {
    host: 'go-blog.vz.gay',
    service: 'blog',
    brandName: 'Go-Blog',
    tagline: 'a-Nice blogging platform',
    pageTitle: 'Go-Blog — a-Nice blogging platform',
    seoDescription:
      'Go-Blog — a-Nice blogging platform untuk menulis, menjadwalkan, dan menerbitkan artikel SEO-ready otomatis di subdomain *.kaca.blog.',
    canonicalUrl: 'https://go-blog.vz.gay/',
    schemaCategory: 'CommunicationApplication',
    wildcardSummary: '*.kaca.blog',
  },
  'business.vz.gay': {
    host: 'business.vz.gay',
    service: 'business',
    brandName: 'VZ Business',
    tagline: 'a-Nice marketplace landing page creation!',
    pageTitle: 'VZ Business — a-Nice marketplace landing page creation!',
    seoDescription:
      'VZ Business — a-Nice marketplace landing page creation! Bangun etalase toko online SaaS, katalog produk, dan promo otomatis di *.jajanan.online.',
    canonicalUrl: 'https://business.vz.gay/',
    schemaCategory: 'BusinessApplication',
    wildcardSummary: '*.jajanan.online',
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
        },
      },
    ],
  };
}
