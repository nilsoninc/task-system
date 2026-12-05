import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET /api/leaves
export async function GET() {
  try {
    const leaves = await prisma.leaveApplication.findMany({
      orderBy: [{ startDate: 'asc' }, { appliedOn: 'asc' }],
    });
    return NextResponse.json({ leaveApplications: leaves });
  } catch (error) {
    console.error('GET /api/leaves error:', error);
    return NextResponse.json({ error: 'Failed to load leave applications' }, { status: 500 });
  }
}

// POST /api/leaves
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const leave = await prisma.leaveApplication.create({
      data: {
        id: body.id,
        userId: body.userId,
        userName: body.userName,
        userRole: body.userRole,
        leaveType: body.leaveType,
        startDate: body.startDate,
        endDate: body.endDate,
        days: Number(body.days) || 1,
        reason: body.reason,
        workInAbsence: body.workInAbsence || '',
        isEmergency: Boolean(body.isEmergency),
        isHalfDay: Boolean(body.isHalfDay),
        attachmentName: body.attachmentName,
        status: body.status || 'PENDING',
        appliedOn: body.appliedOn,
        approverId: body.approverId || null,
        approverName: body.approverName || null,
        isSoftDeleted: false,
      },
    });
    return NextResponse.json({ success: true, leave });
  } catch (error) {
    console.error('POST /api/leaves error:', error);
    return NextResponse.json({ error: 'Failed to create leave application' }, { status: 500 });
  }
}
