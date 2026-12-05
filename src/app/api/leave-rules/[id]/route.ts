import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// DELETE /api/leave-rules/[id]
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    await prisma.leaveRule.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/leave-rules/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete leave rule' }, { status: 500 });
  }
}
