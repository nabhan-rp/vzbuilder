import { readWorkspaceStore, writeWorkspaceStore } from './serverStore';
import type { AbuseReportRecord } from './types';

export const ABUSE_TICKET_ID_REGEX = /^VZB-\d{4}-[A-F0-9]{6}$/;
export const ABUSE_KV_PREFIX = 'abuse:ticket:';
export const ABUSE_KV_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days

export function isValidAbuseTicketId(ticketId: string): boolean {
  return ABUSE_TICKET_ID_REGEX.test(ticketId.trim());
}

interface CloudflareD1PreparedLike {
  bind(...values: unknown[]): CloudflareD1PreparedLike;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

interface CloudflareD1Like {
  prepare(query: string): CloudflareD1PreparedLike;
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
  db: CloudflareD1Like | null;
  kv: CloudflareKvLike | null;
}> {
  try {
    const cf = await import('@opennextjs/cloudflare');
    if (typeof cf.getCloudflareContext === 'function') {
      const ctx = await cf.getCloudflareContext({ async: true });
      const env = ctx?.env as Record<string, unknown> | undefined;
      const dbCandidate = env?.BUILDER_DB as CloudflareD1Like | undefined;
      const kvCandidate = env?.TENANT_ROUTING_KV as CloudflareKvLike | undefined;
      const db =
        dbCandidate && typeof dbCandidate.prepare === 'function' ? dbCandidate : null;
      const kv =
        kvCandidate &&
        typeof kvCandidate.put === 'function' &&
        typeof kvCandidate.get === 'function' &&
        typeof kvCandidate.list === 'function' &&
        typeof kvCandidate.delete === 'function'
          ? kvCandidate
          : null;
      return { db, kv };
    }
  } catch {
    // Running outside Cloudflare Workers runtime
  }
  return { db: null, kv: null };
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
  const { db, kv } = await getCloudflareAbuseBindings();

  // 1. Prefer Cloudflare D1 (`abuse_reports` table) when bound
  if (db) {
    try {
      await db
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
      // Fall through to KV or local fallback if table not migrated yet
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
  const { db, kv } = await getCloudflareAbuseBindings();

  if (db) {
    try {
      const result = await db
        .prepare(
          'SELECT ticket_id, category, target_url, reporter_email, details, submitted_at FROM abuse_reports ORDER BY submitted_at DESC LIMIT 250'
        )
        .all<Record<string, unknown>>();
      const reports = (result.results ?? [])
        .map(normalizeReportRow)
        .filter((item): item is AbuseReportRecord => item !== null);
      return { reports: sortReportsDescending(reports), backend: 'd1' };
    } catch {
      // Fall through to KV or local store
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

  const { db, kv } = await getCloudflareAbuseBindings();

  if (db) {
    try {
      const res = await db
        .prepare('DELETE FROM abuse_reports WHERE ticket_id = ?')
        .bind(ticketId)
        .run();
      const changes = typeof res.meta?.changes === 'number' ? res.meta.changes : 1;
      return { deleted: changes > 0, backend: 'd1' };
    } catch {
      // Fall through to KV or local store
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
