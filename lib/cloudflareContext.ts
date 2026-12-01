const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for('__cloudflare-context__');

interface CloudflareContextLike {
  env?: Record<string, unknown>;
}

/**
 * Safely reads the active Cloudflare Workers `env` bindings (D1, KV, R2, secrets)
 * without triggering Wrangler's Miniflare `getPlatformProxy()` during local Node.js
 * `next dev` / `next start` sessions.
 *
 * - In production Cloudflare Workers (`@opennextjs/cloudflare`), `runWithCloudflareRequestContext`
 *   populates `globalThis[Symbol.for('__cloudflare-context__')]` via AsyncLocalStorage on every request.
 * - In plain Node.js dev/preview (outside Workers), returns `undefined` cleanly so local storage
 *   fallbacks run without spawning a dummy Miniflare proxy worker that lacks Durable Object exports.
 */
export async function getActiveCloudflareEnv(): Promise<Record<string, unknown> | undefined> {
  const globalScope = globalThis as unknown as Record<symbol, CloudflareContextLike | undefined>;
  const existingCtx = globalScope[CLOUDFLARE_CONTEXT_SYMBOL];
  if (existingCtx && typeof existingCtx === 'object' && existingCtx.env) {
    return existingCtx.env;
  }

  const isCloudflareWorkersRuntime =
    typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers';

  if (!isCloudflareWorkersRuntime) {
    return undefined;
  }

  try {
    const cf = await import('@opennextjs/cloudflare');
    if (typeof cf.getCloudflareContext === 'function') {
      const ctx = cf.getCloudflareContext({ async: false }) as unknown as
        | CloudflareContextLike
        | undefined;
      return ctx?.env;
    }
  } catch {
    // Running outside an active OpenNext Cloudflare request context
  }

  return undefined;
}
