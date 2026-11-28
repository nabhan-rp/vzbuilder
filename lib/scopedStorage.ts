/**
 * Hostname-scoped browser storage (localStorage / sessionStorage) and Cookie naming helpers.
 * Ensures zero state/token collisions between sibling apps under the vz.gay ecosystem:
 *   - desk.vz.gay       -> prefix "desk_vz_gay::"       / cookie "__Host-desk_vz_gay__vz_session"
 *   - games.vz.gay      -> prefix "games_vz_gay::"      / cookie "__Host-games_vz_gay__vz_session"
 *   - builder.vz.gay    -> prefix "builder_vz_gay::"    / cookie "__Host-builder_vz_gay__vz_session"
 *   - business.vz.gay   -> prefix "business_vz_gay::"   / cookie "__Host-business_vz_gay__vz_session"
 *   - go-blog.vz.gay    -> prefix "go_blog_vz_gay::"    / cookie "__Host-go_blog_vz_gay__vz_session"
 */

export const STORAGE_KEY_THEME = 'vz_builder_theme';
export const STORAGE_KEY_EDITOR_SIDEBAR = 'vz_builder_editor_sidebar_collapsed';
export const STORAGE_KEY_LEGAL_CONSENTS = 'vz_builder_legal_consents_v1';
export const COOKIE_BASE_MEDIA_SESSION = 'vz_session';

export interface StorageLike {
  length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * Normalizes any host header, URL, or window.location.hostname into a deterministic,
 * RFC-6265-safe lowercase identifier (e.g. "builder.vz.gay:443" -> "builder_vz_gay").
 */
export function normalizeHostnameForScope(rawHost?: string | null): string {
  const firstSegment = (rawHost ?? '').split(',')[0].trim().toLowerCase();
  if (!firstSegment) return 'default_host';

  let hostOnly = firstSegment;
  if (hostOnly.includes('://')) {
    try {
      hostOnly = new URL(hostOnly).hostname.toLowerCase();
    } catch {
      hostOnly = hostOnly.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
    }
  }
  hostOnly = hostOnly.split('/')[0].split('?')[0].split('#')[0];
  // Strip IPv6 brackets or :port suffix
  if (hostOnly.startsWith('[')) {
    const closeIdx = hostOnly.indexOf(']');
    hostOnly = closeIdx > 0 ? hostOnly.slice(1, closeIdx) : hostOnly;
  } else {
    hostOnly = hostOnly.split(':')[0];
  }

  const sanitized = hostOnly
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

  return sanitized || 'default_host';
}

export function resolveRuntimeHostname(overrideHost?: string | null): string {
  if (overrideHost && overrideHost.trim()) {
    return overrideHost.trim();
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname;
  }
  return 'default_host';
}

export function getScopedStoragePrefix(rawHost?: string | null): string {
  return `${normalizeHostnameForScope(resolveRuntimeHostname(rawHost))}::`;
}

export function buildScopedStorageKey(baseKey: string, rawHost?: string | null): string {
  const cleanBase = baseKey.trim().replace(/^:+/, '');
  return `${getScopedStoragePrefix(rawHost)}${cleanBase}`;
}

/**
 * Builds an RFC-6265-safe cookie name prefixed with the current hostname scope.
 * On HTTPS production, pass `hostPrefix: true` to prepend `__Host-`, enforcing host-only
 * binding (no Domain= attribute allowed, Secure + Path=/ required).
 */
export function buildScopedCookieName(
  baseName: string = COOKIE_BASE_MEDIA_SESSION,
  rawHost?: string | null,
  options?: { hostPrefix?: boolean }
): string {
  const hostScope = normalizeHostnameForScope(resolveRuntimeHostname(rawHost));
  const cleanBase = baseName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const safeBase = cleanBase || COOKIE_BASE_MEDIA_SESSION;
  const scoped = `${hostScope}__${safeBase}`;
  return options?.hostPrefix ? `__Host-${scoped}` : scoped;
}

export function readScopedStorageItem(
  storage: StorageLike | null | undefined,
  baseKey: string,
  options?: { rawHost?: string | null; fallbackLegacyKey?: string }
): string | null {
  if (!storage) return null;
  const scopedKey = buildScopedStorageKey(baseKey, options?.rawHost);
  try {
    const scopedValue = storage.getItem(scopedKey);
    if (scopedValue !== null) {
      return scopedValue;
    }
    if (options?.fallbackLegacyKey) {
      const legacyVal = storage.getItem(options.fallbackLegacyKey);
      if (legacyVal !== null) {
        try {
          storage.setItem(scopedKey, legacyVal);
        } catch {
          // ignore quota error during lazy migration
        }
        return legacyVal;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function writeScopedStorageItem(
  storage: StorageLike | null | undefined,
  baseKey: string,
  value: string,
  rawHost?: string | null
): void {
  if (!storage) return;
  const scopedKey = buildScopedStorageKey(baseKey, rawHost);
  try {
    storage.setItem(scopedKey, value);
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function removeScopedStorageItem(
  storage: StorageLike | null | undefined,
  baseKey: string,
  options?: { rawHost?: string | null; removeLegacyKey?: string }
): void {
  if (!storage) return;
  const scopedKey = buildScopedStorageKey(baseKey, options?.rawHost);
  try {
    storage.removeItem(scopedKey);
    if (options?.removeLegacyKey) {
      storage.removeItem(options.removeLegacyKey);
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Removes all keys belonging strictly to the current hostname scope (plus optional legacy
 * unscoped keys for cleanup), while preserving explicit non-sensitive UI preference keys
 * and never touching keys belonging to sibling host prefixes.
 */
export function clearScopedStorageForHost(
  storage: StorageLike | null | undefined,
  options?: {
    rawHost?: string | null;
    preserveBaseKeys?: string[];
    legacyKeysToRemove?: string[];
    legacyPrefixesToRemove?: string[];
  }
): void {
  if (!storage) return;
  const prefix = getScopedStoragePrefix(options?.rawHost);
  const preservedFullKeys = new Set(
    (options?.preserveBaseKeys ?? []).map((base) => buildScopedStorageKey(base, options?.rawHost))
  );
  const legacyExact = new Set(options?.legacyKeysToRemove ?? []);
  const legacyPrefixes = options?.legacyPrefixesToRemove ?? [];

  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key) continue;
      if (preservedFullKeys.has(key)) continue;

      const belongsToCurrentHost = key.startsWith(prefix);
      const isLegacyExact = legacyExact.has(key);
      const isLegacyPrefix = legacyPrefixes.some((lp) => key.startsWith(lp));
      if (belongsToCurrentHost || isLegacyExact || isLegacyPrefix) {
        keysToDelete.push(key);
      }
    }
    for (const key of keysToDelete) {
      storage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

export function readScopedLocalStorage(
  baseKey: string,
  options?: { rawHost?: string | null; fallbackLegacyKey?: string }
): string | null {
  if (typeof window === 'undefined') return null;
  return readScopedStorageItem(window.localStorage, baseKey, options);
}

export function writeScopedLocalStorage(
  baseKey: string,
  value: string,
  rawHost?: string | null
): void {
  if (typeof window === 'undefined') return;
  writeScopedStorageItem(window.localStorage, baseKey, value, rawHost);
}

export function clearCurrentHostBrowserStorage(options?: {
  rawHost?: string | null;
  preserveLocalBaseKeys?: string[];
}): void {
  if (typeof window === 'undefined') return;
  clearScopedStorageForHost(window.localStorage, {
    rawHost: options?.rawHost,
    preserveBaseKeys: options?.preserveLocalBaseKeys ?? [
      STORAGE_KEY_THEME,
      STORAGE_KEY_EDITOR_SIDEBAR,
    ],
    legacyKeysToRemove: [STORAGE_KEY_LEGAL_CONSENTS],
    legacyPrefixesToRemove: ['a0.spajs.'],
  });
  if (typeof window.sessionStorage !== 'undefined') {
    clearScopedStorageForHost(window.sessionStorage, {
      rawHost: options?.rawHost,
      legacyPrefixesToRemove: ['vz_builder_', 'a0.spajs.'],
    });
  }
}
