import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  hydrateWorkspaceStoreFromEdge,
  readWorkspaceStore,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type {
  AutoPostJob,
  AutoPostPayloadType,
  AutoPostRecurrence,
  SiteProject,
} from '@/lib/types';

function canActorAccessSite(site: SiteProject, email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  if ((site.ownerEmail || '').trim().toLowerCase() === normalized) return true;
  return Boolean(
    site.collabShare?.collaborators?.some(
      (c) => c.email.trim().toLowerCase() === normalized
    )
  );
}

function canActorEditSite(site: SiteProject, email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  if ((site.ownerEmail || '').trim().toLowerCase() === normalized) return true;
  return Boolean(
    site.collabShare?.collaborators?.some(
      (c) => c.email.trim().toLowerCase() === normalized && c.role === 'editor'
    )
  );
}

export async function GET(req: NextRequest) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk melihat jadwal auto-posting.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const store = await hydrateWorkspaceStoreFromEdge();
  const visibleSites = actor.isLocalPreviewFallback
    ? store.sites.filter((s) => !s.deletedAt)
    : store.sites.filter((s) => !s.deletedAt && canActorAccessSite(s, actor.email!));
  const allowedSiteIds = new Set(visibleSites.map((s) => s.id));

  return NextResponse.json(
    {
      jobs: store.jobs.filter((j) => allowedSiteIds.has(j.siteId)),
      logs: store.logs.filter((l) => allowedSiteIds.has(l.siteId)),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk membuat jadwal auto-posting.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      siteId?: unknown;
      payloadType?: unknown;
      title?: unknown;
      excerpt?: unknown;
      body?: unknown;
      tags?: unknown;
      scheduledAt?: unknown;
      recurrence?: unknown;
      productPriceIdr?: unknown;
      productCategory?: unknown;
      productStock?: unknown;
    };

    const siteId = typeof body.siteId === 'string' ? body.siteId : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const contentBody = typeof body.body === 'string' ? body.body.trim() : '';

    if (!siteId || title.length < 3 || contentBody.length < 5) {
      return NextResponse.json(
        { error: 'Situs tujuan, judul (min 3 karakter), dan konten wajib diisi.' },
        { status: 400 }
      );
    }

    const store = readWorkspaceStore();
    const site = store.sites.find((s) => s.id === siteId && !s.deletedAt);
    if (!site) {
      return NextResponse.json({ error: 'Situs tujuan tidak ditemukan.' }, { status: 404 });
    }
    if (!actor.isLocalPreviewFallback && !canActorEditSite(site, actor.email)) {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin menambahkan jadwal pada situs ini.' },
        { status: 403 }
      );
    }

    const payloadType: AutoPostPayloadType =
      body.payloadType === 'blog_article' ||
      body.payloadType === 'site_announcement' ||
      body.payloadType === 'product_launch'
        ? body.payloadType
        : site.service === 'business'
          ? 'product_launch'
          : site.service === 'blog'
            ? 'blog_article'
            : 'site_announcement';

    const recurrence: AutoPostRecurrence =
      body.recurrence === 'daily' || body.recurrence === 'weekly' ? body.recurrence : 'once';

    const rawScheduled =
      typeof body.scheduledAt === 'string' && !Number.isNaN(new Date(body.scheduledAt).getTime())
        ? new Date(body.scheduledAt).toISOString()
        : new Date().toISOString();

    const tags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 8)
      : [];

    const newJob: AutoPostJob = {
      id: `job_${crypto.randomUUID().slice(0, 8)}`,
      siteId: site.id,
      siteHostname: site.hostname,
      service: site.service,
      payloadType,
      title: title.slice(0, 140),
      excerpt:
        typeof body.excerpt === 'string' && body.excerpt.trim()
          ? body.excerpt.trim().slice(0, 240)
          : contentBody.slice(0, 160),
      body: contentBody.slice(0, 12000),
      tags,
      productPriceIdr:
        typeof body.productPriceIdr === 'number' && Number.isFinite(body.productPriceIdr)
          ? Math.max(0, Math.round(body.productPriceIdr))
          : undefined,
      productCategory:
        typeof body.productCategory === 'string' ? body.productCategory.trim().slice(0, 60) : undefined,
      productStock:
        typeof body.productStock === 'number' && Number.isFinite(body.productStock)
          ? Math.max(0, Math.round(body.productStock))
          : undefined,
      scheduledAt: rawScheduled,
      recurrence,
      status: 'scheduled',
      lastRunAt: null,
      createdAt: new Date().toISOString(),
    };

    store.jobs.unshift(newJob);
    writeWorkspaceStore(store);

    return NextResponse.json({ job: newJob }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Gagal menyimpan jadwal auto-post.' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk menghapus jadwal.' },
      { status: 401 }
    );
  }
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get('id');
  if (!jobId) {
    return NextResponse.json({ error: 'Parameter id wajib disertakan.' }, { status: 400 });
  }
  const store = readWorkspaceStore();
  const targetJob = store.jobs.find((j) => j.id === jobId);
  if (!targetJob) {
    return NextResponse.json({ error: 'Jadwal tidak ditemukan.' }, { status: 404 });
  }
  const targetSite = store.sites.find((s) => s.id === targetJob.siteId);
  if (targetSite && !actor.isLocalPreviewFallback && !canActorEditSite(targetSite, actor.email)) {
    return NextResponse.json(
      { error: 'Anda tidak memiliki izin menghapus jadwal situs ini.' },
      { status: 403 }
    );
  }
  store.jobs = store.jobs.filter((j) => j.id !== jobId);
  writeWorkspaceStore(store);
  return NextResponse.json({ deleted: true, id: jobId });
}
