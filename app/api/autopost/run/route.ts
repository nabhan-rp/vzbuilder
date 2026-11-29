import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { runDueAutoPostJobs } from '@/lib/autopostEngine';
import {
  hydrateWorkspaceStoreFromEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import { canActorEditSite, canActorViewSite } from '@/lib/tenantVisibility';

function isValidCronSecret(req: NextRequest): boolean {
  const expected = (process.env.AUTOPOST_WEBHOOK_SECRET || '').trim();
  if (!expected) return false;
  const provided = (req.headers.get('x-vz-cron-secret') || '').trim();
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    jobId?: unknown;
    forceImmediate?: unknown;
  };

  // Mode 1: Trusted internal Cloudflare Cron Trigger authenticated via shared secret
  if (isValidCronSecret(req)) {
    const store = await hydrateWorkspaceStoreFromEdge();
    const result = runDueAutoPostJobs(store, {
      nowIso: new Date().toISOString(),
      trigger: 'cron',
      forceImmediate: false,
    });
    writeWorkspaceStore(result.updatedStore);
    return NextResponse.json(
      {
        publishedCount: result.publishedCount,
        executedJobIds: result.executedJobIds,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Mode 2: Authenticated SSO user triggering manual execution strictly for sites they can edit
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk menjalankan jadwal auto-posting.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const store = await hydrateWorkspaceStoreFromEdge(actor.email);
  const editableSiteIds = new Set(
    store.sites
      .filter((s) => !s.deletedAt && canActorEditSite(s, actor))
      .map((s) => s.id)
  );
  const viewableSiteIds = new Set(
    store.sites
      .filter((s) => !s.deletedAt && canActorViewSite(s, actor))
      .map((s) => s.id)
  );

  const requestedJobId =
    typeof body.jobId === 'string' && body.jobId.trim() ? body.jobId.trim() : undefined;

  if (requestedJobId) {
    const targetJob = store.jobs.find((j) => j.id === requestedJobId);
    if (!targetJob) {
      return NextResponse.json(
        { error: 'Jadwal auto-posting tidak ditemukan.' },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    if (!editableSiteIds.has(targetJob.siteId)) {
      return NextResponse.json(
        { error: 'Akses ditolak. Anda tidak memiliki izin menjalankan jadwal untuk situs ini.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }
  }

  // Scope job execution strictly to sites editable by the authenticated caller
  const scopedStore = {
    ...store,
    jobs: store.jobs.filter((j) => editableSiteIds.has(j.siteId)),
  };

  const result = runDueAutoPostJobs(scopedStore, {
    nowIso: new Date().toISOString(),
    trigger: requestedJobId ? 'manual_run' : 'cron',
    targetJobId: requestedJobId,
    forceImmediate: Boolean(body.forceImmediate),
  });

  // Merge updated editable jobs back with untouched jobs of other tenants
  const updatedEditableJobsById = new Map(
    result.updatedStore.jobs.map((j) => [j.id, j])
  );
  const mergedJobs = store.jobs.map((j) => updatedEditableJobsById.get(j.id) ?? j);
  const mergedStore = {
    ...result.updatedStore,
    jobs: mergedJobs,
  };
  writeWorkspaceStore(mergedStore);

  // Never leak other users' sites, jobs, or logs in the API response
  return NextResponse.json(
    {
      publishedCount: result.publishedCount,
      executedJobIds: result.executedJobIds,
      newLogs: result.newLogs.filter((l) => viewableSiteIds.has(l.siteId)),
      sites: mergedStore.sites.filter((s) => !s.deletedAt && viewableSiteIds.has(s.id)),
      jobs: mergedStore.jobs.filter((j) => viewableSiteIds.has(j.siteId)),
      logs: mergedStore.logs.filter((l) => viewableSiteIds.has(l.siteId)),
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
