import {
  DEFAULT_BREVO_SENDER_EMAIL,
  DEFAULT_BREVO_SENDER_NAME,
  escapeEmailHtml,
  sanitizeReportUrlForEmail,
  stripEmailHeaderControlChars,
  type BrevoSmtpEmailPayload,
} from './brevoAbuseMailer';
import {
  generateShareToken,
  getEffectiveCollabShareConfig,
  validateCollaboratorSsoEmail,
} from './collabEngine';
import {
  matchesDualIdentityOwnership,
  type DualIdentityContext,
} from './identityOwnership';
import type {
  IncomingSiteTransferSummary,
  ServiceType,
  SiteMediaAsset,
  SiteOwnershipTransferHistoryEntry,
  SiteOwnershipTransferMode,
  SiteOwnershipTransferState,
  SitePendingOwnershipTransfer,
  SiteProject,
} from './types';

export const OWNERSHIP_TRANSFER_TTL_DAYS = 7;
export const OWNERSHIP_TRANSFER_TTL_MS = OWNERSHIP_TRANSFER_TTL_DAYS * 24 * 60 * 60 * 1000;
const MAX_TRANSFER_HISTORY_ITEMS = 30;

export function normalizeTransferEmail(raw: string | null | undefined): string {
  return stripEmailHeaderControlChars(raw ?? '').toLowerCase();
}

export function getServiceDisplayName(service: ServiceType): string {
  if (service === 'blog') return 'Go-Blog (*.kaca.blog)';
  if (service === 'business') return 'VZ Business Marketplace (*.jajanan.online)';
  return 'VZ Web Builder (*.orgz.top / *.kopi.pw)';
}

export function getEffectiveOwnershipTransferState(
  site: SiteProject,
  nowMs: number = Date.now()
): SiteOwnershipTransferState {
  const existing = site.ownershipTransfer;
  const history = Array.isArray(existing?.history) ? [...existing.history] : [];
  const pending = existing?.pending ?? null;

  if (!pending) {
    return { pending: null, history };
  }

  const expiresMs = Date.parse(pending.expiresAt);
  if (!Number.isNaN(expiresMs) && nowMs > expiresMs) {
    const expiredEntry: SiteOwnershipTransferHistoryEntry = {
      id: pending.id,
      fromEmail: pending.fromEmail,
      toEmail: pending.toEmail,
      mode: pending.mode,
      status: 'expired',
      retainPreviousOwnerAsEditor: pending.retainPreviousOwnerAsEditor,
      transferSiteMedia: pending.transferSiteMedia,
      note: pending.note,
      actorEmail: 'system@vz.gay',
      initiatedAt: pending.createdAt,
      resolvedAt: new Date(nowMs).toISOString(),
    };
    return {
      pending: null,
      history: [expiredEntry, ...history].slice(0, MAX_TRANSFER_HISTORY_ITEMS),
    };
  }

  return { pending, history };
}

export interface OwnershipTransferValidationInput {
  site: SiteProject;
  targetEmail: string;
  confirmationHostname: string;
  actorEmail: string;
  actorIdentity?: DualIdentityContext | null;
  isLocalPreviewFallback?: boolean;
}

export interface OwnershipTransferValidationResult {
  valid: boolean;
  normalizedTargetEmail: string;
  errorCode?:
    | 'SITE_DELETED'
    | 'NOT_SITE_OWNER'
    | 'INVALID_EMAIL_FORMAT'
    | 'DISALLOWED_INTERNAL_MAIL_DOMAIN'
    | 'SAME_AS_CURRENT_OWNER'
    | 'HOSTNAME_CONFIRMATION_MISMATCH';
  errorMessage?: string;
}

/**
 * Validates an ownership transfer request for any of the 3 VZ services
 * (VZ Web Builder, VZ Business Marketplace, or Go-Blog).
 */
export function validateOwnershipTransferRequest(
  input: OwnershipTransferValidationInput
): OwnershipTransferValidationResult {
  const normalizedTarget = normalizeTransferEmail(input.targetEmail);

  if (input.site.deletedAt) {
    return {
      valid: false,
      normalizedTargetEmail: normalizedTarget,
      errorCode: 'SITE_DELETED',
      errorMessage:
        'Situs yang berada di Recycle Bin tidak dapat ditransfer. Pulihkan situs terlebih dahulu.',
    };
  }

  const currentOwner = normalizeTransferEmail(input.site.ownerEmail);
  const actor = normalizeTransferEmail(input.actorEmail);
  const isOwner =
    Boolean(input.isLocalPreviewFallback) ||
    Boolean(actor && actor === currentOwner) ||
    Boolean(
      input.actorIdentity &&
        matchesDualIdentityOwnership(
          { ownerEmail: input.site.ownerEmail, ownerSub: input.site.ownerSub },
          input.actorIdentity
        )
    );

  if (!isOwner) {
    return {
      valid: false,
      normalizedTargetEmail: normalizedTarget,
      errorCode: 'NOT_SITE_OWNER',
      errorMessage:
        'Akses ditolak. Hanya pemilik sah situs yang dapat melakukan transfer kepemilikan.',
    };
  }

  const emailCheck = validateCollaboratorSsoEmail(input.targetEmail);
  if (!emailCheck.valid) {
    return {
      valid: false,
      normalizedTargetEmail: emailCheck.normalizedEmail,
      errorCode: emailCheck.errorCode ?? 'INVALID_EMAIL_FORMAT',
      errorMessage:
        emailCheck.errorMessage ??
        'Masukkan alamat email akun SSO penerima yang valid (bukan @imy.li atau mail.vz.gay).',
    };
  }

  if (emailCheck.normalizedEmail === currentOwner) {
    return {
      valid: false,
      normalizedTargetEmail: emailCheck.normalizedEmail,
      errorCode: 'SAME_AS_CURRENT_OWNER',
      errorMessage:
        'Email penerima sama dengan pemilik situs saat ini. Masukkan email akun SSO pemilik baru.',
    };
  }

  const expectedHost = input.site.hostname.trim().toLowerCase();
  const providedHost = (input.confirmationHostname ?? '').trim().toLowerCase();
  if (!providedHost || providedHost !== expectedHost) {
    return {
      valid: false,
      normalizedTargetEmail: emailCheck.normalizedEmail,
      errorCode: 'HOSTNAME_CONFIRMATION_MISMATCH',
      errorMessage: `Ketik persis subdomain "${input.site.hostname}" untuk mengonfirmasi transfer kepemilikan.`,
    };
  }

  return {
    valid: true,
    normalizedTargetEmail: emailCheck.normalizedEmail,
  };
}

export function sanitizeTransferNote(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = stripEmailHeaderControlChars(raw).slice(0, 240);
  return cleaned.length > 0 ? cleaned : undefined;
}

export function createPendingOwnershipTransfer(params: {
  site: SiteProject;
  toEmail: string;
  initiatedByEmail: string;
  mode: SiteOwnershipTransferMode;
  retainPreviousOwnerAsEditor: boolean;
  transferSiteMedia: boolean;
  rotateSecurityTokens: boolean;
  note?: string;
  token: string;
  nowIso?: string;
}): {
  pending: SitePendingOwnershipTransfer;
  nextState: SiteOwnershipTransferState;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso) || Date.now();
  const expiresAt = new Date(nowMs + OWNERSHIP_TRANSFER_TTL_MS).toISOString();
  const currentState = getEffectiveOwnershipTransferState(params.site, nowMs);

  const history = [...currentState.history];
  if (currentState.pending) {
    history.unshift({
      id: currentState.pending.id,
      fromEmail: currentState.pending.fromEmail,
      toEmail: currentState.pending.toEmail,
      mode: currentState.pending.mode,
      status: 'cancelled',
      retainPreviousOwnerAsEditor: currentState.pending.retainPreviousOwnerAsEditor,
      transferSiteMedia: currentState.pending.transferSiteMedia,
      note: 'Digantikan oleh permintaan transfer baru.',
      actorEmail: normalizeTransferEmail(params.initiatedByEmail),
      initiatedAt: currentState.pending.createdAt,
      resolvedAt: nowIso,
    });
  }

  const pending: SitePendingOwnershipTransfer = {
    id: `trf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    token: params.token,
    fromEmail: normalizeTransferEmail(params.site.ownerEmail),
    toEmail: normalizeTransferEmail(params.toEmail),
    mode: params.mode,
    retainPreviousOwnerAsEditor: Boolean(params.retainPreviousOwnerAsEditor),
    transferSiteMedia: Boolean(params.transferSiteMedia),
    rotateSecurityTokens: Boolean(params.rotateSecurityTokens),
    note: sanitizeTransferNote(params.note),
    initiatedByEmail: normalizeTransferEmail(params.initiatedByEmail),
    createdAt: nowIso,
    expiresAt,
  };

  return {
    pending,
    nextState: {
      pending,
      history: history.slice(0, MAX_TRANSFER_HISTORY_ITEMS),
    },
  };
}

/**
 * Executes ownership transfer completion across all 3 services (builder, business, blog):
 * - Updates site.ownerEmail to the new owner
 * - Removes new owner from collaborators list (now owner)
 * - Optionally retains previous owner as an 'editor' collaborator
 * - Optionally rotates collabShare.shareToken & webhookTokenPreview for clean security handover
 * - Optionally transfers ownership of site-scoped media assets
 * - Records immutable history entry
 */
export function executeOwnershipTransferCompletion(params: {
  site: SiteProject;
  transfer: SitePendingOwnershipTransfer;
  actorEmail: string;
  mediaList?: SiteMediaAsset[];
  newWebhookSuffix?: string;
  nowIso?: string;
}): {
  updatedSite: SiteProject;
  updatedMedia: SiteMediaAsset[];
  transferredMediaIds: string[];
  historyEntry: SiteOwnershipTransferHistoryEntry;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso) || Date.now();
  const previousOwner = normalizeTransferEmail(params.site.ownerEmail);
  const newOwner = normalizeTransferEmail(params.transfer.toEmail);
  const actor = normalizeTransferEmail(params.actorEmail) || newOwner;

  const currentCollab = getEffectiveCollabShareConfig(params.site, nowIso);
  // Remove new owner from collaborators (they are now owner)
  let nextCollaborators = currentCollab.collaborators.filter(
    (c) => normalizeTransferEmail(c.email) !== newOwner
  );

  // Optionally retain previous owner as an editor collaborator
  if (params.transfer.retainPreviousOwnerAsEditor && previousOwner && previousOwner !== newOwner) {
    const existingPrevIdx = nextCollaborators.findIndex(
      (c) => normalizeTransferEmail(c.email) === previousOwner
    );
    const retainedRecord = {
      id:
        existingPrevIdx >= 0
          ? nextCollaborators[existingPrevIdx].id
          : `col_prev_${Date.now().toString(36)}`,
      email: previousOwner,
      role: 'editor' as const,
      invitedByEmail: newOwner,
      invitedAt: nowIso,
    };
    nextCollaborators =
      existingPrevIdx >= 0
        ? nextCollaborators.map((c, idx) => (idx === existingPrevIdx ? retainedRecord : c))
        : [...nextCollaborators, retainedRecord];
  }

  const nextCollabShare = {
    ...currentCollab,
    shareToken: params.transfer.rotateSecurityTokens
      ? generateShareToken(params.site.id)
      : currentCollab.shareToken,
    collaborators: nextCollaborators,
    collabVersion: currentCollab.collabVersion + 1,
    updatedAt: nowIso,
  };

  // Optional media asset ownership transfer for assets attached to this site
  const transferredMediaIds: string[] = [];
  const sourceMedia = Array.isArray(params.mediaList) ? params.mediaList : [];
  const updatedMedia = sourceMedia.map((asset) => {
    if (!params.transfer.transferSiteMedia) return asset;
    if (asset.siteId !== params.site.id || asset.deletedAt) return asset;
    const assetOwner = normalizeTransferEmail(asset.ownerEmail);
    if (assetOwner !== previousOwner) return asset;
    transferredMediaIds.push(asset.id);
    return {
      ...asset,
      ownerEmail: newOwner,
      updatedAt: nowIso,
    };
  });

  const currentTransferState = getEffectiveOwnershipTransferState(params.site, nowMs);
  const historyEntry: SiteOwnershipTransferHistoryEntry = {
    id: params.transfer.id,
    fromEmail: previousOwner,
    toEmail: newOwner,
    mode: params.transfer.mode,
    status: 'completed',
    retainPreviousOwnerAsEditor: params.transfer.retainPreviousOwnerAsEditor,
    transferSiteMedia: params.transfer.transferSiteMedia,
    transferredMediaCount: transferredMediaIds.length,
    note: params.transfer.note,
    actorEmail: actor,
    initiatedAt: params.transfer.createdAt,
    resolvedAt: nowIso,
  };

  const nextWebhookPreview = params.transfer.rotateSecurityTokens
    ? `vzb_live_***${(params.newWebhookSuffix || Math.random().toString(16).slice(2, 6)).slice(0, 4)}`
    : params.site.webhookTokenPreview;

  const updatedSite: SiteProject = {
    ...params.site,
    ownerEmail: newOwner,
    collabShare: nextCollabShare,
    webhookTokenPreview: nextWebhookPreview,
    ownershipTransfer: {
      pending: null,
      history: [historyEntry, ...currentTransferState.history].slice(0, MAX_TRANSFER_HISTORY_ITEMS),
    },
    updatedAt: nowIso,
  };

  return {
    updatedSite,
    updatedMedia,
    transferredMediaIds,
    historyEntry,
  };
}

export function resolvePendingOwnershipTransferRejection(params: {
  site: SiteProject;
  outcome: 'cancelled' | 'declined';
  actorEmail: string;
  nowIso?: string;
}): {
  updatedSite: SiteProject;
  historyEntry: SiteOwnershipTransferHistoryEntry | null;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const nowMs = Date.parse(nowIso) || Date.now();
  const currentState = getEffectiveOwnershipTransferState(params.site, nowMs);

  if (!currentState.pending) {
    return {
      updatedSite: {
        ...params.site,
        ownershipTransfer: currentState,
      },
      historyEntry: null,
    };
  }

  const historyEntry: SiteOwnershipTransferHistoryEntry = {
    id: currentState.pending.id,
    fromEmail: currentState.pending.fromEmail,
    toEmail: currentState.pending.toEmail,
    mode: currentState.pending.mode,
    status: params.outcome,
    retainPreviousOwnerAsEditor: currentState.pending.retainPreviousOwnerAsEditor,
    transferSiteMedia: currentState.pending.transferSiteMedia,
    note: currentState.pending.note,
    actorEmail: normalizeTransferEmail(params.actorEmail),
    initiatedAt: currentState.pending.createdAt,
    resolvedAt: nowIso,
  };

  const updatedSite: SiteProject = {
    ...params.site,
    ownershipTransfer: {
      pending: null,
      history: [historyEntry, ...currentState.history].slice(0, MAX_TRANSFER_HISTORY_ITEMS),
    },
    updatedAt: nowIso,
  };

  return { updatedSite, historyEntry };
}

/**
 * Extracts active incoming ownership transfer invitations for an authenticated user
 * across all 3 services (builder, business, blog).
 */
export function listIncomingSiteTransfersForActor(
  sites: SiteProject[],
  actorEmail: string | null | undefined,
  options: { includeAllPendingForLocalPreview?: boolean; nowMs?: number } = {}
): IncomingSiteTransferSummary[] {
  const normalizedActor = normalizeTransferEmail(actorEmail);
  const nowMs = options.nowMs ?? Date.now();
  const results: IncomingSiteTransferSummary[] = [];

  for (const site of sites) {
    if (site.deletedAt) continue;
    const state = getEffectiveOwnershipTransferState(site, nowMs);
    const pending = state.pending;
    if (!pending) continue;

    const isRecipient = Boolean(normalizedActor && pending.toEmail === normalizedActor);
    if (!isRecipient && !options.includeAllPendingForLocalPreview) continue;

    results.push({
      siteId: site.id,
      siteName: site.name,
      siteHostname: site.hostname,
      service: site.service,
      transferId: pending.id,
      token: pending.token,
      fromEmail: pending.fromEmail,
      toEmail: pending.toEmail,
      retainPreviousOwnerAsEditor: pending.retainPreviousOwnerAsEditor,
      transferSiteMedia: pending.transferSiteMedia,
      rotateSecurityTokens: pending.rotateSecurityTokens,
      note: pending.note,
      createdAt: pending.createdAt,
      expiresAt: pending.expiresAt,
    });
  }

  return results;
}

/**
 * Builds a sanitized HTML + Plain-Text Brevo transactional email payload for
 * site ownership transfer invitation or completed handover.
 */
export function buildOwnershipTransferEmailPayload(params: {
  site: SiteProject;
  transfer: SitePendingOwnershipTransfer;
  completed?: boolean;
  portalOrigin: string;
  senderEmail?: string;
  senderName?: string;
}): BrevoSmtpEmailPayload {
  const safeSiteName = stripEmailHeaderControlChars(params.site.name);
  const safeHost = stripEmailHeaderControlChars(params.site.hostname);
  const safeService = stripEmailHeaderControlChars(getServiceDisplayName(params.site.service));
  const safeFrom = stripEmailHeaderControlChars(params.transfer.fromEmail);
  const safeTo = stripEmailHeaderControlChars(params.transfer.toEmail);
  const safeNote = params.transfer.note ? stripEmailHeaderControlChars(params.transfer.note) : '';
  const safeOrigin = sanitizeReportUrlForEmail(params.portalOrigin || 'https://builder.vz.gay');

  const isCompleted = params.completed === true;
  const subject = isCompleted
    ? `[VZ Builder] Kepemilikan Situs ${safeSiteName} (${safeHost}) Resmi Dipindahkan`
    : `[VZ Builder] Undangan Transfer Kepemilikan Situs — ${safeSiteName} (${safeHost})`;

  const heading = isCompleted
    ? `Kepemilikan Situs Resmi Diserahkan: ${escapeEmailHtml(safeSiteName)}`
    : `Undangan Transfer Kepemilikan Situs: ${escapeEmailHtml(safeSiteName)}`;

  const intro = isCompleted
    ? `<strong>${escapeEmailHtml(safeFrom)}</strong> telah menyerahkan kepemilikan penuh situs <strong>${escapeEmailHtml(safeHost)}</strong> (${escapeEmailHtml(safeService)}) ke akun SSO Anda (<strong>${escapeEmailHtml(safeTo)}</strong>).`
    : `<strong>${escapeEmailHtml(safeFrom)}</strong> mengundang akun SSO Anda (<strong>${escapeEmailHtml(safeTo)}</strong>) untuk mengambil alih kepemilikan penuh situs <strong>${escapeEmailHtml(safeHost)}</strong> (${escapeEmailHtml(safeService)}).`;

  const htmlContent = `<!doctype html>
<html lang="id">
<head><meta name="robots" content="noindex,nofollow" /></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;margin:0;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:24px;">
    <p style="margin:0 0 8px;font-size:12px;color:#2563eb;font-family:monospace;">VZ BUILDER · SITE OWNERSHIP TRANSFER</p>
    <h1 style="margin:0 0 12px;font-size:18px;line-height:1.35;">${heading}</h1>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#334155;">${intro}</p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
      <tr><td style="padding:8px 0;color:#64748b;width:160px;">Layanan</td><td style="padding:8px 0;font-weight:600;">${escapeEmailHtml(safeService)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Subdomain</td><td style="padding:8px 0;font-family:monospace;font-weight:600;">${escapeEmailHtml(safeHost)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Pemilik Sebelumnya</td><td style="padding:8px 0;font-family:monospace;">${escapeEmailHtml(safeFrom)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Pemilik Baru (SSO)</td><td style="padding:8px 0;font-family:monospace;">${escapeEmailHtml(safeTo)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Aset Media Situs</td><td style="padding:8px 0;">${params.transfer.transferSiteMedia ? 'Ikut dipindahkan ke pemilik baru' : 'Tetap di akun pemilik lama'}</td></tr>
      ${safeNote ? `<tr><td style="padding:8px 0;color:#64748b;">Catatan</td><td style="padding:8px 0;">${escapeEmailHtml(safeNote)}</td></tr>` : ''}
    </table>
    <div style="margin:18px 0;">
      <a href="${escapeEmailHtml(safeOrigin)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
        ${isCompleted ? 'Buka Dasbor Situs Anda' : 'Buka Dasbor untuk Terima / Tolak Transfer'}
      </a>
    </div>
    <p style="margin:12px 0 0;font-size:12px;color:#64748b;">
      ${isCompleted ? 'Perubahan kepemilikan ini tercatat di Audit Log VZ Builder.' : `Undangan ini berlaku hingga ${escapeEmailHtml(params.transfer.expiresAt)} UTC. Login dengan akun SSO ${escapeEmailHtml(safeTo)} di ${escapeEmailHtml(safeOrigin)}.`}
    </p>
  </div>
</body>
</html>`;

  const textContent = [
    `VZ Builder — ${isCompleted ? 'Kepemilikan Situs Resmi Dipindahkan' : 'Undangan Transfer Kepemilikan Situs'}`,
    `Layanan            : ${safeService}`,
    `Situs              : ${safeSiteName} (${safeHost})`,
    `Pemilik Sebelumnya : ${safeFrom}`,
    `Pemilik Baru (SSO) : ${safeTo}`,
    `Aset Media Situs   : ${params.transfer.transferSiteMedia ? 'Ikut dipindahkan' : 'Tetap di pemilik lama'}`,
    safeNote ? `Catatan            : ${safeNote}` : '',
    ``,
    `Buka Dasbor VZ Builder: ${safeOrigin}`,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    sender: {
      email: params.senderEmail || DEFAULT_BREVO_SENDER_EMAIL,
      name: params.senderName || DEFAULT_BREVO_SENDER_NAME,
    },
    to: [{ email: safeTo }],
    subject,
    htmlContent,
    textContent,
    tags: ['vz-builder', isCompleted ? 'ownership-transferred' : 'ownership-transfer-invite'],
  };
}
