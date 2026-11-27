import { NextRequest, NextResponse } from 'next/server';
import {
  buildChildFolderPath,
  normalizeFolderPath,
  sanitizeFolderName,
} from '@/lib/mediaManager';
import { readWorkspaceStore, writeWorkspaceStore } from '@/lib/serverStore';
import type { MediaFolder } from '@/lib/types';

export async function GET() {
  const store = readWorkspaceStore();
  return NextResponse.json(
    { folders: store.mediaFolders ?? [] },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { name?: string; parentId?: string | null };
    const cleanName = sanitizeFolderName(String(body.name ?? ''));
    if (!cleanName) {
      return NextResponse.json(
        { error: 'Nama folder wajib diisi (huruf, angka, spasi, atau tanda hubung).' },
        { status: 400 }
      );
    }

    const store = readWorkspaceStore();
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

    const created: MediaFolder = {
      id: `fld_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      parentId: parent ? parent.id : null,
      path: nextPath,
      createdAt: new Date().toISOString(),
    };

    store.mediaFolders = [...folders, created].sort((a, b) =>
      a.path.localeCompare(b.path)
    );
    writeWorkspaceStore(store);

    return NextResponse.json({ folder: created, folders: store.mediaFolders }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Gagal membuat folder aset.' }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = (await req.json()) as { id?: string; name?: string };
    const id = String(body.id ?? '').trim();
    const cleanName = sanitizeFolderName(String(body.name ?? ''));
    if (!id || !cleanName) {
      return NextResponse.json(
        { error: 'ID folder dan nama baru wajib diisi.' },
        { status: 400 }
      );
    }

    const store = readWorkspaceStore();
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

    store.mediaFolders = folders.map((f) => {
      if (f.id === id) {
        return { ...f, name: cleanName, path: newPath };
      }
      if (f.path.startsWith(`${oldPath}/`)) {
        return { ...f, path: `${newPath}${f.path.slice(oldPath.length)}` };
      }
      return f;
    });

    store.media = (store.media ?? []).map((asset) => {
      const assetPath = normalizeFolderPath(asset.folderPath);
      if (asset.folderId === id || assetPath === oldPath) {
        return { ...asset, folderPath: newPath };
      }
      if (assetPath.startsWith(`${oldPath}/`)) {
        return { ...asset, folderPath: `${newPath}${assetPath.slice(oldPath.length)}` };
      }
      return asset;
    });

    writeWorkspaceStore(store);
    return NextResponse.json({ folders: store.mediaFolders });
  } catch {
    return NextResponse.json({ error: 'Gagal mengubah nama folder.' }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: 'Parameter id folder wajib diisi.' }, { status: 400 });
  }

  const store = readWorkspaceStore();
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

  store.mediaFolders = folders.filter((f) => !removedIds.has(f.id));
  // Safely move any assets from removed folders back to root '/' instead of deleting them
  store.media = (store.media ?? []).map((asset) =>
    asset.folderId && removedIds.has(asset.folderId)
      ? { ...asset, folderId: null, folderPath: '/' }
      : asset
  );

  writeWorkspaceStore(store);
  return NextResponse.json({ deleted: true, id, folders: store.mediaFolders });
}
