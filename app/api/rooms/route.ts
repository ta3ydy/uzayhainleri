import { NextRequest, NextResponse } from 'next/server';
import { createRoom } from '@/lib/server/room-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const name = typeof body?.name === 'string' ? body.name : '';
    const colorId = typeof body?.colorId === 'string' ? body.colorId : undefined;

    const result = createRoom(name, colorId);
    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Oda oluşturulurken bir hata oluştu.' },
      { status: 500 }
    );
  }
}
