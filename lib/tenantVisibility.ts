import type { SiteProject } from './types';

export interface SiteAccessActor {
  authenticated: boolean;
  email: string | null;
  isLocalPreviewFallback?: boolean;
}

export interface PreviewAccessDecision {
  allowed: boolean;
  isDraftPreview: boolean;
  reason: 'ok' | 'not_found' | 'deleted' | 'draft_public_subdomain' | 'draft_unauthorized';
}

function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

/**
 * Returns true if the authenticated actor owns the site or is explicitly listed
 * as an invited collaborator (viewer or editor) on the site.
 */
export function canActorViewSite(
  site: SiteProject,
  actor: SiteAccessActor | null | undefined
): boolean {
  if (!actor || !actor.authenticated) return false;
  if (actor.isLocalPreviewFallback) return true;
  const actorEmail = normalizeEmail(actor.email);
  if (!actorEmail) return false;
  if (normalizeEmail(site.ownerEmail) === actorEmail) return true;
  return Boolean(
    site.collabShare?.collaborators?.some((c) => normalizeEmail(c.email) === actorEmail)
  );
}

/**
 * Returns true if the authenticated actor owns the site or is listed with 'editor' role.
 */
export function canActorEditSite(
  site: SiteProject,
  actor: SiteAccessActor | null | undefined
): boolean {
  if (!actor || !actor.authenticated) return false;
  if (actor.isLocalPreviewFallback) return true;
  const actorEmail = normalizeEmail(actor.email);
  if (!actorEmail) return false;
  if (normalizeEmail(site.ownerEmail) === actorEmail) return true;
  return Boolean(
    site.collabShare?.collaborators?.some(
      (c) => normalizeEmail(c.email) === actorEmail && c.role === 'editor'
    )
  );
}

/**
 * Authoritative access control gate for `/preview/[host]` and tenant renders.
 * Guarantees:
 * - Soft-deleted sites are never rendered.
 * - Draft sites are NEVER rendered on public wildcard subdomains (`isPublicSubdomainTraffic`).
 * - Draft sites on `/preview/[host]` require a verified authenticated owner or collaborator;
 *   unauthenticated or third-party requests are denied uniformly (indistinguishable HTTP 404
 *   to prevent draft hostname enumeration).
 */
export function evaluatePreviewSiteAccess(
  site: SiteProject | null,
  actor: SiteAccessActor | null | undefined,
  options: { isPublicSubdomainTraffic: boolean }
): PreviewAccessDecision {
  if (!site) {
    return { allowed: false, isDraftPreview: false, reason: 'not_found' };
  }
  if (site.deletedAt) {
    return { allowed: false, isDraftPreview: false, reason: 'deleted' };
  }
  if (site.status === 'published') {
    return { allowed: true, isDraftPreview: false, reason: 'ok' };
  }
  if (options.isPublicSubdomainTraffic) {
    return { allowed: false, isDraftPreview: false, reason: 'draft_public_subdomain' };
  }
  if (!canActorViewSite(site, actor)) {
    return { allowed: false, isDraftPreview: false, reason: 'draft_unauthorized' };
  }
  return { allowed: true, isDraftPreview: true, reason: 'ok' };
}

/**
 * Strips private owner metadata, webhook previews, collaboration share tokens,
 * and (for public views) unpublished draft posts & inactive products before
 * serializing a SiteProject into public HTML/RSC payloads or public API responses.
 */
export function sanitizeSiteForPublicView(
  site: SiteProject,
  options: { allowDraftContent?: boolean } = {}
): SiteProject {
  const allowDraftContent = options.allowDraftContent === true;
  return {
    ...site,
    ownerEmail: '',
    webhookTokenPreview: '',
    collabShare: undefined,
    ownershipTransfer: undefined,
    deletedBy: undefined,
    pages: Array.isArray(site.pages)
      ? allowDraftContent
        ? site.pages
        : site.pages.filter((p) => p.status === 'published')
      : undefined,
    posts: allowDraftContent
      ? site.posts
      : site.posts.filter((p) => p.status === 'published'),
    products: allowDraftContent
      ? site.products
      : site.products.filter((p) => p.status === 'active'),
  };
}
