import { NextRequest, NextResponse } from 'next/server';
import { sanitizeSlug, validateShortlinkTargetUrl } from '@/lib/domainRules';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';
import type { ShortlinkEntry } from '@/lib/types';

const VZ_LINKS_SHORTLINK_ENDPOINT = 'https://links.vz.gay/api/links/shortlinks';

export async function GET(req: NextRequest) {
  const siteId = req.nextUrl.searchParams.get('siteId');
  const store = readWorkspaceStore();
  const list = store.shortlinks ?? [];
  const filtered = siteId ? list.filter((item) => item.siteId === siteId) : list;
  return NextResponse.json(
    { shortlinks: filtered },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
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

    let upstreamRes: Response;
    try {
      upstreamRes = await fetch(VZ_LINKS_SHORTLINK_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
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
      siteId: typeof body.siteId === 'string' && body.siteId ? body.siteId : undefined,
      createdAt: upstreamData.record?.createdAt || new Date().toISOString(),
    };

    const store = readWorkspaceStore();
    const existing = store.shortlinks ?? [];
    store.shortlinks = [
      entry,
      ...existing.filter((item) => item.slug !== entry.slug),
    ].slice(0, 150);

    // Attach shortUrl directly to site, blog post, or product when IDs are provided
    if (body.siteId) {
      const siteIdx = store.sites.findIndex((s) => s.id === body.siteId);
      if (siteIdx !== -1) {
        const site = store.sites[siteIdx];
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
        store.sites[siteIdx] = site;
      }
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
