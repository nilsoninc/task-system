import { NextResponse } from 'next/server';
import { prisma, getServerSystemTimezone } from '@/lib/prisma';
import { getTodayIsoInTimezone } from '@/lib/timezone';
import bcrypt from 'bcryptjs';
import { INITIAL_USERS } from '@/lib/mock-data';

function detectServerDeviceType(req: Request, clientDeviceType?: string): 'MOBILE' | 'TABLET' | 'DESKTOP' {
  const ua = (req.headers.get('user-agent') || '').toLowerCase();
  if (clientDeviceType === 'MOBILE' || clientDeviceType === 'TABLET') {
    return clientDeviceType;
  }
  if (/ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua)) {
    return 'TABLET';
  }
  if (/mobi|iphone|ipod|android.*mobile|blackberry|windows phone/i.test(ua)) {
    return 'MOBILE';
  }
  return clientDeviceType === 'DESKTOP' ? 'DESKTOP' : 'DESKTOP';
}

async function safeRecordLoginLog(payload: {
  userId: string;
  userName: string;
  userRole: string;
  employeeId?: string;
  eventType: 'LOGIN' | 'LOGIN_BLOCKED';
  deviceType: 'MOBILE' | 'TABLET' | 'DESKTOP';
  userAgent: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracyMeters?: number | null;
  locationLabel?: string | null;
  locationStatus: string;
  notes?: string;
}) {
  try {
    const now = new Date();
    const tz = await getServerSystemTimezone();
    await prisma.activityLocationLog.create({
      data: {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId: payload.userId,
        userName: payload.userName,
        userRole: payload.userRole,
        employeeId: payload.employeeId || '',
        eventType: payload.eventType,
        deviceType: payload.deviceType,
        userAgent: payload.userAgent,
        date: getTodayIsoInTimezone(tz, now),
        timestamp: now.toISOString(),
        latitude: typeof payload.latitude === 'number' ? payload.latitude : null,
        longitude: typeof payload.longitude === 'number' ? payload.longitude : null,
        accuracyMeters: typeof payload.accuracyMeters === 'number' ? payload.accuracyMeters : null,
        locationLabel: payload.locationLabel || null,
        locationStatus: payload.locationStatus,
        durationMinutes: null,
        notes: payload.notes || null,
      },
    });
  } catch (err) {
    console.warn('Failed to write ActivityLocationLog during login:', err);
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email, password, deviceType: clientDeviceType, userAgent: clientUA, location } = body || {};

    if (!email || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const cleanPassword = String(password).trim();
    const deviceType = detectServerDeviceType(req, clientDeviceType);
    const userAgent = String(clientUA || req.headers.get('user-agent') || '').slice(0, 300);

    let user: any = null;
    try {
      const rawIdentifier = String(email).trim();
      user = await prisma.user.findFirst({
        where: {
          OR: [
            { email: cleanEmail },
            { employeeId: { equals: rawIdentifier, mode: 'insensitive' } },
            { name: { equals: rawIdentifier, mode: 'insensitive' } },
          ],
        },
      });
    } catch (dbErr) {
      console.warn('DB lookup failed in login, falling back to mock data:', dbErr);
    }

    let matchedUser: any = null;
    let formattedUser: any = null;

    if (user) {
      let isMatch = false;
      try {
        if (user.passwordHash) {
          isMatch = await bcrypt.compare(cleanPassword, user.passwordHash);
        }
      } catch (err) {
        console.warn('Bcrypt compare error:', err);
      }

      if (!isMatch && user.passwordHash && !user.passwordHash.startsWith('$2') && cleanPassword === user.passwordHash) {
        isMatch = true;
      }

      if (!isMatch) {
        return NextResponse.json({ error: 'Invalid user credentials' }, { status: 401 });
      }

      matchedUser = user;
      formattedUser = {
        ...user,
        lastActivityTimestamp: user.lastActivityTimestamp ? Number(user.lastActivityTimestamp) : undefined,
        documents: typeof user.documentsJson === 'string' ? JSON.parse(user.documentsJson || '[]') : (user.documents || []),
        salary: typeof user.salaryJson === 'string' ? JSON.parse(user.salaryJson || '{}') : (user.salary || {}),
        leaveBalance: typeof user.leaveBalanceJson === 'string' ? JSON.parse(user.leaveBalanceJson || '{}') : (user.leaveBalance || {}),
        emergencyContacts: typeof user.emergencyContactsJson === 'string' ? JSON.parse(user.emergencyContactsJson || '[]') : (user.emergencyContacts || []),
      };
    } else {
      const mockUser = INITIAL_USERS.find(u => u.email.toLowerCase() === cleanEmail);
      if (mockUser && (cleanPassword === 'admin123' || cleanPassword === 'admin')) {
        matchedUser = mockUser;
        formattedUser = mockUser;
      }
    }

    if (!matchedUser || !formattedUser) {
      return NextResponse.json({ error: 'Invalid user credentials' }, { status: 401 });
    }

    const isSuperAdmin = matchedUser.role === 'SUPER_ADMIN';
    const isMobileOrTablet = deviceType === 'MOBILE' || deviceType === 'TABLET';

    let restrictMobileToSuperAdmin = false;
    try {
      const settings = await prisma.systemSettings.findUnique({ where: { id: 'global-settings' } });
      restrictMobileToSuperAdmin = Boolean(settings?.restrictMobileToSuperAdmin);
    } catch {
      restrictMobileToSuperAdmin = false;
    }

    const hasValidLocation =
      location &&
      typeof location.latitude === 'number' &&
      typeof location.longitude === 'number' &&
      !Number.isNaN(location.latitude) &&
      !Number.isNaN(location.longitude);

    // Enforce Mobile/Tablet Rules for non-Superadmin
    if (isMobileOrTablet && !isSuperAdmin) {
      if (restrictMobileToSuperAdmin) {
        await safeRecordLoginLog({
          userId: matchedUser.id,
          userName: matchedUser.name,
          userRole: matchedUser.role,
          employeeId: matchedUser.employeeId,
          eventType: 'LOGIN_BLOCKED',
          deviceType,
          userAgent,
          latitude: hasValidLocation ? location.latitude : null,
          longitude: hasValidLocation ? location.longitude : null,
          accuracyMeters: typeof location?.accuracyMeters === 'number' ? location.accuracyMeters : null,
          locationLabel: location?.locationLabel || 'Access restricted to Super Admin on mobile/tablet',
          locationStatus: 'RESTRICTED',
          notes: `Blocked ${deviceType} login for non-SuperAdmin while restrictMobileToSuperAdmin is enabled`,
        });
        return NextResponse.json(
          { error: 'Mobile & Tablet access is currently Restricted.' },
          { status: 403 }
        );
      }

      if (!hasValidLocation) {
        await safeRecordLoginLog({
          userId: matchedUser.id,
          userName: matchedUser.name,
          userRole: matchedUser.role,
          employeeId: matchedUser.employeeId,
          eventType: 'LOGIN_BLOCKED',
          deviceType,
          userAgent,
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          locationLabel: location?.locationLabel || 'Location permission denied or unavailable',
          locationStatus: location?.locationStatus || 'DENIED',
          notes: `Blocked ${deviceType} login because current GPS location could not be recorded`,
        });
        return NextResponse.json(
          {
            error:
              location?.errorMessage ||
              'Current location is required to login via mobile or tablet browser. Please enable location permissions and try again.',
          },
          { status: 403 }
        );
      }
    }

    // Record successful LOGIN with location & device metadata
    const computedStatus = hasValidLocation
      ? 'CAPTURED'
      : isSuperAdmin && isMobileOrTablet
      ? 'BYPASSED_SUPERADMIN'
      : deviceType === 'DESKTOP'
      ? 'DESKTOP_OPTIONAL'
      : 'UNAVAILABLE';

    await safeRecordLoginLog({
      userId: matchedUser.id,
      userName: matchedUser.name,
      userRole: matchedUser.role,
      employeeId: matchedUser.employeeId,
      eventType: 'LOGIN',
      deviceType,
      userAgent,
      latitude: hasValidLocation ? location.latitude : null,
      longitude: hasValidLocation ? location.longitude : null,
      accuracyMeters: typeof location?.accuracyMeters === 'number' ? location.accuracyMeters : null,
      locationLabel:
        location?.locationLabel ||
        (hasValidLocation
          ? `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`
          : isSuperAdmin && isMobileOrTablet
          ? 'Super Admin mobile/tablet access (GPS optional)'
          : 'Desktop login'),
      locationStatus: computedStatus,
      notes: `${deviceType} login successful`,
    });

    return NextResponse.json({ success: true, user: formattedUser, deviceType });
  } catch (error: any) {
    console.error('Login Auth Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
