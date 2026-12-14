import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { matchesDualIdentityOwnership } from '@/lib/identityOwnership';
import {
  computeDaysRemainingBeforePurge,
  EMPTY_TRASH_CONFIRMATION_PHRASE,
  isSoftDeleted,
  validateEmptyTrashConfirmation,
} from '@/lib/recycleBin';
import {
  buildNonPublicSecurityHeaders,
  isMediaReferencedByAnyPublishedSite,
} from '@/lib/mediaDeliverySecurity';
import {
  deleteMediaFromCloudflareD1AndR2,
  ensurePublicMediaMirrorInR2,
  hydrateWorkspaceStoreFromEdge,
  purgeExpiredRecycleBinOnServer,
  reconcilePublicMediaMirrorsForSite,
  removeSiteFromCloudflareEdge,
  syncMediaToCloudflareEdge,
  syncSiteToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';

/**
 * GET /api/trash
 * Lists all soft-deleted sites (across Go-Blog, VZ Builder, VZ Business) and media assets
 * owned by the authenticated user, automatically purging any items older than 14 days.
 */
export async function GET(req: NextRequest) {
  const autoPurged = await purgeExpiredRecycleBinOnServer();

  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk mengakses Recycle Bin.' },
      { status: 401, headers: buildNonPublicSecurityHeaders() }
    );
  }

  const store = await hydrateWorkspaceStoreFromEdge(actor.identity);

  const matchesSiteOwner = (ownerSub?: string | null, ownerEmail?: string | null) =>
    actor.isLocalPreviewFallback ||
    matchesDualIdentityOwnership({ ownerSub, ownerEmail }, actor.identity);

  const trashedSites = store.sites
    .filter((s) => isSoftDeleted(s) && matchesSiteOwner(s.ownerSub, s.ownerEmail))
    .map((s) => ({
      ...s,
      daysRemaining: computeDaysRemainingBeforePurge(s),
    }));

  const trashedMedia = (store.media ?? [])
    .filter((m) => isSoftDeleted(m) && matchesSiteOwner(null, m.ownerEmail))
    .map((m) => ({
      ...m,
      daysRemaining: computeDaysRemainingBeforePurge(m),
    }));

  return NextResponse.json(
    {
      sites: trashedSites,
      media: trashedMedia,
      totalItems: trashedSites.length + trashedMedia.length,
      confirmationPhrase: EMPTY_TRASH_CONFIRMATION_PHRASE,
      autoPurged,
    },
    { headers: buildNonPublicSecurityHeaders() }
  );
}

/**
 * POST /api/trash
 * Actions:
 * - { action: 'restore', itemType: 'site' | 'media', id: string }
 * - { action: 'purge_one', itemType: 'site' | 'media', id: string }
 */
export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan.' },
        { status: 401 }
      );
    }

    const callerEmail = actor.email.trim().toLowerCase();
    const body = (await req.json()) as {
      action?: 'restore' | 'purge_one';
      itemType?: 'site' | 'media';
      id?: string;
    };

    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!id || (body.itemType !== 'site' && body.itemType !== 'media')) {
      return NextResponse.json({ error: 'Parameter Recycle Bin tidak valid.' }, { status: 400 });
    }

    const store = await hydrateWorkspaceStoreFromEdge(actor.identity);

    if (body.itemType === 'site') {
      const idx = store.sites.findIndex((s) => s.id === id && isSoftDeleted(s));
      if (idx === -1) {
        return NextResponse.json({ error: 'Situs tidak ditemukan di Recycle Bin.' }, { status: 404 });
      }
      const target = store.sites[idx];
      if (
        !actor.isLocalPreviewFallback &&
        !matchesDualIdentityOwnership(
          { ownerSub: target.ownerSub, ownerEmail: target.ownerEmail },
          actor.identity
        )
      ) {
        return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
      }

      if (body.action === 'restore') {
        const restored = {
          ...target,
          deletedAt: null,
          purgeAt: null,
          deletedBy: null,
          updatedAt: new Date().toISOString(),
        };
        store.sites[idx] = restored;
        writeWorkspaceStore(store);
        await syncSiteToCloudflareEdge(restored);
        await reconcilePublicMediaMirrorsForSite(restored, store.sites, target).catch(() => {});
        return NextResponse.json({ ok: true, restored: true, itemType: 'site', site: restored });
      }

      if (body.action === 'purge_one') {
        store.sites = store.sites.filter((s) => s.id !== id);
        store.jobs = store.jobs.filter((j) => j.siteId !== id);
        writeWorkspaceStore(store);
        const edgeRemoved = await removeSiteFromCloudflareEdge(target);
        return NextResponse.json({
          ok: true,
          purged: true,
          itemType: 'site',
          id,
          edgeRemoved,
        });
      }
    }

    if (body.itemType === 'media') {
      const mediaList = store.media ?? [];
      const idx = mediaList.findIndex((m) => m.id === id && isSoftDeleted(m));
      if (idx === -1) {
        return NextResponse.json({ error: 'Aset media tidak ditemukan di Recycle Bin.' }, { status: 404 });
      }
      const target = mediaList[idx];
      if (
        !actor.isLocalPreviewFallback &&
        !matchesDualIdentityOwnership({ ownerEmail: target.ownerEmail }, actor.identity)
      ) {
        return NextResponse.json({ error: 'Akses ditolak.' }, { status: 403 });
      }

      if (body.action === 'restore') {
        const restored = {
          ...target,
          deletedAt: null,
          purgeAt: null,
          deletedBy: null,
          updatedAt: new Date().toISOString(),
        };
        const syncResult = await syncMediaToCloudflareEdge(restored);
        if (syncResult.cloudRequired && !syncResult.persisted) {
          return NextResponse.json(
            { error: 'Gagal memulihkan aset media ke database cloud (D1/KV).' },
            { status: 503 }
          );
        }
        mediaList[idx] = restored;
        store.media = mediaList;
        writeWorkspaceStore(store);
        if (
          restored.visibility !== 'private' &&
          isMediaReferencedByAnyPublishedSite(restored.id, store.sites)
        ) {
          await ensurePublicMediaMirrorInR2(restored).catch(() => {});
        }
        return NextResponse.json({ ok: true, restored: true, itemType: 'media', asset: restored });
      }

      if (body.action === 'purge_one') {
        await deleteMediaFromCloudflareD1AndR2(id);
        store.media = mediaList.filter((m) => m.id !== id);
        writeWorkspaceStore(store);
        return NextResponse.json({ ok: true, purged: true, itemType: 'media', id });
      }
    }

    return NextResponse.json({ error: 'Aksi Recycle Bin tidak dikenal.' }, { status: 400 });
  } catch {
    return NextResponse.json({ error: 'Gagal memproses aksi Recycle Bin.' }, { status: 400 });
  }
}

/**
 * DELETE /api/trash
 * Permanently empties ALL items in the caller's Recycle Bin (Sites + Media) from
 * local store, Cloudflare D1, KV, and R2. Requires exact GitHub-style typed confirmation phrase.
 */
export async function DELETE(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengosongkan Recycle Bin.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as { confirmationText?: string };
    if (!validateEmptyTrashConfirmation(body.confirmationText || '')) {
      return NextResponse.json(
        {
          error: `Konfirmasi tidak cocok. Ketik persis "${EMPTY_TRASH_CONFIRMATION_PHRASE}" untuk menghapus permanen semua item di Recycle Bin.`,
        },
        { status: 400 }
      );
    }

    const store = await hydrateWorkspaceStoreFromEdge(actor.identity);

    const matchesOwner = (ownerSub?: string | null, ownerEmail?: string | null) =>
      actor.isLocalPreviewFallback ||
      matchesDualIdentityOwnership({ ownerSub, ownerEmail }, actor.identity);

    const sitesToPurge = store.sites.filter(
      (s) => isSoftDeleted(s) && matchesOwner(s.ownerSub, s.ownerEmail)
    );
    const mediaToPurge = (store.media ?? []).filter(
      (m) => isSoftDeleted(m) && matchesOwner(null, m.ownerEmail)
    );

    const purgedSiteIds = new Set(sitesToPurge.map((s) => s.id));
    const purgedMediaIds = new Set(mediaToPurge.map((m) => m.id));

    for (const s of sitesToPurge) {
      await removeSiteFromCloudflareEdge(s);
    }
    for (const m of mediaToPurge) {
      await deleteMediaFromCloudflareD1AndR2(m.id);
    }

    store.sites = store.sites.filter((s) => !purgedSiteIds.has(s.id));
    store.jobs = store.jobs.filter((j) => !purgedSiteIds.has(j.siteId));
    store.media = (store.media ?? []).filter((m) => !purgedMediaIds.has(m.id));
    writeWorkspaceStore(store);

    return NextResponse.json({
      ok: true,
      emptied: true,
      purgedSitesCount: purgedSiteIds.size,
      purgedMediaCount: purgedMediaIds.size,
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal mengosongkan Recycle Bin.' },
      { status: 400 }
    );
  }
}
