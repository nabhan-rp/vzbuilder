import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import { validateCollaboratorSsoEmail } from '@/lib/collabEngine';
import {
  buildNonPublicSecurityHeaders,
  isMediaReferencedByAnyPublishedSite,
} from '@/lib/mediaDeliverySecurity';
import {
  ensurePublicMediaMirrorInR2,
  hydrateMediaStoreFromEdge,
  hydrateWorkspaceStoreFromEdge,
  revokePublicMediaMirrorInR2,
  syncMediaToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type { MediaAssetShareEntry, MediaAssetVisibility } from '@/lib/types';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengatur berbagi aset.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const store = await hydrateMediaStoreFromEdge(actor.email);
    const mediaList = store.media ?? [];
    const index = mediaList.findIndex((m) => m.id === id && !m.deletedAt);
    if (index === -1) {
      return NextResponse.json({ error: 'Aset media tidak ditemukan.' }, { status: 404 });
    }

    const asset = mediaList[index];
    const ownerEmail = (asset.ownerEmail || 'owner@vz.gay').trim().toLowerCase();
    if (ownerEmail !== actor.email.trim().toLowerCase()) {
      return NextResponse.json(
        { error: 'Akses ditolak. Hanya pemilik aset yang dapat mengatur izin berbagi.' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as {
      action?: 'add_recipient' | 'remove_recipient' | 'set_visibility';
      email?: string;
      role?: 'view' | 'use';
      visibility?: MediaAssetVisibility;
    };

    const currentShared = Array.isArray(asset.sharedWith) ? [...asset.sharedWith] : [];
    let nextShared = currentShared;
    let nextVisibility: MediaAssetVisibility = asset.visibility ?? 'private';

    if (body.action === 'set_visibility') {
      if (
        body.visibility === 'private' ||
        body.visibility === 'shared' ||
        body.visibility === 'public_site'
      ) {
        nextVisibility = body.visibility;
      }
    } else if (body.action === 'add_recipient') {
      const validation = validateCollaboratorSsoEmail(body.email || '');
      if (!validation.valid) {
        return NextResponse.json(
          { error: validation.errorMessage ?? 'Email SSO penerima tidak valid.' },
          { status: 400 }
        );
      }
      if (validation.normalizedEmail === ownerEmail) {
        return NextResponse.json(
          { error: 'Tidak perlu membagikan aset ke email Anda sendiri.' },
          { status: 400 }
        );
      }

      const role: 'view' | 'use' = body.role === 'view' ? 'view' : 'use';
      const entry: MediaAssetShareEntry = {
        email: validation.normalizedEmail,
        role,
        sharedAt: new Date().toISOString(),
        sharedBy: ownerEmail,
      };
      const existingIdx = nextShared.findIndex(
        (s) => s.email.toLowerCase() === validation.normalizedEmail
      );
      if (existingIdx >= 0) {
        nextShared[existingIdx] = entry;
      } else {
        nextShared.push(entry);
      }
      if (nextVisibility === 'private') {
        nextVisibility = 'shared';
      }
    } else if (body.action === 'remove_recipient') {
      const targetEmail = (body.email || '').trim().toLowerCase();
      nextShared = nextShared.filter((s) => s.email.toLowerCase() !== targetEmail);
      if (nextShared.length === 0 && nextVisibility === 'shared') {
        nextVisibility = 'private';
      }
    } else {
      return NextResponse.json({ error: 'Aksi berbagi tidak dikenal.' }, { status: 400 });
    }

    const updatedAsset = {
      ...asset,
      visibility: nextVisibility,
      sharedWith: nextShared,
      updatedAt: new Date().toISOString(),
    };

    const syncResult = await syncMediaToCloudflareEdge(updatedAsset);
    if (syncResult.cloudRequired && !syncResult.persisted) {
      return NextResponse.json(
        { error: 'Gagal menyimpan pengaturan berbagi aset ke database cloud (D1/KV).' },
        { status: 503 }
      );
    }

    if (updatedAsset.visibility === 'private') {
      await revokePublicMediaMirrorInR2(updatedAsset.id).catch(() => {});
    } else if (body.action === 'set_visibility') {
      const workspace = await hydrateWorkspaceStoreFromEdge();
      if (isMediaReferencedByAnyPublishedSite(updatedAsset.id, workspace.sites)) {
        await ensurePublicMediaMirrorInR2(updatedAsset).catch(() => {});
      } else {
        await revokePublicMediaMirrorInR2(updatedAsset.id).catch(() => {});
      }
    }

    mediaList[index] = updatedAsset;
    store.media = mediaList;
    writeWorkspaceStore(store);

    return NextResponse.json(
      { ok: true, asset: updatedAsset },
      { headers: buildNonPublicSecurityHeaders() }
    );
  } catch {
    return NextResponse.json({ error: 'Gagal memperbarui pengaturan berbagi aset.' }, { status: 400 });
  }
}
