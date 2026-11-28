import { NextResponse } from 'next/server';
import { z } from 'zod';
import { suggestPlaces } from '@/server/places';

export const runtime = 'nodejs';

const Query = z.object({ city: z.string().trim().min(2).max(60) });

/** GET /api/places?city=Ba%20Lan → places worth visiting, from Wikivoyage (no LLM needed). */
export async function GET(request: Request) {
  const parsed = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  try {
    const places = await suggestPlaces(parsed.data.city);
    return NextResponse.json({ places });
  } catch {
    return NextResponse.json({ places: [] });
  }
}
