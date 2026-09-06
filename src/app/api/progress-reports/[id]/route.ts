import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// PATCH /api/progress-reports/[id]
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    const body = await req.json();

    const data: Record<string, any> = {};

    if (body.ratings !== undefined) {
      data.ratingsJson = typeof body.ratings === 'object' ? JSON.stringify(body.ratings) : String(body.ratings);
    } else if (body.ratingsJson !== undefined) {
      data.ratingsJson = String(body.ratingsJson);
    }
    if (body.overallRating !== undefined) data.overallRating = Number(body.overallRating) || 0;
    if (body.achievements !== undefined) data.achievements = body.achievements;
    if (body.areasOfImprovement !== undefined) data.areasOfImprovement = body.areasOfImprovement;
    if (body.goals !== undefined) data.goals = body.goals;
    if (body.comments !== undefined) data.comments = body.comments;
    if (body.status !== undefined) data.status = body.status;
    if (body.adminFeedback !== undefined) data.adminFeedback = body.adminFeedback;
    if (body.reviewedAt !== undefined) data.reviewedAt = body.reviewedAt;

    const updated = await prisma.progressReport.update({
      where: { id },
      data,
    });

    let ratings = typeof body.ratings === 'object' ? body.ratings : {};
    try {
      if (typeof body.ratings !== 'object') {
        ratings = JSON.parse(updated.ratingsJson || '{}');
      }
    } catch {
      ratings = {};
    }

    return NextResponse.json({
      success: true,
      progressReport: {
        ...updated,
        ratings,
      },
    });
  } catch (error) {
    console.error('PATCH /api/progress-reports/[id] error:', error);
    return NextResponse.json({ error: 'Failed to update progress report' }, { status: 500 });
  }
}

// DELETE /api/progress-reports/[id]
export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    const { id } = params;
    await prisma.progressReport.delete({
      where: { id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('DELETE /api/progress-reports/[id] error:', error);
    return NextResponse.json({ error: 'Failed to delete progress report' }, { status: 500 });
  }
}
