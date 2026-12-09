import { NextResponse } from 'next/server';
import { prisma, getServerSystemTimezone } from '@/lib/prisma';
import { getTodayIsoInTimezone } from '@/lib/timezone';

// GET /api/team-member-requests
export async function GET() {
  try {
    const requests = await prisma.teamMemberRequest.findMany({
      orderBy: { createdAt: 'desc' }
    });
    const tz = await getServerSystemTimezone();
    const formatted = requests.map(r => ({
      ...r,
      createdAt: getTodayIsoInTimezone(tz, r.createdAt || undefined)
    }));
    return NextResponse.json({ requests: formatted });
  } catch (error) {
    console.error('GET /api/team-member-requests error:', error);
    return NextResponse.json({ error: 'Failed to load team member requests' }, { status: 500 });
  }
}

// POST /api/team-member-requests
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const request = await prisma.teamMemberRequest.create({
      data: {
        id: body.id,
        teamId: body.teamId,
        teamName: body.teamName,
        userId: body.userId,
        userName: body.userName,
        userEmployeeId: body.userEmployeeId || '',
        requestedById: body.requestedById,
        requestedByName: body.requestedByName,
        startDate: body.startDate,
        endDate: body.endDate,
        reason: body.reason,
        status: body.status || 'PENDING',
        reviewedById: body.reviewedById || null,
        reviewedByName: body.reviewedByName || null,
        reviewedAt: body.reviewedAt || null,
      }
    });

    return NextResponse.json({
      success: true,
      request: {
        ...request,
        createdAt: getTodayIsoInTimezone(await getServerSystemTimezone(), request.createdAt || undefined)
      }
    });
  } catch (error) {
    console.error('POST /api/team-member-requests error:', error);
    return NextResponse.json({ error: 'Failed to create team member request' }, { status: 500 });
  }
}
