import { NextRequest, NextResponse } from 'next/server';
import { getRoomSnapshotForPlayer } from '@/lib/server/room-store';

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
    return NextResponse.json({ error: 'Eksik oturum bilgisi.' }, { status: 400 });
  }

  const snapshot = getRoomSnapshotForPlayer(code, playerId, sessionToken);
  if (!snapshot) {
    return NextResponse.json(
      { error: 'Oda süresi doldu veya oturum geçersiz.' },
      { status: 404 }
    );
  }

  return NextResponse.json(
    { snapshot },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    }
  );
}
