import { CLOUDFLARE_DOH_ENDPOINT } from './customDomains';
import {
  checkReservedSubdomainGuard,
  getAllowedDomainsForService,
  sanitizeSlug,
  shouldSuppressSubdomainSuggestions,
  WILDCARD_DOMAINS,
  type ReservedGuardResult,
} from './domainRules';
import type {
  BuilderAccountMode,
  ServiceType,
  SubdomainAvailabilityResult,
  SubdomainDnsProbeSummary,
  SubdomainHttpProbeSummary,
  WildcardRootDomain,
} from './types';

const STRICT_SUBDOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{1,46}[a-z0-9])$/;
const DEFAULT_PROBE_TIMEOUT_MS = 4500;
const BASELINE_CACHE_TTL_MS = 60_000;
const MAX_BODY_READ_BYTES = 32_768;
const RETRY_BACKOFF_MS = 250;

interface DohAnswer {
  data?: string;
}

interface DohJson {
  Status?: number;
  Answer?: DohAnswer[];
}

export interface RawDnsProbe {
  ok: boolean;
  timedOut: boolean;
  aRecords: string[];
  aaaaRecords: string[];
  cnameRecords: string[];
  hasRecords: boolean;
  retried?: boolean;
  latencyMs: number;
}

export interface RawHttpProbe {
  ok: boolean;
  timedOut: boolean;
  statusCode: number | null;
  hasContent: boolean;
  bodyBytes: number;
  titlePreview: string | null;
  redirectLocation: string | null;
  serverHeader: string | null;
  vzTenantStatus?: 'unclaimed' | 'active' | 'claimed-draft' | 'claimed-recycled' | null;
  isVzUnclaimedPage?: boolean;
  retried?: boolean;
  fingerprint: string;
  latencyMs: number;
}

export interface WildcardBaselineSnapshot {
  rootDomain: WildcardRootDomain;
  probeHostname: string;
  dns: RawDnsProbe;
  http: RawHttpProbe;
  hasWildcardDns: boolean;
  capturedAt: number;
}

declare global {
  var __vzWildcardBaselineCache:
    | Map<WildcardRootDomain, WildcardBaselineSnapshot>
    | undefined;
}

function getBaselineCache(): Map<WildcardRootDomain, WildcardBaselineSnapshot> {
  if (!globalThis.__vzWildcardBaselineCache) {
    globalThis.__vzWildcardBaselineCache = new Map();
  }
  return globalThis.__vzWildcardBaselineCache;
}

export function clearWildcardBaselineCache(): void {
  getBaselineCache().clear();
}

export function isAllowedWildcardRootDomain(
  value: string
): value is WildcardRootDomain {
  return (WILDCARD_DOMAINS as readonly string[]).includes(value);
}

function isStrictWildcardHostname(
  slug: string,
  rootDomain: WildcardRootDomain
): boolean {
  return (
    isAllowedWildcardRootDomain(rootDomain) &&
    STRICT_SUBDOMAIN_LABEL_REGEX.test(slug)
  );
}

function normalizeRecords(records: string[]): string[] {
  return Array.from(
    new Set(
      records
        .map((r) => r.trim().toLowerCase().replace(/\.+$/, ''))
        .filter(Boolean)
    )
  ).sort();
}

function setsEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientGatewayStatus(status: number): boolean {
  return (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    (status >= 520 && status <= 524)
  );
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function querySingleDohType(
  hostname: string,
  type: 'A' | 'AAAA' | 'CNAME',
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<{ ok: boolean; timedOut: boolean; records: string[] }> {
  try {
    const url = `${CLOUDFLARE_DOH_ENDPOINT}?name=${encodeURIComponent(hostname)}&type=${type}`;
    const res = await fetchWithTimeout(
      url,
      {
        method: 'GET',
        headers: { Accept: 'application/dns-json' },
      },
      timeoutMs,
      fetchImpl
    );
    if (!res.ok) {
      return { ok: false, timedOut: false, records: [] };
    }
    const json = (await res.json()) as DohJson;
    const answers = Array.isArray(json.Answer) ? json.Answer : [];
    const records = normalizeRecords(
      answers.map((ans) => String(ans.data ?? '').replace(/^"|"$/g, ''))
    );
    return { ok: true, timedOut: false, records };
  } catch (err) {
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || /abort|timeout/i.test(err.message));
    return { ok: false, timedOut: isAbort, records: [] };
  }
}

async function runSingleDnsAttempt(
  hostname: string,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<RawDnsProbe> {
  const started = Date.now();
  const [aRes, aaaaRes, cnameRes] = await Promise.all([
    querySingleDohType(hostname, 'A', timeoutMs, fetchImpl),
    querySingleDohType(hostname, 'AAAA', timeoutMs, fetchImpl),
    querySingleDohType(hostname, 'CNAME', timeoutMs, fetchImpl),
  ]);
  const latencyMs = Math.max(1, Date.now() - started);
  const ok = aRes.ok || aaaaRes.ok || cnameRes.ok;
  const timedOut = !ok && (aRes.timedOut || aaaaRes.timedOut || cnameRes.timedOut);
  const hasRecords =
    aRes.records.length > 0 ||
    aaaaRes.records.length > 0 ||
    cnameRes.records.length > 0;

  return {
    ok,
    timedOut,
    aRecords: aRes.records,
    aaaaRecords: aaaaRes.records,
    cnameRecords: cnameRes.records,
    hasRecords,
    retried: false,
    latencyMs,
  };
}

export async function querySubdomainDns(
  slug: string,
  rootDomain: WildcardRootDomain,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = DEFAULT_PROBE_TIMEOUT_MS
): Promise<RawDnsProbe> {
  if (!isStrictWildcardHostname(slug, rootDomain)) {
    return {
      ok: false,
      timedOut: false,
      aRecords: [],
      aaaaRecords: [],
      cnameRecords: [],
      hasRecords: false,
      retried: false,
      latencyMs: 0,
    };
  }
  const hostname = `${slug}.${rootDomain}`;
  const first = await runSingleDnsAttempt(hostname, timeoutMs, fetchImpl);
  if (first.ok) {
    return first;
  }

  // Automatic 1x retry on DNS timeout / transient network failure
  await sleep(timeoutMs < 200 ? 0 : RETRY_BACKOFF_MS);
  const second = await runSingleDnsAttempt(hostname, timeoutMs, fetchImpl);
  return {
    ...second,
    retried: true,
    latencyMs: first.latencyMs + second.latencyMs,
  };
}

/**
 * Strips dynamic `<script>`, `<style>`, and HTML comments so Next.js RSC chunks,
 * nonces, or chunk hashes never cause false mismatches between baseline and target.
 */
function stripDynamicHtmlNoise(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ');
}

function normalizeTextForFingerprint(
  html: string,
  hostname: string,
  slug: string
): string {
  return stripDynamicHtmlNoise(html)
    .toLowerCase()
    .replaceAll(hostname.toLowerCase(), '<host>')
    .replaceAll(slug.toLowerCase(), '<slug>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

function extractTitlePreview(html: string): string | null {
  const match = html.match(/<title[^>]*>([^<]{1,160})<\/title>/i);
  if (!match?.[1]) return null;
  return match[1].replace(/\s+/g, ' ').trim();
}

export function detectVzClaimedPrivateResponse(params: {
  vzTenantStatusHeader: string | null;
  rawHtml: string;
}): 'claimed-draft' | 'claimed-recycled' | null {
  const normalizedHeader = params.vzTenantStatusHeader?.trim().toLowerCase() ?? '';
  if (normalizedHeader === 'claimed-draft') return 'claimed-draft';
  if (normalizedHeader === 'claimed-recycled') return 'claimed-recycled';

  const lowerHtml = params.rawHtml.toLowerCase();
  if (
    /<meta[^>]+name=["']vz-tenant-status["'][^>]+content=["']claimed-draft["']/i.test(
      params.rawHtml
    ) ||
    /<meta[^>]+content=["']claimed-draft["'][^>]+name=["']vz-tenant-status["']/i.test(
      params.rawHtml
    ) ||
    lowerHtml.includes('data-vz-tenant-status="claimed-draft"') ||
    lowerHtml.includes("data-vz-tenant-status='claimed-draft'") ||
    lowerHtml.includes('"vz-tenant-status","content":"claimed-draft"')
  ) {
    return 'claimed-draft';
  }
  if (
    /<meta[^>]+name=["']vz-tenant-status["'][^>]+content=["']claimed-recycled["']/i.test(
      params.rawHtml
    ) ||
    /<meta[^>]+content=["']claimed-recycled["'][^>]+name=["']vz-tenant-status["']/i.test(
      params.rawHtml
    ) ||
    lowerHtml.includes('data-vz-tenant-status="claimed-recycled"') ||
    lowerHtml.includes("data-vz-tenant-status='claimed-recycled'") ||
    lowerHtml.includes('"vz-tenant-status","content":"claimed-recycled"')
  ) {
    return 'claimed-recycled';
  }
  return null;
}

export function detectVzUnclaimedResponse(params: {
  statusCode: number;
  vzTenantStatusHeader: string | null;
  openNextHeader: string | null;
  titlePreview: string | null;
  rawHtml: string;
}): boolean {
  if (detectVzClaimedPrivateResponse(params) !== null) {
    return false;
  }
  const normalizedHeader = params.vzTenantStatusHeader?.trim().toLowerCase() ?? '';
  if (normalizedHeader === 'unclaimed') {
    return true;
  }
  if (normalizedHeader === 'active') {
    return false;
  }

  const lowerHtml = params.rawHtml.toLowerCase();
  const lowerTitle = (params.titlePreview ?? '').toLowerCase();

  // Explicit meta or DOM attribute marker emitted by VZ Builder 404 / unclaimed pages
  if (
    /<meta[^>]+name=["']vz-tenant-status["'][^>]+content=["']unclaimed["']/i.test(
      params.rawHtml
    ) ||
    /<meta[^>]+content=["']unclaimed["'][^>]+name=["']vz-tenant-status["']/i.test(
      params.rawHtml
    ) ||
    lowerHtml.includes('data-vz-tenant-status="unclaimed"') ||
    lowerHtml.includes("data-vz-tenant-status='unclaimed'") ||
    lowerHtml.includes('"vz-tenant-status","content":"unclaimed"')
  ) {
    return true;
  }

  // Deterministic VZ Builder unclaimed screen copy (works for both HTTP 404 and legacy HTTP 200 streaming HTML)
  const hasUnclaimedHeading = lowerHtml.includes('subdomain belum terdaftar');
  const hasUnclaimedCta =
    lowerHtml.includes('subdomain ini tersedia untuk diklaim melalui vz builder') ||
    lowerHtml.includes('kembali ke vz builder') ||
    lowerHtml.includes('builder.vz.gay');
  if (hasUnclaimedHeading && hasUnclaimedCta) {
    return true;
  }

  const hasUnclaimedTitle =
    lowerTitle.includes('subdomain tidak ditemukan') &&
    (lowerTitle.includes('vz builder') ||
      Boolean(params.openNextHeader) ||
      lowerHtml.includes('builder.vz.gay'));
  if (hasUnclaimedTitle) {
    return true;
  }

  // HTTP 404 served directly by VZ Builder OpenNext with no active tenant
  if (
    params.statusCode === 404 &&
    (Boolean(params.openNextHeader) || lowerHtml.includes('builder.vz.gay'))
  ) {
    return true;
  }

  return false;
}

async function readBoundedText(res: Response): Promise<{ text: string; bytes: number }> {
  try {
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (total < MAX_BODY_READ_BYTES) {
        const { done, value } = await reader.read();
        if (done || !value) break;
        const remaining = MAX_BODY_READ_BYTES - total;
        const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value;
        chunks.push(slice);
        total += slice.byteLength;
        if (total >= MAX_BODY_READ_BYTES) {
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          break;
        }
      }
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const text = new TextDecoder().decode(merged);
      return { text, bytes: total };
    }
    const rawText = await res.text();
    const capped = rawText.slice(0, MAX_BODY_READ_BYTES);
    return { text: capped, bytes: new TextEncoder().encode(capped).byteLength };
  } catch {
    return { text: '', bytes: 0 };
  }
}

function normalizeRedirectLocation(
  location: string | null,
  hostname: string,
  slug: string
): string | null {
  if (!location) return null;
  return location
    .trim()
    .toLowerCase()
    .replaceAll(hostname.toLowerCase(), '<host>')
    .replaceAll(slug.toLowerCase(), '<slug>')
    .slice(0, 200);
}

async function runSingleHttpAttempt(
  slug: string,
  rootDomain: WildcardRootDomain,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<RawHttpProbe> {
  const hostname = `${slug}.${rootDomain}`;
  const targetUrl = `https://${hostname}/`;
  const started = Date.now();

  try {
    // Single-pass bounded GET (up to 32 KB) with manual redirect handling so we avoid
    // 2x sequential HEAD+GET latency and always capture full Next.js <title> + unclaimed markers.
    const getRes = await fetchWithTimeout(
      targetUrl,
      {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'VZ-Builder-Subdomain-Checker/2.0',
          Accept: 'text/html,application/json;q=0.9,*/*;q=0.5',
          'Cache-Control': 'no-cache',
        },
      },
      timeoutMs,
      fetchImpl
    );

    const statusCode = getRes.status;
    const serverHeader = getRes.headers.get('server')?.slice(0, 64) ?? null;
    const rawLocation = getRes.headers.get('location')?.slice(0, 200) ?? null;
    const rawVzStatus = getRes.headers.get('x-vz-tenant-status')?.trim().toLowerCase() ?? null;
    const vzTenantStatus: 'unclaimed' | 'active' | 'claimed-draft' | 'claimed-recycled' | null =
      rawVzStatus === 'unclaimed'
        ? 'unclaimed'
        : rawVzStatus === 'active'
          ? 'active'
          : rawVzStatus === 'claimed-draft'
            ? 'claimed-draft'
            : rawVzStatus === 'claimed-recycled'
              ? 'claimed-recycled'
              : null;
    const openNextHeader = getRes.headers.get('x-opennext');

    // Treat transient 502/503/504/520-524 gateway responses as retryable failures
    if (isTransientGatewayStatus(statusCode)) {
      const latencyMs = Math.max(1, Date.now() - started);
      return {
        ok: false,
        timedOut: statusCode === 504 || statusCode === 522 || statusCode === 524,
        statusCode,
        hasContent: false,
        bodyBytes: 0,
        titlePreview: null,
        redirectLocation: rawLocation,
        serverHeader,
        vzTenantStatus,
        isVzUnclaimedPage: false,
        retried: false,
        fingerprint: '',
        latencyMs,
      };
    }

    // For 3xx redirects, don't read body unnecessarily
    if (statusCode >= 300 && statusCode < 400) {
      const latencyMs = Math.max(1, Date.now() - started);
      const normLoc = normalizeRedirectLocation(rawLocation, hostname, slug);
      return {
        ok: true,
        timedOut: false,
        statusCode,
        hasContent: false,
        bodyBytes: 0,
        titlePreview: null,
        redirectLocation: rawLocation,
        serverHeader,
        vzTenantStatus,
        isVzUnclaimedPage: false,
        retried: false,
        fingerprint: `${statusCode}|loc:${normLoc ?? ''}`,
        latencyMs,
      };
    }

    // Fast path: explicit X-VZ-Tenant-Status: claimed-draft / claimed-recycled prevents draft takeover
    if (vzTenantStatus === 'claimed-draft' || vzTenantStatus === 'claimed-recycled') {
      const latencyMs = Math.max(1, Date.now() - started);
      return {
        ok: true,
        timedOut: false,
        statusCode,
        hasContent: true,
        bodyBytes: 0,
        titlePreview: null,
        redirectLocation: rawLocation,
        serverHeader,
        vzTenantStatus,
        isVzUnclaimedPage: false,
        retried: false,
        fingerprint: `vz-${vzTenantStatus}|${statusCode}`,
        latencyMs,
      };
    }

    // Fast path: explicit X-VZ-Tenant-Status: unclaimed header on 404/200 avoids full body dependency
    if (vzTenantStatus === 'unclaimed') {
      const latencyMs = Math.max(1, Date.now() - started);
      return {
        ok: true,
        timedOut: false,
        statusCode,
        hasContent: true,
        bodyBytes: 0,
        titlePreview: null,
        redirectLocation: rawLocation,
        serverHeader,
        vzTenantStatus: 'unclaimed',
        isVzUnclaimedPage: true,
        retried: false,
        fingerprint: `vz-unclaimed|${statusCode}`,
        latencyMs,
      };
    }

    const { text, bytes } = await readBoundedText(getRes);
    const trimmed = text.trim();
    const titlePreview = extractTitlePreview(trimmed);
    const claimedPrivateStatus = detectVzClaimedPrivateResponse({
      vzTenantStatusHeader: rawVzStatus,
      rawHtml: trimmed,
    });
    const isVzUnclaimedPage =
      claimedPrivateStatus === null &&
      detectVzUnclaimedResponse({
        statusCode,
        vzTenantStatusHeader: rawVzStatus,
        openNextHeader,
        titlePreview,
        rawHtml: trimmed,
      });
    const normalizedSnippet = normalizeTextForFingerprint(trimmed, hostname, slug);
    const normTitle = (titlePreview ?? '')
      .toLowerCase()
      .replaceAll(hostname.toLowerCase(), '<host>')
      .replaceAll(slug.toLowerCase(), '<slug>')
      .trim();
    const normLoc = normalizeRedirectLocation(rawLocation, hostname, slug);
    const latencyMs = Math.max(1, Date.now() - started);

    return {
      ok: true,
      timedOut: false,
      statusCode,
      hasContent: bytes > 0 && trimmed.length > 0,
      bodyBytes: bytes,
      titlePreview,
      redirectLocation: rawLocation,
      serverHeader,
      vzTenantStatus: claimedPrivateStatus ?? (isVzUnclaimedPage ? 'unclaimed' : vzTenantStatus),
      isVzUnclaimedPage,
      retried: false,
      fingerprint: claimedPrivateStatus
        ? `vz-${claimedPrivateStatus}|${statusCode}`
        : isVzUnclaimedPage
          ? `vz-unclaimed|${statusCode}`
          : `${statusCode}|loc:${normLoc ?? ''}|title:${normTitle}|body:${normalizedSnippet.slice(0, 140)}`,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    const isAbort =
      err instanceof Error &&
      (err.name === 'AbortError' || /abort|timeout/i.test(err.message));
    return {
      ok: false,
      timedOut: isAbort,
      statusCode: null,
      hasContent: false,
      bodyBytes: 0,
      titlePreview: null,
      redirectLocation: null,
      serverHeader: null,
      vzTenantStatus: null,
      isVzUnclaimedPage: false,
      retried: false,
      fingerprint: '',
      latencyMs,
    };
  }
}

export async function probeSubdomainHttp(
  slug: string,
  rootDomain: WildcardRootDomain,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = DEFAULT_PROBE_TIMEOUT_MS
): Promise<RawHttpProbe> {
  if (!isStrictWildcardHostname(slug, rootDomain)) {
    return {
      ok: false,
      timedOut: false,
      statusCode: null,
      hasContent: false,
      bodyBytes: 0,
      titlePreview: null,
      redirectLocation: null,
      serverHeader: null,
      vzTenantStatus: null,
      isVzUnclaimedPage: false,
      retried: false,
      fingerprint: '',
      latencyMs: 0,
    };
  }

  const first = await runSingleHttpAttempt(slug, rootDomain, fetchImpl, timeoutMs);
  if (first.ok) {
    return first;
  }

  // Automatic 1x retry on timeout, cold-start transient gateway status, or network error
  await sleep(timeoutMs < 200 ? 0 : RETRY_BACKOFF_MS);
  const second = await runSingleHttpAttempt(slug, rootDomain, fetchImpl, timeoutMs);
  return {
    ...second,
    retried: true,
    latencyMs: first.latencyMs + second.latencyMs,
  };
}

export async function getWildcardBaseline(
  rootDomain: WildcardRootDomain,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = DEFAULT_PROBE_TIMEOUT_MS,
  bypassCache: boolean = false
): Promise<WildcardBaselineSnapshot> {
  const cache = getBaselineCache();
  const cached = cache.get(rootDomain);
  if (
    !bypassCache &&
    cached &&
    cached.dns.ok &&
    cached.http.ok &&
    Date.now() - cached.capturedAt < BASELINE_CACHE_TTL_MS
  ) {
    return cached;
  }

  // Deterministic unlikely probe label that passes strict RFC label validation
  const probeSlug = 'vz-wildprobe-9x7k4m2q';
  const [dns, http] = await Promise.all([
    querySubdomainDns(probeSlug, rootDomain, fetchImpl, timeoutMs),
    probeSubdomainHttp(probeSlug, rootDomain, fetchImpl, timeoutMs),
  ]);

  const snapshot: WildcardBaselineSnapshot = {
    rootDomain,
    probeHostname: `${probeSlug}.${rootDomain}`,
    dns,
    http,
    hasWildcardDns: dns.hasRecords,
    capturedAt: Date.now(),
  };

  // Never poison the baseline cache with failed or timed-out probes
  if (!bypassCache && dns.ok && http.ok) {
    cache.set(rootDomain, snapshot);
  }
  return snapshot;
}

export function buildSubdomainSuggestions(
  rawSlug: string,
  rootDomain: WildcardRootDomain,
  existingHostnames: string[] = [],
  guardContext?: ReservedGuardResult | string
): string[] {
  const effectiveRuleId =
    typeof guardContext === 'string'
      ? guardContext
      : guardContext !== undefined
        ? guardContext.reserved
          ? guardContext.ruleId
          : undefined
        : checkReservedSubdomainGuard(rawSlug, rootDomain).ruleId;

  if (shouldSuppressSubdomainSuggestions(effectiveRuleId)) {
    return [];
  }

  const base = sanitizeSlug(rawSlug) || 'situs';
  const strippedBase =
    base
      .replace(/^(vz|xn|admin|auth|sso|internal|system|cpanel|webmail)-+/g, '')
      .replace(/-+(admin|auth|sso|internal|system|api|mail|webmail|status|health|cpanel)$/g, '') ||
    'situs';
  const safeBase = checkReservedSubdomainGuard(strippedBase, rootDomain).reserved
    ? 'situs'
    : strippedBase;
  const existingSet = new Set(existingHostnames.map((h) => h.toLowerCase()));
  const candidates = [
    `${safeBase}-id`,
    `${safeBase}-web`,
    `${safeBase}-hub`,
    `${safeBase}-2026`,
    `my-${safeBase}`,
    `ruang-${safeBase}`,
    `${safeBase}-app`,
    'situs-karya',
    'ruang-digital',
    'halaman-utama',
  ];

  const results: string[] = [];
  for (const rawCandidate of candidates) {
    const candidate = sanitizeSlug(rawCandidate);
    if (!candidate || candidate.length < 3) continue;
    if (checkReservedSubdomainGuard(candidate, rootDomain).reserved) continue;
    const host = `${candidate}.${rootDomain}`;
    if (existingSet.has(host)) continue;
    if (!results.includes(candidate)) {
      results.push(candidate);
    }
    if (results.length >= 3) break;
  }
  return results;
}

function isSameDnsRecordSet(target: RawDnsProbe, baseline: RawDnsProbe): boolean {
  if (!target.hasRecords || !baseline.hasRecords) return false;
  return (
    setsEqual(target.aRecords, baseline.aRecords) &&
    setsEqual(target.aaaaRecords, baseline.aaaaRecords) &&
    setsEqual(target.cnameRecords, baseline.cnameRecords)
  );
}

/**
 * Pure deterministic anti-flapping decision engine combining:
 * 1. Dedicated DNS detection vs validated wildcard baseline
 * 2. Explicit VZ Builder unclaimed recognition (HTTP 404 + X-VZ-Tenant-Status: unclaimed, plus legacy 200 unclaimed HTML)
 * 3. External live HTTP 2xx / 3xx site detection
 * 4. Fail-closed timeout handling after automatic 1x retry (canProceed = false -> mandatory re-check)
 */
export function evaluateSubdomainSignals(params: {
  slug: string;
  rootDomain: WildcardRootDomain;
  dns: RawDnsProbe;
  http: RawHttpProbe;
  baseline: WildcardBaselineSnapshot | null;
  existingHostnames?: string[];
  checkedAt?: string;
}): SubdomainAvailabilityResult {
  const normalizedSlug = sanitizeSlug(params.slug);
  const hostname = `${normalizedSlug}.${params.rootDomain}`;
  const checkedAt = params.checkedAt ?? new Date().toISOString();
  const baseline = params.baseline;
  const wildcardDetected = Boolean(baseline?.hasWildcardDns);

  const dnsMatchesWildcard = Boolean(
    baseline && baseline.hasWildcardDns && isSameDnsRecordSet(params.dns, baseline.dns)
  );
  const isVzUnclaimed = Boolean(params.http.ok && params.http.isVzUnclaimedPage);
  const httpMatchesWildcard = Boolean(
    isVzUnclaimed ||
      (baseline &&
        baseline.http.ok &&
        params.http.ok &&
        params.http.fingerprint.length > 0 &&
        params.http.fingerprint === baseline.http.fingerprint)
  );

  const dnsSummary: SubdomainDnsProbeSummary = {
    checked: true,
    ok: params.dns.ok,
    timedOut: params.dns.timedOut,
    hasRecords: params.dns.hasRecords,
    aRecords: params.dns.aRecords,
    aaaaRecords: params.dns.aaaaRecords,
    cnameRecords: params.dns.cnameRecords,
    matchesWildcardBaseline: dnsMatchesWildcard,
    retried: Boolean(params.dns.retried),
    latencyMs: params.dns.latencyMs,
  };

  const httpSummary: SubdomainHttpProbeSummary = {
    checked: true,
    ok: params.http.ok,
    timedOut: params.http.timedOut,
    statusCode: params.http.statusCode,
    hasContent: params.http.hasContent,
    bodyBytes: params.http.bodyBytes,
    titlePreview: params.http.titlePreview,
    redirectLocation: params.http.redirectLocation,
    serverHeader: params.http.serverHeader,
    vzTenantStatus: params.http.vzTenantStatus ?? (isVzUnclaimed ? 'unclaimed' : null),
    isVzUnclaimedPage: isVzUnclaimed,
    retried: Boolean(params.http.retried),
    matchesWildcardBaseline: httpMatchesWildcard,
    latencyMs: params.http.latencyMs,
  };

  const suggestions = buildSubdomainSuggestions(
    normalizedSlug,
    params.rootDomain,
    params.existingHostnames
  );

  // 1. Dedicated DNS record (CNAME / A / AAAA) distinct from wildcard baseline -> TAKEN
  //    Evaluated BEFORE HTTP unclaimed checks so a dedicated external DNS record cannot be bypassed.
  if (params.dns.ok && params.dns.hasRecords && !dnsMatchesWildcard) {
    const primaryRecord =
      params.dns.cnameRecords[0] ?? params.dns.aRecords[0] ?? params.dns.aaaaRecords[0] ?? 'DNS';
    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'taken',
      canProceed: false,
      reasonCode: 'TAKEN_LIVE_DNS',
      message: `Subdomain "${hostname}" sudah memiliki record DNS aktif tersendiri (${primaryRecord}).`,
      internalTaken: false,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions,
      checkedAt,
    };
  }

  // 1b. Explicit VZ Builder Claimed Private Draft or Recycle Bin hold -> TAKEN (anti-takeover lock)
  if (
    params.http.ok &&
    (params.http.vzTenantStatus === 'claimed-draft' ||
      params.http.vzTenantStatus === 'claimed-recycled')
  ) {
    const isRecycled = params.http.vzTenantStatus === 'claimed-recycled';
    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'taken',
      canProceed: false,
      reasonCode: isRecycled ? 'HELD_IN_RECYCLE_BIN' : 'TAKEN_INTERNAL_STORE',
      message: isRecycled
        ? `Subdomain "${hostname}" sedang ditahan di Recycle Bin (masa pemulihan 14 hari) dan tidak dapat diklaim ulang.`
        : `Subdomain "${hostname}" sudah diklaim oleh pemiliknya (Mode Draf Privat) — tidak dapat diambil ulang.`,
      internalTaken: true,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions,
      checkedAt,
    };
  }

  // 2. Explicit VZ Builder Unclaimed response (HTTP 404 + X-VZ-Tenant-Status: unclaimed, or VZ unclaimed HTML)
  //    Only succeeds when DNS also resolved cleanly (no DNS timeout).
  if (isVzUnclaimed) {
    if (!params.dns.ok) {
      return {
        hostname,
        normalizedSlug,
        rootDomain: params.rootDomain,
        status: 'warning',
        canProceed: false,
        reasonCode: 'PROBE_TIMEOUT_WARNING',
        message: `Verifikasi DNS ke "${hostname}" belum tuntas meski sudah dicoba ulang otomatis 1×. Klik Cek Ulang sebelum melanjutkan.`,
        internalTaken: false,
        wildcardDetected,
        dns: dnsSummary,
        http: httpSummary,
        suggestions: [],
        checkedAt,
      };
    }

    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'available',
      canProceed: true,
      reasonCode: 'AVAILABLE',
      message:
        params.http.statusCode === 404
          ? `Subdomain "${hostname}" tersedia (terverifikasi HTTP 404 unclaimed oleh VZ Builder).`
          : `Subdomain "${hostname}" tersedia (terverifikasi halaman belum terdaftar VZ Builder).`,
      internalTaken: false,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions: [],
      checkedAt,
    };
  }

  // 3. Live HTTP 2xx with real non-VZ-Unclaimed content
  const httpIs2xx =
    params.http.ok &&
    params.http.statusCode !== null &&
    params.http.statusCode >= 200 &&
    params.http.statusCode < 300;
  if (httpIs2xx && params.http.hasContent && !httpMatchesWildcard) {
    // Anti-flapping guard: if DNS matches wildcard but the baseline HTTP probe failed/timed out,
    // never falsely mark as TAKEN_LIVE_HTTP — ask the user to re-check instead!
    if (wildcardDetected && (!baseline || !baseline.http.ok)) {
      return {
        hostname,
        normalizedSlug,
        rootDomain: params.rootDomain,
        status: 'warning',
        canProceed: false,
        reasonCode: 'PROBE_TIMEOUT_WARNING',
        message: `Baseline wildcard untuk *.${params.rootDomain} mengalami timeout setelah 1× retry otomatis sehingga status HTTP belum dapat dipastikan. Klik Cek Ulang sebelum melanjutkan.`,
        internalTaken: false,
        wildcardDetected,
        dns: dnsSummary,
        http: httpSummary,
        suggestions: [],
        checkedAt,
      };
    }

    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'taken',
      canProceed: false,
      reasonCode: 'TAKEN_LIVE_HTTP',
      message: `Subdomain "${hostname}" sudah aktif digunakan layanan eksternal (HTTP ${params.http.statusCode}, ${params.http.bodyBytes} B).`,
      internalTaken: false,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions,
      checkedAt,
    };
  }

  // 4. Live HTTP 3xx redirect pointing to a distinct destination vs wildcard baseline -> TAKEN
  const httpIs3xx =
    params.http.ok &&
    params.http.statusCode !== null &&
    params.http.statusCode >= 300 &&
    params.http.statusCode < 400;
  if (httpIs3xx && params.http.redirectLocation && !httpMatchesWildcard) {
    if (wildcardDetected && (!baseline || !baseline.http.ok)) {
      return {
        hostname,
        normalizedSlug,
        rootDomain: params.rootDomain,
        status: 'warning',
        canProceed: false,
        reasonCode: 'PROBE_TIMEOUT_WARNING',
        message: `Baseline wildcard untuk *.${params.rootDomain} mengalami timeout setelah 1× retry otomatis. Klik Cek Ulang sebelum melanjutkan.`,
        internalTaken: false,
        wildcardDetected,
        dns: dnsSummary,
        http: httpSummary,
        suggestions: [],
        checkedAt,
      };
    }

    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'taken',
      canProceed: false,
      reasonCode: 'TAKEN_LIVE_REDIRECT',
      message: `Subdomain "${hostname}" sudah digunakan sebagai pengalihan aktif (HTTP ${params.http.statusCode}).`,
      internalTaken: false,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions,
      checkedAt,
    };
  }

  // 5. Non-wildcard NXDOMAIN: DNS resolved cleanly with NO records, so HTTP naturally cannot connect -> AVAILABLE
  if (params.dns.ok && !params.dns.hasRecords && !params.http.ok && !params.http.timedOut) {
    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'available',
      canProceed: true,
      reasonCode: 'AVAILABLE',
      message: `Subdomain "${hostname}" tersedia dan siap digunakan.`,
      internalTaken: false,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions: [],
      checkedAt,
    };
  }

  // 6. Probe timeout / failure after automatic 1x retry -> WARNING (fail-closed: mandatory re-check)
  if (!params.dns.ok || !params.http.ok) {
    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'warning',
      canProceed: false,
      reasonCode: 'PROBE_TIMEOUT_WARNING',
      message: `Probe DNS/HTTP ke "${hostname}" mengalami timeout atau kendala jaringan setelah 1× retry otomatis. Klik Cek Ulang sebelum melanjutkan.`,
      internalTaken: false,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions: [],
      checkedAt,
    };
  }

  // 7. Available! (HTTP 404/410 or matches validated wildcard baseline)
  return {
    hostname,
    normalizedSlug,
    rootDomain: params.rootDomain,
    status: 'available',
    canProceed: true,
    reasonCode: 'AVAILABLE',
    message: wildcardDetected
      ? `Subdomain "${hostname}" tersedia (sesuai baseline wildcard tanpa situs aktif).`
      : `Subdomain "${hostname}" tersedia dan siap digunakan.`,
    internalTaken: false,
    wildcardDetected,
    dns: dnsSummary,
    http: httpSummary,
    suggestions: [],
    checkedAt,
  };
}

function emptyDnsSummary(): SubdomainDnsProbeSummary {
  return {
    checked: false,
    ok: false,
    timedOut: false,
    hasRecords: false,
    aRecords: [],
    aaaaRecords: [],
    cnameRecords: [],
    matchesWildcardBaseline: false,
    retried: false,
    latencyMs: 0,
  };
}

function emptyHttpSummary(): SubdomainHttpProbeSummary {
  return {
    checked: false,
    ok: false,
    timedOut: false,
    statusCode: null,
    hasContent: false,
    bodyBytes: 0,
    titlePreview: null,
    redirectLocation: null,
    serverHeader: null,
    vzTenantStatus: null,
    isVzUnclaimedPage: false,
    retried: false,
    matchesWildcardBaseline: false,
    latencyMs: 0,
  };
}

/**
 * Pure synchronous fast-path guard (0 D1/KV/DNS/HTTP subrequests).
 * Evaluates underscore/punycode prefixes, slug format/length, service-domain
 * exclusivity, and System Reserved Guard BEFORE any cloud storage or network I/O.
 */
export function evaluateSubdomainFastPathGuard(params: {
  slug: string;
  rootDomain: WildcardRootDomain;
  service?: ServiceType;
  accountMode?: BuilderAccountMode;
  existingHostnames?: string[];
  checkedAt?: string;
}): SubdomainAvailabilityResult | null {
  const checkedAt = params.checkedAt ?? new Date().toISOString();
  const rawSlug = params.slug ?? '';
  const normalizedSlug = sanitizeSlug(rawSlug);
  const rootDomain = params.rootDomain;
  const hostname = normalizedSlug ? `${normalizedSlug}.${rootDomain}` : '';
  const existing = params.existingHostnames ?? [];

  // 0. Guard nested 4th-level dots, leading underscore DNS service labels, and xn-- punycode first
  const loweredRaw = rawSlug.trim().toLowerCase();
  if (loweredRaw.includes('.')) {
    return {
      hostname: '',
      normalizedSlug,
      rootDomain,
      status: 'reserved',
      canProceed: false,
      reasonCode: 'RESERVED_SYSTEM',
      reservedMatchRule: 'nested_subdomain',
      message: `Subdomain bertingkat (tingkat 4 seperti "a.b.${rootDomain}") tidak didukung. Gunakan satu tingkat subdomain tanpa tanda titik (.).`,
      internalTaken: false,
      wildcardDetected: false,
      dns: emptyDnsSummary(),
      http: emptyHttpSummary(),
      suggestions: buildSubdomainSuggestions(rawSlug, rootDomain, existing, 'nested_subdomain'),
      checkedAt,
    };
  }
  if (loweredRaw.startsWith('_') || loweredRaw.startsWith('xn--')) {
    const isUnderscore = loweredRaw.startsWith('_');
    const ruleId = isUnderscore ? 'underscore_service' : 'punycode';
    return {
      hostname,
      normalizedSlug,
      rootDomain,
      status: 'reserved',
      canProceed: false,
      reasonCode: 'RESERVED_SYSTEM',
      reservedMatchRule: ruleId,
      message: isUnderscore
        ? 'Prefiks underscore (_) dicadangkan khusus untuk record layanan DNS sistem.'
        : 'Prefiks IDN Punycode (xn--) dicadangkan oleh sistem dan tidak diperbolehkan sebagai subdomain.',
      internalTaken: false,
      wildcardDetected: false,
      dns: emptyDnsSummary(),
      http: emptyHttpSummary(),
      suggestions: buildSubdomainSuggestions(rawSlug, rootDomain, existing, ruleId),
      checkedAt,
    };
  }

  const reservedGuard = normalizedSlug
    ? checkReservedSubdomainGuard(rawSlug, rootDomain)
    : { reserved: false };

  // 1. Validate format & length (allow reserved 2-char system/DNS slugs like d1, kv, r2, ns, mx to report their reserved rule)
  if (
    !normalizedSlug ||
    (!reservedGuard.reserved &&
      (normalizedSlug.length < 3 || !STRICT_SUBDOMAIN_LABEL_REGEX.test(normalizedSlug)))
  ) {
    return {
      hostname,
      normalizedSlug,
      rootDomain,
      status: 'invalid',
      canProceed: false,
      reasonCode: 'INVALID_SLUG',
      message: 'Slug subdomain minimal 3 karakter (huruf kecil, angka, atau tanda hubung di tengah).',
      internalTaken: false,
      wildcardDetected: false,
      dns: emptyDnsSummary(),
      http: emptyHttpSummary(),
      suggestions: [],
      checkedAt,
    };
  }

  // 2. Enforce service-domain exclusivity when service is specified
  if (params.service) {
    const rules = getAllowedDomainsForService(params.service, params.accountMode ?? 'personal');
    if (!rules.allowedDomains.includes(rootDomain)) {
      return {
        hostname,
        normalizedSlug,
        rootDomain,
        status: 'invalid',
        canProceed: false,
        reasonCode: 'DOMAIN_NOT_ALLOWED',
        message: `Domain .${rootDomain} tidak diizinkan untuk layanan ${params.service}. Gunakan ${rules.allowedDomains.map((d) => `.${d}`).join(', ')}.`,
        internalTaken: false,
        wildcardDetected: false,
        dns: emptyDnsSummary(),
        http: emptyHttpSummary(),
        suggestions: [],
        checkedAt,
      };
    }
  }

  // 3. System Reserved Guard (exact global + per-domain + security/DNS patterns)
  if (reservedGuard.reserved) {
    return {
      hostname,
      normalizedSlug,
      rootDomain,
      status: 'reserved',
      canProceed: false,
      reasonCode: 'RESERVED_SYSTEM',
      reservedMatchRule: reservedGuard.ruleId ?? 'reserved',
      message:
        reservedGuard.reason ??
        `Subdomain "${hostname}" dicadangkan oleh sistem ekosistem vz.gay.`,
      internalTaken: false,
      wildcardDetected: false,
      dns: emptyDnsSummary(),
      http: emptyHttpSummary(),
      suggestions: buildSubdomainSuggestions(rawSlug, rootDomain, existing, reservedGuard),
      checkedAt,
    };
  }

  return null;
}

export async function checkSubdomainAvailability(params: {
  slug: string;
  rootDomain: WildcardRootDomain;
  service?: ServiceType;
  accountMode?: BuilderAccountMode;
  existingHostnames: string[];
  recycledHostnames?: string[];
  excludeHostname?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  bypassBaselineCache?: boolean;
}): Promise<SubdomainAvailabilityResult> {
  const checkedAt = new Date().toISOString();
  const rawSlug = params.slug ?? '';
  const normalizedSlug = sanitizeSlug(rawSlug);
  const rootDomain = params.rootDomain;
  const hostname = normalizedSlug ? `${normalizedSlug}.${rootDomain}` : '';
  const allClaimed = [...params.existingHostnames, ...(params.recycledHostnames ?? [])];

  // 0–3. Fast-path synchronous guards (underscore/punycode, format, service domain, System Reserved)
  const fastPathResult = evaluateSubdomainFastPathGuard({
    slug: rawSlug,
    rootDomain,
    service: params.service,
    accountMode: params.accountMode,
    existingHostnames: allClaimed,
    checkedAt,
  });
  if (fastPathResult) {
    return fastPathResult;
  }

  // 4a. Internal Workspace Store + Cloudflare D1/KV active duplicate check
  const excluded = params.excludeHostname?.toLowerCase();
  const isInternalTaken = params.existingHostnames.some(
    (h) => h.toLowerCase() === hostname.toLowerCase() && h.toLowerCase() !== excluded
  );
  if (isInternalTaken) {
    return {
      hostname,
      normalizedSlug,
      rootDomain,
      status: 'taken',
      canProceed: false,
      reasonCode: 'TAKEN_INTERNAL_STORE',
      message: `Subdomain "${hostname}" sudah terdaftar dan aktif di ekosistem VZ Builder — tidak dapat diambil ulang.`,
      internalTaken: true,
      wildcardDetected: false,
      dns: emptyDnsSummary(),
      http: emptyHttpSummary(),
      suggestions: buildSubdomainSuggestions(normalizedSlug, rootDomain, allClaimed),
      checkedAt,
    };
  }

  // 4b. 14-day Recycle Bin hold guard (prevents immediate takeover while site is recoverable)
  const isHeldInTrash = (params.recycledHostnames ?? []).some(
    (h) => h.toLowerCase() === hostname.toLowerCase() && h.toLowerCase() !== excluded
  );
  if (isHeldInTrash) {
    return {
      hostname,
      normalizedSlug,
      rootDomain,
      status: 'taken',
      canProceed: false,
      reasonCode: 'HELD_IN_RECYCLE_BIN',
      message: `Subdomain "${hostname}" sedang ditahan di Recycle Bin (masa pemulihan 14 hari) dan belum dapat diklaim ulang.`,
      internalTaken: true,
      wildcardDetected: false,
      dns: emptyDnsSummary(),
      http: emptyHttpSummary(),
      suggestions: buildSubdomainSuggestions(normalizedSlug, rootDomain, allClaimed),
      checkedAt,
    };
  }

  // 5. Live DNS + Single-Pass 32 KB HTTP + Validated Wildcard Baseline comparison (with automatic 1x retry)
  const fetchImpl = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS;
  const [dns, http, baseline] = await Promise.all([
    querySubdomainDns(normalizedSlug, rootDomain, fetchImpl, timeoutMs),
    probeSubdomainHttp(normalizedSlug, rootDomain, fetchImpl, timeoutMs),
    getWildcardBaseline(rootDomain, fetchImpl, timeoutMs, params.bypassBaselineCache),
  ]);

  return evaluateSubdomainSignals({
    slug: normalizedSlug,
    rootDomain,
    dns,
    http,
    baseline,
    existingHostnames: allClaimed,
    checkedAt,
  });
}
