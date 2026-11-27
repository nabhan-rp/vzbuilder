import { NextRequest, NextResponse } from 'next/server';
import {
  CURRENT_LEGAL_VERSION,
  findValidLegalConsentRecord,
  isValidConsentEmail,
  normalizeConsentEmail,
  upsertLegalConsentRecord,
} from '@/lib/legalConsent';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';
import type { LegalConsentRecord } from '@/lib/types';

export async function GET(req: NextRequest) {
  const emailParam = req.nextUrl.searchParams.get('email') ?? '';
  const email = normalizeConsentEmail(emailParam);
  if (!isValidConsentEmail(email)) {
    return NextResponse.json(
      { error: 'Parameter email SSO tidak valid.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const store = readWorkspaceStore();
  const record = findValidLegalConsentRecord(
    store.legalConsents,
    email,
    CURRENT_LEGAL_VERSION
  );

  return NextResponse.json(
    {
      hasAccepted: Boolean(record),
      legalVersion: CURRENT_LEGAL_VERSION,
      record,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: unknown;
      acceptedTerms?: unknown;
      acceptedPrivacy?: unknown;
      scrolledToBottom?: unknown;
      source?: unknown;
    };

    const email = typeof body.email === 'string' ? normalizeConsentEmail(body.email) : '';
    if (!isValidConsentEmail(email)) {
      return NextResponse.json(
        { error: 'Email akun SSO tidak valid untuk mencatat persetujuan hukum.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (
      body.acceptedTerms !== true ||
      body.acceptedPrivacy !== true ||
      body.scrolledToBottom !== true
    ) {
      return NextResponse.json(
        {
          error:
            'Anda wajib menggulir Syarat & Ketentuan serta Kebijakan Privasi sampai akhir lalu mencentang persetujuan terlebih dahulu.',
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const source: LegalConsentRecord['source'] =
      body.source === 'sso_onboarding' ? 'sso_onboarding' : 'create_site';

    const record: LegalConsentRecord = {
      email,
      legalVersion: CURRENT_LEGAL_VERSION,
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedAt: new Date().toISOString(),
      source,
    };

    const store = readWorkspaceStore();
    store.legalConsents = upsertLegalConsentRecord(store.legalConsents, record);
    writeWorkspaceStore(store);

    return NextResponse.json(
      { ok: true, legalVersion: CURRENT_LEGAL_VERSION, record },
      { status: 201, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Payload JSON persetujuan hukum tidak valid.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
