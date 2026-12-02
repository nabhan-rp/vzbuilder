import type { AuthSessionUser } from './types';

export interface Auth0PublicConfig {
  domain: string;
  clientId: string;
}

export const DEFAULT_AUTH0_DOMAIN = 'accounts.vz.gay';
export const DEFAULT_AUTH0_CLIENT_ID = '4IL73jyKVqyeEjCDCNwFppA1wPHbftsf';

export const RECOMMENDED_AUTH0_ORIGINS = [
  'http://localhost:3000',
  'https://builder.vz.gay',
  'https://business.vz.gay',
  'https://go-blog.vz.gay',
] as const;

export function normalizeAuth0Domain(rawDomain: string | undefined): string {
  const cleaned = (rawDomain ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
  return cleaned || DEFAULT_AUTH0_DOMAIN;
}

export function resolveAuth0Config(overrides?: {
  domain?: string;
  clientId?: string;
}): Auth0PublicConfig {
  const domain = normalizeAuth0Domain(
    overrides?.domain ||
      process.env.NEXT_PUBLIC_AUTH0_DOMAIN ||
      process.env.AUTH0_DOMAIN ||
      DEFAULT_AUTH0_DOMAIN
  );

  const clientId = (
    overrides?.clientId ||
    process.env.NEXT_PUBLIC_AUTH0_CLIENT_ID ||
    process.env.AUTH0_CLIENT_ID ||
    DEFAULT_AUTH0_CLIENT_ID
  ).trim();

  return { domain, clientId };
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
  email?: string;
  name?: string;
  nickname?: string;
  picture?: string;
  email_verified?: boolean;
  [key: string]: unknown;
}

export function mapAuth0UserProfile(profile: Auth0RawProfile | undefined): AuthSessionUser {
  if (!profile || (!profile.sub && !profile.email)) {
    return {
      isAuthenticated: false,
      email: '',
      name: '',
      sub: '',
      provider: 'auth0_galbay',
    };
  }

  const email = typeof profile.email === 'string' ? profile.email.trim() : '';
  const name =
    (typeof profile.name === 'string' && profile.name.trim()) ||
    (typeof profile.nickname === 'string' && profile.nickname.trim()) ||
    email ||
    'VZ Member';

  return {
    isAuthenticated: true,
    email,
    name,
    sub: typeof profile.sub === 'string' ? profile.sub : '',
    picture: sanitizeAuth0PictureUrl(profile.picture),
    emailVerified: Boolean(profile.email_verified),
    provider: 'auth0_galbay',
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

