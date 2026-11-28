import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { normalizeAuth0Domain } from './auth0Helpers';
import {
  buildScopedCookieName,
  COOKIE_BASE_MEDIA_SESSION,
} from './scopedStorage';
import { getCloudflareBindings } from './serverStore';

export const DEFAULT_ABUSE_OWNER_EMAIL = 'nabhanraflipratama.id@gmail.com';
const USERINFO_CACHE_TTL_MS = 60_000;
const USERINFO_CACHE_MAX_ENTRIES = 50;

interface CachedUserinfoEntry {
  email: string;
  name: string;
  emailVerified: boolean;
  expiresAt: number;
}

export const HOST_MEDIA_SESSION_COOKIE_NAME = '__Host-vz_builder_session';
export const MEDIA_SESSION_COOKIE_NAME = 'vz_builder_session';
const MEDIA_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const CLUSTER_SIGNING_KEY_KV = 'sys:vz_builder:session_signing_key_v1';
const CLUSTER_SIGNING_KEY_D1 = 'session_signing_key_v1';

export function getScopedMediaSessionCookieNames(rawHost?: string | null): {
  hostScoped: string;
  plainScoped: string;
  legacyHost: string;
  legacyPlain: string;
} {
  return {
    hostScoped: buildScopedCookieName(COOKIE_BASE_MEDIA_SESSION, rawHost, { hostPrefix: true }),
    plainScoped: buildScopedCookieName(COOKIE_BASE_MEDIA_SESSION, rawHost, { hostPrefix: false }),
    legacyHost: HOST_MEDIA_SESSION_COOKIE_NAME,
    legacyPlain: MEDIA_SESSION_COOKIE_NAME,
  };
}

declare global {
  var __vzBuilderAuth0UserinfoCache: Map<string, CachedUserinfoEntry> | undefined;
  var __vzBuilderEphemeralSessionSecret: string | undefined;
  var __vzBuilderClusterSessionSecret: string | undefined;
  var __vzBuilderSystemMetaInit: boolean | undefined;
}

export function resetClusterSessionSecretCacheForTests(): void {
  globalThis.__vzBuilderClusterSessionSecret = undefined;
  globalThis.__vzBuilderEphemeralSessionSecret = undefined;
  globalThis.__vzBuilderSystemMetaInit = undefined;
}

function getUserinfoCache(): Map<string, CachedUserinfoEntry> {
  if (!globalThis.__vzBuilderAuth0UserinfoCache) {
    globalThis.__vzBuilderAuth0UserinfoCache = new Map<string, CachedUserinfoEntry>();
  }
  return globalThis.__vzBuilderAuth0UserinfoCache;
}

async function resolveOrCreateClusterSessionKey(): Promise<string | null> {
  if (globalThis.__vzBuilderClusterSessionSecret) {
    return globalThis.__vzBuilderClusterSessionSecret;
  }

  const { db, kv } = await getCloudflareBindings();
  if (!db && !kv) return null;

  // 1. Strongly consistent Cloudflare D1 lookup first (eliminates cold-isolate race & KV propagation lag)
  if (db) {
    try {
      if (!globalThis.__vzBuilderSystemMetaInit) {
        await db
          .prepare(
            `CREATE TABLE IF NOT EXISTS builder_system_meta (
              meta_key TEXT PRIMARY KEY,
              meta_value TEXT NOT NULL,
              updated_at TEXT NOT NULL
            )`
          )
          .run();
        globalThis.__vzBuilderSystemMetaInit = true;
      }

      const existing = await db
        .prepare('SELECT meta_value FROM builder_system_meta WHERE meta_key = ?1')
        .bind(CLUSTER_SIGNING_KEY_D1)
        .first<{ meta_value?: string }>();
      if (existing?.meta_value && existing.meta_value.length >= 32) {
        globalThis.__vzBuilderClusterSessionSecret = existing.meta_value;
        if (kv) {
          kv.put(CLUSTER_SIGNING_KEY_KV, existing.meta_value).catch(() => {});
        }
        return existing.meta_value;
      }

      // Check KV in case a key was previously persisted there
      let candidate = '';
      if (kv) {
        try {
          const fromKv = await kv.get(CLUSTER_SIGNING_KEY_KV, 'text');
          if (typeof fromKv === 'string' && fromKv.length >= 32) {
            candidate = fromKv.trim();
          }
        } catch {
          // ignore KV read errors
        }
      }
      if (!candidate) {
        candidate = crypto.randomBytes(32).toString('hex');
      }

      await db
        .prepare(
          `INSERT OR IGNORE INTO builder_system_meta (meta_key, meta_value, updated_at)
           VALUES (?1, ?2, ?3)`
        )
        .bind(CLUSTER_SIGNING_KEY_D1, candidate, new Date().toISOString())
        .run();

      // Re-read canonical winner in case two isolates raced during first cold start
      const winner = await db
        .prepare('SELECT meta_value FROM builder_system_meta WHERE meta_key = ?1')
        .bind(CLUSTER_SIGNING_KEY_D1)
        .first<{ meta_value?: string }>();
      const finalKey = winner?.meta_value && winner.meta_value.length >= 32 ? winner.meta_value : candidate;
      globalThis.__vzBuilderClusterSessionSecret = finalKey;
      if (kv) {
        kv.put(CLUSTER_SIGNING_KEY_KV, finalKey).catch(() => {});
      }
      return finalKey;
    } catch {
      // Fall through to KV if D1 is momentarily unavailable
    }
  }

  // 2. Cloudflare KV fallback when D1 is not bound or temporarily unreachable
  if (kv) {
    try {
      const fromKv = await kv.get(CLUSTER_SIGNING_KEY_KV, 'text');
      if (typeof fromKv === 'string' && fromKv.length >= 32) {
        const trimmed = fromKv.trim();
        globalThis.__vzBuilderClusterSessionSecret = trimmed;
        return trimmed;
      }
      const generated = crypto.randomBytes(32).toString('hex');
      await kv.put(CLUSTER_SIGNING_KEY_KV, generated);
      globalThis.__vzBuilderClusterSessionSecret = generated;
      return generated;
    } catch {
      // ignore KV failure
    }
  }

  return null;
}

async function resolveSessionSigningKey(): Promise<string> {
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

  // 1. Prefer dedicated SESSION_COOKIE_SECRET; otherwise derive deterministically from existing
  // server-only Worker secrets so multi-isolate Workers verify cookies consistently without hardcoding.
  const explicit = pick('SESSION_COOKIE_SECRET');
  if (explicit) {
    return crypto.createHash('sha256').update(`vz-session-v1:${explicit}`).digest('hex');
  }

  const derivedSeed =
    pick('AUTOPOST_WEBHOOK_SECRET') ||
    pick('BREVO_API_KEY') ||
    pick('GEMINI_API_KEY');
  if (derivedSeed && derivedSeed !== 'YOUR_RANDOM_WEBHOOK_SECRET' && derivedSeed !== 'MY_GEMINI_API_KEY') {
    return crypto.createHash('sha256').update(`vz-session-derived-v1:${derivedSeed}`).digest('hex');
  }

  // 2. Shared cluster-wide random key stored in Cloudflare D1 + KV so ALL Worker isolates
  // agree on the exact same HMAC secret even when no custom env secret is configured.
  const clusterKey = await resolveOrCreateClusterSessionKey();
  if (clusterKey) {
    return crypto.createHash('sha256').update(`vz-session-cluster-v1:${clusterKey}`).digest('hex');
  }

  // 3. Single-process local dev fallback
  if (!globalThis.__vzBuilderEphemeralSessionSecret) {
    globalThis.__vzBuilderEphemeralSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__vzBuilderEphemeralSessionSecret;
}

export interface SignedSessionPayload {
  email: string;
  name: string;
  exp: number;
  v: 1;
}

export function signSessionCookieValue(
  payload: { email: string; name: string },
  secret: string,
  nowMs: number = Date.now(),
  ttlMs: number = MEDIA_SESSION_TTL_MS
): string {
  const normalizedEmail = payload.email.trim().toLowerCase();
  const body: SignedSessionPayload = {
    email: normalizedEmail,
    name: (payload.name || normalizedEmail.split('@')[0] || 'User').trim().slice(0, 80),
    exp: nowMs + ttlMs,
    v: 1,
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionCookieValue(
  rawCookieValue: string | null | undefined,
  secret: string,
  nowMs: number = Date.now()
): { email: string; name: string } | null {
  if (!rawCookieValue || !secret) return null;
  const parts = rawCookieValue.trim().split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig || encoded.length > 2048 || providedSig.length > 128) {
    return null;
  }

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as Partial<SignedSessionPayload>;
    if (
      decoded.v !== 1 ||
      typeof decoded.email !== 'string' ||
      !decoded.email.includes('@') ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= nowMs
    ) {
      return null;
    }
    return {
      email: decoded.email.trim().toLowerCase(),
      name:
        typeof decoded.name === 'string' && decoded.name.trim()
          ? decoded.name.trim()
          : decoded.email.split('@')[0] || 'User',
    };
  } catch {
    return null;
  }
}

export function extractCookieValue(
  cookieHeader: string | null | undefined,
  cookieName: string
): string | null {
  if (!cookieHeader) return null;
  const segments = cookieHeader.split(';');
  for (const segment of segments) {
    const eqIndex = segment.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = segment.slice(0, eqIndex).trim();
    if (key === cookieName) {
      try {
        return decodeURIComponent(segment.slice(eqIndex + 1).trim());
      } catch {
        return segment.slice(eqIndex + 1).trim();
      }
    }
  }
  return null;
}

export async function createSignedMediaSessionCookieValue(payload: {
  email: string;
  name: string;
}): Promise<string> {
  const secret = await resolveSessionSigningKey();
  return signSessionCookieValue(payload, secret);
}

export async function verifyMediaSessionFromCookieHeader(
  cookieHeader: string | null | undefined,
  rawHost?: string | null
): Promise<{ email: string; name: string } | null> {
  if (!cookieHeader) return null;
  const names = getScopedMediaSessionCookieNames(rawHost);
  const orderedNames = rawHost
    ? [names.hostScoped, names.plainScoped, names.legacyHost, names.legacyPlain]
    : [names.legacyHost, names.legacyPlain];
  const candidates = orderedNames
    .map((name) => extractCookieValue(cookieHeader, name))
    .filter((v, idx, arr): v is string => Boolean(v) && arr.indexOf(v) === idx);
  if (candidates.length === 0) return null;
  const secret = await resolveSessionSigningKey();
  for (const candidate of candidates) {
    const verified = verifySessionCookieValue(candidate, secret);
    if (verified) return verified;
  }
  return null;
}

export async function verifyMediaSessionFromRequest(
  req: NextRequest
): Promise<{ email: string; name: string } | null> {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const names = getScopedMediaSessionCookieNames(host);
  const cookieHeader = req.headers.get('cookie');
  const orderedNames = [
    names.hostScoped,
    names.plainScoped,
    names.legacyHost,
    names.legacyPlain,
  ];
  const candidates = orderedNames
    .flatMap((name) => [
      req.cookies?.get(name)?.value,
      extractCookieValue(cookieHeader, name),
    ])
    .filter((v, idx, arr): v is string => Boolean(v) && arr.indexOf(v) === idx);
  if (candidates.length === 0) return null;
  const secret = await resolveSessionSigningKey();
  for (const candidate of candidates) {
    const verified = verifySessionCookieValue(candidate, secret);
    if (verified) return verified;
  }
  return null;
}

type CookieTransportRequest = Pick<NextRequest, 'headers'> & {
  nextUrl?: { protocol?: string };
  url?: string;
};

function classifyCookieTransport(req: CookieTransportRequest): {
  host: string;
  isPlainLocalHttp: boolean;
  isCrossSiteIframe: boolean;
} {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const reqProtocol =
    req.nextUrl?.protocol ||
    (req.url && req.url.startsWith('https://') ? 'https:' : 'http:');
  const isPlainLocalHttp =
    isLocalPreviewHost(host) && proto !== 'https' && reqProtocol !== 'https:';
  const secFetchSite = (req.headers.get('sec-fetch-site') || '').trim().toLowerCase();
  const isRunAppPreview = host.endsWith('.run.app');
  const isCrossSiteIframe = !isPlainLocalHttp && (secFetchSite === 'cross-site' || isRunAppPreview);
  return { host, isPlainLocalHttp, isCrossSiteIframe };
}

export function buildMediaSessionSetCookieHeader(
  cookieValue: string,
  req: CookieTransportRequest
): string {
  const { host, isPlainLocalHttp, isCrossSiteIframe } = classifyCookieTransport(req);
  const names = getScopedMediaSessionCookieNames(host);
  const maxAgeSec = Math.floor(MEDIA_SESSION_TTL_MS / 1000);
  if (isPlainLocalHttp) {
    return `${names.plainScoped}=${encodeURIComponent(cookieValue)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
  }
  if (isCrossSiteIframe) {
    return `${names.hostScoped}=${encodeURIComponent(cookieValue)}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAgeSec}`;
  }
  // Hostname-prefixed, strict host-only __Host- cookie on production HTTPS (*.vz.gay):
  // completely isolated from desk.vz.gay / games.vz.gay / business.vz.gay / go-blog.vz.gay
  // and reliably sent on same-origin <img>, <audio>, PDF, and top-level "Open in New Tab".
  return `${names.hostScoped}=${encodeURIComponent(cookieValue)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function buildMediaSessionClearCookieHeaders(req: CookieTransportRequest): string[] {
  const { host, isPlainLocalHttp } = classifyCookieTransport(req);
  const names = getScopedMediaSessionCookieNames(host);
  const expired = 'Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT';
  if (isPlainLocalHttp) {
    return [
      `${names.plainScoped}=; Path=/; HttpOnly; SameSite=Lax; ${expired}`,
      `${names.legacyPlain}=; Path=/; HttpOnly; SameSite=Lax; ${expired}`,
    ];
  }
  return [
    `${names.hostScoped}=; Path=/; HttpOnly; Secure; SameSite=Lax; ${expired}`,
    `${names.hostScoped}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; ${expired}`,
    `${names.plainScoped}=; Path=/; HttpOnly; Secure; SameSite=Lax; ${expired}`,
    `${names.plainScoped}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; ${expired}`,
    `${names.legacyHost}=; Path=/; HttpOnly; Secure; SameSite=Lax; ${expired}`,
    `${names.legacyHost}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; ${expired}`,
    `${names.legacyPlain}=; Path=/; HttpOnly; Secure; SameSite=Lax; ${expired}`,
    `${names.legacyPlain}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; ${expired}`,
  ];
}

export function buildMediaSessionClearCookieHeader(req: CookieTransportRequest): string {
  return buildMediaSessionClearCookieHeaders(req)[0];
}

export function isSameOriginRequest(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const expectedHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (!expectedHost) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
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

export type UserAuthVerificationResult =
  | { ok: true; email: string; name: string; sub: string; emailVerified: boolean; authMethod: 'auth0_bearer' }
  | { ok: false; status: 401; error: string };

async function fetchVerifiedAuth0Profile(
  token: string
): Promise<UserAuthVerificationResult> {
  const { auth0Domain } = await resolveServerAuth0Settings();
  const tokenHash = crypto
    .createHash('sha256')
    .update(`${auth0Domain}:${token}`)
    .digest('hex');

  const cache = getUserinfoCache();
  const now = Date.now();
  const cached = cache.get(tokenHash);

  if (cached && cached.expiresAt > now) {
    return {
      ok: true,
      email: cached.email,
      name: cached.name,
      sub: `auth0|${tokenHash.slice(0, 12)}`,
      emailVerified: cached.emailVerified,
      authMethod: 'auth0_bearer',
    };
  }

  if (cached) cache.delete(tokenHash);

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
      sub?: unknown;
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
    const sub = typeof data.sub === 'string' && data.sub.trim() ? data.sub.trim() : `auth0|${tokenHash.slice(0, 12)}`;
    const emailVerified = data.email_verified === true;

    if (!email) {
      return {
        ok: false,
        status: 401,
        error: 'Akun Auth0 SSO tidak memiliki alamat email yang valid.',
      };
    }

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

    return {
      ok: true,
      email,
      name,
      sub,
      emailVerified,
      authMethod: 'auth0_bearer',
    };
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'Gagal memverifikasi sesi Auth0 SSO ke server identitas.',
    };
  }
}

export async function verifyUserAuth0Request(
  req: NextRequest
): Promise<UserAuthVerificationResult> {
  const token = extractBearerToken(req.headers.get('authorization'));
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Token Auth0 SSO diperlukan.',
    };
  }
  return fetchVerifiedAuth0Profile(token);
}

export function isLocalPreviewHost(hostHeader: string | null): boolean {
  const host = (hostHeader || '').split(',')[0].trim().toLowerCase().split(':')[0];
  return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host.endsWith('.local');
}

export interface ResolvedRequestActor {
  authenticated: boolean;
  email: string | null;
  name: string | null;
  verifiedByAuth0: boolean;
  isLocalPreviewFallback: boolean;
}

/**
 * Resolves the caller's identity securely:
 * 1) If an Authorization: Bearer token is present, ALWAYS verify it against Auth0 /userinfo.
 *    If the token is invalid, reject (authenticated: false).
 * 2) For read-only requests (GET/HEAD) without Authorization header (such as <img>, <audio>,
 *    or "Open in New Tab" on private /api/media/[id]), verify the HMAC-signed HttpOnly session cookie.
 *    State-mutating methods (POST/PUT/PATCH/DELETE) never rely on cookies alone (prevents CSRF).
 * 3) If NO Bearer token or cookie is present AND Auth0 is NOT configured on localhost preview,
 *    allow local workspace email header (`x-vz-actor-email`) strictly for local dev preview.
 */
export async function resolveRequestActor(
  req: NextRequest,
  options: { allowLocalhostFallback?: boolean; allowReadOnlyCookie?: boolean } = {}
): Promise<ResolvedRequestActor> {
  const authHeader = req.headers.get('authorization');
  if (authHeader) {
    const verified = await verifyUserAuth0Request(req);
    if (!verified.ok) {
      return {
        authenticated: false,
        email: null,
        name: null,
        verifiedByAuth0: false,
        isLocalPreviewFallback: false,
      };
    }
    return {
      authenticated: true,
      email: verified.email,
      name: verified.name,
      verifiedByAuth0: true,
      isLocalPreviewFallback: false,
    };
  }

  const method = (req.method || 'GET').toUpperCase();
  const isReadOnlyMethod = method === 'GET' || method === 'HEAD';
  if (options.allowReadOnlyCookie !== false && isReadOnlyMethod) {
    const cookieActor = await verifyMediaSessionFromRequest(req);
    if (cookieActor) {
      return {
        authenticated: true,
        email: cookieActor.email,
        name: cookieActor.name,
        verifiedByAuth0: true,
        isLocalPreviewFallback: false,
      };
    }
  }

  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const auth0Configured = Boolean(
    (process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID || '').trim()
  );

  if (
    options.allowLocalhostFallback !== false &&
    isLocalPreviewHost(host) &&
    !auth0Configured
  ) {
    const localHeaderEmail = (req.headers.get('x-vz-actor-email') || '').trim().toLowerCase();
    const fallbackEmail =
      localHeaderEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(localHeaderEmail)
        ? localHeaderEmail
        : 'nabhan@vz.gay';
    return {
      authenticated: true,
      email: fallbackEmail,
      name: fallbackEmail.split('@')[0] || 'Local Owner',
      verifiedByAuth0: false,
      isLocalPreviewFallback: true,
    };
  }

  return {
    authenticated: false,
    email: null,
    name: null,
    verifiedByAuth0: false,
    isLocalPreviewFallback: false,
  };
}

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

  const { ownerEmail } = await resolveServerAuth0Settings();
  const verifiedProfile = await fetchVerifiedAuth0Profile(token);
  if (!verifiedProfile.ok) {
    return verifiedProfile;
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
