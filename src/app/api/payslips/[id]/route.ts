import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// DELETE /api/payslips/[id]
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    await prisma.payslip.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/payslips/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete payslip' }, { status: 500 });
  }
}
