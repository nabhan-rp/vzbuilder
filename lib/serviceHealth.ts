import { CLOUDFLARE_DOH_ENDPOINT } from './customDomains';
import {
  checkReservedSubdomainGuard,
  PORTAL_HOSTS,
  WILDCARD_DOMAINS,
} from './domainRules';
import { CURRENT_LEGAL_VERSION } from './legalConsent';
import { readWorkspaceStore } from './serverStore';
import type {
  PortalHost,
  ServiceHealthItem,
  ServiceHealthSnapshot,
  ServiceHealthStatus,
  WildcardRootDomain,
} from './types';

const HEALTH_PROBE_TIMEOUT_MS = 3500;

interface DohJson {
  Status?: number;
  Answer?: Array<{ data?: string }>;
}

async function fetchTimed(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<{ res: Response | null; latencyMs: number; error: string | null }> {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      ...init,
      signal: controller.signal,
    });
    return { res, latencyMs: Math.max(1, Date.now() - started), error: null };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - started);
    const isTimeout =
      err instanceof Error &&
      (err.name === 'AbortError' || /abort|timeout/i.test(err.message));
    return {
      res: null,
      latencyMs,
      error: isTimeout ? 'Request timeout (>3.5s)' : 'Koneksi jaringan tidak terjangkau',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function probeWildcardDnsZone(
  rootDomain: WildcardRootDomain,
  fetchImpl: typeof fetch
): Promise<ServiceHealthItem> {
  const checkedAt = new Date().toISOString();
  const probeHost = `vz-health-probe.${rootDomain}`;
  const dohUrl = `${CLOUDFLARE_DOH_ENDPOINT}?name=${encodeURIComponent(probeHost)}&type=A`;
  const { res, latencyMs, error } = await fetchTimed(
    dohUrl,
    { method: 'GET', headers: { Accept: 'application/dns-json' } },
    HEALTH_PROBE_TIMEOUT_MS,
    fetchImpl
  );

  if (!res || !res.ok) {
    return {
      id: `dns_${rootDomain}`,
      category: 'wildcard_dns',
      name: `Wildcard *.${rootDomain}`,
      target: `*.${rootDomain}`,
      status: 'outage',
      latencyMs,
      httpStatus: res?.status ?? null,
      detail: error ?? `Resolver DoH merespons HTTP ${res?.status ?? 'error'}`,
      records: [],
      checkedAt,
    };
  }

  let data: DohJson = {};
  try {
    data = (await res.json()) as DohJson;
  } catch {
    data = {};
  }

  const records = (Array.isArray(data.Answer) ? data.Answer : [])
    .map((ans) => String(ans.data ?? '').replace(/^"|"$/g, '').trim())
    .filter(Boolean);

  if (records.length > 0) {
    return {
      id: `dns_${rootDomain}`,
      category: 'wildcard_dns',
      name: `Wildcard *.${rootDomain}`,
      target: `*.${rootDomain}`,
      status: latencyMs > 1800 ? 'degraded' : 'operational',
      latencyMs,
      httpStatus: 200,
      detail: `Resolusi DNS wildcard aktif (${records.length} record A/CNAME).`,
      records: records.slice(0, 4),
      checkedAt,
    };
  }

  // Check apex NS record if wildcard probe returned NXDOMAIN/NOERROR without A record
  const nsUrl = `${CLOUDFLARE_DOH_ENDPOINT}?name=${encodeURIComponent(rootDomain)}&type=NS`;
  const nsCheck = await fetchTimed(
    nsUrl,
    { method: 'GET', headers: { Accept: 'application/dns-json' } },
    HEALTH_PROBE_TIMEOUT_MS,
    fetchImpl
  );
  let nsRecords: string[] = [];
  if (nsCheck.res?.ok) {
    try {
      const nsJson = (await nsCheck.res.json()) as DohJson;
      nsRecords = (Array.isArray(nsJson.Answer) ? nsJson.Answer : [])
        .map((ans) => String(ans.data ?? '').replace(/\.+$/, '').trim())
        .filter(Boolean);
    } catch {
      nsRecords = [];
    }
  }

  return {
    id: `dns_${rootDomain}`,
    category: 'wildcard_dns',
    name: `Wildcard *.${rootDomain}`,
    target: `*.${rootDomain}`,
    status: nsRecords.length > 0 ? 'degraded' : 'outage',
    latencyMs,
    httpStatus: 200,
    detail:
      nsRecords.length > 0
        ? `Zona otoritatif aktif (${nsRecords.length} NS), tetapi record wildcard (*) belum merespons A/CNAME.`
        : 'Tidak ada jawaban DNS wildcard maupun NS yang terbaca.',
    records: nsRecords.slice(0, 4),
    checkedAt,
  };
}

const PORTAL_LABELS: Record<PortalHost, string> = {
  'builder.vz.gay': 'VZ Web Builder Worker',
  'business.vz.gay': 'VZ Business Marketplace Worker',
  'go-blog.vz.gay': 'Go-Blog Publishing Worker',
};

async function probeWorkerPortal(
  host: PortalHost,
  fetchImpl: typeof fetch
): Promise<ServiceHealthItem> {
  const checkedAt = new Date().toISOString();
  const url = `https://${host}/`;
  const { res, latencyMs, error } = await fetchTimed(
    url,
    {
      method: 'HEAD',
      redirect: 'manual',
      headers: {
        'User-Agent': 'VZ-Builder-Service-Health/1.0',
      },
    },
    HEALTH_PROBE_TIMEOUT_MS,
    fetchImpl
  );

  if (!res) {
    return {
      id: `worker_${host}`,
      category: 'worker_portal',
      name: PORTAL_LABELS[host],
      target: `https://${host}`,
      status: 'outage',
      latencyMs,
      httpStatus: null,
      detail: error ?? 'Worker tidak dapat dijangkau.',
      checkedAt,
    };
  }

  const code = res.status;
  const edgeHeader = res.headers.get('server')?.slice(0, 40) ?? 'edge';
  let status: ServiceHealthStatus = 'operational';
  if (code >= 500) {
    status = 'outage';
  } else if (code >= 400 || latencyMs > 1800) {
    status = 'degraded';
  }

  return {
    id: `worker_${host}`,
    category: 'worker_portal',
    name: PORTAL_LABELS[host],
    target: `https://${host}`,
    status,
    latencyMs,
    httpStatus: code,
    detail:
      status === 'operational'
        ? `Worker merespons HTTP ${code} (${edgeHeader}).`
        : status === 'degraded'
          ? `Respons lambat atau HTTP ${code} (${edgeHeader}).`
          : `Server edge mengembalikan HTTP ${code}.`,
    checkedAt,
  };
}

function checkInternalApiEndpoints(dohHealthy: boolean): ServiceHealthItem[] {
  const checkedAt = new Date().toISOString();

  // 1. Sites & Workspace Store API
  const storeStart = Date.now();
  let sitesCount = 0;
  let jobsCount = 0;
  let consentsCount = 0;
  let storeOk = true;
  try {
    const store = readWorkspaceStore();
    sitesCount = store.sites.length;
    jobsCount = store.jobs.length;
    consentsCount = (store.legalConsents ?? []).length;
  } catch {
    storeOk = false;
  }
  const storeLatency = Math.max(1, Date.now() - storeStart);

  // 2. Subdomain Availability & Reserved Guard Engine
  const guardStart = Date.now();
  const guardSelfTest = checkReservedSubdomainGuard('admin', 'kaca.blog').reserved;
  const guardLatency = Math.max(1, Date.now() - guardStart);

  return [
    {
      id: 'api_sites',
      category: 'api_endpoint',
      name: 'Sites & Workspace API',
      target: 'GET / POST /api/sites',
      status: storeOk ? 'operational' : 'outage',
      latencyMs: storeLatency,
      httpStatus: storeOk ? 200 : 500,
      detail: storeOk
        ? `Store aktif dan siap melayani ${sitesCount} situs terkelola.`
        : 'Gagal membaca penyimpanan ruang kerja.',
      checkedAt,
    },
    {
      id: 'api_subdomain_check',
      category: 'api_endpoint',
      name: 'Subdomain Availability & Reserved Guard API',
      target: 'GET /api/subdomains/check',
      status: !guardSelfTest ? 'outage' : dohHealthy ? 'operational' : 'degraded',
      latencyMs: guardLatency,
      httpStatus: 200,
      detail: !guardSelfTest
        ? 'Self-test guard reserved gagal.'
        : dohHealthy
          ? 'Guard reserved aktif + resolver DoH siap untuk pemeriksaan live.'
          : 'Guard reserved lokal aktif, tetapi probe DoH eksternal sedang lambat/terbatas.',
      checkedAt,
    },
    {
      id: 'api_autopost',
      category: 'api_endpoint',
      name: 'Auto-Posting & Cron Queue API',
      target: 'GET / POST /api/autopost',
      status: storeOk ? 'operational' : 'outage',
      latencyMs: storeLatency,
      httpStatus: storeOk ? 200 : 500,
      detail: storeOk
        ? `Penjadwal siap memproses ${jobsCount} antrean auto-posting.`
        : 'Antrean auto-posting tidak terbaca.',
      checkedAt,
    },
    {
      id: 'api_legal_consent',
      category: 'api_endpoint',
      name: 'Legal Consent Audit API',
      target: 'GET / POST /api/legal/consent',
      status: storeOk ? 'operational' : 'outage',
      latencyMs: storeLatency,
      httpStatus: storeOk ? 200 : 500,
      detail: storeOk
        ? `Versi aktif v${CURRENT_LEGAL_VERSION} · ${consentsCount} catatan persetujuan akun.`
        : 'Registri persetujuan hukum tidak terbaca.',
      checkedAt,
    },
  ];
}

export function summarizeServiceHealth(
  wildcardDns: ServiceHealthItem[],
  workers: ServiceHealthItem[],
  apiEndpoints: ServiceHealthItem[],
  checkedAt: string = new Date().toISOString()
): ServiceHealthSnapshot {
  const all = [...wildcardDns, ...workers, ...apiEndpoints];
  const operational = all.filter((i) => i.status === 'operational').length;
  const degraded = all.filter((i) => i.status === 'degraded').length;
  const outage = all.filter((i) => i.status === 'outage').length;
  const avgLatencyMs =
    all.length > 0
      ? Math.round(all.reduce((acc, item) => acc + item.latencyMs, 0) / all.length)
      : 0;

  let overallStatus: ServiceHealthStatus = 'operational';
  if (outage >= Math.ceil(all.length / 2)) {
    overallStatus = 'outage';
  } else if (outage > 0 || degraded > 0) {
    overallStatus = 'degraded';
  }

  return {
    overallStatus,
    checkedAt,
    summary: {
      total: all.length,
      operational,
      degraded,
      outage,
      avgLatencyMs,
    },
    wildcardDns,
    workers,
    apiEndpoints,
  };
}

export async function collectServiceHealthSnapshot(
  fetchImpl: typeof fetch = fetch
): Promise<ServiceHealthSnapshot> {
  const [wildcardDns, workers] = await Promise.all([
    Promise.all(WILDCARD_DOMAINS.map((domain) => probeWildcardDnsZone(domain, fetchImpl))),
    Promise.all(PORTAL_HOSTS.map((host) => probeWorkerPortal(host, fetchImpl))),
  ]);

  const dohHealthy = wildcardDns.some((item) => item.status === 'operational');
  const apiEndpoints = checkInternalApiEndpoints(dohHealthy);

  return summarizeServiceHealth(wildcardDns, workers, apiEndpoints);
}
