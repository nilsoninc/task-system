'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  UserProfile,
  UserRole,
  Team,
  ProjectTypeMaster,
  TaskTypeMaster,
  Project,
  Task,
  AttendanceRecord,
  LeaveApplication,
  CompOffRequest,
  PaidLeaveCredit,
  LeaveRule,
  CompanyEvent,
  Payslip,
  PayslipConfig,
  DEFAULT_PAYSLIP_CONFIG,
  DEFAULT_PROF_TAX_SLABS,
  normalizePayslipConfig,
  ChatMessage,
  ChatChannel,
  CustomRole,
  DocumentStatus,
  UserDocument,
  SystemSettings,
  AppNotification,
  ProgressReport,
  TeamMemberRequest,
  SupportRequest,
  SupportRequestStatus,
  SupportRequestReply,
  SystemAlert,
  LeaveType,
  LeaveStatus,
  ActivityLocationLog
} from '@/lib/types';
import {
  detectDeviceType,
  isMobileOrTabletDevice,
  captureCurrentLocation,
  CapturedLocationResult
} from '@/lib/deviceLocation';
import {
  INITIAL_EVENTS,
  INITIAL_CHAT_CHANNELS,
  INITIAL_CHAT_MESSAGES,
  INITIAL_PAID_LEAVE_CREDITS,
  INITIAL_PROGRESS_REPORTS,
  INITIAL_TEAM_MEMBER_REQUESTS
} from '@/lib/mock-data';
import {
  getNextEmployeeId,
  canEditTask,
  canDeleteTask,
  canRemindTaskAssignee,
  isCheckInLate,
  DEFAULT_SYSTEM_TIMEZONE,
  setActiveSystemTimezone,
  getTodayIsoInTimezone,
  formatTimeInTimezone,
  formatDateTimeInTimezone,
  getTimezoneClockParts
} from '@/lib/utils';

const DEFAULT_SETTINGS: SystemSettings = {
  morningPunchInThreshold: '09:30 AM',
  minDailyWorkingHours: '08:00',
  lateArrivalFlagLimit: 3,
  currencySymbol: '₹',
  currencyCode: 'INR',
  totalPaidLeavePerYear: 18,
  lastPaidLeaveRefreshYear: '',
  smtpConfig: {
    host: 'smtp.enterprise-mail.com',
    port: 587,
    user: 'notifications@enterprise-mail.com',
    pass: '••••••••••••'
  },
  companyInfo: {
    name: 'Penguin Peak Technologies Pvt Ltd.',
    logoUrl: '/penguinpeak-logo.png',
    email: 'contact@enterprise.com',
    phone: '+1 (800) 555-0199'
  },
  themeConfig: {
    fontFamily: 'Inter',
    headingFontSize: 'lg',
    bodyFontSize: 'xs',
    primaryColor: '#F97316',
    accentColor: '#EA580C',
    darkColor: '#09090B',
    headingColor: '#09090B',
    bodyColor: '#18181B',
    buttonPrimaryColor: '#09090B',
    buttonHoverColor: '#F97316',
    buttonTextColor: '#FFFFFF'
  },
  dateFormat: 'YYYY-MM-DD',
  timeFormat: '12 Hours (AM/PM)',
  timezone: DEFAULT_SYSTEM_TIMEZONE,
  maxConsecutiveLeaveGroup: 10,
  sandwichRule: {
    enabled: true,
    conditionText: 'If a weekend/public holiday falls between approved leave start and end dates, those days will be counted as leave days.'
  },
  payslipConfig: DEFAULT_PAYSLIP_CONFIG,
  probationPaidLeaveEligibilityMonths: 6,
  minNoticeDaysRequired: 3,
  restrictMobileToSuperAdmin: false
};

interface SystemContextType {
  currentUser: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isProcessingRequest: boolean;
  processingMessage: string;
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  refreshAllData: () => Promise<void>;
  // Alerts & System Toasts
  actionAlert: { title: string; message: string; severity: 'WARNING' | 'URGENT' | 'INFO' } | null;
  dismissActionAlert: () => void;
  toastMessage: { id: string; text: string; type: 'success' | 'error' | 'info' } | null;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: () => void;
  activityLogs: ActivityLocationLog[];
  refreshActivityLogs: () => Promise<void>;

  users: UserProfile[];
  myTeamMemberIds: string[];
  teams: Team[];
  projectTypes: ProjectTypeMaster[];
  taskTypes: TaskTypeMaster[];
  projects: Project[];
  tasks: Task[];
  attendance: AttendanceRecord[];
  leaveApplications: LeaveApplication[];
  compOffRequests: CompOffRequest[];
  leaveRules: LeaveRule[];
  events: CompanyEvent[];
  payslips: Payslip[];
  chatChannels: ChatChannel[];
  chatMessages: ChatMessage[];
  customRoles: CustomRole[];
  systemSettings: SystemSettings;
  notifications: AppNotification[];
  progressReports: ProgressReport[];
  addProgressReport: (report: Omit<ProgressReport, 'id' | 'submittedAt'>) => void;
  updateProgressReport: (id: string, updated: Partial<ProgressReport>) => void;
  deleteProgressReport: (id: string) => void;
  teamMemberRequests: TeamMemberRequest[];
  requestTeamMember: (req: Omit<TeamMemberRequest, 'id' | 'createdAt' | 'status' | 'requestedById' | 'requestedByName'>) => void;
  reviewTeamMemberRequest: (id: string, status: 'APPROVED' | 'REJECTED') => void;
  deleteTeamMemberRequest: (id: string) => void;

  // Attendance & Timer
  isCheckedIn: boolean;
  activeWorkSeconds: number;
  currentSessionSeconds: number;
  toggleCheckIn: () => void;
  toggleTaskTimer: (taskId: string) => void;
  isTaskOwnerCheckedIn: (assigneeId: string) => boolean;
  canStartTaskTimer: (task: Task) => boolean;
  canStopTaskTimer: (task: Task) => boolean;
  deleteAttendance: (recordId: string) => void;

  // Actions
  addTask: (task: Omit<Task, 'id' | 'createdAt' | 'worklogs' | 'loggedHours'>) => void;
  assignTaskToTeam: (teamId: string, taskData: Omit<Task, 'id' | 'createdAt' | 'worklogs' | 'loggedHours' | 'assigneeId'>) => void;
  assignTaskToAllMembers: (taskData: Omit<Task, 'id' | 'createdAt' | 'worklogs' | 'loggedHours' | 'assigneeId'>) => void;
  editTask: (taskId: string, updated: Partial<Task>) => { success: boolean; message?: string };
  deleteTask: (taskId: string) => { success: boolean; message?: string };
  restoreTask: (taskId: string) => void;
  hardDeleteTask: (taskId: string) => void;
  deleteTaskWorklog: (taskId: string, worklogId: string) => void;
  deleteTaskAttachment: (taskId: string, attachmentId: string) => void;
  sendTaskReminder: (taskId: string) => void;
  updateTaskStatus: (taskId: string, status: Task['status']) => void;

  // Leave Applications & Credits
  applyLeave: (leave: Omit<LeaveApplication, 'id' | 'appliedOn' | 'status' | 'userId' | 'userName' | 'userRole'> & { workInAbsence?: string; userId?: string; status?: LeaveStatus; isEmergency?: boolean; isHalfDay?: boolean }) => void;
  editLeave: (leaveId: string, updated: Partial<LeaveApplication>) => void;
  reviewLeave: (leaveId: string, status: 'APPROVED' | 'REJECTED', reason?: string) => void;
  softDeleteLeave: (leaveId: string) => void;
  hardDeleteLeave: (leaveId: string) => void;
  paidLeaveCredits: PaidLeaveCredit[];
  addPaidLeaveCredit: (userIds: string[], days: number, reason: string, validFrom?: string, validTo?: string) => void;
  editPaidLeaveCredit: (creditId: string, updatedData: { days: number; reason: string; validFrom?: string; validTo?: string }) => void;
  deletePaidLeaveCredit: (creditId: string) => void;
  submitCompOff: (request: Omit<CompOffRequest, 'id' | 'requestedOn' | 'status' | 'userId' | 'userName'> & { userId?: string; userName?: string; convertedDays?: number; status?: 'PENDING' | 'APPROVED_BY_TL' | 'APPROVED' | 'REJECTED' }) => void;
  reviewCompOff: (requestId: string, status: 'PENDING' | 'APPROVED_BY_TL' | 'APPROVED' | 'REJECTED') => void;
  editCompOff: (compOffId: string, updated: Partial<CompOffRequest>) => void;
  deleteCompOff: (compOffId: string) => void;
  addLeaveRule: (rule: Omit<LeaveRule, 'id'>) => void;
  deleteLeaveRule: (ruleId: string) => void;

  // Master Administration & System Settings
  updateSystemSettings: (newSettings: Partial<SystemSettings>) => void;
  addProjectType: (type: Omit<ProjectTypeMaster, 'id'>) => void;
  editProjectType: (typeId: string, updated: Partial<ProjectTypeMaster>) => void;
  deleteProjectType: (typeId: string) => { success: boolean; message?: string };
  addTaskType: (type: Omit<TaskTypeMaster, 'id'>) => void;
  editTaskType: (typeId: string, updated: Partial<TaskTypeMaster>) => void;
  deleteTaskType: (typeId: string) => { success: boolean; message?: string };
  addTeam: (team: Omit<Team, 'id'>) => void;
  updateTeam: (id: string, data: Partial<Omit<Team, 'id'>>) => void;
  deleteTeam: (id: string) => void;
  addProject: (project: Omit<Project, 'id' | 'progress'>) => void;
  editProject: (projectId: string, updated: Partial<Project>) => void;
  deleteProject: (projectId: string) => { success: boolean; message?: string };
  addCustomRole: (role: Omit<CustomRole, 'id' | 'createdDate'>) => void;
  editCustomRole: (roleId: string, updated: Omit<CustomRole, 'id' | 'createdDate'>) => void;
  deleteCustomRole: (roleId: string) => void;
  addUser: (user: Omit<UserProfile, 'id' | 'status' | 'isLoggedIn' | 'documents' | 'leaveBalance'>) => void;
  updateUser: (userId: string, data: Partial<UserProfile> & { password?: string }) => void;
  deleteUser: (userId: string) => void;
  addDocument: (userId: string, doc: Omit<UserDocument, 'id' | 'uploadDate'>) => void;
  editDocument: (userId: string, docId: string, updated: Partial<UserDocument>) => void;
  deleteDocument: (userId: string, docId: string) => void;
  verifyDocument: (userId: string, docId: string, status: DocumentStatus, notes?: string) => void;
  addSalaryIncrement: (userId: string, newSalary: number, percentage: number, notes: string) => void;
  deleteSalaryIncrement: (userId: string, incrementId: string) => void;

  // Team Management
  addTeamMembers: (teamId: string, memberIds: string[]) => void;
  removeTeamMember: (teamId: string, memberId: string) => void;
  changeTeamLeader: (teamId: string, leaderId: string) => void;

  // Notifications, Events & Alerts
  addNotification: (notification: Omit<AppNotification, 'id' | 'timestamp' | 'isRead'>) => void;
  markNotificationAsRead: (id: string) => void;
  clearAllNotifications: () => void;
  addEvent: (event: Omit<CompanyEvent, 'id'>) => void;
  editEvent: (eventId: string, updated: Partial<Omit<CompanyEvent, 'id'>>) => void;
  deleteEvent: (eventId: string) => void;
  systemAlerts: SystemAlert[];
  addSystemAlert: (alert: Omit<SystemAlert, 'id' | 'createdAt' | 'createdById' | 'createdByName' | 'createdByRole'>) => void;
  editSystemAlert: (alertId: string, updated: Partial<SystemAlert>) => void;
  deleteSystemAlert: (alertId: string) => void;

  // Support Requests (Employee / TL -> TL / Super Admin)
  supportRequests: SupportRequest[];
  addSupportRequest: (req: Omit<SupportRequest, 'id' | 'createdAt' | 'updatedAt' | 'replies' | 'status' | 'requesterId' | 'requesterName' | 'requesterRole'>) => void;
  replySupportRequest: (requestId: string, message: string) => void;
  updateSupportRequestStatus: (requestId: string, status: SupportRequestStatus) => void;
  deleteSupportRequest: (requestId: string) => void;
  restoreSupportRequest: (requestId: string) => void;

  // April 1st Annual Paid Leave Refresh
  triggerAprilPaidLeaveRefresh: () => void;

  // Chat (deprecated)
  sendMessage: (text: string, channelId?: string, recipientId?: string, attachmentName?: string) => void;
  deleteMessage: (messageId: string) => void;

  // Payslip Generator & Configuration
  payslipConfig: PayslipConfig;
  updatePayslipConfig: (newConfig: Partial<PayslipConfig>) => void;
  calculatePayslipsForCriteria: (month: string, year: string, targetUserId: string) => Payslip[];
  saveGeneratedPayslips: (generatedPayslips: Payslip[]) => void;
  generateMonthlyPayslips: (monthYear: string) => void;
  deletePayslip: (payslipId: string) => void;
}

const SystemContext = createContext<SystemContextType | undefined>(undefined);

// ─── Helper: Global Request Tracker + API call ────────────────────────────────
let activeMutationCount = 0;
let activeProcessingMessage = 'Processing your request...';
const processingSubscribers = new Set<(count: number, message: string) => void>();

function notifyProcessingSubscribers() {
  processingSubscribers.forEach((cb) => cb(activeMutationCount, activeProcessingMessage));
}

function beginProcessingRequest(message = 'Processing your request...') {
  activeMutationCount += 1;
  activeProcessingMessage = message;
  notifyProcessingSubscribers();
}

function endProcessingRequest() {
  activeMutationCount = Math.max(0, activeMutationCount - 1);
  if (activeMutationCount === 0) {
    activeProcessingMessage = 'Processing your request...';
  }
  notifyProcessingSubscribers();
}

async function rawFetch(url: string, method: string, body?: unknown) {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      console.error(`[persist] ${method} ${url} failed with status ${res.status}`);
    }
    return res;
  } catch (err) {
    console.error(`[persist] ${method} ${url}:`, err);
    return null;
  }
}

async function silentPersist(url: string, method: string, body?: unknown) {
  return rawFetch(url, method, body);
}

async function persist(url: string, method: string, body?: unknown, label?: string) {
  const shouldTrack = method !== 'GET';
  if (shouldTrack) {
    beginProcessingRequest(label || 'Processing your request...');
  }
  try {
    return await rawFetch(url, method, body);
  } finally {
    if (shouldTrack) {
      endProcessingRequest();
    }
  }
}

export const SystemProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // ── State ──────────────────────────────────────────────────────────────────
  const [isLoading, setIsLoading] = useState(true);
  const [processingState, setProcessingState] = useState<{ count: number; message: string }>({
    count: 0,
    message: 'Processing your request...',
  });

  useEffect(() => {
    const listener = (count: number, message: string) => {
      setProcessingState({ count, message });
    };
    processingSubscribers.add(listener);
    return () => {
      processingSubscribers.delete(listener);
    };
  }, []);

  const isProcessingRequest = processingState.count > 0;
  const processingMessage = processingState.message;
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('task_system_user_id') || null;
    }
    return null;
  });
  const [teams, setTeams] = useState<Team[]>([]);
  const [projectTypes, setProjectTypes] = useState<ProjectTypeMaster[]>([]);
  const [taskTypes, setTaskTypes] = useState<TaskTypeMaster[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaveApplications, setLeaveApplications] = useState<LeaveApplication[]>([]);
  const [compOffRequests, setCompOffRequests] = useState<CompOffRequest[]>([]);
  const [paidLeaveCredits, setPaidLeaveCredits] = useState<PaidLeaveCredit[]>(() => {
    if (typeof window !== 'undefined') {
      const resetFlag = localStorage.getItem('task_system_leave_reset_2026_12');
      if (!resetFlag) {
        localStorage.removeItem('task_system_paid_leave_credits');
        localStorage.setItem('task_system_leave_reset_2026_12', 'done');
        return [];
      }
      const saved = localStorage.getItem('task_system_paid_leave_credits');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          // fallback
        }
      }
    }
    return [];
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('task_system_paid_leave_credits', JSON.stringify(paidLeaveCredits));
    }
  }, [paidLeaveCredits]);

  const [leaveRules, setLeaveRules] = useState<LeaveRule[]>([]);
  const [events, setEvents] = useState<CompanyEvent[]>([]);
  const [systemAlerts, setSystemAlerts] = useState<SystemAlert[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLocationLog[]>([]);
  const [actionAlert, setActionAlert] = useState<{ title: string; message: string; severity: 'WARNING' | 'URGENT' | 'INFO' } | null>(null);
  const dismissActionAlert = useCallback(() => setActionAlert(null), []);
  const [toastMessage, setToastMessage] = useState<{ id: string; text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(null);
  }, []);
  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage({ id: String(Date.now()), text, type });
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  }, []);
  const [supportRequests, setSupportRequests] = useState<SupportRequest[]>([]);
  const [payslips, setPayslips] = useState<Payslip[]>([]);
  const [chatChannels] = useState<ChatChannel[]>(INITIAL_CHAT_CHANNELS);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([]);
  const [progressReports, setProgressReports] = useState<ProgressReport[]>([]);
  const [teamMemberRequests, setTeamMemberRequests] = useState<TeamMemberRequest[]>([]);
  const [systemSettings, setSystemSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('task_system_notifications');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch {
          // fallback
        }
      }
    }
    return [
      {
        id: 'notif-init-1',
        userId: 'ALL',
        title: 'Leave & Attendance Policy Active',
        message: 'Minimum advance leave notice period is configured. Ensure handover colleague is specified on application.',
        type: 'INFO',
        timestamp: '09:00 AM',
        isRead: false,
        linkUrl: '/leaves'
      }
    ];
  });

  const addNotification = useCallback((n: Omit<AppNotification, 'id' | 'timestamp' | 'isRead'>) => {
    const newNotif: AppNotification = {
      ...n,
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: formatTimeInTimezone(new Date(), systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
      isRead: false
    };
    setNotifications(prev => {
      const updated = [newNotif, ...prev];
      if (typeof window !== 'undefined') {
        localStorage.setItem('task_system_notifications', JSON.stringify(updated));
      }
      return updated;
    });
  }, [systemSettings.timezone, systemSettings.timeFormat]);

  const markNotificationAsRead = useCallback((id: string) => {
    setNotifications(prev => {
      const updated = prev.map(n => n.id === id ? { ...n, isRead: true } : n);
      if (typeof window !== 'undefined') {
        localStorage.setItem('task_system_notifications', JSON.stringify(updated));
      }
      return updated;
    });
  }, []);

  const clearAllNotifications = useCallback(() => {
    setNotifications([]);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('task_system_notifications');
    }
  }, []);

  const notificationsRef = React.useRef<AppNotification[]>(notifications);
  notificationsRef.current = notifications;

  const markNotificationsReadByRef = useCallback((referenceId: string) => {
    setNotifications(prev => {
      let changed = false;
      const updated = prev.map(n => {
        if (n.referenceId === referenceId && !n.isRead) {
          changed = true;
          return { ...n, isRead: true };
        }
        return n;
      });
      if (changed && typeof window !== 'undefined') {
        localStorage.setItem('task_system_notifications', JSON.stringify(updated));
      }
      return changed ? updated : prev;
    });
  }, []);

  const currentUser = users.find(u => u.id === currentUserId) || null;
  const isAuthenticated = !!currentUser;
  
  // Identify if current user is a TL and get their team members
  const myTeamIds = useMemo(() => {
    if (!currentUser) return [];
    const ledTeams = teams.filter(t => t.leaderId === currentUser.id).map(t => t.id);
    if (currentUser.teamId && !ledTeams.includes(currentUser.teamId)) {
      ledTeams.push(currentUser.teamId);
    }
    return ledTeams;
  }, [currentUser, teams]);

  const myTeamMemberIds = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR') {
      return users.map(u => u.id);
    }
    const memberSet = new Set<string>();
    teams.filter(t => t.leaderId === currentUser.id).forEach(t => {
      if (Array.isArray(t.memberIds)) {
        t.memberIds.forEach(mId => memberSet.add(mId));
      }
    });
    users.filter(u => myTeamIds.includes(u.teamId || '')).forEach(u => memberSet.add(u.id));
    return Array.from(memberSet);
  }, [currentUser, users, teams, myTeamIds]);

  // ── Load all data from DB (reusable refresh helper) ────────────────────────
  const refreshActivityLogs = useCallback(async () => {
    try {
      const res = await fetch('/api/activity-logs', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.logs)) {
          setActivityLogs(data.logs);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch activity location logs:', err);
    }
  }, []);

  const refreshAllData = useCallback(async () => {
    try {
      const [
        usersRes, teamsRes, projectTypesRes, taskTypesRes,
        projectsRes, tasksRes, attendanceRes, leavesRes,
        compOffRes, leaveRulesRes, payslipsRes, customRolesRes, settingsRes,
        progressReportsRes, teamMemberRequestsRes, supportRequestsRes, eventsRes, alertsRes, activityLogsRes, creditsRes
      ] = await Promise.all([
        fetch('/api/users', { cache: 'no-store' }),
        fetch('/api/teams', { cache: 'no-store' }),
        fetch('/api/project-types', { cache: 'no-store' }),
        fetch('/api/task-types', { cache: 'no-store' }),
        fetch('/api/projects', { cache: 'no-store' }),
        fetch('/api/tasks', { cache: 'no-store' }),
        fetch('/api/attendance', { cache: 'no-store' }),
        fetch('/api/leaves', { cache: 'no-store' }),
        fetch('/api/comp-off', { cache: 'no-store' }),
        fetch('/api/leave-rules', { cache: 'no-store' }),
        fetch('/api/payslips', { cache: 'no-store' }),
        fetch('/api/custom-roles', { cache: 'no-store' }),
        fetch('/api/settings', { cache: 'no-store' }),
        fetch('/api/progress-reports', { cache: 'no-store' }),
        fetch('/api/team-member-requests', { cache: 'no-store' }),
        fetch('/api/support-requests', { cache: 'no-store' }),
        fetch('/api/events', { cache: 'no-store' }),
        fetch('/api/alerts', { cache: 'no-store' }),
        fetch('/api/activity-logs', { cache: 'no-store' }),
        fetch('/api/paid-leave-credits', { cache: 'no-store' }),
      ]);

      const [
        usersData, teamsData, projectTypesData, taskTypesData,
        projectsData, tasksData, attendanceData, leavesData,
        compOffData, leaveRulesData, payslipsData, customRolesData, settingsData,
        progressReportsData, teamMemberRequestsData, supportRequestsData, eventsData, alertsData, activityLogsData, creditsData
      ] = await Promise.all([
        usersRes.json(), teamsRes.json(), projectTypesRes.json(), taskTypesRes.json(),
        projectsRes.json(), tasksRes.json(), attendanceRes.json(), leavesRes.json(),
        compOffRes.json(), leaveRulesRes.json(), payslipsRes.json(), customRolesRes.json(), settingsRes.json(),
        progressReportsRes.json(), teamMemberRequestsRes.json(),
        supportRequestsRes.json().catch(() => ({})),
        eventsRes.json().catch(() => ({})),
        alertsRes.json().catch(() => ({})),
        activityLogsRes.json().catch(() => ({})),
        creditsRes.json().catch(() => ({})),
      ]);

      let loadedUsers: UserProfile[] = usersData.users || [];
      const loadedSettings: SystemSettings = settingsData.settings ? { ...DEFAULT_SETTINGS, ...settingsData.settings } : DEFAULT_SETTINGS;
      setActiveSystemTimezone(loadedSettings.timezone);

      // April 1st Annual Paid Leave Refresh check (Financial Year starting April 1)
      const fyParts = getTimezoneClockParts(new Date(), loadedSettings.timezone);
      const fyMonth = parseInt(fyParts.month, 10);
      const fyDay = parseInt(fyParts.day, 10);
      const fyYearNum = parseInt(fyParts.year, 10);
      const currentFyYear = String(fyMonth >= 4 ? fyYearNum : fyYearNum - 1);
      const isAprilFirstOrLater = fyMonth > 4 || (fyMonth === 4 && fyDay >= 1);
      if (
        isAprilFirstOrLater &&
        loadedUsers.length > 0 &&
        loadedSettings.lastPaidLeaveRefreshYear &&
        loadedSettings.lastPaidLeaveRefreshYear !== currentFyYear
      ) {
        const quota = loadedSettings.totalPaidLeavePerYear || 18;
        loadedUsers = loadedUsers.map(u => {
          const updatedBal = { ...(u.leaveBalance || { paid: quota, sick: 10, casual: 6, compOff: 0, used: 0 }), paid: quota, used: 0 };
          silentPersist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(updatedBal) });
          return { ...u, leaveBalance: updatedBal };
        });
        loadedSettings.lastPaidLeaveRefreshYear = currentFyYear;
        silentPersist('/api/settings', 'POST', loadedSettings);
      }

      if (loadedUsers.length > 0 || usersData.users) {
        setUsers(loadedUsers);
        // Validate stored currentUserId exists in DB
        if (typeof window !== 'undefined') {
          const storedId = localStorage.getItem('task_system_user_id');
          if (storedId && !loadedUsers.some(u => u.id === storedId)) {
            localStorage.removeItem('task_system_user_id');
            setCurrentUserId(null);
          }
        }
      }
      if (teamsData.teams) setTeams(teamsData.teams);
      if (projectTypesData.projectTypes) setProjectTypes(projectTypesData.projectTypes);
      if (taskTypesData.taskTypes) setTaskTypes(taskTypesData.taskTypes);
      if (projectsData.projects) setProjects(projectsData.projects);
      if (tasksData.tasks) setTasks(tasksData.tasks);
      if (attendanceData.attendance) setAttendance(attendanceData.attendance);
      if (leavesData.leaveApplications) setLeaveApplications(leavesData.leaveApplications);
      if (compOffData.compOffRequests) setCompOffRequests(compOffData.compOffRequests);
      if (leaveRulesData.leaveRules) setLeaveRules(leaveRulesData.leaveRules);
      if (payslipsData.payslips) setPayslips(payslipsData.payslips);
      if (customRolesData.customRoles) setCustomRoles(customRolesData.customRoles);
      if (settingsData.settings) setSystemSettings(loadedSettings);
      if (progressReportsData.progressReports) setProgressReports(progressReportsData.progressReports);
      if (teamMemberRequestsData.requests) setTeamMemberRequests(teamMemberRequestsData.requests);
      if (supportRequestsData.supportRequests) setSupportRequests(supportRequestsData.supportRequests);
      if (Array.isArray(eventsData.events) && eventsData.events.length > 0) {
        setEvents(eventsData.events);
      }
      if (alertsData.alerts) setSystemAlerts(alertsData.alerts);
      if (Array.isArray(activityLogsData.logs)) setActivityLogs(activityLogsData.logs);
      if (Array.isArray(creditsData.credits)) setPaidLeaveCredits(creditsData.credits);
    } catch (err) {
      console.error('Failed to load initial data from DB:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAllData();
  }, [refreshAllData]);

  // Apply Web Admin Master themeConfig (typography, sizes, colors & button palette) globally
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const tc = systemSettings.themeConfig;
    if (!tc) return;

    const fontMap: Record<string, string> = {
      Inter: "'Inter', system-ui, -apple-system, sans-serif",
      Roboto: "'Roboto', system-ui, -apple-system, sans-serif",
      Poppins: "'Poppins', system-ui, -apple-system, sans-serif",
      Outfit: "'Outfit', system-ui, -apple-system, sans-serif",
      'system-ui': "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    };
    const bodySizeMap: Record<string, string> = {
      xs: '12px',
      sm: '13px',
      base: '14px',
    };
    const headingScaleMap: Record<string, string> = {
      sm: '18px',
      md: '22px',
      lg: '24px',
      xl: '28px',
    };

    const chosenFont = fontMap[tc.fontFamily] || fontMap.Inter;
    const chosenBodySize = bodySizeMap[tc.bodyFontSize] || '12px';
    const chosenHeadingSize = headingScaleMap[tc.headingFontSize] || '24px';

    let styleEl = document.getElementById('web-admin-theme-style') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'web-admin-theme-style';
      document.head.appendChild(styleEl);
    }

    styleEl.textContent = `
      :root {
        --admin-primary: ${tc.primaryColor};
        --admin-accent: ${tc.accentColor};
        --admin-dark: ${tc.darkColor};
        --admin-heading-color: ${tc.headingColor};
        --admin-body-color: ${tc.bodyColor};
        --admin-btn-primary: ${tc.buttonPrimaryColor};
        --admin-btn-hover: ${tc.buttonHoverColor};
        --admin-btn-text: ${tc.buttonTextColor};
        --admin-font: ${chosenFont};
        --admin-body-size: ${chosenBodySize};
        --admin-heading-size: ${chosenHeadingSize};
      }
      body {
        font-family: var(--admin-font) !important;
        font-size: var(--admin-body-size);
        color: var(--admin-body-color);
      }
      main h1 {
        font-size: var(--admin-heading-size);
        color: var(--admin-primary);
      }
      main h1 .good-day-white {
        color: #FFFFFF !important;
      }
      main h2,
      main h3 {
        color: var(--admin-heading-color);
      }
      main button.bg-brand-500,
      main a.bg-brand-500,
      main button.bg-obsidian-950,
      main button.bg-zinc-950,
      main button.bg-zinc-900,
      main button.bg-emerald-600,
      main button[type="submit"] {
        background-color: var(--admin-btn-primary) !important;
        color: var(--admin-btn-text) !important;
        border: none !important;
      }
      main button.bg-brand-500 svg,
      main a.bg-brand-500 svg,
      main button.bg-obsidian-950 svg,
      main button.bg-zinc-950 svg,
      main button.bg-zinc-900 svg,
      main button.bg-emerald-600 svg,
      main button[type="submit"] svg {
        color: currentColor !important;
      }
      main button.bg-brand-500:hover:not(:disabled),
      main a.bg-brand-500:hover,
      main button.bg-obsidian-950:hover:not(:disabled),
      main button.bg-zinc-950:hover:not(:disabled),
      main button.bg-zinc-900:hover:not(:disabled),
      main button.bg-emerald-600:hover:not(:disabled),
      main button[type="submit"]:hover:not(:disabled) {
        background-color: var(--admin-btn-hover) !important;
        color: #09090B !important;
        border: none !important;
      }
      /* All Page Title Bar Buttons: Orange bg + White text -> Hover: White bg + Orange text (no border) */
      main .title-bar-block button,
      main .title-bar-block a.title-bar-btn {
        background-color: #F97316 !important;
        color: #FFFFFF !important;
        border: none !important;
      }
      main .title-bar-block button svg,
      main .title-bar-block a.title-bar-btn svg {
        color: currentColor !important;
      }
      main .title-bar-block button:hover:not(:disabled),
      main .title-bar-block a.title-bar-btn:hover {
        background-color: #FFFFFF !important;
        color: #F97316 !important;
        border: none !important;
      }
      /* Running Task Blinking Green Active Button (no border) */
      main button.btn-timer-active,
      main span.btn-timer-active {
        background-color: #10B981 !important;
        color: #FFFFFF !important;
        border: none !important;
      }
      main button.btn-timer-active:hover:not(:disabled) {
        background-color: #059669 !important;
        color: #FFFFFF !important;
        border: none !important;
      }
      main .text-brand-500,
      main .text-brand-600 {
        color: var(--admin-primary) !important;
      }
      main .border-brand-500 {
        border-color: var(--admin-primary) !important;
      }
      main .bg-obsidian-950 {
        background-color: var(--admin-dark) !important;
      }
    `;
  }, [systemSettings.themeConfig]);

  // ── Auth ───────────────────────────────────────────────────────────────────
  const login = useCallback(async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    beginProcessingRequest('Signing in...');
    try {
      const deviceType = detectDeviceType();
      const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      let capturedLocation: CapturedLocationResult | null = null;

      if (isMobileOrTabletDevice(deviceType)) {
        capturedLocation = await captureCurrentLocation({ timeoutMs: 8500 });
      } else {
        // Optional quick location capture on desktop (non-blocking if unavailable)
        capturedLocation = await captureCurrentLocation({ timeoutMs: 2500 });
      }

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          email,
          password: pass,
          deviceType,
          userAgent,
          location: capturedLocation,
        }),
      });
      const data = await res.json();
      if (res.ok && data.user) {
        setCurrentUserId(data.user.id);
        if (typeof window !== 'undefined') {
          localStorage.setItem('task_system_user_id', data.user.id);
          localStorage.setItem(`task_system_login_ts_${data.user.id}`, String(Date.now()));
          localStorage.setItem(`task_system_last_activity_${data.user.id}`, String(Date.now()));
        }
        await silentPersist(`/api/users/${data.user.id}`, 'PATCH', { lastActivityTimestamp: Date.now() });
        await refreshAllData();
        return { success: true };
      }
      return {
        success: false,
        error: data?.error || 'Invalid username or password credentials.',
      };
    } catch (err) {
      console.error('Login error:', err);
      return { success: false, error: 'Unable to connect to authentication server.' };
    } finally {
      endProcessingRequest();
    }
  }, [refreshAllData]);

  // ── Attendance / Daily Session Timer ──────────────────────────────────────────
  const isCheckedIn = currentUser ? currentUser.isLoggedIn : false;
  const [activeWorkSeconds, setActiveWorkSeconds] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const today = getTodayIsoInTimezone();
      const savedUserId = localStorage.getItem('task_system_user_id') || 'user-1';
      const savedKey = `task_system_work_seconds_${savedUserId}_${today}`;
      const savedSecs = localStorage.getItem(savedKey);
      if (savedSecs !== null) {
        const parsed = parseInt(savedSecs, 10);
        if (!isNaN(parsed)) return parsed;
      }
    }
    return 0; // Starts from 00:00:00 on every new day
  });
  const [currentSessionSeconds, setCurrentSessionSeconds] = useState<number>(0);

  const activeWorkSecondsRef = useRef<number>(activeWorkSeconds);
  activeWorkSecondsRef.current = activeWorkSeconds;
  const currentSessionSecondsRef = useRef<number>(currentSessionSeconds);
  currentSessionSecondsRef.current = currentSessionSeconds;
  const sessionStartMsRef = useRef<number | null>(null);
  const priorCompletedSecsRef = useRef<number>(0);
  const isTogglingCheckInRef = useRef<boolean>(false);
  const attendanceRef = useRef<AttendanceRecord[]>(attendance);
  attendanceRef.current = attendance;
  const [, setLiveClockTick] = useState<number>(0);

  const parseAttEpochMs = (id?: string): number | null => {
    if (!id) return null;
    const m = id.match(/^att-(\d{13})/);
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) ? n : null;
  };

  const getCompletedSecondsForDay = useCallback(
    (userId: string, dateIso: string, attList: AttendanceRecord[]): number => {
      return attList
        .filter(a => a.userId === userId && a.date === dateIso && Boolean(a.checkOut))
        .reduce((sum, a) => sum + Math.round((Number(a.workHours) || 0) * 3600), 0);
    },
    []
  );

  // Sync activeWorkSeconds to localStorage per user per day
  useEffect(() => {
    if (typeof window !== 'undefined' && currentUser) {
      const today = getTodayIsoInTimezone(systemSettings.timezone);
      const savedKey = `task_system_work_seconds_${currentUser.id}_${today}`;
      localStorage.setItem(savedKey, activeWorkSeconds.toString());
    }
  }, [activeWorkSeconds, currentUser, systemSettings.timezone]);

  // When currentUser changes or DB finishes loading, reconcile prior completed sessions + active session
  useEffect(() => {
    if (typeof window !== 'undefined' && currentUser) {
      const today = getTodayIsoInTimezone(systemSettings.timezone);
      const completedTodaySecs = getCompletedSecondsForDay(currentUser.id, today, attendance);
      priorCompletedSecsRef.current = completedTodaySecs;

      if (currentUser.isLoggedIn) {
        const openRec =
          attendance.find(a => a.userId === currentUser.id && a.date === today && !a.checkOut) ||
          attendance.find(a => a.userId === currentUser.id && !a.checkOut);
        const startKey = `task_system_session_start_${currentUser.id}`;
        const storedStartRaw = localStorage.getItem(startKey);
        const storedStartNum = storedStartRaw ? Number(storedStartRaw) : NaN;
        const storedStartDate = Number.isFinite(storedStartNum)
          ? getTodayIsoInTimezone(systemSettings.timezone, storedStartNum)
          : '';

        let resolvedStartMs: number | null = null;
        if (Number.isFinite(storedStartNum) && storedStartNum > 0 && (!openRec || storedStartDate === openRec.date)) {
          resolvedStartMs = storedStartNum;
        } else if (openRec) {
          resolvedStartMs =
            parseAttEpochMs(openRec.id) ??
            Date.now() - Math.round((Number(openRec.workHours) || 0) * 3600 * 1000);
        } else {
          resolvedStartMs = Date.now();
        }

        sessionStartMsRef.current = resolvedStartMs;
        localStorage.setItem(startKey, String(resolvedStartMs));
        const activeSecs = Math.max(0, Math.floor((Date.now() - resolvedStartMs) / 1000));
        setCurrentSessionSeconds(activeSecs);
        currentSessionSecondsRef.current = activeSecs;

        const nextTotal = completedTodaySecs + activeSecs;
        setActiveWorkSeconds(nextTotal);
        activeWorkSecondsRef.current = nextTotal;
      } else {
        sessionStartMsRef.current = null;
        localStorage.removeItem(`task_system_session_start_${currentUser.id}`);
        setCurrentSessionSeconds(0);
        currentSessionSecondsRef.current = 0;

        const savedKey = `task_system_work_seconds_${currentUser.id}_${today}`;
        const savedSecs = localStorage.getItem(savedKey);
        const parsed = savedSecs !== null ? parseInt(savedSecs, 10) : NaN;
        const nextSecs = completedTodaySecs > 0 ? completedTodaySecs : (!isNaN(parsed) ? parsed : 0);
        setActiveWorkSeconds(nextSecs);
        activeWorkSecondsRef.current = nextSecs;
      }
    }
  }, [currentUser?.id, currentUser?.isLoggedIn, isLoading]);

  const lastUserActivityRef = useRef<number>(Date.now());
  const lastDbActivitySyncRef = useRef<number>(0);

  // Stop any running tasks owned by targetUserId (used on check-out, logout, and 10m idle timeout)
  const stopUserRunningTasks = useCallback((targetUserId: string, reasonNote: string) => {
    const todayStr = getTodayIsoInTimezone(systemSettings.timezone);
    const nowTimeStr = formatTimeInTimezone(new Date(), systemSettings.timezone, { timeFormat: systemSettings.timeFormat });
    const owner = users.find(u => u.id === targetUserId);
    const ownerName = owner?.name || currentUser?.name || 'User';

    setTasks(prev =>
      prev.map(t => {
        if (!t.isTimerRunning || t.assigneeId !== targetUserId) return t;
        const startMs = t.activeTimerStart ? new Date(t.activeTimerStart).getTime() : Date.now() - 1000;
        const durationSec = Math.max(1, Math.round((Date.now() - startMs) / 1000));
        const updatedWorklogs = [
          {
            id: `wl-${Date.now()}-${t.id}`,
            userId: targetUserId,
            userName: ownerName,
            date: todayStr,
            startTime: formatTimeInTimezone(startMs, systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
            endTime: nowTimeStr,
            durationSeconds: durationSec,
            notes: reasonNote,
          },
          ...t.worklogs,
        ];
        const totalSecs = updatedWorklogs.reduce((acc, wl) => acc + (Number(wl.durationSeconds) || 0), 0);
        const updatedLoggedHours = Number((totalSecs / 3600).toFixed(4));

        persist(`/api/tasks/${t.id}`, 'PATCH', {
          isTimerRunning: false,
          activeTimerStart: null,
          loggedHours: updatedLoggedHours,
          worklogsJson: JSON.stringify(updatedWorklogs),
        });

        return {
          ...t,
          isTimerRunning: false,
          activeTimerStart: undefined,
          loggedHours: updatedLoggedHours,
          worklogs: updatedWorklogs,
        };
      })
    );
  }, [users, currentUser, systemSettings.timezone, systemSettings.timeFormat]);

  const recordActivityLocationEvent = useCallback(
    async (params: {
      userId: string;
      eventType: 'CHECK_IN' | 'CHECK_OUT' | 'AUTO_CHECKOUT' | 'LOGOUT';
      location?: CapturedLocationResult | null;
      durationMinutes?: number | null;
      notes?: string;
    }) => {
      const targetUser = users.find(u => u.id === params.userId) || currentUser;
      const deviceType = detectDeviceType();
      const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : '';
      const now = new Date();
      const loc = params.location;
      const locationStatus = loc?.ok
        ? ('CAPTURED' as const)
        : deviceType === 'DESKTOP'
        ? ('DESKTOP_OPTIONAL' as const)
        : targetUser?.role === 'SUPER_ADMIN'
        ? ('BYPASSED_SUPERADMIN' as const)
        : loc?.locationStatus || ('UNAVAILABLE' as const);

      const newLog: ActivityLocationLog = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: params.userId,
        userName: targetUser?.name || 'User',
        userRole: targetUser?.role || 'EMPLOYEE',
        employeeId: targetUser?.employeeId || '',
        eventType: params.eventType,
        deviceType,
        userAgent,
        date: getTodayIsoInTimezone(systemSettings.timezone, now),
        timestamp: now.toISOString(),
        latitude: loc?.latitude ?? null,
        longitude: loc?.longitude ?? null,
        accuracyMeters: loc?.accuracyMeters ?? null,
        locationLabel: loc?.locationLabel || `${deviceType} ${params.eventType}`,
        locationStatus,
        durationMinutes: params.durationMinutes ?? null,
        notes: params.notes || null,
      };

      setActivityLogs(prev => [newLog, ...prev]);
      await persist('/api/activity-logs', 'POST', newLog);
    },
    [users, currentUser]
  );

  // Unified Check-Out routine: stops any running task owned by user, then closes the open attendance session
  const performUserCheckOut = useCallback(
    (
      targetUserId: string,
      noteSuffix?: string,
      stopNote?: string,
      location?: CapturedLocationResult | null,
      logEventType: 'CHECK_OUT' | 'AUTO_CHECKOUT' = 'CHECK_OUT'
    ) => {
      const now = new Date();
      const today = getTodayIsoInTimezone(systemSettings.timezone, now);
      const nowTime = formatTimeInTimezone(now, systemSettings.timezone, { timeFormat: systemSettings.timeFormat });

      stopUserRunningTasks(targetUserId, stopNote || 'Timer auto-stopped on check-out');

      setUsers(prevUsers =>
        prevUsers.map(u =>
          u.id === targetUserId
            ? {
                ...u,
                isLoggedIn: false,
                status: 'OFFLINE' as const,
                checkOutTime: nowTime,
                lastActivityTimestamp: Date.now(),
              }
            : u
        )
      );

      persist(`/api/users/${targetUserId}`, 'PATCH', {
        isLoggedIn: false,
        status: 'OFFLINE',
        checkOutTime: nowTime,
        lastActivityTimestamp: Date.now(),
      });

      const currentAttendance = attendanceRef.current;
      const openRecord =
        currentAttendance.find(a => a.userId === targetUserId && a.date === today && !a.checkOut) ||
        currentAttendance.find(a => a.userId === targetUserId && !a.checkOut);

      let sessionSecs = 0;
      if (targetUserId === currentUser?.id && sessionStartMsRef.current) {
        sessionSecs = Math.max(1, Math.floor((now.getTime() - sessionStartMsRef.current) / 1000));
      } else if (openRecord) {
        const epochMs = parseAttEpochMs(openRecord.id);
        if (epochMs && now.getTime() >= epochMs) {
          sessionSecs = Math.max(1, Math.floor((now.getTime() - epochMs) / 1000));
        } else {
          sessionSecs = Math.max(1, Math.round((Number(openRecord.workHours) || 0) * 3600));
        }
      }

      const sessionWorkHrs = Number((sessionSecs / 3600).toFixed(4));
      const durationMinutes = Math.max(1, Math.round(sessionSecs / 60));

      const existingNotes = openRecord?.notes || '';
      const updatedNotes = noteSuffix
        ? (existingNotes && !existingNotes.includes(noteSuffix)
            ? `${existingNotes} • ${noteSuffix}`
            : existingNotes || noteSuffix)
        : openRecord?.notes;

      if (openRecord) {
        setAttendance(prev =>
          prev.map(att =>
            att.id === openRecord.id
              ? {
                  ...att,
                  checkOut: nowTime,
                  workHours: sessionWorkHrs,
                  ...(location?.ok
                    ? {
                        checkOutLat: location.latitude ?? undefined,
                        checkOutLng: location.longitude ?? undefined,
                        checkOutLocationLabel: location.locationLabel,
                      }
                    : {}),
                  ...(updatedNotes ? { notes: updatedNotes } : {}),
                }
              : att
          )
        );

        persist(`/api/attendance/${openRecord.id}`, 'PATCH', {
          checkOut: nowTime,
          workHours: sessionWorkHrs,
          ...(location?.ok
            ? {
                checkOutLat: location.latitude,
                checkOutLng: location.longitude,
                checkOutLocationLabel: location.locationLabel,
              }
            : {}),
          ...(updatedNotes ? { notes: updatedNotes } : {}),
        });
      }

      if (targetUserId === currentUser?.id) {
        sessionStartMsRef.current = null;
        if (typeof window !== 'undefined') {
          localStorage.removeItem(`task_system_session_start_${targetUserId}`);
        }
        const newCompletedTotal = priorCompletedSecsRef.current + sessionSecs;
        priorCompletedSecsRef.current = newCompletedTotal;
        setCurrentSessionSeconds(0);
        currentSessionSecondsRef.current = 0;
        setActiveWorkSeconds(newCompletedTotal);
        activeWorkSecondsRef.current = newCompletedTotal;
      }

      recordActivityLocationEvent({
        userId: targetUserId,
        eventType: logEventType,
        location,
        durationMinutes,
        notes: noteSuffix || `Checked out (${sessionWorkHrs.toFixed(2)}h session)`,
      });
    },
    [stopUserRunningTasks, recordActivityLocationEvent, currentUser?.id, systemSettings.timezone, systemSettings.timeFormat]
  );

  // Track user interactions across current tab AND other open browser tabs/windows via localStorage
  useEffect(() => {
    const syncActivityTimestamp = (ts: number, writeStorage: boolean) => {
      lastUserActivityRef.current = Math.max(lastUserActivityRef.current, ts);
      if (writeStorage && currentUser && typeof window !== 'undefined') {
        const key = `task_system_last_activity_${currentUser.id}`;
        const prevStored = Number(localStorage.getItem(key) || '0');
        if (ts - prevStored >= 2000) {
          localStorage.setItem(key, String(ts));
        }
        // Periodically sync lastActivityTimestamp (and live open session workHours if checked in) to DB (at most once per 60s)
        if (ts - lastDbActivitySyncRef.current >= 60000) {
          lastDbActivitySyncRef.current = ts;
          persist(`/api/users/${currentUser.id}`, 'PATCH', { lastActivityTimestamp: ts });
          if (currentUser.isLoggedIn) {
            const today = getTodayIsoInTimezone(systemSettings.timezone);
            const openRec =
              attendanceRef.current.find(a => a.userId === currentUser.id && a.date === today && !a.checkOut) ||
              attendanceRef.current.find(a => a.userId === currentUser.id && !a.checkOut);
            if (openRec) {
              const sessSecs = sessionStartMsRef.current
                ? Math.max(0, Math.floor((Date.now() - sessionStartMsRef.current) / 1000))
                : currentSessionSecondsRef.current;
              const liveHrs = Number((Math.max(sessSecs, Math.round((openRec.workHours || 0) * 3600)) / 3600).toFixed(4));
              persist(`/api/attendance/${openRec.id}`, 'PATCH', { workHours: liveHrs });
            }
          }
        }
      }
    };

    const handleActivity = () => {
      syncActivityTimestamp(Date.now(), true);
    };

    const handleStorage = (e: StorageEvent) => {
      if (currentUser && e.key === `task_system_last_activity_${currentUser.id}` && e.newValue) {
        const remoteTs = Number(e.newValue);
        if (!isNaN(remoteTs)) {
          lastUserActivityRef.current = Math.max(lastUserActivityRef.current, remoteTs);
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        handleActivity();
      }
    };

    // Initialize activity timestamp on login / mount
    if (currentUser && typeof window !== 'undefined') {
      const key = `task_system_last_activity_${currentUser.id}`;
      const existing = Number(localStorage.getItem(key) || '0');
      const now = Date.now();
      if (!existing || now - existing < 10 * 60 * 1000) {
        lastUserActivityRef.current = Math.max(now, existing);
        localStorage.setItem(key, String(lastUserActivityRef.current));
      } else {
        lastUserActivityRef.current = existing;
      }
    }

    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('mousedown', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('scroll', handleActivity, true);
    window.addEventListener('touchstart', handleActivity);
    window.addEventListener('click', handleActivity);
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('mousedown', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('scroll', handleActivity, true);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('click', handleActivity);
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [currentUser?.id]);

  // Window BeforeUnload Warning: Remind user to check out before closing browser window/tab
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isCheckedIn) {
        e.preventDefault();
        e.returnValue = 'You are currently Checked In. Please make sure to Check Out before closing the application.';
        return e.returnValue;
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isCheckedIn]);

  // 10-Minute Idle Auto Check-Out Tracker (across all open tabs/browsers) & Stop Running Tasks
  useEffect(() => {
    const autoCheckOutTimer = setInterval(() => {
      const now = new Date();

      // 1. Check 10-Minute Inactivity for the currently active logged-in user
      if (currentUser && isCheckedIn) {
        const TEN_MINUTES_MS = 10 * 60 * 1000;
        let latestActivity = lastUserActivityRef.current;
        if (typeof window !== 'undefined') {
          const sharedTs = Number(localStorage.getItem(`task_system_last_activity_${currentUser.id}`) || '0');
          if (!isNaN(sharedTs) && sharedTs > latestActivity) {
            latestActivity = sharedTs;
            lastUserActivityRef.current = sharedTs;
          }
        }
        const idleTime = Date.now() - latestActivity;
        if (idleTime >= TEN_MINUTES_MS) {
          performUserCheckOut(
            currentUser.id,
            'Auto checked out & running tasks stopped (10m inactivity)',
            'Timer auto-stopped due to 10m inactivity auto check-out',
            null,
            'AUTO_CHECKOUT'
          );

          addNotification({
            userId: currentUser.id,
            title: 'Auto Check-Out & Timer Stopped',
            message: 'You were automatically checked out and any running task was stopped due to 10 minutes of inactivity.',
            type: 'SYSTEM'
          });
          return;
        }
      }

      // 2. Global background safety check for any other checked-in user idle >= 10 mins at EOD windows
      const tzParts = getTimezoneClockParts(now, systemSettings.timezone);
      const hours = tzParts.hour;
      const minutes = tzParts.minute;
      const is9PMWindow = hours === 21 && minutes === 0;
      const is1130PMWindow = hours === 23 && minutes === 30;

      if (is9PMWindow || is1130PMWindow) {
        const twentyMinsAgo = Date.now() - 20 * 60 * 1000;
        users.forEach(u => {
          if (u.isLoggedIn && (u.lastActivityTimestamp || 0) < twentyMinsAgo) {
            performUserCheckOut(u.id, 'Auto checked out (EOD schedule)', 'Timer auto-stopped at EOD check-out', null, 'AUTO_CHECKOUT');
          }
        });
      }
    }, 5000); // Check every 5 seconds

    return () => clearInterval(autoCheckOutTimer);
  }, [currentUser, isCheckedIn, users, performUserCheckOut, addNotification]);

  // Live Timer Ticker (updates display every second without mutating task.loggedHours)
  useEffect(() => {
    const hasRunningTask = tasks.some(t => t.isTimerRunning);
    if (!isCheckedIn && !hasRunningTask) return;
    const interval = setInterval(() => {
      if (isCheckedIn) {
        if (sessionStartMsRef.current) {
          const sessSecs = Math.max(0, Math.floor((Date.now() - sessionStartMsRef.current) / 1000));
          setCurrentSessionSeconds(sessSecs);
          currentSessionSecondsRef.current = sessSecs;
          const totalToday = priorCompletedSecsRef.current + sessSecs;
          setActiveWorkSeconds(totalToday);
          activeWorkSecondsRef.current = totalToday;
        } else {
          setCurrentSessionSeconds(prev => {
            const next = prev + 1;
            currentSessionSecondsRef.current = next;
            return next;
          });
          setActiveWorkSeconds(prev => {
            const next = prev + 1;
            activeWorkSecondsRef.current = next;
            return next;
          });
        }
      }
      if (hasRunningTask) {
        setLiveClockTick(t => (t + 1) % 1000000);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isCheckedIn, tasks]);

  const toggleCheckIn = useCallback(async () => {
    if (!currentUser || isTogglingCheckInRef.current) return;
    isTogglingCheckInRef.current = true;
    beginProcessingRequest(!isCheckedIn ? 'Checking in...' : 'Checking out...');
    try {
      const now = new Date();
      const startMs = now.getTime();
      const today = getTodayIsoInTimezone(systemSettings.timezone, now);
      const nowTime = formatTimeInTimezone(now, systemSettings.timezone, { timeFormat: systemSettings.timeFormat });
      lastUserActivityRef.current = Date.now();
      if (typeof window !== 'undefined') {
        localStorage.setItem(`task_system_last_activity_${currentUser.id}`, String(Date.now()));
      }

      const deviceType = detectDeviceType();
      const isMobileTablet = isMobileOrTabletDevice(deviceType);
      const loc = await captureCurrentLocation({ timeoutMs: isMobileTablet ? 7500 : 2500 });

      if (!isCheckedIn) {
        // Enforce mandatory GPS on Check-In for non-SuperAdmin mobile/tablet users
        if (isMobileTablet && currentUser.role !== 'SUPER_ADMIN' && !loc.ok) {
          setActionAlert({
            title: 'Location Required for Check-In',
            message:
              loc.errorMessage ||
              'Check-In on mobile or tablet requires capturing your current GPS location. Please enable location permissions and try again.',
            severity: 'URGENT',
          });
          return;
        }

        setUsers(prev =>
          prev.map(u =>
            u.id === currentUser.id
              ? {
                  ...u,
                  isLoggedIn: true,
                  status: 'ONLINE',
                  checkInTime: nowTime,
                  checkOutTime: undefined,
                  lastActivityTimestamp: startMs
                }
              : u
          )
        );

        persist(`/api/users/${currentUser.id}`, 'PATCH', {
          isLoggedIn: true,
          status: 'ONLINE',
          checkInTime: nowTime,
          checkOutTime: null,
          lastActivityTimestamp: startMs,
        });

        const currentAttendance = attendanceRef.current;
        const hasEarlierToday = currentAttendance.some(a => a.userId === currentUser.id && a.date === today);
        const isLateCheckin = !hasEarlierToday && isCheckInLate(nowTime, systemSettings.morningPunchInThreshold, false);

        const completedTodaySecs = getCompletedSecondsForDay(currentUser.id, today, currentAttendance);
        priorCompletedSecsRef.current = completedTodaySecs;
        sessionStartMsRef.current = startMs;
        if (typeof window !== 'undefined') {
          localStorage.setItem(`task_system_session_start_${currentUser.id}`, String(startMs));
        }
        setCurrentSessionSeconds(0);
        currentSessionSecondsRef.current = 0;
        setActiveWorkSeconds(completedTodaySecs);
        activeWorkSecondsRef.current = completedTodaySecs;

        // Always create a NEW AttendanceRecord for every check-in session so multiple daily check-in/out entries are logged
        const newRecord: AttendanceRecord = {
          id: `att-${startMs}-${Math.random().toString(36).slice(2, 6)}`,
          userId: currentUser.id,
          date: today,
          checkIn: nowTime,
          workHours: 0,
          isLate: isLateCheckin,
          status: 'PRESENT',
          notes: hasEarlierToday
            ? 'Re-check-in session'
            : isLateCheckin
            ? 'Checked in after threshold (Late Flag)'
            : 'On-time checkin',
          checkInDevice: deviceType,
          checkInLat: loc.latitude ?? undefined,
          checkInLng: loc.longitude ?? undefined,
          checkInLocationLabel: loc.ok ? loc.locationLabel : undefined,
        };
        setAttendance(prev => [newRecord, ...prev]);
        persist('/api/attendance', 'POST', newRecord);

        await recordActivityLocationEvent({
          userId: currentUser.id,
          eventType: 'CHECK_IN',
          location: loc,
          notes: hasEarlierToday
            ? `Re-checked in on ${deviceType}`
            : isLateCheckin
            ? `Checked in on ${deviceType} (Late)`
            : `Checked in on ${deviceType}`,
        });
        showToast('Checked in successfully!', 'success');
      } else {
        // Automatically stop any running task owned by currentUser, then close the open check-in record
        performUserCheckOut(currentUser.id, undefined, 'Timer auto-stopped on check-out', loc, 'CHECK_OUT');
        showToast('Checked out successfully!', 'info');
      }
    } finally {
      endProcessingRequest();
      isTogglingCheckInRef.current = false;
    }
  }, [currentUser, isCheckedIn, systemSettings.morningPunchInThreshold, systemSettings.timezone, systemSettings.timeFormat, getCompletedSecondsForDay, performUserCheckOut, recordActivityLocationEvent, showToast]);

  const logout = useCallback(() => {
    if (currentUser) {
      const loginTs = typeof window !== 'undefined' ? Number(localStorage.getItem(`task_system_login_ts_${currentUser.id}`) || '0') : 0;
      const loginSessionMins = loginTs > 0 ? Math.max(1, Math.round((Date.now() - loginTs) / 60000)) : null;

      if (isCheckedIn) {
        performUserCheckOut(
          currentUser.id,
          'Auto checked out on logout',
          'Timer auto-stopped on automatic logout check-out',
          null,
          'CHECK_OUT'
        );
      }

      recordActivityLocationEvent({
        userId: currentUser.id,
        eventType: 'LOGOUT',
        durationMinutes: loginSessionMins,
        notes: isCheckedIn ? 'Logged out (auto check-out applied)' : 'Manual logout',
      });
    }
    setCurrentUserId(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('task_system_user_id');
    }
  }, [currentUser, isCheckedIn, performUserCheckOut, recordActivityLocationEvent]);

  // Check if a task owner (assignee) is currently checked in to the system
  const isTaskOwnerCheckedIn = useCallback((assigneeId: string): boolean => {
    const owner = users.find(u => u.id === assigneeId);
    if (owner?.isLoggedIn) return true;
    const todayStr = getTodayIsoInTimezone(systemSettings.timezone);
    return attendance.some(a => a.userId === assigneeId && a.date === todayStr && !a.checkOut);
  }, [users, attendance, systemSettings.timezone]);

  // Check-In requirement helper for Employee & Team Leader functions
  const requireCheckedInForAction = useCallback((actionName = 'use this function'): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'EMPLOYEE' || currentUser.role === 'TEAM_LEADER') {
      if (!currentUser.isLoggedIn) {
        setActionAlert({
          title: 'Check-In Required',
          message: `You must Check In first before you can ${actionName}. Please click "Check In Now" to unlock system functions.`,
          severity: 'URGENT',
        });
        return false;
      }
    }
    return true;
  }, [currentUser]);

  // For Employee & Team Leader: ONLY the Assignee or Assigned By (creatorId) can start or stop a task timer
  const canStartTaskTimer = useCallback((task: Task): boolean => {
    if (!currentUser || task.isTimerRunning || task.status === 'COMPLETED') return false;
    if (currentUser.role === 'SUPER_ADMIN') return false;
    if (currentUser.role === 'EMPLOYEE' || currentUser.role === 'TEAM_LEADER') {
      if (!currentUser.isLoggedIn) return false;
      return task.assigneeId === currentUser.id || task.creatorId === currentUser.id;
    }
    return task.assigneeId === currentUser.id || task.creatorId === currentUser.id;
  }, [currentUser]);

  const canStopTaskTimer = useCallback((task: Task): boolean => {
    if (!currentUser || !task.isTimerRunning || task.status === 'COMPLETED') return false;
    if (currentUser.role === 'EMPLOYEE' || currentUser.role === 'TEAM_LEADER') {
      if (!currentUser.isLoggedIn) return false;
      return task.assigneeId === currentUser.id || task.creatorId === currentUser.id;
    }
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR') {
      if (currentUser.id === task.assigneeId || currentUser.id === task.creatorId) return true;
      if (typeof window !== 'undefined') {
        const startedById = localStorage.getItem(`task_timer_starter_${task.id}`);
        if (startedById && startedById === currentUser.id) return true;
      }
      return !isTaskOwnerCheckedIn(task.assigneeId);
    }
    return false;
  }, [currentUser, isTaskOwnerCheckedIn]);

  const toggleTaskTimer = useCallback((taskId: string) => {
    if (!currentUser) return;
    lastUserActivityRef.current = Date.now();
    const todayStr = getTodayIsoInTimezone(systemSettings.timezone);

    const preTarget = tasks.find(t => t.id === taskId);
    if (!preTarget) return;
    const preWillStart = !preTarget.isTimerRunning;

    if (!requireCheckedInForAction(preWillStart ? 'start a task timer' : 'stop a task timer')) return;

    if (preWillStart && !canStartTaskTimer(preTarget)) {
      setActionAlert({
        title: 'Start Timer Restricted',
        message: 'Only the Assignee or the person who assigned the task (Assigned By) can start/stop this task.',
        severity: 'WARNING',
      });
      return;
    }

    if (!preWillStart && !canStopTaskTimer(preTarget)) {
      const owner = users.find(u => u.id === preTarget.assigneeId);
      setActionAlert({
        title: 'Stop Timer Restricted',
        message:
          currentUser.role === 'EMPLOYEE' || currentUser.role === 'TEAM_LEADER'
            ? 'Only the Assignee or the person who assigned the task (Assigned By) can start/stop this task.'
            : `Cannot stop timer: Task owner (${owner?.name || 'Employee'}) is currently Checked In.`,
        severity: 'WARNING',
      });
      return;
    }

    setTasks(prev => {
      const targetTask = prev.find(t => t.id === taskId);
      if (!targetTask) return prev;
      const willStart = !targetTask.isTimerRunning;

      // Never start a timer on a COMPLETED task or for Super Admin
      if (willStart && (currentUser.role === 'SUPER_ADMIN' || targetTask.status === 'COMPLETED')) {
        return prev;
      }

      if (typeof window !== 'undefined') {
        if (willStart) {
          localStorage.setItem(`task_timer_starter_${taskId}`, currentUser.id);
        } else {
          localStorage.removeItem(`task_timer_starter_${taskId}`);
        }
      }

      // If timer is being stopped by Super Admin / Team Leader / another user, notify the assignee (only if owner had started it)
      if (!willStart && currentUser.id !== targetTask.assigneeId) {
        const actorRole = currentUser.role === 'TEAM_LEADER' ? 'Team Leader' : currentUser.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Manager';
        addNotification({
          userId: targetTask.assigneeId,
          title: `Task Session Logged by ${actorRole}`,
          message: `${currentUser.name} (${currentUser.role.replace('_', ' ')}) stopped timer and logged work session on "${targetTask.title}".`,
          type: 'INFO',
          linkUrl: '/tasks'
        });
      }

      return prev.map(t => {
        if (t.id === taskId) {
          let updatedWorklogs = [...t.worklogs];
          let updatedLoggedHours = t.loggedHours;

          if (!willStart) {
            const startMs = t.activeTimerStart ? new Date(t.activeTimerStart).getTime() : Date.now() - 1000;
            const durationSec = Math.max(1, Math.round((Date.now() - startMs) / 1000));

            const isWorkedByOther = currentUser.id !== t.assigneeId;
            updatedWorklogs.unshift({
              id: `wl-${Date.now()}`,
              userId: currentUser.id,
              userName: isWorkedByOther ? `${currentUser.name} (${currentUser.role.replace('_', ' ')})` : currentUser.name,
              date: todayStr,
              startTime: formatTimeInTimezone(startMs, systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
              endTime: formatTimeInTimezone(new Date(), systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
              durationSeconds: durationSec,
              notes: isWorkedByOther ? `Work session by ${currentUser.name} (${currentUser.role.replace('_', ' ')})` : 'Live task work session'
            });
            const totalSecs = updatedWorklogs.reduce((acc, wl) => acc + (Number(wl.durationSeconds) || 0), 0);
            updatedLoggedHours = Number((totalSecs / 3600).toFixed(4));
          }

          const updated = {
            ...t,
            isTimerRunning: willStart,
            activeTimerStart: willStart ? new Date().toISOString() : undefined,
            loggedHours: updatedLoggedHours,
            status: (willStart ? 'IN_PROGRESS' : t.status) as Task['status'],
            worklogs: updatedWorklogs
          };

          persist(`/api/tasks/${taskId}`, 'PATCH', {
            isTimerRunning: updated.isTimerRunning,
            activeTimerStart: updated.activeTimerStart ?? null,
            loggedHours: updated.loggedHours,
            status: updated.status,
            worklogsJson: JSON.stringify(updatedWorklogs),
          });

          return updated;
        }

        // If another task started by/belonging to currentUser was running and we are starting this one, stop that other task
        const starterMatch = typeof window !== 'undefined' && localStorage.getItem(`task_timer_starter_${t.id}`) === currentUser.id;
        if (willStart && t.isTimerRunning && (t.assigneeId === currentUser.id || starterMatch)) {
          const startMs = t.activeTimerStart ? new Date(t.activeTimerStart).getTime() : Date.now() - 1000;
          const durationSec = Math.max(1, Math.round((Date.now() - startMs) / 1000));
          const updatedWorklogs = [
            {
              id: `wl-${Date.now()}`,
              userId: currentUser.id,
              userName: currentUser.name,
              date: todayStr,
              startTime: formatTimeInTimezone(startMs, systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
              endTime: formatTimeInTimezone(new Date(), systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
              durationSeconds: durationSec,
              notes: 'Timer auto-switched to new task'
            },
            ...t.worklogs
          ];
          const totalSecs = updatedWorklogs.reduce((acc, wl) => acc + (Number(wl.durationSeconds) || 0), 0);
          const updatedLoggedHours = Number((totalSecs / 3600).toFixed(4));
          if (typeof window !== 'undefined') {
            localStorage.removeItem(`task_timer_starter_${t.id}`);
          }

          persist(`/api/tasks/${t.id}`, 'PATCH', {
            isTimerRunning: false,
            activeTimerStart: null,
            loggedHours: updatedLoggedHours,
            worklogsJson: JSON.stringify(updatedWorklogs)
          });

          return {
            ...t,
            isTimerRunning: false,
            activeTimerStart: undefined,
            loggedHours: updatedLoggedHours,
            worklogs: updatedWorklogs
          };
        }

        return t;
      });
    });
  }, [currentUser, tasks, users, systemSettings.timezone, systemSettings.timeFormat, canStartTaskTimer, canStopTaskTimer, requireCheckedInForAction, addNotification]);

  // ── Task Actions ───────────────────────────────────────────────────────────
  const addTask = useCallback((taskData: Omit<Task, 'id' | 'createdAt' | 'worklogs' | 'loggedHours'>) => {
    if (!requireCheckedInForAction('create a task')) return;
    if (!currentUser) return;
    const newTask: Task = {
      ...taskData,
      id: `task-${Date.now()}`,
      createdAt: getTodayIsoInTimezone(systemSettings.timezone),
      loggedHours: 0,
      worklogs: [],
      attachments: taskData.attachments || [],
      isSoftDeleted: false
    };
    setTasks(prev => [newTask, ...prev]);
    persist('/api/tasks', 'POST', newTask);
    showToast(`Task "${newTask.title}" created successfully.`, 'success');
  }, [currentUser, systemSettings.timezone, showToast]);

  const assignTaskToTeam = useCallback((teamId: string, taskData: Omit<Task, 'id' | 'createdAt' | 'worklogs' | 'loggedHours' | 'assigneeId'>) => {
    if (!currentUser) return;
    const teamObj = teams.find(t => t.id === teamId);
    if (!teamObj) return;
    const createdAt = getTodayIsoInTimezone(systemSettings.timezone);

    const newTasks: Task[] = teamObj.memberIds.map((memId, idx) => ({
      ...taskData,
      id: `task-${Date.now()}-${idx}-${memId}`,
      assigneeId: memId,
      createdAt,
      loggedHours: 0,
      worklogs: [],
      attachments: taskData.attachments || [],
      isSoftDeleted: false
    }));

    setTasks(prev => [...newTasks, ...prev]);
    newTasks.forEach(t => persist('/api/tasks', 'POST', t));
  }, [currentUser, teams, systemSettings.timezone]);

  const assignTaskToAllMembers = useCallback((taskData: Omit<Task, 'id' | 'createdAt' | 'worklogs' | 'loggedHours' | 'assigneeId'>) => {
    if (!currentUser) return;
    const targetUsers = users.filter(u => u.role === 'EMPLOYEE' || u.role === 'TEAM_LEADER');
    const createdAt = getTodayIsoInTimezone(systemSettings.timezone);
    const newTasks: Task[] = targetUsers.map((u, idx) => ({
      ...taskData,
      id: `task-${Date.now()}-${idx}-${u.id}`,
      assigneeId: u.id,
      createdAt,
      loggedHours: 0,
      worklogs: [],
      attachments: taskData.attachments || [],
      isSoftDeleted: false
    }));

    setTasks(prev => [...newTasks, ...prev]);
    newTasks.forEach(t => persist('/api/tasks', 'POST', t));
  }, [currentUser, users, systemSettings.timezone]);

  const editTask = useCallback((taskId: string, updated: Partial<Task>): { success: boolean; message?: string } => {
    const target = tasks.find(t => t.id === taskId);
    if (!target) return { success: false, message: 'Task not found' };
    if (currentUser && !canEditTask(target, currentUser, teams)) {
      return { success: false, message: 'Tasks cannot be edited after starting or completion (unless by Super Admin).' };
    }
    setTasks(prev => prev.map(t => (t.id === taskId ? { ...t, ...updated } : t)));
    persist(`/api/tasks/${taskId}`, 'PATCH', {
      ...updated,
      worklogsJson: updated.worklogs ? JSON.stringify(updated.worklogs) : undefined,
      attachmentsJson: updated.attachments ? JSON.stringify(updated.attachments) : undefined
    });
    return { success: true };
  }, [tasks, currentUser, teams]);

  const deleteTask = useCallback((taskId: string): { success: boolean; message?: string } => {
    if (!currentUser) return { success: false, message: 'Not authenticated' };
    const task = tasks.find(t => t.id === taskId);
    if (!task) return { success: false, message: 'Task not found' };

    if (!canDeleteTask(task, currentUser, teams)) {
      if (task.status === 'COMPLETED') {
        return { success: false, message: 'Completed tasks can only be deleted by Super Admin.' };
      }
      const started = (task.loggedHours || 0) > 0 || (task.worklogs?.length || 0) > 0 || Boolean(task.isTimerRunning);
      if (started && task.assigneeId === currentUser.id) {
        return { success: false, message: 'Once a task has been started/used, only your Team Leader or Super Admin can delete it.' };
      }
      return { success: false, message: 'Permission denied to delete this task.' };
    }

    const softDeletedTask = {
      ...task,
      isSoftDeleted: true,
      softDeletedBy: currentUser.name,
      softDeletedRole: currentUser.role
    };
    setTasks(prev => prev.map(t => (t.id === taskId ? softDeletedTask : t)));
    persist(`/api/tasks/${taskId}`, 'PATCH', {
      isSoftDeleted: true,
      softDeletedBy: currentUser.name,
      softDeletedRole: currentUser.role
    });
    return { success: true, message: 'Task moved to Deleted Queue (retained for Super Admin audit).' };
  }, [currentUser, tasks, teams]);

  const restoreTask = useCallback((taskId: string) => {
    setTasks(prev =>
      prev.map(t => (t.id === taskId ? { ...t, isSoftDeleted: false, softDeletedBy: undefined, softDeletedRole: undefined } : t))
    );
    persist(`/api/tasks/${taskId}`, 'PATCH', {
      isSoftDeleted: false,
      softDeletedBy: null,
      softDeletedRole: null
    });
  }, []);

  const hardDeleteTask = useCallback((taskId: string) => {
    setTasks(prev => prev.filter(t => t.id !== taskId));
    persist(`/api/tasks/${taskId}`, 'DELETE');
  }, []);

  const deleteTaskWorklog = useCallback((taskId: string, worklogId: string) => {
    setTasks(prev =>
      prev.map(t => {
        if (t.id !== taskId) return t;
        const updatedWorklogs = t.worklogs.filter(w => w.id !== worklogId);
        const totalSecs = updatedWorklogs.reduce((acc, w) => acc + (w.durationSeconds || 0), 0);
        const loggedHours = Number((totalSecs / 3600).toFixed(2));
        persist(`/api/tasks/${taskId}`, 'PATCH', {
          worklogsJson: JSON.stringify(updatedWorklogs),
          loggedHours,
        });
        return { ...t, worklogs: updatedWorklogs, loggedHours };
      })
    );
  }, []);

  const deleteTaskAttachment = useCallback((taskId: string, attachmentId: string) => {
    setTasks(prev =>
      prev.map(t => {
        if (t.id !== taskId) return t;
        const updatedAttachments = (t.attachments || []).filter(a => a.id !== attachmentId);
        persist(`/api/tasks/${taskId}`, 'PATCH', {
          attachmentsJson: JSON.stringify(updatedAttachments),
        });
        return { ...t, attachments: updatedAttachments };
      })
    );
  }, []);

  const deleteAttendance = useCallback((recordId: string) => {
    setAttendance(prev => prev.filter(a => a.id !== recordId));
    persist(`/api/attendance/${recordId}`, 'DELETE');
  }, []);

  const sendTaskReminder = useCallback((taskId: string) => {
    if (!currentUser) return;
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const assignee = users.find(u => u.id === task.assigneeId);

    if (!canRemindTaskAssignee(task, currentUser, teams, assignee?.teamId)) {
      showToast("Only Super Admin or the assignee's Team Leader can send a task reminder.", 'error');
      return;
    }

    addNotification({
      userId: task.assigneeId,
      title: `Task Priority Reminder 🔔`,
      message: `${currentUser.name} requested immediate priority on task: "${task.title}" (Due: ${task.dueDate}).`,
      type: 'INFO',
      linkUrl: '/tasks',
      referenceId: task.id
    });

    // Also persist as a targeted SystemAlert so assignee receives reminder across sessions/devices
    const todayStr = getTodayIsoInTimezone(systemSettings.timezone);
    const alertPayload: SystemAlert = {
      id: `alt-rem-${Date.now()}`,
      title: `Task Reminder: ${task.title}`,
      message: `${currentUser.name} (${currentUser.role.replace('_', ' ')}) sent a priority reminder for "${task.title}" (Due: ${task.dueDate}).`,
      category: 'Task System',
      severity: 'WARNING',
      targetScope: 'USER',
      targetUserId: task.assigneeId,
      createdById: currentUser.id,
      createdByName: currentUser.name,
      createdByRole: currentUser.role,
      validUntil: task.dueDate && task.dueDate >= todayStr ? task.dueDate : todayStr,
      createdAt: todayStr,
    };
    setSystemAlerts(prev => [alertPayload, ...prev]);
    persist('/api/alerts', 'POST', alertPayload);
    showToast(`Reminder sent to ${assignee?.name || 'Assignee'}!`, 'success');
  }, [currentUser, tasks, users, teams, systemSettings.timezone, addNotification, showToast]);

  const updateTaskStatus = useCallback((taskId: string, status: Task['status']) => {
    const todayStr = getTodayIsoInTimezone(systemSettings.timezone);
    setTasks(prev =>
      prev.map(t => {
        if (t.id !== taskId) return t;
        // Completed tasks cannot be modified by owner or Team Leader (Super Admin only)
        if (t.status === 'COMPLETED' && currentUser?.role !== 'SUPER_ADMIN') {
          return t;
        }
        // If moving to COMPLETED while timer is running, stop the timer and record session log
        if (status === 'COMPLETED' && t.isTimerRunning) {
          const startMs = t.activeTimerStart ? new Date(t.activeTimerStart).getTime() : Date.now() - 1000;
          const durationSec = Math.max(1, Math.round((Date.now() - startMs) / 1000));
          const updatedWorklogs = [
            {
              id: `wl-${Date.now()}`,
              userId: currentUser?.id || t.assigneeId,
              userName: currentUser?.name || 'System',
              date: todayStr,
              startTime: formatTimeInTimezone(startMs, systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
              endTime: formatTimeInTimezone(new Date(), systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
              durationSeconds: durationSec,
              notes: 'Timer auto-stopped on task completion',
            },
            ...t.worklogs,
          ];
          const totalSecs = updatedWorklogs.reduce((acc, wl) => acc + (Number(wl.durationSeconds) || 0), 0);
          const updatedLoggedHours = Number((totalSecs / 3600).toFixed(4));
          persist(`/api/tasks/${taskId}`, 'PATCH', {
            status,
            isTimerRunning: false,
            activeTimerStart: null,
            loggedHours: updatedLoggedHours,
            worklogsJson: JSON.stringify(updatedWorklogs),
          });
          return {
            ...t,
            status,
            isTimerRunning: false,
            activeTimerStart: undefined,
            loggedHours: updatedLoggedHours,
            worklogs: updatedWorklogs,
          };
        }
        persist(`/api/tasks/${taskId}`, 'PATCH', { status });
        return { ...t, status };
      })
    );
  }, [currentUser]);

  // Helper for leave balance bucket key
  const getLeaveBalanceKey = (lt: LeaveType): 'paid' | 'sick' | 'casual' | 'compOff' | null => {
    if (lt === 'PAID' || lt === 'EMERGENCY' || lt === 'HALF_DAY') return 'paid';
    if (lt === 'COMP_OFF') return 'compOff';
    if (lt === 'SICK') return 'sick';
    if (lt === 'CASUAL') return 'casual';
    return null; // UNPAID doesn't deduct from paid/compOff buckets
  };

  // ── Leave Actions ──────────────────────────────────────────────────────────
  const applyLeave = useCallback((leaveData: Omit<LeaveApplication, 'id' | 'appliedOn' | 'status' | 'userId' | 'userName' | 'userRole'> & { workInAbsence?: string; userId?: string; status?: LeaveStatus; isEmergency?: boolean; isHalfDay?: boolean }) => {
    if (!currentUser) return;
    const targetUser = (leaveData.userId ? users.find(u => u.id === leaveData.userId) : currentUser) || currentUser;
    const initialStatus: LeaveStatus = leaveData.status || 'PENDING';

    const newLeave: LeaveApplication = {
      ...leaveData,
      id: `lv-${Date.now()}`,
      userId: targetUser.id,
      userName: targetUser.name,
      userRole: targetUser.role,
      status: initialStatus,
      appliedOn: getTodayIsoInTimezone(systemSettings.timezone),
      workInAbsence: leaveData.workInAbsence,
      isEmergency: leaveData.isEmergency || leaveData.leaveType === 'EMERGENCY',
      isHalfDay: leaveData.isHalfDay || leaveData.leaveType === 'HALF_DAY',
      approverId: initialStatus === 'APPROVED' ? currentUser.id : undefined,
      approverName: initialStatus === 'APPROVED' ? `${currentUser.name} (${currentUser.role.replace('_', ' ')})` : undefined,
    };

    setLeaveApplications(prev => [...prev, newLeave].sort((a, b) => a.startDate.localeCompare(b.startDate)));
    persist('/api/leaves', 'POST', newLeave);

    // If Super Admin created it directly as APPROVED, deduct user's balance immediately
    if (initialStatus === 'APPROVED') {
      const key = getLeaveBalanceKey(newLeave.leaveType);
      setUsers(uPrev =>
        uPrev.map(u => {
          if (u.id === targetUser.id) {
            const currentBalance = u.leaveBalance || { paid: 18, sick: 10, casual: 6, compOff: 0, used: 0 };
            const newBalance = {
              ...currentBalance,
              ...(key ? { [key]: Math.max(0, (currentBalance[key] || 0) - newLeave.days) } : {}),
              used: (currentBalance.used || 0) + newLeave.days,
            };
            persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
            return { ...u, leaveBalance: newBalance };
          }
          return u;
        })
      );
    }

    // Notify concerned Team Leader(s) if applicant belongs to any team
    const concernedTeams = teams.filter(
      t => t.id === targetUser.teamId || (Array.isArray(t.memberIds) && t.memberIds.includes(targetUser.id))
    );
    const leaderIds = Array.from(
      new Set(concernedTeams.map(t => t.leaderId).filter(lid => lid && lid !== targetUser.id))
    );

    leaderIds.forEach(lid => {
      const teamForLeader = concernedTeams.find(t => t.leaderId === lid);
      addNotification({
        userId: lid,
        teamId: teamForLeader?.id,
        title: `Leave Applied by ${targetUser.name}`,
        message: `${targetUser.name} applied for ${leaveData.days} day(s) ${leaveData.leaveType} leave (${leaveData.startDate} to ${leaveData.endDate}). Handover: ${leaveData.workInAbsence || 'Not specified'}.`,
        type: 'LEAVE_APPLIED',
        linkUrl: '/leaves',
        referenceId: newLeave.id
      });
    });

    // Always notify Super Admin unless already approved by Super Admin
    if (initialStatus === 'PENDING' || currentUser.role !== 'SUPER_ADMIN') {
      const teamNames = concernedTeams.map(t => t.name).join(', ');
      addNotification({
        userId: 'SUPER_ADMIN',
        targetRole: 'SUPER_ADMIN',
        title: `Leave Applied by ${targetUser.name}`,
        message: `${targetUser.name} (${teamNames || 'Individual Staff'}) applied for ${leaveData.days} day(s) ${leaveData.leaveType} leave (${leaveData.startDate} to ${leaveData.endDate}). Handover: ${leaveData.workInAbsence || 'Not specified'}.`,
        type: 'LEAVE_APPLIED',
        linkUrl: '/leaves',
        referenceId: newLeave.id
      });
    }
    showToast(`Leave application submitted for ${targetUser.name}.`, 'success');
  }, [currentUser, users, teams, addNotification, showToast]);

  const editLeave = useCallback((leaveId: string, updated: Partial<LeaveApplication>) => {
    setLeaveApplications(prev => {
      const existing = prev.find(l => l.id === leaveId);
      if (existing && existing.status === 'APPROVED') {
        const oldDays = existing.days;
        const newDays = updated.days !== undefined ? updated.days : oldDays;
        const oldKey = getLeaveBalanceKey(existing.leaveType);
        const newKey = getLeaveBalanceKey(updated.leaveType || existing.leaveType);

        if (oldDays !== newDays || oldKey !== newKey) {
          setUsers(uPrev =>
            uPrev.map(u => {
              if (u.id === existing.userId) {
                const bal = { ...(u.leaveBalance || { paid: 18, sick: 10, casual: 6, compOff: 0, used: 0 }) };
                if (oldKey) bal[oldKey] = (bal[oldKey] || 0) + oldDays;
                bal.used = Math.max(0, (bal.used || 0) - oldDays);
                if (newKey) bal[newKey] = Math.max(0, (bal[newKey] || 0) - newDays);
                bal.used = (bal.used || 0) + newDays;
                persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(bal) });
                return { ...u, leaveBalance: bal };
              }
              return u;
            })
          );
        }
      }
      const next = prev.map(l => (l.id === leaveId ? { ...l, ...updated } : l));
      return next.sort((a, b) => a.startDate.localeCompare(b.startDate));
    });
    persist(`/api/leaves/${leaveId}`, 'PATCH', updated);
  }, []);

  const reviewLeave = useCallback((leaveId: string, status: 'APPROVED' | 'REJECTED', reason?: string) => {
    if (!currentUser) return;
    const targetLeave = leaveApplications.find(l => l.id === leaveId);
    if (!targetLeave) return;

    const prevStatus = targetLeave.status;
    const key = getLeaveBalanceKey(targetLeave.leaveType);

    if (prevStatus !== 'APPROVED' && status === 'APPROVED') {
      setUsers(uPrev =>
        uPrev.map(u => {
          if (u.id === targetLeave.userId) {
            const currentBalance = u.leaveBalance || { paid: 18, sick: 10, casual: 6, compOff: 0, used: 0 };
            const newBalance = {
              ...currentBalance,
              ...(key ? { [key]: Math.max(0, (currentBalance[key] || 0) - targetLeave.days) } : {}),
              used: (currentBalance.used || 0) + targetLeave.days
            };
            persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
            return { ...u, leaveBalance: newBalance };
          }
          return u;
        })
      );
    } else if (prevStatus === 'APPROVED' && status === 'REJECTED') {
      setUsers(uPrev =>
        uPrev.map(u => {
          if (u.id === targetLeave.userId) {
            const currentBalance = u.leaveBalance || { paid: 18, sick: 10, casual: 6, compOff: 0, used: 0 };
            const newBalance = {
              ...currentBalance,
              ...(key ? { [key]: (currentBalance[key] || 0) + targetLeave.days } : {}),
              used: Math.max(0, (currentBalance.used || 0) - targetLeave.days)
            };
            persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
            return { ...u, leaveBalance: newBalance };
          }
          return u;
        })
      );
    }

    const approverLabel = `${currentUser.name} (${currentUser.role.replace('_', ' ')})`;
    setLeaveApplications(prev =>
      prev.map(l =>
        l.id === leaveId
          ? {
              ...l,
              status,
              rejectionReason: status === 'REJECTED' ? reason : undefined,
              approverId: currentUser.id,
              approverName: approverLabel
            }
          : l
      )
    );

    persist(`/api/leaves/${leaveId}`, 'PATCH', {
      status,
      rejectionReason: status === 'REJECTED' ? reason : null,
      approverId: currentUser.id,
      approverName: approverLabel,
    });

    // Clear pending action alerts for this leave & notify the requester user
    markNotificationsReadByRef(targetLeave.id);
    if (typeof window !== 'undefined') {
      localStorage.setItem(`leave_status_seen_${targetLeave.userId}_${targetLeave.id}`, status);
    }
    addNotification({
      userId: targetLeave.userId,
      title: `Leave Application ${status === 'APPROVED' ? 'Approved ✅' : 'Disapproved ❌'}`,
      message: `Your ${targetLeave.leaveType} leave application (${targetLeave.startDate} to ${targetLeave.endDate}) was ${status === 'APPROVED' ? 'approved' : 'disapproved'} by ${currentUser.name}.${reason ? ` Reason: ${reason}` : ''}`,
      type: 'LEAVE_STATUS',
      linkUrl: '/leaves',
      referenceId: targetLeave.id
    });
    showToast(`Leave application for ${targetLeave.userName} marked as ${status === 'APPROVED' ? 'Approved' : 'Disapproved'}.`, 'success');
  }, [currentUser, leaveApplications, addNotification, markNotificationsReadByRef, showToast]);

  const softDeleteLeave = useCallback((leaveId: string) => {
    if (!currentUser) return;
    setLeaveApplications(prev =>
      prev.map(l => (l.id === leaveId ? { ...l, isSoftDeleted: true, softDeletedBy: currentUser.name } : l))
    );
    persist(`/api/leaves/${leaveId}`, 'PATCH', { isSoftDeleted: true, softDeletedBy: currentUser.name });
  }, [currentUser]);

  const hardDeleteLeave = useCallback((leaveId: string) => {
    setLeaveApplications(prev => {
      const target = prev.find(l => l.id === leaveId);
      if (target && target.status === 'APPROVED') {
        const key = getLeaveBalanceKey(target.leaveType);
        setUsers(uPrev =>
          uPrev.map(u => {
            if (u.id === target.userId) {
              const currentBalance = u.leaveBalance || { paid: 18, sick: 10, casual: 6, compOff: 0, used: 0 };
              const newBalance = {
                ...currentBalance,
                ...(key ? { [key]: (currentBalance[key] || 0) + target.days } : {}),
                used: Math.max(0, (currentBalance.used || 0) - target.days),
              };
              persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
              return { ...u, leaveBalance: newBalance };
            }
            return u;
          })
        );
      }
      return prev.filter(l => l.id !== leaveId);
    });
    persist(`/api/leaves/${leaveId}`, 'DELETE');
  }, []);

  const addPaidLeaveCredit = useCallback((userIds: string[], days: number, reason: string, validFrom?: string, validTo?: string) => {
    if (!currentUser || userIds.length === 0) return;
    const nowIso = new Date().toISOString();
    const newEntries: PaidLeaveCredit[] = userIds.map(uid => {
      const u = users.find(x => x.id === uid);
      return {
        id: `plc-${Date.now()}-${uid}`,
        userId: uid,
        userName: u?.name || uid,
        days: Number(days),
        reason,
        validFrom: validFrom || '',
        validTo: validTo || '',
        creditedBy: `${currentUser.name} (${currentUser.role.replace('_', ' ')})`,
        creditedAt: nowIso
      };
    });

    setPaidLeaveCredits(prev => [...newEntries, ...prev]);
    persist('/api/paid-leave-credits', 'POST', { entries: newEntries });

    setUsers(prev =>
      prev.map(u => {
        if (userIds.includes(u.id)) {
          const newBalance = { ...u.leaveBalance, paid: (u.leaveBalance?.paid || 0) + Number(days) };
          persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
          return { ...u, leaveBalance: newBalance };
        }
        return u;
      })
    );

    userIds.forEach(uid => {
      addNotification({
        userId: uid,
        title: `Paid Leave Credited (+${days} Days)`,
        message: `${days} paid leave day(s) credited to your account by ${currentUser.name}. Reason: ${reason}`,
        type: 'INFO',
        linkUrl: '/leaves'
      });
    });

    showToast(`Credited +${days} Paid Leave day(s) to ${userIds.length} employee(s).`, 'success');
  }, [currentUser, users, addNotification, showToast]);

  const editPaidLeaveCredit = useCallback((creditId: string, updatedData: { days: number; reason: string; validFrom?: string; validTo?: string }) => {
    const target = paidLeaveCredits.find(c => c.id === creditId);
    if (!target) return;
    const daysDiff = Number(updatedData.days) - target.days;

    if (daysDiff !== 0) {
      setUsers(uPrev =>
        uPrev.map(u => {
          if (u.id === target.userId) {
            const newBalance = { ...u.leaveBalance, paid: Math.max(0, (u.leaveBalance?.paid || 0) + daysDiff) };
            persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
            return { ...u, leaveBalance: newBalance };
          }
          return u;
        })
      );
    }

    setPaidLeaveCredits(prev => prev.map(c => (c.id === creditId ? { ...c, ...updatedData, days: Number(updatedData.days) } : c)));
    persist(`/api/paid-leave-credits/${creditId}`, 'PATCH', updatedData);
    showToast('Paid leave credit updated successfully.', 'success');
  }, [paidLeaveCredits, showToast]);

  const deletePaidLeaveCredit = useCallback((creditId: string) => {
    const target = paidLeaveCredits.find(c => c.id === creditId);
    if (target) {
      setUsers(uPrev =>
        uPrev.map(u => {
          if (u.id === target.userId) {
            const newBalance = { ...u.leaveBalance, paid: Math.max(0, (u.leaveBalance?.paid || 0) - target.days) };
            persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
            return { ...u, leaveBalance: newBalance };
          }
          return u;
        })
      );
    }
    setPaidLeaveCredits(prev => prev.filter(c => c.id !== creditId));
    persist(`/api/paid-leave-credits/${creditId}`, 'DELETE');
    showToast('Paid leave credit deleted.', 'info');
  }, [paidLeaveCredits, showToast]);

  const submitCompOff = useCallback((requestData: Omit<CompOffRequest, 'id' | 'requestedOn' | 'status' | 'userId' | 'userName'> & { userId?: string; userName?: string; convertedDays?: number; status?: 'PENDING' | 'APPROVED_BY_TL' | 'APPROVED' | 'REJECTED' }) => {
    if (!currentUser) return;
    const targetUser = requestData.userId ? users.find(u => u.id === requestData.userId) : currentUser;
    const applicantId = targetUser?.id || currentUser.id;
    const applicantName = targetUser?.name || currentUser.name;

    const newReq: CompOffRequest = {
      id: `co-${Date.now()}`,
      userId: applicantId,
      userName: applicantName,
      workDate: requestData.workDate,
      hoursWorked: requestData.hoursWorked,
      reason: requestData.reason,
      projectWorkedOn: requestData.projectWorkedOn,
      status: requestData.status || 'PENDING',
      convertedDays: requestData.convertedDays !== undefined ? requestData.convertedDays : (Math.floor(requestData.hoursWorked / 8) || 1),
      requestedOn: getTodayIsoInTimezone(systemSettings.timezone)
    };

    setCompOffRequests(prev => [newReq, ...prev]);
    persist('/api/comp-off', 'POST', newReq);

    // Notify concerned Team Leader(s) & Super Admin
    const concernedTeams = teams.filter(
      t => t.id === targetUser?.teamId || (Array.isArray(t.memberIds) && t.memberIds.includes(applicantId))
    );
    const leaderIds = Array.from(
      new Set(concernedTeams.map(t => t.leaderId).filter(lid => lid && lid !== applicantId))
    );

    leaderIds.forEach(lid => {
      const teamForLeader = concernedTeams.find(t => t.leaderId === lid);
      addNotification({
        userId: lid,
        teamId: teamForLeader?.id,
        title: `Comp-Off Claim from ${applicantName}`,
        message: `${applicantName} submitted a Comp-Off claim for ${requestData.workDate} (${requestData.hoursWorked} hrs).`,
        type: 'COMP_OFF',
        linkUrl: '/leaves',
        referenceId: newReq.id
      });
    });

    if (newReq.status === 'PENDING' || newReq.status === 'APPROVED_BY_TL' || currentUser.role !== 'SUPER_ADMIN') {
      addNotification({
        userId: 'SUPER_ADMIN',
        targetRole: 'SUPER_ADMIN',
        title: `Comp-Off Claim from ${applicantName}`,
        message: `${applicantName} submitted a Comp-Off claim for ${requestData.workDate} (${requestData.hoursWorked} hrs / ${newReq.convertedDays} day(s) credit).`,
        type: 'COMP_OFF',
        linkUrl: '/leaves',
        referenceId: newReq.id
      });
    }
    showToast(`Comp-Off claim submitted for ${applicantName}.`, 'success');
  }, [currentUser, users, teams, addNotification, showToast]);

  const reviewCompOff = useCallback((requestId: string, status: 'PENDING' | 'APPROVED_BY_TL' | 'APPROVED' | 'REJECTED') => {
    if (!currentUser) return;
    const targetCo = compOffRequests.find(co => co.id === requestId);
    if (!targetCo) return;

    if (targetCo.status !== 'APPROVED' && status === 'APPROVED') {
      setUsers(uPrev =>
        uPrev.map(u => {
          if (u.id === targetCo.userId) {
            const newBalance = { ...u.leaveBalance, compOff: (u.leaveBalance?.compOff || 0) + targetCo.convertedDays };
            persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
            return { ...u, leaveBalance: newBalance };
          }
          return u;
        })
      );
    }

    setCompOffRequests(prev =>
      prev.map(co => (co.id === requestId ? { ...co, status, verifiedBy: currentUser.name } : co))
    );

    persist(`/api/comp-off/${requestId}`, 'PATCH', { status, verifiedBy: currentUser.name });

    // Clear prior pending notification when finalized & notify the applicant user
    if (status === 'APPROVED' || status === 'REJECTED') {
      markNotificationsReadByRef(targetCo.id);
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem(`compoff_status_seen_${targetCo.userId}_${targetCo.id}`, status);
    }
    addNotification({
      userId: targetCo.userId,
      title: `Comp-Off Request ${status === 'APPROVED' ? 'Approved ✅' : status === 'REJECTED' ? 'Disapproved ❌' : 'Recommended by TL'}`,
      message: `Your Comp-Off request for ${targetCo.workDate} was updated to "${status.replace(/_/g, ' ')}" by ${currentUser.name}.`,
      type: 'COMP_OFF',
      linkUrl: '/leaves',
      referenceId: targetCo.id
    });
    showToast(`Comp-Off claim for ${targetCo.userName} updated to ${status.replace(/_/g, ' ')}.`, 'success');
  }, [currentUser, compOffRequests, addNotification, markNotificationsReadByRef, showToast]);

  const editCompOff = useCallback((compOffId: string, updatedData: Partial<CompOffRequest>) => {
    setCompOffRequests(prev => {
      const target = prev.find(c => c.id === compOffId);
      if (!target) return prev;

      const updated = { ...target, ...updatedData };
      if (updatedData.convertedDays !== undefined && target.status === 'APPROVED') {
        const daysDiff = Number(updatedData.convertedDays) - target.convertedDays;
        if (daysDiff !== 0) {
          setUsers(uPrev =>
            uPrev.map(u => {
              if (u.id === target.userId) {
                const newBalance = { ...u.leaveBalance, compOff: Math.max(0, (u.leaveBalance?.compOff || 0) + daysDiff) };
                persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
                return { ...u, leaveBalance: newBalance };
              }
              return u;
            })
          );
        }
      }

      persist(`/api/comp-off/${compOffId}`, 'PATCH', updatedData);
      return prev.map(c => (c.id === compOffId ? updated : c));
    });
  }, []);

  const deleteCompOff = useCallback((compOffId: string) => {
    setCompOffRequests(prev => {
      const target = prev.find(c => c.id === compOffId);
      if (!target) return prev;

      if (target.status === 'APPROVED') {
        setUsers(uPrev =>
          uPrev.map(u => {
            if (u.id === target.userId) {
              const newBalance = { ...u.leaveBalance, compOff: Math.max(0, (u.leaveBalance?.compOff || 0) - target.convertedDays) };
              persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(newBalance) });
              return { ...u, leaveBalance: newBalance };
            }
            return u;
          })
        );
      }

      persist(`/api/comp-off/${compOffId}`, 'DELETE');
      return prev.filter(c => c.id !== compOffId);
    });
  }, []);

  // ── Admin / Master Actions ─────────────────────────────────────────────────
  const updateSystemSettings = useCallback((newSettings: Partial<SystemSettings>) => {
    setSystemSettings(prev => {
      const merged = { ...prev, ...newSettings };
      setActiveSystemTimezone(merged.timezone);
      persist('/api/settings', 'POST', merged);
      return merged;
    });
  }, []);

  const addLeaveRule = useCallback((rule: Omit<LeaveRule, 'id'>) => {
    const newRule = { ...rule, id: `rule-${Date.now()}` };
    setLeaveRules(prev => [...prev, newRule]);
    persist('/api/leave-rules', 'POST', newRule);
  }, []);

  const deleteLeaveRule = useCallback((ruleId: string) => {
    setLeaveRules(prev => prev.filter(r => r.id !== ruleId));
    persist(`/api/leave-rules/${ruleId}`, 'DELETE');
  }, []);

  const addProjectType = useCallback((type: Omit<ProjectTypeMaster, 'id'>) => {
    const newType = { ...type, id: `pt-${Date.now()}` };
    setProjectTypes(prev => [...prev, newType]);
    persist('/api/project-types', 'POST', newType);
  }, []);

  const editProjectType = useCallback((typeId: string, updated: Partial<ProjectTypeMaster>) => {
    setProjectTypes(prev => prev.map(pt => (pt.id === typeId ? { ...pt, ...updated } : pt)));
    persist(`/api/project-types/${typeId}`, 'PATCH', updated);
  }, []);

  const deleteProjectType = useCallback((typeId: string): { success: boolean; message?: string } => {
    const isUsed = projects.some(p => p.typeId === typeId);
    if (isUsed && currentUser?.role !== 'SUPER_ADMIN') {
      return { success: false, message: 'Cannot delete Project Type because it is assigned to existing projects.' };
    }
    setProjectTypes(prev => prev.filter(pt => pt.id !== typeId));
    persist(`/api/project-types/${typeId}`, 'DELETE');
    return { success: true, message: 'Project Type deleted successfully.' };
  }, [projects, currentUser]);

  const addTaskType = useCallback((type: Omit<TaskTypeMaster, 'id'>) => {
    const newType = { ...type, id: `tt-${Date.now()}` };
    setTaskTypes(prev => [...prev, newType]);
    persist('/api/task-types', 'POST', newType);
  }, []);

  const editTaskType = useCallback((typeId: string, updated: Partial<TaskTypeMaster>) => {
    setTaskTypes(prev => prev.map(tt => (tt.id === typeId ? { ...tt, ...updated } : tt)));
    persist(`/api/task-types/${typeId}`, 'PATCH', updated);
  }, []);

  const deleteTaskType = useCallback((typeId: string): { success: boolean; message?: string } => {
    const isUsed = tasks.some(t => t.typeId === typeId && !t.isSoftDeleted);
    if (isUsed && currentUser?.role !== 'SUPER_ADMIN') {
      return { success: false, message: 'Cannot delete Task Type because it is assigned to existing tasks.' };
    }
    setTaskTypes(prev => prev.filter(tt => tt.id !== typeId));
    persist(`/api/task-types/${typeId}`, 'DELETE');
    return { success: true, message: 'Task Type deleted successfully.' };
  }, [tasks, currentUser]);

  const addTeam = useCallback(async (teamData: Omit<Team, 'id'>) => {
    beginProcessingRequest('Creating team...');
    try {
      const newTeam = { id: `team-${Date.now()}`, ...teamData };
      const res = await fetch('/api/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newTeam)
      });
      if (res.ok) {
        setTeams(prev => [...prev, newTeam]);
        showToast(`Team "${newTeam.name}" created successfully.`, 'success');
      } else {
        showToast('Failed to create team.', 'error');
      }
    } catch (err) {
      console.error('Failed to add team:', err);
      showToast('Failed to create team.', 'error');
    } finally {
      endProcessingRequest();
    }
  }, [showToast]);

  const updateTeam = useCallback(async (id: string, data: Partial<Omit<Team, 'id'>>) => {
    beginProcessingRequest('Updating team...');
    try {
      const res = await fetch(`/api/teams/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (res.ok) {
        const { team } = await res.json();
        setTeams(prev => prev.map(t => (t.id === id ? team : t)));
        showToast(`Team "${team?.name || ''}" updated successfully.`, 'success');
      } else {
        showToast('Failed to update team.', 'error');
      }
    } catch (err) {
      console.error('Failed to update team:', err);
      showToast('Failed to update team.', 'error');
    } finally {
      endProcessingRequest();
    }
  }, [showToast]);

  const deleteTeam = useCallback((teamId: string) => {
    setTeams(prev => prev.filter(t => t.id !== teamId));
    setUsers(prev =>
      prev.map(u => (u.teamId === teamId ? { ...u, teamId: undefined } : u))
    );
    persist(`/api/teams/${teamId}`, 'DELETE');
  }, []);

  const addProject = useCallback((proj: Omit<Project, 'id' | 'progress'>) => {
    const newProject: Project = {
      ...proj,
      id: `proj-${Date.now()}`,
      progress: 0,
      assignedUserIds: proj.assignedUserIds || [],
      documents: proj.documents || [],
      startDate: proj.startDate || '',
      endDate: proj.endDate || proj.deadline || '',
      completionDate: proj.status === 'COMPLETED' ? (proj.completionDate || getTodayIsoInTimezone(systemSettings.timezone)) : '',
      description: proj.description || '',
      estimatedHours: proj.estimatedHours || 0,
      assignmentType: proj.assignmentType || 'TEAM',
      teamId: proj.teamId || '',
      clientName: proj.clientName || '',
      budget: proj.budget || 0,
      status: proj.status || 'NOT_STARTED',
      createdById: proj.createdById || currentUser?.id || '',
      createdByName: proj.createdByName || currentUser?.name || '',
      createdByRole: proj.createdByRole || currentUser?.role || '',
    };
    setProjects(prev => [...prev, newProject]);
    persist('/api/projects', 'POST', newProject);
    showToast(`Project "${newProject.name}" created successfully.`, 'success');
  }, [currentUser, showToast]);

  const addProgressReport = useCallback((reportData: Omit<ProgressReport, 'id' | 'submittedAt'>) => {
    const newReport: ProgressReport = {
      ...reportData,
      id: `pr-${Date.now()}`,
      submittedAt: getTodayIsoInTimezone(systemSettings.timezone),
      status: reportData.status || 'SUBMITTED',
      adminFeedback: reportData.adminFeedback || '',
    };
    setProgressReports(prev => [newReport, ...prev]);
    persist('/api/progress-reports', 'POST', newReport);

    addNotification({
      userId: 'ALL',
      targetRole: 'SUPER_ADMIN',
      title: 'Quarterly Progress Review Submitted',
      message: `${newReport.reviewerName} (${newReport.reviewerRole.replace('_', ' ')}) has submitted a 3-month progress evaluation for ${newReport.employeeName} (${newReport.period}).`,
      type: 'INFO',
      linkUrl: '/reports'
    });
  }, [addNotification]);

  const updateProgressReport = useCallback((id: string, updated: Partial<ProgressReport>) => {
    setProgressReports(prev =>
      prev.map(r => {
        if (r.id === id) {
          const merged = { ...r, ...updated };
          persist(`/api/progress-reports/${id}`, 'PATCH', merged);
          return merged;
        }
        return r;
      })
    );
  }, []);

  const deleteProgressReport = useCallback((id: string) => {
    setProgressReports(prev => prev.filter(r => r.id !== id));
    persist(`/api/progress-reports/${id}`, 'DELETE');
  }, []);

  const editProject = useCallback((projectId: string, updated: Partial<Project>) => {
    setProjects(prev =>
      prev.map(p => {
        if (p.id === projectId) {
          const newStatus = updated.status !== undefined ? updated.status : p.status;
          let completionDate = updated.completionDate !== undefined ? updated.completionDate : p.completionDate;
          if (newStatus === 'COMPLETED' && !completionDate) {
            completionDate = getTodayIsoInTimezone(systemSettings.timezone);
          } else if (newStatus !== 'COMPLETED' && updated.status !== undefined && updated.completionDate === undefined) {
            completionDate = '';
          }
          const merged: Project = {
            ...p,
            ...updated,
            status: newStatus,
            completionDate,
          };
          persist(`/api/projects/${projectId}`, 'PATCH', merged);
          return merged;
        }
        return p;
      })
    );
  }, []);

  const deleteProject = useCallback((projectId: string): { success: boolean; message?: string } => {
    setProjects(prev => prev.filter(p => p.id !== projectId));
    persist(`/api/projects/${projectId}`, 'DELETE');
    return { success: true, message: 'Project deleted successfully.' };
  }, []);

  const addCustomRole = useCallback((role: Omit<CustomRole, 'id' | 'createdDate'>) => {
    const newRole = { ...role, id: `role-${Date.now()}`, createdDate: getTodayIsoInTimezone(systemSettings.timezone) };
    setCustomRoles(prev => [...prev, newRole]);
    persist('/api/custom-roles', 'POST', newRole);
  }, [systemSettings.timezone]);

  const editCustomRole = useCallback((roleId: string, updated: Omit<CustomRole, 'id' | 'createdDate'>) => {
    setCustomRoles(prev => prev.map(r => (r.id === roleId ? { ...r, ...updated } : r)));
    persist(`/api/custom-roles/${roleId}`, 'PATCH', updated);
  }, []);

  const deleteCustomRole = useCallback((roleId: string) => {
    setCustomRoles(prev => prev.filter(r => r.id !== roleId));
    persist(`/api/custom-roles/${roleId}`, 'DELETE');
  }, []);

  const addUser = useCallback((userData: Omit<UserProfile, 'id' | 'status' | 'isLoggedIn' | 'documents' | 'leaveBalance' | 'emergencyContacts'> & { password?: string }) => {
    const allottedEmpId = (userData.employeeId || '').trim().toUpperCase() || getNextEmployeeId(users);
    const newUser: UserProfile = {
      employeeId: allottedEmpId,
      name: userData.name,
      email: userData.email,
      title: userData.title,
      role: userData.role,
      customRoleId: userData.customRoleId,
      teamId: userData.teamId,
      phone: userData.phone,
      address: userData.address,
      birthDate: userData.birthDate,
      joiningDate: userData.joiningDate,
      avatar: userData.avatar,
      salary: userData.salary,
      id: `user-${Date.now()}`,
      status: 'OFFLINE',
      isLoggedIn: false,
      documents: [],
      emergencyContacts: [],
      leaveBalance: { paid: 18, sick: 10, casual: 6, compOff: 0, used: 0 }
    };
    setUsers(prev => [...prev, newUser]);
    persist('/api/users', 'POST', { ...newUser, password: userData.password || 'admin123' });
  }, [users]);

  const updateUser = useCallback((userId: string, data: Partial<UserProfile> & { password?: string }) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, ...data } : u));
    // Build the API payload
    const payload: Record<string, unknown> = {};
    if (data.employeeId !== undefined) payload.employeeId = data.employeeId;
    if (data.email !== undefined) payload.email = data.email;
    if (data.name !== undefined) payload.name = data.name;
    if (data.title !== undefined) payload.title = data.title;
    if (data.role !== undefined) payload.role = data.role;
    if (data.customRoleId !== undefined) payload.customRoleId = data.customRoleId;
    if (data.phone !== undefined) payload.phone = data.phone;
    if (data.address !== undefined) payload.address = data.address;
    if (data.birthDate !== undefined) payload.birthDate = data.birthDate;
    if (data.joiningDate !== undefined) payload.joiningDate = data.joiningDate;
    if (data.avatar !== undefined) payload.avatar = data.avatar;
    if (data.teamId !== undefined) payload.teamId = data.teamId;
    if (data.salary !== undefined) payload.salaryJson = JSON.stringify(data.salary);
    if (data.documents !== undefined) payload.documentsJson = JSON.stringify(data.documents);
    if (data.leaveBalance !== undefined) payload.leaveBalanceJson = JSON.stringify(data.leaveBalance);
    if (data.emergencyContacts !== undefined) payload.emergencyContactsJson = JSON.stringify(data.emergencyContacts);
    if (data.password !== undefined) payload.password = data.password;
    persist(`/api/users/${userId}`, 'PATCH', payload);
  }, []);

  const deleteUser = useCallback((userId: string) => {
    setUsers(prev => prev.filter(u => u.id !== userId));
    setTeams(prev =>
      prev.map(t => {
        const currentMembers = Array.isArray(t.memberIds) ? t.memberIds : [];
        if (currentMembers.includes(userId)) {
          const updatedMembers = currentMembers.filter(id => id !== userId);
          persist(`/api/teams/${t.id}`, 'PATCH', { memberIds: updatedMembers });
          return { ...t, memberIds: updatedMembers };
        }
        return t;
      })
    );
    persist(`/api/users/${userId}`, 'DELETE');
  }, []);

  const addDocument = useCallback((userId: string, docData: Omit<UserDocument, 'id' | 'uploadDate'>) => {
    const newDoc: UserDocument = {
      ...docData,
      status: currentUser?.role === 'SUPER_ADMIN' ? (docData.status || 'PENDING') : 'PENDING',
      id: `doc-${Date.now()}`,
      uploadDate: getTodayIsoInTimezone(systemSettings.timezone)
    };
    setUsers(prev =>
      prev.map(u => {
        if (u.id === userId) {
          const updatedDocs = [newDoc, ...(u.documents || [])];
          persist(`/api/users/${userId}`, 'PATCH', { documentsJson: JSON.stringify(updatedDocs) });
          return { ...u, documents: updatedDocs };
        }
        return u;
      })
    );
    showToast(`Document "${docData.name}" added successfully.`, 'success');
  }, [currentUser?.role, showToast]);

  const editDocument = useCallback((userId: string, docId: string, updated: Partial<UserDocument>) => {
    const targetUser = users.find(u => u.id === userId);
    const existingDoc = targetUser?.documents?.find(d => d.id === docId);
    if (existingDoc?.status === 'VERIFIED' && currentUser?.role !== 'SUPER_ADMIN') {
      showToast('Confirmed documents cannot be edited. Contact Super Admin.', 'error');
      return;
    }
    setUsers(prev =>
      prev.map(u => {
        if (u.id === userId) {
          const safeUpdate = currentUser?.role === 'SUPER_ADMIN' ? updated : { ...updated, status: existingDoc?.status || 'PENDING' };
          const updatedDocs = (u.documents || []).map(d => (d.id === docId ? { ...d, ...safeUpdate } : d));
          persist(`/api/users/${userId}`, 'PATCH', { documentsJson: JSON.stringify(updatedDocs) });
          return { ...u, documents: updatedDocs };
        }
        return u;
      })
    );
    showToast('Document updated successfully.', 'success');
  }, [users, currentUser?.role, showToast]);

  const deleteDocument = useCallback((userId: string, docId: string) => {
    const targetUser = users.find(u => u.id === userId);
    const existingDoc = targetUser?.documents?.find(d => d.id === docId);
    if (existingDoc?.status === 'VERIFIED' && currentUser?.role !== 'SUPER_ADMIN') {
      showToast('Confirmed documents cannot be deleted.', 'error');
      return;
    }
    setUsers(prev =>
      prev.map(u => {
        if (u.id === userId) {
          const updatedDocs = (u.documents || []).filter(d => d.id !== docId);
          persist(`/api/users/${userId}`, 'PATCH', { documentsJson: JSON.stringify(updatedDocs) });
          return { ...u, documents: updatedDocs };
        }
        return u;
      })
    );
    showToast('Document deleted.', 'info');
  }, [users, currentUser?.role, showToast]);

  const verifyDocument = useCallback((userId: string, docId: string, status: DocumentStatus, notes?: string) => {
    if (!currentUser || currentUser.role !== 'SUPER_ADMIN') return;
    setUsers(prev =>
      prev.map(u => {
        if (u.id === userId) {
          const updatedDocs = (u.documents || []).map(d =>
            d.id === docId ? { ...d, status, verifiedBy: currentUser.name, notes } : d
          );
          persist(`/api/users/${userId}`, 'PATCH', { documentsJson: JSON.stringify(updatedDocs) });
          return { ...u, documents: updatedDocs };
        }
        return u;
      })
    );
    showToast(`Document status updated to ${status}.`, 'success');
  }, [currentUser, showToast]);

  // ── Team Member & Leader Management ────────────────────────────────────────
  const addTeamMembers = useCallback((teamId: string, memberIdsToAdd: string[]) => {
    setTeams(prev =>
      prev.map(t => {
        if (t.id === teamId) {
          const currentMembers = Array.isArray(t.memberIds) ? t.memberIds : [];
          const uniqueMembers = Array.from(new Set([...currentMembers, ...memberIdsToAdd]));
          persist(`/api/teams/${teamId}`, 'PATCH', { memberIds: uniqueMembers });
          return { ...t, memberIds: uniqueMembers };
        }
        return t;
      })
    );
    // Update teamId on each user
    setUsers(prev =>
      prev.map(u => {
        if (memberIdsToAdd.includes(u.id)) {
          persist(`/api/users/${u.id}`, 'PATCH', { teamId });
          return { ...u, teamId };
        }
        return u;
      })
    );
  }, []);

  const removeTeamMember = useCallback((teamId: string, memberId: string) => {
    setTeams(prev =>
      prev.map(t => {
        if (t.id === teamId) {
          const currentMembers = Array.isArray(t.memberIds) ? t.memberIds : [];
          const updatedMembers = currentMembers.filter(id => id !== memberId);
          persist(`/api/teams/${teamId}`, 'PATCH', { memberIds: updatedMembers });
          return { ...t, memberIds: updatedMembers };
        }
        return t;
      })
    );
    setUsers(prev =>
      prev.map(u => {
        if (u.id === memberId && u.teamId === teamId) {
          persist(`/api/users/${u.id}`, 'PATCH', { teamId: null });
          return { ...u, teamId: undefined };
        }
        return u;
      })
    );
  }, []);

  const changeTeamLeader = useCallback((teamId: string, newLeaderId: string) => {
    setTeams(prev =>
      prev.map(t => {
        if (t.id === teamId) {
          const currentMembers = Array.isArray(t.memberIds) ? t.memberIds : [];
          const uniqueMembers = Array.from(new Set([...currentMembers, newLeaderId]));
          persist(`/api/teams/${teamId}`, 'PATCH', { leaderId: newLeaderId, memberIds: uniqueMembers });
          return { ...t, leaderId: newLeaderId, memberIds: uniqueMembers };
        }
        return t;
      })
    );
    setUsers(prev =>
      prev.map(u => {
        if (u.id === newLeaderId) {
          persist(`/api/users/${u.id}`, 'PATCH', { teamId });
          return { ...u, teamId };
        }
        return u;
      })
    );
  }, []);

  const addSalaryIncrement = useCallback((userId: string, newSalary: number, percentage: number, notes: string) => {
    if (!currentUser) return;
    setUsers(prev =>
      prev.map(u => {
        if (u.id === userId) {
          const currentSalary = u.salary || { basic: 0, hra: 0, specialAllowance: 0, increments: [] };
          const oldTotal = (currentSalary.basic || 0) + (currentSalary.hra || 0) + (currentSalary.specialAllowance || 0);
          const newBasic = Math.round(newSalary * 0.6);
          const newHra = Math.round(newSalary * 0.25);
          const newSpecial = newSalary - newBasic - newHra;

          const newSalaryObj = {
            ...currentSalary,
            basic: newBasic,
            hra: newHra,
            specialAllowance: newSpecial,
            increments: [
              {
                id: `inc-${Date.now()}`,
                date: getTodayIsoInTimezone(systemSettings.timezone),
                oldSalary: oldTotal,
                newSalary,
                percentage,
                approvedBy: currentUser.name,
                notes
              },
              ...(Array.isArray(currentSalary.increments) ? currentSalary.increments : [])
            ]
          };
          persist(`/api/users/${userId}`, 'PATCH', { salaryJson: JSON.stringify(newSalaryObj) });
          return { ...u, salary: newSalaryObj };
        }
        return u;
      })
    );
    showToast('Salary increment logged successfully!', 'success');
  }, [currentUser, systemSettings.timezone, showToast]);

  const deleteSalaryIncrement = useCallback((userId: string, incrementId: string) => {
    setUsers(prev =>
      prev.map(u => {
        if (u.id === userId && u.salary) {
          const updatedIncrements = (u.salary.increments || []).filter(inc => inc.id !== incrementId);
          const newSalaryObj = { ...u.salary, increments: updatedIncrements };
          persist(`/api/users/${userId}`, 'PATCH', { salaryJson: JSON.stringify(newSalaryObj) });
          return { ...u, salary: newSalaryObj };
        }
        return u;
      })
    );
  }, []);

  // ── Chat ───────────────────────────────────────────────────────────────────
  const sendMessage = useCallback((text: string, channelId?: string, recipientId?: string, attachmentName?: string) => {
    if (!currentUser) return;
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderAvatar: currentUser.avatar,
      channelId,
      recipientId,
      text,
      timestamp: formatTimeInTimezone(new Date(), systemSettings.timezone, { timeFormat: systemSettings.timeFormat }),
      attachment: attachmentName ? { name: attachmentName, size: '1.2 MB', type: 'PDF' } : undefined
    };
    setChatMessages(prev => {
      const updated = [...prev, newMsg];
      if (typeof window !== 'undefined') {
        localStorage.setItem('task_system_chat_messages', JSON.stringify(updated));
      }
      return updated;
    });
  }, [currentUser]);

  const deleteMessage = useCallback((messageId: string) => {
    setChatMessages(prev => {
      const updated = prev.filter(m => m.id !== messageId);
      if (typeof window !== 'undefined') {
        localStorage.setItem('task_system_chat_messages', JSON.stringify(updated));
      }
      return updated;
    });
  }, []);

  const addEvent = useCallback((evData: Omit<CompanyEvent, 'id'>) => {
    const newEv: CompanyEvent = {
      ...evData,
      id: `ev-${Date.now()}`,
    };
    setEvents(prev => [...prev, newEv].sort((a, b) => a.date.localeCompare(b.date)));
    persist('/api/events', 'POST', newEv);
  }, []);

  const editEvent = useCallback((eventId: string, updated: Partial<Omit<CompanyEvent, 'id'>>) => {
    setEvents(prev =>
      prev
        .map(ev => (ev.id === eventId ? { ...ev, ...updated } : ev))
        .sort((a, b) => a.date.localeCompare(b.date))
    );
    persist(`/api/events/${eventId}`, 'PATCH', updated);
  }, []);

  const deleteEvent = useCallback((eventId: string) => {
    setEvents(prev => prev.filter(e => e.id !== eventId));
    persist(`/api/events/${eventId}`, 'DELETE');
  }, []);

  // ── System Alerts (for Daily Briefing Popup) ───────────────────────────────
  const addSystemAlert = useCallback((alertData: Omit<SystemAlert, 'id' | 'createdAt' | 'createdById' | 'createdByName' | 'createdByRole'>) => {
    if (!currentUser) return;
    const newAlert: SystemAlert = {
      ...alertData,
      category: alertData.category || 'General',
      id: `alrt-${Date.now()}`,
      createdById: currentUser.id,
      createdByName: currentUser.name,
      createdByRole: currentUser.role,
      createdAt: getTodayIsoInTimezone(systemSettings.timezone),
    };
    setSystemAlerts(prev => [newAlert, ...prev]);
    persist('/api/alerts', 'POST', newAlert);
  }, [currentUser, systemSettings.timezone]);

  const editSystemAlert = useCallback((alertId: string, updated: Partial<SystemAlert>) => {
    setSystemAlerts(prev => prev.map(a => (a.id === alertId ? { ...a, ...updated } : a)));
    persist(`/api/alerts/${alertId}`, 'PATCH', updated);
  }, []);

  const deleteSystemAlert = useCallback((alertId: string) => {
    setSystemAlerts(prev => prev.filter(a => a.id !== alertId));
    persist(`/api/alerts/${alertId}`, 'DELETE');
  }, []);

  // Auto-notify owners, respective Team Leaders, and Super Admin for long-pending / overdue incomplete tasks
  useEffect(() => {
    if (isLoading || !currentUser || tasks.length === 0 || typeof window === 'undefined') return;
    const todayStr = getTodayIsoInTimezone(systemSettings.timezone);
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();

    tasks.forEach(t => {
      if (t.isSoftDeleted || t.status === 'COMPLETED') return;
      const dueMs = t.dueDate ? new Date(`${t.dueDate.split('T')[0]}T00:00:00`).getTime() : todayMs;
      const createdMs = t.createdAt ? new Date(`${t.createdAt.split('T')[0]}T00:00:00`).getTime() : todayMs;
      const isOverdue = t.dueDate && dueMs < todayMs;
      const isOldPending = Math.floor((todayMs - createdMs) / 86400000) >= 7;
      if (!isOverdue && !isOldPending) return;

      const guardKey = `long_pending_task_notified_${t.id}_${todayStr}`;
      if (localStorage.getItem(guardKey)) return;
      localStorage.setItem(guardKey, '1');

      const owner = users.find(u => u.id === t.assigneeId);
      const ownerLabel = owner ? `${owner.name}${owner.employeeId ? ` (${owner.employeeId})` : ''}` : 'Assignee';
      const ownerTeams = teams.filter(
        tm => tm.id === owner?.teamId || (Array.isArray(tm.memberIds) && tm.memberIds.includes(t.assigneeId))
      );
      const leaderIds = Array.from(new Set(ownerTeams.map(tm => tm.leaderId).filter(id => id && id !== t.assigneeId)));

      // Notify Task Owner
      addNotification({
        userId: t.assigneeId,
        title: `Long Pending Task Alert`,
        message: `Task "${t.title}" (Due: ${t.dueDate}) is pending completion. Please update status or complete it.`,
        type: 'SYSTEM',
        linkUrl: '/tasks',
        referenceId: t.id,
      });

      // Notify respective Team Leader(s)
      leaderIds.forEach(lid => {
        addNotification({
          userId: lid,
          title: `Team Pending Task Alert`,
          message: `Task "${t.title}" assigned to ${ownerLabel} (Due: ${t.dueDate}) is long pending for completion.`,
          type: 'SYSTEM',
          linkUrl: '/tasks',
          referenceId: t.id,
        });
      });

      // Notify Super Admin
      addNotification({
        userId: 'SUPER_ADMIN',
        targetRole: 'SUPER_ADMIN',
        title: `Long Pending Task Escalation`,
        message: `Task "${t.title}" for ${ownerLabel} (Due: ${t.dueDate}) requires completion follow-up.`,
        type: 'SYSTEM',
        linkUrl: '/tasks',
        referenceId: t.id,
      });
    });
  }, [isLoading, currentUser, tasks, users, teams, addNotification]);

  // Continuous Leave & Comp-Off Reminders for Super Admin / Concerned Team Leaders + Status Sync for Requesters
  useEffect(() => {
    if (isLoading || !currentUser || typeof window === 'undefined') return;

    const runLeaveCompOffReminderCheck = () => {
      const todayStr = getTodayIsoInTimezone(systemSettings.timezone);
      const nowMs = Date.now();
      const REMINDER_INTERVAL_MS = 30 * 60 * 1000; // Re-notify every 30 mins until status is updated
      const isSuperAdminOrHR = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR';

      const hasUnreadNotificationForRef = (refId: string) =>
        notificationsRef.current.some(n => {
          if (n.isRead || n.referenceId !== refId) return false;
          if (n.userId === currentUser.id) return true;
          if (currentUser.role === 'SUPER_ADMIN' && (n.userId === 'SUPER_ADMIN' || n.targetRole === 'SUPER_ADMIN')) return true;
          if (currentUser.role === 'ADMIN_HR' && (n.targetRole === 'ADMIN_HR' || n.targetRole === 'SUPER_ADMIN')) return true;
          return false;
        });

      const getApplicantLeaders = (applicantId: string) => {
        const applicant = users.find(u => u.id === applicantId);
        const concernedTeams = teams.filter(
          t => t.id === applicant?.teamId || (Array.isArray(t.memberIds) && t.memberIds.includes(applicantId))
        );
        return Array.from(new Set(concernedTeams.map(t => t.leaderId).filter(lid => lid && lid !== applicantId)));
      };

      // 1. Pending Leave Applications: keep notifying Super Admin & concerned TL until status updates
      leaveApplications.forEach(l => {
        if (l.isSoftDeleted) return;

        if (l.status === 'PENDING') {
          const leaderIds = getApplicantLeaders(l.userId);
          const isConcernedApprover = isSuperAdminOrHR || leaderIds.includes(currentUser.id);
          if (!isConcernedApprover) return;

          const reminderKey = `pending_leave_reminded_${currentUser.id}_${l.id}`;
          const lastReminded = Number(localStorage.getItem(reminderKey) || '0');
          const needsNotify = !hasUnreadNotificationForRef(l.id) || (nowMs - lastReminded >= REMINDER_INTERVAL_MS);
          if (!needsNotify) return;

          localStorage.setItem(reminderKey, String(nowMs));
          addNotification({
            userId: currentUser.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : currentUser.id,
            targetRole: currentUser.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : undefined,
            title: `Action Pending: Leave Request from ${l.userName}`,
            message: `${l.userName} requested ${l.days} day(s) ${l.leaveType} leave (${l.startDate} to ${l.endDate}) — awaiting status update.`,
            type: 'LEAVE_APPLIED',
            linkUrl: '/leaves',
            referenceId: l.id,
          });
        } else if (l.userId === currentUser.id && (l.appliedOn >= '2026-12-01' || l.endDate >= todayStr)) {
          // Cross-session status update notification for the requester
          const seenKey = `leave_status_seen_${currentUser.id}_${l.id}`;
          if (localStorage.getItem(seenKey) !== l.status) {
            localStorage.setItem(seenKey, l.status);
            addNotification({
              userId: currentUser.id,
              title: `Leave Application ${l.status === 'APPROVED' ? 'Approved ✅' : 'Disapproved ❌'}`,
              message: `Your ${l.leaveType} leave application (${l.startDate} to ${l.endDate}) is ${l.status === 'APPROVED' ? 'Approved' : 'Disapproved'}${l.approverName ? ` by ${l.approverName}` : ''}.`,
              type: 'LEAVE_STATUS',
              linkUrl: '/leaves',
              referenceId: l.id,
            });
          }
        }
      });

      // 2. Pending / TL-Recommended Comp-Off Claims: keep notifying until finalized
      compOffRequests.forEach(co => {
        if (co.status === 'PENDING' || co.status === 'APPROVED_BY_TL') {
          const leaderIds = getApplicantLeaders(co.userId);
          const isConcernedApprover =
            isSuperAdminOrHR || (co.status === 'PENDING' && leaderIds.includes(currentUser.id));
          if (!isConcernedApprover) return;

          const reminderKey = `pending_compoff_reminded_${currentUser.id}_${co.id}`;
          const lastReminded = Number(localStorage.getItem(reminderKey) || '0');
          const needsNotify = !hasUnreadNotificationForRef(co.id) || (nowMs - lastReminded >= REMINDER_INTERVAL_MS);
          if (!needsNotify) return;

          localStorage.setItem(reminderKey, String(nowMs));
          addNotification({
            userId: currentUser.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : currentUser.id,
            targetRole: currentUser.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : undefined,
            title: `Action Pending: Comp-Off Claim from ${co.userName}`,
            message: `${co.userName} claimed ${co.convertedDays} day(s) Comp-Off for ${co.workDate} (${co.status.replace(/_/g, ' ')}) — awaiting review.`,
            type: 'COMP_OFF',
            linkUrl: '/leaves',
            referenceId: co.id,
          });
        } else if (co.userId === currentUser.id && (co.requestedOn >= '2026-12-01' || co.workDate >= todayStr)) {
          const seenKey = `compoff_status_seen_${currentUser.id}_${co.id}`;
          if (localStorage.getItem(seenKey) !== co.status) {
            localStorage.setItem(seenKey, co.status);
            addNotification({
              userId: currentUser.id,
              title: `Comp-Off Claim ${co.status === 'APPROVED' ? 'Approved ✅' : 'Disapproved ❌'}`,
              message: `Your Comp-Off claim for ${co.workDate} (${co.convertedDays} day(s)) was ${co.status === 'APPROVED' ? 'approved' : 'disapproved'}${co.verifiedBy ? ` by ${co.verifiedBy}` : ''}.`,
              type: 'COMP_OFF',
              linkUrl: '/leaves',
              referenceId: co.id,
            });
          }
        }
      });
    };

    runLeaveCompOffReminderCheck();
    const interval = setInterval(runLeaveCompOffReminderCheck, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, [isLoading, currentUser, leaveApplications, compOffRequests, users, teams, addNotification]);

  // ── Support Requests (Employee / TL -> TL / Super Admin) ───────────────────
  const addSupportRequest = useCallback((reqData: Omit<SupportRequest, 'id' | 'createdAt' | 'updatedAt' | 'replies' | 'status' | 'requesterId' | 'requesterName' | 'requesterRole'>) => {
    if (!requireCheckedInForAction('submit a support request')) return;
    if (!currentUser) return;
    const nowIso = new Date().toISOString();
    const newReq: SupportRequest = {
      ...reqData,
      id: `req-${Date.now()}`,
      requesterId: currentUser.id,
      requesterName: currentUser.name,
      requesterRole: currentUser.role,
      status: 'OPEN',
      replies: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setSupportRequests(prev => [newReq, ...prev]);
    persist('/api/support-requests', 'POST', newReq);

    // Notify target user and Super Admin
    if (reqData.targetUserId) {
      addNotification({
        userId: reqData.targetUserId,
        title: `New Support Request from ${currentUser.name}`,
        message: `${reqData.title} (${reqData.category})`,
        type: 'INFO',
        linkUrl: '/requests',
        referenceId: newReq.id,
      });
    }
    addNotification({
      userId: 'SUPER_ADMIN',
      targetRole: 'SUPER_ADMIN',
      title: `New Request: ${reqData.title}`,
      message: `${currentUser.name} submitted a ${reqData.category} request to ${reqData.targetType === 'SUPER_ADMIN' ? 'Super Admin' : (reqData.targetUserName || 'Team Leader')}.`,
      type: 'INFO',
      linkUrl: '/requests',
      referenceId: newReq.id,
    });
    showToast(`Support request "${reqData.title}" submitted successfully.`, 'success');
  }, [currentUser, addNotification, showToast]);

  const replySupportRequest = useCallback((requestId: string, message: string) => {
    if (!requireCheckedInForAction('reply to a support request')) return;
    if (!currentUser || !message.trim()) return;
    const nowIso = new Date().toISOString();
    const reply: SupportRequestReply = {
      id: `rep-${Date.now()}`,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderRole: currentUser.role,
      message: message.trim(),
      createdAt: nowIso,
    };
    const updatedAt = nowIso;
    setSupportRequests(prev =>
      prev.map(r => {
        if (r.id !== requestId) return r;
        const updatedReplies = [...(r.replies || []), reply];
        const nextStatus = r.status === 'OPEN' && currentUser.id !== r.requesterId ? 'IN_PROGRESS' : r.status;
        persist(`/api/support-requests/${requestId}`, 'PATCH', {
          replies: updatedReplies,
          status: nextStatus,
          updatedAt,
        });
        if (currentUser.id !== r.requesterId) {
          addNotification({
            userId: r.requesterId,
            title: `Reply on Request: ${r.title}`,
            message: `${currentUser.name}: ${message.trim().slice(0, 80)}`,
            type: 'INFO',
            linkUrl: '/requests',
            referenceId: r.id,
          });
        }
        return { ...r, replies: updatedReplies, status: nextStatus, updatedAt };
      })
    );
    showToast('Reply sent successfully.', 'success');
  }, [currentUser, addNotification, showToast, requireCheckedInForAction]);

  const updateSupportRequestStatus = useCallback((requestId: string, status: SupportRequestStatus) => {
    if (!requireCheckedInForAction('update request status')) return;
    const updatedAt = new Date().toISOString();
    setSupportRequests(prev =>
      prev.map(r => (r.id === requestId ? { ...r, status, updatedAt } : r))
    );
    persist(`/api/support-requests/${requestId}`, 'PATCH', { status, updatedAt });
    showToast(`Request status updated to ${status.replace('_', ' ')}.`, 'success');
  }, [showToast, requireCheckedInForAction]);

  const deleteSupportRequest = useCallback((requestId: string) => {
    const softDeletedAt = getTodayIsoInTimezone(systemSettings.timezone);
    const deletedBy = currentUser?.name || 'User';
    setSupportRequests(prev =>
      prev.map(r =>
        r.id === requestId
          ? { ...r, isSoftDeleted: true, softDeletedBy: deletedBy, softDeletedAt }
          : r
      )
    );
    persist(`/api/support-requests/${requestId}`, 'PATCH', {
      isSoftDeleted: true,
      softDeletedBy: deletedBy,
      softDeletedAt,
    });
  }, [currentUser]);

  const restoreSupportRequest = useCallback((requestId: string) => {
    setSupportRequests(prev =>
      prev.map(r =>
        r.id === requestId
          ? { ...r, isSoftDeleted: false, softDeletedBy: undefined, softDeletedAt: undefined }
          : r
      )
    );
    persist(`/api/support-requests/${requestId}`, 'PATCH', {
      isSoftDeleted: false,
      softDeletedBy: '',
      softDeletedAt: '',
    });
  }, []);

  // ── April 1st Annual Paid Leave Refresh ────────────────────────────────────
  const triggerAprilPaidLeaveRefresh = useCallback(() => {
    const quota = systemSettings.totalPaidLeavePerYear || 18;
    const tzParts = getTimezoneClockParts(new Date(), systemSettings.timezone);
    const fyYearNum = parseInt(tzParts.year, 10);
    const fyYear = String(parseInt(tzParts.month, 10) >= 4 ? fyYearNum : fyYearNum - 1);

    setUsers(prev =>
      prev.map(u => {
        const updatedBal = {
          ...(u.leaveBalance || { paid: quota, sick: 10, casual: 6, compOff: 0, used: 0 }),
          paid: quota,
          used: 0,
        };
        persist(`/api/users/${u.id}`, 'PATCH', { leaveBalanceJson: JSON.stringify(updatedBal) });
        return { ...u, leaveBalance: updatedBal };
      })
    );

    setSystemSettings(prev => {
      const merged = { ...prev, lastPaidLeaveRefreshYear: fyYear };
      persist('/api/settings', 'POST', merged);
      return merged;
    });
  }, [systemSettings.totalPaidLeavePerYear]);

  // ── Team Member Requests (TL Additional Member Workflow) ─────────────────────
  const requestTeamMember = useCallback((req: Omit<TeamMemberRequest, 'id' | 'createdAt' | 'status' | 'requestedById' | 'requestedByName'>) => {
    if (!currentUser) return;
    const newReq: TeamMemberRequest = {
      ...req,
      id: `tmr-${Date.now()}`,
      requestedById: currentUser.id,
      requestedByName: currentUser.name,
      status: 'PENDING',
      createdAt: getTodayIsoInTimezone(systemSettings.timezone)
    };
    setTeamMemberRequests(prev => [newReq, ...prev]);
    persist('/api/team-member-requests', 'POST', newReq);
  }, [currentUser, systemSettings.timezone]);

  const reviewTeamMemberRequest = useCallback((id: string, status: 'APPROVED' | 'REJECTED') => {
    if (!currentUser) return;
    const reviewedAt = getTodayIsoInTimezone(systemSettings.timezone);
    const targetReq = teamMemberRequests.find(r => r.id === id);

    setTeamMemberRequests(prev => prev.map(r => r.id === id ? {
      ...r,
      status,
      reviewedById: currentUser.id,
      reviewedByName: currentUser.name,
      reviewedAt
    } : r));

    persist(`/api/team-member-requests/${id}`, 'PATCH', {
      status,
      reviewedById: currentUser.id,
      reviewedByName: currentUser.name,
      reviewedAt
    });

    if (status === 'APPROVED' && targetReq) {
      // Auto-add member to the target team
      setTeams(prev => prev.map(t => {
        if (t.id === targetReq.teamId) {
          const currentMembers = t.memberIds || [];
          if (!currentMembers.includes(targetReq.userId)) {
            const updatedMembers = [...currentMembers, targetReq.userId];
            persist(`/api/teams/${t.id}`, 'PATCH', { memberIds: JSON.stringify(updatedMembers) });
            return { ...t, memberIds: updatedMembers };
          }
        }
        return t;
      }));
    }
  }, [currentUser, teamMemberRequests]);

  const deleteTeamMemberRequest = useCallback((id: string) => {
    setTeamMemberRequests(prev => prev.filter(r => r.id !== id));
    persist(`/api/team-member-requests/${id}`, 'DELETE');
  }, []);

  // ── Payslips ───────────────────────────────────────────────────────────────
  const currentPayslipConfig: PayslipConfig = useMemo(() => {
    return normalizePayslipConfig(systemSettings.payslipConfig);
  }, [systemSettings.payslipConfig]);

  const updatePayslipConfig = useCallback((newConfig: Partial<PayslipConfig>) => {
    setSystemSettings(prev => {
      const mergedConfig = normalizePayslipConfig({
        ...prev.payslipConfig,
        ...newConfig,
        earnings: {
          ...(prev.payslipConfig?.earnings || DEFAULT_PAYSLIP_CONFIG.earnings),
          ...(newConfig.earnings || {})
        },
        deductions: {
          ...(prev.payslipConfig?.deductions || DEFAULT_PAYSLIP_CONFIG.deductions),
          ...(newConfig.deductions || {})
        }
      });
      const updatedSettings = {
        ...prev,
        payslipConfig: mergedConfig
      };
      persist('/api/settings', 'POST', updatedSettings);
      return updatedSettings;
    });
  }, []);

  const calculatePayslipsForCriteria = useCallback((month: string, year: string, targetUserId: string): Payslip[] => {
    const config = normalizePayslipConfig(systemSettings.payslipConfig);
    const targetUsers = targetUserId === 'ALL' ? users : users.filter(u => u.id === targetUserId);
    const monthYear = `${month} ${year}`;
    const generationDate = getTodayIsoInTimezone(systemSettings.timezone);

    return targetUsers.map(u => {
      const totalSalary = (u.salary?.basic || 0) + (u.salary?.hra || 0) + (u.salary?.specialAllowance || 0);

      // Components distribution
      const basic = config.earnings.basicSalary ? (u.salary?.basic || Math.round(totalSalary * 0.50)) : 0;
      const hra = config.earnings.hra ? (u.salary?.hra || Math.round(totalSalary * 0.25)) : 0;
      const special = config.earnings.specialAllowance ? (u.salary?.specialAllowance || Math.round(totalSalary * 0.15)) : 0;
      const da = config.earnings.daAllowance ? Math.round(totalSalary * 0.05) : 0;
      const ta = config.earnings.taAllowance ? Math.round(totalSalary * 0.03) : 0;
      const food = config.earnings.foodAllowance ? Math.round(totalSalary * 0.02) : 0;

      const earningsMap: Record<string, number> = {};
      if (config.earnings.basicSalary) earningsMap['Basic Salary'] = basic;
      if (config.earnings.hra) earningsMap['HRA Allowance'] = hra;
      if (config.earnings.specialAllowance) earningsMap['Special Allowance'] = special;
      if (config.earnings.daAllowance) earningsMap['DA Allowance'] = da;
      if (config.earnings.taAllowance) earningsMap['TA Allowance'] = ta;
      if (config.earnings.foodAllowance) earningsMap['Food Allowance'] = food;

      const grossSalary = Object.values(earningsMap).reduce((acc, val) => acc + val, 0) || totalSalary;

      // Deductions
      const pf = config.deductions.providentFund ? Math.round((config.earnings.basicSalary && basic > 0 ? basic : grossSalary) * (config.deductions.pfPercentage / 100)) : 0;
      const tax = config.deductions.incomeTax ? Math.round(grossSalary * (config.deductions.taxPercentage / 100)) : 0;
      
      let unpaidDays = 0;
      if (config.deductions.leaveDeduction) {
        unpaidDays = leaveApplications
          .filter(l => l.userId === u.id && l.leaveType === 'UNPAID' && l.status === 'APPROVED')
          .reduce((sum, l) => sum + (l.days || 0), 0);
      }
      const unpaidLeaveDeduction = unpaidDays > 0 ? Math.round((grossSalary / 30) * unpaidDays) : 0;

      let profTax = 0;
      if (config.deductions.profTax) {
        const slabs = config.deductions.profTaxSlabs || DEFAULT_PROF_TAX_SLABS;
        const sortedSlabs = [...slabs].sort((a, b) => b.minSalary - a.minSalary);
        const matchedSlab = sortedSlabs.find(s => grossSalary > s.minSalary);
        if (matchedSlab) {
          profTax = matchedSlab.taxAmount;
        } else {
          profTax = config.deductions.profTaxAmount || 0;
        }
      }

      const deductionsMap: Record<string, number> = {};
      if (config.deductions.providentFund) deductionsMap[`Provident Fund (${config.deductions.pfPercentage}%)`] = pf;
      if (config.deductions.incomeTax) deductionsMap[`Income Tax (${config.deductions.taxPercentage}%)`] = tax;
      if (config.deductions.leaveDeduction) deductionsMap['Leave Deduction'] = unpaidLeaveDeduction;
      if (config.deductions.profTax) deductionsMap['Prof. Tax Deduction'] = profTax;

      const totalDeductions = Object.values(deductionsMap).reduce((acc, val) => acc + val, 0);
      const netPay = Math.max(0, grossSalary - totalDeductions);

      return {
        id: `pay-${month.toLowerCase()}-${year}-${u.id}`,
        userId: u.id,
        userName: u.name,
        userRole: u.title,
        month: monthYear,
        year: year,
        generationDate,
        basicSalary: basic,
        hra,
        specialAllowance: special,
        daAllowance: da,
        taAllowance: ta,
        foodAllowance: food,
        grossSalary,
        pfDeduction: pf,
        taxDeduction: tax,
        unpaidLeaveDeduction,
        profTaxDeduction: profTax,
        netPay,
        breakdown: {
          earnings: earningsMap,
          deductions: deductionsMap,
        },
        status: 'PAID' as const
      };
    });
  }, [systemSettings.payslipConfig, users, leaveApplications, currentPayslipConfig]);

  const saveGeneratedPayslips = useCallback((generatedPayslips: Payslip[]) => {
    setPayslips(prev => {
      const generatedIds = new Set(generatedPayslips.map(p => p.id));
      const filtered = prev.filter(p => !generatedIds.has(p.id));
      return [...generatedPayslips, ...filtered];
    });
    persist('/api/payslips', 'POST', { payslips: generatedPayslips });
  }, []);

  const generateMonthlyPayslips = useCallback((monthYear: string) => {
    const parts = monthYear.split(' ');
    const month = parts[0] || 'August';
    const year = parts[1] || '2026';
    const generated = calculatePayslipsForCriteria(month, year, 'ALL');
    saveGeneratedPayslips(generated);
  }, [calculatePayslipsForCriteria, saveGeneratedPayslips]);

  const deletePayslip = useCallback((payslipId: string) => {
    setPayslips(prev => prev.filter(p => p.id !== payslipId));
    persist(`/api/payslips/${payslipId}`, 'DELETE');
  }, []);

  return (
    <SystemContext.Provider
      value={{
        currentUser,
        isAuthenticated,
        isLoading,
        isProcessingRequest,
        processingMessage,
        login,
        logout,
        refreshAllData,
        actionAlert,
        dismissActionAlert,
        toastMessage,
        showToast,
        dismissToast,
        activityLogs,
        refreshActivityLogs,
        users,
        myTeamMemberIds,
        teams,
        projectTypes,
        taskTypes,
        projects,
        tasks,
        attendance,
        leaveApplications,
        compOffRequests,
        leaveRules,
        events,
        payslips,
        chatChannels,
        chatMessages,
        customRoles,
        systemSettings,
        isCheckedIn,
        activeWorkSeconds,
        currentSessionSeconds,
        toggleCheckIn,
        toggleTaskTimer,
        isTaskOwnerCheckedIn,
        canStartTaskTimer,
        canStopTaskTimer,
        deleteAttendance,
        addTask,
        assignTaskToTeam,
        assignTaskToAllMembers,
        editTask,
        deleteTask,
        restoreTask,
        hardDeleteTask,
        deleteTaskWorklog,
        deleteTaskAttachment,
        sendTaskReminder,
        updateTaskStatus,
        applyLeave,
        editLeave,
        reviewLeave,
        softDeleteLeave,
        hardDeleteLeave,
        paidLeaveCredits,
        addPaidLeaveCredit,
        editPaidLeaveCredit,
        deletePaidLeaveCredit,
        submitCompOff,
        reviewCompOff,
        editCompOff,
        deleteCompOff,
        addLeaveRule,
        deleteLeaveRule,
        updateSystemSettings,
        addProjectType,
        editProjectType,
        deleteProjectType,
        addTaskType,
        editTaskType,
        deleteTaskType,
        addTeam,
        updateTeam,
        deleteTeam,
        addProject,
        editProject,
        deleteProject,
        addCustomRole,
        editCustomRole,
        deleteCustomRole,
        addUser,
        updateUser,
        deleteUser,
        addDocument,
        editDocument,
        deleteDocument,
        verifyDocument,
        addSalaryIncrement,
        deleteSalaryIncrement,
        addTeamMembers,
        removeTeamMember,
        changeTeamLeader,
        notifications,
        addNotification,
        markNotificationAsRead,
        clearAllNotifications,
        addEvent,
        editEvent,
        deleteEvent,
        systemAlerts,
        addSystemAlert,
        editSystemAlert,
        deleteSystemAlert,
        supportRequests,
        addSupportRequest,
        replySupportRequest,
        updateSupportRequestStatus,
        deleteSupportRequest,
        restoreSupportRequest,
        triggerAprilPaidLeaveRefresh,
        progressReports,
        addProgressReport,
        updateProgressReport,
        deleteProgressReport,
        teamMemberRequests,
        requestTeamMember,
        reviewTeamMemberRequest,
        deleteTeamMemberRequest,
        sendMessage,
        deleteMessage,
        payslipConfig: currentPayslipConfig,
        updatePayslipConfig,
        calculatePayslipsForCriteria,
        saveGeneratedPayslips,
        generateMonthlyPayslips,
        deletePayslip
      }}
    >
      {children}
    </SystemContext.Provider>
  );
};

export const useSystem = () => {
  const context = useContext(SystemContext);
  if (!context) {
    throw new Error('useSystem must be used within a SystemProvider');
  }
  return context;
};
