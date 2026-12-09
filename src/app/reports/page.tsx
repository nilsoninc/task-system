'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useSystem } from '@/context/SystemContext';
import { formatCurrency, formatHoursDecimal, formatDate, getAccessibleProjects, formatSecondsToHHMM, getTaskTotalSeconds, groupDailyAttendance, getTeamMemberUsers, getTimezoneClockParts, getTodayIsoInTimezone } from '@/lib/utils';
import { InfoTooltip } from '@/components/common/InfoTooltip';
import { PageTitleBar } from '@/components/common/PageTitleBar';
import { CheckInOutReport } from '@/components/reports/CheckInOutReport';
import {
  BarChart3,
  Printer,
  Clock,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Lock,
  UserCheck,
  Search,
  Filter,
  Eye,
  FileText,
  DollarSign,
  TrendingDown,
  TrendingUp,
  AlertCircle,
  HelpCircle,
  X,
  Building,
  Info,
  CalendarCheck2,
  Receipt,
  Percent,
  Check,
  ChevronRight,
  FolderKanban,
  UserCheck2,
  Users,
  Timer,
  Play,
  Square,
  Layers,
  Award,
  Star,
  MessageSquare,
  Sparkles,
  Plus,
  Edit3,
  Send,
  User,
  Trash2
} from 'lucide-react';
import { Task, TaskWorklog, UserProfile, Project, ProgressReport, ProgressReportRatings } from '@/lib/types';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const YEARS = ['2024', '2025', '2026', '2027', '2028'];

// Helper to calculate total working days in a month (excluding Sundays)
function getMonthWorkingDays(monthName: string, yearStr: string): number {
  const monthIndex = MONTH_NAMES.indexOf(monthName);
  const year = parseInt(yearStr) || new Date().getFullYear();
  const safeMonth = monthIndex >= 0 ? monthIndex : new Date().getMonth();
  const daysInMonth = new Date(year, safeMonth + 1, 0).getDate();
  
  let workingDays = 0;
  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, safeMonth, day);
    const dayOfWeek = date.getDay(); // 0 is Sunday
    if (dayOfWeek !== 0) {
      workingDays++;
    }
  }
  return workingDays || 24;
}

// Parse "HH:MM" format to decimal hours
function parseHoursString(hhmm: string): number {
  if (!hhmm) return 8.0;
  const parts = hhmm.split(':');
  const h = parseFloat(parts[0]) || 0;
  const m = parseFloat(parts[1]) || 0;
  return h + (m / 60);
}

// Format duration seconds to "HH:MM"
function formatDurationFromSeconds(seconds: number): string {
  return formatSecondsToHHMM(seconds);
}

// Format date range string
function formatRange(start?: string, end?: string): string {
  if (!start && !end) return 'N/A';
  if (start && end) return `${formatDate(start)} - ${formatDate(end)}`;
  if (start) return `From ${formatDate(start)}`;
  return `Due ${formatDate(end!)}`;
}

export default function ReportsPage() {
  const {
    currentUser,
    myTeamMemberIds,
    tasks,
    attendance,
    leaveApplications,
    users,
    projects,
    teams,
    projectTypes,
    taskTypes,
    systemSettings,
    isCheckedIn,
    currentSessionSeconds,
    progressReports,
    addProgressReport,
    updateProgressReport,
    deleteProgressReport
  } = useSystem();

  const tzParts = getTimezoneClockParts(new Date(), systemSettings?.timezone);
  const currentYear = parseInt(tzParts.year, 10);
  const currentMonthNum = parseInt(tzParts.month, 10);
  const currentMonthName = MONTH_NAMES[Math.max(0, currentMonthNum - 1)];
  const currentYearStr = tzParts.year;

  const defaultFromDate = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}-01`;
  const lastDay = new Date(Date.UTC(currentYear, currentMonthNum, 0)).getUTCDate();
  const defaultToDate = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  // Primary Tab State: 'my' vs 'team' (Super Admin defaults to 'team' / All Users view)
  const [primaryTab, setPrimaryTab] = useState<'my' | 'team'>(
    currentUser?.role === 'SUPER_ADMIN' ? 'team' : 'my'
  );

  // Multi-Team Selector for TL / Admin (Super Admin defaults to 'ALL' teams)
  const myTeams = teams.filter(t => t.leaderId === currentUser?.id);
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    currentUser?.role === 'SUPER_ADMIN' || currentUser?.role === 'ADMIN_HR'
      ? 'ALL'
      : myTeams[0]?.id || teams[0]?.id || 'ALL'
  );

  // Active Report Tab
  const [activeTab, setActiveTab] = useState<
    'attendance' | 'checkin_log' | 'salary' | 'individual_tasks' | 'projects' | 'tasks' | 'leaves' | 'late' | 'progress_review'
  >(currentUser?.role === 'EMPLOYEE' ? 'checkin_log' : 'attendance');

  const initializedRoleRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentUser) return;
    if (initializedRoleRef.current === currentUser.id) return;
    initializedRoleRef.current = currentUser.id;
    if (currentUser.role === 'SUPER_ADMIN') {
      setPrimaryTab('team');
      setSelectedTeamId('ALL');
    } else if (currentUser.role === 'ADMIN_HR') {
      setSelectedTeamId('ALL');
    } else if (currentUser.role === 'EMPLOYEE') {
      setActiveTab('checkin_log');
    }
  }, [currentUser?.id, currentUser?.role]);

  // Month & Year Filter for Attendance & Salary
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthName);
  const [selectedYear, setSelectedYear] = useState<string>(currentYearStr);
  const [nameSearch, setNameSearch] = useState<string>('');
  const [lateFlagFilter, setLateFlagFilter] = useState<'ALL' | 'YES' | 'NO'>('ALL');

  // Filter States for "Individual Task Report"
  const [taskFilterUserId, setTaskFilterUserId] = useState<string>('ALL');
  const [taskFilterFromDate, setTaskFilterFromDate] = useState<string>(defaultFromDate);
  const [taskFilterToDate, setTaskFilterToDate] = useState<string>(defaultToDate);
  const [taskFilterProjectId, setTaskFilterProjectId] = useState<string>('ALL');
  const [taskFilterTypeId, setTaskFilterTypeId] = useState<string>('ALL');

  // Filter States for "Project Report"
  const [projFilterSearch, setProjFilterSearch] = useState<string>('');
  const [projFilterFromDate, setProjFilterFromDate] = useState<string>(defaultFromDate);
  const [projFilterToDate, setProjFilterToDate] = useState<string>(defaultToDate);
  const [projFilterTypeId, setProjFilterTypeId] = useState<string>('ALL');

  // Filter States for "Leave Report"
  const [leaveFilterUserId, setLeaveFilterUserId] = useState<string>('ALL');
  const [leaveFilterMonth, setLeaveFilterMonth] = useState<string>(currentMonthName);
  const [leaveFilterYear, setLeaveFilterYear] = useState<string>(currentYearStr);

  // Filter States for "Late Arrival Report"
  const [lateFilterMonth, setLateFilterMonth] = useState<string>(currentMonthName);
  const [lateFilterYear, setLateFilterYear] = useState<string>(currentYearStr);

  // Filter States for "3-Month Progress Review"
  const [prFilterMemberId, setPrFilterMemberId] = useState<string>('ALL');
  const [prFilterQuarter, setPrFilterQuarter] = useState<string>('ALL');
  const [prFilterYear, setPrFilterYear] = useState<string>('ALL');

  // Modals state
  const [taskLogUser, setTaskLogUser] = useState<UserProfile | null>(null);
  const [salaryModalUser, setSalaryModalUser] = useState<UserProfile | null>(null);
  const [viewWorklogTask, setViewWorklogTask] = useState<Task | null>(null);
  const [viewProjectLogs, setViewProjectLogs] = useState<Project | null>(null);
  const [selectedLateUser, setSelectedLateUser] = useState<UserProfile | null>(null);

  // Progress Report Modals & Form State
  const [isFillReportModalOpen, setIsFillReportModalOpen] = useState(false);
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [reviewingReport, setReviewingReport] = useState<ProgressReport | null>(null);
  const [viewingProgressReport, setViewingProgressReport] = useState<ProgressReport | null>(null);

  const [formEmployeeId, setFormEmployeeId] = useState<string>('');
  const [formQuarter, setFormQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q3');
  const [formYear, setFormYear] = useState<string>(currentYearStr);
  const [formRatings, setFormRatings] = useState<ProgressReportRatings>({
    technicalSkills: 4,
    productivity: 4,
    qualityOfWork: 4,
    communication: 4,
    teamwork: 4,
    punctuality: 4
  });
  const [formAchievements, setFormAchievements] = useState<string>('');
  const [formAreasOfImprovement, setFormAreasOfImprovement] = useState<string>('');
  const [formGoals, setFormGoals] = useState<string>('');
  const [formComments, setFormComments] = useState<string>('');
  const [adminFeedbackInput, setAdminFeedbackInput] = useState<string>('');

  if (!currentUser) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isHR = currentUser.role === 'ADMIN_HR';
  const isTeamLead = currentUser.role === 'TEAM_LEADER';
  const isRegularEmployee = currentUser.role === 'EMPLOYEE';
  const isSeniorUser = isSuperAdmin || isHR || isTeamLead;

  // Quick lookup helper for Employee IDs
  const userMap = useMemo(() => {
    return new Map(users.map(u => [u.id, u]));
  }, [users]);

  // Selected Team Active Members (for Team view)
  const activeTeamMemberIds = useMemo(() => {
    if (primaryTab === 'my') {
      return [currentUser.id];
    }
    if (selectedTeamId === 'ALL') {
      if (isTeamLead) {
        const ids = new Set<string>([currentUser.id]);
        myTeams.forEach(t => {
          getTeamMemberUsers(t, users).forEach(u => ids.add(u.id));
        });
        return Array.from(ids);
      }
      return users.map(u => u.id);
    }
    const team = teams.find(t => t.id === selectedTeamId);
    return team ? getTeamMemberUsers(team, users).map(u => u.id) : [];
  }, [primaryTab, selectedTeamId, isTeamLead, myTeams, teams, users, currentUser.id]);

  // Scoped Users list based on primaryTab & activeTeamMemberIds
  const scopedUsers = useMemo(() => {
    if (primaryTab === 'my') {
      return users.filter(u => u.id === currentUser.id);
    }
    return users.filter(u => activeTeamMemberIds.includes(u.id));
  }, [primaryTab, users, currentUser.id, activeTeamMemberIds]);

  // Scoped Attendance list
  const scopedAttendance = useMemo(() => {
    if (primaryTab === 'my') {
      return attendance.filter(a => a.userId === currentUser.id);
    }
    return attendance.filter(a => activeTeamMemberIds.includes(a.userId));
  }, [primaryTab, attendance, currentUser.id, activeTeamMemberIds]);

  // Scoped Tasks list
  const scopedTasks = useMemo(() => {
    if (primaryTab === 'my') {
      return tasks.filter(t => !t.isSoftDeleted && t.assigneeId === currentUser.id);
    }
    return tasks.filter(t => !t.isSoftDeleted && activeTeamMemberIds.includes(t.assigneeId));
  }, [primaryTab, tasks, currentUser.id, activeTeamMemberIds]);

  // Scoped Leave Applications list
  const scopedLeaveApplications = useMemo(() => {
    if (primaryTab === 'my') {
      return leaveApplications.filter(l => !l.isSoftDeleted && l.userId === currentUser.id);
    }
    return leaveApplications.filter(l => !l.isSoftDeleted && activeTeamMemberIds.includes(l.userId));
  }, [primaryTab, leaveApplications, currentUser.id, activeTeamMemberIds]);

  // Working Days & Hours Constants for the selected period
  const totalWorkingDaysInPeriod = useMemo(() => {
    return getMonthWorkingDays(selectedMonth, selectedYear);
  }, [selectedMonth, selectedYear]);

  const minDailyWorkingHoursDecimal = useMemo(() => {
    return parseHoursString(systemSettings.minDailyWorkingHours || '08:00');
  }, [systemSettings.minDailyWorkingHours]);

  const expectedPeriodHours = useMemo(() => {
    return Math.round(totalWorkingDaysInPeriod * minDailyWorkingHoursDecimal * 10) / 10;
  }, [totalWorkingDaysInPeriod, minDailyWorkingHoursDecimal]);

  const lateLimitThreshold = systemSettings.lateArrivalFlagLimit ?? 3;

  // ─────────────────────────────────────────────────────────────────────────────
  // Computed Dataset for Attendance & Salary Reports
  // ─────────────────────────────────────────────────────────────────────────────
  const reportRecords = useMemo(() => {
    const monthIndex = MONTH_NAMES.indexOf(selectedMonth);
    const monthPrefix = `${selectedYear}-${String(monthIndex + 1).padStart(2, '0')}`;

    return scopedUsers.map((u) => {
      // 1. User Attendance in Period (grouped daily so duplicate punch-ins never inflate days/late count)
      const rawUserAtt = attendance.filter((a) => {
        if (a.userId !== u.id) return false;
        return a.date ? a.date.startsWith(monthPrefix) : true;
      });
      const dailyUserAtt = groupDailyAttendance(rawUserAtt, systemSettings.morningPunchInThreshold);

      const daysPresent = dailyUserAtt.filter((a) => a.status === 'PRESENT' || a.workHours > 0).length;
      const totalOfficeHrs = dailyUserAtt.reduce((sum, a) => sum + (Number(a.workHours) || 0), 0);
      const lateArrivalCount = dailyUserAtt.filter((a) => a.computedIsLate).length;

      // 2. User Tasks in Period (exact session worklogs in selected month + fallback)
      const userTasks = tasks.filter((t) => t.assigneeId === u.id && !t.isSoftDeleted);
      let totalTaskSecs = 0;
      tasks.forEach((t) => {
        if (t.isSoftDeleted) return;
        const wls = t.worklogs || [];
        if (wls.length > 0) {
          wls.forEach((wl) => {
            const belongsToUser = wl.userId ? wl.userId === u.id : t.assigneeId === u.id;
            if (!belongsToUser) return;
            const wlDate = wl.date || (wl.startTime && /^\d{4}-\d{2}-\d{2}/.test(wl.startTime) ? wl.startTime.slice(0, 10) : t.createdAt?.split('T')[0] || '');
            if (!wlDate || wlDate.startsWith(monthPrefix)) {
              totalTaskSecs += Number(wl.durationSeconds) || 0;
            }
          });
        } else if (t.assigneeId === u.id && (t.loggedHours || 0) > 0) {
          const refDate = t.startDate || t.createdAt?.split('T')[0] || '';
          if (!refDate || refDate.startsWith(monthPrefix)) {
            totalTaskSecs += Math.round((t.loggedHours || 0) * 3600);
          }
        }
        if (t.assigneeId === u.id && t.isTimerRunning && t.activeTimerStart) {
          const runDate = getTodayIsoInTimezone(systemSettings?.timezone);
          if (runDate.startsWith(monthPrefix)) {
            totalTaskSecs += Math.max(0, Math.round((Date.now() - new Date(t.activeTimerStart).getTime()) / 1000));
          }
        }
      });
      const totalTaskHrs = totalTaskSecs / 3600;

      // 3. User Leaves in Period
      const userLeaves = leaveApplications.filter((l) => {
        if (l.userId !== u.id || l.isSoftDeleted || l.status !== 'APPROVED') return false;
        return (l.startDate && l.startDate.startsWith(monthPrefix)) || (l.appliedOn && l.appliedOn.startsWith(monthPrefix));
      });

      const unpaidLeaveDays = userLeaves
        .filter((l) => l.leaveType === 'UNPAID')
        .reduce((sum, l) => sum + (l.days || 0), 0);

      const paidLeaveDays = userLeaves
        .filter((l) => l.leaveType === 'PAID' || l.leaveType === 'CASUAL' || l.leaveType === 'SICK')
        .reduce((sum, l) => sum + (l.days || 0), 0);

      const compOffDays = userLeaves
        .filter((l) => l.leaveType === 'COMP_OFF')
        .reduce((sum, l) => sum + (l.days || 0), 0);

      const totalLeaveDays = unpaidLeaveDays + paidLeaveDays + compOffDays;

      // 4. Working Hours Deficit & Red Flag Calculation
      const hoursDeficit = Math.max(0, expectedPeriodHours - totalOfficeHrs);
      const hasRedFlag = (expectedPeriodHours - totalOfficeHrs) > 5;

      // 5. Late Arrival Penalty Calculation
      const extraLateDays = Math.max(0, lateArrivalCount - lateLimitThreshold);
      const latePenaltyDays = extraLateDays * 0.5;

      // 6. Salary & Deductions Breakdown
      const baseSalary = (u.salary?.basic || 0) + (u.salary?.hra || 0) + (u.salary?.specialAllowance || 0) || 50000;
      
      const payslipConfig = systemSettings.payslipConfig;
      const earningsConfig = payslipConfig?.earnings;
      const deductionsConfig = payslipConfig?.deductions;

      const basicSalary = earningsConfig?.basicSalary !== false ? (u.salary?.basic || Math.round(baseSalary * 0.50)) : 0;
      const hra = earningsConfig?.hra ? (u.salary?.hra || Math.round(baseSalary * 0.25)) : 0;
      const special = earningsConfig?.specialAllowance ? (u.salary?.specialAllowance || Math.round(baseSalary * 0.15)) : 0;
      const da = earningsConfig?.daAllowance ? Math.round(baseSalary * 0.05) : 0;
      const ta = earningsConfig?.taAllowance ? Math.round(baseSalary * 0.03) : 0;
      const food = earningsConfig?.foodAllowance ? Math.round(baseSalary * 0.02) : 0;

      const grossSalary = basicSalary + hra + special + da + ta + food || baseSalary;
      const perDayRate = totalWorkingDaysInPeriod > 0 ? grossSalary / totalWorkingDaysInPeriod : grossSalary / 30;

      // Deductions
      const unpaidLeaveDeduction = deductionsConfig?.leaveDeduction !== false ? Math.round(perDayRate * unpaidLeaveDays) : 0;
      const latePenaltyDeduction = Math.round(perDayRate * latePenaltyDays);
      const pfDeduction = deductionsConfig?.providentFund ? Math.round((basicSalary || grossSalary) * ((deductionsConfig.pfPercentage || 12) / 100)) : 0;
      const taxDeduction = deductionsConfig?.incomeTax ? Math.round(grossSalary * ((deductionsConfig.taxPercentage || 10) / 100)) : 0;

      // Prof Tax from 3 Slabs
      let profTaxDeduction = 0;
      if (deductionsConfig?.profTax) {
        const slabs = deductionsConfig.profTaxSlabs || [];
        const sortedSlabs = [...slabs].sort((a, b) => (b.minSalary || 0) - (a.minSalary || 0));
        for (const slab of sortedSlabs) {
          if (grossSalary > (slab.minSalary || 0)) {
            profTaxDeduction = Number(slab.taxAmount || 0);
            break;
          }
        }
      }

      const totalDeductions = unpaidLeaveDeduction + latePenaltyDeduction + pfDeduction + taxDeduction + profTaxDeduction;
      const netPayable = Math.max(0, grossSalary - totalDeductions);

      return {
        user: u,
        daysPresent,
        totalOfficeHrs,
        totalTaskHrs,
        lateArrivalCount,
        unpaidLeaveDays,
        paidLeaveDays,
        compOffDays,
        totalLeaveDays,
        hoursDeficit: Math.round(hoursDeficit * 10) / 10,
        hasRedFlag,
        extraLateDays,
        latePenaltyDays,
        perDayRate: Math.round(perDayRate),
        grossSalary,
        basicSalary,
        hra,
        special,
        da,
        ta,
        food,
        unpaidLeaveDeduction,
        latePenaltyDeduction,
        pfDeduction,
        taxDeduction,
        profTaxDeduction,
        totalDeductions,
        netPayable,
        userTasks,
        userLeaves
      };
    });
  }, [
    scopedUsers,
    attendance,
    tasks,
    leaveApplications,
    selectedMonth,
    selectedYear,
    expectedPeriodHours,
    totalWorkingDaysInPeriod,
    lateLimitThreshold,
    systemSettings.payslipConfig
  ]);

  // Filtered Records for Attendance Report
  const filteredAttendanceRecords = useMemo(() => {
    return reportRecords.filter((rec) => {
      if (nameSearch.trim()) {
        const query = nameSearch.toLowerCase();
        const matchName = rec.user.name.toLowerCase().includes(query);
        const matchRole = (rec.user.title || rec.user.role).toLowerCase().includes(query);
        const matchEmpId = rec.user.employeeId?.toLowerCase().includes(query);
        if (!matchName && !matchRole && !matchEmpId) return false;
      }
      if (lateFlagFilter === 'YES') {
        if (rec.lateArrivalCount <= 3) return false;
      } else if (lateFlagFilter === 'NO') {
        if (rec.lateArrivalCount > 3) return false;
      }
      return true;
    });
  }, [reportRecords, nameSearch, lateFlagFilter]);

  // Filtered Records for Salary Report
  const filteredSalaryRecords = useMemo(() => {
    return reportRecords.filter((rec) => {
      if (nameSearch.trim()) {
        const query = nameSearch.toLowerCase();
        const matchName = rec.user.name.toLowerCase().includes(query);
        const matchRole = (rec.user.title || rec.user.role).toLowerCase().includes(query);
        const matchEmpId = rec.user.employeeId?.toLowerCase().includes(query);
        if (!matchName && !matchRole && !matchEmpId) return false;
      }
      return true;
    });
  }, [reportRecords, nameSearch]);

  // ─────────────────────────────────────────────────────────────────────────────
  // Computed Dataset for "Individual Task Report"
  // ─────────────────────────────────────────────────────────────────────────────
  const filteredIndividualTasks = useMemo(() => {
    return scopedTasks.filter((t) => {
      if (t.isSoftDeleted) return false;

      // Filter by Assignee Name / User
      if (taskFilterUserId !== 'ALL' && t.assigneeId !== taskFilterUserId) {
        return false;
      }

      // Filter by Project
      if (taskFilterProjectId !== 'ALL' && t.projectId !== taskFilterProjectId) {
        return false;
      }

      // Filter by Task Type
      if (taskFilterTypeId !== 'ALL' && t.typeId !== taskFilterTypeId) {
        return false;
      }

      // Filter by Date Duration
      const taskDate = t.startDate || t.createdAt?.split('T')[0] || t.dueDate;
      if (taskFilterFromDate && taskDate && taskDate < taskFilterFromDate) {
        return false;
      }
      if (taskFilterToDate && taskDate && taskDate > taskFilterToDate) {
        return false;
      }

      return true;
    });
  }, [scopedTasks, taskFilterUserId, taskFilterProjectId, taskFilterTypeId, taskFilterFromDate, taskFilterToDate]);

  const accessibleProjects = useMemo(() => {
    return getAccessibleProjects(projects, currentUser, teams);
  }, [projects, currentUser, teams]);

  // ─────────────────────────────────────────────────────────────────────────────
  // Computed Dataset for "Project Report"
  // ─────────────────────────────────────────────────────────────────────────────
  const filteredProjectsReport = useMemo(() => {
    return accessibleProjects
      .map((p) => {
        const projTasks = scopedTasks.filter((t) => t.projectId === p.id && !t.isSoftDeleted);
        const totalLoggedHrs = projTasks.reduce((sum, t) => sum + (Number(t.loggedHours) || 0), 0);

        let teamCountLabel = '1 Team';
        if (p.assignmentType === 'TEAM') {
          const teamObj = teams.find((tm) => tm.id === p.teamId);
          teamCountLabel = teamObj ? `${teamObj.name} (${getTeamMemberUsers(teamObj, users).length} Members)` : '1 Team';
        } else {
          const count = p.assignedUserIds?.length || 1;
          teamCountLabel = `${count} Individual${count > 1 ? 's' : ''}`;
        }

        const pType = projectTypes.find((pt) => pt.id === p.typeId);

        return {
          project: p,
          projectType: pType,
          teamCountLabel,
          totalLoggedHrs: Math.round(totalLoggedHrs * 10) / 10,
          tasksCount: projTasks.length,
          projTasks
        };
      })
      .filter(({ project, projectType }) => {
        if (projFilterSearch.trim().length >= 2) {
          const q = projFilterSearch.toLowerCase();
          const matchName = project.name.toLowerCase().includes(q);
          const matchType = projectType?.name?.toLowerCase().includes(q);
          if (!matchName && !matchType) return false;
        }

        if (projFilterTypeId !== 'ALL' && project.typeId !== projFilterTypeId) {
          return false;
        }

        const pStart = project.startDate || '';
        const pEnd = project.endDate || project.deadline || '';
        if (projFilterFromDate && pStart && pStart < projFilterFromDate && (!pEnd || pEnd < projFilterFromDate)) {
          return false;
        }
        if (projFilterToDate && pStart && pStart > projFilterToDate) {
          return false;
        }

        return true;
      });
  }, [projects, scopedTasks, teams, projectTypes, isSuperAdmin, isTeamLead, primaryTab, myTeams, currentUser.id, currentUser.teamId, projFilterSearch, projFilterTypeId, projFilterFromDate, projFilterToDate]);

  // ─────────────────────────────────────────────────────────────────────────────
  // Computed Dataset for "Leave Report"
  // ─────────────────────────────────────────────────────────────────────────────
  const filteredLeaveReport = useMemo(() => {
    const monthIndex = MONTH_NAMES.indexOf(leaveFilterMonth);
    const monthPrefix = `${leaveFilterYear}-${String(monthIndex + 1).padStart(2, '0')}`;

    return scopedLeaveApplications.filter((l) => {
      if (leaveFilterUserId !== 'ALL' && l.userId !== leaveFilterUserId) return false;
      const coversMonth = (l.startDate && l.startDate.startsWith(monthPrefix)) ||
                          (l.endDate && l.endDate.startsWith(monthPrefix)) ||
                          (l.appliedOn && l.appliedOn.startsWith(monthPrefix));
      return coversMonth;
    });
  }, [scopedLeaveApplications, leaveFilterUserId, leaveFilterMonth, leaveFilterYear]);

  // ─────────────────────────────────────────────────────────────────────────────
  // Computed Dataset for "Late Arrival Report"
  // ─────────────────────────────────────────────────────────────────────────────
  const filteredLateAttendance = useMemo(() => {
    const monthIndex = MONTH_NAMES.indexOf(lateFilterMonth);
    const monthPrefix = `${lateFilterYear}-${String(monthIndex + 1).padStart(2, '0')}`;
    const daily = groupDailyAttendance(
      scopedAttendance.filter((a) => (a.date ? a.date.startsWith(monthPrefix) : true)),
      systemSettings.morningPunchInThreshold
    );
    return daily.filter((a) => a.computedIsLate).sort((a, b) => a.date.localeCompare(b.date));
  }, [scopedAttendance, lateFilterMonth, lateFilterYear, systemSettings.morningPunchInThreshold]);

  // Target User for Active Modal
  const selectedUserTaskRecord = useMemo(() => {
    if (!taskLogUser) return null;
    return reportRecords.find((r) => r.user.id === taskLogUser.id);
  }, [taskLogUser, reportRecords]);

  const selectedUserSalaryRecord = useMemo(() => {
    if (!salaryModalUser) return null;
    return reportRecords.find((r) => r.user.id === salaryModalUser.id);
  }, [salaryModalUser, reportRecords]);

  // Selected User Late Attendance Log (filtered by selected month/year & sorted ascending)
  const selectedUserLateAttendance = useMemo(() => {
    if (!selectedLateUser) return [];
    const monthIndex = MONTH_NAMES.indexOf(lateFilterMonth);
    const monthPrefix = `${lateFilterYear}-${String(monthIndex + 1).padStart(2, '0')}`;
    const daily = groupDailyAttendance(
      attendance.filter((a) => a.userId === selectedLateUser.id && (a.date ? a.date.startsWith(monthPrefix) : true)),
      systemSettings.morningPunchInThreshold
    );
    return daily.filter((a) => a.computedIsLate).sort((a, b) => a.date.localeCompare(b.date));
  }, [selectedLateUser, attendance, lateFilterMonth, lateFilterYear, systemSettings.morningPunchInThreshold]);

  // Selected Task Worklogs for "View Log" in Individual Task Report
  const activeTaskWorklogs = useMemo(() => {
    if (!viewWorklogTask) return [];
    if (viewWorklogTask.worklogs && viewWorklogTask.worklogs.length > 0) {
      return viewWorklogTask.worklogs;
    }
    if (viewWorklogTask.loggedHours > 0) {
      const assignee = users.find((u) => u.id === viewWorklogTask.assigneeId);
      const start = viewWorklogTask.startDate ? `${viewWorklogTask.startDate} 09:30 AM` : `${viewWorklogTask.createdAt?.split('T')[0] || '2026-08-01'} 09:30 AM`;
      const end = viewWorklogTask.startDate ? `${viewWorklogTask.startDate} 05:30 PM` : `${viewWorklogTask.createdAt?.split('T')[0] || '2026-08-01'} 05:30 PM`;
      return [
        {
          id: `synth-${viewWorklogTask.id}`,
          userId: viewWorklogTask.assigneeId,
          userName: assignee?.name || 'Assignee',
          startTime: start,
          endTime: end,
          durationSeconds: Math.round(viewWorklogTask.loggedHours * 3600),
          notes: viewWorklogTask.description || 'Sprint task milestone implementation & execution'
        }
      ];
    }
    return [];
  }, [viewWorklogTask, users]);

  const totalActiveTaskWorklogSeconds = useMemo(() => {
    return activeTaskWorklogs.reduce((acc, wl) => acc + (Number(wl.durationSeconds) || 0), 0);
  }, [activeTaskWorklogs]);

  // Selected Project Tasks for "View Log" in Project Report
  const activeProjectTaskEntries = useMemo(() => {
    if (!viewProjectLogs) return [];
    return tasks.filter((t) => t.projectId === viewProjectLogs.id && !t.isSoftDeleted);
  }, [viewProjectLogs, tasks]);

  const totalActiveProjectTaskHours = useMemo(() => {
    const totalSecs = activeProjectTaskEntries.reduce((acc, t) => acc + getTaskTotalSeconds(t), 0);
    return totalSecs / 3600;
  }, [activeProjectTaskEntries]);

  // ─────────────────────────────────────────────────────────────────────────────
  // Computed Dataset for "3-Month Progress Review"
  // ─────────────────────────────────────────────────────────────────────────────
  const scopedProgressReports = useMemo(() => {
    return progressReports.filter((pr) => {
      if (primaryTab === 'my') {
        return pr.employeeId === currentUser.id;
      }
      return activeTeamMemberIds.includes(pr.employeeId);
    });
  }, [progressReports, primaryTab, currentUser.id, activeTeamMemberIds]);

  const filteredProgressReports = useMemo(() => {
    return scopedProgressReports.filter((pr) => {
      if (prFilterMemberId !== 'ALL' && pr.employeeId !== prFilterMemberId) return false;
      if (prFilterQuarter !== 'ALL' && pr.quarter !== prFilterQuarter) return false;
      if (prFilterYear !== 'ALL' && pr.year !== prFilterYear) return false;
      return true;
    });
  }, [scopedProgressReports, prFilterMemberId, prFilterQuarter, prFilterYear]);

  // Candidate team members for TL / Super Admin to review
  const candidateEmployeesToReview = useMemo(() => {
    if (isSuperAdmin) {
      return users.filter((u) => u.role !== 'SUPER_ADMIN');
    }
    if (isTeamLead) {
      return users.filter((u) => activeTeamMemberIds.includes(u.id) && u.id !== currentUser.id);
    }
    return [];
  }, [users, isSuperAdmin, isTeamLead, activeTeamMemberIds, currentUser.id]);

  const openFillProgressModal = (existing?: ProgressReport) => {
    if (existing) {
      setEditingReportId(existing.id);
      setFormEmployeeId(existing.employeeId);
      setFormQuarter((existing.quarter as 'Q1' | 'Q2' | 'Q3' | 'Q4') || 'Q3');
      setFormYear(existing.year || currentYearStr);
      setFormRatings(existing.ratings || {
        technicalSkills: 4,
        productivity: 4,
        qualityOfWork: 4,
        communication: 4,
        teamwork: 4,
        punctuality: 4
      });
      setFormAchievements(existing.achievements || '');
      setFormAreasOfImprovement(existing.areasOfImprovement || '');
      setFormGoals(existing.goals || '');
      setFormComments(existing.comments || '');
    } else {
      setEditingReportId(null);
      setFormEmployeeId(candidateEmployeesToReview[0]?.id || '');
      setFormQuarter('Q3');
      setFormYear(currentYearStr);
      setFormRatings({
        technicalSkills: 4,
        productivity: 4,
        qualityOfWork: 4,
        communication: 4,
        teamwork: 4,
        punctuality: 4
      });
      setFormAchievements('');
      setFormAreasOfImprovement('');
      setFormGoals('');
      setFormComments('');
    }
    setIsFillReportModalOpen(true);
  };

  const handleSaveProgressReport = (status: 'SUBMITTED' | 'DRAFT') => {
    const emp = users.find((u) => u.id === formEmployeeId);
    if (!emp) return;

    const scores = Object.values(formRatings);
    const avgScore = Math.round((scores.reduce((a, b) => a + b, 0) / (scores.length || 1)) * 100) / 100;
    const quarterNames: Record<string, string> = {
      Q1: 'Jan - Mar',
      Q2: 'Apr - Jun',
      Q3: 'Jul - Sep',
      Q4: 'Oct - Dec'
    };
    const periodLabel = `${formQuarter} ${formYear} (${quarterNames[formQuarter] || 'Quarter'})`;

    if (editingReportId) {
      updateProgressReport(editingReportId, {
        employeeId: emp.id,
        employeeName: emp.name,
        quarter: formQuarter,
        year: formYear,
        period: periodLabel,
        ratings: formRatings,
        overallRating: avgScore,
        achievements: formAchievements,
        areasOfImprovement: formAreasOfImprovement,
        goals: formGoals,
        comments: formComments,
        status: status
      });
    } else {
      addProgressReport({
        employeeId: emp.id,
        employeeName: emp.name,
        reviewerId: currentUser.id,
        reviewerName: currentUser.name,
        reviewerRole: currentUser.role,
        period: periodLabel,
        quarter: formQuarter,
        year: formYear,
        ratings: formRatings,
        overallRating: avgScore,
        achievements: formAchievements,
        areasOfImprovement: formAreasOfImprovement,
        goals: formGoals,
        comments: formComments,
        status: status
      });
    }

    setIsFillReportModalOpen(false);
  };

  const handleSuperAdminReview = (status: 'APPROVED_BY_ADMIN' | 'REJECTED') => {
    if (!reviewingReport) return;
    updateProgressReport(reviewingReport.id, {
      status,
      adminFeedback: adminFeedbackInput,
      reviewedAt: getTodayIsoInTimezone(systemSettings?.timezone)
    });
    setReviewingReport(null);
    setAdminFeedbackInput('');
  };

  return (
    <div className="space-y-6">
      
      {/* Header Banner (Pure Black + Orange Title + <=3 buttons inside right side) */}
      <PageTitleBar
        title={
          <h1 className="text-2xl font-extrabold text-brand-500 tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-brand-500" /> Reports &amp; Analytics
          </h1>
        }
        subtitle={
          isSuperAdmin
            ? 'Super Master Admin enterprise analytical suite with attendance audits, automated salary calculations, individual task evaluations, project reports, and 3-month quarterly progress reviews.'
            : isTeamLead
            ? `Team Leader management portal for ${currentUser.name} (${currentUser.employeeId || 'TL'}) — monitor team attendance, task logs, project progress, late arrivals, and quarterly performance reviews.`
            : `Scoped analytics & productivity reports for ${currentUser.name} (${currentUser.employeeId || 'EMP'}).`
        }
        actionButtonCount={1}
        actions={
          <div className="flex items-center gap-2">
            <InfoTooltip
              title="Analytics & Reports Guide"
              content={`Reports use live PostgreSQL attendance logs, approved leaves, ${systemSettings.morningPunchInThreshold || '09:30 AM'} late thresholds, and ${systemSettings.minDailyWorkingHours || '08:00'} daily working-hour rules from Web Admin Master.`}
            />
            <button
              onClick={() => window.print()}
              className="px-4 py-2 bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 rounded-xl text-xs font-bold border border-zinc-700 hover:border-brand-500 cursor-pointer flex items-center space-x-1.5 shadow-sm transition-all whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Export / Print Report</span>
            </button>
          </div>
        }
      />

      {/* ========================================================================= */}
      {/* TOP LEVEL DUAL-TAB SWITCHER: MY REPORTS vs TEAM REPORTS                   */}
      {/* ========================================================================= */}
      {isSeniorUser && (
        <div className="flex items-center justify-between border-b border-zinc-200">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => setPrimaryTab('my')}
              className={`pb-3 border-b-2 font-bold text-sm cursor-pointer transition-all flex items-center space-x-2 ${
                primaryTab === 'my'
                  ? 'border-brand-500 text-brand-600'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <User className="w-4 h-4" />
              <span>My Reports</span>
            </button>

            <button
              onClick={() => setPrimaryTab('team')}
              className={`pb-3 border-b-2 font-bold text-sm cursor-pointer transition-all flex items-center space-x-2 ${
                primaryTab === 'team'
                  ? 'border-brand-500 text-brand-600'
                  : 'border-transparent text-zinc-500 hover:text-zinc-800'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Team Reports</span>
            </button>
          </div>

          {/* Multi-Team Selector when on Team Tab */}
          {primaryTab === 'team' && (
            <div className="flex items-center space-x-2 pb-2">
              <span className="text-xs font-bold text-zinc-500 flex items-center gap-1">
                <Building className="w-3.5 h-3.5" /> Team:
              </span>
              <select
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
              >
                <option value="ALL">All My Teams ({isTeamLead ? myTeams.length : teams.length})</option>
                {(isTeamLead ? myTeams : teams).map(t => (
                  <option key={t.id} value={t.id}>{t.name} ({t.memberIds.length} members)</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {/* Primary Report Selector Tabs */}
      {isRegularEmployee ? (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {/* Tab 0: Check-In / Out Log Report */}
          <button
            onClick={() => setActiveTab('checkin_log')}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'checkin_log'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <Clock className="w-5 h-5 mb-1.5" />
            <h4 className="text-xs font-extrabold truncate">Check-In / Out Log</h4>
            <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'checkin_log' ? 'text-white/80' : 'text-zinc-400'}`}>
              Day-wise sessions &amp; total hrs
            </p>
          </button>

          {/* Tab 1: Task Report with Logs */}
          <button
            onClick={() => setActiveTab('individual_tasks')}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'individual_tasks'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <UserCheck2 className="w-5 h-5 mb-1.5" />
            <h4 className="text-xs font-extrabold truncate">Task Report with Logs</h4>
            <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'individual_tasks' ? 'text-white/80' : 'text-zinc-400'}`}>
              Assigned &amp; created task logs
            </p>
          </button>

          {/* Tab 2: Project Report */}
          <button
            onClick={() => setActiveTab('projects')}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'projects'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <FolderKanban className="w-5 h-5 mb-1.5" />
            <h4 className="text-xs font-extrabold truncate">Project Report</h4>
            <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'projects' ? 'text-white/80' : 'text-zinc-400'}`}>
              Total task count &amp; total hrs
            </p>
          </button>

          {/* Tab 3: Leave Report */}
          <button
            onClick={() => setActiveTab('leaves')}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'leaves'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <Calendar className="w-5 h-5 mb-1.5" />
            <h4 className="text-xs font-extrabold truncate">Leave Report</h4>
            <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'leaves' ? 'text-white/80' : 'text-zinc-400'}`}>
              Leave &amp; comp-off history
            </p>
          </button>

          {/* Tab 4: Late Arrival Report */}
          <button
            onClick={() => setActiveTab('late')}
            className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'late'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <AlertTriangle className="w-5 h-5 mb-1.5" />
            <h4 className="text-xs font-extrabold truncate">Late Arrival Report</h4>
            <p className={`text-[10px] mt-0.5 truncate ${activeTab === 'late' ? 'text-white/80' : 'text-zinc-400'}`}>
              Late punch-in flags &amp; delays
            </p>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {/* Tab 1: Attendance Report */}
          <button
            onClick={() => setActiveTab('attendance')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'attendance'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <CalendarCheck2 className="w-4 h-4 mb-1" />
            <h4 className="text-[11px] font-extrabold truncate">Attendance</h4>
            <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'attendance' ? 'text-white/80' : 'text-zinc-400'}`}>
              Office &amp; task hrs
            </p>
          </button>

          {/* Tab 1B: Day-Wise Check-In / Out Log */}
          <button
            onClick={() => setActiveTab('checkin_log')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'checkin_log'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <Clock className="w-4 h-4 mb-1" />
            <h4 className="text-[11px] font-extrabold truncate">Check-In / Out Log</h4>
            <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'checkin_log' ? 'text-white/80' : 'text-zinc-400'}`}>
              Day-wise sessions &amp; hrs
            </p>
          </button>

          {/* Tab 2: Salary Report (SUPER ADMIN ONLY) */}
          {isSuperAdmin && (
            <button
              onClick={() => setActiveTab('salary')}
              className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                activeTab === 'salary'
                  ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                  : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
              }`}
            >
              <Receipt className="w-4 h-4 mb-1" />
              <h4 className="text-[11px] font-extrabold truncate">Salary Report</h4>
              <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'salary' ? 'text-white/80' : 'text-zinc-400'}`}>
                Leaves &amp; penalties
              </p>
            </button>
          )}

          {/* Tab 3: 3-Month Progress Review */}
          <button
            onClick={() => setActiveTab('progress_review')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'progress_review'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <Award className="w-4 h-4 mb-1" />
            <h4 className="text-[11px] font-extrabold truncate">3-Mo. Review</h4>
            <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'progress_review' ? 'text-white/80' : 'text-zinc-400'}`}>
              Quarterly progress
            </p>
          </button>

          {/* Tab 4: Individual Task Report */}
          <button
            onClick={() => setActiveTab('individual_tasks')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'individual_tasks'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <UserCheck2 className="w-4 h-4 mb-1" />
            <h4 className="text-[11px] font-extrabold truncate">Individual Task</h4>
            <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'individual_tasks' ? 'text-white/80' : 'text-zinc-400'}`}>
              Member evaluation
            </p>
          </button>

          {/* Tab 5: Project Report */}
          <button
            onClick={() => setActiveTab('projects')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'projects'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <FolderKanban className="w-4 h-4 mb-1" />
            <h4 className="text-[11px] font-extrabold truncate">Project Report</h4>
            <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'projects' ? 'text-white/80' : 'text-zinc-400'}`}>
              Project evaluation
            </p>
          </button>

          {/* Tab 6: Task Hours */}
          <button
            onClick={() => setActiveTab('tasks')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'tasks'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <Clock className="w-4 h-4 mb-1" />
            <h4 className="text-[11px] font-extrabold truncate">Task Hours</h4>
            <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'tasks' ? 'text-white/80' : 'text-zinc-400'}`}>
              Hours variance
            </p>
          </button>

          {/* Tab 7: Leaves */}
          <button
            onClick={() => setActiveTab('leaves')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'leaves'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <Calendar className="w-4 h-4 mb-1" />
            <h4 className="text-[11px] font-extrabold truncate">Leaves</h4>
            <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'leaves' ? 'text-white/80' : 'text-zinc-400'}`}>
              Utilization audit
            </p>
          </button>

          {/* Tab 8: Late Arrival Audit */}
          <button
            onClick={() => setActiveTab('late')}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              activeTab === 'late'
                ? 'bg-brand-500 text-white border-brand-500 shadow-glow-orange font-bold'
                : 'bg-white text-zinc-800 border-zinc-200 hover:border-brand-300'
            }`}
          >
            <AlertTriangle className="w-4 h-4 mb-1" />
            <h4 className="text-[11px] font-extrabold truncate">Late Audit</h4>
            <p className={`text-[9px] mt-0.5 truncate ${activeTab === 'late' ? 'text-white/80' : 'text-zinc-400'}`}>
              Flagged checkins
            </p>
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 0: DAY-WISE CHECK-IN / CHECK-OUT LOG REPORT (ALL ROLES)
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'checkin_log' && (
        <CheckInOutReport
          currentUser={currentUser}
          users={users}
          teams={teams}
          attendance={attendance}
          systemSettings={systemSettings}
          isCheckedIn={isCheckedIn}
          currentSessionSeconds={currentSessionSeconds}
          primaryTab={primaryTab}
          onPrimaryTabChange={setPrimaryTab}
          selectedTeamId={selectedTeamId}
          onSelectedTeamIdChange={setSelectedTeamId}
        />
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 1: ATTENDANCE REPORT
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          {/* Top Duration Summary Banner */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-2xl border border-zinc-200 shadow-sm">
            <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Total Working Days</p>
              <p className="text-xl font-extrabold text-zinc-900 mt-1">{totalWorkingDaysInPeriod} Days</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">For {selectedMonth} {selectedYear}</p>
            </div>

            <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Expected Working Hrs</p>
              <p className="text-xl font-extrabold text-brand-600 font-mono mt-1">{formatHoursDecimal(expectedPeriodHours)}</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">{systemSettings.minDailyWorkingHours || '08:00'} / day min requirement</p>
            </div>

            <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Staff in Scope</p>
              <p className="text-xl font-extrabold text-zinc-900 mt-1">
                {primaryTab === 'my' ? 'My Account' : `${scopedUsers.length} Employees`}
              </p>
              <p className="text-[10px] text-zinc-500 mt-0.5">{primaryTab === 'team' ? 'Team Scope' : currentUser.name}</p>
            </div>

            <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Late Arrival Threshold</p>
              <p className="text-xl font-extrabold text-amber-700 mt-1">{lateLimitThreshold} Times Allowed</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Threshold configured in settings</p>
            </div>
          </div>

          {/* Table Filters Bar */}
          <div className="card-clean p-4">
            <div className="flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search by name, role, employee ID..."
                  value={nameSearch}
                  onChange={(e) => setNameSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-zinc-200 rounded-xl bg-zinc-50 focus:bg-white focus:border-brand-500 font-medium"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-end">
                <div className="flex items-center space-x-1">
                  <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                  >
                    {MONTH_NAMES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>

                  <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                  >
                    {YEARS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center space-x-1">
                  <span className="font-bold text-zinc-500 text-[11px]">Late Flags:</span>
                  <select
                    value={lateFlagFilter}
                    onChange={(e) => setLateFlagFilter(e.target.value as any)}
                    className="px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                  >
                    <option value="ALL">All Staff</option>
                    <option value="YES">Yes (&gt; 3 times flagged)</option>
                    <option value="NO">No (&le; 3 times flagged)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Attendance Table */}
          <div className="card-clean overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3.5">Name &amp; ID</th>
                  <th className="p-3.5 text-center">Total Days Present</th>
                  <th className="p-3.5 text-center">Total Office Hrs</th>
                  <th className="p-3.5 text-center">Total Task Hrs</th>
                  <th className="p-3.5 text-center">Leaves (Count)</th>
                  <th className="p-3.5 text-center">Late Arrival (Count)</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredAttendanceRecords.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-zinc-400 font-medium">
                      No attendance records found matching the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredAttendanceRecords.map((rec) => (
                    <tr key={rec.user.id} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="p-3.5">
                        <div className="flex items-center space-x-2.5">
                          <img
                            src={rec.user.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                            alt={rec.user.name}
                            className="w-8 h-8 rounded-full object-cover border border-zinc-200 flex-shrink-0"
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <p className="font-extrabold text-zinc-900">{rec.user.name}</p>
                              {rec.user.employeeId && (
                                <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[9px] font-mono font-bold">
                                  {rec.user.employeeId}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-zinc-500 font-bold">
                              {rec.user.title || rec.user.role.replace('_', ' ')}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5 text-center">
                        <span className="font-mono font-bold text-zinc-900">
                          {rec.daysPresent} <span className="text-zinc-400 font-normal">/ {totalWorkingDaysInPeriod}d</span>
                        </span>
                      </td>

                      <td className="p-3.5 text-center">
                        <span className="font-mono font-extrabold text-brand-600">
                          {formatHoursDecimal(rec.totalOfficeHrs)}
                        </span>
                      </td>

                      <td className="p-3.5 text-center">
                        <span className="font-mono font-extrabold text-emerald-600">
                          {formatHoursDecimal(rec.totalTaskHrs)}
                        </span>
                      </td>

                      <td className="p-3.5 text-center">
                        <span className={`font-mono font-bold px-2 py-0.5 rounded-md ${
                          rec.totalLeaveDays > 0 ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'text-zinc-600'
                        }`}>
                          {rec.totalLeaveDays} Days
                        </span>
                      </td>

                      <td className="p-3.5 text-center">
                        <button
                          onClick={() => setSelectedLateUser(rec.user)}
                          className={`font-mono font-bold px-2.5 py-1 rounded-lg cursor-pointer transition-all hover:scale-105 ${
                            rec.lateArrivalCount > 3
                              ? 'bg-rose-100 text-rose-800 border border-rose-200 font-extrabold'
                              : rec.lateArrivalCount > 0
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'text-zinc-500 hover:bg-zinc-100'
                          }`}
                          title="Click to view date-wise late arrival details"
                        >
                          {rec.lateArrivalCount} Flags →
                        </button>
                      </td>

                      <td className="p-3.5 text-right">
                        <button
                          onClick={() => setTaskLogUser(rec.user)}
                          className="px-3 py-1.5 bg-zinc-100 hover:bg-brand-50 hover:text-brand-600 text-zinc-700 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1 border border-zinc-200"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View All Task Logs</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 2: SALARY REPORT (SUPER ADMIN ONLY)
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'salary' && isSuperAdmin && (
        <div className="space-y-4">
          <div className="bg-zinc-50 p-4 rounded-2xl border border-zinc-200 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs">
            <div className="flex items-start space-x-3">
              <div className="w-9 h-9 rounded-xl bg-brand-100 text-brand-700 flex items-center justify-center font-bold flex-shrink-0">
                <Receipt className="w-5 h-5" />
              </div>
              <div>
                <p className="font-extrabold text-zinc-900 text-sm">Automated Salary Audit Engine</p>
                <p className="text-zinc-600 mt-0.5">
                  Calculates gross &amp; net payable salaries, unexcused unpaid leave deductions, late arrival half-day penalties (&gt; {lateLimitThreshold} times), and flags work hour deficits (&gt; 5 hrs).
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2 text-[11px] font-bold bg-white px-3 py-1.5 rounded-xl border border-zinc-200 text-zinc-700 flex-shrink-0">
              <span>Duration:</span>
              <span className="text-brand-600">{selectedMonth} {selectedYear}</span>
              <span>•</span>
              <span>Expected:</span>
              <span className="font-mono">{formatHoursDecimal(expectedPeriodHours)}</span>
            </div>
          </div>

          <div className="card-clean p-4">
            <div className="flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search employee name, role, ID..."
                  value={nameSearch}
                  onChange={(e) => setNameSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-zinc-200 rounded-xl bg-zinc-50 focus:bg-white focus:border-brand-500 font-medium"
                />
              </div>

              <div className="flex items-center space-x-2 w-full md:w-auto justify-end">
                <span className="font-bold text-zinc-500 text-[11px]">Pay Period:</span>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                >
                  {MONTH_NAMES.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>

                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                >
                  {YEARS.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="card-clean overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3.5">Name &amp; ID</th>
                  <th className="p-3.5 text-center">Present Days</th>
                  <th className="p-3.5 text-center">Leaves (Count)</th>
                  <th className="p-3.5 text-center">Office Hrs</th>
                  <th className="p-3.5 text-center">Task Hrs</th>
                  <th className="p-3.5 text-center">Late Arrival</th>
                  <th className="p-3.5 text-right">Salary (Gross)</th>
                  <th className="p-3.5 text-right">Deductions</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredSalaryRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-zinc-400 font-medium">
                      No records found for this period.
                    </td>
                  </tr>
                ) : (
                  filteredSalaryRecords.map((rec) => (
                    <tr key={rec.user.id} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="p-3.5">
                        <div className="flex items-center space-x-2.5">
                          <img
                            src={rec.user.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                            alt={rec.user.name}
                            className="w-8 h-8 rounded-full object-cover border border-zinc-200 flex-shrink-0"
                          />
                          <div>
                            <div className="flex items-center space-x-1.5">
                              <p className="font-extrabold text-zinc-900">{rec.user.name}</p>
                              {rec.user.employeeId && (
                                <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[9px] font-mono font-bold">
                                  {rec.user.employeeId}
                                </span>
                              )}
                              {rec.hasRedFlag && (
                                <span
                                  title={`Hours Deficit: User logged ${formatHoursDecimal(rec.totalOfficeHrs)} vs ${formatHoursDecimal(expectedPeriodHours)} expected (Deficit: -${formatHoursDecimal(rec.hoursDeficit)})`}
                                  className="px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-600 text-white flex items-center space-x-0.5 shadow-sm animate-pulse cursor-help"
                                >
                                  <span>🚩 Deficit &gt;5h</span>
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-zinc-500 font-bold">
                              {rec.user.title || rec.user.role.replace('_', ' ')}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5 text-center font-mono font-bold text-zinc-900">
                        {rec.daysPresent} <span className="text-zinc-400 font-normal">/ {totalWorkingDaysInPeriod}d</span>
                      </td>

                      <td className="p-3.5 text-center">
                        <div className="text-[11px] font-mono font-bold text-zinc-800">
                          {rec.totalLeaveDays} Days
                        </div>
                        {rec.unpaidLeaveDays > 0 && (
                          <span className="text-[10px] text-rose-600 font-bold block">
                            ({rec.unpaidLeaveDays}d Unpaid)
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-center font-mono font-extrabold">
                        <span className={rec.hasRedFlag ? 'text-rose-600' : 'text-zinc-800'}>
                          {formatHoursDecimal(rec.totalOfficeHrs)}
                        </span>
                      </td>

                      <td className="p-3.5 text-center font-mono font-extrabold text-emerald-600">
                        {formatHoursDecimal(rec.totalTaskHrs)}
                      </td>

                      <td className="p-3.5 text-center">
                        <button
                          onClick={() => setSelectedLateUser(rec.user)}
                          className={`font-mono font-bold px-2 py-0.5 rounded-md cursor-pointer ${
                            rec.lateArrivalCount > lateLimitThreshold
                              ? 'bg-rose-100 text-rose-800 border border-rose-200'
                              : 'text-zinc-600 hover:bg-zinc-100'
                          }`}
                        >
                          {rec.lateArrivalCount} Flags
                        </button>
                        {rec.extraLateDays > 0 && (
                          <span className="text-[10px] text-rose-600 font-bold block mt-0.5">
                            (-{rec.latePenaltyDays}d penalty)
                          </span>
                        )}
                      </td>

                      <td className="p-3.5 text-right font-mono font-extrabold text-zinc-900">
                        {formatCurrency(rec.grossSalary, systemSettings)}
                      </td>

                      <td className="p-3.5 text-right font-mono font-bold text-rose-600">
                        -{formatCurrency(rec.totalDeductions, systemSettings)}
                      </td>

                      <td className="p-3.5 text-right">
                        <button
                          onClick={() => setSalaryModalUser(rec.user)}
                          className="px-3 py-1.5 bg-brand-50 hover:bg-brand-500 hover:text-white text-brand-700 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1 border border-brand-200 shadow-sm"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>View Calculation</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 3: INDIVIDUAL TASK REPORT
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'individual_tasks' && (
        <div className="space-y-4">
          <div className="bg-brand-50/70 border border-brand-200 p-4 rounded-2xl text-xs text-brand-900 flex items-start space-x-3">
            <UserCheck2 className="w-5 h-5 text-brand-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Team Member Task Performance Evaluation</p>
              <p className="text-zinc-600 mt-0.5">
                Evaluates task execution for selected team members across projects or specific task types, with live timer session auditing and cumulative duration sums.
              </p>
            </div>
          </div>

          <div className="card-clean p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              {primaryTab === 'team' ? (
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Team Member</label>
                  <select
                    value={taskFilterUserId}
                    onChange={(e) => setTaskFilterUserId(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                  >
                    <option value="ALL">All Team Members ({scopedUsers.length})</option>
                    {scopedUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.employeeId ? `[${u.employeeId}]` : ''} — {u.title || u.role.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Account</label>
                  <input
                    type="text"
                    disabled
                    value={`${currentUser.name} ${currentUser.employeeId ? `[${currentUser.employeeId}]` : ''}`}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-100 text-zinc-700 cursor-not-allowed"
                  />
                </div>
              )}

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Duration (From — To)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="date"
                    value={taskFilterFromDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTaskFilterFromDate(val);
                      if (val && taskFilterToDate && taskFilterToDate < val) setTaskFilterToDate(val);
                    }}
                    className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-xl bg-zinc-50 font-medium text-[11px]"
                  />
                  <input
                    type="date"
                    min={taskFilterFromDate || undefined}
                    value={taskFilterToDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTaskFilterToDate(taskFilterFromDate && val && val < taskFilterFromDate ? taskFilterFromDate : val);
                    }}
                    className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-xl bg-zinc-50 font-medium text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Project</label>
                <select
                  value={taskFilterProjectId}
                  onChange={(e) => setTaskFilterProjectId(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                >
                  <option value="ALL">All Projects ({accessibleProjects.length})</option>
                  {accessibleProjects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Task Type</label>
                <select
                  value={taskFilterTypeId}
                  onChange={(e) => setTaskFilterTypeId(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                >
                  <option value="ALL">All Task Types ({taskTypes.length})</option>
                  {taskTypes.map((tt) => (
                    <option key={tt.id} value={tt.id}>{tt.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="card-clean overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3.5">Task Title</th>
                  <th className="p-3.5">Project Name</th>
                  <th className="p-3.5 text-center">Priority</th>
                  <th className="p-3.5">Start &amp; End Date</th>
                  <th className="p-3.5">Last Access Date</th>
                  <th className="p-3.5 text-center">Estimated HRs</th>
                  <th className="p-3.5 text-center">Task HRs</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredIndividualTasks.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-zinc-400 font-medium">
                      No tasks found for the selected member and duration filters.
                    </td>
                  </tr>
                ) : (
                  filteredIndividualTasks.map((t) => {
                    const proj = projects.find((p) => p.id === t.projectId);
                    const tType = taskTypes.find((tt) => tt.id === t.typeId);
                    const assignee = users.find((u) => u.id === t.assigneeId);
                    const creator = users.find((u) => u.id === t.creatorId);
                    const isTlOwnSelfTask = currentUser.role === 'TEAM_LEADER' && t.creatorId === currentUser.id && t.assigneeId === currentUser.id;
                    const lastAccess = t.worklogs && t.worklogs.length > 0 
                      ? t.worklogs[0].startTime?.split(' ')[0] 
                      : (t.createdAt?.split('T')[0] || '2026-08-01');

                    return (
                      <tr
                        key={t.id}
                        className={`transition-colors ${
                          isTlOwnSelfTask
                            ? 'bg-indigo-50/75 hover:bg-indigo-100/70'
                            : 'hover:bg-zinc-50/80'
                        }`}
                      >
                        <td className="p-3.5">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-extrabold text-zinc-900 text-xs">{t.title}</p>
                              {isTlOwnSelfTask && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black uppercase">
                                  Own Task
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span
                                className="px-2 py-0.5 rounded text-[9px] font-bold"
                                style={{
                                  backgroundColor: `${tType?.color || '#3b82f6'}20`,
                                  color: tType?.color || '#1d4ed8'
                                }}
                              >
                                {tType?.name || 'General Task'}
                              </span>
                              {assignee && (
                                <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[10px] text-brand-900 font-bold">
                                  Assignee: {assignee.name}{assignee.employeeId ? ` (${assignee.employeeId})` : ''}
                                </span>
                              )}
                              {creator && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] text-sky-900 font-bold">
                                  Assigned By: {creator.name}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="p-3.5 font-bold text-zinc-700">
                          {proj?.name || 'General Project'}
                        </td>

                        <td className="p-3.5 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                            t.priority === 'URGENT' ? 'bg-rose-100 text-rose-800' :
                            t.priority === 'HIGH' ? 'bg-amber-100 text-amber-800' :
                            t.priority === 'MEDIUM' ? 'bg-blue-100 text-blue-800' : 'bg-zinc-100 text-zinc-700'
                          }`}>
                            {t.priority}
                          </span>
                        </td>

                        <td className="p-3.5 text-zinc-600 font-mono text-[11px]">
                          {formatRange(t.startDate, t.dueDate)}
                        </td>

                        <td className="p-3.5 text-zinc-600 font-mono text-[11px]">
                          {formatDate(lastAccess)}
                        </td>

                        <td className="p-3.5 text-center font-mono font-bold text-zinc-700">
                          {formatHoursDecimal(t.estimatedHours || 0)}
                        </td>

                        <td className="p-3.5 text-center font-mono font-extrabold text-brand-600">
                          {formatDurationFromSeconds(getTaskTotalSeconds(t))}
                        </td>

                        <td className="p-3.5 text-right">
                          <button
                            onClick={() => setViewWorklogTask(t)}
                            className="px-3 py-1.5 bg-brand-50 hover:bg-brand-500 hover:text-white text-brand-700 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1 border border-brand-200 shadow-sm"
                          >
                            <Timer className="w-3.5 h-3.5" />
                            <span>View Log</span>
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
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 4: PROJECT REPORT
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'projects' && (
        <div className="space-y-4">
          <div className="bg-emerald-50/70 border border-emerald-200 p-4 rounded-2xl text-xs text-emerald-900 flex items-start space-x-3">
            <FolderKanban className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Project Progress &amp; Task Effort Evaluation</p>
              <p className="text-zinc-600 mt-0.5">
                Audits project estimated budgets against cumulative task execution time, team assignments, and milestone completion statuses.
              </p>
            </div>
          </div>

          <div className="card-clean p-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 text-xs">
              <div className="relative">
                <label className="font-bold text-zinc-700 block mb-1">Project Name (Search &ge;2 chars)</label>
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Type project name..."
                    value={projFilterSearch}
                    onChange={(e) => setProjFilterSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-zinc-200 rounded-xl bg-zinc-50 focus:bg-white focus:border-brand-500 font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Duration (From — To)</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="date"
                    value={projFilterFromDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProjFilterFromDate(val);
                      if (val && projFilterToDate && projFilterToDate < val) setProjFilterToDate(val);
                    }}
                    className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-xl bg-zinc-50 font-medium text-[11px]"
                  />
                  <input
                    type="date"
                    min={projFilterFromDate || undefined}
                    value={projFilterToDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProjFilterToDate(projFilterFromDate && val && val < projFilterFromDate ? projFilterFromDate : val);
                    }}
                    className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-xl bg-zinc-50 font-medium text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Project Type</label>
                <select
                  value={projFilterTypeId}
                  onChange={(e) => setProjFilterTypeId(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl font-bold bg-zinc-50 focus:border-brand-500"
                >
                  <option value="ALL">All Project Types ({projectTypes.length})</option>
                  {projectTypes.map((pt) => (
                    <option key={pt.id} value={pt.id}>{pt.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="card-clean overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3.5">Project Name</th>
                  <th className="p-3.5">Team</th>
                  <th className="p-3.5">Start &amp; End Date</th>
                  <th className="p-3.5 text-center">Estimated HRs</th>
                  <th className="p-3.5 text-center">Total Tasks</th>
                  <th className="p-3.5 text-center">Total Task HRs</th>
                  <th className="p-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredProjectsReport.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-zinc-400 font-medium">
                      No projects found matching the selected search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredProjectsReport.map(({ project, projectType, teamCountLabel, totalLoggedHrs, tasksCount }) => (
                    <tr key={project.id} className="hover:bg-zinc-50/80 transition-colors">
                      <td className="p-3.5">
                        <div>
                          <p className="font-extrabold text-zinc-900 text-sm">{project.name}</p>
                          <div className="flex items-center space-x-1.5 mt-0.5">
                            <span
                              className="px-2 py-0.5 rounded text-[9px] font-bold"
                              style={{
                                backgroundColor: `${projectType?.color || '#10b981'}20`,
                                color: projectType?.color || '#047857'
                              }}
                            >
                              {projectType?.name || 'Standard Project'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="p-3.5">
                        <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-zinc-100 text-zinc-800 border border-zinc-200 inline-flex items-center space-x-1">
                          <Users className="w-3.5 h-3.5 text-brand-500" />
                          <span>{teamCountLabel}</span>
                        </span>
                      </td>

                      <td className="p-3.5 text-zinc-600 font-mono text-[11px]">
                        {formatRange(project.startDate, project.endDate || project.deadline)}
                      </td>

                      <td className="p-3.5 text-center font-mono font-bold text-zinc-700">
                        {formatHoursDecimal(project.estimatedHours || 0)}
                      </td>

                      <td className="p-3.5 text-center font-mono font-bold text-zinc-900">
                        <span className="px-2.5 py-0.5 rounded-full bg-zinc-100 border border-zinc-200 text-xs">
                          {tasksCount} Task{tasksCount === 1 ? '' : 's'}
                        </span>
                      </td>

                      <td className="p-3.5 text-center font-mono font-extrabold text-brand-600">
                        {formatHoursDecimal(totalLoggedHrs)}
                      </td>

                      <td className="p-3.5 text-right">
                        <button
                          onClick={() => setViewProjectLogs(project)}
                          className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-800 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1 border border-emerald-200 shadow-sm"
                        >
                          <Layers className="w-3.5 h-3.5" />
                          <span>View Log</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 5: TASK HOURS VARIANCE REPORT
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          <div className="card-clean p-5 space-y-4">
            <div className="border-b border-zinc-100 pb-3 flex justify-between items-center">
              <div>
                <h3 className="font-bold text-sm text-zinc-900">Task Logged Hours Variance Report</h3>
                <p className="text-xs text-zinc-500">Showing {scopedTasks.length} task entries in scope</p>
              </div>
              <span className="text-[10px] font-bold bg-zinc-100 px-2.5 py-1 rounded text-zinc-700">
                {primaryTab === 'team' ? 'Team Scope' : 'My Scope'}
              </span>
            </div>

            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-500 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-3">Task Title</th>
                  <th className="p-3">Project</th>
                  <th className="p-3">Assignee</th>
                  <th className="p-3 text-center">Estimated</th>
                  <th className="p-3 text-center">Logged Hours</th>
                  <th className="p-3 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {scopedTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-zinc-400">No task records found in scope.</td>
                  </tr>
                ) : (
                  scopedTasks.map((t) => {
                    const proj = projects.find((p) => p.id === t.projectId);
                    const assignee = users.find((u) => u.id === t.assigneeId);
                    const diff = (t.loggedHours || 0) - (t.estimatedHours || 0);

                    return (
                      <tr key={t.id} className="hover:bg-zinc-50/80">
                        <td className="p-3 font-bold text-zinc-900">{t.title}</td>
                        <td className="p-3 font-semibold text-zinc-700">{proj?.name || 'General Project'}</td>
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-zinc-900">{assignee?.name || 'Unassigned'}</p>
                            {assignee?.employeeId && (
                              <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[9px] font-mono font-bold">
                                {assignee.employeeId}
                              </span>
                            )}
                          </div>
                          {assignee && (
                            <p className="text-[10px] text-zinc-500 font-semibold">{assignee.title || assignee.role.replace('_', ' ')}</p>
                          )}
                        </td>
                        <td className="p-3 text-center font-mono">{formatHoursDecimal(t.estimatedHours || 0)}</td>
                        <td className="p-3 text-center font-mono font-bold text-brand-600">{formatDurationFromSeconds(getTaskTotalSeconds(t))}</td>
                        <td className="p-3 text-right font-mono font-bold">
                          <span className={diff > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                            {diff > 0 ? `+${formatHoursDecimal(diff)} Over` : `${formatHoursDecimal(Math.abs(diff))} Under`}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 6: LEAVE UTILIZATION REPORT
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'leaves' && (
        <div className="space-y-4">
          <div className="card-clean p-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                {primaryTab === 'team' && (
                  <div>
                    <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">Employee</label>
                    <select
                      value={leaveFilterUserId}
                      onChange={(e) => setLeaveFilterUserId(e.target.value)}
                      className="px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                    >
                      <option value="ALL">All Team Members ({scopedUsers.length})</option>
                      {scopedUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} {u.employeeId ? `[${u.employeeId}]` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">Month</label>
                  <select
                    value={leaveFilterMonth}
                    onChange={(e) => setLeaveFilterMonth(e.target.value)}
                    className="px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                  >
                    {MONTH_NAMES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">Year</label>
                  <select
                    value={leaveFilterYear}
                    onChange={(e) => setLeaveFilterYear(e.target.value)}
                    className="px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                  >
                    {YEARS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>

              <span className="text-xs text-zinc-500 font-semibold self-end sm:self-center">
                Found {filteredLeaveReport.length} leave applications
              </span>
            </div>
          </div>

          <div className="card-clean overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-500 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-3">Employee</th>
                  <th className="p-3">Leave Type</th>
                  <th className="p-3 text-center">Duration</th>
                  <th className="p-3">Dates</th>
                  <th className="p-3">Reason &amp; Handover</th>
                  <th className="p-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredLeaveReport.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-zinc-400">No leave applications found for this filter.</td>
                  </tr>
                ) : (
                  filteredLeaveReport.map((l) => {
                    const applicant = users.find((u) => u.id === l.userId);
                    return (
                      <tr key={l.id} className="hover:bg-zinc-50/80">
                        <td className="p-3">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-zinc-900">{l.userName}</p>
                            {applicant?.employeeId && (
                              <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[9px] font-mono font-bold">
                                {applicant.employeeId}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-zinc-500 font-semibold">{applicant?.title || l.userRole.replace('_', ' ')}</p>
                        </td>
                        <td className="p-3 font-semibold text-zinc-700">{l.leaveType} LEAVE</td>
                        <td className="p-3 text-center font-mono font-bold">{l.days} Days</td>
                        <td className="p-3 font-mono text-[11px] text-zinc-600">{formatDate(l.startDate)} ➔ {formatDate(l.endDate)}</td>
                        <td className="p-3 text-zinc-600 max-w-xs truncate">
                          <p className="truncate font-medium">{l.reason}</p>
                          {l.workInAbsence && <p className="text-[10px] text-brand-600 font-bold">Handover: {l.workInAbsence}</p>}
                        </td>
                        <td className="p-3 text-right">
                          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                            l.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : l.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {l.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 7: LATE ARRIVAL AUDIT
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'late' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="card-clean p-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">Month</label>
                  <select
                    value={lateFilterMonth}
                    onChange={(e) => setLateFilterMonth(e.target.value)}
                    className="px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                  >
                    {MONTH_NAMES.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">Year</label>
                  <select
                    value={lateFilterYear}
                    onChange={(e) => setLateFilterYear(e.target.value)}
                    className="px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                  >
                    {YEARS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center space-x-2 text-xs text-zinc-500 font-semibold self-end sm:self-center">
                <span>Threshold: <strong className="text-zinc-800">{systemSettings.morningPunchInThreshold || '09:30 AM'}</strong></span>
                <span>•</span>
                <span>Found <strong className="text-rose-600">{filteredLateAttendance.length}</strong> Late Flag{filteredLateAttendance.length === 1 ? '' : 's'}</span>
              </div>
            </div>
          </div>

          {/* Employee Direct Late Flag Details View */}
          {isRegularEmployee || primaryTab === 'my' ? (
            <div className="card-clean overflow-hidden">
              <div className="p-4 bg-zinc-50/50 border-b border-zinc-100 flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm text-zinc-900">Late Punch-In Records ({lateFilterMonth} {lateFilterYear})</h3>
                  <p className="text-xs text-zinc-500 mt-0.5">Individual late check-in timestamps and penalty status</p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  filteredLateAttendance.length > lateLimitThreshold
                    ? 'bg-rose-100 text-rose-800 border border-rose-200'
                    : filteredLateAttendance.length > 0
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {filteredLateAttendance.length} / {lateLimitThreshold} Allowed Flags
                </span>
              </div>

              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Check-In Time</th>
                    <th className="p-3 text-center">Standard Threshold</th>
                    <th className="p-3 text-center">Check-Out Time</th>
                    <th className="p-3 text-center">Work Hours Logged</th>
                    <th className="p-3 text-right">Flag Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {filteredLateAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-zinc-400">
                        No late arrival flags logged for {lateFilterMonth} {lateFilterYear}. Great punctuality!
                      </td>
                    </tr>
                  ) : (
                    filteredLateAttendance.map((a) => (
                      <tr key={a.id} className="hover:bg-zinc-50/80">
                        <td className="p-3 font-bold text-zinc-900 font-mono">
                          {formatDate(a.date)}
                        </td>
                        <td className="p-3 font-mono font-bold text-rose-600">
                          {a.checkIn || 'Late Arrival'}
                        </td>
                        <td className="p-3 text-center font-mono text-zinc-500">
                          {systemSettings.morningPunchInThreshold || '09:30 AM'}
                        </td>
                        <td className="p-3 text-center font-mono text-zinc-700">
                          {a.checkOut || 'In Progress'}
                        </td>
                        <td className="p-3 text-center font-mono font-extrabold text-zinc-800">
                          {a.workHours ? formatHoursDecimal(a.workHours) : '00:00'}
                        </td>
                        <td className="p-3 text-right">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200 inline-flex items-center space-x-1">
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            <span>Late Arrival Flag</span>
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card-clean p-5 space-y-4">
              <div className="border-b border-zinc-100 pb-3 flex justify-between items-center">
                <div>
                  <h3 className="font-bold text-sm text-zinc-900">Late Arrival Audit &amp; Flag Summary ({lateFilterMonth} {lateFilterYear})</h3>
                  <p className="text-xs text-zinc-500">
                    Punch-in records logged after threshold ({systemSettings.morningPunchInThreshold || '09:30 AM'}). Click on flags to inspect date-wise details.
                  </p>
                </div>
                <span className="text-[10px] font-bold bg-zinc-100 px-2.5 py-1 rounded text-zinc-700">
                  {primaryTab === 'team' ? 'Team Scope' : 'My Scope'}
                </span>
              </div>

              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-500 font-bold uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Role</th>
                    <th className="p-3 text-center">Total Late Flags</th>
                    <th className="p-3 text-center">Threshold Allowed</th>
                    <th className="p-3 text-center">Penalty Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {scopedUsers.map((u) => {
                    const monthIndex = MONTH_NAMES.indexOf(lateFilterMonth);
                    const monthPrefix = `${lateFilterYear}-${String(monthIndex + 1).padStart(2, '0')}`;
                    const lateRecords = groupDailyAttendance(
                      attendance.filter(a => a.userId === u.id && (a.date ? a.date.startsWith(monthPrefix) : true)),
                      systemSettings.morningPunchInThreshold
                    ).filter(a => a.computedIsLate);
                    const lateCount = lateRecords.length;
                    const isPenalty = lateCount > lateLimitThreshold;

                    return (
                      <tr key={u.id} className="hover:bg-zinc-50/80">
                        <td className="p-3">
                          <div className="flex items-center space-x-2">
                            <img src={u.avatar} alt={u.name} className="w-7 h-7 rounded-full object-cover border" />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="font-bold text-zinc-900">{u.name}</p>
                                {u.employeeId && (
                                  <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[9px] font-mono font-bold">
                                    {u.employeeId}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 text-zinc-600 font-semibold">{u.title || u.role.replace('_', ' ')}</td>
                        <td className="p-3 text-center">
                          <button
                            onClick={() => setSelectedLateUser(u)}
                            className={`font-mono font-bold px-2.5 py-1 rounded-lg cursor-pointer transition-all hover:scale-105 ${
                              lateCount > 3
                                ? 'bg-rose-100 text-rose-800 border border-rose-200 font-extrabold'
                                : lateCount > 0
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-zinc-100 text-zinc-500'
                            }`}
                            title="Click to view date-wise punch-in records"
                          >
                            {lateCount} Time{lateCount === 1 ? '' : 's'} →
                          </button>
                        </td>
                        <td className="p-3 text-center font-mono text-zinc-500">{lateLimitThreshold} Times</td>
                        <td className="p-3 text-center">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isPenalty ? 'bg-rose-100 text-rose-700 border border-rose-200' : 'bg-emerald-100 text-emerald-700'
                          }`}>
                            {isPenalty ? `Penalty (${(lateCount - lateLimitThreshold) * 0.5}d LWP)` : 'Compliant'}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            onClick={() => setSelectedLateUser(u)}
                            className="px-3 py-1.5 bg-zinc-100 hover:bg-brand-50 hover:text-brand-600 text-zinc-700 rounded-lg text-xs font-bold transition-all cursor-pointer inline-flex items-center space-x-1 border border-zinc-200"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View Dates</span>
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
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          TAB 8: 3-MONTH PROGRESS REVIEW
      ───────────────────────────────────────────────────────────────────────────── */}
      {activeTab === 'progress_review' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white p-4 rounded-2xl border border-zinc-200 shadow-sm">
            <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Total Reviews</p>
              <p className="text-xl font-extrabold text-zinc-900 mt-1">{scopedProgressReports.length} Reports</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Quarterly reviews recorded</p>
            </div>

            <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Avg Team Rating</p>
              <p className="text-xl font-extrabold text-brand-600 font-mono mt-1 flex items-center gap-1">
                <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
                {scopedProgressReports.length > 0
                  ? (scopedProgressReports.reduce((sum, r) => sum + (r.overallRating || 0), 0) / scopedProgressReports.length).toFixed(2)
                  : 'N/A'}{' '}
                <span className="text-xs text-zinc-400 font-normal">/ 5.0</span>
              </p>
              <p className="text-[10px] text-zinc-500 mt-0.5">6 Core competency average</p>
            </div>

            <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Executive Sign-Off</p>
              <p className="text-xl font-extrabold text-emerald-600 mt-1">
                {scopedProgressReports.filter((r) => r.status === 'APPROVED_BY_ADMIN').length} Approved
              </p>
              <p className="text-[10px] text-zinc-500 mt-0.5">
                {scopedProgressReports.filter((r) => r.status === 'SUBMITTED').length} Pending Executive Review
              </p>
            </div>

            <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Review Cycle</p>
              <p className="text-xl font-extrabold text-purple-700 mt-1">Every 3 Months</p>
              <p className="text-[10px] text-zinc-500 mt-0.5">Quarterly appraisal cycle</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-zinc-200 shadow-sm">
            <div className="flex flex-wrap items-center gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-1">Employee</label>
                <select
                  value={prFilterMemberId}
                  onChange={(e) => setPrFilterMemberId(e.target.value)}
                  className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 focus:outline-none focus:border-brand-500"
                >
                  <option value="ALL">All Team Members ({scopedUsers.length})</option>
                  {scopedUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} {u.employeeId ? `[${u.employeeId}]` : ''} ({u.title || u.role.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-1">Quarter</label>
                <select
                  value={prFilterQuarter}
                  onChange={(e) => setPrFilterQuarter(e.target.value)}
                  className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 focus:outline-none focus:border-brand-500"
                >
                  <option value="ALL">All Quarters</option>
                  <option value="Q1">Q1 (Jan - Mar)</option>
                  <option value="Q2">Q2 (Apr - Jun)</option>
                  <option value="Q3">Q3 (Jul - Sep)</option>
                  <option value="Q4">Q4 (Oct - Dec)</option>
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-zinc-400 uppercase mb-1">Year</label>
                <select
                  value={prFilterYear}
                  onChange={(e) => setPrFilterYear(e.target.value)}
                  className="px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 focus:outline-none focus:border-brand-500"
                >
                  <option value="ALL">All Years</option>
                  {YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(isTeamLead || isSuperAdmin) && (
              <button
                onClick={() => openFillProgressModal()}
                className="px-4 py-2.5 bg-gradient-to-r from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-white font-bold text-xs rounded-xl shadow-glow-orange flex items-center space-x-2 cursor-pointer transition-all self-end sm:self-center"
              >
                <Plus className="w-4 h-4" />
                <span>Fill 3-Month Progress Report</span>
              </button>
            )}
          </div>

          {filteredProgressReports.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-zinc-200 shadow-sm space-y-3">
              <Award className="w-12 h-12 text-zinc-300 mx-auto" />
              <h3 className="text-base font-extrabold text-zinc-800">No 3-Month Progress Reports Found</h3>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                {isTeamLead
                  ? 'You have not filled any quarterly reviews for your team members yet. Click the button above to evaluate a team member.'
                  : 'No quarterly performance evaluation records match the selected criteria.'}
              </p>
              {(isTeamLead || isSuperAdmin) && (
                <button
                  onClick={() => openFillProgressModal()}
                  className="mt-2 px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs rounded-xl shadow-sm cursor-pointer"
                >
                  + Fill First Progress Review
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredProgressReports.map((report) => {
                const emp = users.find((u) => u.id === report.employeeId);
                const ratings = report.ratings || {
                  technicalSkills: 4,
                  productivity: 4,
                  qualityOfWork: 4,
                  communication: 4,
                  teamwork: 4,
                  punctuality: 4
                };

                const competencyList = [
                  { label: 'Technical & Job Skills', score: ratings.technicalSkills },
                  { label: 'Productivity & Output', score: ratings.productivity },
                  { label: 'Quality of Work', score: ratings.qualityOfWork },
                  { label: 'Communication & Collab', score: ratings.communication },
                  { label: 'Teamwork & Reliability', score: ratings.teamwork },
                  { label: 'Punctuality & Discipline', score: ratings.punctuality }
                ];

                return (
                  <div
                    key={report.id}
                    className="p-5 bg-white rounded-3xl border border-zinc-200 shadow-sm hover:border-brand-300 transition-all space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3">
                      <div className="flex items-center space-x-3">
                        <img
                          src={emp?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                          alt={report.employeeName}
                          className="w-12 h-12 rounded-2xl object-cover border-2 border-brand-500"
                        />
                        <div>
                          <div className="flex items-center space-x-2">
                            <h3 className="font-extrabold text-base text-zinc-900">{report.employeeName}</h3>
                            {emp?.employeeId && (
                              <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[9px] font-mono font-bold">
                                {emp.employeeId}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800">
                              {report.period}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                report.status === 'APPROVED_BY_ADMIN'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : report.status === 'SUBMITTED'
                                  ? 'bg-blue-100 text-blue-800'
                                  : report.status === 'REJECTED'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-zinc-100 text-zinc-700'
                              }`}
                            >
                              {report.status === 'APPROVED_BY_ADMIN'
                                ? 'APPROVED BY SUPER ADMIN'
                                : report.status.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-500 mt-0.5">
                            {emp?.title || emp?.role.replace('_', ' ')} • Reviewer: <strong className="text-zinc-700">{report.reviewerName}</strong> ({report.reviewerRole.replace('_', ' ')}) on {formatDate(report.submittedAt)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3 self-end sm:self-center">
                        <div className="p-2.5 bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl border border-amber-200 text-right flex items-center space-x-2">
                          <div>
                            <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider">Overall Score</p>
                            <p className="text-xl font-black font-mono text-amber-600">
                              {Number(report.overallRating).toFixed(2)}
                              <span className="text-xs text-zinc-400 font-normal"> / 5.0</span>
                            </p>
                          </div>
                          <Star className="w-6 h-6 text-amber-500 fill-amber-400" />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 bg-zinc-50/70 p-3 rounded-2xl border border-zinc-100">
                      {competencyList.map((item, idx) => (
                        <div key={idx} className="p-2.5 bg-white rounded-xl border border-zinc-200/80">
                          <p className="text-[9px] font-extrabold text-zinc-400 uppercase truncate">{item.label}</p>
                          <div className="flex items-center justify-between mt-1">
                            <span className="font-mono font-extrabold text-xs text-zinc-800">{item.score} / 5</span>
                            <div className="flex">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3 h-3 ${
                                    s <= Math.round(item.score)
                                      ? 'text-amber-500 fill-amber-500'
                                      : 'text-zinc-200'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-100 space-y-1">
                        <p className="font-extrabold text-emerald-800 text-[11px] flex items-center gap-1.5">
                          <span>🏆</span> Key Achievements &amp; Milestones
                        </p>
                        <p className="text-zinc-700 text-[11px] leading-relaxed">
                          {report.achievements || 'No specific achievements noted.'}
                        </p>
                      </div>

                      <div className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-100 space-y-1">
                        <p className="font-extrabold text-blue-800 text-[11px] flex items-center gap-1.5">
                          <span>💡</span> Areas for Improvement &amp; Development
                        </p>
                        <p className="text-zinc-700 text-[11px] leading-relaxed">
                          {report.areasOfImprovement || 'Standard performance trajectory maintained.'}
                        </p>
                      </div>

                      <div className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-100 space-y-1">
                        <p className="font-extrabold text-purple-800 text-[11px] flex items-center gap-1.5">
                          <span>🎯</span> Next 3 Months Goals &amp; Objectives
                        </p>
                        <p className="text-zinc-700 text-[11px] leading-relaxed">
                          {report.goals || 'Sprint task velocity and module targets.'}
                        </p>
                      </div>

                      <div className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-100 space-y-1">
                        <p className="font-extrabold text-zinc-800 text-[11px] flex items-center gap-1.5">
                          <span>💬</span> Team Leader Comments &amp; Recommendations
                        </p>
                        <p className="text-zinc-700 text-[11px] leading-relaxed">
                          {report.comments || 'Recommended for continued role advancement.'}
                        </p>
                      </div>
                    </div>

                    {report.adminFeedback && (
                      <div className="p-3.5 bg-zinc-800 text-white rounded-2xl border border-zinc-700 flex items-start space-x-2.5">
                        <Award className="w-5 h-5 text-brand-400 flex-shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="font-extrabold text-xs text-brand-400">
                            Super Admin Executive Sign-Off &amp; Feedback
                          </p>
                          <p className="text-[11px] text-zinc-300 leading-relaxed">{report.adminFeedback}</p>
                          {report.reviewedAt && (
                            <p className="text-[10px] text-zinc-500 font-mono">Reviewed on: {formatDate(report.reviewedAt)}</p>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-100 text-xs">
                      <button
                        onClick={() => setViewingProgressReport(report)}
                        className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-[11px] cursor-pointer flex items-center space-x-1"
                      >
                        <Eye className="w-3.5 h-3.5 text-zinc-500" />
                        <span>View Evaluation Sheet</span>
                      </button>

                      <div className="flex items-center space-x-2">
                        {(isSuperAdmin || (isTeamLead && report.reviewerId === currentUser.id)) && report.status !== 'APPROVED_BY_ADMIN' && (
                          <button
                            onClick={() => openFillProgressModal(report)}
                            className="px-3 py-1.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 font-bold rounded-xl text-[11px] cursor-pointer flex items-center space-x-1"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-zinc-500" />
                            <span>Edit Review</span>
                          </button>
                        )}

                        {isSuperAdmin && report.status !== 'APPROVED_BY_ADMIN' && (
                          <button
                            onClick={() => {
                              setReviewingReport(report);
                              setAdminFeedbackInput(report.adminFeedback || '');
                            }}
                            className="px-3.5 py-1.5 bg-obsidian-950 hover:bg-black text-white font-bold rounded-xl text-[11px] shadow-sm flex items-center space-x-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Review &amp; Sign Off</span>
                          </button>
                        )}

                        {isSuperAdmin && (
                          <button
                            onClick={() => {
                              if (confirm(`Delete progress report for ${report.employeeName} (${report.period})?`)) {
                                deleteProgressReport(report.id);
                              }
                            }}
                            className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl cursor-pointer transition-colors"
                            title="Delete Progress Report"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          MODAL 1: VIEW ALL TASK LOGS (ATTENDANCE REPORT)
      ───────────────────────────────────────────────────────────────────────────── */}
      {taskLogUser && selectedUserTaskRecord && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-4">
              <div className="flex items-center space-x-3">
                <img
                  src={taskLogUser.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                  alt={taskLogUser.name}
                  className="w-11 h-11 rounded-full object-cover border-2 border-brand-500"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-extrabold text-base text-zinc-900">{taskLogUser.name} — Task Logs &amp; Work Breakdown</h3>
                    {taskLogUser.employeeId && (
                      <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[10px] font-mono font-bold">
                        {taskLogUser.employeeId}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500">{taskLogUser.title || taskLogUser.role.replace('_', ' ')} • {selectedMonth} {selectedYear}</p>
                </div>
              </div>
              <button
                onClick={() => setTaskLogUser(null)}
                className="p-2 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200">
                <p className="text-zinc-400 font-bold uppercase text-[10px]">Total Assigned Tasks</p>
                <p className="text-lg font-extrabold text-zinc-900 mt-0.5">{selectedUserTaskRecord.userTasks.length} Tasks</p>
              </div>
              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200">
                <p className="text-zinc-400 font-bold uppercase text-[10px]">Logged Task Hours</p>
                <p className="text-lg font-extrabold text-emerald-600 font-mono mt-0.5">{formatHoursDecimal(selectedUserTaskRecord.totalTaskHrs)}</p>
              </div>
              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200">
                <p className="text-zinc-400 font-bold uppercase text-[10px]">Total Office Hours</p>
                <p className="text-lg font-extrabold text-brand-600 font-mono mt-0.5">{formatHoursDecimal(selectedUserTaskRecord.totalOfficeHrs)}</p>
              </div>
            </div>

            <div className="space-y-3">
              <h4 className="font-extrabold text-xs text-zinc-800 uppercase tracking-wider">Detailed Task Log Items:</h4>
              {selectedUserTaskRecord.userTasks.length === 0 ? (
                <div className="p-6 text-center text-zinc-400 border border-zinc-200 rounded-2xl">
                  No task logs recorded for this employee.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {selectedUserTaskRecord.userTasks.map((t) => {
                    const proj = projects.find((p) => p.id === t.projectId);
                    const assignee = users.find((u) => u.id === t.assigneeId);
                    const creator = users.find((u) => u.id === t.creatorId);
                    const isTlOwnSelfTask = currentUser?.role === 'TEAM_LEADER' && t.creatorId === currentUser.id && t.assigneeId === currentUser.id;
                    return (
                      <div
                        key={t.id}
                        className={`p-3.5 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                          isTlOwnSelfTask
                            ? 'border-indigo-300 bg-indigo-50/80 hover:border-indigo-400'
                            : 'border-zinc-200 bg-zinc-50/60 hover:border-brand-300'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                            <span className="font-extrabold text-zinc-900 text-sm">{t.title}</span>
                            {isTlOwnSelfTask && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-indigo-600 text-white">
                                Own Task
                              </span>
                            )}
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              t.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' : 'bg-brand-100 text-brand-800'
                            }`}>
                              {t.status}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-200 text-zinc-700">
                              {t.priority}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-zinc-500 text-[11px]">{proj?.name || 'General Project'} • Due: {formatDate(t.dueDate)}</p>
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
                        </div>

                        <div className="text-right font-mono">
                          <p className="font-extrabold text-brand-600 text-sm">{formatSecondsToHHMM(getTaskTotalSeconds(t))} logged</p>
                          <p className="text-[10px] text-zinc-400">Est: {formatHoursDecimal(t.estimatedHours)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-zinc-100">
              <button
                onClick={() => setTaskLogUser(null)}
                className="px-5 py-2 bg-zinc-900 text-white font-bold rounded-xl text-xs hover:bg-black transition-all cursor-pointer"
              >
                Close Task Logs
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          MODAL 2: VIEW SALARY CALCULATION BREAKDOWN
      ───────────────────────────────────────────────────────────────────────────── */}
      {salaryModalUser && selectedUserSalaryRecord && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-3">
                <img
                  src={salaryModalUser.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'}
                  alt={salaryModalUser.name}
                  className="w-11 h-11 rounded-full object-cover border-2 border-brand-500"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-extrabold text-base text-zinc-900">{salaryModalUser.name} — Salary Calculation</h3>
                    {salaryModalUser.employeeId && (
                      <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[10px] font-mono font-bold">
                        {salaryModalUser.employeeId}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500">{salaryModalUser.title || salaryModalUser.role.replace('_', ' ')} • {selectedMonth} {selectedYear}</p>
                </div>
              </div>
              <button
                onClick={() => setSalaryModalUser(null)}
                className="p-2 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3 text-xs">
              <h4 className="font-extrabold text-zinc-800 uppercase tracking-wider text-[11px]">1. Attendance &amp; Working Hours Audit</h4>
              
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-2.5 bg-white rounded-xl border border-zinc-200">
                  <p className="text-zinc-400 font-bold text-[10px]">Working Days</p>
                  <p className="font-mono font-extrabold text-zinc-900">{selectedUserSalaryRecord.daysPresent} / {totalWorkingDaysInPeriod} Days</p>
                </div>
                <div className="p-2.5 bg-white rounded-xl border border-zinc-200">
                  <p className="text-zinc-400 font-bold text-[10px]">Actual vs Expected Hrs</p>
                  <p className="font-mono font-extrabold text-zinc-900">{formatHoursDecimal(selectedUserSalaryRecord.totalOfficeHrs)} / {formatHoursDecimal(expectedPeriodHours)}</p>
                </div>
                <div className="p-2.5 bg-white rounded-xl border border-zinc-200">
                  <p className="text-zinc-400 font-bold text-[10px]">Per-Day Salary Rate</p>
                  <p className="font-mono font-extrabold text-brand-600">{formatCurrency(selectedUserSalaryRecord.perDayRate, systemSettings)}/day</p>
                </div>
              </div>

              {selectedUserSalaryRecord.hasRedFlag ? (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-xs flex items-start space-x-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold text-rose-800">Red Flag Assigned (Working Hours Deficit &gt; 5h)</p>
                    <p className="text-[11px] text-rose-700 mt-0.5">
                      Employee logged <strong className="font-mono">{formatHoursDecimal(selectedUserSalaryRecord.totalOfficeHrs)}</strong> vs monthly required <strong className="font-mono">{formatHoursDecimal(expectedPeriodHours)}</strong> (Deficit: <strong className="font-mono">-{formatHoursDecimal(selectedUserSalaryRecord.hoursDeficit)}</strong>).
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>Working hours compliance verified (No deficit penalty flag).</span>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3 text-xs">
              <h4 className="font-extrabold text-zinc-800 uppercase tracking-wider text-[11px]">2. Leaves &amp; Late Arrival Deductions</h4>
              
              <div className="space-y-2 divide-y divide-zinc-200/60">
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <p className="font-bold text-zinc-800">Leave without Pay (Unpaid LWP):</p>
                    <p className="text-[10px] text-zinc-400">{selectedUserSalaryRecord.unpaidLeaveDays} days × {formatCurrency(selectedUserSalaryRecord.perDayRate, systemSettings)}</p>
                  </div>
                  <span className="font-mono font-bold text-rose-600">
                    -{formatCurrency(selectedUserSalaryRecord.unpaidLeaveDeduction, systemSettings)}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div>
                    <p className="font-bold text-zinc-800">Paid Leaves &amp; Comp-Off Taken:</p>
                    <p className="text-[10px] text-zinc-400">{selectedUserSalaryRecord.paidLeaveDays} Paid Days + {selectedUserSalaryRecord.compOffDays} Comp-Off (Exempt from deduction)</p>
                  </div>
                  <span className="font-mono font-bold text-emerald-600">
                    {formatCurrency(0, systemSettings)} (No deduction)
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div>
                    <p className="font-bold text-zinc-800">Late Arrival Penalty (&gt; {lateLimitThreshold} times threshold):</p>
                    <p className="text-[10px] text-zinc-400">
                      {selectedUserSalaryRecord.lateArrivalCount} late check-ins → {selectedUserSalaryRecord.extraLateDays} days above limit = {selectedUserSalaryRecord.latePenaltyDays} half-days LWP (no leave balance adjustment)
                    </p>
                  </div>
                  <span className="font-mono font-bold text-rose-600">
                    -{formatCurrency(selectedUserSalaryRecord.latePenaltyDeduction, systemSettings)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200 space-y-3 text-xs">
              <h4 className="font-extrabold text-zinc-800 uppercase tracking-wider text-[11px]">3. Payslip Configuration Allowances &amp; Statutory Deductions</h4>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 p-3 bg-white rounded-xl border border-zinc-200">
                  <p className="font-bold text-emerald-800 uppercase text-[10px] border-b border-zinc-100 pb-1">Earnings Included</p>
                  <div className="flex justify-between text-[11px]"><span className="text-zinc-600">Basic Salary:</span><span className="font-mono font-bold">{formatCurrency(selectedUserSalaryRecord.basicSalary, systemSettings)}</span></div>
                  {selectedUserSalaryRecord.hra > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">HRA Allowance:</span><span className="font-mono font-bold">{formatCurrency(selectedUserSalaryRecord.hra, systemSettings)}</span></div>}
                  {selectedUserSalaryRecord.special > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">Special Allowance:</span><span className="font-mono font-bold">{formatCurrency(selectedUserSalaryRecord.special, systemSettings)}</span></div>}
                  {selectedUserSalaryRecord.da > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">DA Allowance:</span><span className="font-mono font-bold">{formatCurrency(selectedUserSalaryRecord.da, systemSettings)}</span></div>}
                  {selectedUserSalaryRecord.ta > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">TA Allowance:</span><span className="font-mono font-bold">{formatCurrency(selectedUserSalaryRecord.ta, systemSettings)}</span></div>}
                  {selectedUserSalaryRecord.food > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">Food Allowance:</span><span className="font-mono font-bold">{formatCurrency(selectedUserSalaryRecord.food, systemSettings)}</span></div>}
                  <div className="flex justify-between pt-1 border-t border-zinc-100 font-bold text-emerald-700"><span>Gross Salary:</span><span className="font-mono">{formatCurrency(selectedUserSalaryRecord.grossSalary, systemSettings)}</span></div>
                </div>

                <div className="space-y-1.5 p-3 bg-white rounded-xl border border-zinc-200">
                  <p className="font-bold text-rose-800 uppercase text-[10px] border-b border-zinc-100 pb-1">Statutory Deductions</p>
                  {selectedUserSalaryRecord.pfDeduction > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">Provident Fund (PF):</span><span className="font-mono font-bold text-rose-600">-{formatCurrency(selectedUserSalaryRecord.pfDeduction, systemSettings)}</span></div>}
                  {selectedUserSalaryRecord.taxDeduction > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">Income Tax (TDS):</span><span className="font-mono font-bold text-rose-600">-{formatCurrency(selectedUserSalaryRecord.taxDeduction, systemSettings)}</span></div>}
                  {selectedUserSalaryRecord.profTaxDeduction > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">Professional Tax:</span><span className="font-mono font-bold text-rose-600">-{formatCurrency(selectedUserSalaryRecord.profTaxDeduction, systemSettings)}</span></div>}
                  {selectedUserSalaryRecord.unpaidLeaveDeduction > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">Unpaid Leave:</span><span className="font-mono font-bold text-rose-600">-{formatCurrency(selectedUserSalaryRecord.unpaidLeaveDeduction, systemSettings)}</span></div>}
                  {selectedUserSalaryRecord.latePenaltyDeduction > 0 && <div className="flex justify-between text-[11px]"><span className="text-zinc-600">Late Penalty:</span><span className="font-mono font-bold text-rose-600">-{formatCurrency(selectedUserSalaryRecord.latePenaltyDeduction, systemSettings)}</span></div>}
                  <div className="flex justify-between pt-1 border-t border-zinc-100 font-bold text-rose-700"><span>Total Deductions:</span><span className="font-mono">-{formatCurrency(selectedUserSalaryRecord.totalDeductions, systemSettings)}</span></div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-zinc-900 text-white flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Net Calculated Payable Salary</p>
                <p className="text-2xl font-extrabold font-mono text-emerald-400 mt-0.5">
                  {formatCurrency(selectedUserSalaryRecord.netPayable, systemSettings)}
                </p>
              </div>
              <button
                onClick={() => setSalaryModalUser(null)}
                className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs transition-all cursor-pointer shadow-glow-orange"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          MODAL 3: VIEW WORKLOG DETAILS (INDIVIDUAL TASK REPORT)
      ───────────────────────────────────────────────────────────────────────────── */}
      {viewWorklogTask && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <div className="flex items-center space-x-2">
                  <h3 className="font-extrabold text-base text-zinc-900">{viewWorklogTask.title}</h3>
                  {(() => {
                    const tt = taskTypes.find((t) => t.id === viewWorklogTask.typeId);
                    return (
                      <span
                        className="px-2 py-0.5 rounded text-[10px] font-bold"
                        style={{
                          backgroundColor: `${tt?.color || '#3b82f6'}20`,
                          color: tt?.color || '#1d4ed8'
                        }}
                      >
                        {tt?.name || 'Task Type'}
                      </span>
                    );
                  })()}
                </div>
                <p className="text-xs text-zinc-500 mt-0.5 font-medium">
                  Project: <strong className="text-zinc-800">{projects.find((p) => p.id === viewWorklogTask.projectId)?.name || 'General'}</strong> • Assigned to: <strong className="text-zinc-800">{users.find((u) => u.id === viewWorklogTask.assigneeId)?.name || 'Team Member'}</strong>
                </p>
              </div>
              <button
                onClick={() => setViewWorklogTask(null)}
                className="p-2 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border border-zinc-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="p-3.5">Start Timer</th>
                    <th className="p-3.5">Stop Timer</th>
                    <th className="p-3.5 text-center">Total Time</th>
                    <th className="p-3.5">Stop Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {activeTaskWorklogs.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-zinc-400 font-medium">
                        No individual live worklog sessions recorded for this task.
                      </td>
                    </tr>
                  ) : (
                    activeTaskWorklogs.map((wl, idx) => (
                      <tr key={wl.id || idx} className="hover:bg-zinc-50/80 transition-colors">
                        <td className="p-3.5 font-mono text-zinc-800 font-bold">
                          {wl.startTime ? formatDate(wl.startTime) + ' ' + wl.startTime.split(' ')[1] : 'N/A'}
                        </td>
                        <td className="p-3.5 font-mono text-zinc-800 font-bold">
                          {wl.endTime ? formatDate(wl.endTime) + ' ' + wl.endTime.split(' ')[1] : (
                            <span className="text-emerald-600 font-extrabold flex items-center gap-1">
                              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                              In Progress
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-center font-mono font-extrabold text-brand-600">
                          {formatDurationFromSeconds(wl.durationSeconds)}
                        </td>
                        <td className="p-3.5 text-zinc-600 max-w-xs truncate">
                          {wl.notes || 'Worklog session completed'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {activeTaskWorklogs.length > 0 && (
                  <tfoot className="bg-zinc-50 border-t-2 border-zinc-200 font-bold">
                    <tr>
                      <td colSpan={2} className="p-3.5 text-zinc-800 uppercase tracking-wider text-xs">
                        Total Sum of Recorded Worklogs:
                      </td>
                      <td className="p-3.5 text-center font-mono font-extrabold text-brand-600 text-sm">
                        {formatDurationFromSeconds(totalActiveTaskWorklogSeconds)}
                      </td>
                      <td className="p-3.5 text-right text-zinc-500 font-medium">
                        {activeTaskWorklogs.length} session{activeTaskWorklogs.length > 1 ? 's' : ''}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <div className="flex justify-end pt-2 border-t border-zinc-100">
              <button
                onClick={() => setViewWorklogTask(null)}
                className="px-5 py-2 bg-zinc-900 text-white font-bold rounded-xl text-xs hover:bg-black transition-all cursor-pointer"
              >
                Close Worklogs
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          MODAL 4: VIEW PROJECT TASKS LOG (PROJECT REPORT)
      ───────────────────────────────────────────────────────────────────────────── */}
      {viewProjectLogs && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-zinc-900">{viewProjectLogs.name} — Project Task Evaluation</h3>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Project Duration: <strong className="text-zinc-800">{formatRange(viewProjectLogs.startDate, viewProjectLogs.endDate || viewProjectLogs.deadline)}</strong> • Estimated Budget: <strong className="text-brand-600 font-mono">{formatHoursDecimal(viewProjectLogs.estimatedHours || 0)}</strong>
                </p>
              </div>
              <button
                onClick={() => setViewProjectLogs(null)}
                className="p-2 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border border-zinc-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="p-3.5">Task Title</th>
                    <th className="p-3.5">Task Type</th>
                    <th className="p-3.5">Start &amp; End Date</th>
                    <th className="p-3.5 text-center">Total Task Time</th>
                    <th className="p-3.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {activeProjectTaskEntries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-zinc-400 font-medium">
                        No tasks created or assigned for this project yet.
                      </td>
                    </tr>
                  ) : (
                    activeProjectTaskEntries.map((t) => {
                      const tt = taskTypes.find((type) => type.id === t.typeId);
                      const assignee = users.find((u) => u.id === t.assigneeId);
                      const creator = users.find((u) => u.id === t.creatorId);
                      const isTlOwnSelfTask = currentUser?.role === 'TEAM_LEADER' && t.creatorId === currentUser.id && t.assigneeId === currentUser.id;

                      return (
                        <tr
                          key={t.id}
                          className={`transition-colors ${
                            isTlOwnSelfTask
                              ? 'bg-indigo-50/75 hover:bg-indigo-100/70'
                              : 'hover:bg-zinc-50/80'
                          }`}
                        >
                          <td className="p-3.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-extrabold text-zinc-900">{t.title}</p>
                              {isTlOwnSelfTask && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black uppercase">
                                  Own Task
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {assignee && (
                                <span className="px-1.5 py-0.5 rounded bg-orange-50 border border-orange-200 text-[10px] text-brand-900 font-bold">
                                  Assignee: {assignee.name}{assignee.employeeId ? ` (${assignee.employeeId})` : ''}
                                </span>
                              )}
                              {creator && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 text-[10px] text-sky-900 font-bold">
                                  Assigned By: {creator.name}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-bold"
                              style={{
                                backgroundColor: `${tt?.color || '#3b82f6'}20`,
                                color: tt?.color || '#1d4ed8'
                              }}
                            >
                              {tt?.name || 'Task'}
                            </span>
                          </td>
                          <td className="p-3.5 text-zinc-600 font-mono text-[11px]">
                            {formatRange(t.startDate, t.dueDate)}
                          </td>
                          <td className="p-3.5 text-center font-mono font-extrabold text-brand-600">
                            {formatDurationFromSeconds(getTaskTotalSeconds(t))}
                          </td>
                          <td className="p-3.5 text-right">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              t.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
                              t.status === 'IN_PROGRESS' ? 'bg-brand-100 text-brand-800' :
                              t.status === 'IN_REVIEW' ? 'bg-purple-100 text-purple-800' : 'bg-zinc-100 text-zinc-700'
                            }`}>
                              {t.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {activeProjectTaskEntries.length > 0 && (
                  <tfoot className="bg-zinc-50 border-t-2 border-zinc-200 font-bold">
                    <tr>
                      <td colSpan={3} className="p-3.5 text-zinc-800 uppercase tracking-wider text-xs">
                        Total Project Task Time Sum:
                      </td>
                      <td className="p-3.5 text-center font-mono font-extrabold text-brand-600 text-sm">
                        {formatHoursDecimal(totalActiveProjectTaskHours)}
                      </td>
                      <td className="p-3.5 text-right text-zinc-500 font-medium">
                        {activeProjectTaskEntries.length} task{activeProjectTaskEntries.length > 1 ? 's' : ''}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            <div className="flex justify-end pt-2 border-t border-zinc-100">
              <button
                onClick={() => setViewProjectLogs(null)}
                className="px-5 py-2 bg-zinc-900 text-white font-bold rounded-xl text-xs hover:bg-black transition-all cursor-pointer"
              >
                Close Project Logs
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          MODAL 5: LATE ARRIVAL DRILLDOWN DETAILS MODAL
      ───────────────────────────────────────────────────────────────────────────── */}
      {selectedLateUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-3">
                <img
                  src={selectedLateUser.avatar}
                  alt={selectedLateUser.name}
                  className="w-10 h-10 rounded-full object-cover border-2 border-rose-500"
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-extrabold text-base text-zinc-900">{selectedLateUser.name} — Late Arrival Audit</h3>
                    {selectedLateUser.employeeId && (
                      <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[10px] font-mono font-bold">
                        {selectedLateUser.employeeId}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500">
                    Threshold: <strong>{systemSettings.morningPunchInThreshold || '09:30 AM'}</strong> • Total Flags: <strong className="text-rose-600">{selectedUserLateAttendance.length} times</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLateUser(null)}
                className="p-2 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border border-zinc-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3 font-mono">Actual Check-In</th>
                    <th className="p-3 font-mono">Threshold</th>
                    <th className="p-3">Work Hours Logged</th>
                    <th className="p-3 text-right">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {selectedUserLateAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-zinc-400 font-medium">
                        No late check-in records logged for this employee.
                      </td>
                    </tr>
                  ) : (
                    selectedUserLateAttendance.map((a) => (
                      <tr key={a.id} className="hover:bg-zinc-50/80">
                        <td className="p-3 font-bold text-zinc-900">{formatDate(a.date)}</td>
                        <td className="p-3 font-mono font-extrabold text-rose-600">{a.checkIn}</td>
                        <td className="p-3 font-mono text-zinc-500">{systemSettings.morningPunchInThreshold || '09:30 AM'}</td>
                        <td className="p-3 font-mono font-bold text-zinc-800">{formatHoursDecimal(a.workHours || 0)}</td>
                        <td className="p-3 text-right text-zinc-500 italic">{a.notes || 'Punch-in delay'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2 border-t border-zinc-100">
              <button
                onClick={() => setSelectedLateUser(null)}
                className="px-5 py-2 bg-zinc-900 text-white font-bold rounded-xl text-xs hover:bg-black transition-all cursor-pointer"
              >
                Close Audit Log
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          MODAL 6: FILL 3-MONTH PROGRESS REPORT (TL / SUPER ADMIN)
      ───────────────────────────────────────────────────────────────────────────── */}
      {isFillReportModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-brand-50 rounded-xl text-brand-600">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-zinc-900">
                    {editingReportId ? 'Edit 3-Month Progress Review' : 'Fill 3-Month Team Member Progress Report'}
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Quarterly appraisal &amp; core competency evaluation for team members.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsFillReportModalOpen(false)}
                className="p-2 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-50 p-3.5 rounded-2xl border border-zinc-200">
                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                    Team Member to Evaluate <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formEmployeeId}
                    onChange={(e) => setFormEmployeeId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 focus:outline-none focus:border-brand-500"
                  >
                    {candidateEmployeesToReview.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.employeeId ? `[${u.employeeId}]` : ''} ({u.title || u.role.replace('_', ' ')})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                    Quarter <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formQuarter}
                    onChange={(e) => setFormQuarter(e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4')}
                    className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 focus:outline-none focus:border-brand-500"
                  >
                    <option value="Q1">Q1 (Jan - Mar)</option>
                    <option value="Q2">Q2 (Apr - Jun)</option>
                    <option value="Q3">Q3 (Jul - Sep)</option>
                    <option value="Q4">Q4 (Oct - Dec)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                    Year <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 focus:outline-none focus:border-brand-500"
                  >
                    {YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3 bg-white p-4 rounded-2xl border border-zinc-200">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
                  <h4 className="font-extrabold text-zinc-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-brand-500" />
                    Core Competencies Evaluation (1 to 5 Stars)
                  </h4>
                  <div className="flex items-center space-x-1.5 font-mono text-xs font-bold text-brand-600 bg-brand-50 px-2.5 py-1 rounded-lg">
                    <span>Average:</span>
                    <span className="text-sm">
                      {(
                        Object.values(formRatings).reduce((a, b) => a + b, 0) /
                        (Object.values(formRatings).length || 1)
                      ).toFixed(2)}
                      /5.0
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {[
                    { key: 'technicalSkills', label: '1. Technical & Job Skills', desc: 'Domain mastery, code quality, technical execution' },
                    { key: 'productivity', label: '2. Productivity & Output', desc: 'Task completion rate, velocity, milestone adherence' },
                    { key: 'qualityOfWork', label: '3. Quality & Accuracy of Work', desc: 'Thoroughness, zero rework, attention to detail' },
                    { key: 'communication', label: '4. Communication & Collab', desc: 'Clear standups, proactive updates, cross-functional' },
                    { key: 'teamwork', label: '5. Teamwork & Reliability', desc: 'Supporting peers, dependability under deadline pressure' },
                    { key: 'punctuality', label: '6. Punctuality & Discipline', desc: 'Daily punch-in compliance, work hours adherence' }
                  ].map((comp) => {
                    const currentVal = formRatings[comp.key as keyof ProgressReportRatings] || 4;
                    return (
                      <div key={comp.key} className="p-3 bg-zinc-50 rounded-xl border border-zinc-200/80 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-zinc-800 text-[11px]">{comp.label}</span>
                          <span className="font-mono font-extrabold text-brand-600 text-xs">{currentVal} / 5</span>
                        </div>
                        <p className="text-[10px] text-zinc-400">{comp.desc}</p>
                        
                        <div className="flex items-center space-x-1 pt-1">
                          {[1, 2, 3, 4, 5].map((num) => (
                            <button
                              key={num}
                              type="button"
                              onClick={() =>
                                setFormRatings((prev) => ({
                                  ...prev,
                                  [comp.key]: num
                                }))
                              }
                              className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                num <= currentVal
                                  ? 'bg-amber-50 border-amber-300 text-amber-500'
                                  : 'bg-white border-zinc-200 text-zinc-300 hover:border-zinc-300'
                              }`}
                            >
                              <Star className={`w-4 h-4 ${num <= currentVal ? 'fill-amber-400' : ''}`} />
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-extrabold text-emerald-800 uppercase mb-1 flex items-center gap-1">
                    <span>🏆</span> Key Achievements &amp; Milestones Delivered
                  </label>
                  <textarea
                    rows={3}
                    value={formAchievements}
                    onChange={(e) => setFormAchievements(e.target.value)}
                    placeholder="List key features delivered, tickets closed, sprint accomplishments, or performance highlights..."
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-800 focus:outline-none focus:border-brand-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-blue-800 uppercase mb-1 flex items-center gap-1">
                    <span>💡</span> Areas for Improvement &amp; Development
                  </label>
                  <textarea
                    rows={3}
                    value={formAreasOfImprovement}
                    onChange={(e) => setFormAreasOfImprovement(e.target.value)}
                    placeholder="Identify technical skills to strengthen, communication enhancements, or process improvements..."
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-800 focus:outline-none focus:border-brand-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-purple-800 uppercase mb-1 flex items-center gap-1">
                    <span>🎯</span> Next 3 Months Goals &amp; Objectives
                  </label>
                  <textarea
                    rows={3}
                    value={formGoals}
                    onChange={(e) => setFormGoals(e.target.value)}
                    placeholder="Define 2-3 specific measurable targets for the upcoming quarter..."
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-800 focus:outline-none focus:border-brand-500 resize-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-extrabold text-zinc-800 uppercase mb-1 flex items-center gap-1">
                    <span>💬</span> Team Leader Comments &amp; Recommendations
                  </label>
                  <textarea
                    rows={3}
                    value={formComments}
                    onChange={(e) => setFormComments(e.target.value)}
                    placeholder="General observations, mentorship feedback, or promotion recommendations for Super Admin review..."
                    className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-800 focus:outline-none focus:border-brand-500 resize-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => setIsFillReportModalOpen(false)}
                className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleSaveProgressReport('DRAFT')}
                  className="px-4 py-2 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Save as Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveProgressReport('SUBMITTED')}
                  className="px-5 py-2 bg-gradient-to-r from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-white font-bold rounded-xl text-xs shadow-glow-orange flex items-center space-x-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit to Super Admin</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          MODAL 7: SUPER ADMIN PROGRESS REVIEW & EXECUTIVE FEEDBACK
      ───────────────────────────────────────────────────────────────────────────── */}
      {reviewingReport && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-emerald-50 rounded-xl text-emerald-600">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-zinc-900">
                    Executive Review: {reviewingReport.employeeName} ({reviewingReport.period})
                  </h3>
                  <p className="text-xs text-zinc-500">
                    Conducted by: <strong>{reviewingReport.reviewerName}</strong> ({reviewingReport.reviewerRole.replace('_', ' ')}) • Overall Score: <strong className="text-amber-600">{reviewingReport.overallRating}/5.0</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReviewingReport(null)}
                className="p-2 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-200 space-y-2">
                <p className="font-bold text-zinc-700 uppercase text-[10px]">Team Leader Submission Summary</p>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div><strong className="text-zinc-600">Achievements:</strong> <p className="text-zinc-800 mt-0.5">{reviewingReport.achievements || 'N/A'}</p></div>
                  <div><strong className="text-zinc-600">Areas to Improve:</strong> <p className="text-zinc-800 mt-0.5">{reviewingReport.areasOfImprovement || 'N/A'}</p></div>
                  <div><strong className="text-zinc-600">Next Quarter Goals:</strong> <p className="text-zinc-800 mt-0.5">{reviewingReport.goals || 'N/A'}</p></div>
                  <div><strong className="text-zinc-600">TL Recommendations:</strong> <p className="text-zinc-800 mt-0.5">{reviewingReport.comments || 'N/A'}</p></div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-zinc-800 uppercase mb-1">
                  Super Admin Executive Feedback &amp; Management Notes:
                </label>
                <textarea
                  rows={4}
                  value={adminFeedbackInput}
                  onChange={(e) => setAdminFeedbackInput(e.target.value)}
                  placeholder="Provide executive feedback, increment approval rationale, or guidance for the Team Leader and employee..."
                  className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-2xl text-xs text-zinc-800 focus:outline-none focus:border-brand-500 resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => setReviewingReport(null)}
                className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Close
              </button>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => handleSuperAdminReview('REJECTED')}
                  className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Request Revision
                </button>
                <button
                  type="button"
                  onClick={() => handleSuperAdminReview('APPROVED_BY_ADMIN')}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center space-x-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Approve &amp; Sign Off</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          MODAL 8: VIEW FULL PROGRESS EVALUATION SHEET (PRINTABLE)
      ───────────────────────────────────────────────────────────────────────────── */}
      {viewingProgressReport && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-zinc-200">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="font-extrabold text-base text-zinc-900">
                    {viewingProgressReport.employeeName} — Quarterly Appraisal Sheet
                  </h3>
                  {userMap.get(viewingProgressReport.employeeId)?.employeeId && (
                    <span className="px-1.5 py-0.2 bg-zinc-100 border border-zinc-300 text-zinc-700 rounded text-[10px] font-mono font-bold">
                      {userMap.get(viewingProgressReport.employeeId)?.employeeId}
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Evaluation Cycle: <strong className="text-zinc-800">{viewingProgressReport.period}</strong> • Status: <strong className="text-emerald-600">{viewingProgressReport.status.replace('_', ' ')}</strong>
                </p>
              </div>
              <button
                onClick={() => setViewingProgressReport(null)}
                className="p-2 hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 p-3.5 rounded-2xl border border-zinc-200">
                <div>
                  <p className="text-zinc-400 font-bold uppercase text-[10px]">Employee</p>
                  <p className="font-extrabold text-zinc-900 mt-0.5">{viewingProgressReport.employeeName}</p>
                </div>
                <div>
                  <p className="text-zinc-400 font-bold uppercase text-[10px]">Reviewer</p>
                  <p className="font-extrabold text-zinc-900 mt-0.5">{viewingProgressReport.reviewerName}</p>
                </div>
                <div>
                  <p className="text-zinc-400 font-bold uppercase text-[10px]">Overall Score</p>
                  <p className="font-extrabold text-amber-600 font-mono mt-0.5">{Number(viewingProgressReport.overallRating).toFixed(2)} / 5.0</p>
                </div>
                <div>
                  <p className="text-zinc-400 font-bold uppercase text-[10px]">Date Submitted</p>
                  <p className="font-extrabold text-zinc-900 mt-0.5">{formatDate(viewingProgressReport.submittedAt)}</p>
                </div>
              </div>

              <div className="border border-zinc-200 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Core Performance Competency</th>
                      <th className="p-3 text-center">Score (1-5)</th>
                      <th className="p-3 text-right">Evaluation Level</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {[
                      { label: 'Technical & Job Skills', score: viewingProgressReport.ratings?.technicalSkills || 4 },
                      { label: 'Productivity & Output', score: viewingProgressReport.ratings?.productivity || 4 },
                      { label: 'Quality & Accuracy of Work', score: viewingProgressReport.ratings?.qualityOfWork || 4 },
                      { label: 'Communication & Collaboration', score: viewingProgressReport.ratings?.communication || 4 },
                      { label: 'Teamwork & Reliability', score: viewingProgressReport.ratings?.teamwork || 4 },
                      { label: 'Punctuality & Discipline', score: viewingProgressReport.ratings?.punctuality || 4 }
                    ].map((item, idx) => (
                      <tr key={idx} className="hover:bg-zinc-50">
                        <td className="p-3 font-semibold text-zinc-800">{item.label}</td>
                        <td className="p-3 text-center font-mono font-extrabold text-brand-600">{item.score} / 5</td>
                        <td className="p-3 text-right">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            item.score >= 4.5 ? 'bg-emerald-100 text-emerald-800' :
                            item.score >= 3.5 ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {item.score >= 4.5 ? 'Outstanding' : item.score >= 3.5 ? 'Exceeds Expectations' : 'Meets Expectations'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-3">
                <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
                  <p className="font-extrabold text-zinc-800 text-[11px]">Key Achievements:</p>
                  <p className="text-zinc-700 mt-1 leading-relaxed">{viewingProgressReport.achievements || 'None recorded'}</p>
                </div>
                <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
                  <p className="font-extrabold text-zinc-800 text-[11px]">Areas of Improvement:</p>
                  <p className="text-zinc-700 mt-1 leading-relaxed">{viewingProgressReport.areasOfImprovement || 'None recorded'}</p>
                </div>
                <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
                  <p className="font-extrabold text-zinc-800 text-[11px]">Goals for Next 3 Months:</p>
                  <p className="text-zinc-700 mt-1 leading-relaxed">{viewingProgressReport.goals || 'None recorded'}</p>
                </div>
                <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-100">
                  <p className="font-extrabold text-zinc-800 text-[11px]">Team Leader Remarks:</p>
                  <p className="text-zinc-700 mt-1 leading-relaxed">{viewingProgressReport.comments || 'None recorded'}</p>
                </div>
                {viewingProgressReport.adminFeedback && (
                  <div className="p-3 bg-zinc-800 text-white rounded-xl border border-zinc-700">
                    <p className="font-extrabold text-brand-400 text-[11px]">Super Admin Sign-Off Feedback:</p>
                    <p className="text-zinc-300 mt-1 leading-relaxed">{viewingProgressReport.adminFeedback}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-zinc-100">
              <button
                onClick={() => window.print()}
                className="px-4 py-2 bg-obsidian-950 hover:bg-black text-white font-bold rounded-xl text-xs flex items-center space-x-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-brand-400" />
                <span>Print Appraisal Sheet</span>
              </button>

              <button
                onClick={() => setViewingProgressReport(null)}
                className="px-5 py-2 bg-zinc-900 hover:bg-black text-white font-bold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Close Sheet
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
