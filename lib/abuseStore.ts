import { getActiveCloudflareEnv } from './cloudflareContext';
import {
  ensureModerationShardSchema,
  extractMultiD1Bindings,
  getModerationDbPair,
  type D1DatabaseLike,
} from './d1Router';
import {
  getCloudflareBindings,
  readWorkspaceStore,
  resolveBindingsD1,
  writeWorkspaceStore,
} from './serverStore';
import type { AbuseReportRecord } from './types';

export const ABUSE_TICKET_ID_REGEX = /^VZB-\d{4}-[A-F0-9]{6}$/;
export const ABUSE_KV_PREFIX = 'abuse:ticket:';
export const ABUSE_KV_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days

export function isValidAbuseTicketId(ticketId: string): boolean {
  return ABUSE_TICKET_ID_REGEX.test(ticketId.trim());
}

interface CloudflareKvLike {
  get(key: string, type?: 'text' | 'json'): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
  list(options?: { prefix?: string; limit?: number }): Promise<{
    keys: Array<{ name: string }>;
  }>;
}

async function getCloudflareAbuseBindings(): Promise<{
  primaryDb: D1DatabaseLike | null;
  fallbackDb: D1DatabaseLike | null;
  kv: CloudflareKvLike | null;
}> {
  // Respect test binding overrides when active
  const serverBindings = await getCloudflareBindings();
  const serverD1 = resolveBindingsD1(serverBindings);
  const serverModPair = getModerationDbPair(serverD1);
  if (serverModPair.primary || serverBindings.kv) {
    return {
      primaryDb: serverModPair.primary,
      fallbackDb: serverModPair.fallback,
      kv: serverBindings.kv as CloudflareKvLike | null,
    };
  }

  const env = await getActiveCloudflareEnv();
  if (!env) {
    return { primaryDb: null, fallbackDb: null, kv: null };
  }
  const d1 = extractMultiD1Bindings(env);
  const modPair = getModerationDbPair(d1);
  const kvCandidate = env.TENANT_ROUTING_KV as CloudflareKvLike | undefined;
  const kv =
    kvCandidate &&
    typeof kvCandidate.put === 'function' &&
    typeof kvCandidate.get === 'function' &&
    typeof kvCandidate.list === 'function' &&
    typeof kvCandidate.delete === 'function'
      ? kvCandidate
      : null;
  return { primaryDb: modPair.primary, fallbackDb: modPair.fallback, kv };
}

function normalizeReportRow(row: Record<string, unknown>): AbuseReportRecord | null {
  const ticketId = String(row.ticket_id ?? row.ticketId ?? '').trim();
  if (!ticketId) return null;
  return {
    ticketId,
    category: String(row.category ?? 'other'),
    targetUrl: String(row.target_url ?? row.targetUrl ?? ''),
    reporterEmail: String(row.reporter_email ?? row.reporterEmail ?? ''),
    details: String(row.details ?? ''),
    submittedAt: String(row.submitted_at ?? row.submittedAt ?? new Date().toISOString()),
  };
}

function sortReportsDescending(reports: AbuseReportRecord[]): AbuseReportRecord[] {
  return [...reports].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export async function saveAbuseReportRecord(
  record: AbuseReportRecord
): Promise<'d1' | 'kv' | 'local'> {
  const { primaryDb, kv } = await getCloudflareAbuseBindings();

  // 1. Prefer Cloudflare D1 (`BUILDER_MODERATION_DB` -> fallback `BUILDER_DB`) with Auto-DDL
  if (primaryDb) {
    try {
      await ensureModerationShardSchema(primaryDb);
      await primaryDb
        .prepare(
          'INSERT INTO abuse_reports (ticket_id, category, target_url, reporter_email, details, submitted_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .bind(
          record.ticketId,
          record.category,
          record.targetUrl,
          record.reporterEmail,
          record.details,
          record.submittedAt
        )
        .run();
      return 'd1';
    } catch {
      // Fall through to KV or local fallback
    }
  }

  // 2. Fallback to Cloudflare KV (90-day TTL) when bound
  if (kv) {
    try {
      await kv.put(`${ABUSE_KV_PREFIX}${record.ticketId}`, JSON.stringify(record), {
        expirationTtl: ABUSE_KV_TTL_SECONDS,
      });
      return 'kv';
    } catch {
      // Fall through to local/memory fallback
    }
  }

  // 3. Local filesystem / isolate memory fallback
  const store = readWorkspaceStore();
  store.abuseReports.unshift(record);
  store.abuseReports = store.abuseReports.slice(0, 250);
  writeWorkspaceStore(store);
  return 'local';
}

export async function listAbuseReportRecords(): Promise<{
  reports: AbuseReportRecord[];
  backend: 'd1' | 'kv' | 'local';
}> {
  const { primaryDb, fallbackDb, kv } = await getCloudflareAbuseBindings();

  const dbsToRead: D1DatabaseLike[] = [];
  if (fallbackDb) dbsToRead.push(fallbackDb);
  if (primaryDb && !dbsToRead.includes(primaryDb)) dbsToRead.push(primaryDb);

  if (dbsToRead.length > 0) {
    const byTicket = new Map<string, AbuseReportRecord>();
    let anyOk = false;
    for (const db of dbsToRead) {
      try {
        await ensureModerationShardSchema(db);
        const result = await db
          .prepare(
            'SELECT ticket_id, category, target_url, reporter_email, details, submitted_at FROM abuse_reports ORDER BY submitted_at DESC LIMIT 250'
          )
          .all<Record<string, unknown>>();
        for (const row of result.results ?? []) {
          const normalized = normalizeReportRow(row);
          if (normalized) byTicket.set(normalized.ticketId, normalized);
        }
        anyOk = true;
      } catch {
        // Non-fatal per shard
      }
    }
    if (anyOk) {
      return {
        reports: sortReportsDescending(Array.from(byTicket.values())).slice(0, 250),
        backend: 'd1',
      };
    }
  }

  if (kv) {
    try {
      const listed = await kv.list({ prefix: ABUSE_KV_PREFIX, limit: 250 });
      const fetched = await Promise.all(
        listed.keys.map(async (entry) => {
          const val = await kv.get(entry.name, 'json');
          if (val && typeof val === 'object') {
            return normalizeReportRow(val as Record<string, unknown>);
          }
          return null;
        })
      );
      const reports = fetched.filter((item): item is AbuseReportRecord => item !== null);
      return { reports: sortReportsDescending(reports), backend: 'kv' };
    } catch {
      // Fall through to local store
    }
  }

  const store = readWorkspaceStore();
  return {
    reports: sortReportsDescending(store.abuseReports ?? []),
    backend: 'local',
  };
}

export async function deleteAbuseReportRecord(
  rawTicketId: string
): Promise<{ deleted: boolean; backend: 'd1' | 'kv' | 'local' }> {
  const ticketId = rawTicketId.trim();
  if (!isValidAbuseTicketId(ticketId)) {
    return { deleted: false, backend: 'local' };
  }

  const { primaryDb, fallbackDb, kv } = await getCloudflareAbuseBindings();
  const dbsToDelete: D1DatabaseLike[] = [];
  if (primaryDb) dbsToDelete.push(primaryDb);
  if (fallbackDb && !dbsToDelete.includes(fallbackDb)) dbsToDelete.push(fallbackDb);

  if (dbsToDelete.length > 0) {
    let deletedAny = false;
    let ranOk = false;
    for (const db of dbsToDelete) {
      try {
        await ensureModerationShardSchema(db);
        const res = await db
          .prepare('DELETE FROM abuse_reports WHERE ticket_id = ?')
          .bind(ticketId)
          .run();
        const changes = typeof res.meta?.changes === 'number' ? res.meta.changes : 1;
        if (changes > 0) deletedAny = true;
        ranOk = true;
      } catch {
        // Non-fatal per shard
      }
    }
    if (ranOk) {
      return { deleted: deletedAny, backend: 'd1' };
    }
  }

  if (kv) {
    try {
      const existing = await kv.get(`${ABUSE_KV_PREFIX}${ticketId}`, 'text');
      if (!existing) {
        return { deleted: false, backend: 'kv' };
      }
      await kv.delete(`${ABUSE_KV_PREFIX}${ticketId}`);
      return { deleted: true, backend: 'kv' };
    } catch {
      // Fall through to local store
    }
  }

  const store = readWorkspaceStore();
  const before = store.abuseReports.length;
  store.abuseReports = store.abuseReports.filter((r) => r.ticketId !== ticketId);
  const deleted = store.abuseReports.length < before;
  if (deleted) {
    writeWorkspaceStore(store);
  }
  return { deleted, backend: 'local' };
}
