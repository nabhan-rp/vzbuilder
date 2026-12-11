import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { appendAuditLogs, createSiteAuditLogEntry } from '@/lib/auditLog';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { sendCollaboratorInviteEmail } from '@/lib/brevoAbuseMailer';
import { broadcastSiteMutationToRoom } from '@/lib/collabRoomHub';
import {
  hydrateWorkspaceStoreFromEdge,
  syncSiteToCloudflareEdge,
  syncTransferredMediaOwnerToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import {
  buildOwnershipTransferEmailPayload,
  createPendingOwnershipTransfer,
  executeOwnershipTransferCompletion,
  getEffectiveOwnershipTransferState,
  getServiceDisplayName,
  normalizeTransferEmail,
  resolvePendingOwnershipTransferRejection,
  validateOwnershipTransferRequest,
} from '@/lib/siteOwnershipTransfer';
import {
  matchesDualIdentityOwnership,
  type DualIdentityContext,
} from '@/lib/identityOwnership';
import type { SiteOwnershipTransferMode, SiteProject } from '@/lib/types';

function constantTimeTokenMatch(expected: string, provided: string): boolean {
  if (!expected || !provided) return false;
  const a = crypto.createHash('sha256').update(expected).digest();
  const b = crypto.createHash('sha256').update(provided).digest();
  return crypto.timingSafeEqual(a, b);
}

function isVerifiedSiteOwner(
  site: SiteProject,
  actor: {
    authenticated: boolean;
    email: string | null;
    identity?: DualIdentityContext | null;
    isLocalPreviewFallback?: boolean;
  }
): boolean {
  if (!actor.authenticated) return false;
  if (actor.isLocalPreviewFallback) return true;
  if (actor.identity) {
    return matchesDualIdentityOwnership(
      { ownerEmail: site.ownerEmail, ownerSub: site.ownerSub },
      actor.identity
    );
  }
  if (!actor.email) return false;
  return normalizeTransferEmail(site.ownerEmail) === normalizeTransferEmail(actor.email);
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk mengakses status transfer kepemilikan.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const store = await hydrateWorkspaceStoreFromEdge(actor.identity);
  const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
  if (index === -1) {
    return NextResponse.json(
      { error: 'Situs tidak ditemukan.' },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  const site = store.sites[index];
  const state = getEffectiveOwnershipTransferState(site);
  const isOwner = isVerifiedSiteOwner(site, actor);
  const isRecipient = Boolean(
    state.pending &&
      matchesDualIdentityOwnership({ ownerEmail: state.pending.toEmail }, actor.identity)
  );

  if (!isOwner && !isRecipient) {
    return NextResponse.json(
      { error: 'Akses ditolak. Anda bukan pemilik maupun penerima transfer situs ini.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      siteId: site.id,
      service: site.service,
      ownerEmail: site.ownerEmail,
      isOwner,
      isRecipient,
      ownershipTransfer: state,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengelola transfer kepemilikan situs.' },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const store = await hydrateWorkspaceStoreFromEdge(actor.identity);
    const index = store.sites.findIndex((s) => s.id === id && !s.deletedAt);
    if (index === -1) {
      return NextResponse.json(
        { error: 'Situs tidak ditemukan atau berada di Recycle Bin.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const site = store.sites[index];
    const body = (await req.json()) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action.trim() : '';
    const nowIso = new Date().toISOString();
    const actorEmail = normalizeTransferEmail(actor.email);
    const isOwner = isVerifiedSiteOwner(site, actor);
    const serviceLabel = getServiceDisplayName(site.service);
    const portalOrigin = req.nextUrl.origin.replace(/\/$/, '');

    // 1. INITIATE (2-Step Invite) or DIRECT HANDOVER (Immediate Owner-Confirmed Transfer)
    if (action === 'initiate' || action === 'direct_transfer') {
      const targetEmail = typeof body.targetEmail === 'string' ? body.targetEmail : '';
      const confirmationHostname =
        typeof body.confirmationHostname === 'string' ? body.confirmationHostname : '';
      const retainPreviousOwnerAsEditor = body.retainPreviousOwnerAsEditor !== false;
      const transferSiteMedia = body.transferSiteMedia !== false;
      const rotateSecurityTokens = body.rotateSecurityTokens !== false;
      const note = typeof body.note === 'string' ? body.note : undefined;

      const validation = validateOwnershipTransferRequest({
        site,
        targetEmail,
        confirmationHostname,
        actorEmail: actor.email,
        actorIdentity: actor.identity,
        isLocalPreviewFallback: actor.isLocalPreviewFallback,
      });

      if (!validation.valid) {
        const status =
          validation.errorCode === 'NOT_SITE_OWNER'
            ? 403
            : validation.errorCode === 'SITE_DELETED'
              ? 409
              : 400;
        return NextResponse.json(
          {
            error: validation.errorMessage ?? 'Permintaan transfer kepemilikan tidak valid.',
            code: validation.errorCode,
          },
          { status, headers: NO_STORE_HEADERS }
        );
      }

      const mode: SiteOwnershipTransferMode =
        action === 'direct_transfer' ? 'direct_handover' : 'invite_accept';
      const token = `vzt_${crypto.randomBytes(24).toString('hex')}`;

      const { pending, nextState } = createPendingOwnershipTransfer({
        site,
        toEmail: validation.normalizedTargetEmail,
        initiatedByEmail: actorEmail,
        mode,
        retainPreviousOwnerAsEditor,
        transferSiteMedia,
        rotateSecurityTokens,
        note,
        token,
        nowIso,
      });

      if (action === 'direct_transfer') {
        const completion = executeOwnershipTransferCompletion({
          site: { ...site, ownershipTransfer: nextState },
          transfer: pending,
          actorEmail,
          mediaList: store.media ?? [],
          newWebhookSuffix: crypto.randomBytes(2).toString('hex'),
          nowIso,
        });

        const edgeSync = await syncSiteToCloudflareEdge(completion.updatedSite);
        if (edgeSync.cloudRequired && !edgeSync.persisted) {
          return NextResponse.json(
            { error: 'Gagal menyinkronkan transfer kepemilikan ke database cloud (D1/KV).' },
            { status: 503, headers: NO_STORE_HEADERS }
          );
        }

        if (completion.transferredMediaIds.length > 0) {
          await syncTransferredMediaOwnerToCloudflareEdge(
            completion.transferredMediaIds,
            completion.updatedSite.ownerEmail
          );
        }

        const emailPayload = buildOwnershipTransferEmailPayload({
          site: completion.updatedSite,
          transfer: pending,
          completed: true,
          portalOrigin,
        });
        const emailStatus = await sendCollaboratorInviteEmail(emailPayload);

        const auditEntry = createSiteAuditLogEntry({
          siteId: site.id,
          siteHostname: site.hostname,
          siteName: site.name,
          actionType: 'ownership_transferred',
          actionLabel: 'Ownership Transferred',
          actorEmail,
          trigger: 'studio',
          message: `Kepemilikan situs ${serviceLabel} "${site.name}" (${site.hostname}) dipindahkan langsung dari ${site.ownerEmail} ke ${completion.updatedSite.ownerEmail}${completion.transferredMediaIds.length > 0 ? ` (+${completion.transferredMediaIds.length} aset media)` : ''}.`,
          executedAt: nowIso,
        });

        store.sites[index] = completion.updatedSite;
        store.media = completion.updatedMedia;
        store.logs = appendAuditLogs(store.logs, [auditEntry]);
        writeWorkspaceStore(store);

        broadcastSiteMutationToRoom({
          siteId: site.id,
          site: completion.updatedSite,
          actorClientId: 'ownership-transfer',
          actorName: actor.name || actorEmail,
        });

        return NextResponse.json(
          {
            ok: true,
            status: 'completed',
            site: completion.updatedSite,
            transferredMediaCount: completion.transferredMediaIds.length,
            emailDelivery: { status: emailStatus === 'sent' ? 'sent_brevo' : emailStatus },
            auditLogs: [auditEntry],
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      // 2-step pending invitation
      const emailPayload = buildOwnershipTransferEmailPayload({
        site,
        transfer: pending,
        completed: false,
        portalOrigin,
      });
      const emailStatus = await sendCollaboratorInviteEmail(emailPayload);
      const pendingWithEmail = {
        ...pending,
        emailDeliveryStatus:
          emailStatus === 'sent' ? ('sent_brevo' as const) : emailStatus,
      };
      const updatedSite: SiteProject = {
        ...site,
        ownershipTransfer: {
          ...nextState,
          pending: pendingWithEmail,
        },
        updatedAt: nowIso,
      };

      const edgeSync = await syncSiteToCloudflareEdge(updatedSite);
      if (edgeSync.cloudRequired && !edgeSync.persisted) {
        return NextResponse.json(
          { error: 'Gagal menyimpan undangan transfer ke database cloud (D1/KV).' },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }

      const auditEntry = createSiteAuditLogEntry({
        siteId: site.id,
        siteHostname: site.hostname,
        siteName: site.name,
        actionType: 'ownership_transfer_initiated',
        actionLabel: 'Ownership Transfer Initiated',
        actorEmail,
        trigger: 'studio',
        message: `Undangan transfer kepemilikan ${serviceLabel} "${site.name}" (${site.hostname}) dikirim ke ${pendingWithEmail.toEmail} (berlaku 7 hari).`,
        executedAt: nowIso,
      });

      store.sites[index] = updatedSite;
      store.logs = appendAuditLogs(store.logs, [auditEntry]);
      writeWorkspaceStore(store);

      broadcastSiteMutationToRoom({
        siteId: site.id,
        site: updatedSite,
        actorClientId: 'ownership-transfer',
        actorName: actor.name || actorEmail,
      });

      return NextResponse.json(
        {
          ok: true,
          status: 'pending',
          site: updatedSite,
          pendingTransfer: pendingWithEmail,
          emailDelivery: { status: pendingWithEmail.emailDeliveryStatus },
          auditLogs: [auditEntry],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // 2. CANCEL PENDING TRANSFER (Owner only)
    if (action === 'cancel') {
      if (!isOwner) {
        return NextResponse.json(
          { error: 'Akses ditolak. Hanya pemilik situs yang dapat membatalkan transfer.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      const currentState = getEffectiveOwnershipTransferState(site);
      if (!currentState.pending) {
        return NextResponse.json(
          { error: 'Tidak ada permintaan transfer kepemilikan yang sedang menunggu.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const cancelledTo = currentState.pending.toEmail;
      const { updatedSite } = resolvePendingOwnershipTransferRejection({
        site,
        outcome: 'cancelled',
        actorEmail,
        nowIso,
      });

      const edgeSync = await syncSiteToCloudflareEdge(updatedSite);
      if (edgeSync.cloudRequired && !edgeSync.persisted) {
        return NextResponse.json(
          { error: 'Gagal menyinkronkan pembatalan transfer ke database cloud.' },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }

      const auditEntry = createSiteAuditLogEntry({
        siteId: site.id,
        siteHostname: site.hostname,
        siteName: site.name,
        actionType: 'ownership_transfer_cancelled',
        actionLabel: 'Ownership Transfer Cancelled',
        actorEmail,
        trigger: 'studio',
        message: `Permintaan transfer kepemilikan "${site.name}" (${site.hostname}) ke ${cancelledTo} dibatalkan oleh pemilik.`,
        executedAt: nowIso,
      });

      store.sites[index] = updatedSite;
      store.logs = appendAuditLogs(store.logs, [auditEntry]);
      writeWorkspaceStore(store);

      broadcastSiteMutationToRoom({
        siteId: site.id,
        site: updatedSite,
        actorClientId: 'ownership-transfer',
        actorName: actor.name || actorEmail,
      });

      return NextResponse.json(
        {
          ok: true,
          status: 'cancelled',
          site: updatedSite,
          auditLogs: [auditEntry],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // 3. ACCEPT or DECLINE PENDING TRANSFER (Recipient only, or verified token in local preview)
    if (action === 'accept' || action === 'decline') {
      const currentState = getEffectiveOwnershipTransferState(site);
      const pending = currentState.pending;
      if (!pending) {
        return NextResponse.json(
          { error: 'Undangan transfer kepemilikan tidak ditemukan atau sudah kedaluwarsa.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const providedToken =
        typeof body.transferToken === 'string' ? body.transferToken.trim() : '';
      const isRecipientByEmail = matchesDualIdentityOwnership(
        { ownerEmail: pending.toEmail },
        actor.identity
      );
      const isLocalPreviewWithToken =
        Boolean(actor.isLocalPreviewFallback) &&
        constantTimeTokenMatch(pending.token, providedToken);

      if (!isRecipientByEmail && !isLocalPreviewWithToken) {
        return NextResponse.json(
          {
            error: `Akses ditolak. Transfer ini ditujukan khusus untuk akun SSO ${pending.toEmail}.`,
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      if (action === 'decline') {
        const { updatedSite } = resolvePendingOwnershipTransferRejection({
          site,
          outcome: 'declined',
          actorEmail: isRecipientByEmail ? actorEmail : pending.toEmail,
          nowIso,
        });

        const edgeSync = await syncSiteToCloudflareEdge(updatedSite);
        if (edgeSync.cloudRequired && !edgeSync.persisted) {
          return NextResponse.json(
            { error: 'Gagal menyinkronkan penolakan transfer ke database cloud.' },
            { status: 503, headers: NO_STORE_HEADERS }
          );
        }

        const auditEntry = createSiteAuditLogEntry({
          siteId: site.id,
          siteHostname: site.hostname,
          siteName: site.name,
          actionType: 'ownership_transfer_cancelled',
          actionLabel: 'Ownership Transfer Declined',
          actorEmail: isRecipientByEmail ? actorEmail : pending.toEmail,
          trigger: 'dashboard',
          message: `Undangan transfer kepemilikan "${site.name}" (${site.hostname}) ditolak oleh penerima (${pending.toEmail}).`,
          executedAt: nowIso,
        });

        store.sites[index] = updatedSite;
        store.logs = appendAuditLogs(store.logs, [auditEntry]);
        writeWorkspaceStore(store);

        return NextResponse.json(
          {
            ok: true,
            status: 'declined',
            site: updatedSite,
            auditLogs: [auditEntry],
          },
          { headers: NO_STORE_HEADERS }
        );
      }

      // Accept transfer -> finalize ownership handover
      const completion = executeOwnershipTransferCompletion({
        site,
        transfer: pending,
        actorEmail: isRecipientByEmail ? actorEmail : pending.toEmail,
        mediaList: store.media ?? [],
        newWebhookSuffix: crypto.randomBytes(2).toString('hex'),
        nowIso,
      });

      const edgeSync = await syncSiteToCloudflareEdge(completion.updatedSite);
      if (edgeSync.cloudRequired && !edgeSync.persisted) {
        return NextResponse.json(
          { error: 'Gagal menyelesaikan transfer kepemilikan di database cloud (D1/KV).' },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }

      if (completion.transferredMediaIds.length > 0) {
        await syncTransferredMediaOwnerToCloudflareEdge(
          completion.transferredMediaIds,
          completion.updatedSite.ownerEmail
        );
      }

      const emailPayload = buildOwnershipTransferEmailPayload({
        site: completion.updatedSite,
        transfer: pending,
        completed: true,
        portalOrigin,
      });
      const emailStatus = await sendCollaboratorInviteEmail(emailPayload);

      const auditEntry = createSiteAuditLogEntry({
        siteId: site.id,
        siteHostname: site.hostname,
        siteName: site.name,
        actionType: 'ownership_transferred',
        actionLabel: 'Ownership Transferred',
        actorEmail: isRecipientByEmail ? actorEmail : pending.toEmail,
        trigger: 'dashboard',
        message: `Kepemilikan situs ${serviceLabel} "${site.name}" (${site.hostname}) resmi diterima oleh ${completion.updatedSite.ownerEmail} dari ${pending.fromEmail}${completion.transferredMediaIds.length > 0 ? ` (+${completion.transferredMediaIds.length} aset media)` : ''}.`,
        executedAt: nowIso,
      });

      store.sites[index] = completion.updatedSite;
      store.media = completion.updatedMedia;
      store.logs = appendAuditLogs(store.logs, [auditEntry]);
      writeWorkspaceStore(store);

      broadcastSiteMutationToRoom({
        siteId: site.id,
        site: completion.updatedSite,
        actorClientId: 'ownership-transfer',
        actorName: completion.updatedSite.ownerEmail,
      });

      return NextResponse.json(
        {
          ok: true,
          status: 'completed',
          site: completion.updatedSite,
          transferredMediaCount: completion.transferredMediaIds.length,
          emailDelivery: { status: emailStatus === 'sent' ? 'sent_brevo' : emailStatus },
          auditLogs: [auditEntry],
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: 'Aksi transfer kepemilikan tidak dikenal.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Gagal memproses transfer kepemilikan situs.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
