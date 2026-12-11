import type { SiteMediaAsset, SiteProject } from './types';

/**
 * Dual-Identity context linking a user's current Akun VZ (`accounts.vz.gay`)
 * identity with their legacy Auth0 subject and `@imy.li` VZ Mail address.
 *
 * Ensures projects, media assets, blog posts, and business catalogs created
 * under legacy Auth0 or primary email remain seamlessly accessible after
 * migrating to Akun VZ.
 */
export interface DualIdentityContext {
  vzSub?: string | null;
  legacyAuth0Sub?: string | null;
  primaryEmail?: string | null;
  vzMail?: string | null;
}

export interface NormalizedIdentityCandidates {
  subs: string[];
  emails: string[];
  allOwnerSubCandidates: string[];
  primaryEmail: string | null;
}

function normalizeEmail(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || !trimmed.includes('@') || trimmed.length > 254) return null;
  return trimmed;
}

function normalizeSub(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 256) return null;
  return trimmed;
}

function dedupeStrings(values: Array<string | null | undefined>, lowerCase = false): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    if (!val) continue;
    const key = lowerCase ? val.toLowerCase() : val;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(lowerCase ? val.toLowerCase() : val);
    }
  }
  return out;
}

/**
 * Accepts either a plain email string (backwards-compatible) or a full
 * DualIdentityContext and returns deduplicated normalized sub & email sets.
 */
export function buildDualIdentityCandidates(
  input: string | DualIdentityContext | null | undefined
): NormalizedIdentityCandidates {
  if (!input) {
    return {
      subs: [],
      emails: [],
      allOwnerSubCandidates: [],
      primaryEmail: null,
    };
  }

  if (typeof input === 'string') {
    const email = normalizeEmail(input);
    const emails = email ? [email] : [];
    return {
      subs: [],
      emails,
      allOwnerSubCandidates: emails,
      primaryEmail: email,
    };
  }

  const vzSub = normalizeSub(input.vzSub);
  const legacySub = normalizeSub(input.legacyAuth0Sub);
  const primaryEmail = normalizeEmail(input.primaryEmail);
  const vzMail = normalizeEmail(input.vzMail);

  const subs = dedupeStrings([vzSub, legacySub], false);
  const emails = dedupeStrings([primaryEmail, vzMail], true);
  // Legacy vzbuilder D1 rows sometimes stored normalized owner_email in owner_sub
  const allOwnerSubCandidates = dedupeStrings(
    [...subs.map((s) => s.toLowerCase()), ...emails],
    true
  );

  return {
    subs,
    emails,
    allOwnerSubCandidates,
    primaryEmail: primaryEmail ?? vzMail ?? null,
  };
}

/**
 * Returns true if a site/media/post record belongs to ANY of the user's
 * linked identities (`vzSub`, `legacyAuth0Sub`, `primaryEmail`, `vzMail`).
 */
export function matchesDualIdentityOwnership(
  record: {
    ownerSub?: string | null;
    ownerEmail?: string | null;
  },
  identity: string | DualIdentityContext | null | undefined
): boolean {
  const candidates = buildDualIdentityCandidates(identity);
  if (candidates.emails.length === 0 && candidates.subs.length === 0) {
    return false;
  }

  const recordEmail = normalizeEmail(record.ownerEmail);
  if (recordEmail && candidates.emails.includes(recordEmail)) {
    return true;
  }

  const recordSub = normalizeSub(record.ownerSub);
  if (recordSub) {
    const recordSubLower = recordSub.toLowerCase();
    if (candidates.allOwnerSubCandidates.includes(recordSubLower)) {
      return true;
    }
  }

  return false;
}

/**
 * Checks whether the caller owns the site OR is an invited collaborator
 * under any of their linked email addresses (`primaryEmail`, `vzMail`).
 */
export function canIdentityViewSite(
  site: Pick<SiteProject, 'ownerEmail' | 'ownerSub' | 'collabShare'>,
  identity: string | DualIdentityContext | null | undefined
): boolean {
  if (
    matchesDualIdentityOwnership(
      { ownerSub: site.ownerSub, ownerEmail: site.ownerEmail },
      identity
    )
  ) {
    return true;
  }

  const candidates = buildDualIdentityCandidates(identity);
  if (candidates.emails.length === 0) return false;

  return Boolean(
    site.collabShare?.collaborators?.some((c) => {
      const email = normalizeEmail(c.email);
      return Boolean(email && candidates.emails.includes(email));
    })
  );
}

/**
 * Checks whether the caller is an editor collaborator (or owner) under any linked identity.
 */
export function canIdentityEditSite(
  site: Pick<SiteProject, 'ownerEmail' | 'ownerSub' | 'collabShare'>,
  identity: string | DualIdentityContext | null | undefined
): boolean {
  if (
    matchesDualIdentityOwnership(
      { ownerSub: site.ownerSub, ownerEmail: site.ownerEmail },
      identity
    )
  ) {
    return true;
  }

  const candidates = buildDualIdentityCandidates(identity);
  if (candidates.emails.length === 0) return false;

  return Boolean(
    site.collabShare?.collaborators?.some((c) => {
      const email = normalizeEmail(c.email);
      return Boolean(email && c.role === 'editor' && candidates.emails.includes(email));
    })
  );
}

/**
 * Checks whether a media asset is owned by or explicitly shared with any of the
 * user's linked identities (`primaryEmail`, `vzMail`, `vzSub`, `legacyAuth0Sub`).
 */
export function matchesMediaOwnershipOrShare(
  asset: Pick<SiteMediaAsset, 'ownerEmail' | 'sharedWith'>,
  identity: string | DualIdentityContext | null | undefined
): { isOwner: boolean; isShared: boolean } {
  const candidates = buildDualIdentityCandidates(identity);
  if (candidates.emails.length === 0 && candidates.subs.length === 0) {
    return { isOwner: false, isShared: false };
  }

  const isOwner = matchesDualIdentityOwnership(
    { ownerEmail: asset.ownerEmail },
    candidates.emails.length > 0 || candidates.subs.length > 0
      ? typeof identity === 'string'
        ? { primaryEmail: identity }
        : identity
      : null
  );
  if (isOwner) {
    return { isOwner: true, isShared: false };
  }

  const isShared = Boolean(
    asset.sharedWith?.some((entry) => {
      const sharedEmail = normalizeEmail(entry.email);
      return Boolean(sharedEmail && candidates.emails.includes(sharedEmail));
    })
  );
  return { isOwner: false, isShared };
}

/**
 * Builds SQLite/D1 parameterized placeholders (`?, ?, ...`) safely for an `IN (...)` clause.
 */
export function buildSqlInClause(values: readonly string[]): {
  placeholders: string;
  params: string[];
} {
  const clean = values.filter((v) => typeof v === 'string' && v.length > 0);
  if (clean.length === 0) {
    return { placeholders: '', params: [] };
  }
  return {
    placeholders: clean.map(() => '?').join(', '),
    params: [...clean],
  };
}
