'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { useSystem } from '@/context/SystemContext';
import { formatTime, formatDate, formatHoursDecimal } from '@/lib/utils';
import { AttendanceRecord } from '@/lib/types';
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
  Filter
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
    isCheckedIn,
    activeWorkSeconds,
    toggleCheckIn
  } = useSystem();

  const todayDate = new Date();
  const currentMonthIdx = todayDate.getMonth(); // 0-11
  const currentYearStr = todayDate.getFullYear().toString();
  const todayStr = todayDate.toISOString().split('T')[0];

  // Tab State: 'my' vs 'team'
  const [activeTab, setActiveTab] = useState<'my' | 'team'>('my');

  // Filter mode for My Attendance: 'month' vs 'duration'
  const [filterMode, setFilterMode] = useState<'month' | 'duration'>('month');
  const [customFromDate, setCustomFromDate] = useState<string>(`${currentYearStr}-${String(currentMonthIdx + 1).padStart(2, '0')}-01`);
  const [customToDate, setCustomToDate] = useState<string>(todayStr);

  // Multi-team selector for TL
  const myTeams = teams.filter(t => t.leaderId === currentUser?.id);
  const [selectedTeamId, setSelectedTeamId] = useState<string>(myTeams[0]?.id || teams[0]?.id || 'ALL');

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

  // Format month prefix e.g. "2026-08"
  const selectedMonthStr = String(selectedMonth + 1).padStart(2, '0');
  const selectedMonthPrefix = `${selectedYear}-${selectedMonthStr}`;
  const selectedMonthLabel = `${MONTH_NAMES[selectedMonth]} ${selectedYear}`;

  // -------------------------------------------------------------
  // MY ATTENDANCE LOGIC
  // -------------------------------------------------------------
  // Today's Work Hr calculation
  const todayRecord = attendance.find(a => a.userId === currentUser.id && a.date === todayStr);
  const todayWorkHours = (todayRecord?.workHours || 0) + (isCheckedIn ? (activeWorkSeconds / 3600) : 0);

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
      if (l.userId !== currentUser.id || l.isSoftDeleted || l.status === 'REJECTED') return false;
      if (filterMode === 'month') {
        return l.startDate.startsWith(selectedMonthPrefix) || l.endDate.startsWith(selectedMonthPrefix);
      }
      return l.startDate <= customToDate && l.endDate >= customFromDate;
    });
  }, [leaveApplications, currentUser.id, filterMode, selectedMonthPrefix, customFromDate, customToDate]);

  const userFilteredCompOffs = useMemo(() => {
    return compOffRequests.filter(co => {
      if (co.userId !== currentUser.id || co.status === 'REJECTED') return false;
      if (filterMode === 'month') {
        return co.workDate.startsWith(selectedMonthPrefix);
      }
      return co.workDate >= customFromDate && co.workDate <= customToDate;
    });
  }, [compOffRequests, currentUser.id, filterMode, selectedMonthPrefix, customFromDate, customToDate]);

  // Total Task Hours in this filtered period
  const userFilteredTaskHours = useMemo(() => {
    let totalSecs = 0;
    tasks.forEach(t => {
      t.worklogs?.forEach(w => {
        if (w.userId === currentUser.id || (!w.userId && t.assigneeId === currentUser.id)) {
          const logDate = w.date || (w.startTime ? w.startTime.split(' ')[0] : '');
          if (filterMode === 'month') {
            if (logDate && logDate.startsWith(selectedMonthPrefix)) {
              totalSecs += w.durationSeconds || 0;
            }
          } else {
            if (logDate && logDate >= customFromDate && logDate <= customToDate) {
              totalSecs += w.durationSeconds || 0;
            }
          }
        }
      });
    });
    return totalSecs / 3600;
  }, [tasks, currentUser.id, filterMode, selectedMonthPrefix, customFromDate, customToDate]);

  const totalDaysInSelectedMonth = useMemo(() => {
    return new Date(Number(selectedYear), selectedMonth + 1, 0).getDate();
  }, [selectedYear, selectedMonth]);

  const workingDaysInMonth = Math.round(totalDaysInSelectedMonth * 0.77);
  const presentDaysCount = userFilteredAttendance.filter(a => a.status === 'PRESENT').length;

  const lateAttendanceRecords = useMemo(() => {
    return userFilteredAttendance.filter(a => a.isLate);
  }, [userFilteredAttendance]);
  const totalLateFlags = lateAttendanceRecords.length;

  const totalLeavesDaysTaken = useMemo(() => {
    return userFilteredLeaves.reduce((acc, l) => acc + (l.days || 1), 0);
  }, [userFilteredLeaves]);

  const totalHoursWorkedInPeriod = useMemo(() => {
    return userFilteredAttendance.reduce((acc, a) => acc + (a.workHours || 0), 0);
  }, [userFilteredAttendance]);

  const avgWorkingHoursPerDay = useMemo(() => {
    if (userFilteredAttendance.length === 0) return 0;
    return parseFloat((totalHoursWorkedInPeriod / userFilteredAttendance.length).toFixed(1));
  }, [totalHoursWorkedInPeriod, userFilteredAttendance.length]);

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
    }>();

    userFilteredAttendance.forEach(att => {
      rowMap.set(att.date, {
        date: att.date,
        checkIn: att.checkIn,
        checkOut: att.checkOut,
        workHours: att.workHours,
        isLate: att.isLate,
        status: att.status,
        notes: att.notes,
        record: att
      });
    });

    userFilteredLeaves.forEach(l => {
      const d = l.startDate;
      if (!rowMap.has(d)) {
        rowMap.set(d, {
          date: d,
          checkIn: '--:--',
          checkOut: '--:--',
          workHours: 0,
          status: `${l.leaveType} LEAVE`,
          notes: `Approved Leave: ${l.reason}`,
          isLeave: true,
          leaveType: l.leaveType
        });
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
          notes: `Comp-off credited: ${co.reason}`,
          isCompOff: true
        });
      }
    });

    return Array.from(rowMap.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [userFilteredAttendance, userFilteredLeaves, userFilteredCompOffs]);

  // -------------------------------------------------------------
  // TEAM ATTENDANCE LOGIC
  // -------------------------------------------------------------
  const teamMemberUsers = useMemo(() => {
    if (isAdminOrHR) {
      if (selectedTeamId === 'ALL') return users;
      const t = teams.find(tm => tm.id === selectedTeamId);
      if (!t) return users;
      const uids = Array.from(new Set([...t.memberIds, t.leaderId]));
      return users.filter(u => uids.includes(u.id));
    }
    if (isTeamLead) {
      if (selectedTeamId === 'ALL') {
        const allMyTeamMemberIds = Array.from(
          new Set(myTeams.flatMap(t => [...t.memberIds, t.leaderId]))
        );
        return users.filter(u => allMyTeamMemberIds.includes(u.id));
      }
      const t = teams.find(tm => tm.id === selectedTeamId);
      if (!t) return users.filter(u => myTeamMemberIds.includes(u.id) || u.id === currentUser.id);
      const uids = Array.from(new Set([...t.memberIds, t.leaderId]));
      return users.filter(u => uids.includes(u.id));
    }
    return [currentUser];
  }, [isAdminOrHR, isTeamLead, selectedTeamId, teams, users, myTeams, myTeamMemberIds, currentUser]);

  const teamMemberUserIds = useMemo(() => teamMemberUsers.map(u => u.id), [teamMemberUsers]);

  // Team attendance in date range
  const teamRangeAttendance = useMemo(() => {
    return attendance.filter(a => {
      if (!teamMemberUserIds.includes(a.userId)) return false;
      return a.date >= teamStartDate && a.date <= teamEndDate;
    });
  }, [attendance, teamMemberUserIds, teamStartDate, teamEndDate]);

  // Today stats for team
  const todayTeamAttendance = useMemo(() => {
    return attendance.filter(a => teamMemberUserIds.includes(a.userId) && a.date === todayStr);
  }, [attendance, teamMemberUserIds, todayStr]);

  const todayPresentCount = todayTeamAttendance.filter(a => a.status === 'PRESENT').length;
  const todayAbsentCount = Math.max(0, teamMemberUsers.length - todayPresentCount);

  const teamTotalWorkHrs = useMemo(() => {
    return teamRangeAttendance.reduce((acc, a) => acc + (a.workHours || 0), 0);
  }, [teamRangeAttendance]);

  // Total Task Hours logged by team members in this period
  const teamTotalTaskHrs = useMemo(() => {
    let secs = 0;
    tasks.forEach(t => {
      if (teamMemberUserIds.includes(t.assigneeId)) {
        t.worklogs?.forEach(w => {
          const logDate = w.date || (w.startTime ? w.startTime.split(' ')[0] : '');
          if (logDate && logDate >= teamStartDate && logDate <= teamEndDate) {
            secs += w.durationSeconds || 0;
          }
        });
      }
    });
    return secs / 3600;
  }, [tasks, teamMemberUserIds, teamStartDate, teamEndDate]);

  const teamLateFlagsCount = useMemo(() => {
    return teamRangeAttendance.filter(a => a.isLate).length;
  }, [teamRangeAttendance]);

  const teamLeavesCount = useMemo(() => {
    return leaveApplications.filter(l => {
      if (!teamMemberUserIds.includes(l.userId) || l.isSoftDeleted || l.status === 'REJECTED') return false;
      return l.startDate <= teamEndDate && l.endDate >= teamStartDate;
    }).length;
  }, [leaveApplications, teamMemberUserIds, teamStartDate, teamEndDate]);

  const getDayOfWeek = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { weekday: 'short' });
    } catch {
      return '';
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Title Banner & Check-In Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-zinc-900 tracking-tight flex items-center gap-2">
            <Clock className="w-6 h-6 text-brand-500" /> Attendance & Work Hours Log
          </h1>
          <p className="text-xs text-zinc-500 mt-1">
            {activeTab === 'my'
              ? 'Personal attendance register, monthly working hours, late arrival flags, and leave records.'
              : 'Team attendance oversight, real-time presence, work hours tracking, and member timesheets.'}
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {/* Dual Tabs for TL / Admin */}
          {(isTeamLead || isAdminOrHR) && (
            <div className="flex items-center bg-zinc-200/80 p-1 rounded-xl">
              <button
                onClick={() => setActiveTab('my')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'my' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                My Attendance
              </button>
              <button
                onClick={() => setActiveTab('team')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'team' ? 'bg-white text-brand-600 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Team Attendance</span>
              </button>
            </div>
          )}

          {currentUser.role !== 'SUPER_ADMIN' && (
            <div className="flex items-center space-x-3 bg-zinc-50 border border-zinc-200 p-2 rounded-2xl">
              <div className="text-left px-2">
                <p className="text-[10px] font-bold uppercase text-zinc-400">Today Session</p>
                <p className="text-xs font-mono font-bold text-zinc-900">{formatTime(activeWorkSeconds)}</p>
              </div>
              <button
                onClick={toggleCheckIn}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer flex items-center space-x-1.5 ${
                  isCheckedIn
                    ? 'bg-rose-600 hover:bg-rose-700 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {isCheckedIn ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                <span>{isCheckedIn ? 'Check Out' : 'Check In'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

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
                <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider">
                  Today's Work Hr
                </p>
                <div className="w-8 h-8 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {todayWorkHours.toFixed(1)} hrs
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
                <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider group-hover:text-blue-600 transition-colors">
                  Total Work Hrs ({filterMode === 'month' ? 'Month' : 'Period'})
                </p>
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all flex items-center justify-center">
                  <Briefcase className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {totalHoursWorkedInPeriod.toFixed(1)} hrs
                </h3>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  Avg: {avgWorkingHoursPerDay} hrs / day ({presentDaysCount} days)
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
                <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider group-hover:text-emerald-600 transition-colors">
                  Total Task Hrs ({filterMode === 'month' ? 'Month' : 'Period'})
                </p>
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-all flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {userFilteredTaskHours.toFixed(1)} hrs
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
                <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider group-hover:text-amber-600 transition-colors">
                  Late Arrival Flags
                </p>
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-all flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2">
                <h3 className="text-xl font-black text-zinc-900 font-mono">
                  {totalLateFlags} Flags
                </h3>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {totalLateFlags > 0 ? '⚠️ Punch-in after 09:30 AM' : '✅ 100% On-Time Record'}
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
                <p className="text-[11px] font-bold text-zinc-400 uppercase tracking-wider group-hover:text-purple-600 transition-colors">
                  Leave Details
                </p>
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
                        <tr
                          key={idx}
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
                            {formatDate(row.date)}
                          </td>

                          <td className="py-3 px-4 font-medium text-zinc-500 whitespace-nowrap">
                            {getDayOfWeek(row.date)}
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                            {row.checkIn || '--:--'}
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-rose-700 whitespace-nowrap">
                            {row.checkOut || '--:--'}
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-zinc-900 whitespace-nowrap">
                            {row.workHours ? `${row.workHours} hrs` : '--'}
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
                            {row.record ? (
                              <button
                                onClick={() => setSelectedTaskLogAtt(row.record || null)}
                                className="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                              >
                                View Log
                              </button>
                            ) : (
                              <span className="text-[10px] text-zinc-400 italic">No task log</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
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
                    onChange={(e) => setSelectedTeamId(e.target.value)}
                    className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500 cursor-pointer"
                  >
                    <option value="ALL">All Led Teams</option>
                    {(isTeamLead ? myTeams : teams).map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.memberIds.length} members)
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
              <p className="text-xl font-black text-blue-700 font-mono">{teamTotalWorkHrs.toFixed(1)}h</p>
              <span className="text-[10px] text-blue-800 font-medium">Punch Attendance</span>
            </div>

            {/* Total Task Hours */}
            <div className="card-clean p-3.5 bg-amber-50/50 border-amber-200 text-center">
              <div className="flex items-center justify-center space-x-1 text-amber-600 mb-1">
                <Briefcase className="w-4 h-4" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Task Hrs</span>
              </div>
              <p className="text-xl font-black text-amber-700 font-mono">{teamTotalTaskHrs.toFixed(1)}h</p>
              <span className="text-[10px] text-amber-800 font-medium">Timer Worklogs</span>
            </div>

            {/* Late Flags */}
            <div className="card-clean p-3.5 bg-purple-50/50 border-purple-200 text-center">
              <div className="flex items-center justify-center space-x-1 text-purple-600 mb-1">
                <AlertTriangle className="w-4 h-4" />
                <span className="text-[10px] font-bold uppercase tracking-wider">Late Flags</span>
              </div>
              <p className="text-xl font-black text-purple-700 font-mono">{teamLateFlagsCount}</p>
              <span className="text-[10px] text-purple-800 font-medium">&gt; 09:30 AM Punch</span>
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
                            {formatDate(att.date)}
                          </td>

                          <td className="py-3 px-4 font-medium text-zinc-500 whitespace-nowrap">
                            {getDayOfWeek(att.date)}
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                            {att.checkIn || '--:--'}
                          </td>

                          <td className="py-3 px-4 font-mono font-semibold text-rose-700 whitespace-nowrap">
                            {att.checkOut || '--:--'}
                          </td>

                          <td className="py-3 px-4 font-mono font-bold text-zinc-900 whitespace-nowrap">
                            {att.workHours ? `${att.workHours} hrs` : '--'}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {att.isLate ? (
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
                            <button
                              onClick={() => setSelectedTaskLogAtt(att)}
                              className="px-2.5 py-1 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                            >
                              View Details
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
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
                      <p className="font-bold text-amber-900">{formatDate(r.date)}</p>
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
                      <p className="text-[10px] text-zinc-500">{formatDate(l.startDate)} to {formatDate(l.endDate)}</p>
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

      {/* Task Worklog Modal for attendance task inspection */}
      {selectedTaskLogAtt && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-base font-black text-zinc-900">Attendance Task Activity</h3>
                <p className="text-xs text-zinc-500">Date: {formatDate(selectedTaskLogAtt.date)}</p>
              </div>
              <button
                onClick={() => setSelectedTaskLogAtt(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200">
                <p className="text-[10px] font-bold text-zinc-400 uppercase">Punch Timestamps</p>
                <p className="text-xs font-mono font-bold text-zinc-900 mt-0.5">
                  In: <span className="text-emerald-700">{selectedTaskLogAtt.checkIn}</span> • Out: <span className="text-rose-700">{selectedTaskLogAtt.checkOut || 'Active'}</span>
                </p>
                <p className="text-xs font-bold text-brand-600 mt-1">
                  Recorded Work: {selectedTaskLogAtt.workHours} hrs
                </p>
              </div>

              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200">
                <p className="text-[10px] font-bold text-zinc-400 uppercase">Notes / Activity Summary</p>
                <p className="text-xs text-zinc-700 mt-0.5">{selectedTaskLogAtt.notes || 'Daily work session'}</p>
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
