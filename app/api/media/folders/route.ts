import { NextRequest, NextResponse } from 'next/server';
import { resolveRequestActor } from '@/lib/auth0ServerAuth';
import {
  buildChildFolderPath,
  normalizeFolderPath,
  sanitizeFolderName,
} from '@/lib/mediaManager';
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
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const ownerEmail = actor.email.trim().toLowerCase();
  const store = await hydrateMediaStoreFromEdge(ownerEmail);
  return NextResponse.json(
    { folders: store.mediaFolders ?? [] },
    { headers: { 'Cache-Control': 'no-store' } }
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
    const store = await hydrateMediaStoreFromEdge(ownerEmail);
    const folders = store.mediaFolders ?? [];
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
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextFolders = [...folders, created].sort((a, b) =>
      a.path.localeCompare(b.path)
    );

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
    const store = await hydrateMediaStoreFromEdge(ownerEmail);
    const folders = store.mediaFolders ?? [];
    const target = folders.find((f) => f.id === id);
    if (!target) {
      return NextResponse.json({ error: 'Folder tidak ditemukan.' }, { status: 404 });
    }

    const parent = target.parentId
      ? folders.find((f) => f.id === target.parentId) ?? null
      : null;
    const oldPath = normalizeFolderPath(target.path);
    const newPath = buildChildFolderPath(parent?.path ?? '/', cleanName);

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
    const nextFolders = folders.map((f) => {
      if (f.id === id) {
        return { ...f, name: cleanName, path: newPath, ownerEmail, updatedAt: nowIso };
      }
      if (f.path.startsWith(`${oldPath}/`)) {
        return {
          ...f,
          path: `${newPath}${f.path.slice(oldPath.length)}`,
          ownerEmail,
          updatedAt: nowIso,
        };
      }
      return f;
    });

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
      const assetOwner = (asset.ownerEmail || 'owner@vz.gay').trim().toLowerCase();
      if (assetOwner !== ownerEmail) return asset;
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
  const store = await hydrateMediaStoreFromEdge(ownerEmail);
  const folders = store.mediaFolders ?? [];
  const target = folders.find((f) => f.id === id);
  if (!target) {
    return NextResponse.json({ error: 'Folder tidak ditemukan.' }, { status: 404 });
  }

  const targetPath = normalizeFolderPath(target.path);
  const removedIds = new Set(
    folders
      .filter((f) => f.id === id || f.path.startsWith(`${targetPath}/`))
      .map((f) => f.id)
  );

  const nextFolders = folders.filter((f) => !removedIds.has(f.id));
  const syncResult = await syncMediaFoldersToCloudflareEdge(nextFolders, ownerEmail);
  if (syncResult.cloudRequired && !syncResult.persisted) {
    return NextResponse.json(
      { error: 'Gagal menghapus folder dari database cloud (D1/KV).' },
      { status: 503 }
    );
  }

  const nowIso = new Date().toISOString();
  const movedAssets: NonNullable<typeof store.media> = [];
  store.mediaFolders = nextFolders;
  // Safely move any assets owned by caller from removed folders back to root '/' instead of deleting them
  store.media = (store.media ?? []).map((asset) => {
    const assetOwner = (asset.ownerEmail || 'owner@vz.gay').trim().toLowerCase();
    if (assetOwner === ownerEmail && asset.folderId && removedIds.has(asset.folderId)) {
      const moved = { ...asset, folderId: null, folderPath: '/', updatedAt: nowIso };
      movedAssets.push(moved);
      return moved;
    }
    return asset;
  });

  await Promise.all(movedAssets.map((a) => syncMediaToCloudflareEdge(a)));
  writeWorkspaceStore(store);
  return NextResponse.json({ deleted: true, id, folders: store.mediaFolders });
}
