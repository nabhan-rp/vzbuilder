import { NextRequest, NextResponse } from 'next/server';
import { appendAuditLogs, createSiteAuditLogEntry } from '@/lib/auditLog';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { broadcastSiteMutationToRoom } from '@/lib/collabRoomHub';
import {
  archiveColdCowRevisions,
  commitSiteCowRevision,
  initializeSiteCowHistory,
  reconstructSiteAtVersion,
} from '@/lib/cowVersionEngine';
import {
  hydrateWorkspaceStoreFromEdge,
  readCowGzipArchiveOnServer,
  readSiteCowHistoryOnServer,
  storeCowGzipArchiveOnServer,
  syncSiteToCloudflareEdge,
  writeSiteCowHistoryOnServer,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type {
  CowRevisionActionType,
  SiteCowVersionHistory,
  SiteProject,
} from '@/lib/types';

function canActorAccessSite(
  site: SiteProject,
  actor: Awaited<ReturnType<typeof resolveRequestActor>>
): { canView: boolean; canEdit: boolean } {
  if (!actor.authenticated || !actor.email) {
    return { canView: false, canEdit: false };
  }
  const actorEmail = actor.email.trim().toLowerCase();
  const isOwner =
    actor.isLocalPreviewFallback ||
    site.ownerEmail.trim().toLowerCase() === actorEmail;
  if (isOwner) {
    return { canView: true, canEdit: true };
  }
  const collab = site.collabShare?.collaborators?.find(
    (c) => c.email.trim().toLowerCase() === actorEmail
  );
  if (!collab) {
    return { canView: false, canEdit: false };
  }
  return {
    canView: true,
    canEdit: collab.role === 'editor' || collab.role === 'owner',
  };
}

async function loadExternalArchivePayloads(
  history: SiteCowVersionHistory
): Promise<Record<string, string>> {
  const payloads: Record<string, string> = {};
  for (const chunk of history.archiveChunks) {
    if (chunk.inlineGzipBase64) {
      payloads[chunk.archiveKey] = chunk.inlineGzipBase64;
      continue;
    }
    const bytes = await readCowGzipArchiveOnServer(chunk.archiveKey);
    if (bytes) {
      payloads[chunk.archiveKey] = Buffer.from(bytes).toString('base64');
    }
  }
  return payloads;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk membuka riwayat versi situs.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const store = await hydrateWorkspaceStoreFromEdge();
    const site = store.sites.find((s) => s.id === id && !s.deletedAt);
    if (!site) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const access = canActorAccessSite(site, actor);
    if (!access.canView) {
      return NextResponse.json(
        { error: 'Akses ditolak. Anda tidak memiliki izin melihat riwayat versi situs ini.' },
        { status: 403 }
      );
    }

    let history = await readSiteCowHistoryOnServer(site.id);
    if (!history) {
      history = initializeSiteCowHistory(site, site.ownerEmail || actor.email);
      await writeSiteCowHistoryOnServer(site.id, history);
    }

    const versionParam = req.nextUrl.searchParams.get('version');
    if (versionParam) {
      const targetVersion = Math.floor(Number(versionParam));
      if (!Number.isFinite(targetVersion) || targetVersion < 1 || targetVersion > history.latestVersion) {
        return NextResponse.json(
          { error: `Nomor versi tidak valid (tersedia v1–v${history.latestVersion}).` },
          { status: 400 }
        );
      }
      const archivePayloads = await loadExternalArchivePayloads(history);
      const reconstructedSite = await reconstructSiteAtVersion(
        history,
        targetVersion,
        site,
        archivePayloads
      );
      return NextResponse.json(
        { history, version: targetVersion, reconstructedSite },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json({ history }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memuat riwayat versi CoW situs.' },
      { status: 500 }
    );
  }
}

const ALLOWED_ACTION_TYPES = new Set<CowRevisionActionType>([
  'site_created',
  'blocks_updated',
  'code_updated',
  'design_updated',
  'template_applied',
  'content_updated',
  'settings_updated',
  'mode_switched',
  'version_restored',
  'manual_checkpoint',
]);

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengelola versi situs.' },
        { status: 401 }
      );
    }

    const store = await hydrateWorkspaceStoreFromEdge();
    const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const current = store.sites[index];
    const access = canActorAccessSite(current, actor);
    if (!access.canEdit) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya pemilik atau editor yang dapat menyimpan atau memulihkan versi.' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      action?: 'commit' | 'restore';
      actionType?: CowRevisionActionType;
      summary?: string;
      targetVersion?: number;
      siteSnapshot?: SiteProject;
      allowCoalesce?: boolean;
    };

    let history =
      (await readSiteCowHistoryOnServer(current.id)) ??
      initializeSiteCowHistory(current, current.ownerEmail || actor.email);
    const archivePayloads = await loadExternalArchivePayloads(history);
    const nowIso = new Date().toISOString();

    if (body.action === 'restore') {
      const targetVersion = Math.floor(Number(body.targetVersion));
      if (!Number.isFinite(targetVersion) || targetVersion < 1 || targetVersion > history.latestVersion) {
        return NextResponse.json(
          { error: `Versi v${body.targetVersion} tidak ditemukan.` },
          { status: 400 }
        );
      }

      const reconstructed = await reconstructSiteAtVersion(
        history,
        targetVersion,
        current,
        archivePayloads
      );
      const restoredSite: SiteProject = {
        ...reconstructed,
        id: current.id,
        service: current.service,
        accountMode: current.accountMode,
        ownerEmail: current.ownerEmail,
        updatedAt: nowIso,
      };

      const edgeSync = await syncSiteToCloudflareEdge(restoredSite, current.hostname);
      if (edgeSync.cloudRequired && !edgeSync.persisted) {
        return NextResponse.json(
          { error: 'Gagal menyinkronkan pemulihan versi ke Cloudflare D1/KV.' },
          { status: 503 }
        );
      }

      store.sites[index] = restoredSite;
      const commitRes = await commitSiteCowRevision(
        history,
        restoredSite,
        {
          actorEmail: actor.email,
          actionType: 'version_restored',
          summary: `Pulihkan situs ke versi v${targetVersion}`,
          nowIso,
          allowCoalesce: false,
        },
        archivePayloads
      );
      history = commitRes.history;

      const archived = await archiveColdCowRevisions(history, {
        embedInlineFallback: true,
        nowIso,
      });
      if (archived.createdChunk && archived.gzipBytes) {
        await storeCowGzipArchiveOnServer(archived.createdChunk.archiveKey, archived.gzipBytes);
        history = archived.history;
      }

      const auditLog = createSiteAuditLogEntry({
        siteId: restoredSite.id,
        siteHostname: restoredSite.hostname,
        siteName: restoredSite.name,
        actionType: 'version_restored',
        actionLabel: 'Version Restored',
        actorEmail: actor.email,
        trigger: 'dashboard',
        message: `Situs "${restoredSite.name}" dipulihkan ke versi v${targetVersion} (tercatat sebagai v${history.latestVersion}).`,
        executedAt: nowIso,
      });
      store.logs = appendAuditLogs(store.logs, [auditLog]);
      writeWorkspaceStore(store);
      await writeSiteCowHistoryOnServer(restoredSite.id, history);

      broadcastSiteMutationToRoom({
        siteId: restoredSite.id,
        site: restoredSite,
        actorClientId: req.headers.get('x-vz-collab-client') ?? 'version-restore',
        actorName: actor.name ?? actor.email,
      });

      return NextResponse.json({
        restored: true,
        fromVersion: targetVersion,
        site: restoredSite,
        history,
        auditLog,
      });
    }

    // Default: commit incremental CoW revision
    const targetSite: SiteProject =
      body.siteSnapshot && body.siteSnapshot.id === current.id
        ? {
            ...current,
            ...body.siteSnapshot,
            id: current.id,
            service: current.service,
            ownerEmail: current.ownerEmail,
          }
        : current;

    const safeActionType: CowRevisionActionType =
      body.actionType && ALLOWED_ACTION_TYPES.has(body.actionType)
        ? body.actionType
        : 'manual_checkpoint';
    const safeSummary =
      typeof body.summary === 'string' && body.summary.trim().length > 0
        ? body.summary.trim().slice(0, 140)
        : 'Pembaruan situs';

    const commitRes = await commitSiteCowRevision(
      history,
      targetSite,
      {
        actorEmail: actor.email,
        actionType: safeActionType,
        summary: safeSummary,
        nowIso,
        allowCoalesce: body.allowCoalesce,
      },
      archivePayloads
    );

    history = commitRes.history;
    let archivedTier: string | null = null;
    if (commitRes.committed) {
      const archived = await archiveColdCowRevisions(history, {
        embedInlineFallback: true,
        nowIso,
      });
      if (archived.createdChunk && archived.gzipBytes) {
        archivedTier = await storeCowGzipArchiveOnServer(
          archived.createdChunk.archiveKey,
          archived.gzipBytes
        );
        history = archived.history;
      }
      await writeSiteCowHistoryOnServer(current.id, history);
    }

    return NextResponse.json({
      committed: commitRes.committed,
      coalesced: commitRes.coalesced,
      revision: commitRes.revision,
      archivedTier,
      history,
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal menyimpan atau memulihkan riwayat versi CoW.' },
      { status: 400 }
    );
  }
}
