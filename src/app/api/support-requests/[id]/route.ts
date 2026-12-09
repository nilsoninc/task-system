import { NextResponse } from 'next/server';
import { prisma, getServerSystemTimezone } from '@/lib/prisma';
import { getTodayIsoInTimezone } from '@/lib/timezone';

// PATCH /api/support-requests/[id]
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await req.json();

    const data: Record<string, unknown> = {};
    if (body.title !== undefined) data.title = body.title;
    if (body.category !== undefined) data.category = body.category;
    if (body.description !== undefined) data.description = body.description;
    if (body.priority !== undefined) data.priority = body.priority;
    if (body.status !== undefined) data.status = body.status;
    if (body.targetType !== undefined) data.targetType = body.targetType;
    if (body.targetUserId !== undefined) data.targetUserId = body.targetUserId;
    if (body.targetUserName !== undefined) data.targetUserName = body.targetUserName;
    if (body.replies !== undefined) data.repliesJson = JSON.stringify(body.replies);
    if (body.repliesJson !== undefined) data.repliesJson = body.repliesJson;
    if (body.isSoftDeleted !== undefined) data.isSoftDeleted = Boolean(body.isSoftDeleted);
    if (body.softDeletedBy !== undefined) data.softDeletedBy = body.softDeletedBy;
    if (body.softDeletedAt !== undefined) data.softDeletedAt = body.softDeletedAt;
    data.updatedAt = body.updatedAt || getTodayIsoInTimezone(await getServerSystemTimezone());

    const updated = await prisma.supportRequest.update({ where: { id }, data });
    return NextResponse.json({
      success: true,
      supportRequest: { ...updated, replies: JSON.parse(updated.repliesJson || '[]') },
    });
  } catch (error) {
    console.error('PATCH /api/support-requests/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update support request' }, { status: 500 });
  }
}

// DELETE /api/support-requests/[id]
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    await prisma.supportRequest.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/support-requests/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete support request' }, { status: 500 });
  }
}
