import { NextRequest } from 'next/server';
import { getEffectiveCollabShareConfig } from '@/lib/collabEngine';
import {
  listActiveRoomParticipants,
  subscribeToCollabRoom,
} from '@/lib/collabRoomHub';
import { readWorkspaceStore } from '@/lib/serverStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const siteId = req.nextUrl.searchParams.get('siteId')?.trim() ?? '';
  const clientId =
    req.nextUrl.searchParams.get('clientId')?.trim() ||
    `sse_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (!siteId) {
    return new Response(JSON.stringify({ error: 'siteId wajib diisi.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const store = readWorkspaceStore();
  const site = store.sites.find((s) => s.id === siteId);
  if (!site) {
    return new Response(JSON.stringify({ error: 'Situs tidak ditemukan.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendPayload = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // Stream closed
        }
      };

      const collabShare = getEffectiveCollabShareConfig(site);
      sendPayload({
        type: 'init',
        siteId,
        collabVersion: collabShare.collabVersion,
        participants: listActiveRoomParticipants(siteId),
        timestamp: new Date().toISOString(),
      });

      unsubscribe = subscribeToCollabRoom(siteId, clientId, (event) => {
        sendPayload(event);
      });

      pingTimer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': keepalive\n\n'));
        } catch {
          if (pingTimer) clearInterval(pingTimer);
        }
      }, 15_000);
    },
    cancel() {
      if (pingTimer) clearInterval(pingTimer);
      if (unsubscribe) unsubscribe();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
    },
  });
}
