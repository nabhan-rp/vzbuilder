import type { CustomDomainDnsSnapshot, CustomDomainRecord } from './types';

export const DEFAULT_CUSTOM_CNAME_TARGET = 'cname.vz.gay';

export const ALLOWED_CUSTOM_CNAME_TARGETS = [
  'cname.vz.gay',
  'cname.jajanserver.web.id',
] as const;

export type AllowedCustomCnameTarget = (typeof ALLOWED_CUSTOM_CNAME_TARGETS)[number];

export const CUSTOM_CNAME_TARGET_OPTIONS: ReadonlyArray<{
  value: AllowedCustomCnameTarget;
  labelId: string;
  labelEn: string;
}> = [
  {
    value: 'cname.vz.gay',
    labelId: 'cname.vz.gay (Default — VZ Gay Edge)',
    labelEn: 'cname.vz.gay (Default — VZ Gay Edge)',
  },
  {
    value: 'cname.jajanserver.web.id',
    labelId: 'cname.jajanserver.web.id (JajanServer Web Edge)',
    labelEn: 'cname.jajanserver.web.id (JajanServer Web Edge)',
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
 * CNAME routing target (`cname.vz.gay`, `cname.jajanserver.web.id`,
 * or apex CNAME flattening A record).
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
      lowered.endsWith('.vz.gay') ||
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
    message = `Belum ditemukan record TXT (${record.txtHost}) maupun CNAME → ${record.cnameTarget}. Tunggu propagasi DNS 1–15 menit lalu uji ulang.`;
  } else if (!txtVerified) {
    message = `CNAME sudah mengarah benar, tetapi record TXT "${record.verificationToken}" pada ${record.txtHost} belum terbaca.`;
  } else {
    message = `Kepemilikan TXT terverifikasi, tetapi record CNAME ${record.hostname} → ${record.cnameTarget} belum terbaca.`;
  }

  return {
    verified,
    txtVerified,
    cnameVerified,
    dnsSnapshot,
    message,
  };
}
