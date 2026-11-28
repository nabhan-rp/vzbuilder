import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { findDuplicateMediaByHash } from '@/lib/mediaManager';
import { isSoftDeleted } from '@/lib/recycleBin';
import { hydrateMediaStoreFromEdge } from '@/lib/serverStore';

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk memeriksa aset media.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as {
      sha256?: string;
      filename?: string;
    };
    const sha256 = String(body.sha256 ?? '').trim().toLowerCase();
    const filename = String(body.filename ?? '').trim().slice(0, 120);

    if (!/^[a-f0-9]{64}$/.test(sha256)) {
      return NextResponse.json(
        { error: 'Hash SHA-256 tidak valid.' },
        { status: 400 }
      );
    }

    const callerEmail = actor.email.trim().toLowerCase();
    const store = await hydrateMediaStoreFromEdge(callerEmail);
    const ownerActiveMedia = (store.media ?? []).filter(
      (m) =>
        !isSoftDeleted(m) &&
        (m.ownerEmail || 'owner@vz.gay').trim().toLowerCase() === callerEmail
    );

    const match = findDuplicateMediaByHash(ownerActiveMedia, sha256, filename);

    if (!match) {
      return NextResponse.json({ duplicate: false });
    }

    return NextResponse.json({
      duplicate: true,
      matchKind: match.kind,
      existingAsset: match.existingAsset,
      folderPath: match.folderPath,
      messageId: match.messageId,
      messageEn: match.messageEn,
    });
  } catch {
    return NextResponse.json(
      { error: 'Gagal memeriksa hash file.' },
      { status: 400 }
    );
  }
}
