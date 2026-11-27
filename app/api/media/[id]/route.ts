import { NextRequest, NextResponse } from 'next/server';
import { normalizeFolderPath } from '@/lib/mediaManager';
import {
  deleteMediaBinary,
  readMediaBinary,
  readWorkspaceStore,
  writeWorkspaceStore,
} from '@/lib/serverStore';

const SAFE_MEDIA_MIMES = new Set([
  'image/webp',
  'image/avif',
  'image/jxl',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/svg+xml',
  'application/pdf',
]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const media = await readMediaBinary(id);
  if (!media) {
    return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
  }

  const contentType = SAFE_MEDIA_MIMES.has(media.mimeType)
    ? media.mimeType
    : 'application/octet-stream';

  const body = new Uint8Array(media.bytes.byteLength);
  body.set(media.bytes);

  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Content-Security-Policy':
      "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
  };

  return new Response(body, {
    status: 200,
    headers,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      folderId?: string | null;
      filename?: string;
    };
    const store = readWorkspaceStore();
    const currentMedia = store.media ?? [];
    const index = currentMedia.findIndex((m) => m.id === id);
    if (index === -1) {
      return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
    }

    const existing = currentMedia[index];
    let nextFolderId = existing.folderId ?? null;
    let nextFolderPath = normalizeFolderPath(existing.folderPath);

    if (body.folderId !== undefined) {
      if (!body.folderId) {
        nextFolderId = null;
        nextFolderPath = '/';
      } else {
        const folder = (store.mediaFolders ?? []).find((f) => f.id === body.folderId);
        if (!folder) {
          return NextResponse.json({ error: 'Folder tujuan tidak ditemukan.' }, { status: 404 });
        }
        nextFolderId = folder.id;
        nextFolderPath = normalizeFolderPath(folder.path);
      }
    }

    const nextFilename =
      typeof body.filename === 'string' && body.filename.trim().length > 0
        ? body.filename
            .trim()
            .replace(/[^a-zA-Z0-9._-]+/g, '-')
            .slice(0, 72)
        : existing.filename;

    const updated = {
      ...existing,
      filename: nextFilename,
      folderId: nextFolderId,
      folderPath: nextFolderPath,
    };

    currentMedia[index] = updated;
    store.media = currentMedia;
    writeWorkspaceStore(store);

    return NextResponse.json({ asset: updated });
  } catch {
    return NextResponse.json({ error: 'Gagal memperbarui aset media.' }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = readWorkspaceStore();
  const currentMedia = store.media ?? [];
  const exists = currentMedia.some((m) => m.id === id);
  if (!exists) {
    return NextResponse.json({ error: 'Media tidak ditemukan.' }, { status: 404 });
  }

  store.media = currentMedia.filter((m) => m.id !== id);
  writeWorkspaceStore(store);
  await deleteMediaBinary(id);

  return NextResponse.json({ deleted: true, id });
}
