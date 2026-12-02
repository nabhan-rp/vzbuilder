import { ImageResponse } from 'next/og';
import { NextRequest, NextResponse } from 'next/server';
import { findSiteByHostnameFromEdge } from '@/lib/serverStore';
import { getServiceBrandMeta } from '@/lib/serviceBrand';
import type { ServiceType } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * GET /api/site-icon?portal=builder|business|blog
 * or  /api/site-icon?host=<hostname>
 * Portal icons redirect directly to each brand's static PNG artwork in /public/brand/pwa/,
 * while user tenant subdomains (`?host=`) generate personalized initials/accent icons.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const portalParam = (searchParams.get('portal') || '').trim().toLowerCase();
  const hostParam = (searchParams.get('host') || '').trim().toLowerCase();
  const sizeParam = Number(searchParams.get('size') || '192');
  const size = Number.isFinite(sizeParam) && sizeParam >= 32 && sizeParam <= 512 ? sizeParam : 192;
  const isMaskable =
    searchParams.get('maskable') === '1' ||
    searchParams.get('purpose') === 'maskable';

  // Portal requests serve the actual brand logo PNG generated from /public/brand/logo-*.jpg
  if (
    portalParam === 'blog' ||
    portalParam === 'go-blog' ||
    portalParam === 'business' ||
    portalParam === 'builder' ||
    !hostParam
  ) {
    const resolvedService: ServiceType =
      portalParam === 'business'
        ? 'business'
        : portalParam === 'blog' || portalParam === 'go-blog'
          ? 'blog'
          : 'builder';
    const brand = getServiceBrandMeta(resolvedService);
    const targetPath = isMaskable
      ? brand.pwaIconMaskable512Path
      : size === 180
        ? brand.pwaIcon180Path
        : size <= 64
          ? brand.pwaIcon64Path
          : size <= 192
            ? brand.pwaIcon192Path
            : brand.pwaIcon512Path;

    const targetUrl = new URL(targetPath, req.nextUrl.origin);
    return NextResponse.redirect(targetUrl, {
      status: 307,
      headers: {
        'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
      },
    });
  }

  let service: ServiceType = 'builder';
  let accentStart = '#2563EB';
  let accentEnd = '#1D4ED8';
  let mark = 'VB';
  let dotColor = '#93C5FD';

  if (hostParam) {
    const site = await findSiteByHostnameFromEdge(hostParam, {
      includeDeleted: false,
      includeDrafts: false,
    });
    if (site) {
      service = site.service;
      const cleanWords = site.name
        .replace(/[^a-zA-Z0-9\s]/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      mark =
        cleanWords.length >= 2
          ? `${cleanWords[0][0]}${cleanWords[1][0]}`.toUpperCase()
          : (cleanWords[0]?.slice(0, 2) || site.slug.slice(0, 2) || 'VZ').toUpperCase();

      const customHex = /^#[0-9a-fA-F]{6}$/.test(site.theme.accentHex)
        ? site.theme.accentHex
        : null;

      if (service === 'business') {
        accentStart = customHex || '#059669';
        accentEnd = '#065F46';
        dotColor = '#A7F3D0';
      } else if (service === 'blog') {
        accentStart = customHex || '#4F46E5';
        accentEnd = '#1E1B4B';
        dotColor = '#FBBF24';
      } else {
        accentStart = customHex || '#2563EB';
        accentEnd = '#0F172A';
        dotColor = '#93C5FD';
      }
    } else {
      mark = (hostParam.replace(/[^a-zA-Z0-9]/g, '').slice(0, 2) || 'VZ').toUpperCase();
    }
  }

  const radius = isMaskable ? 0 : Math.round(size * 0.22);
  const fontSize = Math.round(size * (isMaskable ? 0.34 : 0.44));
  const dotSize = Math.max(8, Math.round(size * (isMaskable ? 0.11 : 0.14)));
  const dotInset = Math.round(size * (isMaskable ? 0.22 : 0.12));

  return new ImageResponse(
    (
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: `${radius}px`,
          background: `linear-gradient(135deg, ${accentStart} 0%, ${accentEnd} 100%)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          color: '#FFFFFF',
          fontFamily: 'sans-serif',
          fontWeight: 800,
          fontSize: `${fontSize}px`,
          letterSpacing: '-0.04em',
        }}
      >
        <span>{mark}</span>
        <div
          style={{
            position: 'absolute',
            right: `${dotInset}px`,
            bottom: `${dotInset}px`,
            width: `${dotSize}px`,
            height: `${dotSize}px`,
            borderRadius: '999px',
            background: dotColor,
          }}
        />
      </div>
    ),
    {
      width: size,
      height: size,
      headers: {
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      },
    }
  );
}
