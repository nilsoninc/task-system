'use client';

import React, { useState, useMemo } from 'react';
import { useSystem } from '@/context/SystemContext';
import { formatTime, formatHoursDecimal, formatDate, formatDurationHuman, getTaskTotalSeconds, sortTasksPriorityOrder, getTodayIsoInTimezone, formatMonthYearInTimezone } from '@/lib/utils';
import Link from 'next/link';
import {
  Users,
  CheckCircle2,
  Clock,
  Calendar,
  Timer,
  AlertCircle,
  Square,
  Play,
  Check,
  X,
  FolderKanban,
  FileText,
  Cake,
  TrendingUp,
  Filter,
  ExternalLink,
  ShieldCheck,
  Search,
  UserCheck,
  UserX,
  AlertTriangle,
  Flame,
  Layers,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { TaskDetailsModal } from '@/components/modals/TaskDetailsModal';
import { TaskEditModal } from '@/components/modals/TaskEditModal';
import { TaskWorklogModal } from '@/components/modals/TaskWorklogModal';
import { InfoTooltip } from '@/components/common/InfoTooltip';
import { PageTitleBar } from '@/components/common/PageTitleBar';
import { Task, LeaveApplication, UserProfile } from '@/lib/types';

export default function TeamDashboardPage() {
  const {
    currentUser,
    users,
    teams,
    tasks,
    taskTypes,
    projectTypes,
    projects,
    attendance,
    leaveApplications,
    toggleTaskTimer,
    canStopTaskTimer,
    reviewLeave,
    systemSettings
  } = useSystem();

  // Modals state
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [worklogTask, setWorklogTask] = useState<Task | null>(null);
  const [rejectionModalLeave, setRejectionModalLeave] = useState<LeaveApplication | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  // Search & Filter state
  const [selectedTeamId, setSelectedTeamId] = useState<string>('ALL');
  const [taskSearchQuery, setTaskSearchQuery] = useState<string>('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>('ALL');
  const [taskMemberFilter, setTaskMemberFilter] = useState<string>('ALL');

  if (!currentUser) return null;

  if (currentUser.role !== 'TEAM_LEADER' && currentUser.role !== 'SUPER_ADMIN') {
    return (
      <div className="card-clean p-12 text-center max-w-lg mx-auto my-12 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-zinc-900">Team Leader Access Only</h2>
        <p className="text-xs text-zinc-500">
          The Team Dashboard is designated exclusively for Team Leaders to supervise direct team members, review leave applications, and manage sprint deliverables.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold shadow-glow-orange"
        >
          <span>Return to My Dashboard</span>
        </Link>
      </div>
    );
  }

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isAdminOrHR = isSuperAdmin;
  const isTeamLead = currentUser.role === 'TEAM_LEADER';

  // 1. Identify all teams that the user leads or has oversight for
  const availableTeams = useMemo(() => {
    if (isAdminOrHR) {
      return teams;
    }
    return teams.filter(t => t.leaderId === currentUser.id || t.id === currentUser.teamId);
  }, [teams, currentUser, isAdminOrHR]);

  // 2. Identify scoped team members based on the selected team
  const scopedTeamMembers = useMemo(() => {
    if (selectedTeamId === 'ALL') {
      const memberSet = new Set<string>();
      availableTeams.forEach(t => {
        if (t.leaderId) memberSet.add(t.leaderId);
        if (Array.isArray(t.memberIds)) {
          t.memberIds.forEach(m => memberSet.add(m));
        }
      });
      // If Super Admin/HR, fallback to all users if no teams defined
      if (isAdminOrHR && memberSet.size === 0) {
        return users;
      }
      return users.filter(u => memberSet.has(u.id));
    }

    const currentTeam = availableTeams.find(t => t.id === selectedTeamId);
    if (!currentTeam) return [];

    const memberSet = new Set<string>([currentTeam.leaderId, ...(currentTeam.memberIds || [])]);
    return users.filter(u => memberSet.has(u.id));
  }, [selectedTeamId, availableTeams, users, isAdminOrHR]);

  const scopedMemberIds = useMemo(() => scopedTeamMembers.map(u => u.id), [scopedTeamMembers]);

  // Date constants in configured system timezone
  const todayStr = getTodayIsoInTimezone(systemSettings?.timezone);
  const now = new Date();

  // 3. Scoped Tasks
  const scopedTasks = useMemo(() => {
    return tasks.filter(t => !t.isSoftDeleted && scopedMemberIds.includes(t.assigneeId));
  }, [tasks, scopedMemberIds]);

  const activeTasks = useMemo(() => scopedTasks.filter(t => t.status !== 'COMPLETED'), [scopedTasks]);
  const completedTasks = useMemo(() => scopedTasks.filter(t => t.status === 'COMPLETED'), [scopedTasks]);
  const runningTasks = useMemo(() => scopedTasks.filter(t => t.isTimerRunning), [scopedTasks]);

  // 4. Team Attendance (Today Presence & Absence)
  const todayAttendance = useMemo(() => {
    return attendance.filter(a => a.date === todayStr && scopedMemberIds.includes(a.userId));
  }, [attendance, todayStr, scopedMemberIds]);

  const presentMemberIds = useMemo(() => {
    const ids = new Set<string>();
    todayAttendance.forEach(a => {
      if (a.status === 'PRESENT' || a.workHours > 0 || a.checkIn) ids.add(a.userId);
    });
    scopedTeamMembers.forEach(u => {
      if (u.isLoggedIn || u.status === 'ONLINE') ids.add(u.id);
    });
    return Array.from(ids);
  }, [todayAttendance, scopedTeamMembers]);

  const availableCount = presentMemberIds.length;
  const absentCount = Math.max(0, scopedTeamMembers.length - availableCount);

  // 5. Team Leaves for Next 15 Days (upcoming only, sorted ascending)
  const next15DaysLeaves = useMemo(() => {
    const todayMs = new Date(todayStr).getTime();
    return leaveApplications
      .filter(l => {
        if (l.isSoftDeleted || !scopedMemberIds.includes(l.userId)) return false;
        if (l.endDate < todayStr) return false;
        const startMs = new Date(l.startDate).getTime();
        const diffDays = Math.ceil((startMs - todayMs) / (1000 * 3600 * 24));
        return diffDays <= 15;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [leaveApplications, scopedMemberIds, todayStr]);

  // 6. Pending Leave Approvals from Team Members
  const pendingLeaveApprovals = useMemo(() => {
    return leaveApplications.filter(l => {
      if (l.isSoftDeleted || l.status !== 'PENDING') return false;
      return scopedMemberIds.includes(l.userId) && l.userId !== currentUser.id;
    });
  }, [leaveApplications, scopedMemberIds, currentUser.id]);

  // 7. Team Scoped Projects (strictly projects assigned to the team itself, never individual leader/member projects)
  const teamProjects = useMemo(() => {
    return projects.filter(p => {
      if (p.assignmentType === 'INDIVIDUAL') return false;
      if (selectedTeamId !== 'ALL') {
        return p.teamId === selectedTeamId;
      }
      return availableTeams.some(t => t.id === p.teamId);
    });
  }, [projects, selectedTeamId, availableTeams]);

  // 8. Upcoming Team Birthdays in Current Month-Year (exclude passed dates, nearest first, all listed)
  const currentYearStr = todayStr.slice(0, 4);
  const currentMonthStr = todayStr.slice(5, 7);
  const currentMonthYearLabel = formatMonthYearInTimezone(new Date(), systemSettings?.timezone);
  const teamBirthdays = useMemo(() => {
    return scopedTeamMembers
      .filter(u => u.birthDate && u.birthDate.includes('-'))
      .map(u => {
        const mmdd = u.birthDate.slice(5, 10);
        const upcomingDate = `${currentYearStr}-${mmdd}`;
        const diffDays = Math.ceil((new Date(upcomingDate).getTime() - new Date(todayStr).getTime()) / (1000 * 3600 * 24));
        return {
          user: u,
          mm: mmdd.slice(0, 2),
          upcomingDate,
          diffDays,
          formattedDate: formatDate(u.birthDate)
        };
      })
      .filter(b => b.mm === currentMonthStr && b.upcomingDate >= todayStr)
      .sort((a, b) => a.upcomingDate.localeCompare(b.upcomingDate));
  }, [scopedTeamMembers, currentYearStr, currentMonthStr, todayStr]);

  // Filtered & Priority-Sorted Team Tasks (Running -> Accessed Today -> Ascending Access Date)
  const filteredTeamTasks = useMemo(() => {
    const filtered = scopedTasks.filter(t => {
      if (taskStatusFilter !== 'ALL' && t.status !== taskStatusFilter) return false;
      if (taskMemberFilter !== 'ALL' && t.assigneeId !== taskMemberFilter) return false;
      if (taskSearchQuery.trim()) {
        const query = taskSearchQuery.toLowerCase();
        return t.title.toLowerCase().includes(query) || (t.description || '').toLowerCase().includes(query);
      }
      return true;
    });
    return sortTasksPriorityOrder(filtered, todayStr);
  }, [scopedTasks, taskStatusFilter, taskMemberFilter, taskSearchQuery, todayStr]);

  // Handle Leave Approval / Rejection
  const handleApproveLeave = (leaveId: string) => {
    reviewLeave(leaveId, 'APPROVED');
  };

  const handleOpenRejectModal = (leave: LeaveApplication) => {
    setRejectionModalLeave(leave);
    setRejectionReasonInput('Not approved by Team Leader due to sprint deliverables.');
  };

  const handleConfirmReject = () => {
    if (rejectionModalLeave) {
      reviewLeave(rejectionModalLeave.id, 'REJECTED', rejectionReasonInput);
      setRejectionModalLeave(null);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Team Dashboard Banner + Right-Side Check In/Out + Team Switcher */}
      <PageTitleBar
        badge={
          <>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-brand-500/20 text-brand-400 border border-brand-500/30 uppercase tracking-wide flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-brand-400" /> Team Leadership Portal
            </span>
            <span className="text-xs text-zinc-400 font-medium">
              | Leading {availableTeams.length} {availableTeams.length === 1 ? 'Team' : 'Teams'} ({scopedTeamMembers.length} Members)
            </span>
          </>
        }
        title={
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-brand-500 flex items-center gap-2">
            <Users className="w-7 h-7 text-brand-500" /> Team Dashboard
          </h1>
        }
        subtitle="Team overview: Monitor team attendance, track live member task timers, review leave applications, and supervise sprint deliverables."
        actionButtonCount={1 + availableTeams.length}
        actions={
          <div className="flex flex-wrap items-center gap-2.5 max-w-full">
            <button
              type="button"
              onClick={() => setSelectedTeamId('ALL')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shadow-sm no-underline ${
                selectedTeamId === 'ALL' ? 'font-black ring-2 ring-white/80' : ''
              }`}
            >
              All My Teams ({availableTeams.length})
            </button>
            {availableTeams.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTeamId(t.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer shadow-sm no-underline ${
                  selectedTeamId === t.id ? 'font-black ring-2 ring-white/80' : ''
                }`}
              >
                {t.name}
              </button>
            ))}
          </div>
        }
      />

      {/* ⚠️ Pending Approvals Alert Banner */}
      {pendingLeaveApprovals.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-in fade-in">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center flex-shrink-0 animate-bounce">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-sm text-amber-900">
                Action Required: {pendingLeaveApprovals.length} Pending Leave Request(s)
              </h4>
              <p className="text-xs text-amber-800 mt-0.5">
                Team members are awaiting your approval for upcoming leaves. Review and take action below.
              </p>
            </div>
          </div>
          <a
            href="#leave-approvals"
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 flex-shrink-0 shadow-sm"
          >
            <span>Review Requests</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      )}

      {/* BOX 1: TEAMWISE SUMMARY STAT CARDS (KPI BAR) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* CARD 1: Available & Absent Members (Today) */}
        <div className="card-clean p-4 flex items-center justify-between hover:border-emerald-500 hover:shadow-md transition-all">
          <div>
            <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider flex items-center gap-1.5">
              <span>Today Presence</span>
              <InfoTooltip title="Today Presence" align="left" content="Live count of checked-in vs absent/offline members across your led teams." />
            </p>
            <h3 className="text-xl font-black text-zinc-900 mt-1">
              <span className="text-emerald-600">{availableCount} Available</span>
              <span className="text-zinc-400 text-xs font-normal"> / {absentCount} Absent</span>
            </h3>
            <p className="text-[11px] text-zinc-500 mt-1 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> {scopedTeamMembers.length} Total Team Members
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <UserCheck className="w-6 h-6" />
          </div>
        </div>

        {/* CARD 2: Team Wise Active Tasks */}
        <div className="card-clean p-4 flex items-center justify-between hover:border-amber-500 hover:shadow-md transition-all">
          <div>
            <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider flex items-center gap-1.5">
              <span>Active Team Tasks</span>
              <InfoTooltip title="Active Team Tasks" align="left" content="Total incomplete tasks assigned to your team members and how many live timers are currently running." />
            </p>
            <h3 className="text-xl font-black text-zinc-900 mt-1">
              {activeTasks.length} Tasks
            </h3>
            <p className="text-[11px] text-brand-600 font-semibold mt-1 flex items-center gap-1">
              {runningTasks.length > 0 ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-brand-500 animate-ping" />
                  <span>⚡ {runningTasks.length} Live Timers Running</span>
                </>
              ) : (
                <span>No active timer running</span>
              )}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <Timer className="w-6 h-6" />
          </div>
        </div>

        {/* CARD 3: Team Wise Completed Tasks */}
        <div className="card-clean p-4 flex items-center justify-between hover:border-blue-500 hover:shadow-md transition-all">
          <div>
            <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider flex items-center gap-1.5">
              <span>Completed Tasks</span>
              <InfoTooltip title="Completed Team Tasks" content="Tasks marked completed by your team members along with cumulative logged hours." />
            </p>
            <h3 className="text-xl font-black text-zinc-900 mt-1">
              {completedTasks.length} Tasks
            </h3>
            <p className="text-[11px] text-zinc-500 mt-1 font-mono">
              {formatHoursDecimal(completedTasks.reduce((sum, t) => sum + (t.loggedHours || 0), 0))} Total Logged
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* CARD 4: Team Wise Leave Applications (Next 15 Days) */}
        <div className="card-clean p-4 flex items-center justify-between hover:border-purple-500 hover:shadow-md transition-all">
          <div>
            <p className="text-[11px] font-bold text-zinc-600 uppercase tracking-wider flex items-center gap-1.5">
              <span>Leaves (Next 15 Days)</span>
              <InfoTooltip title="Upcoming Team Leaves" content="Pending and upcoming leave applications submitted by your team members." />
            </p>
            <h3 className="text-xl font-black text-zinc-900 mt-1">
              {next15DaysLeaves.length} Applications
            </h3>
            <p className="text-[11px] text-purple-600 font-semibold mt-1">
              {pendingLeaveApprovals.length} Pending Approval
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
            <Calendar className="w-6 h-6" />
          </div>
        </div>

      </div>

      {/* Main Grid: Left 2 Cols (Tasks & Member Breakdown) vs Right 1 Col (Approvals, Leaves, Projects, Birthdays) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* BOX 2: ALL TEAM MEMBERS' TASKS */}
          <div className="card-clean p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3">
              <div>
                <h2 className="font-bold text-base text-zinc-900 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-brand-500" />
                  All Team Members' Tasks ({filteredTeamTasks.length})
                </h2>
                <p className="text-xs text-zinc-500">
                  Real-time status tracking for tasks assigned across your team members.
                </p>
              </div>

              <Link
                href="/tasks"
                className="text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1 self-start sm:self-auto"
              >
                <span>Full Task Board</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Filter & Search Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Search task title..."
                  value={taskSearchQuery}
                  onChange={(e) => setTaskSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-zinc-200 rounded-xl focus:outline-none focus:border-brand-500 text-xs"
                />
              </div>

              <select
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
                className="px-3 py-2 border border-zinc-200 rounded-xl focus:outline-none focus:border-brand-500 text-xs bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="TODO">To Do / Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="IN_REVIEW">In Review</option>
                <option value="COMPLETED">Completed</option>
              </select>

              <select
                value={taskMemberFilter}
                onChange={(e) => setTaskMemberFilter(e.target.value)}
                className="px-3 py-2 border border-zinc-200 rounded-xl focus:outline-none focus:border-brand-500 text-xs bg-white"
              >
                <option value="ALL">All Team Members</option>
                {scopedTeamMembers.map(u => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.title})
                  </option>
                ))}
              </select>
            </div>

            {/* Task Items List */}
            <div className="space-y-3">
              {filteredTeamTasks.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-400 border border-dashed border-zinc-200 rounded-xl">
                  No tasks matching the selected filters.
                </div>
              ) : (
                filteredTeamTasks.map((t) => {
                  const taskType = taskTypes.find(tt => tt.id === t.typeId);
                  const project = projects.find(p => p.id === t.projectId);
                  const assignee = users.find(u => u.id === t.assigneeId);
                  const isTimerRunning = Boolean(t.isTimerRunning);
                  const isExceeded = t.loggedHours > t.estimatedHours;
                  const totalTaskSecs = getTaskTotalSeconds(t);

                  const creator = users.find(u => u.id === t.creatorId);
                  const isTlOwnSelfTask = currentUser.role === 'TEAM_LEADER' && t.creatorId === currentUser.id && t.assigneeId === currentUser.id;

                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTask(t)}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all cursor-pointer ${
                        isTimerRunning
                          ? 'border-brand-500 ring-2 ring-brand-500/20 bg-brand-50/20'
                          : isTlOwnSelfTask
                          ? 'border-indigo-300 ring-1 ring-indigo-200 bg-indigo-50/85 hover:bg-indigo-100/70'
                          : 'bg-zinc-50 hover:bg-zinc-100/90 border-zinc-200'
                      }`}
                    >
                      <div className="space-y-1.5 max-w-lg">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          {/* Highlighted Assignee Badge */}
                          <div className="flex items-center space-x-1.5 bg-orange-50 px-2 py-0.5 rounded-lg border border-orange-200 text-[10px] font-extrabold text-brand-900 shadow-xs">
                            <img src={assignee?.avatar} alt={assignee?.name} className="w-4 h-4 rounded-full object-cover border border-orange-300" />
                            <span className="text-[9px] uppercase text-brand-700 font-black">Assignee:</span>
                            <span>
                              {assignee?.name || 'Unassigned'}
                              {assignee?.employeeId ? ` (${assignee.employeeId})` : ''}
                            </span>
                          </div>

                          {/* Highlighted Assigned By Badge */}
                          <div className="flex items-center space-x-1 bg-sky-50 px-2 py-0.5 rounded-lg border border-sky-200 text-[10px] font-extrabold text-sky-900 shadow-xs">
                            <span className="text-[9px] uppercase text-sky-700 font-black">Assigned By:</span>
                            <span>{creator?.name || 'Admin'}</span>
                          </div>

                          {isTlOwnSelfTask && (
                            <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-indigo-600 text-white shadow-xs">
                              Own Task
                            </span>
                          )}

                          {/* Task Type */}
                          <span
                            className="px-2 py-0.5 rounded text-[9px] font-bold uppercase text-white shadow-xs"
                            style={{ backgroundColor: taskType?.color || '#F97316' }}
                          >
                            {taskType?.name || 'Task'}
                          </span>

                          {/* Priority */}
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                              t.priority === 'URGENT' ? 'bg-rose-100 text-rose-700' :
                              t.priority === 'HIGH' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-200 text-zinc-700'
                            }`}
                          >
                            {t.priority}
                          </span>

                          {/* Status Badge (Consistent Color Theme Across System) */}
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                              isTimerRunning ? 'btn-timer-active bg-emerald-500 text-white animate-pulse' :
                              t.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' :
                              t.status === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-800 border border-amber-300' :
                              t.status === 'IN_REVIEW' ? 'bg-blue-100 text-blue-800 border border-blue-300' :
                              'bg-zinc-200 text-zinc-700'
                            }`}
                          >
                            {isTimerRunning ? '● Active' : t.status.replace('_', ' ')}
                          </span>

                          <span className="text-[11px] font-medium text-zinc-500">
                            Due: {formatDate(t.dueDate)}
                          </span>
                        </div>

                        <h4 className="text-xs font-bold text-zinc-900 leading-snug">{t.title}</h4>

                        <div className="flex items-center space-x-2 text-[11px] text-zinc-500 pt-0.5">
                          <span className="font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded">
                            📁 {project?.name || 'General Project'}
                          </span>
                          <span>•</span>
                          <span className="text-zinc-400">Est: {formatHoursDecimal(t.estimatedHours)}</span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 self-end sm:self-center">
                        <div className="text-right">
                          <span className="text-[9px] text-zinc-400 uppercase font-bold tracking-wider block">Logged Time</span>
                          <span
                            className={`text-xs font-mono font-black block ${
                              isExceeded ? 'text-rose-600' : isTimerRunning ? 'text-brand-600 animate-pulse' : 'text-zinc-900'
                            }`}
                          >
                            {formatDurationHuman(totalTaskSecs)}
                          </span>
                          <span className="text-[10px] text-zinc-400 font-mono block mt-0.5">
                            {formatDurationHuman(totalTaskSecs)} / {formatHoursDecimal(t.estimatedHours)}
                          </span>
                        </div>

                        <div className="flex items-center space-x-1.5" onClick={(e) => e.stopPropagation()}>
                          {t.status !== 'COMPLETED' && isTimerRunning ? (
                            <button
                              onClick={() => toggleTaskTimer(t.id)}
                              disabled={!canStopTaskTimer(t)}
                              className={`btn-timer-active px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-extrabold flex items-center space-x-1.5 transition-all animate-pulse shadow-sm ${
                                canStopTaskTimer(t) ? 'cursor-pointer' : 'cursor-not-allowed'
                              }`}
                              title={canStopTaskTimer(t) ? "Active — Click to Stop Timer" : 'Active — Task owner is still checked in'}
                            >
                              <span className="w-2 h-2 rounded-full bg-white animate-ping flex-shrink-0" />
                              <span>{canStopTaskTimer(t) ? 'Active • Stop' : 'Active'}</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => setWorklogTask(t)}
                              className="px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg text-xs font-bold cursor-pointer"
                            >
                              Log
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* BOX 3: TEAM WISE TASK DETAILS AND THEIR STATUS (MEMBER WORKLOAD) */}
          <div className="card-clean p-5 space-y-4">
            <div className="border-b border-zinc-100 pb-3">
              <h2 className="font-bold text-base text-zinc-900 flex items-center gap-2">
                <Layers className="w-5 h-5 text-brand-500" />
                Team Wise Member Workload & Task Status Details
              </h2>
              <p className="text-xs text-zinc-500">
                Detailed breakdown of task progress and logged hours per team member.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {scopedTeamMembers.map((member) => {
                const memberTasks = scopedTasks.filter(t => t.assigneeId === member.id);
                const memberActive = memberTasks.filter(t => t.status !== 'COMPLETED');
                const memberCompleted = memberTasks.filter(t => t.status === 'COMPLETED');
                const memberTotalHours = memberTasks.reduce((sum, t) => sum + (t.loggedHours || 0), 0);
                const isOnline = presentMemberIds.includes(member.id);

                return (
                  <div
                    key={member.id}
                    className="p-4 bg-zinc-50 rounded-2xl border border-zinc-200/80 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="relative">
                          <img
                            src={member.avatar}
                            alt={member.name}
                            className="w-10 h-10 rounded-full object-cover ring-2 ring-zinc-200"
                          />
                          <span
                            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full ring-2 ring-white ${
                              isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-400'
                            }`}
                          />
                        </div>
                        <div>
                          <p className="font-bold text-xs text-zinc-900">{member.name}</p>
                          <p className="text-[10px] text-zinc-500">{member.title}</p>
                        </div>
                      </div>

                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                          isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-200 text-zinc-600'
                        }`}
                      >
                        {isOnline ? '● Present Today' : '○ Offline'}
                      </span>
                    </div>

                    {/* Member Stats Pill Row */}
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="p-2 bg-white rounded-xl border border-zinc-200/70">
                        <p className="text-[9px] text-zinc-400 font-bold uppercase">Active</p>
                        <p className="font-black text-amber-600 mt-0.5">{memberActive.length}</p>
                      </div>
                      <div className="p-2 bg-white rounded-xl border border-zinc-200/70">
                        <p className="text-[9px] text-zinc-400 font-bold uppercase">Done</p>
                        <p className="font-black text-emerald-600 mt-0.5">{memberCompleted.length}</p>
                      </div>
                      <div className="p-2 bg-white rounded-xl border border-zinc-200/70">
                        <p className="text-[9px] text-zinc-400 font-bold uppercase">Hours</p>
                        <p className="font-black font-mono text-brand-600 mt-0.5">{formatHoursDecimal(memberTotalHours)}</p>
                      </div>
                    </div>

                    {/* Member's Current Active Tasks List */}
                    {memberActive.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">In-Progress Tasks:</p>
                        {memberActive.slice(0, 2).map(t => (
                          <div key={t.id} className="p-2 bg-white rounded-lg border border-zinc-200/60 flex items-center justify-between text-[11px]">
                            <span className="font-medium text-zinc-800 truncate max-w-[170px]">{t.title}</span>
                            <span className={`px-1.5 py-0.2 rounded text-[8px] font-bold ${
                              t.isTimerRunning ? 'btn-timer-active bg-emerald-500 text-white animate-pulse' : 'bg-zinc-100 text-zinc-700'
                            }`}>
                              {t.isTimerRunning ? '● Active' : t.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

        </div>

        {/* Right 1 Column: Leaves Approvals, Upcoming Leaves, Project Overview, Birthdays */}
        <div className="space-y-6">
          
          {/* BOX 4A: PENDING LEAVE APPROVALS (INSTANT ACTIONS) */}
          <div id="leave-approvals" className="card-clean p-5 space-y-3.5 border-amber-200 bg-gradient-to-br from-amber-50/40 to-white">
            <div className="flex items-center justify-between border-b border-amber-100 pb-2.5">
              <div>
                <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-amber-600" /> Pending Leave Approvals
                </h3>
                <p className="text-[10px] text-zinc-500">Applications submitted by team members</p>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-200 text-amber-900">
                {pendingLeaveApprovals.length} Pending
              </span>
            </div>

            <div className="space-y-2.5">
              {pendingLeaveApprovals.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">
                  No pending leave applications from team members.
                </p>
              ) : (
                pendingLeaveApprovals.map((l) => (
                  <div
                    key={l.id}
                    className="p-3 bg-white rounded-xl border border-amber-200/80 space-y-2 text-xs shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-zinc-900">{l.userName}</span>
                        <span className="text-[9px] bg-brand-50 text-brand-700 font-bold px-1.5 py-0.2 rounded border border-brand-200">
                          {l.leaveType} ({l.days}d)
                        </span>
                      </div>
                      <span className="text-[10px] text-zinc-400">{formatDate(l.startDate)}</span>
                    </div>

                    <p className="text-[11px] text-zinc-600 italic bg-zinc-50 p-2 rounded-lg border border-zinc-100 line-clamp-2">
                      "{l.reason}"
                    </p>

                    <div className="flex items-center justify-end space-x-2 pt-1">
                      <button
                        onClick={() => handleApproveLeave(l.id)}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer flex items-center gap-1 shadow-xs transition-all"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => handleOpenRejectModal(l)}
                        className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold rounded-lg text-xs cursor-pointer flex items-center gap-1 transition-all"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* BOX 4B: UPCOMING TEAM LEAVES (NEXT 15 DAYS) */}
          <div className="card-clean p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-500" /> Upcoming Team Leaves
              </h3>
              <span className="text-[10px] font-bold bg-zinc-100 text-zinc-700 px-2 py-0.5 rounded-full">
                Next 15 Days ({next15DaysLeaves.length})
              </span>
            </div>

            <div className="space-y-2">
              {next15DaysLeaves.length === 0 ? (
                <p className="text-xs text-zinc-400 py-3 text-center">
                  No upcoming team leaves scheduled in the next 15 days.
                </p>
              ) : (
                next15DaysLeaves.slice(0, 4).map((l) => {
                  const member = users.find(u => u.id === l.userId);
                  const startMs = new Date(l.startDate).getTime();
                  const todayMs = new Date(todayStr).getTime();
                  const diffDays = Math.ceil((startMs - todayMs) / (1000 * 3600 * 24));

                  return (
                    <div
                      key={l.id}
                      className="p-2.5 bg-zinc-50 rounded-xl border border-zinc-200 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center space-x-2.5">
                        <img src={member?.avatar} alt={l.userName} className="w-7 h-7 rounded-full object-cover ring-1 ring-zinc-300" />
                        <div>
                          <p className="font-bold text-zinc-900 leading-tight">{l.userName}</p>
                          <p className="text-[10px] text-zinc-500">
                            {l.leaveType} • {l.days} Day(s) • {formatDate(l.startDate)}
                          </p>
                        </div>
                      </div>

                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        diffDays >= 3
                          ? 'bg-amber-100 text-amber-800'
                          : diffDays > 0
                          ? 'bg-rose-100 text-rose-800 font-black animate-pulse'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {diffDays > 0 ? `In ${diffDays}d` : 'Today'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* BOX 5: PROJECT OVERVIEW (TEAM WISE) */}
          <div className="card-clean p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2">
                  <FolderKanban className="w-4 h-4 text-brand-500" /> Project Overview
                </h3>
                <p className="text-[10px] text-zinc-400">Team deliverables & milestones</p>
              </div>
              <Link
                href="/projects"
                className="text-[11px] font-bold text-brand-600 hover:text-brand-700 flex items-center gap-0.5"
              >
                <span>All ({teamProjects.length})</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>

            <div className="space-y-2.5">
              {teamProjects.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4 text-center">No projects assigned to the team.</p>
              ) : (
                teamProjects.slice(0, 4).map((p) => {
                  const pType = projectTypes.find(pt => pt.id === p.typeId);
                  return (
                    <Link
                      key={p.id}
                      href="/projects"
                      className="p-3 bg-zinc-50 hover:bg-zinc-100/90 rounded-xl border border-zinc-200 block transition-all group"
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-xs text-zinc-900 group-hover:text-brand-600 transition-colors truncate max-w-[180px]">
                          {p.name}
                        </p>
                        <span
                          className="px-1.5 py-0.5 rounded text-[8px] font-bold text-white uppercase flex-shrink-0"
                          style={{ backgroundColor: pType?.color || '#F97316' }}
                        >
                          {pType?.name || 'Project'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-zinc-400 mt-1.5">
                        <span className="font-mono">{formatHoursDecimal(p.estimatedHours || 0)} estimated</span>
                        <span className="font-semibold text-zinc-700">{p.status.replace(/_/g, ' ')}</span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>

          {/* BOX 6: UPCOMING BIRTHDAYS (FROM TEAM MEMBERS ONLY) */}
          <div className="card-clean p-5">
            <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2 mb-3">
              <Cake className="w-4 h-4 text-brand-500 flex-shrink-0" />
              <span>Upcoming Team Birthdays in {currentMonthYearLabel}</span>
            </h3>
            <div className="space-y-2.5">
              {teamBirthdays.length === 0 ? (
                <p className="text-xs text-zinc-400 py-3 text-center">No upcoming team birthdays in {currentMonthYearLabel}.</p>
              ) : (
                teamBirthdays.map((b, idx) => (
                  <div
                    key={idx}
                    className="flex items-center space-x-3 p-2.5 bg-brand-50/50 rounded-xl border border-brand-100"
                  >
                    <img src={b.user.avatar} alt={b.user.name} className="w-8 h-8 rounded-full object-cover ring-2 ring-brand-400/40" />
                    <div className="flex-1">
                      <p className="text-xs font-bold text-zinc-900">{b.user.name}</p>
                      <p className="text-[10px] text-brand-700 font-semibold">{b.formattedDate}</p>
                    </div>
                    <span className="text-xs font-bold text-brand-700 bg-white px-2 py-0.5 rounded-full border border-brand-200">
                      {b.diffDays === 0 ? '🎉 Today!' : `In ${b.diffDays}d`}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Reject Leave Modal */}
      {rejectionModalLeave && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-zinc-200 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
              <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2 text-rose-600">
                <X className="w-4 h-4" /> Reject Leave Application
              </h3>
              <button
                onClick={() => setRejectionModalLeave(null)}
                className="text-zinc-400 hover:text-zinc-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-zinc-600">
              Rejecting leave application for <span className="font-bold text-zinc-900">{rejectionModalLeave.userName}</span> ({rejectionModalLeave.leaveType}, {rejectionModalLeave.days} days).
            </p>

            <div>
              <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                Reason for Rejection *
              </label>
              <textarea
                rows={3}
                value={rejectionReasonInput}
                onChange={(e) => setRejectionReasonInput(e.target.value)}
                className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs"
                placeholder="Provide reason for rejecting..."
              />
            </div>

            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => setRejectionModalLeave(null)}
                className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Details Modal */}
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
          onClose={() => setWorklogTask(null)}
        />
      )}

    </div>
  );
}
