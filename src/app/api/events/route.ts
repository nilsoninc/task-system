import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET /api/events
export async function GET() {
  try {
    const events = await prisma.companyEvent.findMany({ orderBy: { date: 'asc' } });
    return NextResponse.json({ events });
  } catch (error) {
    console.error('GET /api/events error:', error);
    return NextResponse.json({ error: 'Failed to load events' }, { status: 500 });
  }
}

// POST /api/events
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const ev = await prisma.companyEvent.create({
      data: {
        id: body.id,
        title: body.title,
        date: body.date,
        type: body.type || (body.isHoliday ? 'HOLIDAY' : 'EVENT'),
        description: body.description || '',
        isHoliday: Boolean(body.isHoliday),
      },
    });
    return NextResponse.json({ success: true, event: ev });
  } catch (error) {
    console.error('POST /api/events error:', error);
    return NextResponse.json({ error: 'Failed to create event' }, { status: 500 });
  }
}
