import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET /api/paid-leave-credits
export async function GET() {
  try {
    const credits = await prisma.paidLeaveCredit.findMany({
      orderBy: { creditedAt: 'desc' },
    });
    return NextResponse.json({ credits });
  } catch (error) {
    console.error('GET /api/paid-leave-credits error:', error);
    return NextResponse.json({ error: 'Failed to load paid leave credits' }, { status: 500 });
  }
}

// POST /api/paid-leave-credits
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const entries = Array.isArray(body.entries) ? body.entries : [body];

    const created = await Promise.all(
      entries.map((entry: any) =>
        prisma.paidLeaveCredit.create({
          data: {
            id: entry.id || undefined,
            userId: entry.userId,
            userName: entry.userName || '',
            days: Number(entry.days) || 0,
            reason: entry.reason || '',
            validFrom: entry.validFrom || '',
            validTo: entry.validTo || '',
            creditedBy: entry.creditedBy || 'Super Admin',
            creditedAt: entry.creditedAt || new Date().toISOString(),
          },
        })
      )
    );

    return NextResponse.json({ success: true, credits: created });
  } catch (error) {
    console.error('POST /api/paid-leave-credits error:', error);
    return NextResponse.json({ error: 'Failed to create paid leave credit' }, { status: 500 });
  }
}
