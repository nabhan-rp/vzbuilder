import { getActiveCloudflareEnv } from './cloudflareContext';
import type {
  CloudflareCustomHostnameStatus,
  CloudflareCustomSslStatus,
  CustomDomainDnsSnapshot,
  CustomDomainRecord,
} from './types';

export const DEFAULT_CUSTOM_CNAME_TARGET = 'cname.jajanserver.web.id';

/**
 * Isolated Custom Domain CNAME gateway nodes.
 * Deliberately excludes `vz.gay` to protect the primary ecosystem apex domain's reputation.
 * When the 100 free Custom Hostnames quota on `jajanserver.web.id` fills up, append additional
 * dedicated shard nodes here (e.g. `cname.node1-vzclient.my.id`) along with their Zone IDs.
 */
export const ALLOWED_CUSTOM_CNAME_TARGETS = [
  'cname.jajanserver.web.id',
] as const;

export type AllowedCustomCnameTarget = (typeof ALLOWED_CUSTOM_CNAME_TARGETS)[number];

export const DEFAULT_CF_ZONE_ID_VZ_GAY = 'e85cdb22e88055974556ef689006ea6c';
export const DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID = '9ee87e893cc3a55e50511ea0460ac680';
export const CLOUDFLARE_API_V4_BASE = 'https://api.cloudflare.com/client/v4';

export const CUSTOM_CNAME_TARGET_OPTIONS: ReadonlyArray<{
  value: AllowedCustomCnameTarget;
  labelId: string;
  labelEn: string;
}> = [
  {
    value: 'cname.jajanserver.web.id',
    labelId: 'cname.jajanserver.web.id (Gateway CNAME Resmi Terisolasi)',
    labelEn: 'cname.jajanserver.web.id (Official Isolated CNAME Gateway)',
  },
];

export function sanitizeCustomCnameTarget(rawTarget?: string | null): AllowedCustomCnameTarget {
  const cleaned = (rawTarget ?? '')
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '');
  if (
    (ALLOWED_CUSTOM_CNAME_TARGETS as readonly string[]).includes(cleaned)
  ) {
    return cleaned as AllowedCustomCnameTarget;
  }
  return DEFAULT_CUSTOM_CNAME_TARGET;
}

export const CLOUDFLARE_DOH_ENDPOINT = 'https://cloudflare-dns.com/dns-query';

export interface DnsProviderGuide {
  id: string;
  name: string;
  category: 'proxy_capable' | 'standard_registrar';
  toggleActionId: string;
  toggleActionEn: string;
  noteId: string;
  noteEn: string;
}

export const DNS_PROVIDER_GUIDES: ReadonlyArray<DnsProviderGuide> = [
  {
    id: 'cloudflare',
    name: 'Cloudflare DNS',
    category: 'proxy_capable',
    toggleActionId: 'Wajib pilih DNS only (awan abu-abu)',
    toggleActionEn: 'Must set DNS only (grey cloud)',
    noteId:
      'Matikan awan oranye (Proxied) pada record CNAME agar DoH membaca cname.jajanserver.web.id & SSL SaaS aktif. Trafik tetap dilindungi Cloudflare Edge gateway kami.',
    noteEn:
      'Turn off the orange cloud (Proxied) on your CNAME record so DoH verifies cname.jajanserver.web.id and SaaS SSL provisions cleanly. Traffic still routes through our Cloudflare Edge.',
  },
  {
    id: 'hostry',
    name: 'Hostry DNS',
    category: 'proxy_capable',
    toggleActionId: 'Mode DNS standar (matikan CDN/Shield Proxy)',
    toggleActionEn: 'Standard DNS mode (disable CDN/Shield Proxy)',
    noteId:
      'Tambahkan CNAME & TXT di DNS Manager Hostry tanpa mengaktifkan layer CDN/Proxy pada record tersebut agar tidak terjadi double-proxy.',
    noteEn:
      'Add CNAME & TXT in Hostry DNS Manager without enabling their CDN/Proxy layer on this record to avoid double-proxying.',
  },
  {
    id: 'bunny',
    name: 'Bunny.net (Bunny DNS)',
    category: 'proxy_capable',
    toggleActionId: 'Gunakan Standard CNAME (non-accelerated)',
    toggleActionEn: 'Use Standard CNAME (non-accelerated)',
    noteId:
      'Jangan aktifkan Pull Zone CDN Proxy atau Scripted CDN di baris CNAME; biarkan sebagai CNAME DNS murni.',
    noteEn:
      'Do not attach a Pull Zone CDN proxy or scripted acceleration flag on the CNAME row; keep it as a plain DNS CNAME.',
  },
  {
    id: 'gcore_edge',
    name: 'Gcore / QUIC.cloud / Alibaba ESA / Tencent EdgeOne',
    category: 'proxy_capable',
    toggleActionId: 'Pilih DNS only / Non-Proxied',
    toggleActionEn: 'Choose DNS only / Non-Proxied',
    noteId:
      'Matikan fitur Proxy Acceleration / WAF proxy di sisi panel DNS penyedia tersebut supaya validasi sertifikat HTTPS kami tidak terhalang.',
    noteEn:
      'Disable Proxy Acceleration / WAF proxy on the provider record so automated HTTPS certificate validation succeeds.',
  },
  {
    id: 'id_registrars',
    name: 'Rumahweb · Hostinger/Niagahoster · DomaiNesia · IDCloudHost · Qwords · Jagoan Hosting',
    category: 'standard_registrar',
    toggleActionId: 'Input CNAME + TXT langsung (tanpa proxy)',
    toggleActionEn: 'Direct CNAME + TXT (no proxy toggle)',
    noteId:
      'Buka DNS Zone Editor / DNS Manager, isi CNAME (atau ALIAS/ANAME untuk domain root @ bila didukung) dan record TXT dengan TTL Auto/300.',
    noteEn:
      'Open DNS Zone Editor / DNS Manager and add the CNAME (or ALIAS/ANAME for root @ if supported) and TXT records with Auto/300 TTL.',
  },
  {
    id: 'global_registrars',
    name: 'Porkbun · Namecheap · GoDaddy · Dynadot · Route 53 · dns.he.net',
    category: 'standard_registrar',
    toggleActionId: 'CNAME (subdomain) / ALIAS (root @)',
    toggleActionEn: 'CNAME (subdomain) / ALIAS (root @)',
    noteId:
      'Untuk domain utama (@) di Porkbun atau Namecheap gunakan tipe ALIAS/ANAME ke cname.jajanserver.web.id; untuk subdomain cukup gunakan CNAME standar.',
    noteEn:
      'For root apex (@) on Porkbun or Namecheap use ALIAS/ANAME pointing to cname.jajanserver.web.id; for subdomains use a standard CNAME.',
  },
];

const RESERVED_PLATFORM_SUFFIXES = [
  'vz.gay',
  'kaca.blog',
  'orgz.top',
  'jajanan.online',
  'kopi.pw',
  'imy.li',
  'jajanserver.biz.id',
  'jajanserver.web.id',
  'jajanserver.com',
  'localhost',
  'local',
  'internal',
  'arpa',
];

const TWO_LEVEL_PUBLIC_SUFFIXES = new Set([
  'co.id',
  'or.id',
  'ac.id',
  'sch.id',
  'web.id',
  'my.id',
  'biz.id',
  'go.id',
  'co.uk',
  'org.uk',
  'com.sg',
  'com.au',
  'com.my',
  'co.jp',
]);

export function normalizeCustomHostname(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
  return cleaned;
}

/**
 * Determines whether a validated hostname is a custom subdomain (e.g. toko.brandkamu.id,
 * shop.brand.co.id) vs an apex/root domain (e.g. brandkamu.id, brand.co.id).
 */
export function isSubdomainHostname(hostname: string): boolean {
  const parts = hostname.split('.').filter(Boolean);
  if (parts.length <= 2) return false;
  const lastTwo = parts.slice(-2).join('.');
  if (TWO_LEVEL_PUBLIC_SUFFIXES.has(lastTwo)) {
    return parts.length >= 4;
  }
  return parts.length >= 3;
}

export interface CustomDomainValidationResult {
  valid: boolean;
  hostname: string;
  isSubdomain: boolean;
  errorMessage?: string;
}

export function validateCustomDomainInput(
  rawInput: string,
  existingCustomDomains: string[] = []
): CustomDomainValidationResult {
  const hostname = normalizeCustomHostname(rawInput);

  if (!hostname || hostname.length < 4 || hostname.length > 253) {
    return {
      valid: false,
      hostname,
      isSubdomain: false,
      errorMessage: 'Masukkan nama domain atau subdomain valid (contoh: brandkamu.id atau toko.brandkamu.id).',
    };
  }

  // Block raw IPv4/IPv6 addresses
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.includes(':')) {
    return {
      valid: false,
      hostname,
      isSubdomain: false,
      errorMessage: 'Alamat IP tidak dapat dijadikan custom domain. Gunakan nama domain/subdomain.',
    };
  }

  const labels = hostname.split('.');
  if (labels.length < 2) {
    return {
      valid: false,
      hostname,
      isSubdomain: false,
      errorMessage: 'Domain harus memiliki TLD yang sah (misalnya .id, .com, .my.id).',
    };
  }

  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,24}$/.test(tld)) {
    return {
      valid: false,
      hostname,
      isSubdomain: false,
      errorMessage: `Ekstensi TLD ".${tld}" tidak valid.`,
    };
  }

  for (const label of labels) {
    if (
      label.length < 1 ||
      label.length > 63 ||
      !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
    ) {
      return {
        valid: false,
        hostname,
        isSubdomain: false,
        errorMessage: `Bagian "${label}" tidak valid. Gunakan huruf kecil, angka, dan tanda hubung (-).`,
      };
    }
  }

  for (const reserved of RESERVED_PLATFORM_SUFFIXES) {
    if (hostname === reserved || hostname.endsWith(`.${reserved}`)) {
      return {
        valid: false,
        hostname,
        isSubdomain: false,
        errorMessage: `Domain "${hostname}" termasuk domain sistem/bawaan dan tidak dapat ditambahkan sebagai custom domain.`,
      };
    }
  }

  if (existingCustomDomains.some((d) => d.toLowerCase() === hostname)) {
    return {
      valid: false,
      hostname,
      isSubdomain: isSubdomainHostname(hostname),
      errorMessage: `Domain "${hostname}" sudah terdaftar pada salah satu situs di ruang kerja ini.`,
    };
  }

  return {
    valid: true,
    hostname,
    isSubdomain: isSubdomainHostname(hostname),
  };
}

export function createCustomDomainRecord(
  hostname: string,
  tokenHex: string,
  isPrimary = false,
  cnameTarget: string = DEFAULT_CUSTOM_CNAME_TARGET
): CustomDomainRecord {
  const normalized = normalizeCustomHostname(hostname);
  const cleanToken = tokenHex.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'vzverify001';
  const resolvedCnameTarget = sanitizeCustomCnameTarget(cnameTarget);
  return {
    id: `dom_${Date.now().toString(36)}_${cleanToken.slice(0, 6)}`,
    hostname: normalized,
    isSubdomain: isSubdomainHostname(normalized),
    status: 'pending',
    verificationToken: `vz-site-verify=${cleanToken}`,
    cnameTarget: resolvedCnameTarget,
    txtHost: `_vz-verify.${normalized}`,
    txtVerified: false,
    cnameVerified: false,
    isPrimary,
    lastCheckedAt: null,
    lastError: null,
    cloudflareCustomHostnameId: null,
    cloudflareZoneId: null,
    cloudflareHostnameStatus: null,
    cloudflareSslStatus: null,
    cloudflareSslError: null,
    createdAt: new Date().toISOString(),
  };
}

interface DohAnswer {
  name?: string;
  type?: number;
  data?: string;
}

interface DohResponse {
  Status?: number;
  Answer?: DohAnswer[];
}

async function queryDohRecords(
  hostname: string,
  type: 'TXT' | 'CNAME' | 'A',
  fetchImpl: typeof fetch
): Promise<string[]> {
  // Fixed allowlisted DoH endpoint with strictly validated hostname (SSRF-safe)
  const url = `${CLOUDFLARE_DOH_ENDPOINT}?name=${encodeURIComponent(hostname)}&type=${type}`;
  const res = await fetchImpl(url, {
    method: 'GET',
    headers: { Accept: 'application/dns-json' },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as DohResponse;
  if (!Array.isArray(data.Answer)) return [];
  return data.Answer.map((ans) =>
    String(ans.data ?? '')
      .replace(/^"|"$/g, '')
      .replace(/\.+$/, '')
      .trim()
  ).filter(Boolean);
}

/**
 * Verifies a custom domain or custom subdomain via Cloudflare DNS-over-HTTPS
 * by checking both the TXT ownership token (`_vz-verify.<hostname>`) and
 * isolated CNAME routing target (`cname.jajanserver.web.id` or future expansion shard nodes,
 * plus apex CNAME flattening A records).
 */
export async function verifyCustomDomainViaDoH(
  record: CustomDomainRecord,
  fetchImpl: typeof fetch = fetch
): Promise<{
  verified: boolean;
  txtVerified: boolean;
  cnameVerified: boolean;
  dnsSnapshot: CustomDomainDnsSnapshot;
  message: string;
}> {
  const [txtRecords, cnameRecords, aRecords] = await Promise.all([
    queryDohRecords(record.txtHost, 'TXT', fetchImpl),
    queryDohRecords(record.hostname, 'CNAME', fetchImpl),
    queryDohRecords(record.hostname, 'A', fetchImpl),
  ]);

  const txtVerified = txtRecords.some((val) =>
    val.includes(record.verificationToken)
  );

  const expectedCname = sanitizeCustomCnameTarget(record.cnameTarget);
  const allowedSet = new Set<string>(ALLOWED_CUSTOM_CNAME_TARGETS);
  const cnameDirectMatch = cnameRecords.some((val) => {
    const lowered = val.toLowerCase().replace(/\.+$/, '');
    return (
      lowered === expectedCname ||
      allowedSet.has(lowered) ||
      lowered.endsWith('.jajanserver.web.id')
    );
  });
  // Apex root domains on Cloudflare/DNS providers often use CNAME flattening which resolves to A records
  const apexFlattenedMatch = !record.isSubdomain && aRecords.length > 0 && txtVerified;
  const cnameVerified = cnameDirectMatch || apexFlattenedMatch;

  const verified = txtVerified && cnameVerified;
  const dnsSnapshot: CustomDomainDnsSnapshot = {
    txtRecords,
    cnameRecords,
    aRecords,
    checkedVia: 'Cloudflare DNS-over-HTTPS (1.1.1.1)',
  };

  let message = '';
  if (verified) {
    message = `DNS terverifikasi penuh! ${record.hostname} siap melayani lalu lintas HTTPS.`;
  } else if (!txtVerified && !cnameVerified) {
    message = `Belum ditemukan record TXT (${record.txtHost}) maupun CNAME → ${record.cnameTarget}. Tunggu propagasi DNS 1–15 menit lalu uji ulang (pastikan Proxy/CDN dimatikan menjadi DNS only bila memakai Cloudflare/Hostry/Bunny).`;
  } else if (!txtVerified) {
    message = `CNAME sudah mengarah benar, tetapi record TXT "${record.verificationToken}" pada ${record.txtHost} belum terbaca.`;
  } else if (record.isSubdomain && aRecords.length > 0) {
    message = `Kepemilikan TXT terverifikasi, tetapi CNAME ${record.hostname} → ${record.cnameTarget} tertutup ${aRecords.length} A Record (indikasi Proxy aktif atau ada A record bentrok). Jika memakai Cloudflare (pilih DNS only / awan abu-abu), Hostry, Bunny DNS, Gcore, Alibaba ESA, atau Tencent EdgeOne, matikan Proxy/CDN pada record CNAME ini.`;
  } else if (!record.isSubdomain && aRecords.length === 0) {
    message = `Kepemilikan TXT terverifikasi, tetapi record CNAME/ALIAS pada domain root ${record.hostname} → ${record.cnameTarget} belum terbaca. Pastikan penyedia DNS mendukung CNAME Flattening / ALIAS / ANAME (atau hubungkan via subdomain seperti toko.${record.hostname}).`;
  } else {
    message = `Kepemilikan TXT terverifikasi, tetapi record CNAME ${record.hostname} → ${record.cnameTarget} belum terbaca. Jika memakai Cloudflare (pilih DNS only / awan abu-abu), Hostry, atau DNS dengan fitur Proxy, pastikan fitur Proxy/CDN dimatikan.`;
  }

  return {
    verified,
    txtVerified,
    cnameVerified,
    dnsSnapshot,
    message,
  };
}

export interface CloudflareSaasConfig {
  apiToken: string;
  zoneIdVzGay: string;
  zoneIdJajanserverWebId: string;
}

export function isValidCloudflareHexId(value?: string | null): boolean {
  return typeof value === 'string' && /^[a-f0-9]{32}$/i.test(value.trim());
}

export function resolveZoneIdForCnameTarget(
  cnameTarget: string,
  config?: Partial<Pick<CloudflareSaasConfig, 'zoneIdVzGay' | 'zoneIdJajanserverWebId'>>
): string {
  const sanitized = sanitizeCustomCnameTarget(cnameTarget);
  const jajanWebZone = isValidCloudflareHexId(config?.zoneIdJajanserverWebId)
    ? config!.zoneIdJajanserverWebId!.trim().toLowerCase()
    : DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID;

  // All active CNAME gateway targets currently route through the isolated jajanserver.web.id zone.
  // Future .my.id shard nodes will resolve their respective zone IDs here.
  void sanitized;
  return jajanWebZone;
}

export async function resolveCloudflareSaasConfig(
  overrideEnv?: Record<string, string | undefined>
): Promise<CloudflareSaasConfig> {
  let workerEnv: Record<string, unknown> | undefined;
  if (!overrideEnv) {
    workerEnv = await getActiveCloudflareEnv();
  }
  const readVar = (key: string): string => {
    const fromOverride = overrideEnv?.[key];
    if (typeof fromOverride === 'string') return fromOverride.trim();
    const fromWorker = workerEnv?.[key];
    if (typeof fromWorker === 'string') return fromWorker.trim();
    const fromNode = typeof process !== 'undefined' ? process.env?.[key] : undefined;
    if (typeof fromNode === 'string') return fromNode.trim();
    return '';
  };

  const apiToken = readVar('CF_SAAS_API_TOKEN');
  const rawVzZone = readVar('CF_ZONE_ID_VZ_GAY');
  const rawJajanZone = readVar('CF_ZONE_ID_JAJANSERVER_WEB_ID');

  return {
    apiToken,
    zoneIdVzGay: isValidCloudflareHexId(rawVzZone)
      ? rawVzZone.toLowerCase()
      : DEFAULT_CF_ZONE_ID_VZ_GAY,
    zoneIdJajanserverWebId: isValidCloudflareHexId(rawJajanZone)
      ? rawJajanZone.toLowerCase()
      : DEFAULT_CF_ZONE_ID_JAJANSERVER_WEB_ID,
  };
}

export interface CloudflareCustomHostnameApiObject {
  id?: string;
  hostname?: string;
  status?: string;
  verification_errors?: string[];
  ssl?: {
    status?: string;
    method?: string;
    type?: string;
    validation_errors?: Array<{ message?: string } | string>;
  };
}

interface CloudflareApiEnvelope<T> {
  success?: boolean;
  errors?: Array<{ code?: number; message?: string }>;
  result?: T;
}

function normalizeCfHostnameStatus(raw?: string | null): CloudflareCustomHostnameStatus {
  const s = (raw ?? '').trim().toLowerCase();
  if (s === 'active' || s === 'pending' || s === 'moved' || s === 'deleted') {
    return s;
  }
  return 'pending';
}

function normalizeCfSslStatus(raw?: string | null): CloudflareCustomSslStatus {
  const s = (raw ?? '').trim().toLowerCase();
  if (
    s === 'active' ||
    s === 'pending_validation' ||
    s === 'pending_issuance' ||
    s === 'pending_deployment' ||
    s === 'initializing'
  ) {
    return s;
  }
  return 'pending_validation';
}

export function extractCloudflareValidationErrors(
  item?: CloudflareCustomHostnameApiObject | null
): string | null {
  if (!item) return null;
  const messages: string[] = [];

  if (Array.isArray(item.ssl?.validation_errors)) {
    for (const err of item.ssl.validation_errors) {
      if (typeof err === 'string' && err.trim()) {
        messages.push(err.trim());
      } else if (err && typeof err === 'object' && typeof err.message === 'string' && err.message.trim()) {
        messages.push(err.message.trim());
      }
    }
  }

  if (Array.isArray(item.verification_errors)) {
    for (const err of item.verification_errors) {
      if (typeof err === 'string' && err.trim()) {
        messages.push(err.trim());
      }
    }
  }

  if (messages.length === 0) return null;
  return Array.from(new Set(messages)).join(' · ');
}

export interface CloudflareCustomHostnameSyncResult {
  configured: boolean;
  ok: boolean;
  zoneId: string;
  customHostnameId: string | null;
  hostnameStatus: CloudflareCustomHostnameStatus;
  sslStatus: CloudflareCustomSslStatus;
  sslError: string | null;
  action: 'created' | 'synced_existing' | 'refreshed' | 'skipped_unconfigured' | 'failed';
}

/**
 * Registers or refreshes a custom domain in Cloudflare for SaaS (Custom Hostnames API v4)
 * using HTTP Validation (`ssl.method = "http"`, DV, TLS 1.2+) on the zone matching `record.cnameTarget`.
 * Captures `ssl.validation_errors` and `verification_errors` into `sslError` for UI diagnostics.
 */
export async function provisionOrSyncCloudflareCustomHostname(
  record: CustomDomainRecord,
  options?: {
    overrideEnv?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
  }
): Promise<CloudflareCustomHostnameSyncResult> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const cfg = await resolveCloudflareSaasConfig(options?.overrideEnv);
  const zoneId = resolveZoneIdForCnameTarget(record.cnameTarget, cfg);

  if (!cfg.apiToken) {
    return {
      configured: false,
      ok: false,
      zoneId,
      customHostnameId: record.cloudflareCustomHostnameId ?? null,
      hostnameStatus: 'unconfigured',
      sslStatus: 'unconfigured',
      sslError: null,
      action: 'skipped_unconfigured',
    };
  }

  const normalizedHost = normalizeCustomHostname(record.hostname);
  if (!normalizedHost || !isValidCloudflareHexId(zoneId)) {
    return {
      configured: true,
      ok: false,
      zoneId,
      customHostnameId: null,
      hostnameStatus: 'error',
      sslStatus: 'error',
      sslError: 'Zone ID atau hostname kustom tidak valid.',
      action: 'failed',
    };
  }

  const authHeaders: Record<string, string> = {
    Authorization: `Bearer ${cfg.apiToken}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  try {
    // 1. If we already have a customHostnameId in the same zone, refresh via GET /:id first
    if (
      record.cloudflareCustomHostnameId &&
      isValidCloudflareHexId(record.cloudflareCustomHostnameId.replace(/-/g, '')) &&
      (!record.cloudflareZoneId || record.cloudflareZoneId === zoneId)
    ) {
      const getByIdUrl = `${CLOUDFLARE_API_V4_BASE}/zones/${zoneId}/custom_hostnames/${encodeURIComponent(
        record.cloudflareCustomHostnameId
      )}`;
      const getRes = await fetchImpl(getByIdUrl, {
        method: 'GET',
        headers: authHeaders,
      });
      if (getRes.ok) {
        const getJson = (await getRes.json()) as CloudflareApiEnvelope<CloudflareCustomHostnameApiObject>;
        if (getJson.success && getJson.result?.id) {
          return {
            configured: true,
            ok: true,
            zoneId,
            customHostnameId: getJson.result.id,
            hostnameStatus: normalizeCfHostnameStatus(getJson.result.status),
            sslStatus: normalizeCfSslStatus(getJson.result.ssl?.status),
            sslError: extractCloudflareValidationErrors(getJson.result),
            action: 'refreshed',
          };
        }
      }
    }

    // 2. Otherwise, check if the hostname already exists in this Cloudflare zone via GET ?hostname=<host>
    const listUrl = `${CLOUDFLARE_API_V4_BASE}/zones/${zoneId}/custom_hostnames?hostname=${encodeURIComponent(
      normalizedHost
    )}`;
    const listRes = await fetchImpl(listUrl, {
      method: 'GET',
      headers: authHeaders,
    });
    if (listRes.ok) {
      const listJson = (await listRes.json()) as CloudflareApiEnvelope<CloudflareCustomHostnameApiObject[]>;
      const existing = Array.isArray(listJson.result)
        ? listJson.result.find(
            (item) => (item.hostname ?? '').toLowerCase() === normalizedHost
          )
        : undefined;
      if (existing?.id) {
        return {
          configured: true,
          ok: true,
          zoneId,
          customHostnameId: existing.id,
          hostnameStatus: normalizeCfHostnameStatus(existing.status),
          sslStatus: normalizeCfSslStatus(existing.ssl?.status),
          sslError: extractCloudflareValidationErrors(existing),
          action: 'synced_existing',
        };
      }
    }

    // 3. Create new Custom Hostname with HTTP Validation (`method: "http"`, DV, min_tls_version: "1.2")
    const createUrl = `${CLOUDFLARE_API_V4_BASE}/zones/${zoneId}/custom_hostnames`;
    const createRes = await fetchImpl(createUrl, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        hostname: normalizedHost,
        ssl: {
          method: 'http',
          type: 'dv',
          settings: {
            http2: 'on',
            min_tls_version: '1.2',
            tls_1_3: 'on',
          },
        },
      }),
    });

    const createJson = (await createRes.json()) as CloudflareApiEnvelope<CloudflareCustomHostnameApiObject>;
    if (createRes.ok && createJson.success && createJson.result?.id) {
      return {
        configured: true,
        ok: true,
        zoneId,
        customHostnameId: createJson.result.id,
        hostnameStatus: normalizeCfHostnameStatus(createJson.result.status),
        sslStatus: normalizeCfSslStatus(createJson.result.ssl?.status),
        sslError: extractCloudflareValidationErrors(createJson.result),
        action: 'created',
      };
    }

    const apiErrMsg =
      createJson.errors?.map((e) => e.message).filter(Boolean).join(' · ') ||
      `Cloudflare Custom Hostnames API HTTP ${createRes.status}`;

    return {
      configured: true,
      ok: false,
      zoneId,
      customHostnameId: record.cloudflareCustomHostnameId ?? null,
      hostnameStatus: 'error',
      sslStatus: 'error',
      sslError: apiErrMsg,
      action: 'failed',
    };
  } catch (err) {
    return {
      configured: true,
      ok: false,
      zoneId,
      customHostnameId: record.cloudflareCustomHostnameId ?? null,
      hostnameStatus: 'error',
      sslStatus: 'error',
      sslError: err instanceof Error ? err.message : 'Gagal menghubungi Cloudflare Custom Hostnames API.',
      action: 'failed',
    };
  }
}

/**
 * Deletes a Custom Hostname (and its issued SSL certificate) from Cloudflare for SaaS
 * so the free 100 custom hostnames quota per zone is never wasted by deleted domains or purged sites.
 */
export async function deleteCloudflareCustomHostname(
  target: {
    hostname: string;
    cnameTarget?: string | null;
    cloudflareCustomHostnameId?: string | null;
    cloudflareZoneId?: string | null;
  },
  options?: {
    overrideEnv?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
  }
): Promise<{ configured: boolean; deleted: boolean; zoneId: string; deletedId: string | null }> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const cfg = await resolveCloudflareSaasConfig(options?.overrideEnv);
  const zoneId =
    target.cloudflareZoneId && isValidCloudflareHexId(target.cloudflareZoneId)
      ? target.cloudflareZoneId.trim().toLowerCase()
      : resolveZoneIdForCnameTarget(target.cnameTarget ?? DEFAULT_CUSTOM_CNAME_TARGET, cfg);

  if (!cfg.apiToken) {
    return { configured: false, deleted: false, zoneId, deletedId: null };
  }

  const authHeaders: Record<string, string> = {
    Authorization: `Bearer ${cfg.apiToken}`,
    Accept: 'application/json',
  };

  try {
    let idToDelete = target.cloudflareCustomHostnameId?.trim() || null;

    if (!idToDelete) {
      const normalizedHost = normalizeCustomHostname(target.hostname);
      if (normalizedHost) {
        const listUrl = `${CLOUDFLARE_API_V4_BASE}/zones/${zoneId}/custom_hostnames?hostname=${encodeURIComponent(
          normalizedHost
        )}`;
        const listRes = await fetchImpl(listUrl, {
          method: 'GET',
          headers: authHeaders,
        });
        if (listRes.ok) {
          const listJson = (await listRes.json()) as CloudflareApiEnvelope<CloudflareCustomHostnameApiObject[]>;
          const matched = Array.isArray(listJson.result)
            ? listJson.result.find(
                (item) => (item.hostname ?? '').toLowerCase() === normalizedHost
              )
            : undefined;
          if (matched?.id) {
            idToDelete = matched.id;
          }
        }
      }
    }

    if (!idToDelete) {
      return { configured: true, deleted: false, zoneId, deletedId: null };
    }

    const delUrl = `${CLOUDFLARE_API_V4_BASE}/zones/${zoneId}/custom_hostnames/${encodeURIComponent(
      idToDelete
    )}`;
    const delRes = await fetchImpl(delUrl, {
      method: 'DELETE',
      headers: authHeaders,
    });

    return {
      configured: true,
      deleted: delRes.ok || delRes.status === 404,
      zoneId,
      deletedId: idToDelete,
    };
  } catch {
    return { configured: true, deleted: false, zoneId, deletedId: null };
  }
}

/**
 * Bulk-cleans all Cloudflare Custom Hostnames attached to a site (used when permanently
 * purging a site from Recycle Bin or when a 14-day Worker Cron purge runs).
 */
export async function cleanupSiteCloudflareCustomHostnames(
  customDomains: CustomDomainRecord[] | undefined | null,
  options?: {
    overrideEnv?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
  }
): Promise<number> {
  if (!Array.isArray(customDomains) || customDomains.length === 0) return 0;
  let deletedCount = 0;
  for (const dom of customDomains) {
    const res = await deleteCloudflareCustomHostname(dom, options);
    if (res.deleted) {
      deletedCount += 1;
    }
  }
  return deletedCount;
}

