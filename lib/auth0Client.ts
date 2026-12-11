'use client';

import {
  buildVzAuthorizeUrl,
  buildVzLogoutUrl,
  derivePkceCodeChallengeS256,
  generatePkceRandomToken,
  mapAuth0UserProfile,
  parseAuth0CallbackParams,
  resolveVzOidcRedirectUri,
  type Auth0PublicConfig,
  type Auth0RawProfile,
} from './auth0Helpers';
import { normalizeHostnameForScope } from './scopedStorage';
import type { AuthSessionUser } from './types';

interface StoredOidcSession {
  accessToken: string;
  idToken?: string;
  expiresAtMs: number;
  profile: Auth0RawProfile;
}

interface PendingPkceTransaction {
  state: string;
  codeVerifier: string;
  nonce: string;
  redirectUri: string;
  returnTo: string;
  createdAtMs: number;
}

let memorySession: StoredOidcSession | null = null;

function sessionStorageKey(suffix: string): string {
  const host =
    typeof window !== 'undefined'
      ? normalizeHostnameForScope(window.location.hostname)
      : 'default_host';
  return `${host}::vz_oidc_${suffix}`;
}

function readStoredSession(): StoredOidcSession | null {
  const now = Date.now();
  if (memorySession && memorySession.expiresAtMs > now + 15_000) {
    return memorySession;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(sessionStorageKey('session'));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredOidcSession>;
    if (
      typeof parsed.accessToken === 'string' &&
      parsed.accessToken.length >= 16 &&
      typeof parsed.expiresAtMs === 'number' &&
      parsed.expiresAtMs > now + 15_000 &&
      parsed.profile &&
      typeof parsed.profile === 'object'
    ) {
      memorySession = {
        accessToken: parsed.accessToken,
        idToken: typeof parsed.idToken === 'string' ? parsed.idToken : undefined,
        expiresAtMs: parsed.expiresAtMs,
        profile: parsed.profile,
      };
      return memorySession;
    }
    window.sessionStorage.removeItem(sessionStorageKey('session'));
  } catch {
    // sessionStorage unavailable
  }
  memorySession = null;
  return null;
}

function writeStoredSession(session: StoredOidcSession): void {
  memorySession = session;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(sessionStorageKey('session'), JSON.stringify(session));
  } catch {
    // ignore quota errors
  }
}

function clearStoredSession(): void {
  memorySession = null;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(sessionStorageKey('session'));
    window.sessionStorage.removeItem(sessionStorageKey('pkce'));
  } catch {
    // ignore storage errors
  }
}

function savePkceTransaction(tx: PendingPkceTransaction): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(sessionStorageKey('pkce'), JSON.stringify(tx));
  } catch {
    // ignore
  }
}

function consumePkceTransaction(expectedState: string): PendingPkceTransaction | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(sessionStorageKey('pkce'));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingPkceTransaction>;
    window.sessionStorage.removeItem(sessionStorageKey('pkce'));
    if (
      !parsed ||
      parsed.state !== expectedState ||
      typeof parsed.codeVerifier !== 'string' ||
      typeof parsed.redirectUri !== 'string'
    ) {
      return null;
    }
    // Reject transactions older than 15 minutes
    if (
      typeof parsed.createdAtMs === 'number' &&
      Date.now() - parsed.createdAtMs > 15 * 60 * 1000
    ) {
      return null;
    }
    return {
      state: parsed.state,
      codeVerifier: parsed.codeVerifier,
      nonce: typeof parsed.nonce === 'string' ? parsed.nonce : '',
      redirectUri: parsed.redirectUri,
      returnTo: typeof parsed.returnTo === 'string' ? parsed.returnTo : '/',
      createdAtMs: parsed.createdAtMs ?? Date.now(),
    };
  } catch {
    return null;
  }
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export interface Auth0InitResult {
  user: AuthSessionUser;
  rawProfile: Auth0RawProfile | null;
  error: string | null;
  handledCallback: boolean;
  returnTo?: string;
}

const SIGNED_OUT_USER: AuthSessionUser = {
  isAuthenticated: false,
  email: '',
  name: '',
  sub: '',
  legacySub: null,
  vzMail: null,
  username: null,
  provider: 'vz_accounts',
};

/**
 * Exchanges an OIDC authorization code + PKCE code_verifier via the same-origin
 * server endpoint (`/api/auth/oidc/token`) which talks to `VZACCOUNTS` (Service Binding)
 * or `https://accounts.vz.gay/oauth/token`, verifies the JWT via JWKS, and mints the
 * signed host-scoped session cookie in one step.
 */
export async function completeVzOidcCallback(
  config: Auth0PublicConfig,
  code: string,
  state: string
): Promise<Auth0InitResult> {
  const tx = consumePkceTransaction(state);
  if (!tx) {
    return {
      user: SIGNED_OUT_USER,
      rawProfile: null,
      error: 'Sesi verifikasi login tidak valid atau kedaluwarsa. Silakan coba masuk lagi.',
      handledCallback: false,
    };
  }

  try {
    const res = await fetch('/api/auth/oidc/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      credentials: 'same-origin',
      cache: 'no-store',
      body: JSON.stringify({
        code,
        codeVerifier: tx.codeVerifier,
        redirectUri: tx.redirectUri,
        clientId: config.clientId,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      accessToken?: string;
      idToken?: string;
      expiresIn?: number;
      profile?: Auth0RawProfile;
      error?: string;
    };

    if (!res.ok || !data.ok || !data.accessToken || !data.profile) {
      return {
        user: SIGNED_OUT_USER,
        rawProfile: null,
        error: data.error || 'Gagal menyelesaikan login dengan Akun VZ.',
        handledCallback: false,
      };
    }

    const expiresInSec =
      typeof data.expiresIn === 'number' && data.expiresIn > 30 ? data.expiresIn : 3600;
    const session: StoredOidcSession = {
      accessToken: data.accessToken,
      idToken: data.idToken,
      expiresAtMs: Date.now() + expiresInSec * 1000,
      profile: data.profile,
    };
    writeStoredSession(session);

    return {
      user: mapAuth0UserProfile(data.profile),
      rawProfile: data.profile,
      error: null,
      handledCallback: true,
      returnTo: tx.returnTo,
    };
  } catch {
    return {
      user: SIGNED_OUT_USER,
      rawProfile: null,
      error: 'Koneksi ke layanan Akun VZ terputus. Silakan coba lagi.',
      handledCallback: false,
    };
  }
}

export async function initializeAuth0Session(
  config: Auth0PublicConfig
): Promise<Auth0InitResult> {
  if (typeof window === 'undefined') {
    return {
      user: SIGNED_OUT_USER,
      rawProfile: null,
      error: null,
      handledCallback: false,
    };
  }

  const query = parseAuth0CallbackParams(window.location.search);

  if (query.kind === 'error') {
    window.history.replaceState({}, '', window.location.pathname);
    return {
      user: SIGNED_OUT_USER,
      rawProfile: null,
      error: query.description
        ? `${query.error}: ${query.description}`
        : query.error,
      handledCallback: false,
    };
  }

  if (query.kind === 'callback') {
    const callbackResult = await completeVzOidcCallback(config, query.code, query.state);
    window.history.replaceState({}, '', window.location.pathname);
    return callbackResult;
  }

  const existing = readStoredSession();
  if (existing) {
    return {
      user: mapAuth0UserProfile(existing.profile),
      rawProfile: existing.profile,
      error: null,
      handledCallback: false,
    };
  }

  return {
    user: SIGNED_OUT_USER,
    rawProfile: null,
    error: null,
    handledCallback: false,
  };
}

/**
 * Checks whether the current host already has a verified server-side session cookie
 * (for smooth reload persistence without triggering cross-site iframe prompts).
 */
export async function trySilentVzSso(
  _config: Auth0PublicConfig
): Promise<{ user: AuthSessionUser; rawProfile: Auth0RawProfile | null } | null> {
  if (typeof window === 'undefined') return null;
  const existing = readStoredSession();
  if (existing) {
    return {
      user: mapAuth0UserProfile(existing.profile),
      rawProfile: existing.profile,
    };
  }
  return null;
}

export async function loginWithAuth0(
  config: Auth0PublicConfig,
  options?: { screenHint?: 'login' | 'signup'; preferPopup?: boolean }
): Promise<{
  mode: 'redirect' | 'popup';
  user?: AuthSessionUser;
  rawProfile?: Auth0RawProfile | null;
}> {
  if (typeof window === 'undefined') {
    throw new Error('Login hanya dapat dimulai dari browser.');
  }

  const state = generatePkceRandomToken(24);
  const nonce = generatePkceRandomToken(24);
  const codeVerifier = generatePkceRandomToken(48);
  const codeChallenge = await derivePkceCodeChallengeS256(codeVerifier);
  const redirectUri = resolveVzOidcRedirectUri(window.location.origin);
  const returnTo = `${window.location.pathname}${window.location.search}` || '/';

  savePkceTransaction({
    state,
    codeVerifier,
    nonce,
    redirectUri,
    returnTo,
    createdAtMs: Date.now(),
  });

  const authorizeUrl = buildVzAuthorizeUrl({
    domain: config.domain,
    clientId: config.clientId,
    redirectUri,
    state,
    nonce,
    codeChallenge,
    screenHint: options?.screenHint,
  });

  if (options?.preferPopup || isEmbeddedIframe()) {
    const popup = window.open(
      authorizeUrl,
      'vz_accounts_login',
      'width=480,height=680,menubar=no,toolbar=no,location=yes,status=no'
    );
    if (!popup) {
      window.location.assign(authorizeUrl);
      return { mode: 'redirect' };
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const cleanup = () => {
        window.removeEventListener('message', onMessage);
        window.clearInterval(pollTimer);
      };

      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        const payload = event.data as {
          type?: string;
          ok?: boolean;
          session?: StoredOidcSession;
          error?: string;
        } | null;
        if (!payload || payload.type !== 'vz_oidc_callback') return;
        settled = true;
        cleanup();
        try {
          popup.close();
        } catch {
          // ignore
        }
        if (payload.ok && payload.session) {
          writeStoredSession(payload.session);
          resolve({
            mode: 'popup',
            user: mapAuth0UserProfile(payload.session.profile),
            rawProfile: payload.session.profile,
          });
        } else {
          reject(new Error(payload.error || 'Login Akun VZ dibatalkan.'));
        }
      };

      const pollTimer = window.setInterval(() => {
        if (popup.closed && !settled) {
          settled = true;
          cleanup();
          reject(new Error('Jendela login Akun VZ ditutup sebelum selesai.'));
        }
      }, 500);

      window.addEventListener('message', onMessage);
    });
  }

  window.location.assign(authorizeUrl);
  return { mode: 'redirect' };
}

export async function logoutFromAuth0(config: Auth0PublicConfig): Promise<void> {
  const existing = readStoredSession();
  const idTokenHint = existing?.idToken ?? null;
  clearStoredSession();

  if (typeof window === 'undefined' || isEmbeddedIframe()) {
    return;
  }

  const logoutUrl = buildVzLogoutUrl({
    domain: config.domain,
    clientId: config.clientId,
    postLogoutRedirectUri: window.location.origin,
    idTokenHint,
  });

  // Redirect to Akun VZ end-session endpoint on production *.vz.gay portals
  if (window.location.hostname.toLowerCase().endsWith('.vz.gay')) {
    window.location.assign(logoutUrl);
  }
}

export async function getAuth0AccessToken(
  _config: Auth0PublicConfig
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  const session = readStoredSession();
  if (!session) return null;
  // Prefer idToken if it is a verified JWT carrying full profile claims, otherwise accessToken
  const token = session.accessToken || session.idToken || '';
  return token.trim() ? token.trim() : null;
}
