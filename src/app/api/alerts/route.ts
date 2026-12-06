import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET /api/alerts
export async function GET() {
  try {
    const alerts = await prisma.systemAlert.findMany({ orderBy: { createdAt: 'asc' } });
    return NextResponse.json({ alerts });
  } catch (error) {
    console.error('GET /api/alerts error:', error);
    return NextResponse.json({ error: 'Failed to load alerts' }, { status: 500 });
  }
}

// POST /api/alerts
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const alert = await prisma.systemAlert.create({
      data: {
        id: body.id,
        title: body.title,
        message: body.message,
        category: body.category || 'General',
        severity: body.severity || 'INFO',
        targetScope: body.targetScope || 'ALL',
        targetTeamId: body.targetTeamId || '',
        targetUserId: body.targetUserId || '',
        createdById: body.createdById,
        createdByName: body.createdByName,
        createdByRole: body.createdByRole,
        validUntil: body.validUntil || '',
        createdAt: body.createdAt,
      },
    });
    return NextResponse.json({ success: true, alert });
  } catch (error) {
    console.error('POST /api/alerts error:', error);
    return NextResponse.json({ error: 'Failed to create alert' }, { status: 500 });
  }
}
