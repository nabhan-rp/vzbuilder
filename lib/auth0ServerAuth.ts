import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { normalizeAuth0Domain } from './auth0Helpers';

export const DEFAULT_ABUSE_OWNER_EMAIL = 'nabhanraflipratama.id@gmail.com';
const USERINFO_CACHE_TTL_MS = 60_000;
const USERINFO_CACHE_MAX_ENTRIES = 50;

interface CachedUserinfoEntry {
  email: string;
  name: string;
  emailVerified: boolean;
  expiresAt: number;
}

declare global {
  var __vzBuilderAuth0UserinfoCache: Map<string, CachedUserinfoEntry> | undefined;
}

function getUserinfoCache(): Map<string, CachedUserinfoEntry> {
  if (!globalThis.__vzBuilderAuth0UserinfoCache) {
    globalThis.__vzBuilderAuth0UserinfoCache = new Map<string, CachedUserinfoEntry>();
  }
  return globalThis.__vzBuilderAuth0UserinfoCache;
}

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(authHeader.trim());
  if (!match || !match[1]) return null;
  const token = match[1].trim();
  if (token.length < 16 || token.length > 8192) return null;
  return token;
}

export function isVerifiedOwnerProfile(
  profile: { email?: unknown; email_verified?: unknown; emailVerified?: unknown } | null | undefined,
  expectedOwnerEmail: string = DEFAULT_ABUSE_OWNER_EMAIL
): boolean {
  if (!profile) return false;
  const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
  const target = expectedOwnerEmail.trim().toLowerCase();
  if (!email || !target) return false;
  const verified = profile.email_verified === true || profile.emailVerified === true;
  return verified && email === target;
}

async function resolveServerAuth0Settings(): Promise<{
  auth0Domain: string;
  ownerEmail: string;
}> {
  let cfEnv: Record<string, unknown> | undefined;
  try {
    const cf = await import('@opennextjs/cloudflare');
    if (typeof cf.getCloudflareContext === 'function') {
      const ctx = await cf.getCloudflareContext({ async: true });
      cfEnv = ctx?.env as Record<string, unknown> | undefined;
    }
  } catch {
    // Running outside Cloudflare Workers runtime
  }

  const pick = (key: string): string => {
    const cfVal = cfEnv?.[key];
    if (typeof cfVal === 'string' && cfVal.trim()) return cfVal.trim();
    const procVal = process.env[key];
    if (typeof procVal === 'string' && procVal.trim()) return procVal.trim();
    return '';
  };

  const auth0Domain = normalizeAuth0Domain(
    pick('AUTH0_DOMAIN') || pick('NEXT_PUBLIC_AUTH0_DOMAIN')
  );
  const ownerEmail = (pick('ABUSE_OWNER_EMAIL') || DEFAULT_ABUSE_OWNER_EMAIL)
    .trim()
    .toLowerCase();

  return { auth0Domain, ownerEmail };
}

export type OwnerAuthVerificationResult =
  | { ok: true; email: string; name: string }
  | { ok: false; status: 401 | 403; error: string };

export async function verifyOwnerAuth0Request(
  req: NextRequest
): Promise<OwnerAuthVerificationResult> {
  const token = extractBearerToken(req.headers.get('authorization'));
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Autentikasi Auth0 SSO diperlukan untuk mengakses Kotak Masuk Abuse.',
    };
  }

  const { auth0Domain, ownerEmail } = await resolveServerAuth0Settings();
  const tokenHash = crypto
    .createHash('sha256')
    .update(`${auth0Domain}:${token}`)
    .digest('hex');

  const cache = getUserinfoCache();
  const now = Date.now();
  const cached = cache.get(tokenHash);

  let verifiedProfile: { email: string; name: string; emailVerified: boolean } | null = null;

  if (cached && cached.expiresAt > now) {
    verifiedProfile = {
      email: cached.email,
      name: cached.name,
      emailVerified: cached.emailVerified,
    };
  } else {
    if (cached) cache.delete(tokenHash);

    // Strictly verify Bearer token against configured Auth0 /userinfo endpoint
    const userinfoUrl = `https://${auth0Domain}/userinfo`;
    try {
      const res = await fetch(userinfoUrl, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
      });

      if (!res.ok) {
        return {
          ok: false,
          status: 401,
          error: 'Sesi Auth0 SSO tidak valid atau sudah kedaluwarsa. Silakan masuk ulang.',
        };
      }

      const data = (await res.json()) as {
        email?: unknown;
        name?: unknown;
        nickname?: unknown;
        email_verified?: unknown;
      };

      const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
      const name =
        (typeof data.name === 'string' && data.name.trim()) ||
        (typeof data.nickname === 'string' && data.nickname.trim()) ||
        email;
      const emailVerified = data.email_verified === true;

      verifiedProfile = { email, name, emailVerified };

      if (cache.size >= USERINFO_CACHE_MAX_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      cache.set(tokenHash, {
        email,
        name,
        emailVerified,
        expiresAt: now + USERINFO_CACHE_TTL_MS,
      });
    } catch {
      return {
        ok: false,
        status: 401,
        error: 'Gagal memverifikasi sesi Auth0 SSO ke server identitas.',
      };
    }
  }

  if (!isVerifiedOwnerProfile(verifiedProfile, ownerEmail)) {
    return {
      ok: false,
      status: 403,
      error: 'Akses ditolak. Panel Kotak Masuk Abuse hanya tersedia untuk akun Owner terverifikasi.',
    };
  }

  return {
    ok: true,
    email: verifiedProfile.email,
    name: verifiedProfile.name,
  };
}
