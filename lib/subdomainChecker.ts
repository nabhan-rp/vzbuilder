import { CLOUDFLARE_DOH_ENDPOINT } from './customDomains';
import {
  checkReservedSubdomainGuard,
  getAllowedDomainsForService,
  sanitizeSlug,
  WILDCARD_DOMAINS,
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
const DEFAULT_PROBE_TIMEOUT_MS = 3200;
const BASELINE_CACHE_TTL_MS = 60_000;
const MAX_BODY_READ_BYTES = 4096;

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
      latencyMs: 0,
    };
  }
  const hostname = `${slug}.${rootDomain}`;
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
    latencyMs,
  };
}

function normalizeTextForFingerprint(
  text: string,
  hostname: string,
  slug: string
): string {
  return text
    .toLowerCase()
    .replaceAll(hostname.toLowerCase(), '<host>')
    .replaceAll(slug.toLowerCase(), '<slug>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 260);
}

function extractTitlePreview(html: string): string | null {
  const match = html.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
  if (!match?.[1]) return null;
  return match[1].replace(/\s+/g, ' ').trim();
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
      fingerprint: '',
      latencyMs: 0,
    };
  }

  const hostname = `${slug}.${rootDomain}`;
  const targetUrl = `https://${hostname}/`;
  const started = Date.now();

  try {
    // 1. Lightweight HEAD request first to read HTTP status & headers without full download
    const headRes = await fetchWithTimeout(
      targetUrl,
      {
        method: 'HEAD',
        redirect: 'manual',
        headers: {
          'User-Agent': 'VZ-Builder-Subdomain-Checker/1.0',
          Accept: 'text/html,application/json;q=0.9,*/*;q=0.5',
        },
      },
      timeoutMs,
      fetchImpl
    );

    const headStatus = headRes.status;
    const serverHeader = headRes.headers.get('server')?.slice(0, 64) ?? null;
    const rawLocation = headRes.headers.get('location')?.slice(0, 200) ?? null;

    // 2. For 2xx responses or servers rejecting HEAD (405/501), perform bounded GET to verify real content
    const shouldInspectBody =
      (headStatus >= 200 && headStatus < 300) ||
      headStatus === 405 ||
      headStatus === 501 ||
      headStatus === 404;

    if (!shouldInspectBody) {
      const latencyMs = Math.max(1, Date.now() - started);
      const normLoc = normalizeRedirectLocation(rawLocation, hostname, slug);
      return {
        ok: true,
        timedOut: false,
        statusCode: headStatus,
        hasContent: false,
        bodyBytes: 0,
        titlePreview: null,
        redirectLocation: rawLocation,
        serverHeader,
        fingerprint: `${headStatus}|loc:${normLoc ?? ''}`,
        latencyMs,
      };
    }

    const getRes = await fetchWithTimeout(
      targetUrl,
      {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': 'VZ-Builder-Subdomain-Checker/1.0',
          Accept: 'text/html,application/json;q=0.9,*/*;q=0.5',
        },
      },
      timeoutMs,
      fetchImpl
    );

    const statusCode = getRes.status;
    const getLocation = getRes.headers.get('location')?.slice(0, 200) ?? rawLocation;
    const getServer = getRes.headers.get('server')?.slice(0, 64) ?? serverHeader;
    const { text, bytes } = await readBoundedText(getRes);
    const trimmed = text.trim();
    const titlePreview = extractTitlePreview(trimmed);
    const normalizedSnippet = normalizeTextForFingerprint(trimmed, hostname, slug);
    const normLoc = normalizeRedirectLocation(getLocation, hostname, slug);
    const latencyMs = Math.max(1, Date.now() - started);

    return {
      ok: true,
      timedOut: false,
      statusCode,
      hasContent: bytes > 0 && trimmed.length > 0,
      bodyBytes: bytes,
      titlePreview,
      redirectLocation: getLocation,
      serverHeader: getServer,
      fingerprint: `${statusCode}|loc:${normLoc ?? ''}|title:${(titlePreview ?? '').toLowerCase()}|body:${normalizedSnippet.slice(0, 140)}`,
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
      fingerprint: '',
      latencyMs,
    };
  }
}

export async function getWildcardBaseline(
  rootDomain: WildcardRootDomain,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = DEFAULT_PROBE_TIMEOUT_MS,
  bypassCache: boolean = false
): Promise<WildcardBaselineSnapshot> {
  const cache = getBaselineCache();
  const cached = cache.get(rootDomain);
  if (!bypassCache && cached && Date.now() - cached.capturedAt < BASELINE_CACHE_TTL_MS) {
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

  if (!bypassCache) {
    cache.set(rootDomain, snapshot);
  }
  return snapshot;
}

export function buildSubdomainSuggestions(
  rawSlug: string,
  rootDomain: WildcardRootDomain,
  existingHostnames: string[] = []
): string[] {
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
 * Pure deterministic decision engine combining DNS, HTTP HEAD/GET, and Wildcard Baseline diffing.
 * Exported directly so unit tests can exhaustively verify every decision branch.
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
  const httpMatchesWildcard = Boolean(
    baseline &&
      baseline.http.ok &&
      params.http.ok &&
      params.http.fingerprint.length > 0 &&
      params.http.fingerprint === baseline.http.fingerprint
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
    matchesWildcardBaseline: httpMatchesWildcard,
    latencyMs: params.http.latencyMs,
  };

  const suggestions = buildSubdomainSuggestions(
    normalizedSlug,
    params.rootDomain,
    params.existingHostnames
  );

  // 1. Live HTTP 2xx with real content differing from wildcard baseline -> TAKEN
  const httpIs2xx =
    params.http.ok &&
    params.http.statusCode !== null &&
    params.http.statusCode >= 200 &&
    params.http.statusCode < 300;
  if (httpIs2xx && params.http.hasContent && !httpMatchesWildcard) {
    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'taken',
      canProceed: false,
      reasonCode: 'TAKEN_LIVE_HTTP',
      message: `Subdomain "${hostname}" sudah aktif (HTTP ${params.http.statusCode} dengan konten ${params.http.bodyBytes} B yang berbeda dari fallback wildcard).`,
      internalTaken: false,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions,
      checkedAt,
    };
  }

  // 2. Live HTTP 3xx redirect pointing to a distinct destination vs wildcard baseline -> TAKEN
  const httpIs3xx =
    params.http.ok &&
    params.http.statusCode !== null &&
    params.http.statusCode >= 300 &&
    params.http.statusCode < 400;
  if (httpIs3xx && params.http.redirectLocation && !httpMatchesWildcard) {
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

  // 3. Dedicated DNS record (CNAME / A / AAAA) distinct from wildcard baseline -> TAKEN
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

  // 4. Both DNS and HTTP probes failed or timed out -> WARNING (canProceed = true per user choice)
  if (!params.dns.ok && !params.http.ok) {
    return {
      hostname,
      normalizedSlug,
      rootDomain: params.rootDomain,
      status: 'warning',
      canProceed: true,
      reasonCode: 'PROBE_TIMEOUT_WARNING',
      message: `Probe DNS/HTTP ke "${hostname}" mengalami timeout atau kendala jaringan. Pemeriksaan lokal & daftar reserved lolos — Anda tetap bisa melanjutkan dengan hati-hati.`,
      internalTaken: false,
      wildcardDetected,
      dns: dnsSummary,
      http: httpSummary,
      suggestions: [],
      checkedAt,
    };
  }

  // 5. Available!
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
    matchesWildcardBaseline: false,
    latencyMs: 0,
  };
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

  // 0. Guard leading underscore DNS service labels and xn-- punycode first
  const loweredRaw = rawSlug.trim().toLowerCase();
  if (loweredRaw.startsWith('_') || loweredRaw.startsWith('xn--')) {
    const isUnderscore = loweredRaw.startsWith('_');
    return {
      hostname,
      normalizedSlug,
      rootDomain,
      status: 'reserved',
      canProceed: false,
      reasonCode: 'RESERVED_SYSTEM',
      reservedMatchRule: isUnderscore ? 'underscore_service' : 'punycode',
      message: isUnderscore
        ? 'Prefiks underscore (_) dicadangkan khusus untuk record layanan DNS sistem.'
        : 'Prefiks IDN Punycode (xn--) dicadangkan oleh sistem dan tidak diperbolehkan sebagai subdomain.',
      internalTaken: false,
      wildcardDetected: false,
      dns: emptyDnsSummary(),
      http: emptyHttpSummary(),
      suggestions: buildSubdomainSuggestions(rawSlug, rootDomain, allClaimed),
      checkedAt,
    };
  }

  // 1. Validate format & length
  if (!normalizedSlug || normalizedSlug.length < 3 || !STRICT_SUBDOMAIN_LABEL_REGEX.test(normalizedSlug)) {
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
  const reservedGuard = checkReservedSubdomainGuard(rawSlug, rootDomain);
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
      suggestions: buildSubdomainSuggestions(normalizedSlug, rootDomain, allClaimed),
      checkedAt,
    };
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

  // 5. Live DNS + HTTP HEAD/GET + Wildcard Baseline comparison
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
