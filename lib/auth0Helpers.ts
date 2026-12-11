import type { AuthSessionUser } from './types';

export interface Auth0PublicConfig {
  domain: string;
  clientId: string;
}

export type VzOidcPublicConfig = Auth0PublicConfig;

export const DEFAULT_VZ_ACCOUNTS_DOMAIN = 'accounts.vz.gay';
export const DEFAULT_VZ_OIDC_CLIENT_ID = 'vzbuilder';
export const DEFAULT_VZ_ACCOUNT_PORTAL_URL = 'https://myaccount.vz.gay';
export const DEFAULT_VZ_OIDC_SCOPES = 'openid profile email';

// Backwards-compatible aliases for existing imports & tests
export const DEFAULT_AUTH0_DOMAIN = DEFAULT_VZ_ACCOUNTS_DOMAIN;
export const DEFAULT_AUTH0_CLIENT_ID = DEFAULT_VZ_OIDC_CLIENT_ID;

export const RECOMMENDED_VZ_ORIGINS = [
  'http://localhost:3000',
  'https://builder.vz.gay',
  'https://business.vz.gay',
  'https://go-blog.vz.gay',
] as const;

export const RECOMMENDED_AUTH0_ORIGINS = RECOMMENDED_VZ_ORIGINS;

export const VZ_BUILDER_PORTAL_ORIGINS = [
  'https://builder.vz.gay',
  'https://business.vz.gay',
  'https://go-blog.vz.gay',
] as const;

export function normalizeAuth0Domain(rawDomain: string | undefined): string {
  const cleaned = (rawDomain ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  return cleaned || DEFAULT_VZ_ACCOUNTS_DOMAIN;
}

export function resolveVzAccountPortalUrl(): string {
  const raw = (
    process.env.NEXT_PUBLIC_VZ_MYACCOUNT_URL ||
    process.env.NEXT_PUBLIC_ACCOUNT_PORTAL_URL ||
    DEFAULT_VZ_ACCOUNT_PORTAL_URL
  ).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // fallback to canonical myaccount.vz.gay
  }
  return DEFAULT_VZ_ACCOUNT_PORTAL_URL;
}

export function resolveAuth0Config(overrides?: {
  domain?: string;
  clientId?: string;
}): Auth0PublicConfig {
  const domain = normalizeAuth0Domain(
    overrides?.domain ||
      process.env.NEXT_PUBLIC_VZ_ACCOUNTS_URL ||
      process.env.VZ_ACCOUNTS_URL ||
      process.env.NEXT_PUBLIC_AUTH0_DOMAIN ||
      process.env.AUTH0_DOMAIN ||
      DEFAULT_VZ_ACCOUNTS_DOMAIN
  );

  const clientId = (
    overrides?.clientId ||
    process.env.NEXT_PUBLIC_VZ_OIDC_CLIENT_ID ||
    process.env.VZ_OIDC_CLIENT_ID ||
    process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID ||
    process.env.AUTH0_CLIENT_ID ||
    DEFAULT_VZ_OIDC_CLIENT_ID
  ).trim();

  return { domain, clientId };
}

export const resolveVzOidcConfig = resolveAuth0Config;

/**
 * Resolves the exact OIDC redirect_uri for the current portal origin
 * (`https://builder.vz.gay/auth/callback`, `https://business.vz.gay/auth/callback`,
 * `https://go-blog.vz.gay/auth/callback`, or `http://localhost:3000/auth/callback`).
 */
export function resolveVzOidcRedirectUri(origin: string): string {
  const cleanOrigin = (origin || 'https://builder.vz.gay').trim().replace(/\/+$/, '');
  return `${cleanOrigin}/auth/callback`;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Generates a high-entropy PKCE code_verifier (RFC 7636: 43-128 unreserved chars).
 */
export function generatePkceRandomToken(byteLength = 32): string {
  const bytes = new Uint8Array(Math.max(16, Math.min(96, byteLength)));
  globalThis.crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/**
 * Derives an RFC 7636 S256 code_challenge (`BASE64URL(SHA256(code_verifier))`).
 */
export async function derivePkceCodeChallengeS256(codeVerifier: string): Promise<string> {
  const encoded = new TextEncoder().encode(codeVerifier);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return bytesToBase64Url(new Uint8Array(digest));
}

export interface BuildVzAuthorizeUrlParams {
  domain: string;
  clientId: string;
  redirectUri: string;
  state: string;
  nonce: string;
  codeChallenge: string;
  scope?: string;
  screenHint?: 'login' | 'signup';
}

/**
 * Constructs a standards-compliant OIDC + OAuth 2.1 PKCE (S256) authorization URL
 * targeting `https://accounts.vz.gay/oauth/authorize`.
 */
export function buildVzAuthorizeUrl(params: BuildVzAuthorizeUrlParams): string {
  const issuer = `https://${normalizeAuth0Domain(params.domain)}`;
  const url = new URL(`${issuer}/oauth/authorize`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', params.clientId.trim() || DEFAULT_VZ_OIDC_CLIENT_ID);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('scope', (params.scope || DEFAULT_VZ_OIDC_SCOPES).trim());
  url.searchParams.set('state', params.state);
  url.searchParams.set('nonce', params.nonce);
  url.searchParams.set('code_challenge', params.codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  if (params.screenHint === 'signup') {
    url.searchParams.set('screen_hint', 'signup');
    url.searchParams.set('prompt', 'create');
  }
  return url.toString();
}

export function buildVzLogoutUrl(params: {
  domain: string;
  clientId: string;
  postLogoutRedirectUri: string;
  idTokenHint?: string | null;
}): string {
  const issuer = `https://${normalizeAuth0Domain(params.domain)}`;
  const url = new URL(`${issuer}/oauth/logout`);
  url.searchParams.set('client_id', params.clientId.trim() || DEFAULT_VZ_OIDC_CLIENT_ID);
  url.searchParams.set('post_logout_redirect_uri', params.postLogoutRedirectUri);
  if (params.idTokenHint && params.idTokenHint.trim()) {
    url.searchParams.set('id_token_hint', params.idTokenHint.trim());
  }
  return url.toString();
}

export type Auth0CallbackQuery =
  | { kind: 'none' }
  | { kind: 'callback'; code: string; state: string }
  | { kind: 'error'; error: string; description: string };

export function parseAuth0CallbackParams(search: string): Auth0CallbackQuery {
  const params = new URLSearchParams(search);
  const error = params.get('error');
  if (error) {
    return {
      kind: 'error',
      error: error.trim().slice(0, 120),
      description: (params.get('error_description') ?? '').trim().slice(0, 300),
    };
  }

  const code = params.get('code');
  const state = params.get('state');
  if (code && state) {
    return {
      kind: 'callback',
      code,
      state,
    };
  }

  return { kind: 'none' };
}

export function sanitizeAuth0PictureUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export interface Auth0RawProfile {
  sub?: string;
  legacy_auth0_sub?: string;
  legacyAuth0Sub?: string;
  email?: string;
  vz_mail?: string;
  vz_mail_activated?: boolean;
  preferred_username?: string;
  name?: string;
  nickname?: string;
  picture?: string;
  email_verified?: boolean;
  [key: string]: unknown;
}

export type VzAccountProfile = Auth0RawProfile;

export function mapAuth0UserProfile(profile: Auth0RawProfile | undefined): AuthSessionUser {
  if (!profile || (!profile.sub && !profile.email && !profile.vz_mail)) {
    return {
      isAuthenticated: false,
      email: '',
      name: '',
      sub: '',
      legacySub: null,
      vzMail: null,
      username: null,
      provider: 'vz_accounts',
    };
  }

  const primaryEmail =
    typeof profile.email === 'string' && profile.email.trim()
      ? profile.email.trim()
      : typeof profile.vz_mail === 'string' && profile.vz_mail.trim()
        ? profile.vz_mail.trim()
        : '';
  const vzMail =
    typeof profile.vz_mail === 'string' && profile.vz_mail.trim()
      ? profile.vz_mail.trim().toLowerCase()
      : null;
  const legacySub =
    typeof profile.legacy_auth0_sub === 'string' && profile.legacy_auth0_sub.trim()
      ? profile.legacy_auth0_sub.trim()
      : typeof profile.legacyAuth0Sub === 'string' && profile.legacyAuth0Sub.trim()
        ? profile.legacyAuth0Sub.trim()
        : null;
  const username =
    typeof profile.preferred_username === 'string' && profile.preferred_username.trim()
      ? profile.preferred_username.trim()
      : typeof profile.nickname === 'string' && profile.nickname.trim()
        ? profile.nickname.trim()
        : null;
  const name =
    (typeof profile.name === 'string' && profile.name.trim()) ||
    username ||
    primaryEmail ||
    'Anggota VZ';

  return {
    isAuthenticated: true,
    email: primaryEmail,
    name,
    sub: typeof profile.sub === 'string' ? profile.sub : '',
    legacySub,
    vzMail,
    username,
    picture: sanitizeAuth0PictureUrl(profile.picture),
    emailVerified: Boolean(profile.email_verified),
    provider: 'vz_accounts',
  };
}

export function buildAuthorizedHeaders(
  authHeaders?: Record<string, string> | null,
  extraHeaders?: Record<string, string> | null
): Record<string, string> {
  const merged: Record<string, string> = {};
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      if (typeof v === 'string' && v.trim()) {
        merged[k] = v;
      }
    }
  }
  if (authHeaders) {
    for (const [k, v] of Object.entries(authHeaders)) {
      if (typeof v === 'string' && v.trim()) {
        merged[k] = v;
      }
    }
  }
  return merged;
}
