import { NextResponse } from 'next/server';
import { prisma, getServerSystemTimezone } from '@/lib/prisma';
import { getTodayIsoInTimezone } from '@/lib/timezone';

// GET /api/progress-reports
export async function GET() {
  try {
    const rawReports = await prisma.progressReport.findMany({
      orderBy: { submittedAt: 'desc' },
    });
    const progressReports = rawReports.map((r) => {
      let ratings = {
        technicalSkills: 4,
        productivity: 4,
        qualityOfWork: 4,
        communication: 4,
        teamwork: 4,
        punctuality: 4,
      };
      try {
        ratings = JSON.parse(r.ratingsJson || '{}');
      } catch {
        // fallback default
      }
      return {
        ...r,
        ratings,
      };
    });
    return NextResponse.json({ progressReports });
  } catch (error) {
    console.error('GET /api/progress-reports error:', error);
    return NextResponse.json({ error: 'Failed to load progress reports' }, { status: 500 });
  }
}

// POST /api/progress-reports
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const ratingsJson = typeof body.ratings === 'object'
      ? JSON.stringify(body.ratings)
      : typeof body.ratingsJson === 'string'
      ? body.ratingsJson
      : '{}';

    const report = await prisma.progressReport.create({
      data: {
        id: body.id,
        employeeId: body.employeeId,
        employeeName: body.employeeName,
        reviewerId: body.reviewerId,
        reviewerName: body.reviewerName,
        reviewerRole: body.reviewerRole || 'TEAM_LEADER',
        period: body.period || 'Q1 2026',
        quarter: body.quarter || 'Q1',
        year: body.year || '2026',
        ratingsJson: ratingsJson,
        overallRating: Number(body.overallRating) || 0,
        achievements: body.achievements || '',
        areasOfImprovement: body.areasOfImprovement || '',
        goals: body.goals || '',
        comments: body.comments || '',
        status: body.status || 'SUBMITTED',
        adminFeedback: body.adminFeedback || '',
        submittedAt: body.submittedAt || getTodayIsoInTimezone(await getServerSystemTimezone()),
        reviewedAt: body.reviewedAt || '',
      },
    });

    let ratings = typeof body.ratings === 'object' ? body.ratings : {};
    try {
      if (typeof body.ratings !== 'object') {
        ratings = JSON.parse(report.ratingsJson || '{}');
      }
    } catch {
      ratings = {};
    }

    return NextResponse.json({
      success: true,
      progressReport: {
        ...report,
        ratings,
      },
    });
  } catch (error) {
    console.error('POST /api/progress-reports error:', error);
    return NextResponse.json({ error: 'Failed to create progress report' }, { status: 500 });
  }
}
