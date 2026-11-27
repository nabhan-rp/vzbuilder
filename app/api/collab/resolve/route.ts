import { NextRequest, NextResponse } from 'next/server';
import {
  evaluateSharedEditorAccess,
  getEffectiveCollabShareConfig,
} from '@/lib/collabEngine';
import { listActiveRoomParticipants } from '@/lib/collabRoomHub';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')?.trim() ?? '';
  const visitorEmail =
    req.nextUrl.searchParams.get('email')?.trim().toLowerCase() ?? undefined;

  const noIndexHeaders = {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
  };

  if (!token) {
    return NextResponse.json(
      { allowed: false, error: 'Token tautan berbagi tidak valid.' },
      { status: 400, headers: noIndexHeaders }
    );
  }

  const store = readWorkspaceStore();
  let matchedSite = store.sites.find((s) => s.collabShare?.shareToken === token);

  // Backfill deterministic demo share token on site_blog_catatan if needed
  if (!matchedSite && token === 'vze_catatan_sharedemo') {
    const idx = store.sites.findIndex((s) => s.id === 'site_blog_catatan');
    if (idx >= 0) {
      const seededCollab = {
        ...getEffectiveCollabShareConfig(store.sites[idx]),
        shareToken: 'vze_catatan_sharedemo',
        shareEnabled: true,
        publicAccessMode: 'edit' as const,
      };
      store.sites[idx] = { ...store.sites[idx], collabShare: seededCollab };
      writeWorkspaceStore(store);
      matchedSite = store.sites[idx];
    }
  }

  if (!matchedSite) {
    return NextResponse.json(
      {
        allowed: false,
        error: 'Tautan berbagi editor tidak ditemukan atau telah direset oleh pemilik situs.',
      },
      { status: 404, headers: noIndexHeaders }
    );
  }

  const access = evaluateSharedEditorAccess({
    site: matchedSite,
    providedToken: token,
    visitorSsoEmail: visitorEmail,
  });

  if (!access.allowed) {
    return NextResponse.json(
      {
        allowed: false,
        canEdit: false,
        roleLabel: access.roleLabel,
        error: access.reason ?? 'Akses tautan berbagi ditolak.',
      },
      { status: 403, headers: noIndexHeaders }
    );
  }

  return NextResponse.json(
    {
      allowed: true,
      canEdit: access.canEdit,
      roleLabel: access.roleLabel,
      site: matchedSite,
      participants: listActiveRoomParticipants(matchedSite.id),
      media: Array.isArray(store.media) ? store.media : [],
      mediaFolders: Array.isArray(store.mediaFolders) ? store.mediaFolders : [],
    },
    { headers: noIndexHeaders }
  );
}
