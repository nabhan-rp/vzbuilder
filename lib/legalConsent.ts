import {
  readScopedLocalStorage,
  STORAGE_KEY_LEGAL_CONSENTS,
  writeScopedLocalStorage,
} from './scopedStorage';
import type { LegalConsentRecord } from './types';

export const CURRENT_LEGAL_VERSION = '2026-11-26';

export function normalizeConsentEmail(rawEmail: string): string {
  return rawEmail
    .replace(/[\r\n\0]/g, '')
    .trim()
    .toLowerCase()
    .slice(0, 120);
}

export function isValidConsentEmail(email: string): boolean {
  const normalized = normalizeConsentEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function findValidLegalConsentRecord(
  consents: LegalConsentRecord[] | undefined,
  email: string,
  requiredVersion: string = CURRENT_LEGAL_VERSION
): LegalConsentRecord | null {
  if (!Array.isArray(consents) || consents.length === 0) return null;
  const target = normalizeConsentEmail(email);
  if (!target) return null;

  const match = consents.find(
    (entry) =>
      normalizeConsentEmail(entry.email) === target &&
      entry.legalVersion === requiredVersion &&
      entry.acceptedTerms &&
      entry.acceptedPrivacy
  );
  return match ?? null;
}

export function upsertLegalConsentRecord(
  consents: LegalConsentRecord[] | undefined,
  record: LegalConsentRecord
): LegalConsentRecord[] {
  const list = Array.isArray(consents) ? [...consents] : [];
  const normalizedEmail = normalizeConsentEmail(record.email);
  const normalizedRecord: LegalConsentRecord = {
    ...record,
    email: normalizedEmail,
  };

  const existingIdx = list.findIndex(
    (item) => normalizeConsentEmail(item.email) === normalizedEmail
  );
  if (existingIdx >= 0) {
    list[existingIdx] = normalizedRecord;
    return list;
  }
  return [normalizedRecord, ...list].slice(0, 2000);
}

/**
 * Computes Windows-installer EULA scroll progress and bottom lock release.
 * Unlocks the checkbox only once the user scrolls to the bottom (within tolerance).
 */
export function evaluateScrollToBottomState(metrics: {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
  thresholdPx?: number;
}): {
  progressPct: number;
  reachedBottom: boolean;
} {
  const threshold = metrics.thresholdPx ?? 16;
  const maxScrollable = Math.max(0, metrics.scrollHeight - metrics.clientHeight);
  if (maxScrollable <= threshold) {
    return { progressPct: 100, reachedBottom: true };
  }
  const clampedTop = Math.max(0, Math.min(maxScrollable, metrics.scrollTop));
  const remaining = maxScrollable - clampedTop;
  const reachedBottom = remaining <= threshold;
  const progressPct = reachedBottom
    ? 100
    : Math.min(99, Math.max(0, Math.round((clampedTop / maxScrollable) * 100)));

  return { progressPct, reachedBottom };
}

export function readCachedLegalConsent(email: string): LegalConsentRecord | null {
  if (typeof window === 'undefined') return null;
  const target = normalizeConsentEmail(email);
  if (!target) return null;

  try {
    const raw = readScopedLocalStorage(STORAGE_KEY_LEGAL_CONSENTS);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, LegalConsentRecord>;
    const candidate = parsed?.[target];
    if (!candidate) return null;
    if (
      candidate.legalVersion === CURRENT_LEGAL_VERSION &&
      candidate.acceptedTerms &&
      candidate.acceptedPrivacy
    ) {
      return candidate;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedLegalConsent(record: LegalConsentRecord): void {
  if (typeof window === 'undefined') return;
  const target = normalizeConsentEmail(record.email);
  if (!target) return;

  try {
    const raw = readScopedLocalStorage(STORAGE_KEY_LEGAL_CONSENTS);
    const current = raw ? (JSON.parse(raw) as Record<string, LegalConsentRecord>) : {};
    current[target] = { ...record, email: target };
    writeScopedLocalStorage(STORAGE_KEY_LEGAL_CONSENTS, JSON.stringify(current));
  } catch {
    // ignore storage quota / private mode errors
  }
}
