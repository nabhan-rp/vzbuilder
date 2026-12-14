import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  buildCascadeFolderDeletionPlan,
  buildChildFolderPath,
  ensureBuiltInMediaFolders,
  isImmutableBuiltInMediaFolder,
  isReservedBuiltInFolderPath,
  normalizeFolderPath,
  sanitizeFolderName,
} from '@/lib/mediaManager';
import { matchesDualIdentityOwnership } from '@/lib/identityOwnership';
import { buildNonPublicSecurityHeaders } from '@/lib/mediaDeliverySecurity';
import { buildSoftDeleteMetadata } from '@/lib/recycleBin';
import {
  hydrateMediaStoreFromEdge,
  syncMediaFoldersToCloudflareEdge,
  syncMediaToCloudflareEdge,
  writeWorkspaceStore,
} from '@/lib/serverStore';
import type { MediaFolder } from '@/lib/types';

export async function GET(req: NextRequest) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk melihat folder aset.' },
      { status: 401, headers: buildNonPublicSecurityHeaders() }
    );
  }

  const ownerEmail = actor.email.trim().toLowerCase();
  const store = await hydrateMediaStoreFromEdge(actor.identity);
  const folders = ensureBuiltInMediaFolders(store.mediaFolders ?? [], ownerEmail);
  return NextResponse.json(
    { folders },
    { headers: buildNonPublicSecurityHeaders() }
  );
}

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk membuat folder aset.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as { name?: string; parentId?: string | null };
    const cleanName = sanitizeFolderName(String(body.name ?? ''));
    if (!cleanName) {
      return NextResponse.json(
        { error: 'Nama folder wajib diisi (huruf, angka, spasi, atau tanda hubung).' },
        { status: 400 }
      );
    }

    const ownerEmail = actor.email.trim().toLowerCase();
    const store = await hydrateMediaStoreFromEdge(actor.identity);
    const folders = ensureBuiltInMediaFolders(store.mediaFolders ?? [], ownerEmail);
    const parentId =
      typeof body.parentId === 'string' && body.parentId.trim()
        ? body.parentId.trim()
        : null;
    const parent = parentId ? folders.find((f) => f.id === parentId) ?? null : null;
    if (parentId && !parent) {
      return NextResponse.json(
        { error: 'Folder induk tidak ditemukan.' },
        { status: 404 }
      );
    }

    const nextPath = buildChildFolderPath(parent?.path ?? '/', cleanName);
    if (isReservedBuiltInFolderPath(nextPath)) {
      return NextResponse.json(
        {
          error: `Folder "${nextPath}" merupakan folder bawaan sistem yang sudah tersedia dan terkunci.`,
        },
        { status: 409 }
      );
    }
    const exists = folders.some(
      (f) => normalizeFolderPath(f.path).toLowerCase() === nextPath.toLowerCase()
    );
    if (exists) {
      return NextResponse.json(
        { error: `Folder "${nextPath}" sudah ada.` },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const created: MediaFolder = {
      id: `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      parentId: parent ? parent.id : null,
      path: nextPath,
      ownerEmail,
      isSystemBuiltIn: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextFolders = ensureBuiltInMediaFolders([...folders, created], ownerEmail);

    const syncResult = await syncMediaFoldersToCloudflareEdge(nextFolders, ownerEmail);
    if (syncResult.cloudRequired && !syncResult.persisted) {
      return NextResponse.json(
        { error: 'Gagal menyimpan folder aset ke database cloud (D1/KV).' },
        { status: 503 }
      );
    }

    store.mediaFolders = nextFolders;
    writeWorkspaceStore(store);

    return NextResponse.json({ folder: created, folders: store.mediaFolders }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Gagal membuat folder aset.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const actor = await resolveRequestActor(req);
    if (!actor.authenticated || !actor.email) {
      return NextResponse.json(
        { error: 'Autentikasi akun SSO diperlukan untuk mengubah folder aset.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as { id?: string; name?: string };
    const id = String(body.id ?? '').trim();
    const cleanName = sanitizeFolderName(String(body.name ?? ''));
    if (!id || !cleanName) {
      return NextResponse.json(
        { error: 'ID folder dan nama baru wajib diisi.' },
        { status: 400 }
      );
    }

    const ownerEmail = actor.email.trim().toLowerCase();
    const store = await hydrateMediaStoreFromEdge(actor.identity);
    const folders = ensureBuiltInMediaFolders(store.mediaFolders ?? [], ownerEmail);
    const target = folders.find((f) => f.id === id);
    if (!target) {
      return NextResponse.json({ error: 'Folder tidak ditemukan.' }, { status: 404 });
    }

    if (isImmutableBuiltInMediaFolder(target)) {
      return NextResponse.json(
        {
          error: `Folder bawaan (${target.path}) terkunci penuh dan tidak dapat diubah namanya.`,
        },
        { status: 403 }
      );
    }

    const parent = target.parentId
      ? folders.find((f) => f.id === target.parentId) ?? null
      : null;
    const oldPath = normalizeFolderPath(target.path);
    const newPath = buildChildFolderPath(parent?.path ?? '/', cleanName);

    if (isReservedBuiltInFolderPath(newPath)) {
      return NextResponse.json(
        { error: `Nama "${newPath}" bertabrakan dengan folder bawaan sistem.` },
        { status: 409 }
      );
    }

    const conflict = folders.some(
      (f) => f.id !== id && normalizeFolderPath(f.path).toLowerCase() === newPath.toLowerCase()
    );
    if (conflict) {
      return NextResponse.json(
        { error: `Folder "${newPath}" sudah ada.` },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const nextFolders = ensureBuiltInMediaFolders(
      folders.map((f) => {
        if (f.id === id) {
          return {
            ...f,
            name: cleanName,
            path: newPath,
            ownerEmail,
            isSystemBuiltIn: false,
            updatedAt: nowIso,
          };
        }
        if (f.path.startsWith(`${oldPath}/`)) {
          return {
            ...f,
            path: `${newPath}${f.path.slice(oldPath.length)}`,
            ownerEmail,
            isSystemBuiltIn: false,
            updatedAt: nowIso,
          };
        }
        return f;
      }),
      ownerEmail
    );

    const syncResult = await syncMediaFoldersToCloudflareEdge(nextFolders, ownerEmail);
    if (syncResult.cloudRequired && !syncResult.persisted) {
      return NextResponse.json(
        { error: 'Gagal menyimpan perubahan folder ke database cloud (D1/KV).' },
        { status: 503 }
      );
    }

    const updatedAssets: NonNullable<typeof store.media> = [];
    store.mediaFolders = nextFolders;
    store.media = (store.media ?? []).map((asset) => {
      const assetOwner = asset.ownerEmail || 'owner@vz.gay';
      if (!matchesDualIdentityOwnership({ ownerEmail: assetOwner }, actor.identity)) return asset;
      const assetPath = normalizeFolderPath(asset.folderPath);
      if (asset.folderId === id || assetPath === oldPath) {
        const nextAsset = { ...asset, folderPath: newPath, updatedAt: nowIso };
        updatedAssets.push(nextAsset);
        return nextAsset;
      }
      if (assetPath.startsWith(`${oldPath}/`)) {
        const nextAsset = {
          ...asset,
          folderPath: `${newPath}${assetPath.slice(oldPath.length)}`,
          updatedAt: nowIso,
        };
        updatedAssets.push(nextAsset);
        return nextAsset;
      }
      return asset;
    });

    await Promise.all(updatedAssets.map((a) => syncMediaToCloudflareEdge(a)));
    writeWorkspaceStore(store);
    return NextResponse.json({ folders: store.mediaFolders });
  } catch {
    return NextResponse.json({ error: 'Gagal mengubah nama folder.' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = await resolveRequestActor(req);
  if (!actor.authenticated || !actor.email) {
    return NextResponse.json(
      { error: 'Autentikasi akun SSO diperlukan untuk menghapus folder aset.' },
      { status: 401 }
    );
  }

  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Parameter id folder wajib diisi.' }, { status: 400 });
  }

  const ownerEmail = actor.email.trim().toLowerCase();
  const store = await hydrateMediaStoreFromEdge(actor.identity);
  const folders = ensureBuiltInMediaFolders(store.mediaFolders ?? [], ownerEmail);
  const plan = buildCascadeFolderDeletionPlan(
    folders,
    store.media ?? [],
    id,
    actor.identity
  );
  if (!plan) {
    return NextResponse.json({ error: 'Folder tidak ditemukan.' }, { status: 404 });
  }

  if (plan.isImmutable) {
    return NextResponse.json(
      {
        error: `Folder bawaan (${plan.targetFolder.path}) terkunci penuh dan tidak dapat dihapus.`,
      },
      { status: 403 }
    );
  }

  const nextFolders = ensureBuiltInMediaFolders(
    folders.filter((f) => !plan.removedFolderIds.has(f.id)),
    ownerEmail
  );
  const syncResult = await syncMediaFoldersToCloudflareEdge(nextFolders, ownerEmail);
  if (syncResult.cloudRequired && !syncResult.persisted) {
    return NextResponse.json(
      { error: 'Gagal menghapus folder dari database cloud (D1/KV).' },
      { status: 503 }
    );
  }

  const nowIso = new Date().toISOString();
  const affectedAssetIds = new Set(plan.affectedAssets.map((a) => a.id));
  const trashedAssets: NonNullable<typeof store.media> = [];

  // Move all affected assets inside deleted folder + subfolders to 14-day Recycle Bin
  // and clear folderId/folderPath to '/' so future restore never points to a deleted folder.
  const nextMedia = (store.media ?? []).map((asset) => {
    if (!affectedAssetIds.has(asset.id)) return asset;
    const softDelete = buildSoftDeleteMetadata(ownerEmail);
    const trashedAsset = {
      ...asset,
      ...softDelete,
      folderId: null,
      folderPath: '/',
      updatedAt: nowIso,
    };
    trashedAssets.push(trashedAsset);
    return trashedAsset;
  });

  if (trashedAssets.length > 0) {
    const mediaSyncResults = await Promise.all(
      trashedAssets.map((a) => syncMediaToCloudflareEdge(a))
    );
    if (mediaSyncResults.some((r) => r.cloudRequired && !r.persisted)) {
      return NextResponse.json(
        { error: 'Gagal memindahkan aset folder ke Recycle Bin di database cloud.' },
        { status: 503 }
      );
    }
  }

  store.mediaFolders = nextFolders;
  store.media = nextMedia;
  writeWorkspaceStore(store);

  return NextResponse.json({
    deleted: true,
    id,
    deletedFolderPath: plan.targetFolder.path,
    removedFolderIds: Array.from(plan.removedFolderIds),
    trashedAssetIds: trashedAssets.map((a) => a.id),
    trashedCount: trashedAssets.length,
    folders: store.mediaFolders,
  });
}
