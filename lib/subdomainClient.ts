import type { Language, SubdomainAvailabilityResult } from './types';

const DEFAULT_CLIENT_TIMEOUT_MS = 12_000;
const DEFAULT_RETRY_DELAY_MS = 450;

export function isTransientSubdomainHttpStatus(status: number): boolean {
  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    (status >= 520 && status <= 524)
  );
}

export type SubdomainCheckClientResponse =
  | {
      ok: true;
      data: SubdomainAvailabilityResult;
      statusCode: number;
      retried: boolean;
    }
  | {
      ok: false;
      statusCode: number | null;
      errorCode: string;
      errorMessage: string;
      technicalReason: string;
      retried: boolean;
      aborted?: boolean;
    };

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function classifyHttpReason(status: number, lang: Language, isHtmlLike: boolean): string {
  const isId = lang === 'id';
  if (status === 429) {
    return isId ? 'Batas permintaan sementara terlampaui' : 'Temporary rate limit exceeded';
  }
  if (status === 403) {
    return isId ? 'Permintaan ditolak firewall / proteksi akses' : 'Blocked by firewall or access policy';
  }
  if (status === 502 || status === 503) {
    return isId
      ? 'Worker / gateway edge sementara sibuk atau sedang restart'
      : 'Edge worker or gateway temporarily busy or restarting';
  }
  if (status === 504 || status === 522 || status === 524) {
    return isId
      ? 'Batas waktu tunggu respons edge (timeout)'
      : 'Edge response timed out';
  }
  if (status === 500 || (status >= 520 && status <= 523)) {
    return isHtmlLike
      ? isId
        ? 'Server edge mengembalikan halaman error non-JSON (kemungkinan batas CPU/subrequest sesaat)'
        : 'Edge server returned a non-JSON error page (possible transient Worker limit)'
      : isId
        ? 'Kesalahan internal sementara pada layanan checker'
        : 'Transient internal error in checker service';
  }
  return isHtmlLike
    ? isId
      ? 'Respons server bukan JSON yang valid'
      : 'Server returned a non-JSON response'
    : isId
      ? 'Permintaan pengecekan tidak dapat diproses'
      : 'Subdomain check request could not be processed';
}

function sanitizeDiagnosticSnippet(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180);
}

interface SingleAttemptResult {
  ok: boolean;
  retryable: boolean;
  aborted: boolean;
  statusCode: number | null;
  data?: SubdomainAvailabilityResult;
  errorCode?: string;
  errorMessage?: string;
  technicalReason?: string;
}

async function runSingleClientAttempt(params: {
  url: string;
  lang: Language;
  fetchImpl: typeof fetch;
  timeoutMs: number;
  externalSignal?: AbortSignal;
}): Promise<SingleAttemptResult> {
  const isId = params.lang === 'id';
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (params.externalSignal) {
    if (params.externalSignal.aborted) {
      return {
        ok: false,
        retryable: false,
        aborted: true,
        statusCode: null,
        errorCode: 'ABORTED',
        errorMessage: '',
        technicalReason: '',
      };
    }
    params.externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, params.timeoutMs);

  try {
    const fetchFn = params.fetchImpl;
    const res = await fetchFn(params.url, {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    const rawText = await res.text();
    const trimmed = rawText.trim();
    const isHtmlLike = /^<!doctype html|^<html|^<body/i.test(trimmed);

    let parsed: (Partial<SubdomainAvailabilityResult> & {
      error?: string;
      code?: string;
      detail?: string;
    }) | null = null;
    if (trimmed.length > 0 && !isHtmlLike) {
      try {
        const candidate = JSON.parse(trimmed) as unknown;
        if (candidate && typeof candidate === 'object') {
          parsed = candidate as Partial<SubdomainAvailabilityResult> & {
            error?: string;
            code?: string;
            detail?: string;
          };
        }
      } catch {
        parsed = null;
      }
    }

    if (res.ok && parsed && typeof parsed.status === 'string' && typeof parsed.canProceed === 'boolean') {
      return {
        ok: true,
        retryable: false,
        aborted: false,
        statusCode: res.status,
        data: parsed as SubdomainAvailabilityResult,
      };
    }

    if (res.ok && !parsed) {
      const technicalReason = isId
        ? 'Respons server bukan format JSON yang valid'
        : 'Server response was not valid JSON';
      return {
        ok: false,
        retryable: true,
        aborted: false,
        statusCode: res.status,
        errorCode: 'INVALID_JSON_PAYLOAD',
        errorMessage: isId
          ? `Gagal membaca hasil pengecekan subdomain (HTTP ${res.status}).`
          : `Failed to parse subdomain check payload (HTTP ${res.status}).`,
        technicalReason,
      };
    }

    const serverMsg = sanitizeDiagnosticSnippet(parsed?.error);
    const serverDetail = sanitizeDiagnosticSnippet(parsed?.detail);
    const serverCode = sanitizeDiagnosticSnippet(parsed?.code) || `HTTP_${res.status}`;
    const technicalReason =
      serverDetail || classifyHttpReason(res.status, params.lang, isHtmlLike);

    return {
      ok: false,
      retryable: isTransientSubdomainHttpStatus(res.status),
      aborted: false,
      statusCode: res.status,
      errorCode: serverCode,
      errorMessage:
        serverMsg ||
        (isId
          ? `Gagal memeriksa ketersediaan subdomain (HTTP ${res.status}).`
          : `Failed to check subdomain availability (HTTP ${res.status}).`),
      technicalReason,
    };
  } catch (err) {
    if (params.externalSignal?.aborted && !timedOut) {
      return {
        ok: false,
        retryable: false,
        aborted: true,
        statusCode: null,
        errorCode: 'ABORTED',
        errorMessage: '',
        technicalReason: '',
      };
    }

    if (timedOut) {
      return {
        ok: false,
        retryable: true,
        aborted: false,
        statusCode: null,
        errorCode: 'CLIENT_TIMEOUT',
        errorMessage: isId
          ? 'Permintaan pengecekan subdomain melewati batas waktu.'
          : 'Subdomain check request timed out.',
        technicalReason: isId
          ? `Timeout klien setelah ${Math.round(params.timeoutMs / 1000)} detik`
          : `Client timeout after ${Math.round(params.timeoutMs / 1000)}s`,
      };
    }

    const rawErr = err instanceof Error ? sanitizeDiagnosticSnippet(err.message) : '';
    return {
      ok: false,
      retryable: true,
      aborted: false,
      statusCode: null,
      errorCode: 'NETWORK_ERROR',
      errorMessage: isId
        ? 'Gagal terhubung ke layanan pengecekan subdomain.'
        : 'Failed to reach subdomain availability service.',
      technicalReason:
        rawErr ||
        (isId
          ? 'Koneksi jaringan terputus atau diblokir sementara'
          : 'Network connection interrupted or temporarily blocked'),
    };
  } finally {
    clearTimeout(timer);
    if (params.externalSignal) {
      params.externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/**
 * Shared resilient browser client for `/api/subdomains/check`:
 * - Safe text-then-JSON parsing (never crashes with generic catch on Cloudflare HTML 5xx pages)
 * - Automatic 1x retry for transient HTTP 5xx (500/502/503/504/520–524) and transient network/timeout blips
 * - Surfaces exact HTTP status code and concise safe technical reason for UI diagnostics
 */
export async function fetchSubdomainAvailabilityWithRetry(params: {
  query: URLSearchParams;
  lang: Language;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  retryDelayMs?: number;
  signal?: AbortSignal;
}): Promise<SubdomainCheckClientResponse> {
  const fetchImpl: typeof fetch =
    params.fetchImpl ??
    ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  const timeoutMs = params.timeoutMs ?? DEFAULT_CLIENT_TIMEOUT_MS;
  const retryDelayMs = params.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
  const url = `/api/subdomains/check?${params.query.toString()}`;

  const first = await runSingleClientAttempt({
    url,
    lang: params.lang,
    fetchImpl,
    timeoutMs,
    externalSignal: params.signal,
  });

  if (first.ok && first.data) {
    return {
      ok: true,
      data: first.data,
      statusCode: first.statusCode ?? 200,
      retried: false,
    };
  }

  if (first.aborted) {
    return {
      ok: false,
      statusCode: null,
      errorCode: 'ABORTED',
      errorMessage: '',
      technicalReason: '',
      retried: false,
      aborted: true,
    };
  }

  if (!first.retryable) {
    return {
      ok: false,
      statusCode: first.statusCode,
      errorCode: first.errorCode ?? 'CHECK_FAILED',
      errorMessage: first.errorMessage ?? 'Gagal memeriksa subdomain.',
      technicalReason: first.technicalReason ?? '',
      retried: false,
    };
  }

  // Automatic 1x retry after brief backoff for transient 5xx / network errors
  await sleep(retryDelayMs);
  if (params.signal?.aborted) {
    return {
      ok: false,
      statusCode: null,
      errorCode: 'ABORTED',
      errorMessage: '',
      technicalReason: '',
      retried: false,
      aborted: true,
    };
  }

  const second = await runSingleClientAttempt({
    url,
    lang: params.lang,
    fetchImpl,
    timeoutMs,
    externalSignal: params.signal,
  });

  if (second.ok && second.data) {
    return {
      ok: true,
      data: second.data,
      statusCode: second.statusCode ?? 200,
      retried: true,
    };
  }

  return {
    ok: false,
    statusCode: second.statusCode,
    errorCode: second.errorCode ?? 'CHECK_FAILED',
    errorMessage: second.errorMessage ?? 'Gagal memeriksa subdomain.',
    technicalReason: second.technicalReason ?? '',
    retried: true,
    aborted: second.aborted,
  };
}
