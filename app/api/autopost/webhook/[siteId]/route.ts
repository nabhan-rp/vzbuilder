import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { sanitizeSlug } from '@/lib/domainRules';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ siteId: string }> }
) {
  const { siteId } = await context.params;
  const store = readWorkspaceStore();
  const siteIndex = store.sites.findIndex((s) => s.id === siteId);
  if (siteIndex === -1) {
    return NextResponse.json({ error: 'Target site tidak ditemukan.' }, { status: 404 });
  }

  const site = store.sites[siteIndex];
  if (!site.webhookEnabled) {
    return NextResponse.json(
      { error: 'Webhook auto-posting dinonaktifkan untuk situs ini.' },
      { status: 403 }
    );
  }

  // Enforce server-side Bearer secret when configured in env
  const configuredSecret = process.env.AUTOPOST_WEBHOOK_SECRET?.trim();
  if (configuredSecret) {
    const authHeader = req.headers.get('authorization') ?? '';
    const token = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token || !timingSafeCompare(token, configuredSecret)) {
      return NextResponse.json({ error: 'Webhook token tidak valid.' }, { status: 401 });
    }
  }

  try {
    const body = (await req.json()) as {
      title?: unknown;
      excerpt?: unknown;
      content?: unknown;
      tags?: unknown;
      priceIdr?: unknown;
      category?: unknown;
      stock?: unknown;
    };

    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (title.length < 3 || content.length < 5) {
      return NextResponse.json(
        { error: 'Field title dan content wajib diisi.' },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    if (site.service === 'business') {
      site.products.unshift({
        id: `prod_${crypto.randomUUID().slice(0, 8)}`,
        sku: `WH-${sanitizeSlug(title).toUpperCase().slice(0, 6)}`,
        name: title.slice(0, 100),
        category: typeof body.category === 'string' ? body.category.slice(0, 50) : 'Webhook Release',
        priceIdr: typeof body.priceIdr === 'number' && body.priceIdr > 0 ? Math.round(body.priceIdr) : 59000,
        stock: typeof body.stock === 'number' && body.stock >= 0 ? Math.round(body.stock) : 15,
        summary: (typeof body.excerpt === 'string' ? body.excerpt : content).slice(0, 180),
        checkoutUrl: `https://${site.hostname}/#checkout`,
        qrisNote: 'QRIS Dinamis · Auto-Webhook',
        status: 'active',
        featured: true,
        publishedAt: nowIso,
      });
    } else {
      site.posts.unshift({
        id: `post_${crypto.randomUUID().slice(0, 8)}`,
        slug: sanitizeSlug(title) || `post-${Date.now()}`,
        title: title.slice(0, 140),
        excerpt: (typeof body.excerpt === 'string' ? body.excerpt : content).slice(0, 180),
        content: content.slice(0, 12000),
        authorName: 'Webhook Auto-Post',
        tags: Array.isArray(body.tags)
          ? body.tags.filter((t): t is string => typeof t === 'string').slice(0, 6)
          : ['webhook'],
        status: 'published',
        publishedAt: nowIso,
        scheduledAt: null,
        source: 'webhook',
        updatedAt: nowIso,
      });
    }

    site.updatedAt = nowIso;
    site.status = 'published';
    store.sites[siteIndex] = site;
    store.logs.unshift({
      id: `log_${crypto.randomUUID().slice(0, 8)}`,
      jobId: null,
      siteId: site.id,
      siteHostname: site.hostname,
      trigger: 'webhook',
      outcome: 'success',
      message: `Webhook menerbitkan "${title}" ke https://${site.hostname}`,
      executedAt: nowIso,
    });
    writeWorkspaceStore(store);

    return NextResponse.json({
      published: true,
      hostname: site.hostname,
      updatedAt: nowIso,
    });
  } catch {
    return NextResponse.json({ error: 'Payload JSON tidak valid.' }, { status: 400 });
  }
}
