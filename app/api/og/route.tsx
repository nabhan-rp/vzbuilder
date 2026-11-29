import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { findSiteByHostnameFromEdge } from '@/lib/serverStore';
import { getServiceBrandMeta } from '@/lib/serviceBrand';
import { stripMarkupForSnippet } from '@/lib/seoEngine';
import type { ServiceType } from '@/lib/types';

export const dynamic = 'force-dynamic';

const SERVICE_PALETTES: Record<
  ServiceType,
  { bg: string; bgEnd: string; accent: string; badgeBg: string; label: string }
> = {
  builder: {
    bg: '#0B1220',
    bgEnd: '#102145',
    accent: '#3B82F6',
    badgeBg: 'rgba(59, 130, 246, 0.22)',
    label: 'VZ Web Builder',
  },
  business: {
    bg: '#04261E',
    bgEnd: '#064E3B',
    accent: '#10B981',
    badgeBg: 'rgba(16, 185, 129, 0.22)',
    label: 'VZ Business Marketplace',
  },
  blog: {
    bg: '#141236',
    bgEnd: '#251F61',
    accent: '#F59E0B',
    badgeBg: 'rgba(99, 102, 241, 0.28)',
    label: 'Go-Blog Publication',
  },
};

function sanitizeColor(hex: string | undefined, fallback: string): string {
  return hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback;
}

/**
 * GET /api/og?host=<hostname>&post=<slug>
 * or  /api/og?portal=builder|business|blog
 * Generates a crisp 1200x630 PNG OpenGraph social share card compatible with
 * WhatsApp, Telegram, LINE, Instagram, Facebook, X/Twitter, Discord, and LinkedIn.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const hostParam = (searchParams.get('host') || '').trim().toLowerCase();
  const postParam = (searchParams.get('post') || '').trim().toLowerCase();
  const portalParam = (searchParams.get('portal') || '').trim().toLowerCase();

  let title = 'VZ Web Builder';
  let description = 'a-Nice web builder service untuk membangun website, blog, dan marketplace instan.';
  let domainLabel = 'builder.vz.gay';
  let service: ServiceType = 'builder';
  let accentHex = '#3B82F6';
  let eyebrowLabel = 'VZ Ecosystem · vz.gay';

  if (portalParam === 'blog' || portalParam === 'business' || portalParam === 'builder') {
    service = portalParam;
    const brand = getServiceBrandMeta(service);
    title = brand.brandName;
    description = brand.seoDescription;
    domainLabel = brand.host;
    accentHex = brand.accentHex;
    eyebrowLabel = brand.tagline;
  } else if (hostParam) {
    const site = await findSiteByHostnameFromEdge(hostParam, {
      includeDeleted: false,
      includeDrafts: false,
    });

    if (site) {
      service = site.service;
      const palette = SERVICE_PALETTES[service];
      accentHex = sanitizeColor(site.theme.accentHex, palette.accent);
      domainLabel = site.hostname;
      eyebrowLabel = palette.label;

      const post = postParam
        ? site.posts.find(
            (p) => p.status === 'published' && p.slug.toLowerCase() === postParam
          ) ?? null
        : null;

      if (post) {
        title = post.title;
        description =
          stripMarkupForSnippet(post.excerpt || post.content || site.seoDescription, 155) ||
          site.name;
        eyebrowLabel = `${site.name} · Artikel Go-Blog`;
      } else {
        title = site.seoTitle || site.name;
        const firstBlock = site.blocks.find((b) => b.visible);
        description =
          stripMarkupForSnippet(
            site.seoDescription || firstBlock?.subheading || firstBlock?.body || site.name,
            155
          ) || site.name;
      }
    } else {
      domainLabel = hostParam;
      title = hostParam;
      description = 'Situs aktif dalam ekosistem VZ Web Builder, Go-Blog & VZ Business.';
    }
  }

  const palette = SERVICE_PALETTES[service];
  const initialMark = (title.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2) || 'VZ').toUpperCase();

  const image = new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: `linear-gradient(135deg, ${palette.bg} 0%, ${palette.bgEnd} 100%)`,
          color: '#FFFFFF',
          fontFamily: 'sans-serif',
          position: 'relative',
        }}
      >
        {/* Top Row: Monogram + Service Badge */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
            <div
              style={{
                width: '64px',
                height: '64px',
                borderRadius: '16px',
                background: accentHex,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '28px',
                fontWeight: 800,
                color: '#FFFFFF',
                letterSpacing: '-0.02em',
              }}
            >
              {initialMark}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span
                style={{
                  fontSize: '22px',
                  fontWeight: 700,
                  color: '#E2E8F0',
                }}
              >
                {eyebrowLabel}
              </span>
              <span
                style={{
                  fontSize: '18px',
                  color: '#94A3B8',
                  marginTop: '2px',
                }}
              >
                {domainLabel}
              </span>
            </div>
          </div>

          <div
            style={{
              padding: '10px 22px',
              borderRadius: '12px',
              background: palette.badgeBg,
              border: `1.5px solid ${accentHex}`,
              fontSize: '18px',
              fontWeight: 700,
              color: '#F8FAFC',
            }}
          >
            {service === 'blog'
              ? 'Go-Blog'
              : service === 'business'
                ? 'VZ Business'
                : 'VZ Builder'}
          </div>
        </div>

        {/* Middle: Title & Excerpt */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '1020px' }}>
          <div
            style={{
              fontSize: title.length > 52 ? '46px' : '56px',
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: '-0.025em',
              color: '#FFFFFF',
            }}
          >
            {title.slice(0, 92)}
          </div>
          <div
            style={{
              fontSize: '26px',
              lineHeight: 1.45,
              color: '#CBD5E1',
              fontWeight: 400,
            }}
          >
            {description.slice(0, 165)}
          </div>
        </div>

        {/* Footer Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid rgba(255,255,255,0.14)',
            paddingTop: '24px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '999px',
                background: accentHex,
              }}
            />
            <span style={{ fontSize: '22px', fontWeight: 600, color: '#F1F5F9' }}>
              https://{domainLabel}
            </span>
          </div>
          <span style={{ fontSize: '18px', color: '#94A3B8' }}>
            Ekosistem vz.gay · PT Galeri Langkah Bahagia Yuwana
          </span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
      },
    }
  );

  return image;
}
