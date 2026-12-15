import { NextRequest, NextResponse } from 'next/server';
import { resolveApexOrAliasRedirect } from '@/lib/domainRules';

/**
 * Ensures apex wildcard root domains (`kaca.blog`, `orgz.top`, `kopi.pw`, `jajanan.online`,
 * plus `www.*`) and portal aliases (`goblog.vz.gay`, `blog.vz.gay`, `biz.vz.gay`, etc.)
 * always redirect (301) consistently to their canonical builder studio portal
 * (`go-blog.vz.gay`, `builder.vz.gay`, `business.vz.gay`) even if a request reaches Next.js directly.
 */
export function middleware(request: NextRequest) {
  const forwardedHost =
    request.headers.get('x-original-host') ||
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    request.nextUrl.hostname;

  const candidateHost = forwardedHost.split(',')[0].trim().toLowerCase().split(':')[0];
  const redirect = resolveApexOrAliasRedirect(
    candidateHost,
    request.nextUrl.pathname,
    request.nextUrl.search
  );

  if (redirect) {
    return NextResponse.redirect(redirect.location, {
      status: 301,
      headers: {
        'Cache-Control': 'public, max-age=3600',
        'X-VZ-Redirect-Source': 'portal-middleware',
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/|internal/).*)'],
};
