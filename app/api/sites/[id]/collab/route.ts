import { NextRequest, NextResponse } from 'next/server';
import { appendAuditLogs, detectSiteMutationAuditEvents } from '@/lib/auditLog';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { sanitizeSiteSeoConfig } from '@/lib/seoEngine';
import { sendCollaboratorInviteEmail } from '@/lib/brevoAbuseMailer';
import {
  buildCollaboratorInviteEmailPayload,
  evaluateSharedEditorAccess,
  generateShareToken,
  getEffectiveCollabShareConfig,
  pickPresenceColor,
  validateCollaboratorSsoEmail,
} from '@/lib/collabEngine';
import {
  broadcastSiteMutationToRoom,
  listActiveRoomParticipants,
  removeRoomParticipant,
  upsertRoomParticipant,
} from '@/lib/collabRoomHub';
import {
  readWorkspaceStore,
  syncSiteToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import { matchesDualIdentityOwnership, type DualIdentityContext } from '@/lib/identityOwnership';
import type {
  CollaboratorRole,
  PublicShareAccessMode,
  SiteCollaborator,
  SiteProject,
} from '@/lib/types';

function isSiteOwner(
  site: SiteProject,
  actorIdentity: DualIdentityContext | null | undefined,
  fallbackEmail: string | null
): boolean {
  if (actorIdentity) {
    return matchesDualIdentityOwnership(
      { ownerEmail: site.ownerEmail, ownerSub: site.ownerSub },
      actorIdentity
    );
  }
  if (!fallbackEmail) return false;
  return site.ownerEmail.trim().toLowerCase() === fallbackEmail.trim().toLowerCase();
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = readWorkspaceStore();
  const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
  if (index === -1) {
    return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const site = store.sites[index];
  const collabShare = getEffectiveCollabShareConfig(site, nowIso);
  if (!site.collabShare) {
    store.sites[index] = { ...site, collabShare };
    writeWorkspaceStore(store);
  }

  const actor = await resolveRequestActor(req);
  const providedToken = req.nextUrl.searchParams.get('shareToken')?.trim() || '';
  const owner = actor.authenticated && isSiteOwner(site, actor.identity, actor.email);

  // Only verified site owner may read full collabShare (including shareToken & collaborator emails)
  if (!owner) {
    const tokenAccess = providedToken
      ? evaluateSharedEditorAccess({
          site: { ...site, collabShare },
          providedToken,
          visitorSsoEmail: actor.verifiedByAuth0 ? actor.email ?? undefined : undefined,
        })
      : { allowed: false, canEdit: false, roleLabel: 'denied' as const };

    if (!tokenAccess.allowed) {
      return NextResponse.json(
        { error: 'Autentikasi pemilik atau token berbagi valid diperlukan untuk mengakses ruang kolaborasi.' },
        {
          status: 403,
          headers: {
            'Cache-Control': 'no-store',
            'X-Robots-Tag': 'noindex, nofollow, noarchive',
          },
        }
      );
    }

    // Collaborators/viewers only see active participants & version — never full collaborator email directory or raw token rotation controls
    return NextResponse.json(
      {
        collabShare: {
          shareEnabled: collabShare.shareEnabled,
          publicAccessMode: collabShare.publicAccessMode,
          collabVersion: collabShare.collabVersion,
          updatedAt: collabShare.updatedAt,
          collaborators: [],
        },
        participants: listActiveRoomParticipants(id),
        collabVersion: collabShare.collabVersion,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
        },
      }
    );
  }

  const participants = listActiveRoomParticipants(id);
  return NextResponse.json(
    {
      collabShare,
      participants,
      collabVersion: collabShare.collabVersion,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
      },
    }
  );
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const store = readWorkspaceStore();
    const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const site = store.sites[index];
    const currentCollab = getEffectiveCollabShareConfig(site, nowIso);
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    const actor = await resolveRequestActor(req);
    const owner = actor.authenticated && isSiteOwner(site, actor.identity, actor.email);

    const shareToken =
      typeof body.shareToken === 'string' ? body.shareToken.trim() : '';

    // Helper: authorize room participation (owner OR valid shareToken)
    const authorizeRoom = () => {
      if (owner) {
        return { allowed: true, canEdit: true, role: 'owner' as const };
      }
      if (!shareToken) {
        return {
          allowed: false,
          canEdit: false,
          role: 'viewer' as const,
          reason: 'Token berbagi atau login pemilik SSO diperlukan untuk mengakses kolaborasi.',
        };
      }
      const access = evaluateSharedEditorAccess({
        site: { ...site, collabShare: currentCollab },
        providedToken: shareToken,
        visitorSsoEmail: actor.verifiedByAuth0 ? actor.email ?? undefined : undefined,
      });
      return {
        allowed: access.allowed,
        canEdit: access.canEdit,
        role: access.canEdit ? ('editor' as const) : ('viewer' as const),
        reason: access.reason,
      };
    };

    // 1. Presence Heartbeat / Leave (requires owner OR valid shareToken)
    if (action === 'presence_heartbeat') {
      const auth = authorizeRoom();
      if (!auth.allowed) {
        return NextResponse.json(
          { error: auth.reason ?? 'Tidak diizinkan bergabung ke ruang kolaborasi ini.' },
          { status: 403 }
        );
      }

      const clientId =
        typeof body.clientId === 'string' && body.clientId.trim()
          ? body.clientId.trim().slice(0, 64)
          : `client_${Date.now()}`;
      const displayName =
        typeof body.displayName === 'string' && body.displayName.trim()
          ? body.displayName.trim().slice(0, 48)
          : actor.name || 'Kolaborator';
      const email = actor.email || '';
      const activeTab =
        typeof body.activeTab === 'string' ? body.activeTab.slice(0, 40) : 'blocks';
      const selectedBlockId =
        typeof body.selectedBlockId === 'string'
          ? body.selectedBlockId.slice(0, 64)
          : null;

      const participants = upsertRoomParticipant(id, {
        clientId,
        displayName,
        email,
        role: auth.role,
        colorHex: pickPresenceColor(email || clientId),
        activeTab,
        selectedBlockId,
        lastSeenAt: nowIso,
      });

      return NextResponse.json({
        ok: true,
        participants,
        collabVersion: currentCollab.collabVersion,
      });
    }

    if (action === 'presence_leave') {
      const clientId = typeof body.clientId === 'string' ? body.clientId.trim() : '';
      const participants = clientId
        ? removeRoomParticipant(id, clientId)
        : listActiveRoomParticipants(id);
      return NextResponse.json({ ok: true, participants });
    }

    // 2. Owner-Only Actions: Update Share Settings, Add/Remove Collaborators
    if (
      action === 'update_share_settings' ||
      action === 'add_collaborator' ||
      action === 'remove_collaborator'
    ) {
      if (!owner) {
        return NextResponse.json(
          {
            error:
              'Akses ditolak. Hanya pemilik situs yang terautentikasi yang dapat mengubah pengaturan berbagi atau daftar kolaborator.',
          },
          { status: 403 }
        );
      }
    }

    if (action === 'update_share_settings') {
      const shareEnabled =
        typeof body.shareEnabled === 'boolean'
          ? body.shareEnabled
          : currentCollab.shareEnabled;
      const publicAccessMode: PublicShareAccessMode =
        body.publicAccessMode === 'edit' || body.publicAccessMode === 'view'
          ? body.publicAccessMode
          : currentCollab.publicAccessMode;
      const rotateToken = body.rotateToken === true;

      const updatedCollab = {
        ...currentCollab,
        shareToken: rotateToken ? generateShareToken() : currentCollab.shareToken,
        shareEnabled,
        publicAccessMode,
        collabVersion: currentCollab.collabVersion + 1,
        updatedAt: nowIso,
      };

      const updatedSite: SiteProject = {
        ...site,
        collabShare: updatedCollab,
        updatedAt: nowIso,
      };
      store.sites[index] = updatedSite;
      writeWorkspaceStore(store);

      broadcastSiteMutationToRoom({
        siteId: id,
        site: updatedSite,
        actorClientId: 'share-settings',
        actorName: 'Pengaturan Bagikan',
      });

      return NextResponse.json({
        collabShare: updatedCollab,
        site: updatedSite,
      });
    }

    if (action === 'add_collaborator') {
      const rawEmail = typeof body.email === 'string' ? body.email : '';
      const validation = validateCollaboratorSsoEmail(rawEmail);
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.errorMessage ?? 'Email SSO tidak valid.' },
          { status: 400 }
        );
      }

      const role: CollaboratorRole = body.role === 'viewer' ? 'viewer' : 'editor';
      const invitedByEmail = actor.email || site.ownerEmail;

      const baseOrigin =
        typeof body.origin === 'string' && body.origin.startsWith('http')
          ? body.origin.replace(/\/$/, '')
          : req.nextUrl.origin;
      const shareEditorUrl = `${baseOrigin}/edit/${currentCollab.shareToken}`;

      const emailPayload = buildCollaboratorInviteEmailPayload({
        site,
        collaboratorEmail: validation.normalizedEmail,
        role,
        invitedByEmail,
        shareEditorUrl,
      });

      const deliveryResult = await sendCollaboratorInviteEmail(emailPayload);

      const existingIdx = currentCollab.collaborators.findIndex(
        (c) => c.email.toLowerCase() === validation.normalizedEmail
      );

      const record: SiteCollaborator = {
        id:
          existingIdx >= 0
            ? currentCollab.collaborators[existingIdx].id
            : `col_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        email: validation.normalizedEmail,
        role,
        invitedByEmail,
        invitedAt: nowIso,
        emailDeliveryStatus: deliveryResult === 'sent' ? 'sent_brevo' : deliveryResult,
      };

      const nextCollaborators =
        existingIdx >= 0
          ? currentCollab.collaborators.map((c, idx) => (idx === existingIdx ? record : c))
          : [...currentCollab.collaborators, record];

      const updatedCollab = {
        ...currentCollab,
        collaborators: nextCollaborators,
        collabVersion: currentCollab.collabVersion + 1,
        updatedAt: nowIso,
      };

      const updatedSite: SiteProject = {
        ...site,
        collabShare: updatedCollab,
        updatedAt: nowIso,
      };
      store.sites[index] = updatedSite;
      writeWorkspaceStore(store);

      return NextResponse.json({
        collaborator: record,
        collabShare: updatedCollab,
        emailDelivery: { status: deliveryResult === 'sent' ? 'sent_brevo' : deliveryResult },
      });
    }

    if (action === 'remove_collaborator') {
      const targetEmail =
        typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const nextCollaborators = currentCollab.collaborators.filter(
        (c) => c.email.toLowerCase() !== targetEmail
      );
      const updatedCollab = {
        ...currentCollab,
        collaborators: nextCollaborators,
        collabVersion: currentCollab.collabVersion + 1,
        updatedAt: nowIso,
      };
      const updatedSite: SiteProject = {
        ...site,
        collabShare: updatedCollab,
        updatedAt: nowIso,
      };
      store.sites[index] = updatedSite;
      writeWorkspaceStore(store);

      return NextResponse.json({
        collabShare: updatedCollab,
      });
    }

    // 5. Real-time Collaborative Sync Patch (ALWAYS requires verified owner OR valid shareToken with canEdit!)
    if (action === 'sync_patch') {
      const auth = authorizeRoom();
      if (!auth.allowed || !auth.canEdit) {
        return NextResponse.json(
          {
            error:
              auth.reason ??
              'Akses ditolak: Anda tidak memiliki izin edit untuk menyimpan perubahan pada situs ini.',
          },
          { status: 403 }
        );
      }

      const clientId =
        typeof body.clientId === 'string' && body.clientId.trim()
          ? body.clientId.trim().slice(0, 64)
          : 'collab-peer';
      const displayName =
        typeof body.displayName === 'string' && body.displayName.trim()
          ? body.displayName.trim().slice(0, 48)
          : actor.name || 'Kolaborator';

      const patch = (body.patch ?? {}) as Partial<SiteProject>;
      const updatedCollab = {
        ...currentCollab,
        collabVersion: currentCollab.collabVersion + 1,
        updatedAt: nowIso,
      };

      const nextStatus =
        patch.status === 'published' || patch.status === 'draft'
          ? patch.status
          : site.status;

      const updatedSite: SiteProject = {
        ...site,
        status: nextStatus,
        name:
          typeof patch.name === 'string' && patch.name.trim().length >= 2
            ? patch.name.trim().slice(0, 80)
            : site.name,
        seoTitle:
          typeof patch.seoTitle === 'string'
            ? patch.seoTitle.slice(0, 140)
            : site.seoTitle,
        seoDescription:
          typeof patch.seoDescription === 'string'
            ? patch.seoDescription.slice(0, 260)
            : site.seoDescription,
        seoConfig: patch.seoConfig
          ? sanitizeSiteSeoConfig(patch.seoConfig, site.seoConfig)
          : site.seoConfig,
        theme: patch.theme ? { ...site.theme, ...patch.theme } : site.theme,
        blocks: Array.isArray(patch.blocks) ? patch.blocks : site.blocks,
        posts: Array.isArray(patch.posts) ? patch.posts : site.posts,
        products: Array.isArray(patch.products) ? patch.products : site.products,
        collabShare: updatedCollab,
        updatedAt: nowIso,
        publishedAt:
          nextStatus === 'published' ? site.publishedAt ?? nowIso : site.publishedAt,
      };

      const collabAuditLogs = detectSiteMutationAuditEvents(
        site,
        updatedSite,
        displayName || 'Collaborator',
        nowIso
      );
      store.sites[index] = updatedSite;
      store.logs = appendAuditLogs(store.logs, collabAuditLogs);
      writeWorkspaceStore(store);
      await syncSiteToCloudflareEdge(updatedSite);

      broadcastSiteMutationToRoom({
        siteId: id,
        site: updatedSite,
        actorClientId: clientId,
        actorName: displayName,
      });

      return NextResponse.json({
        site: updatedSite,
        collabVersion: updatedCollab.collabVersion,
      });
    }

    return NextResponse.json({ error: 'Aksi kolaborasi tidak dikenal.' }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memproses permintaan kolaborasi.' },
      { status: 400 }
    );
  }
}
