import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET /api/activity-logs — filterable by userId, startDate, endDate, eventType, deviceType
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const eventType = searchParams.get('eventType');
    const deviceType = searchParams.get('deviceType');

    const where: Record<string, unknown> = {};
    if (userId && userId !== 'ALL') where.userId = userId;
    if (eventType && eventType !== 'ALL') where.eventType = eventType;
    if (deviceType && deviceType !== 'ALL') where.deviceType = deviceType;
    if (startDate || endDate) {
      where.date = {
        ...(startDate ? { gte: startDate } : {}),
        ...(endDate ? { lte: endDate } : {}),
      };
    }

    const logs = await prisma.activityLocationLog.findMany({
      where,
      orderBy: [{ date: 'desc' }, { timestamp: 'desc' }],
      take: 1000,
    });

    return NextResponse.json({ logs });
  } catch (error) {
    console.error('GET /api/activity-logs error:', error);
    return NextResponse.json({ error: 'Failed to load activity location logs' }, { status: 500 });
  }
}

// POST /api/activity-logs — record login, check-in, check-out, auto-checkout, or logout event with location
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const nowIso = body.timestamp || new Date().toISOString();
    const dateStr = body.date || nowIso.split('T')[0];

    const log = await prisma.activityLocationLog.create({
      data: {
        id: body.id || `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId: String(body.userId || 'unknown'),
        userName: String(body.userName || 'Unknown User'),
        userRole: String(body.userRole || 'EMPLOYEE'),
        employeeId: String(body.employeeId || ''),
        eventType: String(body.eventType || 'LOGIN'),
        deviceType: String(body.deviceType || 'DESKTOP'),
        userAgent: String(body.userAgent || ''),
        date: dateStr,
        timestamp: nowIso,
        latitude: typeof body.latitude === 'number' ? body.latitude : null,
        longitude: typeof body.longitude === 'number' ? body.longitude : null,
        accuracyMeters: typeof body.accuracyMeters === 'number' ? body.accuracyMeters : null,
        locationLabel: body.locationLabel || null,
        locationStatus: String(body.locationStatus || 'UNAVAILABLE'),
        durationMinutes: typeof body.durationMinutes === 'number' ? Math.round(body.durationMinutes) : null,
        notes: body.notes || null,
      },
    });

    return NextResponse.json({ success: true, log });
  } catch (error) {
    console.error('POST /api/activity-logs error:', error);
    return NextResponse.json({ error: 'Failed to record activity log' }, { status: 500 });
  }
}
