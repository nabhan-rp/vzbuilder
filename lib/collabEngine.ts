import {
  DEFAULT_BREVO_SENDER_EMAIL,
  DEFAULT_BREVO_SENDER_NAME,
  escapeEmailHtml,
  isValidSimpleEmail,
  sanitizeReportUrlForEmail,
  stripEmailHeaderControlChars,
  type BrevoSmtpEmailPayload,
} from './brevoAbuseMailer';
import {
  DEFAULT_ADVANCED_DESIGN,
  resolveBlogSettings,
  resolveBuilderSettings,
  resolveBusinessSettings,
  sanitizeAdvancedDesign,
} from './templates';
import type {
  CollaboratorRole,
  CollabParticipantPresence,
  CommunityTemplateRecord,
  PublicShareAccessMode,
  ServiceType,
  SiteCollaborator,
  SiteCollabShareConfig,
  SiteProject,
} from './types';

export const INTERNAL_DISALLOWED_SSO_DOMAINS = [
  'imy.li',
  'mail.vz.gay',
  'vz.gay',
] as const;

export const PRESENCE_PALETTE = [
  '#2563EB',
  '#0F766E',
  '#4F46E5',
  '#D97706',
  '#BE123C',
  '#0369A1',
] as const;

/**
 * Generates a high-entropy share token for /edit/<shareToken> links.
 */
export function generateShareToken(siteId: string = 'site'): string {
  const cleanId =
    (siteId || 'site').replace(/[^a-zA-Z0-9]/g, '').slice(-8).toLowerCase() || 'site';
  const randA = Math.random().toString(36).slice(2, 10);
  const randB = Date.now().toString(36).slice(-6);
  const randC = Math.random().toString(36).slice(2, 10);
  return `vze_${cleanId}_${randA}${randB}${randC}`;
}

export function getEffectiveCollabShareConfig(
  site: SiteProject,
  nowIso?: string
): SiteCollabShareConfig {
  if (site.collabShare && site.collabShare.shareToken) {
    return {
      shareEnabled: Boolean(site.collabShare.shareEnabled),
      shareToken: site.collabShare.shareToken,
      publicAccessMode: site.collabShare.publicAccessMode === 'edit' ? 'edit' : 'view',
      collaborators: Array.isArray(site.collabShare.collaborators)
        ? site.collabShare.collaborators
        : [],
      collabVersion: Math.max(1, Number(site.collabShare.collabVersion) || 1),
      updatedAt: site.collabShare.updatedAt || nowIso || site.updatedAt,
    };
  }
  return {
    shareEnabled: false,
    shareToken: `vze_${site.id.replace(/[^a-z0-9]/gi, '').toLowerCase()}_default`,
    publicAccessMode: 'view',
    collaborators: [],
    collabVersion: 1,
    updatedAt: nowIso || site.updatedAt,
  };
}

/**
 * Validates that an invited collaborator email is a real SSO login email (e.g., Gmail/Workspace/Yahoo/Outlook)
 * and NOT an internal mail.vz.gay / @imy.li alias.
 */
export function validateCollaboratorSsoEmail(rawEmail: string): {
  valid: boolean;
  normalizedEmail: string;
  errorCode?: 'INVALID_EMAIL_FORMAT' | 'DISALLOWED_INTERNAL_MAIL_DOMAIN';
  errorMessage?: string;
  errorId?: string;
  errorEn?: string;
} {
  const clean = stripEmailHeaderControlChars(rawEmail).toLowerCase();
  if (!clean || !isValidSimpleEmail(clean)) {
    const errorId = 'Masukkan alamat email akun SSO yang valid (mis. nama@gmail.com).';
    return {
      valid: false,
      normalizedEmail: clean,
      errorCode: 'INVALID_EMAIL_FORMAT',
      errorMessage: errorId,
      errorId,
      errorEn: 'Please enter a valid SSO login email address (e.g. name@gmail.com).',
    };
  }

  const domain = clean.split('@')[1] ?? '';
  if (
    domain === 'imy.li' ||
    domain.endsWith('.imy.li') ||
    domain === 'mail.vz.gay' ||
    domain.endsWith('.mail.vz.gay')
  ) {
    const errorId =
      'Gunakan email utama yang dipakai untuk login SSO (accounts.vz.gay, seperti Gmail/email kerja), BUKAN alamat email mail.vz.gay atau @imy.li.';
    return {
      valid: false,
      normalizedEmail: clean,
      errorCode: 'DISALLOWED_INTERNAL_MAIL_DOMAIN',
      errorMessage: errorId,
      errorId,
      errorEn:
        'Use the primary email registered for SSO login (accounts.vz.gay, such as Gmail/work email), NOT a mail.vz.gay or @imy.li address.',
    };
  }

  return {
    valid: true,
    normalizedEmail: clean,
  };
}

/**
 * Resolves effective editor permissions for a visitor accessing a site via /edit/<shareToken> or SSO.
 */
export function evaluateSharedEditorAccess(input: {
  site: SiteProject;
  shareToken?: string;
  providedToken?: string;
  visitorEmail?: string | null;
  visitorSsoEmail?: string | null;
}): {
  allowed: boolean;
  canEdit: boolean;
  roleLabel: 'owner' | 'sso_editor' | 'sso_viewer' | 'public_editor' | 'public_viewer' | 'denied';
  reason?: string;
  reasonId?: string;
  reasonEn?: string;
} {
  const config = getEffectiveCollabShareConfig(input.site);
  const cleanToken = (input.shareToken ?? input.providedToken ?? '').trim();
  const cleanEmail = (input.visitorEmail ?? input.visitorSsoEmail ?? '').trim().toLowerCase();

  // 1. Token must match the site's shareToken
  if (!cleanToken || cleanToken !== config.shareToken) {
    const reasonId = 'Tautan berbagi editor tidak ditemukan atau sudah di-reset oleh pemilik situs.';
    return {
      allowed: false,
      canEdit: false,
      roleLabel: 'denied',
      reason: reasonId,
      reasonId,
      reasonEn: 'Shared editor link was not found or has been rotated by the site owner.',
    };
  }

  // 2. Site owner always has full edit rights
  if (cleanEmail && cleanEmail === input.site.ownerEmail.trim().toLowerCase()) {
    return {
      allowed: true,
      canEdit: true,
      roleLabel: 'owner',
    };
  }

  // 3. Explicit SSO collaborator list match works even if public link is View-Only or disabled
  if (cleanEmail) {
    const collab = config.collaborators.find(
      (c) => c.email.trim().toLowerCase() === cleanEmail
    );
    if (collab) {
      return {
        allowed: true,
        canEdit: collab.role === 'editor',
        roleLabel: collab.role === 'editor' ? 'sso_editor' : 'sso_viewer',
      };
    }
  }

  // 4. Public share link check
  if (!config.shareEnabled) {
    const reasonId =
      'Tautan publik dinonaktifkan untuk situs ini. Masuk dengan email SSO yang sudah diundang untuk membuka editor.';
    return {
      allowed: false,
      canEdit: false,
      roleLabel: 'denied',
      reason: reasonId,
      reasonId,
      reasonEn:
        'Public link sharing is disabled for this site. Sign in with an invited SSO email to access the editor.',
    };
  }

  const canEdit = config.publicAccessMode === 'edit';
  return {
    allowed: true,
    canEdit,
    roleLabel: canEdit ? 'public_editor' : 'public_viewer',
  };
}

export function buildCollaboratorInviteEmailPayload(input: {
  site: SiteProject;
  collaborator?: SiteCollaborator;
  collaboratorEmail?: string;
  role?: CollaboratorRole;
  invitedByEmail?: string;
  shareUrl?: string;
  shareEditorUrl?: string;
  senderEmail?: string;
  senderName?: string;
}): BrevoSmtpEmailPayload {
  const safeSiteName = stripEmailHeaderControlChars(input.site.name);
  const safeHost = stripEmailHeaderControlChars(input.site.hostname);
  const collabEmail = stripEmailHeaderControlChars(
    input.collaborator?.email || input.collaboratorEmail || ''
  );
  const collabRole: CollaboratorRole = input.collaborator?.role || input.role || 'editor';
  const safeInviter = stripEmailHeaderControlChars(
    input.collaborator?.invitedByEmail ||
      input.collaborator?.invitedBy ||
      input.invitedByEmail ||
      input.site.ownerEmail
  );
  const safeRole = collabRole === 'editor' ? 'Can Edit (Kolaborator Editor)' : 'View-Only (Peninjau)';
  const safeShareUrl = sanitizeReportUrlForEmail(
    input.shareUrl || input.shareEditorUrl || `https://builder.vz.gay/edit/${getEffectiveCollabShareConfig(input.site).shareToken}`
  );

  const subject = `[VZ Builder Collaboration] Undangan Kolaborasi Editor — ${safeSiteName} (${safeHost})`;

  const htmlContent = `<!doctype html>
<html lang="id">
<head><meta name="robots" content="noindex,nofollow" /></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a;padding:24px;margin:0;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;padding:24px;">
    <p style="margin:0 0 8px;font-size:12px;color:#2563eb;font-family:monospace;">VZ BUILDER · REAL-TIME COLLABORATIVE STUDIO</p>
    <h1 style="margin:0 0 12px;font-size:18px;line-height:1.35;">Undangan Kolaborasi Situs: ${escapeEmailHtml(safeSiteName)}</h1>
    <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#334155;">
      <strong>${escapeEmailHtml(safeInviter)}</strong> telah menambahkan email login SSO Anda (<strong>${escapeEmailHtml(collabEmail)}</strong>) ke ruang editor kolaboratif real-time untuk situs <strong>${escapeEmailHtml(safeHost)}</strong>.
    </p>
    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:18px;">
      <tr><td style="padding:8px 0;color:#64748b;width:150px;">Situs Target</td><td style="padding:8px 0;font-family:monospace;font-weight:600;">${escapeEmailHtml(safeHost)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Izin Akses</td><td style="padding:8px 0;">${escapeEmailHtml(safeRole)}</td></tr>
      <tr><td style="padding:8px 0;color:#64748b;">Akun Login SSO</td><td style="padding:8px 0;font-family:monospace;">${escapeEmailHtml(collabEmail)} (via accounts.vz.gay)</td></tr>
    </table>
    <div style="margin:18px 0;">
      <a href="${escapeEmailHtml(safeShareUrl)}" style="display:inline-block;padding:10px 18px;background:#2563eb;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">
        Buka Ruang Editor Kolaboratif
      </a>
    </div>
    <p style="margin:14px 0 0;font-size:12px;color:#64748b;font-family:monospace;word-break:break-all;">
      Tautan Editor (noindex SEO): ${escapeEmailHtml(safeShareUrl)}
    </p>
  </div>
</body>
</html>`;

  const textContent = [
    `VZ Builder — Undangan Kolaborasi Editor Real-Time`,
    `Situs       : ${safeSiteName} (${safeHost})`,
    `Diundang oleh: ${safeInviter}`,
    `Email SSO   : ${collabEmail} (login via accounts.vz.gay)`,
    `Izin Akses  : ${safeRole}`,
    ``,
    `Buka Ruang Editor Kolaboratif (noindex SEO):`,
    safeShareUrl,
  ].join('\n');

  return {
    sender: {
      email: input.senderEmail || DEFAULT_BREVO_SENDER_EMAIL,
      name: input.senderName || DEFAULT_BREVO_SENDER_NAME,
    },
    to: [{ email: collabEmail }],
    subject,
    htmlContent,
    textContent,
    tags: ['vz-builder', 'collab-invite'],
  };
}

/**
 * Strips all sensitive/custom script data from a SiteProject before submitting it
 * as a public Community Template candidate for Admin review.
 * Enforces strict service isolation (builder / business / blog never mix).
 */
export function buildSanitizedCommunityTemplateSubmission(input: {
  site: SiteProject;
  name: string;
  category: string;
  description?: string;
  tagline?: string;
  submittedByName?: string;
  submittedByEmail?: string;
  authorName?: string;
  authorEmail?: string;
  nowIso?: string;
}): CommunityTemplateRecord {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const cleanName = input.name.trim().slice(0, 64) || `${input.site.name} Template`;
  const cleanCategory = input.category.trim().slice(0, 36) || 'Komunitas';
  const rawDescription = (input.description ?? input.tagline ?? '').trim();
  const cleanDescription =
    rawDescription.slice(0, 160) ||
    `Template komunitas untuk layanan ${input.site.service}.`;
  const cleanAuthorName =
    (input.submittedByName ?? input.authorName ?? '').trim().slice(0, 60) || 'Kreator VZ';
  const cleanAuthorEmail =
    (input.submittedByEmail ?? input.authorEmail ?? '')
      .trim()
      .toLowerCase()
      .slice(0, 120) || 'creator@vz.gay';

  // Sanitize blocks: keep structural layout & copy, strip any external scripts
  const cleanBlocks = input.site.blocks.slice(0, 16).map((blk, idx) => ({
    id: `blk_comm_${idx + 1}`,
    type: blk.type,
    visible: Boolean(blk.visible),
    eyebrow: blk.eyebrow ? blk.eyebrow.slice(0, 60) : undefined,
    heading: (blk.heading || 'Judul Seksi').slice(0, 140),
    subheading: blk.subheading ? blk.subheading.slice(0, 260) : undefined,
    body: blk.body ? blk.body.slice(0, 1500) : undefined,
    ctaLabel: blk.ctaLabel ? blk.ctaLabel.slice(0, 48) : undefined,
    ctaHref: '#',
    secondaryCtaLabel: blk.secondaryCtaLabel ? blk.secondaryCtaLabel.slice(0, 48) : undefined,
    alignment: blk.alignment === 'center' ? ('center' as const) : ('left' as const),
    items: Array.isArray(blk.items)
      ? blk.items.slice(0, 8).map((it, itemIdx) => ({
          id: `it_comm_${idx + 1}_${itemIdx + 1}`,
          title: (it.title || 'Item').slice(0, 80),
          description: (it.description || '').slice(0, 220),
          meta: it.meta ? it.meta.slice(0, 40) : undefined,
        }))
      : undefined,
  }));

  const service: ServiceType = input.site.service;

  return {
    id: `ctpl_${service}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    service,
    name: cleanName,
    category: cleanCategory,
    description: cleanDescription,
    tagline: cleanDescription,
    submittedByName: cleanAuthorName,
    submittedByEmail: cleanAuthorEmail,
    authorName: cleanAuthorName,
    authorEmail: cleanAuthorEmail,
    sourceSiteId: input.site.id,
    sourceSiteHostname: input.site.hostname,
    sourceHostname: input.site.hostname,
    status: 'pending',
    submittedAt: nowIso,
    reviewedAt: null,
    reviewedByEmail: null,
    theme: {
      accentHex: /^#[0-9a-fA-F]{6}$/.test(input.site.theme.accentHex)
        ? input.site.theme.accentHex
        : '#2563EB',
      surfaceMode: input.site.theme.surfaceMode === 'dark' ? 'dark' : 'light',
      fontStyle: input.site.theme.fontStyle,
      borderRadius: input.site.theme.borderRadius,
    },
    advancedDesign: input.site.advancedDesign
      ? sanitizeAdvancedDesign(input.site.advancedDesign, DEFAULT_ADVANCED_DESIGN)
      : undefined,
    // Strictly isolate per-service settings
    builderSettings:
      service === 'builder' ? resolveBuilderSettings(input.site) : undefined,
    businessSettings:
      service === 'business' ? resolveBusinessSettings(input.site) : undefined,
    blogSettings:
      service === 'blog' ? resolveBlogSettings(input.site) : undefined,
    blocks: cleanBlocks,
  };
}

/**
 * Applies an approved CommunityTemplateRecord to a SiteProject, strictly guarding
 * against cross-service application.
 */
export function applyCommunityTemplateToSite(
  site: SiteProject,
  template: CommunityTemplateRecord
): SiteProject {
  if (site.service !== template.service || template.status !== 'approved') {
    return site;
  }

  const stamp = Date.now().toString(36);
  const clonedBlocks = template.blocks.map((b, i) => ({
    ...b,
    id: `${b.id}_${stamp}_${i}`,
    items: b.items?.map((item, j) => ({
      ...item,
      id: `${item.id}_${stamp}_${j}`,
    })),
  }));

  return {
    ...site,
    templateId: template.id,
    theme: { ...template.theme },
    advancedDesign: template.advancedDesign
      ? { ...template.advancedDesign }
      : site.advancedDesign,
    builderSettings:
      site.service === 'builder' ? template.builderSettings : undefined,
    businessSettings:
      site.service === 'business' ? template.businessSettings : undefined,
    blogSettings:
      site.service === 'blog' ? template.blogSettings : undefined,
    blocks: clonedBlocks,
  };
}

export function pickPresenceColor(clientId: string): string {
  let hash = 0;
  for (let i = 0; i < clientId.length; i++) {
    hash = (hash * 31 + clientId.charCodeAt(i)) >>> 0;
  }
  return PRESENCE_PALETTE[hash % PRESENCE_PALETTE.length];
}

export function pruneStaleParticipants(
  participants: CollabParticipantPresence[],
  nowMs: number = Date.now(),
  maxAgeMs: number = 35_000
): CollabParticipantPresence[] {
  return participants.filter((p) => {
    const seen = Date.parse(p.lastSeenAt);
    return !Number.isNaN(seen) && nowMs - seen <= maxAgeMs;
  });
}

export function normalizePublicAccessMode(raw: unknown): PublicShareAccessMode {
  return raw === 'edit' ? 'edit' : 'view';
}

export function normalizeCollaboratorRole(raw: unknown): CollaboratorRole {
  return raw === 'editor' ? 'editor' : 'viewer';
}
