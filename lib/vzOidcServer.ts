import crypto from 'node:crypto';
import type { DualIdentityContext } from './identityOwnership';

export const DEFAULT_VZ_ISSUER_URL = 'https://accounts.vz.gay';
export const DEFAULT_VZ_JWKS_PATH = '/.well-known/jwks.json';
export const DEFAULT_VZ_USERINFO_PATH = '/oauth/userinfo';
export const DEFAULT_VZ_TOKEN_PATH = '/oauth/token';

const JWKS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const CLOCK_SKEW_SECONDS = 30;

export interface ServiceBindingFetcherLike {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface JwkKeyLike extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
  kty?: string;
  crv?: string;
}

export interface VerifiedVzJwtClaims {
  iss: string;
  sub: string;
  aud?: string | string[];
  azp?: string;
  exp: number;
  iat?: number;
  nbf?: number;
  scope?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  preferred_username?: string;
  picture?: string;
  vz_mail?: string;
  vz_mail_activated?: boolean;
  legacy_auth0_sub?: string;
  legacyAuth0Sub?: string;
  auth0_sub?: string;
  [key: string]: unknown;
}

export interface VerifyVzJwtOptions {
  issuer?: string;
  expectedAudience?: string | string[];
  jwksFetcher?: ServiceBindingFetcherLike | null;
  httpFetch?: typeof fetch;
  nowSeconds?: number;
  bypassCache?: boolean;
}

export type VerifyVzJwtResult =
  | {
      ok: true;
      claims: VerifiedVzJwtClaims;
      identity: DualIdentityContext;
    }
  | {
      ok: false;
      reason: string;
    };

interface CachedJwksEntry {
  keys: JwkKeyLike[];
  expiresAt: number;
}

declare global {
  var __vzOidcJwksCache: Map<string, CachedJwksEntry> | undefined;
}

function getJwksCache(): Map<string, CachedJwksEntry> {
  if (!globalThis.__vzOidcJwksCache) {
    globalThis.__vzOidcJwksCache = new Map<string, CachedJwksEntry>();
  }
  return globalThis.__vzOidcJwksCache;
}

export function resetVzJwksCacheForTests(): void {
  globalThis.__vzOidcJwksCache?.clear();
}

export function normalizeVzIssuerUrl(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return DEFAULT_VZ_ISSUER_URL;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') {
      return DEFAULT_VZ_ISSUER_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_VZ_ISSUER_URL;
  }
}

/**
 * Constant-time secret verification using SHA-256 digests + `crypto.timingSafeEqual`
 * so string length differences never short-circuit or leak timing side-channels.
 */
export function constantTimeSecretEqual(
  provided: string | null | undefined,
  expected: string | null | undefined
): boolean {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  if (!provided || !expected) return false;
  const providedDigest = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function decodeBase64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const b64 = padded + '='.repeat(padLen);
  const buf = Buffer.from(b64, 'base64');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const bytes = decodeBase64UrlToBytes(segment);
    return JSON.parse(new TextDecoder().decode(bytes)) as T;
  } catch {
    return null;
  }
}

export function extractDualIdentityFromClaims(
  claims: Partial<VerifiedVzJwtClaims>
): DualIdentityContext {
  const vzSub =
    typeof claims.sub === 'string' && claims.sub.trim() ? claims.sub.trim() : null;
  const rawLegacy =
    claims.legacy_auth0_sub ?? claims.legacyAuth0Sub ?? claims.auth0_sub ?? null;
  const legacyAuth0Sub =
    typeof rawLegacy === 'string' && rawLegacy.trim() ? rawLegacy.trim() : null;
  const primaryEmail =
    typeof claims.email === 'string' && claims.email.trim().includes('@')
      ? claims.email.trim().toLowerCase()
      : null;
  const rawVzMail = claims.vz_mail ?? null;
  const vzMail =
    typeof rawVzMail === 'string' && rawVzMail.trim().includes('@')
      ? rawVzMail.trim().toLowerCase()
      : null;

  return {
    vzSub,
    legacyAuth0Sub,
    primaryEmail,
    vzMail,
  };
}

/**
 * Fetches JWKS keys from Cloudflare Service Binding (`VZACCOUNTS`) first when available,
 * otherwise falls back to HTTPS `https://accounts.vz.gay/.well-known/jwks.json`.
 */
export async function fetchVzJwksKeys(
  issuer: string,
  options?: {
    jwksFetcher?: ServiceBindingFetcherLike | null;
    httpFetch?: typeof fetch;
    bypassCache?: boolean;
  }
): Promise<JwkKeyLike[]> {
  const normalizedIssuer = normalizeVzIssuerUrl(issuer);
  const jwksUrl = `${normalizedIssuer}${DEFAULT_VZ_JWKS_PATH}`;
  const cacheKey = `${options?.jwksFetcher ? 'binding:' : 'https:'}${jwksUrl}`;
  const cache = getJwksCache();
  const now = Date.now();

  if (!options?.bypassCache) {
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.keys;
    }
  }

  let response: Response | null = null;
  if (options?.jwksFetcher) {
    try {
      response = await options.jwksFetcher.fetch(jwksUrl, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
    } catch {
      response = null;
    }
  }

  if (!response || !response.ok) {
    const fetchFn = options?.httpFetch ?? fetch;
    response = await fetchFn(jwksUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
  }

  if (!response.ok) {
    throw new Error(`JWKS_FETCH_FAILED_${response.status}`);
  }

  const payload = (await response.json()) as { keys?: unknown };
  const keys = Array.isArray(payload.keys)
    ? (payload.keys.filter((k) => Boolean(k && typeof k === 'object')) as JwkKeyLike[])
    : [];

  if (keys.length > 0) {
    cache.set(cacheKey, { keys, expiresAt: now + JWKS_CACHE_TTL_MS });
  }
  return keys;
}

async function verifyJwtSignatureWithJwk(
  jwk: JwkKeyLike,
  alg: string,
  signingInput: string,
  signatureBytes: Uint8Array
): Promise<boolean> {
  const data = new TextEncoder().encode(signingInput);
  const sigCopy = new Uint8Array(signatureBytes.byteLength);
  sigCopy.set(signatureBytes);

  if (alg === 'ES256' && jwk.kty === 'EC') {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'ECDSA', namedCurve: jwk.crv || 'P-256' },
      false,
      ['verify']
    );
    return crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      sigCopy,
      data
    );
  }

  if (alg === 'RS256' && jwk.kty === 'RSA') {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    return crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      key,
      sigCopy,
      data
    );
  }

  return false;
}

function matchesExpectedAudience(
  claims: VerifiedVzJwtClaims,
  expectedAudience: string | string[] | undefined
): boolean {
  if (!expectedAudience) return true;
  const allowed = (Array.isArray(expectedAudience) ? expectedAudience : [expectedAudience])
    .map((v) => v.trim())
    .filter(Boolean);
  if (allowed.length === 0) return true;

  const audList = Array.isArray(claims.aud)
    ? claims.aud
    : typeof claims.aud === 'string'
      ? [claims.aud]
      : [];
  if (audList.some((a) => allowed.includes(a))) return true;
  if (typeof claims.azp === 'string' && allowed.includes(claims.azp)) return true;
  return false;
}

/**
 * Cryptographically verifies an Akun VZ JWT (ES256 or RS256) against
 * `https://accounts.vz.gay/.well-known/jwks.json` (or `VZACCOUNTS` Service Binding).
 */
export async function verifyVzOidcJwt(
  token: string,
  options: VerifyVzJwtOptions = {}
): Promise<VerifyVzJwtResult> {
  if (!token || typeof token !== 'string') {
    return { ok: false, reason: 'MISSING_TOKEN' };
  }
  const segments = token.trim().split('.');
  if (segments.length !== 3) {
    return { ok: false, reason: 'NOT_A_JWT' };
  }

  const [headerB64, payloadB64, sigB64] = segments;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string; typ?: string }>(headerB64);
  const claims = decodeBase64UrlJson<VerifiedVzJwtClaims>(payloadB64);
  if (!header || !claims || !header.alg) {
    return { ok: false, reason: 'MALFORMED_JWT' };
  }

  if (header.alg !== 'ES256' && header.alg !== 'RS256') {
    return { ok: false, reason: `UNSUPPORTED_ALG_${header.alg}` };
  }

  const expectedIssuer = normalizeVzIssuerUrl(options.issuer);
  const tokenIssuer =
    typeof claims.iss === 'string' ? claims.iss.trim().replace(/\/+$/, '') : '';
  if (!tokenIssuer || tokenIssuer !== expectedIssuer) {
    return { ok: false, reason: 'ISSUER_MISMATCH' };
  }

  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_SECONDS < nowSec) {
    return { ok: false, reason: 'TOKEN_EXPIRED' };
  }
  if (typeof claims.nbf === 'number' && claims.nbf - CLOCK_SKEW_SECONDS > nowSec) {
    return { ok: false, reason: 'TOKEN_NOT_YET_VALID' };
  }

  if (typeof claims.sub !== 'string' || !claims.sub.trim()) {
    return { ok: false, reason: 'MISSING_SUB' };
  }

  if (!matchesExpectedAudience(claims, options.expectedAudience)) {
    return { ok: false, reason: 'AUDIENCE_MISMATCH' };
  }

  let signatureBytes: Uint8Array;
  try {
    signatureBytes = decodeBase64UrlToBytes(sigB64);
  } catch {
    return { ok: false, reason: 'INVALID_SIGNATURE_ENCODING' };
  }

  const signingInput = `${headerB64}.${payloadB64}`;

  const tryVerify = async (bypassCache: boolean): Promise<boolean> => {
    const keys = await fetchVzJwksKeys(expectedIssuer, {
      jwksFetcher: options.jwksFetcher,
      httpFetch: options.httpFetch,
      bypassCache,
    });
    const candidates = header.kid
      ? keys.filter((k) => !k.kid || k.kid === header.kid)
      : keys;
    const keysToTry = candidates.length > 0 ? candidates : keys;

    for (const jwk of keysToTry) {
      try {
        const valid = await verifyJwtSignatureWithJwk(
          jwk,
          header.alg!,
          signingInput,
          signatureBytes
        );
        if (valid) return true;
      } catch {
        // Try next JWK
      }
    }
    return false;
  };

  try {
    let verified = await tryVerify(Boolean(options.bypassCache));
    // Retry once bypassing JWKS cache in case accounts.vz.gay rotated signing keys
    if (!verified && !options.bypassCache) {
      verified = await tryVerify(true);
    }
    if (!verified) {
      return { ok: false, reason: 'INVALID_SIGNATURE' };
    }
  } catch {
    return { ok: false, reason: 'JWKS_UNAVAILABLE' };
  }

  return {
    ok: true,
    claims,
    identity: extractDualIdentityFromClaims(claims),
  };
}

/**
 * Fetches `/oauth/userinfo` from `VZACCOUNTS` Service Binding (preferred) or HTTPS.
 */
export async function fetchVzUserinfoProfile(
  accessToken: string,
  options?: {
    issuer?: string;
    fetcher?: ServiceBindingFetcherLike | null;
    httpFetch?: typeof fetch;
  }
): Promise<Record<string, unknown> | null> {
  const issuer = normalizeVzIssuerUrl(options?.issuer);
  const url = `${issuer}${DEFAULT_VZ_USERINFO_PATH}`;
  const reqInit: RequestInit = {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
  };

  let res: Response | null = null;
  if (options?.fetcher) {
    try {
      res = await options.fetcher.fetch(url, reqInit);
    } catch {
      res = null;
    }
  }

  if (!res) {
    try {
      const fetchFn = options?.httpFetch ?? fetch;
      res = await fetchFn(url, reqInit);
    } catch {
      return null;
    }
  }

  if (!res.ok) return null;
  try {
    const json = (await res.json()) as Record<string, unknown>;
    return json && typeof json === 'object' ? json : null;
  } catch {
    return null;
  }
}
