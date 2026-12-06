import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// PATCH /api/alerts/[id]
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await req.json();
    const data: Record<string, unknown> = {};
    if (body.title !== undefined) data.title = body.title;
    if (body.message !== undefined) data.message = body.message;
    if (body.category !== undefined) data.category = body.category;
    if (body.severity !== undefined) data.severity = body.severity;
    if (body.targetScope !== undefined) data.targetScope = body.targetScope;
    if (body.targetTeamId !== undefined) data.targetTeamId = body.targetTeamId || '';
    if (body.targetUserId !== undefined) data.targetUserId = body.targetUserId || '';
    if (body.validUntil !== undefined) data.validUntil = body.validUntil || '';

    const alert = await prisma.systemAlert.update({ where: { id }, data });
    return NextResponse.json({ success: true, alert });
  } catch (error) {
    console.error('PATCH /api/alerts/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update alert' }, { status: 500 });
  }
}

// DELETE /api/alerts/[id]
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    await prisma.systemAlert.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/alerts/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete alert' }, { status: 500 });
  }
}
