import { NextResponse } from 'next/server';
import { prisma, getServerSystemTimezone } from '@/lib/prisma';
import { getTodayIsoInTimezone } from '@/lib/timezone';

// PATCH /api/team-member-requests/[id]
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await req.json();

    const data: Record<string, unknown> = {};
    if (body.status !== undefined) data.status = body.status;
    if (body.reviewedById !== undefined) data.reviewedById = body.reviewedById;
    if (body.reviewedByName !== undefined) data.reviewedByName = body.reviewedByName;
    if (body.reviewedAt !== undefined) data.reviewedAt = body.reviewedAt;

    const request = await prisma.teamMemberRequest.update({
      where: { id },
      data,
    });

    // If approved, automatically add user to team's memberIds
    if (body.status === 'APPROVED' && request.teamId && request.userId) {
      const team = await prisma.team.findUnique({ where: { id: request.teamId } });
      if (team) {
        let memberIds: string[] = [];
        try {
          memberIds = JSON.parse(team.memberIds || '[]');
        } catch {
          memberIds = [];
        }
        if (!memberIds.includes(request.userId)) {
          memberIds.push(request.userId);
          await prisma.team.update({
            where: { id: request.teamId },
            data: { memberIds: JSON.stringify(memberIds) }
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      request: {
        ...request,
        createdAt: getTodayIsoInTimezone(await getServerSystemTimezone(), request.createdAt || undefined)
      }
    });
  } catch (error) {
    console.error('PATCH /api/team-member-requests/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update team member request' }, { status: 500 });
  }
}

// DELETE /api/team-member-requests/[id]
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    await prisma.teamMemberRequest.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/team-member-requests/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete team member request' }, { status: 500 });
  }
}
