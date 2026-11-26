import { NextRequest, NextResponse } from 'next/server';
import {
  deleteMediaBinary,
  readMediaBinary,
  readWorkspaceStore,
  writeWorkspaceStore,
} from '@/lib/serverStore';

const SAFE_IMAGE_MIMES = new Set([
  'image/webp',
  'image/avif',
  'image/png',
  'image/jpeg',
  'image/gif',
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

  const contentType = SAFE_IMAGE_MIMES.has(media.mimeType)
    ? media.mimeType
    : 'application/octet-stream';

  const body = new Uint8Array(media.bytes.byteLength);
  body.set(media.bytes);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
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
