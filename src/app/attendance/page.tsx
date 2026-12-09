'use client';

import React, { useState, useMemo } from 'react';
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

  // Tab State: 'my' | 'team' | 'logs' (Super Admin only for logs)
  const [activeTab, setActiveTab] = useState<'my' | 'team' | 'logs'>('my');

  // Location & Activity Log Filters (Super Admin)
  const [logUserId, setLogUserId] = useState<string>('ALL');
  const [logStartDate, setLogStartDate] = useState<string>(todayStr);
  const [logEndDate, setLogEndDate] = useState<string>(todayStr);
  const [logEventType, setLogEventType] = useState<string>('ALL');
  const [logDeviceType, setLogDeviceType] = useState<string>('ALL');

  // Filter mode for My Attendance: 'month' vs 'duration'
  const [filterMode, setFilterMode] = useState<'month' | 'duration'>('month');
  const [customFromDate, setCustomFromDate] = useState<string>(`${currentYearStr}-${String(currentMonthIdx + 1).padStart(2, '0')}-01`);
  const [customToDate, setCustomToDate] = useState<string>(todayStr);

  // Multi-team selector for TL / Admin
  const myTeams = teams.filter(t => t.leaderId === currentUser?.id);
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    currentUser?.role === 'SUPER_ADMIN' || currentUser?.role === 'ADMIN_HR'
      ? 'ALL'
      : myTeams[0]?.id || teams[0]?.id || 'ALL'
  );
  const [teamUserFilter, setTeamUserFilter] = useState<string>('ALL');

  // Filters State: Month & Year
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonthIdx);
  const [selectedYear, setSelectedYear] = useState<string>(currentYearStr);
  const [teamStartDate, setTeamStartDate] = useState<string>(`${currentYearStr}-${String(currentMonthIdx + 1).padStart(2, '0')}-01`);
  const [teamEndDate, setTeamEndDate] = useState<string>(todayStr);

  // Active KPI modal for card clicks
  const [activeKpiModal, setActiveKpiModal] = useState<'attendance' | 'late' | 'leaves' | 'task_hours' | 'work_hours' | null>(null);

  // Selected Attendance Record for Task Log Pop-up
  const [selectedTaskLogAtt, setSelectedTaskLogAtt] = useState<AttendanceRecord | null>(null);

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

  // Format month prefix e.g. "2026-08"
  const selectedMonthStr = String(selectedMonth + 1).padStart(2, '0');
  const selectedMonthPrefix = `${selectedYear}-${selectedMonthStr}`;
  const selectedMonthLabel = `${MONTH_NAMES[selectedMonth]} ${selectedYear}`;

  // -------------------------------------------------------------
  // MY ATTENDANCE LOGIC
  // -------------------------------------------------------------
  // Today's Work Hr calculation (activeWorkSeconds sums completed sessions + live active session)
  const todayCompletedHours = attendance
    .filter(a => a.userId === currentUser.id && a.date === todayStr)
    .reduce((sum, a) => sum + (Number(a.workHours) || 0), 0);
  const todayWorkHours = isCheckedIn ? (activeWorkSeconds / 3600) : todayCompletedHours;

  const userFilteredAttendance = useMemo(() => {
    return attendance.filter(a => {
      if (a.userId !== currentUser.id) return false;
      if (filterMode === 'month') {
        return a.date.startsWith(selectedMonthPrefix);
      }
      return a.date >= customFromDate && a.date <= customToDate;
    });
  }, [attendance, currentUser.id, filterMode, selectedMonthPrefix, customFromDate, customToDate]);

  const userFilteredLeaves = useMemo(() => {
    return leaveApplications.filter(l => {
      if (l.userId !== currentUser.id || l.isSoftDeleted || l.status !== 'APPROVED') return false;
      if (filterMode === 'month') {
        return l.startDate.startsWith(selectedMonthPrefix) || l.endDate.startsWith(selectedMonthPrefix);
      }
      return l.startDate <= customToDate && l.endDate >= customFromDate;
    });
  }, [leaveApplications, currentUser.id, filterMode, selectedMonthPrefix, customFromDate, customToDate]);

  const userFilteredCompOffs = useMemo(() => {
    return compOffRequests.filter(co => {
      if (co.userId !== currentUser.id || co.status !== 'APPROVED') return false;
      if (filterMode === 'month') {
        return co.workDate.startsWith(selectedMonthPrefix);
      }
      return co.workDate >= customFromDate && co.workDate <= customToDate;
    });
  }, [compOffRequests, currentUser.id, filterMode, selectedMonthPrefix, customFromDate, customToDate]);

  const extractIsoDate = (dateStr?: string, startTimeStr?: string) => {
    if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) return dateStr.slice(0, 10);
    if (startTimeStr && /^\d{4}-\d{2}-\d{2}/.test(startTimeStr)) return startTimeStr.slice(0, 10);
    return '';
  };

  // Total Task Hours in this filtered period (including live running session on todayStr)
  const userFilteredTaskHours = useMemo(() => {
    let totalSecs = 0;
    const isTodayInRange = filterMode === 'month'
      ? todayStr.startsWith(selectedMonthPrefix)
      : todayStr >= customFromDate && todayStr <= customToDate;

    tasks.forEach(t => {
      if (t.isSoftDeleted) return;
      const isMine = t.assigneeId === currentUser.id;
      t.worklogs?.forEach(w => {
        if (w.userId === currentUser.id || (!w.userId && isMine)) {
          const logDate = extractIsoDate(w.date, w.startTime);
          const inRange = logDate
            ? (filterMode === 'month' ? logDate.startsWith(selectedMonthPrefix) : logDate >= customFromDate && logDate <= customToDate)
            : false;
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
  }, [tasks, currentUser.id, filterMode, selectedMonthPrefix, customFromDate, customToDate, todayStr]);

  const totalDaysInSelectedMonth = useMemo(() => {
    return new Date(Number(selectedYear), selectedMonth + 1, 0).getDate();
  }, [selectedYear, selectedMonth]);

  const workingDaysInMonth = Math.round(totalDaysInSelectedMonth * 0.77);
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
      checkIn?: string;
      checkOut?: string;
      workHours?: number;
      isLate?: boolean;
      status: string;
      notes?: string;
      isLeave?: boolean;
      isCompOff?: boolean;
      leaveType?: string;
      record?: AttendanceRecord;
      sessions?: AttendanceRecord[];
    }>();

    dailyUserAttendance.forEach(att => {
      const liveHours = att.date === todayStr && isCheckedIn
        ? activeWorkSeconds / 3600
        : att.workHours;
      rowMap.set(att.date, {
        date: att.date,
        checkIn: att.checkIn || undefined,
        checkOut: att.checkOut || undefined,
        workHours: liveHours,
        isLate: att.computedIsLate,
        status: att.status,
        notes: att.notes,
        record: att,
        sessions: att.sessions
      });
    });

    // Expand every day of APPROVED leaves across [startDate..endDate]
    userFilteredLeaves.forEach(l => {
      let curIso = l.startDate.split('T')[0];
      const endIso = l.endDate.split('T')[0];
      let safety = 0;
      while (curIso <= endIso && safety < 62) {
        const d = curIso;
        const inFilter = filterMode === 'month'
          ? d.startsWith(selectedMonthPrefix)
          : d >= customFromDate && d <= customToDate;
        if (inFilter && !rowMap.has(d)) {
          rowMap.set(d, {
            date: d,
            checkIn: '--:--',
            checkOut: '--:--',
            workHours: 0,
            status: `${l.leaveType} LEAVE`,
            notes: `Approved Leave (${l.days}d): ${l.reason}`,
            isLeave: true,
            leaveType: l.leaveType
          });
        }
        curIso = shiftIsoDate(curIso, 1);
        safety++;
      }
    });

    userFilteredCompOffs.forEach(co => {
      const d = co.workDate;
      if (!rowMap.has(d)) {
        rowMap.set(d, {
          date: d,
          checkIn: '--:--',
          checkOut: '--:--',
          workHours: co.hoursWorked,
          status: 'COMP-OFF WORK',
          notes: `Approved Comp-off (${co.convertedDays}d): ${co.reason}`,
          isCompOff: true
        });
      }
    });

    return Array.from(rowMap.values()).sort((a, b) => a.date.localeCompare(b.date));
  }, [userFilteredAttendance, userFilteredLeaves, userFilteredCompOffs, todayStr, isCheckedIn, activeWorkSeconds, filterMode, selectedMonthPrefix, customFromDate, customToDate]);

  // -------------------------------------------------------------
  // TEAM ATTENDANCE LOGIC
  // -------------------------------------------------------------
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
      return a.date >= teamStartDate && a.date <= teamEndDate;
    });
  }, [attendance, teamMemberUserIds, teamStartDate, teamEndDate]);

  const dailyTeamAttendance = useMemo(() => {
    return groupDailyAttendance(teamRangeAttendance, systemSettings.morningPunchInThreshold);
  }, [teamRangeAttendance, systemSettings.morningPunchInThreshold]);

  // Today stats for team
  const todayTeamAttendance = useMemo(() => {
    return groupDailyAttendance(
      attendance.filter(a => teamMemberUserIds.includes(a.userId) && a.date === todayStr),
      systemSettings.morningPunchInThreshold
    );
  }, [attendance, teamMemberUserIds, todayStr, systemSettings.morningPunchInThreshold]);

  const todayPresentCount = todayTeamAttendance.filter(a => a.status === 'PRESENT').length;
  const todayAbsentCount = Math.max(0, teamMemberUsers.length - todayPresentCount);

  const teamTotalWorkHrs = useMemo(() => {
    return dailyTeamAttendance.reduce((acc, a) => acc + (a.workHours || 0), 0);
  }, [dailyTeamAttendance]);

  // Total Task Hours logged by team members in this period
  const teamTotalTaskHrs = useMemo(() => {
    let secs = 0;
    const isTodayInRange = todayStr >= teamStartDate && todayStr <= teamEndDate;
    tasks.forEach(t => {
      if (!t.isSoftDeleted && teamMemberUserIds.includes(t.assigneeId)) {
        t.worklogs?.forEach(w => {
          const logDate = extractIsoDate(w.date, w.startTime);
          if (logDate && logDate >= teamStartDate && logDate <= teamEndDate) {
            secs += w.durationSeconds || 0;
          }
        });
        if (t.isTimerRunning && t.activeTimerStart && isTodayInRange) {
          secs += Math.max(0, Math.floor((Date.now() - new Date(t.activeTimerStart).getTime()) / 1000));
        }
      }
    });
    return secs / 3600;
  }, [tasks, teamMemberUserIds, teamStartDate, teamEndDate, todayStr]);

  const teamLateFlagsCount = useMemo(() => {
    return dailyTeamAttendance.filter(a => a.computedIsLate).length;
  }, [dailyTeamAttendance]);

  const teamLeavesCount = useMemo(() => {
    return leaveApplications.filter(l => {
      if (!teamMemberUserIds.includes(l.userId) || l.isSoftDeleted || l.status !== 'APPROVED') return false;
      return l.startDate <= teamEndDate && l.endDate >= teamStartDate;
    }).length;
  }, [leaveApplications, teamMemberUserIds, teamStartDate, teamEndDate]);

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
                    Total Work Hrs ({filterMode === 'month' ? 'Month' : 'Period'})
                  </p>
                  <InfoTooltip title="Total Work Hours" align="left" content="Sum of recorded punch-in/out shift hours for the selected month or date range." />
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
                    Total Task Hrs ({filterMode === 'month' ? 'Month' : 'Period'})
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

          {/* Month Wise & Particular Date Duration Filter Bar */}
          <div className="card-clean p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3">
              <div>
                <h2 className="font-extrabold text-sm text-zinc-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-brand-500" /> Attendance & Work Session Log
                </h2>
                <p className="text-xs text-zinc-500">
                  Filter attendance data month-wise or by specific custom date duration.
                </p>
              </div>

              {/* Mode Toggle: Month-wise vs Date Duration */}
              <div className="flex items-center bg-zinc-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setFilterMode('month')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    filterMode === 'month' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  Month-Wise
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('duration')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    filterMode === 'duration' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  Date Duration
                </button>
              </div>
            </div>

            {/* Filter Inputs */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              {filterMode === 'month' ? (
                <div className="flex items-center space-x-3">
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">Select Month</label>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(Number(e.target.value))}
                      className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                    >
                      {MONTH_NAMES.map((m, idx) => (
                        <option key={idx} value={idx}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">Select Year</label>
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                      className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                    >
                      {YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="flex items-center space-x-3">
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">From Date</label>
                    <input
                      type="date"
                      value={customFromDate}
                      onChange={(e) => setCustomFromDate(e.target.value)}
                      className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">To Date</label>
                    <input
                      type="date"
                      value={customToDate}
                      onChange={(e) => setCustomToDate(e.target.value)}
                      className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center space-x-3 text-xs font-medium text-zinc-600">
                <span>Logged Days: <strong className="text-zinc-900">{registerRows.length}</strong></span>
                <span>•</span>
                <span>Work Hours: <strong className="text-brand-600 font-mono">{totalHoursWorkedInPeriod.toFixed(1)} hrs</strong></span>
                <span>•</span>
                <span>Task Hours: <strong className="text-emerald-600 font-mono">{userFilteredTaskHours.toFixed(1)} hrs</strong></span>
              </div>
            </div>
          </div>

          {/* Attendance Register Table */}
          <div className="card-clean overflow-hidden">
            <div className="p-4 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-zinc-900">
                {filterMode === 'month' ? `Attendance for ${selectedMonthLabel}` : `Attendance (${customFromDate} to ${customToDate})`}
              </h3>
              <span className="text-xs font-bold text-zinc-500">
                {registerRows.length} Record(s) Found
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 text-zinc-500 font-bold uppercase tracking-wider text-[10px] border-b border-zinc-200">
                  <tr>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Day</th>
                    <th className="py-3 px-4">Check In</th>
                    <th className="py-3 px-4">Check Out</th>
                    <th className="py-3 px-4">Work Hours</th>
                    <th className="py-3 px-4">Status & Category</th>
                    <th className="py-3 px-4">Notes & Activity</th>
                    <th className="py-3 px-4 text-right">Task Log</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {registerRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-12 text-center text-zinc-400">
                        No attendance or leave records recorded for {selectedMonthLabel}.
                      </td>
                    </tr>
                  ) : (
                    registerRows.map((row, idx) => {
                      const isLeaveRow = row.isLeave;
                      const isCompOffRow = row.isCompOff;

                      return (
                        <React.Fragment key={idx}>
                        <tr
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
                          <td className="py-3 px-4 font-bold text-zinc-900 whitespace-nowrap">
                            {formatDateDDMMYYYY(row.date)}
                          </td>

                          <td className="py-3 px-4 font-medium text-zinc-500 whitespace-nowrap">
                            {getDayOfWeek(row.date)}
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                            <div>{row.checkIn || '--:--'}</div>
                            {row.sessions && row.sessions.length > 1 && (
                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 border border-brand-200 text-[9px] font-sans font-bold">
                                {row.sessions.length} entries
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-rose-700 whitespace-nowrap">
                            {row.checkOut || (row.record && row.date === todayStr && isCheckedIn ? 'Active' : '--:--')}
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-zinc-900 whitespace-nowrap">
                            {row.workHours && row.workHours > 0 ? formatHoursDecimal(row.workHours) : '00:00'}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {isLeaveRow ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-200 text-amber-900 border border-amber-300">
                                🌴 {row.status}
                              </span>
                            ) : isCompOffRow ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-200 text-indigo-900 border border-indigo-300">
                                ⭐ {row.status}
                              </span>
                            ) : row.isLate ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800 border border-amber-200">
                                ⚠️ Late Arrival
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                                ✅ Present
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-zinc-600 max-w-xs truncate" title={row.notes}>
                            {row.notes || (row.isLate ? 'Late arrival flagged' : 'On-time daily punch')}
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end space-x-1.5">
                              {row.record ? (
                                <>
                                  <button
                                    onClick={() => setSelectedTaskLogAtt(row.record || null)}
                                    className="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                                  >
                                    View Log
                                  </button>
                                  {isSuperAdmin && (
                                    <button
                                      onClick={() => {
                                        if (confirm(`Delete attendance record for ${formatDateDDMMYYYY(row.date)}?`)) {
                                          deleteAttendance(row.record!.id);
                                        }
                                      }}
                                      className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                      title="Delete Attendance Record"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              ) : (
                                <span className="text-[10px] text-zinc-400 italic">No task log</span>
                              )}
                            </div>
                          </td>
                        </tr>
                        {row.sessions && row.sessions.length > 1 && (
                          <tr className="bg-zinc-50/60">
                            <td colSpan={8} className="px-4 py-2 pl-8">
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="text-[10px] font-bold uppercase text-zinc-500">Daily Sessions:</span>
                                {row.sessions.map((sess, sIdx) => {
                                  const secs = getAttendanceSessionSeconds(sess, {
                                    todayStr,
                                    isCurrentUserActive: sess.userId === currentUser.id && isCheckedIn,
                                    liveSessionSeconds: currentSessionSeconds,
                                  });
                                  return (
                                    <span
                                      key={sess.id}
                                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-zinc-200 font-mono text-zinc-800 shadow-2xs"
                                    >
                                      <span className="text-[10px] font-sans font-bold text-zinc-400">#{sIdx + 1}</span>
                                      <span className="text-emerald-700 font-semibold">{sess.checkIn}</span>
                                      <span className="text-zinc-400">→</span>
                                      <span className="text-rose-700 font-semibold">{sess.checkOut || (sess.date === todayStr && isCheckedIn ? 'Active' : '--:--')}</span>
                                      <span className="text-brand-600 font-bold">({formatSecondsToHHMM(secs)})</span>
                                    </span>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
                <tfoot className="bg-zinc-950 text-white border-t-2 border-brand-500">
                  <tr>
                    <td colSpan={4} className="py-3 px-4 font-extrabold text-xs uppercase tracking-wider">
                      Total Hours ({filterMode === 'month' ? selectedMonthLabel : `${customFromDate} to ${customToDate}`})
                    </td>
                    <td className="py-3 px-4 font-mono font-black text-brand-400 text-sm whitespace-nowrap">
                      {formatHoursDecimal(totalHoursWorkedInPeriod)} ({totalHoursWorkedInPeriod.toFixed(2)} hrs)
                    </td>
                    <td colSpan={3} className="py-3 px-4 text-right text-[11px] text-zinc-300">
                      {presentDaysCount} Present Day(s) • {userFilteredAttendance.length} Session(s)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────── */}
      {/* TEAM ATTENDANCE TAB CONTENT */}
      {/* ───────────────────────────────────────────────────────────── */}
      {activeTab === 'team' && (
        <div className="space-y-6 animate-in fade-in">
          
          {/* Team Selector & Date Range Filter Bar */}
          <div className="card-clean p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-zinc-900">Team Attendance Supervision</h3>
                  <p className="text-xs text-zinc-500">Real-time attendance, live session hours, and late check-ins for your team.</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {/* Multi-Team Dropdown */}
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
                    onChange={(e) => setTeamStartDate(e.target.value)}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                  />
                </div>

                {/* Date Range: To */}
                <div>
                  <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-0.5">To Date</label>
                  <input
                    type="date"
                    value={teamEndDate}
                    onChange={(e) => setTeamEndDate(e.target.value)}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                  />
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

          {/* Team Attendance Table */}
          <div className="card-clean overflow-hidden">
            <div className="p-4 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
              <h3 className="font-extrabold text-sm text-zinc-900">
                Team Member Attendance Records ({teamStartDate} to {teamEndDate})
              </h3>
              <span className="text-xs font-bold text-zinc-500">
                {teamRangeAttendance.length} Attendance Sessions Recorded
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 text-zinc-500 font-bold uppercase tracking-wider text-[10px] border-b border-zinc-200">
                  <tr>
                    <th className="py-3 px-4">Member</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Day</th>
                    <th className="py-3 px-4">Check In</th>
                    <th className="py-3 px-4">Check Out</th>
                    <th className="py-3 px-4">Work Hours</th>
                    <th className="py-3 px-4">Late Flag</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {teamRangeAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-12 text-center text-zinc-400">
                        No team attendance records found for selected date range.
                      </td>
                    </tr>
                  ) : (
                    teamRangeAttendance.map((att) => {
                      const memberUser = users.find(u => u.id === att.userId);

                      return (
                        <tr key={att.id} className="hover:bg-zinc-50 transition-colors">
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center space-x-2">
                              {memberUser?.avatar ? (
                                <img
                                  src={memberUser.avatar}
                                  alt={memberUser.name}
                                  className="w-6 h-6 rounded-full object-cover border border-zinc-200"
                                />
                              ) : (
                                <div className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 text-[10px] font-bold flex items-center justify-center">
                                  {memberUser?.name?.charAt(0) || 'U'}
                                </div>
                              )}
                              <div>
                                <span className="font-bold text-zinc-900 block">{memberUser?.name || 'Unknown'}</span>
                                {memberUser?.employeeId && (
                                  <span className="text-[9px] font-mono text-zinc-500">{memberUser.employeeId}</span>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 font-bold text-zinc-900 whitespace-nowrap">
                            {formatDateDDMMYYYY(att.date)}
                          </td>

                          <td className="py-3 px-4 font-medium text-zinc-500 whitespace-nowrap">
                            {getDayOfWeek(att.date)}
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                            {att.checkIn || '--:--'}
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-rose-700 whitespace-nowrap">
                            {att.checkOut || (att.date === todayStr ? 'Active' : '--:--')}
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-zinc-900 whitespace-nowrap">
                            {(() => {
                              const secs = getAttendanceSessionSeconds(att, {
                                todayStr,
                                isCurrentUserActive: att.userId === currentUser.id && isCheckedIn,
                                liveSessionSeconds: currentSessionSeconds,
                              });
                              return `${formatSecondsToHHMM(secs)} (${(secs / 3600).toFixed(2)}h)`;
                            })()}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {isCheckInLate(att.checkIn, systemSettings.morningPunchInThreshold, att.isLate) ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                ⚠️ Late
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                                On Time
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                              {att.status}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                onClick={() => setSelectedTaskLogAtt(att)}
                                className="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              >
                                View Details
                              </button>
                              {isSuperAdmin && (
                                <button
                                  onClick={() => {
                                    if (confirm(`Delete attendance record for ${memberUser?.name || 'User'} on ${formatDateDDMMYYYY(att.date)}?`)) {
                                      deleteAttendance(att.id);
                                    }
                                  }}
                                  className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title="Delete Attendance Record"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                <tfoot className="bg-zinc-950 text-white border-t-2 border-brand-500">
                  <tr>
                    <td colSpan={5} className="py-3 px-4 font-extrabold text-xs uppercase tracking-wider">
                      Total Hours ({teamStartDate} to {teamEndDate})
                    </td>
                    <td colSpan={4} className="py-3 px-4 font-mono font-black text-brand-400 text-sm whitespace-nowrap">
                      {(() => {
                        const totalSecs = teamRangeAttendance.reduce((sum, att) => sum + getAttendanceSessionSeconds(att, {
                          todayStr,
                          isCurrentUserActive: att.userId === currentUser.id && isCheckedIn,
                          liveSessionSeconds: currentSessionSeconds,
                        }), 0);
                        return `${formatSecondsToHHMM(totalSecs)} (${(totalSecs / 3600).toFixed(2)} hrs) • ${teamRangeAttendance.length} Session(s)`;
                      })()}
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
                  <h3 className="text-base font-black text-zinc-900">Current Month Attendance Details</h3>
                  <p className="text-xs text-zinc-500">{selectedMonthLabel}</p>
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
                <p className="text-[10px] font-bold text-zinc-500 uppercase">Total Days</p>
                <p className="text-xl font-black text-zinc-800 mt-1">{totalDaysInSelectedMonth}d</p>
              </div>
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                <p className="text-[10px] font-bold text-blue-800 uppercase">Total Hours</p>
                <p className="text-xl font-black text-blue-700 mt-1">{totalHoursWorkedInPeriod.toFixed(1)}h</p>
              </div>
            </div>

            <p className="text-xs text-zinc-600">
              You have completed <strong>{presentDaysCount}</strong> working sessions in <strong>{selectedMonthLabel}</strong> with a completion rate of {Math.round((presentDaysCount / Math.max(1, workingDaysInMonth)) * 100)}%.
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
                🎉 Congratulations! No late arrival flags recorded for {selectedMonthLabel}.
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
                  <h3 className="text-base font-black text-zinc-900">My Leaves & Comp-Off Details</h3>
                  <p className="text-xs text-zinc-500">Summary for {selectedMonthLabel}</p>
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
                    {filterMode === 'month' ? selectedMonthLabel : `${customFromDate} to ${customToDate}`}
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
                <p className="text-xl font-black text-blue-700 mt-1">{totalHoursWorkedInPeriod.toFixed(1)} hrs</p>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                <p className="text-[10px] font-bold text-emerald-900 uppercase">Average / Day</p>
                <p className="text-xl font-black text-emerald-700 mt-1">{avgWorkingHoursPerDay} hrs</p>
              </div>
            </div>

            <p className="text-xs text-zinc-600">
              Total hours recorded: <strong>{totalHoursWorkedInPeriod.toFixed(1)} hrs</strong> across {presentDaysCount} attended sessions.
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
                    {filterMode === 'month' ? selectedMonthLabel : `${customFromDate} to ${customToDate}`}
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
              <p className="text-2xl font-black text-emerald-700 mt-1 font-mono">{userFilteredTaskHours.toFixed(1)} hrs</p>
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
                  onChange={(e) => setLogStartDate(e.target.value)}
                  className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 mb-1">To Date</label>
                <input
                  type="date"
                  value={logEndDate}
                  onChange={(e) => setLogEndDate(e.target.value)}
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
                  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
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
                          {Math.floor(row.totalDurationMinutes / 60)}h {row.totalDurationMinutes % 60}m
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
                            {Math.floor(row.totalDurationMinutes / 60)}h {row.totalDurationMinutes % 60}m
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
                <InfoTooltip title="Detailed Event Logs" content="Raw chronological events including exact timestamps, browser/device type, GPS accuracy, and blocked mobile reasons." />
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
                              Duration: {Math.floor(log.durationMinutes / 60)}h {log.durationMinutes % 60}m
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

      {/* Task Worklog Modal for attendance task inspection */}
      {selectedTaskLogAtt && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-base font-black text-zinc-900">Attendance Task Activity</h3>
                <p className="text-xs text-zinc-500">Date: {formatDateDDMMYYYY(selectedTaskLogAtt.date)}</p>
              </div>
              <button
                onClick={() => setSelectedTaskLogAtt(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-bold text-zinc-400 uppercase">Check-In / Check-Out Sessions ({formatDateDDMMYYYY(selectedTaskLogAtt.date)})</p>
                  <span className="text-xs font-extrabold text-brand-600 font-mono">
                    {(() => {
                      const dayRecs = attendance.filter(
                        a => a.userId === selectedTaskLogAtt.userId && a.date === selectedTaskLogAtt.date
                      );
                      const totalSecs = dayRecs.reduce((s, r) => s + getAttendanceSessionSeconds(r, {
                        todayStr,
                        isCurrentUserActive: r.userId === currentUser.id && isCheckedIn,
                        liveSessionSeconds: currentSessionSeconds,
                      }), 0);
                      return `Day Total: ${formatSecondsToHHMM(totalSecs)} (${(totalSecs / 3600).toFixed(2)}h)`;
                    })()}
                  </span>
                </div>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {[...attendance]
                    .filter(a => a.userId === selectedTaskLogAtt.userId && a.date === selectedTaskLogAtt.date)
                    .sort((a, b) => (parseTimeToMinutes(a.checkIn) ?? 0) - (parseTimeToMinutes(b.checkIn) ?? 0) || a.id.localeCompare(b.id))
                    .map((r, idx) => {
                      const secs = getAttendanceSessionSeconds(r, {
                        todayStr,
                        isCurrentUserActive: r.userId === currentUser.id && isCheckedIn,
                        liveSessionSeconds: currentSessionSeconds,
                      });
                      return (
                        <div key={r.id} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-zinc-200 font-mono">
                          <span>
                            <strong className="font-sans text-zinc-500 mr-1.5">#{idx + 1}</strong>
                            <span className="text-emerald-700 font-bold">{r.checkIn}</span>
                            <span className="text-zinc-400 mx-1">→</span>
                            <span className="text-rose-700 font-bold">{r.checkOut || (r.date === todayStr ? 'Active' : '--:--')}</span>
                          </span>
                          <span className="font-bold text-zinc-900">
                            {formatSecondsToHHMM(secs)} ({(secs / 3600).toFixed(2)}h)
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>

              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200">
                <p className="text-[10px] font-bold text-zinc-400 uppercase">Notes / Activity Summary</p>
                <p className="text-xs text-zinc-700 mt-0.5">{selectedTaskLogAtt.notes || 'Daily work session'}</p>
              </div>

              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200 max-h-44 overflow-y-auto space-y-1.5">
                <p className="text-[10px] font-bold text-zinc-400 uppercase">Tasks Worked On ({formatDateDDMMYYYY(selectedTaskLogAtt.date)})</p>
                {(() => {
                  const daySessions = tasks.flatMap(t =>
                    (t.worklogs || [])
                      .filter(w =>
                        (w.userId === selectedTaskLogAtt.userId || (!w.userId && t.assigneeId === selectedTaskLogAtt.userId)) &&
                        extractIsoDate(w.date, w.startTime) === selectedTaskLogAtt.date
                      )
                      .map(w => ({ taskTitle: t.title, durationSeconds: w.durationSeconds, startTime: w.startTime, endTime: w.endTime }))
                  );
                  if (daySessions.length === 0) {
                    return <p className="text-zinc-400 italic">No task timer sessions logged for this date.</p>;
                  }
                  return daySessions.map((s, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-lg border border-zinc-200">
                      <span className="font-semibold text-zinc-800 truncate pr-2">{s.taskTitle}</span>
                      <span className="font-mono font-bold text-brand-600 whitespace-nowrap">
                        {(s.durationSeconds / 3600).toFixed(2)}h
                      </span>
                    </div>
                  ));
                })()}
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-100 flex justify-end">
              <button
                onClick={() => setSelectedTaskLogAtt(null)}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
