'use client';

import React, { useState, useEffect } from 'react';
import { useSystem } from '@/context/SystemContext';
import {
  formatTime,
  formatHoursDecimal,
  formatDate,
  formatDateDDMMYYYY,
  formatDurationHuman,
  getTaskTotalSeconds,
  getAccessibleProjects,
  sortTasksPriorityOrder,
  groupDailyAttendance,
  getTimezoneClockParts,
  getTodayIsoInTimezone,
  formatMonthYearInTimezone
} from '@/lib/utils';
import Link from 'next/link';
import {
  Clock,
  LogOut,
  LogIn,
  Cake,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Timer,
  Square,
  Users,
  TrendingUp,
  Briefcase,
  UserCheck,
  UserX,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  FolderKanban,
  X,
  FileText,
  AlertTriangle,
  Play,
  Sparkles,
  Inbox,
  Trash2,
  Info
} from 'lucide-react';
import { TaskDetailsModal } from '@/components/modals/TaskDetailsModal';
import { TaskEditModal } from '@/components/modals/TaskEditModal';
import { InfoTooltip } from '@/components/common/InfoTooltip';
import { PageTitleBar } from '@/components/common/PageTitleBar';
import { TaskWorklogModal } from '@/components/modals/TaskWorklogModal';
import { Task } from '@/lib/types';

export default function DashboardPage() {
  const {
    currentUser,
    users,
    tasks,
    taskTypes,
    projectTypes,
    projects,
    attendance,
    leaveApplications,
    compOffRequests,
    teams,
    myTeamMemberIds,
    events,
    isCheckedIn,
    activeWorkSeconds,
    systemSettings,
    toggleCheckIn,
    toggleTaskTimer,
    canStartTaskTimer,
    canStopTaskTimer,
    deleteEvent
  } = useSystem();

  // Modals for Top 4 KPI Cards
  const [activeKpiModal, setActiveKpiModal] = useState<'today_hours' | 'monthly_hours' | 'leave_balance' | 'active_tasks' | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [worklogTask, setWorklogTask] = useState<Task | null>(null);
  const [dashboardGreeting, setDashboardGreeting] = useState<string>('Welcome,');

  useEffect(() => {
    if (!currentUser?.id || typeof window === 'undefined') return;

    const getTzClockInfo = () => {
      const parts = getTimezoneClockParts(new Date(), systemSettings?.timezone);
      return { tzDate: parts.isoDate, totalMinutes: parts.totalMinutes };
    };

    const resolveGreeting = (): { label: string; welcomeKey: string; isFirstToday: boolean } => {
      const { tzDate, totalMinutes } = getTzClockInfo();
      const welcomeKey = `task_system_dashboard_welcome_${currentUser.id}_${tzDate}`;
      const alreadyWelcomedToday = Boolean(localStorage.getItem(welcomeKey));

      if (!alreadyWelcomedToday) {
        return { label: 'Welcome,', welcomeKey, isFirstToday: true };
      }

      if (totalMinutes < 12 * 60) {
        return { label: 'Good Morning,', welcomeKey, isFirstToday: false };
      }
      if (totalMinutes <= 16 * 60 + 30) {
        return { label: 'Good Afternoon,', welcomeKey, isFirstToday: false };
      }
      return { label: 'Good evening,', welcomeKey, isFirstToday: false };
    };

    const initial = resolveGreeting();
    setDashboardGreeting(initial.label);

    let markWelcomeTimer: ReturnType<typeof setTimeout> | null = null;
    if (initial.isFirstToday) {
      // Delay briefly so React StrictMode double-mount does not prematurely skip "Welcome,"
      markWelcomeTimer = setTimeout(() => {
        localStorage.setItem(initial.welcomeKey, '1');
      }, 400);
    }

    const interval = setInterval(() => {
      const { tzDate, totalMinutes } = getTzClockInfo();
      const welcomeKey = `task_system_dashboard_welcome_${currentUser.id}_${tzDate}`;
      if (!localStorage.getItem(welcomeKey)) {
        // Crossed midnight in configured timezone into a new day -> display "Welcome," again
        setDashboardGreeting('Welcome,');
        setTimeout(() => localStorage.setItem(welcomeKey, '1'), 400);
        return;
      }
      if (totalMinutes < 12 * 60) {
        setDashboardGreeting('Good Morning,');
      } else if (totalMinutes <= 16 * 60 + 30) {
        setDashboardGreeting('Good Afternoon,');
      } else {
        setDashboardGreeting('Good evening,');
      }
    }, 30000);

    return () => {
      if (markWelcomeTimer) clearTimeout(markWelcomeTimer);
      clearInterval(interval);
    };
  }, [currentUser?.id, systemSettings?.timezone]);

  if (!currentUser) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isAdminOrHR = isSuperAdmin || currentUser.role === 'ADMIN_HR';
  const isTeamLead = currentUser.role === 'TEAM_LEADER';
  const isRegularEmployee = currentUser.role === 'EMPLOYEE';

  // Format today date in Day, Date Month (4 char) Year (e.g. Tuesday, 1 Sept 2026)
  const getHeaderDate = () => {
    const d = new Date();
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May.', 'June', 'July', 'Aug.', 'Sept', 'Oct.', 'Nov.', 'Dec.'];
    return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  // Active user IDs lookup so orphaned records for deleted users don't trigger false alerts
  const activeUserIds = new Set(users.map(u => u.id));

  // Pending leave requests requiring review
  const pendingLeavesToReview = leaveApplications.filter(l => {
    if (l.isSoftDeleted || l.status !== 'PENDING' || !activeUserIds.has(l.userId)) return false;
    if (isAdminOrHR) return true;
    if (isTeamLead) return myTeamMemberIds.includes(l.userId);
    return false;
  });

  // Pending comp-off claims requiring review
  const pendingCompOffToReview = compOffRequests.filter(co => {
    if (!activeUserIds.has(co.userId)) return false;
    if (co.status === 'PENDING') {
      if (isAdminOrHR) return true;
      if (isTeamLead) return myTeamMemberIds.includes(co.userId);
    }
    if (co.status === 'APPROVED_BY_TL' && isAdminOrHR) return true;
    return false;
  });

  // Staff Presence (Logged in / Logged out) - for Admin/TL
  const onlineUsers = users.filter(u => u.isLoggedIn || u.status === 'ONLINE');
  const offlineUsers = users.filter(u => !u.isLoggedIn && u.status !== 'ONLINE');

  // Today's Date String in configured timezone
  const todayStr = getTodayIsoInTimezone(systemSettings?.timezone);
  const currentMonthPrefix = todayStr.slice(0, 7);

  // Tasks scoping: Employee only sees their own assigned tasks; sorted by active -> used today -> ascending access date
  const activeTasks = tasks.filter(t => !t.isSoftDeleted);
  const rawDisplayedTasks = isSuperAdmin
    ? activeTasks
    : isTeamLead
    ? activeTasks.filter(t => t.assigneeId === currentUser.id || myTeamMemberIds.includes(t.assigneeId))
    : activeTasks.filter(t => t.assigneeId === currentUser.id);

  const displayedTasks = sortTasksPriorityOrder(rawDisplayedTasks, todayStr);
  const runningTask = displayedTasks.find(t => {
    if (!t.isTimerRunning) return false;
    const starter = typeof window !== 'undefined' ? localStorage.getItem(`task_timer_starter_${t.id}`) : null;
    return t.assigneeId === currentUser.id || starter === currentUser.id;
  });
  const accessibleProjects = getAccessibleProjects(projects, currentUser, teams);

  // My Leave Applications (filtered out soft deleted, sorted ascending by startDate)
  const myLeaves = [...leaveApplications]
    .filter(l => l.userId === currentUser.id && !l.isSoftDeleted)
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.appliedOn.localeCompare(b.appliedOn));
  const upcomingMyLeaves = myLeaves.filter(l => l.endDate >= todayStr);
  const myCompOffs = [...compOffRequests]
    .filter(co => co.userId === currentUser.id)
    .sort((a, b) => a.workDate.localeCompare(b.workDate));
  const approvedLeavesTaken = myLeaves
    .filter(l => l.status === 'APPROVED')
    .reduce((acc, l) => acc + l.days, 0);
  const approvedPaidTaken = myLeaves
    .filter(l => l.status === 'APPROVED' && (l.leaveType === 'PAID' || l.leaveType === 'EMERGENCY' || l.leaveType === 'HALF_DAY'))
    .reduce((acc, l) => acc + l.days, 0);
  const approvedCompOffCredits = myCompOffs
    .filter(co => co.status === 'APPROVED')
    .reduce((acc, co) => acc + co.convertedDays, 0);

  // User's Attendance for Current Month (grouped by date for accurate hours and late count)
  const myMonthlyAttendance = attendance.filter(a => a.userId === currentUser.id && a.date.startsWith(currentMonthPrefix));
  const myDailyMonthlyAttendance = groupDailyAttendance(myMonthlyAttendance, systemSettings?.morningPunchInThreshold);
  const myMonthlyHours = myDailyMonthlyAttendance.reduce((acc, a) => {
    if (a.date === todayStr && isCheckedIn) return acc + activeWorkSeconds / 3600;
    return acc + (a.workHours || 0);
  }, 0);
  const myMonthlyLateFlags = myDailyMonthlyAttendance.filter(a => a.computedIsLate).length;

  // Tasks accessed today by the user
  const todayAccessedTasks = sortTasksPriorityOrder(
    tasks.filter(t => {
      if (t.assigneeId !== currentUser.id && !isSuperAdmin) return false;
      const hasLogToday = t.worklogs.some(w => w.date === todayStr || (!w.date && t.isTimerRunning));
      return hasLogToday || t.isTimerRunning;
    }),
    todayStr
  );

  // Upcoming Team Birthdays in current month-year (exclude passed dates, nearest first, show all)
  const currentYear = todayStr.slice(0, 4);
  const currentMonth = todayStr.slice(5, 7);
  const currentMonthYearLabel = formatMonthYearInTimezone(new Date(), systemSettings?.timezone);
  const upcomingBirthdays = users
    .filter(u => u.birthDate && u.birthDate.includes('-'))
    .map(u => {
      const mmdd = u.birthDate.slice(5, 10);
      const upcomingDate = `${currentYear}-${mmdd}`;
      return {
        name: u.name,
        avatar: u.avatar,
        title: u.title,
        birthDate: u.birthDate,
        mm: mmdd.slice(0, 2),
        upcomingDate
      };
    })
    .filter(b => b.mm === currentMonth && b.upcomingDate >= todayStr)
    .sort((a, b) => a.upcomingDate.localeCompare(b.upcomingDate));

  // Upcoming Events & Holidays (exclude completed / passed events, sorted ascending nearest first)
  const upcomingEvents = [...events]
    .filter(ev => ev.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="space-y-6 sm:space-y-8 bg-white text-zinc-950">
      
      {/* ⚠️ Persistent Check-In Reminder Alert for Logged In User */}
      {!isCheckedIn && currentUser.role !== 'SUPER_ADMIN' && (
        <section
          aria-label="Attendance Reminder"
          className="bg-white border-2 border-rose-500 rounded-3xl p-5 sm:p-6 shadow-[0_8px_24px_-4px_rgba(225,29,72,0.15)] flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in"
        >
          <div className="flex items-center space-x-3.5">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm sm:text-base text-zinc-950 tracking-tight flex items-center gap-2">
                Daily Attendance Check-In Pending
                <span className="text-[10px] uppercase font-black bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">
                  Action Required
                </span>
              </h4>
              <p className="text-xs text-zinc-600 mt-1 leading-relaxed">
                You are currently not Checked In. Punch in now to activate live task timers and record official attendance hours.
              </p>
            </div>
          </div>

          <button
            onClick={toggleCheckIn}
            className="w-full sm:w-auto px-5 py-2.5 bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-extrabold rounded-xl text-xs shadow-md transition-all duration-200 cursor-pointer flex items-center justify-center space-x-2 flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <LogIn className="w-4 h-4" />
            <span>Check In Now</span>
          </button>
        </section>
      )}

      {/* Hero / Executive Bento Header with Right-Side Check In/Out */}
      <PageTitleBar
        badge={
          <>
            <span className="px-3 py-1 rounded-full text-[10px] font-black bg-brand-500 text-white uppercase tracking-wider shadow-xs">
              {currentUser.role.replace('_', ' ')}
            </span>
            <span className="text-xs text-zinc-400 font-medium">
              Joined: {formatDate(currentUser.joiningDate)}
            </span>
          </>
        }
        title={
          <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
            <span className="good-day-white text-white">{dashboardGreeting}</span>{' '}
            <span className="text-brand-500">
              {currentUser.name}
              {currentUser.employeeId ? ` (${currentUser.employeeId})` : ''}
            </span>
          </h1>
        }
        subtitle={
          isRegularEmployee
            ? 'Track your daily shift hours, access assigned tasks with live timers, view leave balance, and submit attendance.'
            : 'Real-time task velocity, team presence monitoring, time logs, and leave approval workflows.'
        }
      />

      {/* Hierarchy Review Notification Alert for Super Admin & Team Leader */}
      {(pendingLeavesToReview.length > 0 || pendingCompOffToReview.length > 0) && (
        <section
          aria-label="Pending Approvals Alert"
          className="bg-orange-50 border border-orange-200 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-subtle animate-in fade-in"
        >
          <div className="flex items-center space-x-3.5">
            <div className="w-10 h-10 rounded-2xl bg-brand-500 text-white flex items-center justify-center flex-shrink-0 shadow-glow-orange">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-extrabold text-sm text-zinc-950 tracking-tight">
                Pending Approvals in Hierarchy Queue
              </h4>
              <p className="text-xs text-zinc-700 mt-0.5">
                {pendingLeavesToReview.length > 0 && `${pendingLeavesToReview.length} Leave Application(s)`}
                {pendingLeavesToReview.length > 0 && pendingCompOffToReview.length > 0 && ' and '}
                {pendingCompOffToReview.length > 0 && `${pendingCompOffToReview.length} Comp-Off Claim(s)`}
                {' require your management decision.'}
              </p>
            </div>
          </div>
          <Link
            href="/leaves"
            className="px-4 py-2 bg-zinc-950 hover:bg-black text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 flex-shrink-0 shadow-sm transition-all duration-200 active:scale-95"
          >
            <span>Review Applications</span>
            <ArrowRight className="w-3.5 h-3.5 text-brand-500" />
          </Link>
        </section>
      )}

      {/* Top 4 Interactive Bento Metric Cards */}
      <section aria-label="Key Performance Metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        
        {/* CARD 1: Today Work Hours */}
        <div
          onClick={() => setActiveKpiModal('today_hours')}
          className="bento-card-interactive p-5 flex flex-col justify-between group"
          title="Click to view task hours accessed today"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setActiveKpiModal('today_hours')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider group-hover:text-brand-600 transition-colors">
                Today Work Hours
              </span>
              <InfoTooltip
                title="Today Work Hours"
                align="left"
                content="Live elapsed working duration for today's shift since your attendance Check-In. Click the card for task session breakdowns."
              />
            </div>
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-brand-500 border border-orange-100 flex items-center justify-center group-hover:bg-brand-500 group-hover:text-white transition-all duration-200">
              <Clock className="w-5 h-5" />
            </div>
          </div>
          
          <div className="mt-4">
            <h3 className="text-2xl sm:text-3xl font-black text-zinc-950 font-mono tracking-tight">
              {formatTime(activeWorkSeconds)}
            </h3>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-100 text-[11px]">
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-emerald-600" /> Target: 8.0 hrs
              </span>
              <span className="text-zinc-400 font-medium">Click for breakdown ➔</span>
            </div>
          </div>
        </div>

        {/* CARD 2: Monthly Work Hours */}
        <div
          onClick={() => setActiveKpiModal('monthly_hours')}
          className="bento-card-interactive p-5 flex flex-col justify-between group"
          title="Click to view date-wise working hours and late flags"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setActiveKpiModal('monthly_hours')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider group-hover:text-brand-600 transition-colors">
                Monthly Work Hours
              </span>
              <InfoTooltip
                title="Monthly Work Hours"
                align="left"
                content={`Cumulative hours recorded in attendance logs for the current month against the ${systemSettings?.minDailyWorkingHours || '08:00'} hrs/day target, including late punch-in flag counts.`}
              />
            </div>
            <div className="w-10 h-10 rounded-xl bg-zinc-100 text-zinc-900 border border-zinc-200 flex items-center justify-center group-hover:bg-zinc-950 group-hover:text-white transition-all duration-200">
              <Briefcase className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4">
            <h3 className="text-2xl sm:text-3xl font-black text-zinc-950 tracking-tight font-mono">
              {formatHoursDecimal(myMonthlyHours)} <span className="text-sm font-semibold text-zinc-400">/ 160:00</span>
            </h3>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-100 text-[11px]">
              <span className="text-zinc-600 font-semibold">
                {myMonthlyLateFlags > 0 ? `⚠️ ${myMonthlyLateFlags} Late Arrival Flag(s)` : '✅ On-Time Attendance'}
              </span>
              <span className="text-zinc-400 font-medium">View Logs ➔</span>
            </div>
          </div>
        </div>

        {/* CARD 3: Available Leave Balance */}
        <div
          onClick={() => setActiveKpiModal('leave_balance')}
          className="bento-card-interactive p-5 flex flex-col justify-between group"
          title="Click to view leave taken details and balances"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setActiveKpiModal('leave_balance')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider group-hover:text-brand-600 transition-colors">
                Available Leave Balance
              </span>
              <InfoTooltip
                title="Leave Balance Breakdown"
                content={
                  <div className="space-y-1">
                    <p className="flex justify-between"><span>Annual Paid Quota (Apr 1):</span> <strong>{systemSettings?.totalPaidLeavePerYear || 18} d</strong></p>
                    <p className="flex justify-between"><span>Comp-Off Available:</span> <strong>{currentUser.leaveBalance?.compOff || 0} d ({approvedCompOffCredits} d credited)</strong></p>
                    <p className="flex justify-between"><span>Approved Leaves Taken:</span> <strong>{approvedLeavesTaken} d</strong></p>
                    <p className="flex justify-between border-t border-zinc-800 pt-1 text-emerald-400"><span>Available Paid Leave:</span> <strong>{currentUser.leaveBalance?.paid || 0} d</strong></p>
                  </div>
                }
              />
            </div>
            <div className="w-10 h-10 rounded-xl bg-orange-50 text-brand-500 border border-orange-100 flex items-center justify-center group-hover:bg-brand-500 group-hover:text-white transition-all duration-200">
              <Calendar className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4">
            <h3 className="text-2xl sm:text-3xl font-black text-zinc-950 tracking-tight">
              {currentUser.leaveBalance?.paid || 0} <span className="text-sm font-semibold text-zinc-400">Days</span>
            </h3>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-100 text-[11px]">
              <span className="text-zinc-600 font-medium">
                Comp-off: {currentUser.leaveBalance?.compOff || 0}d • Used: {approvedLeavesTaken}d
              </span>
              <span className="text-zinc-400 font-medium">Details ➔</span>
            </div>
          </div>
        </div>

        {/* CARD 4: Assigned Active Tasks */}
        <div
          onClick={() => setActiveKpiModal('active_tasks')}
          className="bento-card-interactive p-5 flex flex-col justify-between group"
          title="Click to view active task details"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && setActiveKpiModal('active_tasks')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider group-hover:text-brand-600 transition-colors">
                Assigned Active Tasks
              </span>
              <InfoTooltip
                title="Assigned Active Tasks"
                content="Total active tasks scoped to your role. Click the card to inspect task statuses, priorities, deadlines, and logged hours."
              />
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-all duration-200">
              <Timer className="w-5 h-5" />
            </div>
          </div>

          <div className="mt-4">
            <h3 className="text-2xl sm:text-3xl font-black text-zinc-950 tracking-tight">
              {displayedTasks.filter(t => t.status !== 'COMPLETED').length} <span className="text-sm font-semibold text-zinc-400">Active</span>
            </h3>
            <div className="flex items-center justify-between mt-2 pt-2 border-t border-zinc-100 text-[11px]">
              <span className="text-brand-600 font-bold">
                {runningTask ? '⚡ Live Timer Active' : `${displayedTasks.length} total tasks`}
              </span>
              <span className="text-zinc-400 font-medium">Open board ➔</span>
            </div>
          </div>
        </div>

      </section>

      {/* Main Bento Column Grid: Tasks Overview (Left 2 cols) vs Operations / Info (Right 1 col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
        
        {/* Left 2 Cols: Assigned Tasks (+ Staff Presence ONLY for Super Admin/TL) */}
        <div className="lg:col-span-2 space-y-6 sm:space-y-8">
          
          {/* Running Timer Overlay Banner */}
          {runningTask && (
            <div className="bg-zinc-950 text-white rounded-3xl p-5 border border-brand-500/40 shadow-glow-orange flex items-center justify-between gap-4 animate-in fade-in">
              <div className="flex items-center space-x-3.5">
                <div className="w-11 h-11 rounded-2xl bg-brand-500 text-white flex items-center justify-center flex-shrink-0 animate-pulse">
                  <Timer className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-brand-400">Active Task Timer Running</p>
                  <h4 className="text-sm sm:text-base font-extrabold text-white mt-0.5">{runningTask.title}</h4>
                </div>
              </div>
              <button
                onClick={() => toggleTaskTimer(runningTask.id)}
                disabled={!canStopTaskTimer(runningTask)}
                className={`px-4 py-2.5 text-white text-xs font-black rounded-xl shadow-sm flex items-center space-x-2 flex-shrink-0 transition-all duration-200 ${
                  canStopTaskTimer(runningTask)
                    ? 'bg-rose-600 hover:bg-rose-700 active:scale-95 cursor-pointer'
                    : 'bg-zinc-700 cursor-not-allowed opacity-75'
                }`}
                title={canStopTaskTimer(runningTask) ? 'Stop Active Timer' : 'Cannot stop: Task owner is still checked in'}
              >
                <Square className="w-4 h-4 fill-current" />
                <span>{canStopTaskTimer(runningTask) ? 'Stop Timer' : 'Owner Checked In'}</span>
              </button>
            </div>
          )}

          {/* SECTION 1: Tasks Overview Bento Card */}
          <section aria-label="Tasks Overview" className="bento-card p-6 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-100 pb-4">
              <div>
                <h2 className="font-extrabold text-lg text-zinc-950 tracking-tight flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-brand-500" />
                  <span>{isSuperAdmin ? "Enterprise Task Stream" : 'My Assigned Tasks'}</span>
                  <InfoTooltip
                    title="Tasks Overview"
                    align="left"
                    content="Displays active and recent tasks. Completed tasks hide timer buttons and allow viewing historical worklog sessions."
                  />
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {isRegularEmployee
                    ? 'Active tasks with live timers. Click any task for detailed session logs & notes.'
                    : 'Manage team progress, review total time spent, and control live timers.'}
                </p>
              </div>
              <Link
                href="/tasks"
                className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1 transition-colors self-start sm:self-auto"
              >
                <span>Full Task Board</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-3">
              {displayedTasks.length === 0 ? (
                <div className="py-12 text-center flex flex-col items-center justify-center space-y-2">
                  <Inbox className="w-10 h-10 text-zinc-300" />
                  <p className="text-xs font-bold text-zinc-700">No active tasks assigned</p>
                  <p className="text-[11px] text-zinc-400 max-w-sm">
                    New tasks assigned to you by your team leader or administrator will appear here immediately.
                  </p>
                </div>
              ) : (
                displayedTasks.map((t) => {
                  const taskType = taskTypes.find((tt) => tt.id === t.typeId);
                  const project = projects.find((p) => p.id === t.projectId);
                  const assignee = users.find((u) => u.id === t.assigneeId);
                  const creator = users.find((u) => u.id === t.creatorId);
                  const isExceeded = t.loggedHours > t.estimatedHours;
                  const isTimerRunning = Boolean(t.isTimerRunning);
                  const canStartThis = canStartTaskTimer(t);
                  const isStartDisabled = Boolean(runningTask) || !canStartThis;
                  const isTlOwnSelfTask = currentUser.role === 'TEAM_LEADER' && t.creatorId === currentUser.id && t.assigneeId === currentUser.id;
                  const totalTaskSecs = getTaskTotalSeconds(t);

                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTask(t)}
                      className={`p-4 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
                        isTimerRunning
                          ? 'border-brand-500 ring-2 ring-brand-500/20 bg-orange-50/20'
                          : isTlOwnSelfTask
                          ? 'border-indigo-300 ring-1 ring-indigo-200 bg-indigo-50/85 hover:bg-indigo-100/70'
                          : 'bg-white hover:bg-zinc-50/80 border-zinc-200/80 hover:border-zinc-300'
                      }`}
                    >
                      <div className="space-y-2 max-w-xl">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <span
                            className="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase text-white shadow-xs"
                            style={{ backgroundColor: taskType?.color || '#F97316' }}
                          >
                            {taskType?.name || 'Task'}
                          </span>

                          <span
                            className={`px-2 py-0.5 rounded-lg text-[9px] font-black uppercase border ${
                              t.priority === 'URGENT'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : t.priority === 'HIGH'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-zinc-100 text-zinc-700 border-zinc-200'
                            }`}
                          >
                            {t.priority}
                          </span>

                          <span className="text-[11px] font-medium text-zinc-400">
                            Due: {formatDate(t.dueDate)}
                          </span>

                          {isTimerRunning && (
                            <span className="btn-timer-active px-2.5 py-0.5 rounded-lg text-[9px] font-black uppercase bg-emerald-500 text-white animate-pulse inline-flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                              Active
                            </span>
                          )}
                          {isTlOwnSelfTask && (
                            <span className="px-2 py-0.5 rounded-lg text-[9px] font-black uppercase bg-indigo-600 text-white">
                              Own Task
                            </span>
                          )}
                        </div>

                        <h4 className="text-xs sm:text-sm font-bold text-zinc-950 leading-snug">
                          {t.title}
                        </h4>

                        <div className="flex items-center space-x-2 text-[11px] text-zinc-500 flex-wrap gap-y-1">
                          <span className="font-bold text-brand-700 bg-orange-50 border border-orange-200/60 px-2 py-0.5 rounded-lg">
                            📁 {project?.name || 'General Project'}
                          </span>
                          {assignee && (
                            <span className="px-2 py-0.5 rounded-lg bg-orange-50 border border-orange-200 text-[10px] font-bold text-brand-900">
                              Assignee: {assignee.name}{assignee.employeeId ? ` (${assignee.employeeId})` : ''}
                            </span>
                          )}
                          {creator && (
                            <span className="px-2 py-0.5 rounded-lg bg-sky-50 border border-sky-200 text-[10px] font-bold text-sky-900">
                              Assigned By: {creator.name}
                            </span>
                          )}
                          <span className="text-zinc-300">•</span>
                          <span className="text-zinc-400">Created: {formatDate(t.createdAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end space-x-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-100">
                        <div className="text-left sm:text-right">
                          <span className="text-[9px] text-zinc-400 uppercase font-black tracking-wider block">Time Spent</span>
                          <span
                            className={`text-xs font-mono font-black block mt-0.5 ${
                              isExceeded ? 'text-rose-600' : isTimerRunning ? 'text-brand-600 animate-pulse' : 'text-zinc-950'
                            }`}
                          >
                            {formatDurationHuman(totalTaskSecs)}
                          </span>
                          <span className="text-[10px] text-zinc-400 font-mono block mt-0.5">
                            {formatDurationHuman(totalTaskSecs)} / {formatHoursDecimal(t.estimatedHours)}
                          </span>
                        </div>

                        {/* Task Action Buttons */}
                        <div className="flex items-center space-x-1.5" onClick={(e) => e.stopPropagation()}>
                          {t.status === 'COMPLETED' ? (
                            <button
                              onClick={() => setWorklogTask(t)}
                              className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 active:scale-95 text-zinc-800 rounded-xl text-xs font-bold transition-all duration-200"
                            >
                              View Log
                            </button>
                          ) : isTimerRunning ? (
                            <button
                              onClick={() => toggleTaskTimer(t.id)}
                              disabled={!canStopTaskTimer(t)}
                              className={`btn-timer-active px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-extrabold flex items-center space-x-1.5 shadow-sm transition-all duration-200 animate-pulse ${
                                canStopTaskTimer(t) ? 'cursor-pointer active:scale-95' : 'cursor-not-allowed'
                              }`}
                              title={canStopTaskTimer(t) ? 'Active — Click to Stop Timer' : 'Active — Task owner is still checked in'}
                            >
                              <span className="w-2 h-2 rounded-full bg-white animate-ping flex-shrink-0" />
                              <span>{canStopTaskTimer(t) ? 'Active • Stop' : 'Active'}</span>
                            </button>
                          ) : (!isRegularEmployee && isSuperAdmin) ? (
                            <button
                              onClick={() => setWorklogTask(t)}
                              className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 active:scale-95 text-zinc-800 rounded-xl text-xs font-bold transition-all duration-200"
                            >
                              View Log
                            </button>
                          ) : (
                            <button
                              onClick={() => toggleTaskTimer(t.id)}
                              disabled={isStartDisabled}
                              className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all duration-200 ${
                                isStartDisabled
                                  ? 'bg-zinc-100 text-zinc-400 cursor-not-allowed border border-zinc-200 opacity-60'
                                  : 'bg-zinc-950 hover:bg-black active:scale-95 text-white shadow-xs cursor-pointer'
                              }`}
                              title={
                                !canStartThis
                                  ? 'Only Assignee or Assigned By can start/stop this task'
                                  : runningTask
                                  ? 'Another task timer is already active. Stop it first.'
                                  : 'Start Task Timer'
                              }
                            >
                              <Play className="w-3.5 h-3.5 fill-current text-brand-500" />
                              <span>Start</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* SECTION 2: Staff Presence (Visible to ALL Team Members, TL, HR & Super Admin) */}
          <section aria-label="Staff Presence Monitor" className="bento-card p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div>
                  <h2 className="font-extrabold text-base text-zinc-950 tracking-tight flex items-center gap-2">
                    <Users className="w-5 h-5 text-brand-500" />
                    <span>Staff Presence (Logged In / Logged Out)</span>
                    <InfoTooltip
                      title="Live Staff Presence"
                      align="left"
                      content="Real-time check-in monitor showing all team members currently on shift vs offline/checked out."
                    />
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5">Real-time attendance & active team status</p>
                </div>
                <span className="text-xs font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full">
                  {onlineUsers.length} Logged In
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Logged In Staff */}
                <div className="p-4 bg-emerald-50/40 border border-emerald-200/80 rounded-2xl space-y-2.5">
                  <p className="text-[11px] font-black text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-600" /> Active Shift ({onlineUsers.length})
                  </p>
                  
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {onlineUsers.map(u => (
                      <div key={u.id} className="p-2.5 bg-white rounded-xl border border-emerald-200/90 flex items-center justify-between text-xs shadow-xs">
                        <div className="flex items-center space-x-2.5">
                          <div className="relative">
                            <img src={u.avatar} alt={u.name} className="w-8 h-8 rounded-full object-cover ring-2 ring-emerald-500/30" />
                            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                          </div>
                          <div>
                            <p className="font-bold text-zinc-950">
                              {u.name}{' '}
                              {u.employeeId && <span className="font-mono text-[10px] text-brand-600 font-black">({u.employeeId})</span>}
                            </p>
                            <p className="text-[10px] text-zinc-500">{u.title}</p>
                          </div>
                        </div>
                        <span className="font-mono text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-lg font-bold">
                          {u.checkInTime || 'Online'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Logged Out Staff */}
                <div className="p-4 bg-zinc-50 border border-zinc-200/80 rounded-2xl space-y-2.5">
                  <p className="text-[11px] font-black text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
                    <UserX className="w-4 h-4 text-zinc-400" /> Offline / Logged Out ({offlineUsers.length})
                  </p>

                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {offlineUsers.map(u => (
                      <div key={u.id} className="p-2.5 bg-white rounded-xl border border-zinc-200 flex items-center justify-between text-xs opacity-80">
                        <div className="flex items-center space-x-2.5">
                          <img src={u.avatar} alt={u.name} className="w-8 h-8 rounded-full object-cover grayscale" />
                          <div>
                            <p className="font-semibold text-zinc-700">
                              {u.name}{' '}
                              {u.employeeId && <span className="font-mono text-[10px] text-zinc-500 font-bold">({u.employeeId})</span>}
                            </p>
                            <p className="text-[10px] text-zinc-400">{u.title}</p>
                          </div>
                        </div>
                        <span className="text-[10px] text-zinc-400 font-medium">Logged Out</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

        </div>

        {/* Right 1 Col Bento Sidebar: Projects Overview + Applied Leaves + Birthdays + Events */}
        <div className="space-y-6 sm:space-y-8">
          
          {/* Projects Overview Card */}
          <section aria-label="Projects Overview" className="bento-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="font-extrabold text-sm text-zinc-950 tracking-tight flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-brand-500" />
                <span>Projects Directory</span>
                <InfoTooltip
                  title="Projects Directory"
                  content="Quick summary of active projects, estimated hours, and current delivery status."
                />
              </h3>
              <Link
                href="/projects"
                className="text-[11px] font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1 transition-colors"
              >
                <span>All ({accessibleProjects.length})</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>

            <div className="space-y-2.5">
              {accessibleProjects.length === 0 ? (
                <p className="text-xs text-zinc-400 py-6 text-center">No projects assigned to you yet.</p>
              ) : (
                accessibleProjects.slice(0, 3).map((p) => {
                const pType = projectTypes.find((pt) => pt.id === p.typeId);
                return (
                  <Link
                    key={p.id}
                    href="/projects"
                    className="p-3 bg-zinc-50 hover:bg-zinc-100/90 rounded-2xl border border-zinc-200/80 block transition-all duration-200 group"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold text-xs text-zinc-950 group-hover:text-brand-600 transition-colors truncate max-w-[170px]">
                        {p.name}
                      </p>
                      <span
                        className="px-2 py-0.5 rounded-md text-[8px] font-black text-white uppercase flex-shrink-0"
                        style={{ backgroundColor: pType?.color || '#F97316' }}
                      >
                        {pType?.name || 'Project'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 mt-1.5">
                      <span className="font-mono">{formatHoursDecimal(p.estimatedHours || 0)} estimated</span>
                      <span className="font-bold text-zinc-700">{p.status.replace(/_/g, ' ')}</span>
                    </div>
                  </Link>
                );
              })
              )}
            </div>
          </section>

          {/* My Applied Leaves & Status */}
          <section aria-label="Applied Leaves" className="bento-card p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="font-extrabold text-sm text-zinc-950 tracking-tight flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-500" />
                <span>Applied Leaves Status</span>
                <InfoTooltip
                  title="Applied Leaves Status"
                  content="Shows your leave applications sorted chronologically (DD/MM/YYYY) with live approval status."
                />
              </h3>
              <Link
                href="/leaves"
                className="text-[11px] font-bold text-brand-600 hover:text-brand-700 transition-colors"
              >
                Apply ➔
              </Link>
            </div>

            <div className="divide-y divide-zinc-100">
              {upcomingMyLeaves.length === 0 ? (
                <p className="text-xs text-zinc-400 py-6 text-center">No upcoming leave applications.</p>
              ) : (
                upcomingMyLeaves.slice(0, 4).map((l) => (
                  <div key={l.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="font-bold text-zinc-950">{l.leaveType}</span>
                        <span className="text-zinc-300">•</span>
                        <span className="text-zinc-600 font-semibold">{l.days} Day(s)</span>
                      </div>
                      <p className="text-[10px] text-zinc-400 mt-0.5">{formatDateDDMMYYYY(l.startDate)} - {formatDateDDMMYYYY(l.endDate)}</p>
                    </div>

                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border ${
                      l.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                      l.status === 'REJECTED' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}>
                      {l.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Birthdays Card */}
          <section aria-label="Upcoming Birthdays" className="bento-card p-5 sm:p-6 space-y-3">
            <h3 className="font-extrabold text-sm text-zinc-950 tracking-tight flex items-center gap-2 border-b border-zinc-100 pb-3">
              <Cake className="w-4 h-4 text-brand-500 flex-shrink-0" />
              <span>Upcoming Team Birthdays in {currentMonthYearLabel}</span>
            </h3>
            <div className="space-y-2.5">
              {upcomingBirthdays.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">No upcoming team birthdays in {currentMonthYearLabel}.</p>
              ) : (
                upcomingBirthdays.map((b, idx) => (
                  <div key={idx} className="flex items-center space-x-3 p-2.5 bg-orange-50/50 rounded-2xl border border-orange-100">
                    <img src={b.avatar} alt={b.name} className="w-8 h-8 rounded-full object-cover ring-2 ring-brand-400/40" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-zinc-950 truncate">{b.name}</p>
                      <p className="text-[10px] text-brand-700 font-bold">{formatDate(b.birthDate)}</p>
                    </div>
                    <span className="text-sm">🎂</span>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Events & Holidays Card */}
          <section aria-label="Company Events" className="bento-card p-5 sm:p-6 space-y-3">
            <h3 className="font-extrabold text-sm text-zinc-950 tracking-tight flex items-center gap-2 border-b border-zinc-100 pb-3">
              <Calendar className="w-4 h-4 text-brand-500" /> Events & Holidays
            </h3>
            <div className="space-y-2.5">
              {upcomingEvents.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">No upcoming events or holidays.</p>
              ) : (
                upcomingEvents.slice(0, 3).map((ev) => (
                  <div key={ev.id} className={`p-3 rounded-2xl border text-xs ${
                    ev.isHoliday ? 'bg-amber-50/60 border-amber-200' : 'bg-zinc-50 border-zinc-200'
                  }`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-zinc-950">{ev.title}</span>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                          ev.isHoliday ? 'bg-amber-200 text-amber-900' : 'bg-zinc-200 text-zinc-800'
                        }`}>
                          {formatDate(ev.date)}
                        </span>
                        {isSuperAdmin && (
                          <button
                            onClick={() => {
                              if (confirm(`Delete event "${ev.title}"?`)) {
                                deleteEvent(ev.id);
                              }
                            }}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                            title="Delete Event"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-1">{ev.description}</p>
                  </div>
                ))
              )}
            </div>
          </section>

        </div>

      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* KPI MODALS (ON CLICK OF TOP 4 CARDS) */}
      {/* ───────────────────────────────────────────────────────────── */}

      {/* 1. Modal: Today Work Hours Details */}
      {activeKpiModal === 'today_hours' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95">
            <div className="p-5 sm:p-6 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-2xl bg-brand-500 text-white flex items-center justify-center font-bold shadow-glow-orange">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-950 tracking-tight">Today's Work Hours & Time Logs</h3>
                  <p className="text-xs text-zinc-500">{getHeaderDate()} • Total: {formatTime(activeWorkSeconds)}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
              {todayAccessedTasks.length === 0 ? (
                <div className="py-12 text-center text-zinc-400 text-xs">
                  No task timers recorded yet today. Click START on any assigned task to begin tracking work hours.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-zinc-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 text-zinc-700 font-extrabold uppercase text-[10px] border-b border-zinc-200">
                      <tr>
                        <th className="p-3">Task Title</th>
                        <th className="p-3">Project</th>
                        <th className="p-3">Time Spent</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {todayAccessedTasks.map((t) => {
                        const project = projects.find(p => p.id === t.projectId);
                        const assignee = users.find(u => u.id === t.assigneeId);
                        const creator = users.find(u => u.id === t.creatorId);
                        return (
                          <tr key={t.id} className="hover:bg-zinc-50 transition-colors">
                            <td className="p-3 font-bold text-zinc-950">
                              <p>{t.title}</p>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {assignee && (
                                  <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[9px] font-bold text-brand-900">
                                    Assignee: {assignee.name}
                                  </span>
                                )}
                                {creator && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[9px] font-bold text-sky-900">
                                    Assigned By: {creator.name}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-3 text-zinc-600 font-medium">{project?.name || 'General'}</td>
                            <td className="p-3 font-mono">
                              <span className="font-bold text-brand-600 block">{formatDurationHuman(getTaskTotalSeconds(t))}</span>
                              <span className="text-[10px] text-zinc-400 block">{formatHoursDecimal(t.loggedHours)}</span>
                            </td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase ${
                                t.isTimerRunning ? 'btn-timer-active bg-emerald-500 text-white animate-pulse' : 'bg-zinc-100 text-zinc-700'
                              }`}>
                                {t.isTimerRunning ? '● Active' : t.status}
                              </span>
                            </td>
                            <td className="p-3">
                              <button
                                onClick={() => {
                                  setActiveKpiModal(null);
                                  setWorklogTask(t);
                                }}
                                className="text-brand-600 font-bold hover:underline cursor-pointer"
                              >
                                View Log
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-zinc-100 bg-zinc-50 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-5 py-2.5 bg-zinc-950 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Modal: Monthly Work Hours & Late Flags */}
      {activeKpiModal === 'monthly_hours' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95">
            <div className="p-5 sm:p-6 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-2xl bg-zinc-950 text-white flex items-center justify-center font-bold">
                  <Briefcase className="w-5 h-5 text-brand-500" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-950 tracking-tight">Current Month Attendance & Hours</h3>
                  <p className="text-xs text-zinc-500">Date-wise working hours, present days & late arrival flags</p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-2xl">
                  <p className="text-[10px] font-black text-zinc-500 uppercase">Total Hours</p>
                  <p className="text-lg font-black text-zinc-950 mt-0.5 font-mono">{formatHoursDecimal(myMonthlyHours)}</p>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl">
                  <p className="text-[10px] font-black text-emerald-900 uppercase">Present Days</p>
                  <p className="text-lg font-black text-emerald-700 mt-0.5">{myDailyMonthlyAttendance.length} Days</p>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl">
                  <p className="text-[10px] font-black text-amber-900 uppercase">Late Flags</p>
                  <p className="text-lg font-black text-amber-700 mt-0.5">{myMonthlyLateFlags}</p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-zinc-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 text-zinc-700 font-extrabold uppercase text-[10px] border-b border-zinc-200">
                    <tr>
                      <th className="p-3">Date</th>
                      <th className="p-3">Check In</th>
                      <th className="p-3">Check Out</th>
                      <th className="p-3">Work Hours</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {[...myDailyMonthlyAttendance]
                      .sort((a, b) => a.date.localeCompare(b.date))
                      .map((att) => (
                      <tr key={att.id} className="hover:bg-zinc-50 transition-colors">
                        <td className="p-3 font-bold text-zinc-900">{formatDate(att.date)}</td>
                        <td className="p-3 font-mono text-emerald-700 font-semibold">{att.checkIn}</td>
                        <td className="p-3 font-mono text-rose-700 font-semibold">{att.checkOut || 'Active'}</td>
                        <td className="p-3 font-mono font-bold text-zinc-950">
                          {formatHoursDecimal(att.date === todayStr && isCheckedIn ? activeWorkSeconds / 3600 : (att.workHours || 0))}
                        </td>
                        <td className="p-3">
                          {att.computedIsLate ? (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              ⚠️ Late Arrival
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              On Time
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="p-4 border-t border-zinc-100 bg-zinc-50 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-5 py-2.5 bg-zinc-950 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Modal: Available Leave Balance & History */}
      {activeKpiModal === 'leave_balance' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95">
            <div className="p-5 sm:p-6 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-2xl bg-brand-500 text-white flex items-center justify-center font-bold shadow-glow-orange">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-950 tracking-tight">Leave Balance & Taken History</h3>
                  <p className="text-xs text-zinc-500">Your available credits and history of applied leaves</p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                <div className="p-3 bg-orange-50 border border-orange-200 rounded-2xl">
                  <p className="text-[10px] font-black text-brand-900 uppercase">Paid Leave Available</p>
                  <p className="text-lg font-black text-brand-700 mt-0.5">{currentUser.leaveBalance?.paid ?? 0}d Available</p>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl">
                  <p className="text-[10px] font-black text-emerald-900 uppercase">Comp-Off Available</p>
                  <p className="text-lg font-black text-emerald-700 mt-0.5">{currentUser.leaveBalance?.compOff ?? 0}d Available</p>
                  <p className="text-[10px] text-emerald-700/80 font-semibold mt-0.5">{approvedCompOffCredits}d Approved Credits</p>
                </div>
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-2xl">
                  <p className="text-[10px] font-black text-zinc-500 uppercase">Approved Taken (YTD)</p>
                  <p className="text-lg font-black text-zinc-800 mt-0.5">{approvedLeavesTaken}d Taken</p>
                  <p className="text-[10px] text-zinc-500 font-medium mt-0.5">Counts Approved leaves only</p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-zinc-950 text-white text-xs space-y-1">
                <p className="font-bold text-brand-400 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5" /> Paid Leave Calculation Policy
                </p>
                <p className="text-zinc-300 text-[11px] leading-relaxed">
                  Annual Paid Leave Quota: <strong>{systemSettings?.totalPaidLeavePerYear || 18} days/year</strong> (automatically refreshed every <strong>1st April</strong>) + manual HR credits − approved Paid/Emergency/Half-Day leaves taken (<strong>{approvedPaidTaken}d</strong>).
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="font-extrabold text-xs text-zinc-950">Leaves History ({myLeaves.length})</h4>
                {myLeaves.length === 0 ? (
                  <p className="text-xs text-zinc-400 py-6 text-center">No leaves taken yet.</p>
                ) : (
                  <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-2xl overflow-hidden">
                    {myLeaves.map(l => (
                      <div key={l.id} className="p-3.5 flex items-center justify-between text-xs bg-white">
                        <div>
                          <p className="font-bold text-zinc-950">{l.leaveType} LEAVE • {l.days} Day(s)</p>
                          <p className="text-[11px] text-zinc-500 mt-0.5">{formatDateDDMMYYYY(l.startDate)} - {formatDateDDMMYYYY(l.endDate)} • Reason: {l.reason}</p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase border ${
                          l.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-800 border-emerald-200' :
                          l.status === 'REJECTED' ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}>
                          {l.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-zinc-100 bg-zinc-50 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-5 py-2.5 bg-zinc-950 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Modal: Assigned Active Tasks List */}
      {activeKpiModal === 'active_tasks' && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[85vh] animate-in zoom-in-95">
            <div className="p-5 sm:p-6 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold">
                  <Timer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-950 tracking-tight">Assigned Active Tasks</h3>
                  <p className="text-xs text-zinc-500">List of all active tasks assigned to your User Profile</p>
                </div>
              </div>
              <button
                onClick={() => setActiveKpiModal(null)}
                className="p-2 rounded-xl text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-2.5">
              {displayedTasks.length === 0 ? (
                <p className="text-xs text-zinc-400 py-8 text-center">No active tasks assigned.</p>
              ) : (
                displayedTasks.map((t) => {
                  const project = projects.find(p => p.id === t.projectId);
                  const assignee = users.find(u => u.id === t.assigneeId);
                  const creator = users.find(u => u.id === t.creatorId);
                  const isTlOwnSelfTask = currentUser.role === 'TEAM_LEADER' && t.creatorId === currentUser.id && t.assigneeId === currentUser.id;
                  return (
                    <div
                      key={t.id}
                      className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
                        isTlOwnSelfTask
                          ? 'bg-indigo-50/85 border-indigo-300'
                          : 'bg-zinc-50 border-zinc-200'
                      }`}
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold text-brand-700 bg-orange-50 border border-orange-200/60 px-2 py-0.5 rounded-lg">
                            {project?.name || 'General Project'}
                          </span>
                          {isTlOwnSelfTask && (
                            <span className="text-[9px] font-black uppercase bg-indigo-600 text-white px-2 py-0.5 rounded-lg">
                              Own Task
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs font-bold text-zinc-950 mt-1">{t.title}</h4>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {assignee && (
                            <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[10px] font-bold text-brand-900">
                              Assignee: {assignee.name}
                            </span>
                          )}
                          {creator && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] font-bold text-sky-900">
                              Assigned By: {creator.name}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-1">
                          Due: {formatDate(t.dueDate)} • Est: {formatHoursDecimal(t.estimatedHours)} • Time Spent: {formatDurationHuman(getTaskTotalSeconds(t))}
                        </p>
                      </div>

                      <button
                        onClick={() => {
                          setActiveKpiModal(null);
                          setSelectedTask(t);
                        }}
                        className="px-3.5 py-2 bg-zinc-950 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer transition-colors flex-shrink-0"
                      >
                        Details
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-zinc-100 bg-zinc-50 flex justify-end">
              <button
                onClick={() => setActiveKpiModal(null)}
                className="px-5 py-2.5 bg-zinc-950 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Details & Worklogs Modal */}
      {selectedTask && (
        <TaskDetailsModal
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          onEdit={(t) => {
            setSelectedTask(null);
            setEditingTask(t);
          }}
        />
      )}

      {/* Task Edit Modal */}
      {editingTask && (
        <TaskEditModal
          task={editingTask}
          isOpen={Boolean(editingTask)}
          onClose={() => setEditingTask(null)}
        />
      )}

      {/* Task Worklog Modal */}
      {worklogTask && (
        <TaskWorklogModal
          task={worklogTask}
          projectName={projects.find(p => p.id === worklogTask.projectId)?.name}
          onClose={() => setWorklogTask(null)}
        />
      )}

    </div>
  );
}
