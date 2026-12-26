import { NextRequest } from 'next/server';
import { getRoomSnapshotForPlayer, subscribeToRoom } from '@/lib/server/room-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const playerId = req.nextUrl.searchParams.get('playerId') ?? '';
  const sessionToken = req.nextUrl.searchParams.get('token') ?? '';

  if (!playerId || !sessionToken) {
    return new Response(JSON.stringify({ error: 'Eksik oturum bilgisi.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!getRoomSnapshotForPlayer(code, playerId, sessionToken)) {
    return new Response(JSON.stringify({ error: 'Oda veya oturum geçersiz.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const sendSnapshot = (data: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          // Stream closed
        }
      };

      const unsubscribe = subscribeToRoom(code, playerId, sessionToken, sendSnapshot);
      if (!unsubscribe) {
        try {
          controller.enqueue(
            encoder.encode(`event: error\ndata: ${JSON.stringify({ error: 'Oda veya oturum geçersiz.' })}\n\n`)
          );
          controller.close();
        } catch {
          // Already closed
        }
        return;
      }

      cleanup = unsubscribe;

      // Keep proxy connections alive
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          if (heartbeat) clearInterval(heartbeat);
        }
      }, 15000);

      req.signal.addEventListener('abort', () => {
        if (heartbeat) clearInterval(heartbeat);
        if (cleanup) cleanup();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
    },
    cancel() {
      if (heartbeat) clearInterval(heartbeat);
      if (cleanup) cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
