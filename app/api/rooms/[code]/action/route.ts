import { NextRequest, NextResponse } from 'next/server';
import { handleRoomAction } from '@/lib/server/room-store';
import type { ClientActionPayload } from '@/lib/game-types';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = await req.json().catch(() => null);
    if (!body || typeof body.playerId !== 'string' || typeof body.sessionToken !== 'string' || !body.action) {
      return NextResponse.json({ error: 'Geçersiz istek.' }, { status: 400 });
    }

    const result = handleRoomAction(
      code,
      body.playerId,
      body.sessionToken,
      body.action as ClientActionPayload
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error, notFound: Boolean(result.notFound) },
        { status: result.notFound ? 404 : 400 }
      );
    }

    return NextResponse.json({ snapshot: result.snapshot });
  } catch {
    return NextResponse.json(
      { error: 'İşlem sırasında bir hata oluştu.' },
      { status: 500 }
    );
  }
}
