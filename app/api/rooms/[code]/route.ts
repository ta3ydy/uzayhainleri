import { NextRequest, NextResponse } from 'next/server';
import { getRoomPublicInfo, joinRoom } from '@/lib/server/room-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const info = getRoomPublicInfo(code);
  if (!info) {
    return NextResponse.json({ error: 'Oda bulunamadı.' }, { status: 404 });
  }
  return NextResponse.json(info);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = await req.json().catch(() => ({}));
    const name = typeof body?.name === 'string' ? body.name : '';
    const colorId = typeof body?.colorId === 'string' ? body.colorId : undefined;
    const playerId = typeof body?.playerId === 'string' ? body.playerId : undefined;
    const sessionToken =
      typeof body?.sessionToken === 'string' ? body.sessionToken : undefined;

    const result = joinRoom(code, name, colorId, playerId, sessionToken);
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: 'Odaya katılırken bir hata oluştu.' },
      { status: 500 }
    );
  }
}
