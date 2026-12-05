import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// GET /api/support-requests
export async function GET() {
  try {
    const raw = await prisma.supportRequest.findMany({ orderBy: { createdAt: 'desc' } });
    const supportRequests = raw.map(r => {
      let replies = [];
      try {
        replies = JSON.parse(r.repliesJson || '[]');
      } catch {
        replies = [];
      }
      return {
        ...r,
        replies,
      };
    });
    return NextResponse.json({ supportRequests });
  } catch (error) {
    console.error('GET /api/support-requests error:', error);
    return NextResponse.json({ error: 'Failed to load support requests' }, { status: 500 });
  }
}

// POST /api/support-requests
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const created = await prisma.supportRequest.create({
      data: {
        id: body.id,
        title: body.title,
        category: body.category || 'GENERAL',
        description: body.description,
        priority: body.priority || 'MEDIUM',
        status: body.status || 'OPEN',
        requesterId: body.requesterId,
        requesterName: body.requesterName,
        requesterRole: body.requesterRole,
        teamId: body.teamId || '',
        targetType: body.targetType || 'SUPER_ADMIN',
        targetUserId: body.targetUserId || '',
        targetUserName: body.targetUserName || '',
        repliesJson: JSON.stringify(body.replies || []),
        isSoftDeleted: Boolean(body.isSoftDeleted),
        softDeletedBy: body.softDeletedBy || '',
        softDeletedAt: body.softDeletedAt || '',
        createdAt: body.createdAt,
        updatedAt: body.updatedAt || body.createdAt,
      },
    });
    return NextResponse.json({
      success: true,
      supportRequest: { ...created, replies: JSON.parse(created.repliesJson || '[]') },
    });
  } catch (error) {
    console.error('POST /api/support-requests error:', error);
    return NextResponse.json({ error: 'Failed to create support request' }, { status: 500 });
  }
}
