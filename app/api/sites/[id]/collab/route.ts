import { NextRequest, NextResponse } from 'next/server';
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
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';
import type {
  CollaboratorRole,
  PublicShareAccessMode,
  SiteCollaborator,
  SiteProject,
} from '@/lib/types';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = readWorkspaceStore();
  const index = store.sites.findIndex((s) => s.id === id);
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
    const index = store.sites.findIndex((s) => s.id === id);
    if (index === -1) {
      return NextResponse.json({ error: 'Situs tidak ditemukan.' }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const site = store.sites[index];
    const currentCollab = getEffectiveCollabShareConfig(site, nowIso);
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';

    // 1. Presence Heartbeat / Leave
    if (action === 'presence_heartbeat') {
      const clientId =
        typeof body.clientId === 'string' && body.clientId.trim()
          ? body.clientId.trim().slice(0, 64)
          : `client_${Date.now()}`;
      const displayName =
        typeof body.displayName === 'string' && body.displayName.trim()
          ? body.displayName.trim().slice(0, 48)
          : 'Kolaborator';
      const email =
        typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
      const role: 'owner' | 'editor' | 'viewer' =
        body.role === 'owner' || body.role === 'editor' ? body.role : 'viewer';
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
        role,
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

    // 2. Update Public Share Link Settings or Rotate Share Token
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

    // 3. Add Collaborator via SSO Login Email + Brevo Transactional Email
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
      const invitedByEmail =
        typeof body.invitedByEmail === 'string' && body.invitedByEmail.trim()
          ? body.invitedByEmail.trim().toLowerCase()
          : site.ownerEmail || 'nabhanraflipratama.id@gmail.com';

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

    // 4. Remove Collaborator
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

    // 5. Real-time Collaborative Sync Patch (from Shared Editor or Studio)
    if (action === 'sync_patch') {
      const shareToken =
        typeof body.shareToken === 'string' ? body.shareToken.trim() : undefined;
      const visitorEmail =
        typeof body.visitorEmail === 'string'
          ? body.visitorEmail.trim().toLowerCase()
          : undefined;
      const clientId =
        typeof body.clientId === 'string' ? body.clientId.trim() : 'collab-peer';
      const displayName =
        typeof body.displayName === 'string' ? body.displayName.trim() : 'Kolaborator';

      // If accessed via shareToken, strictly enforce View-Only vs Can Edit permission
      if (shareToken) {
        const access = evaluateSharedEditorAccess({
          site,
          providedToken: shareToken,
          visitorSsoEmail: visitorEmail,
        });
        if (!access.allowed || !access.canEdit) {
          return NextResponse.json(
            {
              error:
                access.reason ??
                'Mode Baca-Saja (View-Only): Anda tidak memiliki izin untuk mengubah situs ini.',
            },
            { status: 403 }
          );
        }
      }

      const patch = (body.patch ?? {}) as Partial<SiteProject>;
      const updatedCollab = {
        ...currentCollab,
        collabVersion: currentCollab.collabVersion + 1,
        updatedAt: nowIso,
      };

      const updatedSite: SiteProject = {
        ...site,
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
        theme: patch.theme ? { ...site.theme, ...patch.theme } : site.theme,
        blocks: Array.isArray(patch.blocks) ? patch.blocks : site.blocks,
        posts: Array.isArray(patch.posts) ? patch.posts : site.posts,
        products: Array.isArray(patch.products) ? patch.products : site.products,
        collabShare: updatedCollab,
        updatedAt: nowIso,
      };

      store.sites[index] = updatedSite;
      writeWorkspaceStore(store);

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
