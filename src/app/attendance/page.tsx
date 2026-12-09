'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSystem } from '@/context/SystemContext';
import {
  formatTime,
  formatDateDDMMYYYY,
  formatHoursDecimal,
  isCheckInLate,
  groupDailyAttendance,
  getAttendanceSessionSeconds,
  formatSecondsToHHMM,
  getTeamMemberUsers,
  parseTimeToMinutes,
  getTimezoneClockParts,
  shiftIsoDate,
  formatTimeInTimezone,
  formatWeekdayInTimezone
} from '@/lib/utils';
import { AttendanceRecord, ActivityLocationLog } from '@/lib/types';
import { InfoTooltip } from '@/components/common/InfoTooltip';
import { PageTitleBar } from '@/components/common/PageTitleBar';
import {
  Clock,
  LogIn,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  CalendarDays,
  TrendingUp,
  Briefcase,
  X,
  FileCheck,
  ChevronRight,
  Sparkles,
  Info,
  ArrowRight,
  ExternalLink,
  Award,
  Layers,
  Users,
  UserCheck,
  UserX,
  Filter,
  Trash2,
  MapPin,
  Smartphone,
  Tablet,
  Monitor,
  Download,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const YEARS = ['2024', '2025', '2026', '2027'];

export default function AttendancePage() {
  const {
    currentUser,
    myTeamMemberIds,
    attendance,
    leaveApplications,
    compOffRequests,
    users,
    teams,
    tasks,
    projects,
    systemSettings,
    isCheckedIn,
    activeWorkSeconds,
    currentSessionSeconds,
    toggleCheckIn,
    deleteAttendance,
    activityLogs,
    refreshActivityLogs
  } = useSystem();

  const todayParts = getTimezoneClockParts(new Date(), systemSettings?.timezone);
  const currentMonthIdx = Math.max(0, parseInt(todayParts.month, 10) - 1); // 0-11
  const currentYearStr = todayParts.year;
  const todayStr = todayParts.isoDate;

  // Tab State: 'my' | 'team' | 'logs' (Super Admin defaults to 'team' Team Attendance)
  const [activeTab, setActiveTab] = useState<'my' | 'team' | 'logs'>(
    currentUser?.role === 'SUPER_ADMIN' ? 'team' : 'my'
  );

  // Location & Activity Log Filters (Super Admin)
  const [logUserId, setLogUserId] = useState<string>('ALL');
  const [logStartDate, setLogStartDate] = useState<string>(todayStr);
  const [logEndDate, setLogEndDate] = useState<string>(todayStr);
  const [logEventType, setLogEventType] = useState<string>('ALL');
  const [logDeviceType, setLogDeviceType] = useState<string>('ALL');

  // My Attendance Filters: defaults to Last 7 Days + Late Flag filter
  const [customFromDate, setCustomFromDate] = useState<string>(shiftIsoDate(todayStr, -6));
  const [customToDate, setCustomToDate] = useState<string>(todayStr);
  const [myLateFilter, setMyLateFilter] = useState<'ALL' | 'YES' | 'NO'>('ALL');

  // Multi-team selector for TL / Admin (defaults to ALL teams so all org users / all led team users appear)
  const myTeams = teams.filter(t => t.leaderId === currentUser?.id);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('ALL');
  const [teamUserFilter, setTeamUserFilter] = useState<string>('ALL');

  // Team Attendance Date & Late Flag Filters: defaults to Current Date
  const [teamStartDate, setTeamStartDate] = useState<string>(todayStr);
  const [teamEndDate, setTeamEndDate] = useState<string>(todayStr);
  const [teamLateFilter, setTeamLateFilter] = useState<'ALL' | 'YES' | 'NO'>('ALL');

  // Active KPI modal for card clicks
  const [activeKpiModal, setActiveKpiModal] = useState<'attendance' | 'late' | 'leaves' | 'task_hours' | 'work_hours' | null>(null);

  // Selected User / Date Range for View Details Check-In & Check-Out Log Dialog
  const [selectedLogDetail, setSelectedLogDetail] = useState<{
    userId: string;
    startDate: string;
    endDate: string;
  } | null>(null);

  const initializedRoleRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser) return;
    if (initializedRoleRef.current === currentUser.id) return;
    initializedRoleRef.current = currentUser.id;
    if (currentUser.role === 'SUPER_ADMIN') {
      setActiveTab('team');
      setSelectedTeamId('ALL');
    } else {
      setActiveTab('my');
    }
  }, [currentUser?.id, currentUser?.role]);

  if (!currentUser) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isAdminOrHR = isSuperAdmin || currentUser.role === 'ADMIN_HR';
  const isTeamLead = currentUser.role === 'TEAM_LEADER';
  const isRegularEmployee = currentUser.role === 'EMPLOYEE';

  const filteredActivityLogs = useMemo(() => {
    return (activityLogs || []).filter((log: ActivityLocationLog) => {
      if (logUserId !== 'ALL' && log.userId !== logUserId) return false;
      if (logEventType !== 'ALL' && log.eventType !== logEventType) return false;
      if (logDeviceType !== 'ALL' && log.deviceType !== logDeviceType) return false;
      if (logStartDate && log.date < logStartDate) return false;
      if (logEndDate && log.date > logEndDate) return false;
      return true;
    });
  }, [activityLogs, logUserId, logEventType, logDeviceType, logStartDate, logEndDate]);

  const userDayLocationSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        userId: string;
        userName: string;
        userRole: string;
        employeeId: string;
        date: string;
        firstLogin?: string;
        firstCheckIn?: string;
        lastCheckOut?: string;
        totalDurationMinutes: number;
        eventCount: number;
        blockedCount: number;
        capturedCount: number;
        devices: Set<string>;
        sampleLat?: number | null;
        sampleLng?: number | null;
        sampleLocationLabel?: string | null;
      }
    >();

    // Also include attendance duration fallback for matching user+date if explicit log duration missing
    const attDurationMap = new Map<string, number>();
    attendance.forEach(a => {
      if (a.workHours > 0) {
        attDurationMap.set(`${a.userId}__${a.date}`, Math.round(a.workHours * 60));
      }
    });

    const formatShortTime = (iso: string) => {
      try {
        return formatTimeInTimezone(iso, systemSettings?.timezone, { timeFormat: systemSettings?.timeFormat });
      } catch {
        return iso;
      }
    };

    filteredActivityLogs.forEach(log => {
      const k = `${log.userId}__${log.date}`;
      let entry = map.get(k);
      if (!entry) {
        entry = {
          key: k,
          userId: log.userId,
          userName: log.userName,
          userRole: log.userRole,
          employeeId: log.employeeId || '',
          date: log.date,
          totalDurationMinutes: 0,
          eventCount: 0,
          blockedCount: 0,
          capturedCount: 0,
          devices: new Set<string>(),
        };
        map.set(k, entry);
      }
      entry.eventCount += 1;
      entry.devices.add(log.deviceType);
      if (log.eventType === 'LOGIN_BLOCKED') entry.blockedCount += 1;
      if (log.locationStatus === 'CAPTURED') {
        entry.capturedCount += 1;
        if (entry.sampleLat == null && log.latitude != null) {
          entry.sampleLat = log.latitude;
          entry.sampleLng = log.longitude;
          entry.sampleLocationLabel = log.locationLabel;
        }
      } else if (!entry.sampleLocationLabel && log.locationLabel) {
        entry.sampleLocationLabel = log.locationLabel;
      }
      if (log.eventType === 'LOGIN') {
        const t = formatShortTime(log.timestamp);
        if (!entry.firstLogin) entry.firstLogin = t;
      }
      if (log.eventType === 'CHECK_IN') {
        const t = formatShortTime(log.timestamp);
        if (!entry.firstCheckIn) entry.firstCheckIn = t;
      }
      if (log.eventType === 'CHECK_OUT' || log.eventType === 'AUTO_CHECKOUT') {
        entry.lastCheckOut = formatShortTime(log.timestamp);
      }
      if (typeof log.durationMinutes === 'number' && log.durationMinutes > 0) {
        entry.totalDurationMinutes += log.durationMinutes;
      }
    });

    const rows = Array.from(map.values()).map(r => ({
      ...r,
      totalDurationMinutes: r.totalDurationMinutes > 0 ? r.totalDurationMinutes : (attDurationMap.get(r.key) || 0),
    }));

    return rows.sort((a, b) => a.date.localeCompare(b.date) || a.userName.localeCompare(b.userName));
  }, [filteredActivityLogs, attendance]);

  const exportLogsCsv = () => {
    const header = ['Date', 'Timestamp', 'Employee', 'Employee ID', 'Role', 'Event', 'Device', 'Location Status', 'Location Label', 'Latitude', 'Longitude', 'Duration (mins)', 'Notes'];
    const rows = filteredActivityLogs.map(l => [
      l.date,
      l.timestamp,
      l.userName,
      l.employeeId || '',
      l.userRole,
      l.eventType,
      l.deviceType,
      l.locationStatus,
      (l.locationLabel || '').replace(/,/g, ';'),
      l.latitude ?? '',
      l.longitude ?? '',
      l.durationMinutes ?? '',
      (l.notes || '').replace(/,/g, ';'),
    ]);
    const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `activity-location-logs-${logStartDate || 'all'}-to-${logEndDate || 'all'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // -------------------------------------------------------------
  // MY ATTENDANCE LOGIC (Employee Last 7 Days / Date Range)
  // -------------------------------------------------------------
  const safeMyFromDate = customFromDate && customToDate && customFromDate > customToDate ? customToDate : customFromDate;
  const safeMyToDate = customFromDate && customToDate && customFromDate > customToDate ? customFromDate : customToDate;

  // Today's Work Hr calculation (activeWorkSeconds sums completed sessions + live active session)
  const todayCompletedHours = attendance
    .filter(a => a.userId === currentUser.id && a.date === todayStr)
    .reduce((sum, a) => sum + (Number(a.workHours) || 0), 0);
  const todayWorkHours = isCheckedIn ? (activeWorkSeconds / 3600) : todayCompletedHours;

  const userFilteredAttendance = useMemo(() => {
    return attendance.filter(a => {
      if (a.userId !== currentUser.id) return false;
      if (safeMyFromDate && a.date < safeMyFromDate) return false;
      if (safeMyToDate && a.date > safeMyToDate) return false;
      return true;
    });
  }, [attendance, currentUser.id, safeMyFromDate, safeMyToDate]);

  const userFilteredLeaves = useMemo(() => {
    return leaveApplications.filter(l => {
      if (l.userId !== currentUser.id || l.isSoftDeleted || l.status !== 'APPROVED') return false;
      return l.startDate <= safeMyToDate && l.endDate >= safeMyFromDate;
    });
  }, [leaveApplications, currentUser.id, safeMyFromDate, safeMyToDate]);

  const userFilteredCompOffs = useMemo(() => {
    return compOffRequests.filter(co => {
      if (co.userId !== currentUser.id || co.status !== 'APPROVED') return false;
      return co.workDate >= safeMyFromDate && co.workDate <= safeMyToDate;
    });
  }, [compOffRequests, currentUser.id, safeMyFromDate, safeMyToDate]);

  const extractIsoDate = (dateStr?: string, startTimeStr?: string) => {
    if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) return dateStr.slice(0, 10);
    if (startTimeStr && /^\d{4}-\d{2}-\d{2}/.test(startTimeStr)) return startTimeStr.slice(0, 10);
    return '';
  };

  // Total Task Hours in this filtered period (including live running session on todayStr)
  const userFilteredTaskHours = useMemo(() => {
    let totalSecs = 0;
    const isTodayInRange = todayStr >= safeMyFromDate && todayStr <= safeMyToDate;

    tasks.forEach(t => {
      if (t.isSoftDeleted) return;
      const isMine = t.assigneeId === currentUser.id;
      t.worklogs?.forEach(w => {
        if (w.userId === currentUser.id || (!w.userId && isMine)) {
          const logDate = extractIsoDate(w.date, w.startTime);
          const inRange = logDate ? (logDate >= safeMyFromDate && logDate <= safeMyToDate) : false;
          if (inRange) {
            totalSecs += w.durationSeconds || 0;
          }
        }
      });
      if (isMine && t.isTimerRunning && t.activeTimerStart && isTodayInRange) {
        totalSecs += Math.max(0, Math.floor((Date.now() - new Date(t.activeTimerStart).getTime()) / 1000));
      }
    });
    return totalSecs / 3600;
  }, [tasks, currentUser.id, safeMyFromDate, safeMyToDate, todayStr]);

  const dailyUserAttendance = useMemo(() => {
    return groupDailyAttendance(userFilteredAttendance, systemSettings.morningPunchInThreshold);
  }, [userFilteredAttendance, systemSettings.morningPunchInThreshold]);

  const presentDaysCount = dailyUserAttendance.filter(a => a.status === 'PRESENT').length;

  const lateAttendanceRecords = useMemo(() => {
    return dailyUserAttendance.filter(a => a.computedIsLate);
  }, [dailyUserAttendance]);
  const totalLateFlags = lateAttendanceRecords.length;

  const totalLeavesDaysTaken = useMemo(() => {
    return userFilteredLeaves.reduce((acc, l) => acc + (l.days || 1), 0);
  }, [userFilteredLeaves]);

  const totalHoursWorkedInPeriod = useMemo(() => {
    return dailyUserAttendance.reduce((acc, a) => {
      if (a.date === todayStr && isCheckedIn) {
        return acc + activeWorkSeconds / 3600;
      }
      return acc + (a.workHours || 0);
    }, 0);
  }, [dailyUserAttendance, todayStr, isCheckedIn, activeWorkSeconds]);

  const avgWorkingHoursPerDay = useMemo(() => {
    if (dailyUserAttendance.length === 0) return 0;
    return totalHoursWorkedInPeriod / dailyUserAttendance.length;
  }, [totalHoursWorkedInPeriod, dailyUserAttendance.length]);

  const registerRows = useMemo(() => {
    const rowMap = new Map<string, {
      date: string;
      checkInCount: number;
      checkOutCount: number;
      checkIn?: string;
      checkOut?: string;
      workHours: number;
      isLate: boolean;
      currentStatus: 'CHECKED_IN' | 'CHECKED_OUT' | 'NOT_CHECKED_IN' | 'ON_LEAVE' | 'COMP_OFF' | 'MISSING_CHECKOUT';
      statusLabel: string;
      notes?: string;
      isLeave?: boolean;
      isCompOff?: boolean;
      record?: AttendanceRecord;
      sessions: AttendanceRecord[];
    }>();

    // Seed every day in [safeMyFromDate .. safeMyToDate] (capped at 120 days for safety)
    if (safeMyFromDate && safeMyToDate) {
      let cur = safeMyFromDate;
      let guard = 0;
      while (cur <= safeMyToDate && guard < 120) {
        rowMap.set(cur, {
          date: cur,
          checkInCount: 0,
          checkOutCount: 0,
          workHours: 0,
          isLate: false,
          currentStatus: 'NOT_CHECKED_IN',
          statusLabel: 'Not Checked In',
          sessions: [],
        });
        cur = shiftIsoDate(cur, 1);
        guard++;
      }
    }

    dailyUserAttendance.forEach(att => {
      const sessions = att.sessions || [att];
      const checkInCount = sessions.length;
      const checkOutCount = sessions.filter(s => Boolean(s.checkOut)).length;
      const hasOpenSession = sessions.some(s => !s.checkOut);
      const isToday = att.date === todayStr;

      const totalSecs = sessions.reduce((sum, s) => sum + getAttendanceSessionSeconds(s, {
        todayStr,
        isCurrentUserActive: s.userId === currentUser.id && isCheckedIn,
        liveSessionSeconds: currentSessionSeconds,
      }), 0);

      let currentStatus: 'CHECKED_IN' | 'CHECKED_OUT' | 'NOT_CHECKED_IN' | 'MISSING_CHECKOUT' = 'CHECKED_OUT';
      let statusLabel = 'Checked Out';
      if (isToday && (isCheckedIn || hasOpenSession)) {
        currentStatus = 'CHECKED_IN';
        statusLabel = 'Checked In';
      } else if (!isToday && hasOpenSession) {
        currentStatus = 'MISSING_CHECKOUT';
        statusLabel = 'Missing Check Out';
      } else if (checkInCount === 0) {
        currentStatus = 'NOT_CHECKED_IN';
        statusLabel = 'Not Checked In';
      }

      rowMap.set(att.date, {
        date: att.date,
        checkInCount,
        checkOutCount,
        checkIn: att.checkIn || undefined,
        checkOut: att.checkOut || undefined,
        workHours: totalSecs / 3600,
        isLate: att.computedIsLate,
        currentStatus,
        statusLabel,
        notes: att.notes,
        record: att,
        sessions,
      });
    });

    // Mark days with APPROVED leaves if no check-ins on that day
    userFilteredLeaves.forEach(l => {
      let curIso = l.startDate.split('T')[0];
      const endIso = l.endDate.split('T')[0];
      let safety = 0;
      while (curIso <= endIso && safety < 62) {
        const d = curIso;
        const existing = rowMap.get(d);
        if (d >= safeMyFromDate && d <= safeMyToDate && (!existing || existing.checkInCount === 0)) {
          rowMap.set(d, {
            date: d,
            checkInCount: 0,
            checkOutCount: 0,
            checkIn: '--:--',
            checkOut: '--:--',
            workHours: 0,
            isLate: false,
            currentStatus: 'ON_LEAVE',
            statusLabel: `${l.leaveType} Leave`,
            notes: `Approved Leave (${l.days}d): ${l.reason}`,
            isLeave: true,
            sessions: [],
          });
        }
        curIso = shiftIsoDate(curIso, 1);
        safety++;
      }
    });

    userFilteredCompOffs.forEach(co => {
      const d = co.workDate;
      const existing = rowMap.get(d);
      if (!existing || existing.checkInCount === 0) {
        rowMap.set(d, {
          date: d,
          checkInCount: 0,
          checkOutCount: 0,
          checkIn: '--:--',
          checkOut: '--:--',
          workHours: co.hoursWorked,
          isLate: false,
          currentStatus: 'COMP_OFF',
          statusLabel: 'Comp-Off Work',
          notes: `Approved Comp-off (${co.convertedDays}d): ${co.reason}`,
          isCompOff: true,
          sessions: [],
        });
      }
    });

    return Array.from(rowMap.values())
      .filter(r => {
        if (myLateFilter === 'YES') return r.isLate;
        if (myLateFilter === 'NO') return !r.isLate;
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    dailyUserAttendance,
    userFilteredLeaves,
    userFilteredCompOffs,
    todayStr,
    isCheckedIn,
    currentSessionSeconds,
    currentUser.id,
    safeMyFromDate,
    safeMyToDate,
    myLateFilter,
  ]);

  const myFilteredTotalHours = useMemo(
    () => registerRows.reduce((sum, r) => sum + (r.workHours || 0), 0),
    [registerRows]
  );

  // -------------------------------------------------------------
  // TEAM ATTENDANCE LOGIC (Super Admin & Team Leader)
  // -------------------------------------------------------------
  const safeTeamStartDate = teamStartDate && teamEndDate && teamStartDate > teamEndDate ? teamEndDate : teamStartDate;
  const safeTeamEndDate = teamStartDate && teamEndDate && teamStartDate > teamEndDate ? teamStartDate : teamEndDate;

  const teamMemberUsers = useMemo(() => {
    if (isAdminOrHR) {
      if (selectedTeamId === 'ALL') return users;
      const t = teams.find(tm => tm.id === selectedTeamId);
      if (!t) return users;
      return getTeamMemberUsers(t, users);
    }
    if (isTeamLead) {
      if (selectedTeamId === 'ALL') {
        const uids = new Set<string>([currentUser.id]);
        myTeams.forEach(t => getTeamMemberUsers(t, users).forEach(u => uids.add(u.id)));
        return users.filter(u => uids.has(u.id));
      }
      const t = teams.find(tm => tm.id === selectedTeamId);
      if (!t) return users.filter(u => myTeamMemberIds.includes(u.id) || u.id === currentUser.id);
      return getTeamMemberUsers(t, users);
    }
    return [currentUser];
  }, [isAdminOrHR, isTeamLead, selectedTeamId, teams, users, myTeams, myTeamMemberIds, currentUser]);

  const effectiveTeamUserFilter = useMemo(() => {
    if (teamUserFilter === 'ALL') return 'ALL';
    return teamMemberUsers.some(u => u.id === teamUserFilter) ? teamUserFilter : 'ALL';
  }, [teamUserFilter, teamMemberUsers]);

  const teamMemberUserIds = useMemo(() => {
    if (effectiveTeamUserFilter !== 'ALL') return [effectiveTeamUserFilter];
    return teamMemberUsers.map(u => u.id);
  }, [teamMemberUsers, effectiveTeamUserFilter]);

  // Team attendance in date range
  const teamRangeAttendance = useMemo(() => {
    return attendance.filter(a => {
      if (!teamMemberUserIds.includes(a.userId)) return false;
      if (safeTeamStartDate && a.date < safeTeamStartDate) return false;
      if (safeTeamEndDate && a.date > safeTeamEndDate) return false;
      return true;
    });
  }, [attendance, teamMemberUserIds, safeTeamStartDate, safeTeamEndDate]);

  const dailyTeamAttendance = useMemo(() => {
    return groupDailyAttendance(teamRangeAttendance, systemSettings.morningPunchInThreshold);
  }, [teamRangeAttendance, systemSettings.morningPunchInThreshold]);

  // Per-user rows for Team Attendance (all users in scope, filtered by User & Late Flag)
  const teamUserSummaryRows = useMemo(() => {
    const targetUsers = effectiveTeamUserFilter === 'ALL'
      ? teamMemberUsers
      : teamMemberUsers.filter(u => u.id === effectiveTeamUserFilter);

    return targetUsers
      .map(u => {
        const userAtts = teamRangeAttendance
          .filter(a => a.userId === u.id)
          .sort((a, b) => {
            const dc = a.date.localeCompare(b.date);
            if (dc !== 0) return dc;
            return (parseTimeToMinutes(a.checkIn) ?? 0) - (parseTimeToMinutes(b.checkIn) ?? 0) || a.id.localeCompare(b.id);
          });

        const checkInCount = userAtts.length;
        const checkOutCount = userAtts.filter(a => Boolean(a.checkOut)).length;

        const totalSeconds = userAtts.reduce((sum, rec) => {
          return sum + getAttendanceSessionSeconds(rec, {
            todayStr,
            isCurrentUserActive: rec.userId === currentUser.id && isCheckedIn,
            liveSessionSeconds: currentSessionSeconds,
            isTargetUserLoggedIn: u.isLoggedIn,
          });
        }, 0);

        const dailyAtts = groupDailyAttendance(userAtts, systemSettings.morningPunchInThreshold);
        const lateDaysCount = dailyAtts.filter(d => d.computedIsLate).length;
        const isLate = lateDaysCount > 0;

        const todayAtts = attendance.filter(a => a.userId === u.id && a.date === todayStr);
        const hasOpenToday = todayAtts.some(a => !a.checkOut);
        const isUserCurrentlyCheckedIn =
          u.id === currentUser.id ? isCheckedIn : Boolean(u.isLoggedIn || hasOpenToday);

        let currentStatus: 'CHECKED_IN' | 'CHECKED_OUT' | 'NOT_CHECKED_IN' = 'NOT_CHECKED_IN';
        if (isUserCurrentlyCheckedIn) {
          currentStatus = 'CHECKED_IN';
        } else if (checkOutCount > 0 || todayAtts.length > 0 || (u.checkOutTime && safeTeamEndDate >= todayStr)) {
          currentStatus = 'CHECKED_OUT';
        }

        return {
          user: u,
          sessions: userAtts,
          daysCount: dailyAtts.length,
          checkInCount,
          checkOutCount,
          totalSeconds,
          lateDaysCount,
          isLate,
          currentStatus,
        };
      })
      .filter(row => {
        if (teamLateFilter === 'YES') return row.isLate;
        if (teamLateFilter === 'NO') return !row.isLate;
        return true;
      })
      .sort((a, b) => a.user.name.localeCompare(b.user.name));
  }, [
    effectiveTeamUserFilter,
    teamMemberUsers,
    teamRangeAttendance,
    todayStr,
    currentUser.id,
    isCheckedIn,
    currentSessionSeconds,
    systemSettings.morningPunchInThreshold,
    attendance,
    safeTeamEndDate,
    teamLateFilter,
  ]);

  // Today stats for team
  const todayTeamAttendance = useMemo(() => {
    return groupDailyAttendance(
      attendance.filter(a => teamMemberUserIds.includes(a.userId) && a.date === todayStr),
      systemSettings.morningPunchInThreshold
    );
  }, [attendance, teamMemberUserIds, todayStr, systemSettings.morningPunchInThreshold]);

  const todayPresentCount = useMemo(() => {
    const ids = new Set<string>();
    todayTeamAttendance.forEach(a => {
      if (a.status === 'PRESENT' || a.checkIn) ids.add(a.userId);
    });
    teamMemberUsers.forEach(u => {
      if (teamMemberUserIds.includes(u.id) && (u.isLoggedIn || u.status === 'ONLINE')) ids.add(u.id);
    });
    return ids.size;
  }, [todayTeamAttendance, teamMemberUsers, teamMemberUserIds]);
  const todayAbsentCount = Math.max(0, teamMemberUserIds.length - todayPresentCount);

  const teamTotalWorkHrs = useMemo(() => {
    return teamUserSummaryRows.reduce((acc, r) => acc + r.totalSeconds / 3600, 0);
  }, [teamUserSummaryRows]);

  // Total Task Hours logged by team members in this period
  const teamTotalTaskHrs = useMemo(() => {
    let secs = 0;
    const isTodayInRange = todayStr >= safeTeamStartDate && todayStr <= safeTeamEndDate;
    tasks.forEach(t => {
      if (!t.isSoftDeleted && teamMemberUserIds.includes(t.assigneeId)) {
        t.worklogs?.forEach(w => {
          const logDate = extractIsoDate(w.date, w.startTime);
          if (logDate && logDate >= safeTeamStartDate && logDate <= safeTeamEndDate) {
            secs += w.durationSeconds || 0;
          }
        });
        if (t.isTimerRunning && t.activeTimerStart && isTodayInRange) {
          secs += Math.max(0, Math.floor((Date.now() - new Date(t.activeTimerStart).getTime()) / 1000));
        }
      }
    });
    return secs / 3600;
  }, [tasks, teamMemberUserIds, safeTeamStartDate, safeTeamEndDate, todayStr]);

  const teamLateFlagsCount = useMemo(() => {
    return dailyTeamAttendance.filter(a => a.computedIsLate).length;
  }, [dailyTeamAttendance]);

  const teamLeavesCount = useMemo(() => {
    return leaveApplications.filter(l => {
      if (!teamMemberUserIds.includes(l.userId) || l.isSoftDeleted || l.status !== 'APPROVED') return false;
      return l.startDate <= safeTeamEndDate && l.endDate >= safeTeamStartDate;
    }).length;
  }, [leaveApplications, teamMemberUserIds, safeTeamStartDate, safeTeamEndDate]);

  const getDayOfWeek = (dateStr: string) => {
    try {
      return formatWeekdayInTimezone(dateStr, systemSettings?.timezone);
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Title Banner with Integrated <=3 Buttons & Right-Side Check In/Out */}
      <PageTitleBar
        title={
          <h1 className="text-2xl font-extrabold text-brand-500 tracking-tight flex items-center gap-2">
            <Clock className="w-6 h-6 text-brand-500" /> Attendance &amp; Work Hours Log
          </h1>
        }
        subtitle={
          activeTab === 'my'
            ? 'Personal attendance register, monthly working hours, late arrival flags, and leave records.'
            : activeTab === 'logs'
            ? 'Super Admin audit log: track user-wise and day-wise logins, check-ins, locations, devices, and session durations.'
            : 'Team attendance oversight, real-time presence, work hours tracking, and member timesheets.'
        }
        actionButtonCount={(isTeamLead || isAdminOrHR ? (isSuperAdmin ? 3 : 2) : 0)}
        actions={
          (isTeamLead || isAdminOrHR) ? (
            <div className="flex flex-wrap items-center gap-2.5 max-w-full">
              <button
                type="button"
                onClick={() => setActiveTab('my')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm whitespace-nowrap no-underline ${
                  activeTab === 'my' ? 'font-black ring-2 ring-white/80' : ''
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>My Attendance</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('team')}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm whitespace-nowrap no-underline ${
                  activeTab === 'team' ? 'font-black ring-2 ring-white/80' : ''
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Team Attendance</span>
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('logs');
                    refreshActivityLogs();
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shadow-sm whitespace-nowrap no-underline ${
                    activeTab === 'logs' ? 'font-black ring-2 ring-white/80' : ''
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Location Logs</span>
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      {/* Colored Status Notification Banner */}
      {currentUser.role !== 'SUPER_ADMIN' && !isCheckedIn ? (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 border-l-4 border-l-amber-500 text-xs text-amber-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span><strong>Not Checked In:</strong> Punch in to track today&apos;s shift hours and unlock task timers.</span>
          </div>
        </div>
      ) : totalLateFlags >= (systemSettings.lateArrivalFlagLimit || 3) ? (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 border-l-4 border-l-rose-500 text-xs text-rose-900 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
          <span><strong>Late Threshold Alert:</strong> You have {totalLateFlags} late flag(s) in this period (policy limit: {systemSettings.lateArrivalFlagLimit || 3} after {systemSettings.morningPunchInThreshold}).</span>
        </div>
      ) : isCheckedIn ? (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-500 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span><strong>Active Shift Running:</strong> Checked in today. Task timers and live attendance hours are syncing automatically.</span>
        </div>
      ) : null}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ───────────────────────────────────────────────────────────── */}
      {/* MY ATTENDANCE TAB CONTENT */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === 'my' && (
        <div className="space-y-6 animate-in fade-in">
          {/* Top 5 Stat Boxes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            
            {/* Box 1: Today's Work Hr */}
            <div className="card-clean p-4 flex flex-col justify-between border-l-4 border-l-brand-500 hover:shadow-md transition-all">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider">
                    Today&apos;s Work Hr
                  </p>
                  <InfoTooltip title="Today's Work Hours" align="left" content="Live total shift duration recorded for today across check-in sessions." />
                </div>
                <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {formatHoursDecimal(todayWorkHours)}
                </h3>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {isCheckedIn ? '⚡ Active Check-In Session' : 'Logged for today'}
                </p>
              </div>
            </div>

            {/* Box 2: Total Work Hrs (Current Month / Filtered) */}
            <div
              onClick={() => setActiveKpiModal('work_hours')}
              className="card-clean p-4 flex flex-col justify-between border-l-4 border-l-blue-500 hover:shadow-md transition-all cursor-pointer group"
              title="Click to view work hours breakdown"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider group-hover:text-blue-600 transition-colors">
                    Total Work Hrs (Period)
                  </p>
                  <InfoTooltip title="Total Work Hours" align="left" content="Sum of recorded punch-in/out shift hours for the selected date range." />
                </div>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all flex items-center justify-center">
                  <Briefcase className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {formatHoursDecimal(totalHoursWorkedInPeriod)}
                </h3>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  Avg: {formatHoursDecimal(avgWorkingHoursPerDay)} / day ({presentDaysCount} days)
                </p>
              </div>
            </div>

            {/* Box 3: Total Task Hrs (Current Month / Filtered) */}
            <div
              onClick={() => setActiveKpiModal('task_hours')}
              className="card-clean p-4 flex flex-col justify-between border-l-4 border-l-emerald-500 hover:shadow-md transition-all cursor-pointer group"
              title="Click to view task hours details"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider group-hover:text-emerald-600 transition-colors">
                    Total Task Hrs (Period)
                  </p>
                  <InfoTooltip title="Total Task Hours" content="Total time logged via live task worklog timers during the selected period." />
                </div>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-all flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {formatHoursDecimal(userFilteredTaskHours)}
                </h3>
                <p className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                  Logged on Task Sessions
                </p>
              </div>
            </div>

            {/* Box 4: Late Arrival Flags */}
            <div
              onClick={() => setActiveKpiModal('late')}
              className="card-clean p-4 flex flex-col justify-between border-l-4 border-l-amber-500 hover:shadow-md transition-all cursor-pointer group"
              title="Click to view late arrival records and timestamps"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider group-hover:text-amber-600 transition-colors">
                    Late Arrival Flags
                  </p>
                  <InfoTooltip title="Late Arrival Flags" content={`Number of check-ins recorded after ${systemSettings.morningPunchInThreshold || '09:30 AM'} threshold (limit: ${systemSettings.lateArrivalFlagLimit || 3}).`} />
                </div>
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-all flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {totalLateFlags} Flags
                </h3>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {totalLateFlags > 0 ? `⚠️ Punch-in after ${systemSettings.morningPunchInThreshold || '10:00 AM'}` : '✅ 100% On-Time Record'}
                </p>
              </div>
            </div>

            {/* Box 5: Leave Details */}
            <div
              onClick={() => setActiveKpiModal('leaves')}
              className="card-clean p-4 flex flex-col justify-between border-l-4 border-l-purple-500 hover:shadow-md transition-all cursor-pointer group"
              title="Click to view leaves and comp-off details"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider group-hover:text-purple-600 transition-colors">
                    Leave Details
                  </p>
                  <InfoTooltip title="Approved Leave Summary" content="Approved leave days and approved comp-off days falling inside the selected filter period." />
                </div>
                <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 group-hover:bg-purple-600 group-hover:text-white transition-all flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {totalLeavesDaysTaken} Days
                </h3>
                <p className="text-[10px] text-purple-700 font-semibold mt-0.5">
                  Comp-Off: {userFilteredCompOffs.length} Day(s)
                </p>
              </div>
            </div>

          </div>

          {/* Date Duration & Late Flag Filter Bar (Defaults to Last 7 Days) */}
          <div className="card-clean p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3">
              <div>
                <h2 className="font-extrabold text-sm text-zinc-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-brand-500" /> Attendance &amp; Work Session Log
                </h2>
                <p className="text-xs text-zinc-500">
                  Showing day-wise check-in &amp; check-out summary, working hours, late flags, and current status (default: last 7 days).
                </p>
              </div>

              {/* Quick Range Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => { setCustomFromDate(shiftIsoDate(todayStr, -6)); setCustomToDate(todayStr); }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-brand-500 text-zinc-800 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
                >
                  Last 7 Days
                </button>
                <button
                  type="button"
                  onClick={() => { setCustomFromDate(todayStr); setCustomToDate(todayStr); }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-brand-500 text-zinc-800 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCustomFromDate(`${currentYearStr}-${String(currentMonthIdx + 1).padStart(2, '0')}-01`);
                    setCustomToDate(todayStr);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-100 hover:bg-brand-500 text-zinc-800 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
                >
                  This Month
                </button>
              </div>
            </div>

            {/* Filter Inputs: From Date, To Date, Late Flag */}
            <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">From Date</label>
                  <input
                    type="date"
                    value={customFromDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomFromDate(val);
                      if (val && customToDate && customToDate < val) setCustomToDate(val);
                    }}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">To Date</label>
                  <input
                    type="date"
                    min={customFromDate || undefined}
                    value={customToDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomToDate(customFromDate && val && val < customFromDate ? customFromDate : val);
                    }}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">Late Flag</label>
                  <select
                    value={myLateFilter}
                    onChange={(e) => setMyLateFilter(e.target.value as 'ALL' | 'YES' | 'NO')}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                  >
                    <option value="ALL">All</option>
                    <option value="YES">Yes (Late)</option>
                    <option value="NO">No (On Time)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center space-x-3 text-xs font-medium text-zinc-600">
                <span>Days Shown: <strong className="text-zinc-900">{registerRows.length}</strong></span>
                <span>•</span>
                <span>Work Hours: <strong className="text-brand-600 font-mono">{formatHoursDecimal(myFilteredTotalHours)}</strong></span>
                <span>•</span>
                <span>Task Hours: <strong className="text-emerald-600 font-mono">{formatHoursDecimal(userFilteredTaskHours)}</strong></span>
              </div>
            </div>
          </div>

          {/* Employee Attendance Register Table */}
          <div className="card-clean overflow-hidden">
            <div className="p-4 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-zinc-900">
                Attendance Log ({formatDateDDMMYYYY(safeMyFromDate)} to {formatDateDDMMYYYY(safeMyToDate)})
              </h3>
              <span className="text-xs font-bold text-zinc-500">
                {registerRows.length} Day(s) Found
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 text-zinc-500 font-bold uppercase tracking-wider text-[10px] border-b border-zinc-200">
                  <tr>
                    <th className="py-3 px-4">Date &amp; Day</th>
                    <th className="py-3 px-4 text-center">Check-In / Check-Out Count</th>
                    <th className="py-3 px-4">Total Working Hrs</th>
                    <th className="py-3 px-4 text-center">Late Flag</th>
                    <th className="py-3 px-4">Current Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {registerRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-12 text-center text-zinc-400">
                        No attendance records match the selected date range and late flag filter.
                      </td>
                    </tr>
                  ) : (
                    registerRows.map((row) => {
                      const isLeaveRow = row.isLeave;
                      const isCompOffRow = row.isCompOff;

                      return (
                        <tr
                          key={row.date}
                          className={`transition-colors ${
                            isLeaveRow
                              ? 'bg-amber-50/60 hover:bg-amber-100/60'
                              : isCompOffRow
                              ? 'bg-indigo-50/60 hover:bg-indigo-100/60'
                              : row.isLate
                              ? 'bg-amber-50/30 hover:bg-zinc-50'
                              : 'hover:bg-zinc-50'
                          }`}
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="font-bold text-zinc-900">{formatDateDDMMYYYY(row.date)}</span>
                            <span className="text-zinc-500 font-medium ml-1.5">({getDayOfWeek(row.date)})</span>
                          </td>

                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span className="px-2.5 py-1 rounded-lg bg-zinc-100 border border-zinc-200 font-mono font-bold text-zinc-800">
                              {row.checkInCount} In / {row.checkOutCount} Out
                            </span>
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-zinc-900 whitespace-nowrap">
                            <span>{row.workHours > 0 ? formatHoursDecimal(row.workHours) : '00:00'}</span>
                          </td>

                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {row.isLate ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-200">
                                Yes (Late)
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                                No
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {row.currentStatus === 'CHECKED_IN' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 inline-flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                Checked In
                              </span>
                            ) : row.currentStatus === 'CHECKED_OUT' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-zinc-200 text-zinc-800">
                                Checked Out
                              </span>
                            ) : row.currentStatus === 'MISSING_CHECKOUT' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800">
                                Missing Check Out
                              </span>
                            ) : row.currentStatus === 'ON_LEAVE' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-200 text-amber-900">
                                {row.statusLabel}
                              </span>
                            ) : row.currentStatus === 'COMP_OFF' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-200 text-indigo-900">
                                {row.statusLabel}
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-zinc-100 text-zinc-500">
                                Not Checked In
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedLogDetail({
                                  userId: currentUser.id,
                                  startDate: row.date,
                                  endDate: row.date,
                                })
                              }
                              className="px-3 py-1.5 bg-brand-50 hover:bg-brand-500 text-brand-700 hover:text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot className="bg-zinc-950 text-white border-t-2 border-brand-500">
                  <tr>
                    <td colSpan={2} className="py-3 px-4 font-extrabold text-xs uppercase tracking-wider">
                      Total Hours ({formatDateDDMMYYYY(safeMyFromDate)} to {formatDateDDMMYYYY(safeMyToDate)})
                    </td>
                    <td className="py-3 px-4 font-mono font-black text-brand-400 text-sm whitespace-nowrap">
                      {formatHoursDecimal(myFilteredTotalHours)}
                    </td>
                    <td colSpan={3} className="py-3 px-4 text-right text-[11px] text-zinc-300">
                      {presentDaysCount} Present Day(s) • {userFilteredAttendance.length} Check-In Session(s)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* TEAM ATTENDANCE TAB CONTENT (Super Admin & Team Leader) */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === 'team' && (
        <div className="space-y-6 animate-in fade-in">
          
          {/* Team Selector & Date Range & Late Flag Filter Bar */}
          <div className="card-clean p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-900">
                    {isAdminOrHR ? 'All Users Attendance Supervision' : 'Team Attendance Supervision'}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {isAdminOrHR
                      ? 'All users check-in & check-out counts, working hours, late flags, and live status (default: current date).'
                      : 'All team members including Team Leader — check-in & check-out counts, working hours, late flags, and live status (default: current date).'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Team Dropdown (Super Admin/HR always; TL when leading multiple teams) */}
                {(isAdminOrHR || myTeams.length > 1) && (
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">Select Team</label>
                    <select
                      value={selectedTeamId}
                      onChange={(e) => {
                        setSelectedTeamId(e.target.value);
                        setTeamUserFilter('ALL');
                      }}
                      className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                    >
                      <option value="ALL">{isAdminOrHR ? 'All Teams' : 'All Led Teams'}</option>
                      {(isTeamLead ? myTeams : teams).map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({getTeamMemberUsers(t, users).length} members)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* User Selection Dropdown */}
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">Select User</label>
                  <select
                    value={effectiveTeamUserFilter}
                    onChange={(e) => setTeamUserFilter(e.target.value)}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                  >
                    <option value="ALL">All Users ({teamMemberUsers.length})</option>
                    {teamMemberUsers.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.employeeId ? `(${u.employeeId})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date Range: From */}
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">From Date</label>
                  <input
                    type="date"
                    value={teamStartDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTeamStartDate(val);
                      if (val && teamEndDate && teamEndDate < val) setTeamEndDate(val);
                    }}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                  />
                </div>

                {/* Date Range: To */}
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">To Date</label>
                  <input
                    type="date"
                    min={teamStartDate || undefined}
                    value={teamEndDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTeamEndDate(teamStartDate && val && val < teamStartDate ? teamStartDate : val);
                    }}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                  />
                </div>

                {/* Late Flag Filter */}
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">Late Flag</label>
                  <select
                    value={teamLateFilter}
                    onChange={(e) => setTeamLateFilter(e.target.value as 'ALL' | 'YES' | 'NO')}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                  >
                    <option value="ALL">All</option>
                    <option value="YES">Yes (Late)</option>
                    <option value="NO">No (On Time)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Team Attendance Summary Box (6 Cards) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* Present Today */}
            <div className="card-clean p-3.5 bg-emerald-50/50 border-emerald-200 text-center">
              <div className="flex items-center justify-center space-x-1 text-emerald-600 mb-1">
                <UserCheck className="w-4 h-4" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Present (Today)</span>
              </div>
              <p className="text-xl font-black text-emerald-700 font-mono">{todayPresentCount}</p>
              <span className="text-[10px] text-emerald-800 font-medium">Checked-in</span>
            </div>

            {/* Absent Today */}
            <div className="card-clean p-3.5 bg-rose-50/50 border-rose-200 text-center">
              <div className="flex items-center justify-center space-x-1 text-rose-600 mb-1">
                <UserX className="w-4 h-4" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Absent (Today)</span>
              </div>
              <p className="text-xl font-black text-rose-700 font-mono">{todayAbsentCount}</p>
              <span className="text-[10px] text-rose-800 font-medium">Not checked-in</span>
            </div>

            {/* Total Work Hours */}
            <div className="card-clean p-3.5 bg-blue-50/50 border-blue-200 text-center">
              <div className="flex items-center justify-center space-x-1 text-blue-600 mb-1">
                <Clock className="w-4 h-4" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Work Hrs</span>
              </div>
              <p className="text-xl font-black text-blue-700 font-mono">{formatHoursDecimal(teamTotalWorkHrs)}</p>
              <span className="text-[10px] text-blue-800 font-medium">Punch Attendance</span>
            </div>

            {/* Total Task Hours */}
            <div className="card-clean p-3.5 bg-amber-50/50 border-amber-200 text-center">
              <div className="flex items-center justify-center space-x-1 text-amber-600 mb-1">
                <Briefcase className="w-4 h-4" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Task Hrs</span>
              </div>
              <p className="text-xl font-black text-amber-700 font-mono">{formatHoursDecimal(teamTotalTaskHrs)}</p>
              <span className="text-[10px] text-amber-800 font-medium">Timer Worklogs</span>
            </div>

            {/* Late Flags */}
            <div className="card-clean p-3.5 bg-purple-50/50 border-purple-200 text-center">
              <div className="flex items-center justify-center space-x-1 text-purple-600 mb-1">
                <AlertTriangle className="w-4 h-4" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Late Flags</span>
              </div>
              <p className="text-xl font-black text-purple-700 font-mono">{teamLateFlagsCount}</p>
              <span className="text-[10px] text-purple-800 font-medium">&gt; {systemSettings.morningPunchInThreshold || '10:00 AM'} Punch</span>
            </div>

            {/* Leaves */}
            <div className="card-clean p-3.5 bg-zinc-50 border-zinc-200 text-center">
              <div className="flex items-center justify-center space-x-1 text-zinc-600 mb-1">
                <CalendarDays className="w-4 h-4" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Leaves</span>
              </div>
              <p className="text-xl font-black text-zinc-800 font-mono">{teamLeavesCount}</p>
              <span className="text-[10px] text-zinc-600 font-medium">Active / Approved</span>
            </div>
          </div>

          {/* Team / All Users Attendance Table */}
          <div className="card-clean overflow-hidden">
            <div className="p-4 border-b border-zinc-100 bg-zinc-50/70 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-sm text-zinc-900">
                User Attendance Summary ({formatDateDDMMYYYY(safeTeamStartDate)}
                {safeTeamStartDate !== safeTeamEndDate ? ` to ${formatDateDDMMYYYY(safeTeamEndDate)}` : ''})
              </h3>
              <span className="text-xs font-bold text-zinc-500">
                {teamUserSummaryRows.length} User(s) • {teamUserSummaryRows.reduce((s, r) => s + r.checkInCount, 0)} Check-In(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 text-zinc-500 font-bold uppercase tracking-wider text-[10px] border-b border-zinc-200">
                  <tr>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4 text-center">Check-In / Check-Out Count</th>
                    <th className="py-3 px-4">Total Working Hrs</th>
                    <th className="py-3 px-4 text-center">Late Flag</th>
                    <th className="py-3 px-4">Current Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {teamUserSummaryRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-12 text-center text-zinc-400">
                        No users match the selected team, user, date range, and late flag filters.
                      </td>
                    </tr>
                  ) : (
                    teamUserSummaryRows.map((row) => {
                      const memberUser = row.user;
                      return (
                        <tr key={memberUser.id} className="hover:bg-zinc-50 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center space-x-2.5">
                              {memberUser.avatar ? (
                                <img
                                  src={memberUser.avatar}
                                  alt={memberUser.name}
                                  className="w-7 h-7 rounded-full object-cover border border-zinc-200"
                                />
                              ) : (
                                <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 text-[10px] font-bold flex items-center justify-center">
                                  {memberUser.name?.charAt(0) || 'U'}
                                </div>
                              )}
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-zinc-900">{memberUser.name}</span>
                                  {memberUser.employeeId && (
                                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-700">
                                      {memberUser.employeeId}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-zinc-500 font-semibold block">
                                  {memberUser.title || memberUser.role.replace('_', ' ')}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            <span className="px-2.5 py-1 rounded-lg bg-zinc-100 border border-zinc-200 font-mono font-bold text-zinc-800">
                              {row.checkInCount} In / {row.checkOutCount} Out
                            </span>
                            {safeTeamStartDate !== safeTeamEndDate && row.daysCount > 0 && (
                              <span className="block text-[10px] text-zinc-500 mt-0.5">
                                {row.daysCount} day(s)
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-zinc-900 whitespace-nowrap">
                            <span>{formatSecondsToHHMM(row.totalSeconds)}</span>
                          </td>

                          <td className="py-3 px-4 text-center whitespace-nowrap">
                            {row.isLate ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-200">
                                Yes{row.lateDaysCount > 1 ? ` (${row.lateDaysCount})` : ''}
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                                No
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {row.currentStatus === 'CHECKED_IN' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800 inline-flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                Checked In
                              </span>
                            ) : row.currentStatus === 'CHECKED_OUT' ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-zinc-200 text-zinc-800">
                                Checked Out
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-zinc-100 text-zinc-500">
                                Not Checked In
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedLogDetail({
                                  userId: memberUser.id,
                                  startDate: safeTeamStartDate,
                                  endDate: safeTeamEndDate,
                                })
                              }
                              className="px-3 py-1.5 bg-brand-50 hover:bg-brand-500 text-brand-700 hover:text-white rounded-lg text-xs font-bold transition-colors cursor-pointer"
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot className="bg-zinc-950 text-white border-t-2 border-brand-500">
                  <tr>
                    <td className="py-3 px-4 font-extrabold text-xs uppercase tracking-wider">
                      Total ({teamUserSummaryRows.length} User(s))
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-xs text-zinc-300">
                      {teamUserSummaryRows.reduce((s, r) => s + r.checkInCount, 0)} In /{' '}
                      {teamUserSummaryRows.reduce((s, r) => s + r.checkOutCount, 0)} Out
                    </td>
                    <td className="py-3 px-4 font-mono font-black text-brand-400 text-sm whitespace-nowrap">
                      {formatSecondsToHHMM(teamUserSummaryRows.reduce((s, r) => s + r.totalSeconds, 0))}
                    </td>
                    <td colSpan={3} className="py-3 px-4 text-right text-[11px] text-zinc-300">
                      {formatDateDDMMYYYY(safeTeamStartDate)}
                      {safeTeamStartDate !== safeTeamEndDate ? ` to ${formatDateDDMMYYYY(safeTeamEndDate)}` : ''}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* KPI DETAIL MODALS (ON CLICK OF TOP 4 ATTENDANCE CARDS) */}
      {/* ───────────────────────────────────────────────────────────── */}

      {/* 1. Modal: Attendance Breakdown */}
      {activeKpiModal === 'attendance' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-900">Period Attendance Details</h3>
                  <p className="text-xs text-zinc-500">{formatDateDDMMYYYY(safeMyFromDate)} to {formatDateDDMMYYYY(safeMyToDate)}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <p className="text-[10px] font-bold text-emerald-800 uppercase">Present Days</p>
                <p className="text-xl font-black text-emerald-700 mt-1">{presentDaysCount}d</p>
              </div>
              <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
                <p className="text-[10px] font-bold text-zinc-500 uppercase">Days in Range</p>
                <p className="text-xl font-black text-zinc-800 mt-1">{registerRows.length}d</p>
              </div>
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                <p className="text-[10px] font-bold text-blue-800 uppercase">Total Hours</p>
                <p className="text-xl font-black text-blue-700 font-mono mt-1">{formatHoursDecimal(totalHoursWorkedInPeriod)}</p>
              </div>
            </div>

            <p className="text-xs text-zinc-600">
              You have completed <strong>{presentDaysCount}</strong> present day(s) between <strong>{formatDateDDMMYYYY(safeMyFromDate)}</strong> and <strong>{formatDateDDMMYYYY(safeMyToDate)}</strong>.
            </p>

            <div className="pt-3 border-t border-zinc-100 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Modal: Late Arrival Flags */}
      {activeKpiModal === 'late' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-amber-600 text-white flex items-center justify-center font-bold">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-900">Late Arrival Flags ({totalLateFlags})</h3>
                  <p className="text-xs text-zinc-500">Punch-ins recorded after the 09:30 AM threshold</p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {lateAttendanceRecords.length === 0 ? (
              <div className="py-8 text-center text-zinc-400 text-xs">
                🎉 Congratulations! No late arrival flags recorded for {formatDateDDMMYYYY(safeMyFromDate)} to {formatDateDDMMYYYY(safeMyToDate)}.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {lateAttendanceRecords.map(r => (
                  <div key={r.id} className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-amber-900">{formatDateDDMMYYYY(r.date)}</p>
                      <p className="text-[10px] text-amber-700">Punch-in: <strong className="font-mono">{r.checkIn}</strong> (Threshold: 09:30 AM)</p>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200 text-amber-900">
                      Flagged
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-zinc-100 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Modal: My Leaves & Comp-off */}
      {activeKpiModal === 'leaves' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-900">My Leaves &amp; Comp-Off Details</h3>
                  <p className="text-xs text-zinc-500">Summary for {formatDateDDMMYYYY(safeMyFromDate)} to {formatDateDDMMYYYY(safeMyToDate)}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl">
                <p className="text-[10px] font-bold text-purple-900 uppercase">Leaves Taken</p>
                <p className="text-xl font-black text-purple-700 mt-1">{totalLeavesDaysTaken} Days</p>
              </div>
              <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-xl">
                <p className="text-[10px] font-bold text-indigo-900 uppercase">Comp-off Credits</p>
                <p className="text-xl font-black text-indigo-700 mt-1">{userFilteredCompOffs.length} Days</p>
              </div>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto">
              <h4 className="font-bold text-xs text-zinc-900">Applied Leaves ({userFilteredLeaves.length})</h4>
              {userFilteredLeaves.length === 0 ? (
                <p className="text-xs text-zinc-400 text-center py-2">No leave applications for this month.</p>
              ) : (
                userFilteredLeaves.map(l => (
                  <div key={l.id} className="p-2.5 bg-zinc-50 rounded-xl border border-zinc-200 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-bold text-zinc-900">{l.leaveType} LEAVE • {l.days} day(s)</p>
                      <p className="text-[10px] text-zinc-500">{formatDateDDMMYYYY(l.startDate)} to {formatDateDDMMYYYY(l.endDate)}</p>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                      {l.status}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-zinc-100 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Modal: Work Hours Analysis */}
      {activeKpiModal === 'work_hours' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
                  <Briefcase className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-900">Total Work Hours Breakdown</h3>
                  <p className="text-xs text-zinc-500">
                    {formatDateDDMMYYYY(safeMyFromDate)} to {formatDateDDMMYYYY(safeMyToDate)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                <p className="text-[10px] font-bold text-blue-900 uppercase">Total Logged</p>
                <p className="text-xl font-black text-blue-700 font-mono mt-1">{formatHoursDecimal(totalHoursWorkedInPeriod)}</p>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <p className="text-[10px] font-bold text-emerald-900 uppercase">Average / Day</p>
                <p className="text-xl font-black text-emerald-700 font-mono mt-1">{formatHoursDecimal(avgWorkingHoursPerDay)}</p>
              </div>
            </div>

            <p className="text-xs text-zinc-600">
              Total hours recorded: <strong className="font-mono">{formatHoursDecimal(totalHoursWorkedInPeriod)}</strong> across {presentDaysCount} attended sessions.
            </p>

            <div className="pt-3 border-t border-zinc-100 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Modal: Task Hours Analysis */}
      {activeKpiModal === 'task_hours' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-900">Task Session Hours Details</h3>
                  <p className="text-xs text-zinc-500">
                    {formatDateDDMMYYYY(safeMyFromDate)} to {formatDateDDMMYYYY(safeMyToDate)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-center">
              <p className="text-[10px] font-bold text-emerald-900 uppercase">Total Task Worklog Duration</p>
              <p className="text-2xl font-black text-emerald-700 mt-1 font-mono">{formatHoursDecimal(userFilteredTaskHours)}</p>
            </div>

            <p className="text-xs text-zinc-600">
              Sum of all live timer and manual work session logs recorded on assigned tasks during this period.
            </p>

            <div className="pt-3 border-t border-zinc-100 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* LOCATION & ACCESS LOGS TAB (SUPER ADMIN ONLY)                 */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === 'logs' && isSuperAdmin && (
        <div className="space-y-6 animate-in fade-in">
          {/* Filter Bar */}
          <div className="card-clean p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-brand-500" />
                <h3 className="text-sm font-black text-zinc-950">User-Wise &amp; Day-Wise Location &amp; Access Audit</h3>
                <InfoTooltip
                  title="Location & Access Logs"
                  content="Shows every login, blocked mobile login, check-in, check-out, auto-checkout, and logout with GPS coordinates, device type, and total duration."
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => refreshActivityLogs()}
                  className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Logs</span>
                </button>
                <button
                  type="button"
                  onClick={exportLogsCsv}
                  className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Quick Duration Presets */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[11px] font-bold text-zinc-500 mr-1">Quick Range:</span>
              <button
                type="button"
                onClick={() => { setLogStartDate(todayStr); setLogEndDate(todayStr); }}
                className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-[11px] font-bold cursor-pointer transition-all"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogStartDate(shiftIsoDate(todayStr, -7));
                  setLogEndDate(todayStr);
                }}
                className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-[11px] font-bold cursor-pointer transition-all"
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogStartDate(`${currentYearStr}-${String(currentMonthIdx + 1).padStart(2, '0')}-01`);
                  setLogEndDate(todayStr);
                }}
                className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-[11px] font-bold cursor-pointer transition-all"
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => { setLogStartDate(''); setLogEndDate(''); }}
                className="px-2.5 py-1 rounded-lg bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-[11px] font-bold cursor-pointer transition-all"
              >
                All Dates
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 mb-1">User</label>
                <select
                  value={logUserId}
                  onChange={(e) => setLogUserId(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900"
                >
                  <option value="ALL">All Employees ({users.length})</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.employeeId || u.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 mb-1">From Date</label>
                <input
                  type="date"
                  value={logStartDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLogStartDate(val);
                    if (val && logEndDate && logEndDate < val) setLogEndDate(val);
                  }}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 mb-1">To Date</label>
                <input
                  type="date"
                  min={logStartDate || undefined}
                  value={logEndDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLogEndDate(logStartDate && val && val < logStartDate ? logStartDate : val);
                  }}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 mb-1">Event Type</label>
                <select
                  value={logEventType}
                  onChange={(e) => setLogEventType(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900"
                >
                  <option value="ALL">All Events</option>
                  <option value="LOGIN">Login</option>
                  <option value="LOGIN_BLOCKED">Login Blocked</option>
                  <option value="CHECK_IN">Check In</option>
                  <option value="CHECK_OUT">Check Out</option>
                  <option value="AUTO_CHECKOUT">Auto Check Out</option>
                  <option value="LOGOUT">Logout</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 mb-1">Device</label>
                <select
                  value={logDeviceType}
                  onChange={(e) => setLogDeviceType(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900"
                >
                  <option value="ALL">All Devices</option>
                  <option value="MOBILE">Mobile</option>
                  <option value="TABLET">Tablet</option>
                  <option value="DESKTOP">Desktop</option>
                </select>
              </div>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="card-clean p-4 border-l-4 border-l-brand-500">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-zinc-500 uppercase">Matching Events</p>
                <InfoTooltip title="Total Events" content="Total login, check-in, check-out, logout, and blocked attempt logs in the selected duration." />
              </div>
              <p className="text-2xl font-black text-zinc-950 font-mono mt-1">{filteredActivityLogs.length}</p>
            </div>
            <div className="card-clean p-4 border-l-4 border-l-emerald-500">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-zinc-500 uppercase">GPS Captured</p>
                <InfoTooltip title="GPS Captured" content="Logs containing verified device latitude and longitude coordinates." />
              </div>
              <p className="text-2xl font-black text-emerald-700 font-mono mt-1">
                {filteredActivityLogs.filter(l => l.locationStatus === 'CAPTURED').length}
              </p>
            </div>
            <div className="card-clean p-4 border-l-4 border-l-rose-500">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-zinc-500 uppercase">Blocked Mobile</p>
                <InfoTooltip title="Blocked Attempts" content="Mobile or tablet login attempts blocked due to missing GPS or Super Admin restriction." />
              </div>
              <p className="text-2xl font-black text-rose-600 font-mono mt-1">
                {filteredActivityLogs.filter(l => l.eventType === 'LOGIN_BLOCKED').length}
              </p>
            </div>
            <div className="card-clean p-4 border-l-4 border-l-blue-500">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold text-zinc-500 uppercase">Logged Duration</p>
                <InfoTooltip title="Logged Duration" content="Combined session/shift duration across the grouped user-day summaries." />
              </div>
              <p className="text-2xl font-black text-blue-700 font-mono mt-1">
                {(() => {
                  const mins = userDayLocationSummary.reduce((acc, r) => acc + r.totalDurationMinutes, 0);
                  return formatSecondsToHHMM(mins * 60);
                })()}
              </p>
            </div>
          </div>

          {/* User-Wise & Day-Wise Summary Table / Mobile Cards */}
          <div className="card-clean overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-zinc-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h4 className="font-black text-sm text-zinc-950">User-Wise &amp; Day-Wise Duration Summary</h4>
                <InfoTooltip title="Daily Breakdown" content="Aggregates login time, check-in, check-out, devices used, location, and total duration per employee per day." />
              </div>
              <span className="text-xs font-bold text-zinc-500">{userDayLocationSummary.length} Day Record(s)</span>
            </div>

            {userDayLocationSummary.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">No activity location logs match the selected filters.</div>
            ) : (
              <>
                {/* Mobile/Tablet Friendly Cards */}
                <div className="md:hidden divide-y divide-zinc-100">
                  {userDayLocationSummary.map(row => (
                    <div key={row.key} className="p-4 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold text-zinc-950">
                            {row.userName}{' '}
                            {row.employeeId && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-800 font-black">
                                {row.employeeId}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-zinc-500">{formatDateDDMMYYYY(row.date)} • {row.userRole.replace('_', ' ')}</p>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-zinc-950 text-white font-mono font-bold text-[11px]">
                          {formatSecondsToHHMM(row.totalDurationMinutes * 60)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px] text-zinc-700">
                        <span>Login: <strong>{row.firstLogin || '-'}</strong></span>
                        <span>In: <strong>{row.firstCheckIn || '-'}</strong></span>
                        <span>Out: <strong>{row.lastCheckOut || '-'}</strong></span>
                        <span>Events: <strong>{row.eventCount}</strong></span>
                      </div>
                      {row.sampleLocationLabel && (
                        <div className="flex items-center justify-between gap-2 bg-zinc-50 p-2 rounded-xl border border-zinc-200">
                          <span className="text-[11px] text-zinc-700 truncate">{row.sampleLocationLabel}</span>
                          {row.sampleLat != null && row.sampleLng != null && (
                            <a
                              href={`https://www.google.com/maps?q=${row.sampleLat},${row.sampleLng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-brand-600 font-bold text-[11px] flex items-center gap-1 whitespace-nowrap"
                            >
                              <MapPin className="w-3 h-3" /> Map
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-extrabold uppercase text-[10px]">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Employee</th>
                        <th className="py-3 px-4">First Login</th>
                        <th className="py-3 px-4">Check In / Out</th>
                        <th className="py-3 px-4">Duration</th>
                        <th className="py-3 px-4">Devices</th>
                        <th className="py-3 px-4">Captured Location</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {userDayLocationSummary.map(row => (
                        <tr key={row.key} className="hover:bg-zinc-50/80">
                          <td className="py-3 px-4 font-mono font-bold text-zinc-900">{formatDateDDMMYYYY(row.date)}</td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-zinc-950">
                              {row.userName}{' '}
                              {row.employeeId && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-800 font-black">
                                  {row.employeeId}
                                </span>
                              )}
                            </p>
                            <p className="text-[10px] text-zinc-500">{row.userRole.replace('_', ' ')}</p>
                          </td>
                          <td className="py-3 px-4 font-mono text-zinc-700">{row.firstLogin || '-'}</td>
                          <td className="py-3 px-4 font-mono text-zinc-700">
                            {row.firstCheckIn || '-'} → {row.lastCheckOut || 'Active'}
                          </td>
                          <td className="py-3 px-4 font-mono font-extrabold text-brand-600">
                            {formatSecondsToHHMM(row.totalDurationMinutes * 60)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {Array.from(row.devices).map(d => (
                                <span key={d} className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-800 font-bold text-[10px]">
                                  {d}
                                </span>
                              ))}
                              {row.blockedCount > 0 && (
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px]">
                                  {row.blockedCount} Blocked
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 max-w-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-zinc-700">{row.sampleLocationLabel || '-'}</span>
                              {row.sampleLat != null && row.sampleLng != null && (
                                <a
                                  href={`https://www.google.com/maps?q=${row.sampleLat},${row.sampleLng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-[10px] font-bold flex items-center gap-1 whitespace-nowrap"
                                >
                                  <ExternalLink className="w-3 h-3" /> Map
                                </a>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Chronological Event Timeline */}
          <div className="card-clean overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-zinc-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h4 className="font-black text-sm text-zinc-950">Detailed Event Timeline</h4>
                <InfoTooltip align="left" title="Detailed Event Logs" content="Raw chronological events including exact timestamps, browser/device type, GPS accuracy, and blocked mobile reasons." />
              </div>
              <span className="text-xs font-bold text-zinc-500">{filteredActivityLogs.length} Log(s)</span>
            </div>

            {filteredActivityLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">No detailed logs found for the selected duration.</div>
            ) : (
              <div className="divide-y divide-zinc-100 max-h-[520px] overflow-y-auto">
                {filteredActivityLogs.map(log => {
                  const isBlocked = log.eventType === 'LOGIN_BLOCKED';
                  const DeviceIcon = log.deviceType === 'MOBILE' ? Smartphone : log.deviceType === 'TABLET' ? Tablet : Monitor;
                  const eventTime = (() => {
                    try {
                      return formatTimeInTimezone(log.timestamp, systemSettings?.timezone, {
                        includeSeconds: true,
                        timeFormat: systemSettings?.timeFormat,
                      });
                    } catch {
                      return log.timestamp;
                    }
                  })();
                  return (
                    <div
                      key={log.id}
                      className={`p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs ${
                        isBlocked ? 'bg-rose-50/70 border-l-4 border-l-rose-500' : 'hover:bg-zinc-50'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              isBlocked
                                ? 'bg-rose-600 text-white'
                                : log.eventType === 'CHECK_IN' || log.eventType === 'LOGIN'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-zinc-200 text-zinc-800'
                            }`}
                          >
                            {log.eventType.replace('_', ' ')}
                          </span>
                          <span className="font-extrabold text-zinc-950">
                            {log.userName}
                            {log.employeeId ? ` (${log.employeeId})` : ''}
                          </span>
                          <span className="text-[10px] font-bold text-zinc-500 flex items-center gap-1 bg-zinc-100 px-2 py-0.5 rounded-full">
                            <DeviceIcon className="w-3 h-3" /> {log.deviceType}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-600">
                            {formatDateDDMMYYYY(log.date)} • {eventTime}
                          </span>
                          {typeof log.durationMinutes === 'number' && log.durationMinutes > 0 && (
                            <span className="px-2 py-0.5 rounded bg-brand-50 text-brand-700 font-mono font-bold text-[10px]">
                              Duration: {formatSecondsToHHMM(log.durationMinutes * 60)}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-700 break-words">
                          <strong className="text-zinc-900">Location ({log.locationStatus}):</strong>{' '}
                          {log.locationLabel || 'Not recorded'}
                          {log.notes ? ` — ${log.notes}` : ''}
                        </p>
                      </div>
                      {log.latitude != null && log.longitude != null && (
                        <a
                          href={`https://www.google.com/maps?q=${log.latitude},${log.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-[11px] font-bold flex items-center gap-1.5 self-start sm:self-center flex-shrink-0 transition-all"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Open Map</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* View Details Dialog: Check-In & Check-Out Log with Duration per Entry and Total Time */}
      {selectedLogDetail && (() => {
        const targetUser = users.find(u => u.id === selectedLogDetail.userId) || currentUser;
        const sessions = [...attendance]
          .filter(a =>
            a.userId === selectedLogDetail.userId &&
            a.date >= selectedLogDetail.startDate &&
            a.date <= selectedLogDetail.endDate
          )
          .sort((a, b) => {
            const dc = a.date.localeCompare(b.date);
            if (dc !== 0) return dc;
            return (parseTimeToMinutes(a.checkIn) ?? 0) - (parseTimeToMinutes(b.checkIn) ?? 0) || a.id.localeCompare(b.id);
          });

        const totalSecs = sessions.reduce((sum, r) => sum + getAttendanceSessionSeconds(r, {
          todayStr,
          isCurrentUserActive: r.userId === currentUser.id && isCheckedIn,
          liveSessionSeconds: currentSessionSeconds,
          isTargetUserLoggedIn: targetUser.isLoggedIn,
        }), 0);

        const dailyGrouped = groupDailyAttendance(sessions, systemSettings.morningPunchInThreshold);
        const lateDaysCount = dailyGrouped.filter(d => d.computedIsLate).length;
        const firstEntryByDay = new Map<string, string>();
        dailyGrouped.forEach(d => {
          if (d.sessions?.[0]) firstEntryByDay.set(d.date, d.sessions[0].id);
        });

        const checkInCount = sessions.length;
        const checkOutCount = sessions.filter(s => Boolean(s.checkOut)).length;
        const hasOpenToday = attendance.some(a => a.userId === targetUser.id && a.date === todayStr && !a.checkOut);
        const isTargetActive = targetUser.id === currentUser.id ? isCheckedIn : Boolean(targetUser.isLoggedIn || hasOpenToday);
        const statusText = isTargetActive
          ? 'Checked In'
          : (checkOutCount > 0 || Boolean(targetUser.checkOutTime))
          ? 'Checked Out'
          : 'Not Checked In';

        const taskSessions = tasks.flatMap(t =>
          (t.worklogs || [])
            .filter(w => {
              const belongs = w.userId === targetUser.id || (!w.userId && t.assigneeId === targetUser.id);
              const wDate = extractIsoDate(w.date, w.startTime);
              return belongs && wDate >= selectedLogDetail.startDate && wDate <= selectedLogDetail.endDate;
            })
            .map(w => ({
              taskTitle: t.title,
              date: extractIsoDate(w.date, w.startTime),
              durationSeconds: w.durationSeconds,
            }))
        );

        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-white w-full max-w-2xl rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95 max-h-[90vh] flex flex-col">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3 flex-shrink-0">
                <div>
                  <h3 className="text-base font-black text-zinc-900">
                    Check-In &amp; Check-Out Log — {targetUser.name}
                    {targetUser.employeeId ? ` (${targetUser.employeeId})` : ''}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    {selectedLogDetail.startDate === selectedLogDetail.endDate
                      ? `${formatDateDDMMYYYY(selectedLogDetail.startDate)} (${getDayOfWeek(selectedLogDetail.startDate)})`
                      : `${formatDateDDMMYYYY(selectedLogDetail.startDate)} to ${formatDateDDMMYYYY(selectedLogDetail.endDate)}`}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedLogDetail(null)}
                  className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs flex-shrink-0">
                <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase">Check-In / Out</p>
                  <p className="font-mono font-extrabold text-zinc-900 mt-0.5">{checkInCount} In / {checkOutCount} Out</p>
                </div>
                <div className="p-2.5 rounded-xl bg-brand-50 border border-brand-200">
                  <p className="text-[10px] font-bold text-brand-700 uppercase">Total Working Hrs</p>
                  <p className="font-mono font-extrabold text-brand-700 mt-0.5">
                    {formatSecondsToHHMM(totalSecs)}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase">Late Flag</p>
                  <p className={`font-extrabold mt-0.5 ${lateDaysCount > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {lateDaysCount > 0 ? `Yes (${lateDaysCount} day${lateDaysCount > 1 ? 's' : ''})` : 'No'}
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase">Current Status</p>
                  <p className={`font-extrabold mt-0.5 ${isTargetActive ? 'text-emerald-700' : 'text-zinc-800'}`}>
                    {statusText}
                  </p>
                </div>
              </div>

              {/* Session-by-Session Log */}
              <div className="overflow-y-auto flex-1 space-y-3 pr-1">
                <div className="border border-zinc-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-100 text-zinc-600 font-bold uppercase text-[10px] border-b border-zinc-200">
                      <tr>
                        <th className="py-2.5 px-3">#</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Check In</th>
                        <th className="py-2.5 px-3">Check Out</th>
                        <th className="py-2.5 px-3 text-right">Total Time</th>
                        <th className="py-2.5 px-3">Notes / Device</th>
                        {isSuperAdmin && <th className="py-2.5 px-3 text-right">Del</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {sessions.length === 0 ? (
                        <tr>
                          <td colSpan={isSuperAdmin ? 7 : 6} className="p-8 text-center text-zinc-400">
                            No check-in / check-out entries recorded for this period.
                          </td>
                        </tr>
                      ) : (
                        sessions.map((r, idx) => {
                          const secs = getAttendanceSessionSeconds(r, {
                            todayStr,
                            isCurrentUserActive: r.userId === currentUser.id && isCheckedIn,
                            liveSessionSeconds: currentSessionSeconds,
                            isTargetUserLoggedIn: targetUser.isLoggedIn,
                          });
                          const isFirstLate =
                            firstEntryByDay.get(r.date) === r.id &&
                            isCheckInLate(r.checkIn, systemSettings.morningPunchInThreshold, r.isLate);
                          const timeDisplay = formatSecondsToHHMM(secs);

                          return (
                            <tr key={r.id} className="hover:bg-zinc-50">
                              <td className="py-2.5 px-3 font-mono font-bold text-zinc-500">#{idx + 1}</td>
                              <td className="py-2.5 px-3 font-mono font-bold text-zinc-800 whitespace-nowrap">
                                {formatDateDDMMYYYY(r.date)}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-emerald-700 whitespace-nowrap">
                                <span>{r.checkIn}</span>
                                {isFirstLate && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-sans font-bold">
                                    Late
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold text-rose-700 whitespace-nowrap">
                                {r.checkOut || (r.date === todayStr && isTargetActive ? 'Active' : 'Not Checked Out')}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-extrabold text-zinc-900 whitespace-nowrap">
                                {timeDisplay}
                              </td>
                              <td className="py-2.5 px-3 text-[11px] text-zinc-600 max-w-[180px] truncate" title={r.notes || ''}>
                                <span className="font-bold text-zinc-700 mr-1">{r.checkInDevice || 'DESKTOP'}</span>
                                {r.notes ? `• ${r.notes}` : ''}
                              </td>
                              {isSuperAdmin && (
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (confirm(`Delete check-in entry #${idx + 1} on ${formatDateDDMMYYYY(r.date)}?`)) {
                                        deleteAttendance(r.id);
                                      }
                                    }}
                                    className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                    title="Delete Attendance Entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    {sessions.length > 0 && (
                      <tfoot className="bg-zinc-950 text-white">
                        <tr>
                          <td colSpan={4} className="py-2.5 px-3 font-bold text-xs uppercase">
                            Total Working Hours ({sessions.length} {sessions.length === 1 ? 'Entry' : 'Entries'})
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-black text-brand-400 whitespace-nowrap">
                            {formatSecondsToHHMM(totalSecs)}
                          </td>
                          <td colSpan={isSuperAdmin ? 2 : 1} />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* Tasks Worked On */}
                <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200 space-y-1.5 text-xs">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase">
                    Tasks Worked On ({selectedLogDetail.startDate === selectedLogDetail.endDate
                      ? formatDateDDMMYYYY(selectedLogDetail.startDate)
                      : `${formatDateDDMMYYYY(selectedLogDetail.startDate)} – ${formatDateDDMMYYYY(selectedLogDetail.endDate)}`})
                  </p>
                  {taskSessions.length === 0 ? (
                    <p className="text-zinc-400 italic">No task timer sessions logged for this period.</p>
                  ) : (
                    taskSessions.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-zinc-200">
                        <span className="font-semibold text-zinc-800 truncate pr-2">
                          {s.taskTitle}{' '}
                          {selectedLogDetail.startDate !== selectedLogDetail.endDate && s.date && (
                            <span className="text-[10px] font-mono text-zinc-400">({formatDateDDMMYYYY(s.date)})</span>
                          )}
                        </span>
                        <span className="font-mono font-bold text-brand-600 whitespace-nowrap">
                          {formatSecondsToHHMM(s.durationSeconds)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100 flex justify-end flex-shrink-0">
                <button
                  onClick={() => setSelectedLogDetail(null)}
                  className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
}
