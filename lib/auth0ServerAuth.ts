import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import {
  DEFAULT_VZ_OIDC_CLIENT_ID,
  normalizeAuth0Domain,
} from './auth0Helpers';
import {
  buildDualIdentityCandidates,
  type DualIdentityContext,
} from './identityOwnership';
import {
  buildScopedCookieName,
  COOKIE_BASE_MEDIA_SESSION,
} from './scopedStorage';
import { getActiveCloudflareEnv } from './cloudflareContext';
import { getCloudflareBindings } from './serverStore';
import {
  extractDualIdentityFromClaims,
  fetchVzUserinfoProfile,
  normalizeVzIssuerUrl,
  verifyVzOidcJwt,
  type ServiceBindingFetcherLike,
} from './vzOidcServer';

export const DEFAULT_ABUSE_OWNER_EMAIL = 'nabhanraflipratama.id@gmail.com';
const USERINFO_CACHE_TTL_MS = 60_000;
const USERINFO_CACHE_MAX_ENTRIES = 50;

interface CachedUserinfoEntry {
  email: string;
  name: string;
  sub: string;
  legacySub: string | null;
  vzMail: string | null;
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

      const winner = await db
        .prepare('SELECT meta_value FROM builder_system_meta WHERE meta_key = ?1')
        .bind(CLUSTER_SIGNING_KEY_D1)
        .first<{ meta_value?: string }>();
      const finalKey =
        winner?.meta_value && winner.meta_value.length >= 32 ? winner.meta_value : candidate;
      globalThis.__vzBuilderClusterSessionSecret = finalKey;
      if (kv) {
        kv.put(CLUSTER_SIGNING_KEY_KV, finalKey).catch(() => {});
      }
      return finalKey;
    } catch {
      // Fall through to KV if D1 is momentarily unavailable
    }
  }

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
  const cfEnv = await getActiveCloudflareEnv();

  const pick = (key: string): string => {
    const cfVal = cfEnv?.[key];
    if (typeof cfVal === 'string' && cfVal.trim()) return cfVal.trim();
    const procVal = process.env[key];
    if (typeof procVal === 'string' && procVal.trim()) return procVal.trim();
    return '';
  };

  const explicit = pick('SESSION_COOKIE_SECRET');
  if (explicit) {
    return crypto.createHash('sha256').update(`vz-session-v1:${explicit}`).digest('hex');
  }

  const derivedSeed =
    pick('INTERNAL_RPC_SECRET') ||
    pick('AUTOPOST_WEBHOOK_SECRET') ||
    pick('BREVO_API_KEY') ||
    pick('GEMINI_API_KEY');
  if (
    derivedSeed &&
    derivedSeed !== 'YOUR_RANDOM_WEBHOOK_SECRET' &&
    derivedSeed !== 'MY_GEMINI_API_KEY'
  ) {
    return crypto.createHash('sha256').update(`vz-session-derived-v1:${derivedSeed}`).digest('hex');
  }

  const clusterKey = await resolveOrCreateClusterSessionKey();
  if (clusterKey) {
    return crypto.createHash('sha256').update(`vz-session-cluster-v1:${clusterKey}`).digest('hex');
  }

  if (!globalThis.__vzBuilderEphemeralSessionSecret) {
    globalThis.__vzBuilderEphemeralSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__vzBuilderEphemeralSessionSecret;
}

export interface SignedSessionPayload {
  email: string;
  name: string;
  sub?: string;
  legacySub?: string | null;
  vzMail?: string | null;
  exp: number;
  v: 1;
}

export interface VerifiedMediaSession {
  email: string;
  name: string;
  sub?: string | null;
  legacySub?: string | null;
  vzMail?: string | null;
}

export function signSessionCookieValue(
  payload: {
    email: string;
    name: string;
    sub?: string | null;
    legacySub?: string | null;
    vzMail?: string | null;
  },
  secret: string,
  nowMs: number = Date.now(),
  ttlMs: number = MEDIA_SESSION_TTL_MS
): string {
  const normalizedEmail = payload.email.trim().toLowerCase();
  const body: SignedSessionPayload = {
    email: normalizedEmail,
    name: (payload.name || normalizedEmail.split('@')[0] || 'User').trim().slice(0, 80),
    ...(payload.sub ? { sub: payload.sub.trim().slice(0, 128) } : {}),
    ...(payload.legacySub ? { legacySub: payload.legacySub.trim().slice(0, 128) } : {}),
    ...(payload.vzMail ? { vzMail: payload.vzMail.trim().toLowerCase().slice(0, 120) } : {}),
    exp: nowMs + ttlMs,
    v: 1,
  };
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionCookieValue(
  rawCookieValue: string | null | undefined,
  secret: string,
  nowMs: number = Date.now()
): VerifiedMediaSession | null {
  if (!rawCookieValue || !secret) return null;
  const parts = rawCookieValue.trim().split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig || encoded.length > 2048 || providedSig.length > 128) {
    return null;
  }

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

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
    const result: VerifiedMediaSession = {
      email: decoded.email.trim().toLowerCase(),
      name:
        typeof decoded.name === 'string' && decoded.name.trim()
          ? decoded.name.trim()
          : decoded.email.split('@')[0] || 'User',
    };
    if (typeof decoded.sub === 'string' && decoded.sub.trim()) {
      result.sub = decoded.sub.trim();
    }
    if (typeof decoded.legacySub === 'string' && decoded.legacySub.trim()) {
      result.legacySub = decoded.legacySub.trim();
    }
    if (typeof decoded.vzMail === 'string' && decoded.vzMail.trim()) {
      result.vzMail = decoded.vzMail.trim().toLowerCase();
    }
    return result;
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
  sub?: string | null;
  legacySub?: string | null;
  vzMail?: string | null;
}): Promise<string> {
  const secret = await resolveSessionSigningKey();
  return signSessionCookieValue(payload, secret);
}

export async function verifyMediaSessionFromCookieHeader(
  cookieHeader: string | null | undefined,
  rawHost?: string | null
): Promise<VerifiedMediaSession | null> {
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
): Promise<VerifiedMediaSession | null> {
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
  profile: {
    email?: unknown;
    vzMail?: unknown;
    vz_mail?: unknown;
    email_verified?: unknown;
    emailVerified?: unknown;
  } | null | undefined,
  expectedOwnerEmail: string = DEFAULT_ABUSE_OWNER_EMAIL
): boolean {
  if (!profile) return false;
  const target = expectedOwnerEmail.trim().toLowerCase();
  if (!target) return false;
  const verified = profile.email_verified === true || profile.emailVerified === true;
  if (!verified) return false;
  const email = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
  const vzMail =
    typeof profile.vzMail === 'string'
      ? profile.vzMail.trim().toLowerCase()
      : typeof profile.vz_mail === 'string'
        ? profile.vz_mail.trim().toLowerCase()
        : '';
  return email === target || (Boolean(vzMail) && vzMail === target);
}

function asServiceBindingFetcher(candidate: unknown): ServiceBindingFetcherLike | null {
  if (
    candidate &&
    typeof candidate === 'object' &&
    typeof (candidate as ServiceBindingFetcherLike).fetch === 'function'
  ) {
    return candidate as ServiceBindingFetcherLike;
  }
  return null;
}

export async function resolveServerVzAccountsSettings(): Promise<{
  issuerUrl: string;
  clientId: string;
  clientSecret: string;
  ownerEmail: string;
  vzAccountsBinding: ServiceBindingFetcherLike | null;
}> {
  const cfEnv = await getActiveCloudflareEnv();

  const pick = (key: string): string => {
    const cfVal = cfEnv?.[key];
    if (typeof cfVal === 'string' && cfVal.trim()) return cfVal.trim();
    const procVal = process.env[key];
    if (typeof procVal === 'string' && procVal.trim()) return procVal.trim();
    return '';
  };

  const domain = normalizeAuth0Domain(
    pick('VZ_ACCOUNTS_URL') ||
      pick('NEXT_PUBLIC_VZ_ACCOUNTS_URL') ||
      pick('AUTH0_DOMAIN') ||
      pick('NEXT_PUBLIC_AUTH0_DOMAIN')
  );
  const issuerUrl = normalizeVzIssuerUrl(domain);
  const clientId =
    pick('VZ_OIDC_CLIENT_ID') ||
    pick('NEXT_PUBLIC_VZ_OIDC_CLIENT_ID') ||
    pick('AUTH0_CLIENT_ID') ||
    pick('NEXT_PUBLIC_AUTH0_CLIENT_ID') ||
    DEFAULT_VZ_OIDC_CLIENT_ID;
  const clientSecret = pick('VZ_OIDC_CLIENT_SECRET');
  const ownerEmail = (pick('ABUSE_OWNER_EMAIL') || DEFAULT_ABUSE_OWNER_EMAIL)
    .trim()
    .toLowerCase();
  const vzAccountsBinding = asServiceBindingFetcher(cfEnv?.VZACCOUNTS);

  return { issuerUrl, clientId, clientSecret, ownerEmail, vzAccountsBinding };
}

export type OwnerAuthVerificationResult =
  | { ok: true; email: string; name: string }
  | { ok: false; status: 401 | 403; error: string };

export type UserAuthVerificationResult =
  | {
      ok: true;
      email: string;
      name: string;
      sub: string;
      legacySub: string | null;
      vzMail: string | null;
      identity: DualIdentityContext;
      emailVerified: boolean;
      authMethod: 'vz_oidc_jwt';
    }
  | { ok: false; status: 401; error: string };

/**
 * Verifies a Bearer token issued by `https://accounts.vz.gay`:
 * 1) Cryptographically verifies JWT signature against `/.well-known/jwks.json`
 *    (preferring Cloudflare Service Binding `VZACCOUNTS`, falling back to HTTPS).
 * 2) If the verified access token omits `email` (as VZ Accounts access tokens contain
 *    `sub`, `aud`, `scope`), enriches user profile via `/oauth/userinfo` (again via
 *    `VZACCOUNTS` binding first, falling back to HTTPS) and caches for 60s.
 * 3) Extracts full dual-identity fields (`vzSub`, `legacyAuth0Sub`, `primaryEmail`, `vzMail`).
 */
async function fetchVerifiedVzProfile(token: string): Promise<UserAuthVerificationResult> {
  const { issuerUrl, clientId, vzAccountsBinding } = await resolveServerVzAccountsSettings();
  const tokenHash = crypto
    .createHash('sha256')
    .update(`${issuerUrl}:${token}`)
    .digest('hex');

  const cache = getUserinfoCache();
  const now = Date.now();
  const cached = cache.get(tokenHash);

  if (cached && cached.expiresAt > now) {
    return {
      ok: true,
      email: cached.email,
      name: cached.name,
      sub: cached.sub,
      legacySub: cached.legacySub,
      vzMail: cached.vzMail,
      identity: {
        vzSub: cached.sub,
        legacyAuth0Sub: cached.legacySub,
        primaryEmail: cached.email,
        vzMail: cached.vzMail,
      },
      emailVerified: cached.emailVerified,
      authMethod: 'vz_oidc_jwt',
    };
  }

  if (cached) cache.delete(tokenHash);

  const jwtCheck = await verifyVzOidcJwt(token, {
    issuer: issuerUrl,
    expectedAudience: clientId || undefined,
    jwksFetcher: vzAccountsBinding,
  });

  if (!jwtCheck.ok) {
    return {
      ok: false,
      status: 401,
      error: 'Sesi Akun VZ tidak valid atau sudah kedaluwarsa. Silakan masuk ulang.',
    };
  }

  let claims: Record<string, unknown> = { ...jwtCheck.claims };
  let identity = jwtCheck.identity;

  // VZ Accounts access tokens are compact JWTs (`sub`, `aud`, `scope`), so enrich with /oauth/userinfo
  if (!identity.primaryEmail && !identity.vzMail) {
    const userinfo = await fetchVzUserinfoProfile(token, {
      issuer: issuerUrl,
      fetcher: vzAccountsBinding,
    });
    if (userinfo) {
      claims = { ...claims, ...userinfo };
      identity = extractDualIdentityFromClaims(claims);
    }
  }

  const email = identity.primaryEmail || identity.vzMail || '';
  if (!email) {
    return {
      ok: false,
      status: 401,
      error: 'Akun VZ tidak memiliki alamat email terverifikasi.',
    };
  }

  const name =
    (typeof claims.name === 'string' && claims.name.trim()) ||
    (typeof claims.preferred_username === 'string' && claims.preferred_username.trim()) ||
    email;
  const sub = identity.vzSub || jwtCheck.claims.sub;
  const emailVerified = claims.email_verified === true;

  if (cache.size >= USERINFO_CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(tokenHash, {
    email,
    name,
    sub,
    legacySub: identity.legacyAuth0Sub ?? null,
    vzMail: identity.vzMail ?? null,
    emailVerified,
    expiresAt: now + USERINFO_CACHE_TTL_MS,
  });

  return {
    ok: true,
    email,
    name,
    sub,
    legacySub: identity.legacyAuth0Sub ?? null,
    vzMail: identity.vzMail ?? null,
    identity: {
      vzSub: sub,
      legacyAuth0Sub: identity.legacyAuth0Sub ?? null,
      primaryEmail: email,
      vzMail: identity.vzMail ?? null,
    },
    emailVerified,
    authMethod: 'vz_oidc_jwt',
  };
}

export async function verifyUserAuth0Request(
  req: NextRequest
): Promise<UserAuthVerificationResult> {
  const token = extractBearerToken(req.headers.get('authorization'));
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'Token Akun VZ diperlukan.',
    };
  }
  return fetchVerifiedVzProfile(token);
}

export function isLocalPreviewHost(hostHeader: string | null): boolean {
  const host = (hostHeader || '').split(',')[0].trim().toLowerCase().split(':')[0];
  return host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || host.endsWith('.local');
}

export interface ResolvedRequestActor {
  authenticated: boolean;
  email: string | null;
  name: string | null;
  sub?: string | null;
  legacySub?: string | null;
  vzMail?: string | null;
  identity: DualIdentityContext;
  verifiedByAuth0: boolean;
  verifiedByVzAccounts?: boolean;
  isLocalPreviewFallback: boolean;
}

const EMPTY_IDENTITY: DualIdentityContext = {
  vzSub: null,
  legacyAuth0Sub: null,
  primaryEmail: null,
  vzMail: null,
};

/**
 * Resolves the caller's identity securely:
 * 1) If an Authorization: Bearer token is present, ALWAYS verify it cryptographically
 *    via Akun VZ JWKS (`accounts.vz.gay/.well-known/jwks.json` or `VZACCOUNTS` binding).
 * 2) For read-only requests (GET/HEAD) without Authorization header, verify the
 *    HMAC-signed HttpOnly host-scoped session cookie.
 * 3) On localhost preview without explicit OIDC client override, fall back cleanly for
 *    local workspace testing.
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
        sub: null,
        legacySub: null,
        vzMail: null,
        identity: EMPTY_IDENTITY,
        verifiedByAuth0: false,
        verifiedByVzAccounts: false,
        isLocalPreviewFallback: false,
      };
    }
    return {
      authenticated: true,
      email: verified.email,
      name: verified.name,
      sub: verified.sub,
      legacySub: verified.legacySub,
      vzMail: verified.vzMail,
      identity: verified.identity,
      verifiedByAuth0: true,
      verifiedByVzAccounts: true,
      isLocalPreviewFallback: false,
    };
  }

  const method = (req.method || 'GET').toUpperCase();
  const isReadOnlyMethod = method === 'GET' || method === 'HEAD';
  if (options.allowReadOnlyCookie !== false && isReadOnlyMethod) {
    const cookieActor = await verifyMediaSessionFromRequest(req);
    if (cookieActor) {
      const identity: DualIdentityContext = {
        vzSub: cookieActor.sub ?? null,
        legacyAuth0Sub: cookieActor.legacySub ?? null,
        primaryEmail: cookieActor.email,
        vzMail: cookieActor.vzMail ?? null,
      };
      return {
        authenticated: true,
        email: cookieActor.email,
        name: cookieActor.name,
        sub: cookieActor.sub ?? null,
        legacySub: cookieActor.legacySub ?? null,
        vzMail: cookieActor.vzMail ?? null,
        identity,
        verifiedByAuth0: true,
        verifiedByVzAccounts: true,
        isLocalPreviewFallback: false,
      };
    }
  }

  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const explicitOidcClientConfigured = Boolean(
    (process.env.NEXT_PUBLIC_VZ_OIDC_CLIENT_ID || process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID || '').trim()
  );

  if (
    options.allowLocalhostFallback !== false &&
    isLocalPreviewHost(host) &&
    !explicitOidcClientConfigured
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
      sub: null,
      legacySub: null,
      vzMail: null,
      identity: {
        vzSub: null,
        legacyAuth0Sub: null,
        primaryEmail: fallbackEmail,
        vzMail: null,
      },
      verifiedByAuth0: false,
      verifiedByVzAccounts: false,
      isLocalPreviewFallback: true,
    };
  }

  return {
    authenticated: false,
    email: null,
    name: null,
    sub: null,
    legacySub: null,
    vzMail: null,
    identity: EMPTY_IDENTITY,
    verifiedByAuth0: false,
    verifiedByVzAccounts: false,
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
      error: 'Autentikasi Akun VZ diperlukan untuk mengakses Kotak Masuk Abuse.',
    };
  }

  const { ownerEmail } = await resolveServerVzAccountsSettings();
  const verifiedProfile = await fetchVerifiedVzProfile(token);
  if (!verifiedProfile.ok) {
    return verifiedProfile;
  }

  const candidates = buildDualIdentityCandidates(verifiedProfile.identity);
  const ownerMatches =
    isVerifiedOwnerProfile(verifiedProfile, ownerEmail) ||
    (verifiedProfile.emailVerified && candidates.emails.includes(ownerEmail));

  if (!ownerMatches) {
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
