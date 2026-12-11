import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { evaluateSharedEditorAccess } from '@/lib/collabEngine';
import { listActiveRoomParticipants } from '@/lib/collabRoomHub';
import { matchesDualIdentityOwnership } from '@/lib/identityOwnership';
import { canUserAccessMediaAsset } from '@/lib/recycleBin';
import { readWorkspaceStore } from '@/lib/serverStore';

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')?.trim() ?? '';

  const noIndexHeaders = {
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
  };

  if (!token || token.length < 12) {
    return NextResponse.json(
      { allowed: false, error: 'Token tautan berbagi tidak valid.' },
      { status: 400, headers: noIndexHeaders }
    );
  }

  const store = readWorkspaceStore();
  const matchedSite = store.sites.find(
    (s) => !s.deletedAt && s.collabShare?.shareToken === token
  );

  if (!matchedSite) {
    return NextResponse.json(
      {
        allowed: false,
        error: 'Tautan berbagi editor tidak ditemukan atau telah direset oleh pemilik situs.',
      },
      { status: 404, headers: noIndexHeaders }
    );
  }

  // Strictly verify identity via Auth0 Bearer token (never trust raw unverified ?email= query param!)
  const actor = await resolveRequestActor(req, { allowLocalhostFallback: false });
  const verifiedVisitorEmail = actor.verifiedByAuth0 ? actor.email ?? undefined : undefined;

  const access = evaluateSharedEditorAccess({
    site: matchedSite,
    providedToken: token,
    visitorSsoEmail: verifiedVisitorEmail,
  });

  if (!access.allowed) {
    return NextResponse.json(
      {
        allowed: false,
        canEdit: false,
        roleLabel: access.roleLabel,
        requiresSsoLogin: true,
        error:
          access.reason ??
          'Akses tautan berbagi ditolak. Masuk dengan akun SSO vz.gay yang diundang atau minta pemilik mengaktifkan tautan publik.',
      },
      { status: 403, headers: noIndexHeaders }
    );
  }

  // Strip sensitive owner-only collaborator directory before returning site snapshot to non-owners
  const isOwner =
    actor.verifiedByAuth0 &&
    matchesDualIdentityOwnership(
      { ownerEmail: matchedSite.ownerEmail, ownerSub: matchedSite.ownerSub },
      actor.identity
    );

  const sanitizedSite = isOwner
    ? matchedSite
    : {
        ...matchedSite,
        collabShare: matchedSite.collabShare
          ? {
              ...matchedSite.collabShare,
              collaborators: [],
            }
          : undefined,
      };

  // Isolate media assets: only include assets belonging to this site that are public_site or explicitly accessible by caller
  const accessibleMedia = (store.media ?? []).filter((asset) => {
    if (asset.deletedAt) return false;
    if (asset.siteId !== matchedSite.id) return false;
    return canUserAccessMediaAsset(
      asset,
      actor.verifiedByAuth0 ? actor.identity : undefined,
      {
        isPublicSiteEmbed: asset.visibility === 'public_site',
      }
    ).allowed;
  });

  return NextResponse.json(
    {
      allowed: true,
      canEdit: access.canEdit,
      roleLabel: access.roleLabel,
      verifiedEmail: verifiedVisitorEmail ?? null,
      site: sanitizedSite,
      participants: listActiveRoomParticipants(matchedSite.id),
      media: accessibleMedia,
      mediaFolders: [],
    },
    { headers: noIndexHeaders }
  );
}
