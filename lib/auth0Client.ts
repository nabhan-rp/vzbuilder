'use client';

import { createAuth0Client, type Auth0Client } from '@auth0/auth0-spa-js';
import {
  mapAuth0UserProfile,
  parseAuth0CallbackParams,
  type Auth0PublicConfig,
  type Auth0RawProfile,
} from './auth0Helpers';
import type { AuthSessionUser } from './types';

let cachedClientPromise: Promise<Auth0Client> | null = null;
let cachedConfigKey = '';

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export async function getAuth0Client(config: Auth0PublicConfig): Promise<Auth0Client> {
  if (typeof window === 'undefined') {
    throw new Error('Auth0 SPA SDK can only be initialized in the browser.');
  }

  const key = `${config.domain}|${config.clientId}|${window.location.origin}`;
  if (!cachedClientPromise || cachedConfigKey !== key) {
    cachedConfigKey = key;
    cachedClientPromise = createAuth0Client({
      domain: config.domain,
      clientId: config.clientId,
      cacheLocation: 'memory',
      authorizationParams: {
        redirect_uri: window.location.origin,
      },
    });
  }

  return cachedClientPromise;
}

export interface Auth0InitResult {
  user: AuthSessionUser;
  rawProfile: Auth0RawProfile | null;
  error: string | null;
  handledCallback: boolean;
}

const SIGNED_OUT_USER: AuthSessionUser = {
  isAuthenticated: false,
  email: '',
  name: '',
  sub: '',
  provider: 'auth0_galbay',
};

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

  try {
    const client = await getAuth0Client(config);
    let handledCallback = false;

    if (query.kind === 'callback') {
      await client.handleRedirectCallback();
      window.history.replaceState({}, '', window.location.pathname);
      handledCallback = true;
    }

    const authenticated = await client.isAuthenticated();

    if (authenticated) {
      const profile = (await client.getUser()) as Auth0RawProfile | undefined;
      return {
        user: mapAuth0UserProfile(profile),
        rawProfile: profile ?? null,
        error: null,
        handledCallback,
      };
    }

    return {
      user: SIGNED_OUT_USER,
      rawProfile: null,
      error: null,
      handledCallback,
    };
  } catch (err) {
    if (query.kind === 'callback') {
      window.history.replaceState({}, '', window.location.pathname);
    }
    const message =
      err instanceof Error ? err.message : 'Gagal menginisialisasi sesi Auth0 SSO.';
    return {
      user: SIGNED_OUT_USER,
      rawProfile: null,
      error: message,
      handledCallback: false,
    };
  }
}

export async function trySilentVzSso(
  config: Auth0PublicConfig
): Promise<{ user: AuthSessionUser; rawProfile: Auth0RawProfile | null } | null> {
  if (typeof window === 'undefined' || isEmbeddedIframe()) return null;
  if (!window.location.hostname.toLowerCase().endsWith('.vz.gay')) return null;

  try {
    const client = await getAuth0Client(config);
    await client.getTokenSilently({
      timeoutInSeconds: 4,
      authorizationParams: {
        redirect_uri: window.location.origin,
      },
    });
    if (await client.isAuthenticated()) {
      const profile = (await client.getUser()) as Auth0RawProfile | undefined;
      return {
        user: mapAuth0UserProfile(profile),
        rawProfile: profile ?? null,
      };
    }
  } catch {
    // Expected when the user has not signed in or Allowed Web Origins is not yet configured.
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
  const client = await getAuth0Client(config);
  const authorizationParams: {
    redirect_uri: string;
    screen_hint?: 'signup';
  } = {
    redirect_uri: window.location.origin,
  };

  if (options?.screenHint === 'signup') {
    authorizationParams.screen_hint = 'signup';
  }

  // Inside embedded preview iframes (e.g. AI Studio preview), Auth0 Universal Login
  // cannot render inside an iframe due to frame-ancestors protection, so use official
  // Auth0 SDK loginWithPopup() which opens Auth0 directly via web_message.
  if (options?.preferPopup || isEmbeddedIframe()) {
    await client.loginWithPopup({ authorizationParams });
    const profile = (await client.getUser()) as Auth0RawProfile | undefined;
    return {
      mode: 'popup',
      user: mapAuth0UserProfile(profile),
      rawProfile: profile ?? null,
    };
  }

  await client.loginWithRedirect({ authorizationParams });
  return { mode: 'redirect' };
}

export async function logoutFromAuth0(config: Auth0PublicConfig): Promise<void> {
  const client = await getAuth0Client(config);
  cachedClientPromise = null;
  cachedConfigKey = '';
  if (isEmbeddedIframe()) {
    await client.logout({ openUrl: false });
    return;
  }
  await client.logout({
    logoutParams: {
      returnTo: window.location.origin,
    },
  });
}

export async function getAuth0AccessToken(
  config: Auth0PublicConfig
): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const client = await getAuth0Client(config);
    const authenticated = await client.isAuthenticated();
    if (!authenticated) return null;
    const token = await client.getTokenSilently({
      timeoutInSeconds: 5,
      authorizationParams: {
        redirect_uri: window.location.origin,
      },
    });
    return typeof token === 'string' && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}
