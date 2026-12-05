import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  CURRENT_LEGAL_VERSION,
  findValidLegalConsentRecord,
  isValidConsentEmail,
  normalizeConsentEmail,
  upsertLegalConsentRecord,
} from '@/lib/legalConsent';
import {
  findLegalConsentFromCloudflareEdge,
  readWorkspaceStore,
  saveLegalConsentToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type { LegalConsentRecord } from '@/lib/types';

export async function GET(req: NextRequest) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk memeriksa status persetujuan hukum.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const emailParam = req.nextUrl.searchParams.get('email') ?? '';
  const requestedEmail = normalizeConsentEmail(emailParam || actor.email);
  if (!isValidConsentEmail(requestedEmail)) {
    return NextResponse.json(
      { error: 'Parameter email SSO tidak valid.' },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const actorEmail = normalizeConsentEmail(actor.email);
  if (!actor.isLocalPreviewFallback && requestedEmail !== actorEmail) {
    return NextResponse.json(
      { error: 'Anda hanya dapat memeriksa status persetujuan hukum akun Anda sendiri.' },
      { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  const store = readWorkspaceStore();
  const edgeRecord = await findLegalConsentFromCloudflareEdge(
    requestedEmail,
    CURRENT_LEGAL_VERSION
  );
  const record =
    edgeRecord ??
    findValidLegalConsentRecord(
      store.legalConsents,
      requestedEmail,
      CURRENT_LEGAL_VERSION
    );

  return NextResponse.json(
    {
      hasAccepted: Boolean(record),
      legalVersion: CURRENT_LEGAL_VERSION,
      record,
    },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mencatat persetujuan hukum.' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const body = (await req.json()) as {
      email?: unknown;
      acceptedTerms?: unknown;
      acceptedPrivacy?: unknown;
      scrolledToBottom?: unknown;
      source?: unknown;
    };

    const actorEmail = normalizeConsentEmail(actor.email);
    const requestedEmail =
      typeof body.email === 'string' && body.email.trim()
        ? normalizeConsentEmail(body.email)
        : actorEmail;

    if (!isValidConsentEmail(requestedEmail)) {
      return NextResponse.json(
        { error: 'Email akun SSO tidak valid untuk mencatat persetujuan hukum.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (!actor.isLocalPreviewFallback && requestedEmail !== actorEmail) {
      return NextResponse.json(
        { error: 'Anda tidak dapat mencatat persetujuan hukum atas nama akun lain.' },
        { status: 403, headers: { 'Cache-Control': 'private, no-store' } }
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
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const source: LegalConsentRecord['source'] =
      body.source === 'sso_onboarding' ? 'sso_onboarding' : 'create_site';

    const record: LegalConsentRecord = {
      email: actor.isLocalPreviewFallback ? requestedEmail : actorEmail,
      legalVersion: CURRENT_LEGAL_VERSION,
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedAt: new Date().toISOString(),
      source,
    };

    const store = readWorkspaceStore();
    store.legalConsents = upsertLegalConsentRecord(store.legalConsents, record);
    writeWorkspaceStore(store);
    await saveLegalConsentToCloudflareEdge(record);

    return NextResponse.json(
      { ok: true, legalVersion: CURRENT_LEGAL_VERSION, record },
      { status: 201, headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json(
      { error: 'Payload JSON persetujuan hukum tidak valid.' },
      { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}
