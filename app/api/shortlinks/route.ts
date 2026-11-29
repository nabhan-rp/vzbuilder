import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { sanitizeSlug, validateShortlinkTargetUrl } from '@/lib/domainRules';
import {
  hydrateWorkspaceStoreFromEdge,
  syncSiteToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import { canActorEditSite, canActorViewSite } from '@/lib/tenantVisibility';
import type { ShortlinkEntry } from '@/lib/types';

const VZ_LINKS_SHORTLINK_ENDPOINT = 'https://links.vz.gay/api/links/shortlinks';

export async function GET(req: NextRequest) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk melihat daftar tautan pendek.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const siteId = req.nextUrl.searchParams.get('siteId')?.trim();
  const store = await hydrateWorkspaceStoreFromEdge(actor.email);
  const viewableSiteIds = new Set(
    store.sites
      .filter((s) => !s.deletedAt && canActorViewSite(s, actor))
      .map((s) => s.id)
  );

  if (siteId && !viewableSiteIds.has(siteId)) {
    return NextResponse.json(
      { error: 'Akses ditolak untuk tautan pendek situs ini.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const list = (store.shortlinks ?? []).filter(
    (item) => item.siteId && viewableSiteIds.has(item.siteId)
  );
  const filtered = siteId ? list.filter((item) => item.siteId === siteId) : list;
  return NextResponse.json(
    { shortlinks: filtered },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { ok: false, error: 'Autentikasi akun SSO diperlukan untuk membuat tautan pendek imy.li.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      targetUrl?: string;
      customSlug?: string;
      title?: string;
      siteId?: string;
      postId?: string;
      productId?: string;
    };

    const validation = validateShortlinkTargetUrl(String(body.targetUrl ?? ''));
    if (!validation.valid || !validation.normalizedUrl) {
      return NextResponse.json(
        { ok: false, error: validation.error ?? 'URL tujuan tidak valid.' },
        { status: 400 }
      );
    }

    const store = await hydrateWorkspaceStoreFromEdge(actor.email);
    const requestedSiteId = typeof body.siteId === 'string' && body.siteId.trim() ? body.siteId.trim() : '';
    let targetSiteIndex = -1;
    if (requestedSiteId) {
      targetSiteIndex = store.sites.findIndex(
        (s) => s.id === requestedSiteId && !s.deletedAt
      );
      if (targetSiteIndex === -1) {
        return NextResponse.json(
          { ok: false, error: 'Situs tujuan tidak ditemukan.' },
          { status: 404 }
        );
      }
      if (!canActorEditSite(store.sites[targetSiteIndex], actor)) {
        return NextResponse.json(
          {
            ok: false,
            error: 'Akses ditolak. Anda tidak memiliki izin menautkan shortlink ke situs ini.',
          },
          { status: 403 }
        );
      }
    }

    const rawCustomSlug = String(body.customSlug ?? '').trim();
    const cleanedSlug = rawCustomSlug ? sanitizeSlug(rawCustomSlug) : '';
    if (rawCustomSlug && cleanedSlug.length < 2) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Custom slug minimal 2 karakter (huruf kecil, angka, atau tanda hubung).',
        },
        { status: 400 }
      );
    }

    const title = String(body.title ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 120);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);

    const incomingAuthHeader = req.headers.get('authorization')?.trim() || '';
    const incomingOrigin = req.headers.get('origin')?.trim() || 'https://builder.vz.gay';
    const ecosystemApiKey = (process.env.VZ_ECOSYSTEM_API_KEY || '').trim();

    const upstreamHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Origin: incomingOrigin.startsWith('https://') ? incomingOrigin : 'https://builder.vz.gay',
      Referer: 'https://builder.vz.gay/',
      'X-VZ-Actor-Email': actor.email,
    };
    if (incomingAuthHeader) {
      upstreamHeaders.Authorization = incomingAuthHeader;
    }
    if (ecosystemApiKey) {
      upstreamHeaders['X-VZ-Ecosystem-Key'] = ecosystemApiKey;
    }

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(VZ_LINKS_SHORTLINK_ENDPOINT, {
        method: 'POST',
        headers: upstreamHeaders,
        body: JSON.stringify({
          targetUrl: validation.normalizedUrl,
          customSlug: cleanedSlug || undefined,
          title: title || undefined,
        }),
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timeoutId);
      return NextResponse.json(
        {
          ok: false,
          error:
            'Tidak dapat terhubung ke layanan pemendek tautan imy.li (links.vz.gay) saat ini. Coba lagi beberapa saat.',
        },
        { status: 502 }
      );
    } finally {
      clearTimeout(timeoutId);
    }

    const upstreamData = (await upstreamRes.json().catch(() => ({}))) as {
      ok?: boolean;
      shortUrl?: string;
      error?: string;
      record?: { slug?: string; targetUrl?: string; title?: string; createdAt?: string };
    };

    if (!upstreamRes.ok || !upstreamData.ok || !upstreamData.shortUrl) {
      return NextResponse.json(
        {
          ok: false,
          error:
            upstreamData.error ??
            `Layanan imy.li menolak permintaan (HTTP ${upstreamRes.status}).`,
        },
        { status: upstreamRes.status >= 400 && upstreamRes.status < 500 ? upstreamRes.status : 502 }
      );
    }

    const slug =
      upstreamData.record?.slug ||
      upstreamData.shortUrl.split('/').filter(Boolean).pop() ||
      cleanedSlug;

    const entry: ShortlinkEntry = {
      slug,
      shortUrl: upstreamData.shortUrl,
      targetUrl: validation.normalizedUrl,
      title: title || validation.normalizedUrl,
      siteId: requestedSiteId || undefined,
      createdAt: upstreamData.record?.createdAt || new Date().toISOString(),
    };

    const existing = store.shortlinks ?? [];
    store.shortlinks = [
      entry,
      ...existing.filter((item) => item.slug !== entry.slug),
    ].slice(0, 150);

    // Attach shortUrl directly to authorized site, blog post, or product
    if (targetSiteIndex !== -1) {
      const site = store.sites[targetSiteIndex];
      if (body.postId) {
        site.posts = site.posts.map((p) =>
          p.id === body.postId ? { ...p, shortUrl: entry.shortUrl } : p
        );
      } else if (body.productId) {
        site.products = site.products.map((p) =>
          p.id === body.productId ? { ...p, shortUrl: entry.shortUrl } : p
        );
      } else {
        site.shortUrl = entry.shortUrl;
      }
      store.sites[targetSiteIndex] = site;
      await syncSiteToCloudflareEdge(site);
    }

    writeWorkspaceStore(store);

    return NextResponse.json(
      {
        ok: true,
        entry,
        shortUrl: entry.shortUrl,
        slug: entry.slug,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Gagal memproses permintaan tautan pendek imy.li.' },
      { status: 400 }
    );
  }
}
