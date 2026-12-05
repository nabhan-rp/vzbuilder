import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  hydrateWorkspaceStoreFromEdge,
  listAuditLogsFromCloudflareEdge,
} from '@/lib/serverStore';
import type { AutoPostLog, SiteProject } from '@/lib/types';

function canActorViewSite(site: SiteProject, email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  if ((site.ownerEmail || '').trim().toLowerCase() === normalized) return true;
  return Boolean(
    site.collabShare?.collaborators?.some(
      (c) => c.email.trim().toLowerCase() === normalized
    )
  );
}

export async function GET(req: NextRequest) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk melihat Audit Log.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const [store, d1Logs] = await Promise.all([
    hydrateWorkspaceStoreFromEdge(actor.email),
    listAuditLogsFromCloudflareEdge(150),
  ]);
  const actorEmail = actor.email.trim().toLowerCase();

  const allowedSiteIds = new Set(
    (actor.isLocalPreviewFallback
      ? store.sites
      : store.sites.filter((s) => canActorViewSite(s, actorEmail))
    ).map((s) => s.id)
  );

  const mergedById = new Map<string, AutoPostLog>();
  for (const entry of store.logs) {
    mergedById.set(entry.id, entry);
  }
  for (const entry of d1Logs) {
    mergedById.set(entry.id, entry);
  }

  const scopedLogs = Array.from(mergedById.values())
    .sort((a, b) => b.executedAt.localeCompare(a.executedAt))
    .filter((entry) => {
      if (actor.isLocalPreviewFallback) return true;
      if (allowedSiteIds.has(entry.siteId)) return true;
      return Boolean(entry.actorEmail && entry.actorEmail.trim().toLowerCase() === actorEmail);
    })
    .slice(0, 150);

  return NextResponse.json(
    {
      logs: scopedLogs,
      total: scopedLogs.length,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}
