import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// PATCH /api/paid-leave-credits/[id]
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await req.json();
    const credit = await prisma.paidLeaveCredit.update({
      where: { id },
      data: {
        ...(body.days !== undefined ? { days: Number(body.days) } : {}),
        ...(body.reason !== undefined ? { reason: body.reason } : {}),
        ...(body.validFrom !== undefined ? { validFrom: body.validFrom } : {}),
        ...(body.validTo !== undefined ? { validTo: body.validTo } : {}),
      },
    });
    return NextResponse.json({ success: true, credit });
  } catch (error) {
    console.error('PATCH /api/paid-leave-credits/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update paid leave credit' }, { status: 500 });
  }
}

// DELETE /api/paid-leave-credits/[id]
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    await prisma.paidLeaveCredit.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/paid-leave-credits/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete paid leave credit' }, { status: 500 });
  }
}
