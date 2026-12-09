import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import {
  DEFAULT_SYSTEM_TIMEZONE,
  SYSTEM_TIMEZONE_OPTIONS,
  resolveSystemTimezone,
  setActiveSystemTimezone,
  getActiveSystemTimezone,
  getTimezoneClockParts,
  getTodayIsoInTimezone,
  shiftIsoDate,
  formatTimeInTimezone,
  formatDateInTimezone,
  formatDateTimeInTimezone,
  formatMonthYearInTimezone,
  formatHeaderDateInTimezone,
  formatWeekdayInTimezone,
  getTimezoneShortName,
} from "./timezone";

export {
  DEFAULT_SYSTEM_TIMEZONE,
  SYSTEM_TIMEZONE_OPTIONS,
  resolveSystemTimezone,
  setActiveSystemTimezone,
  getActiveSystemTimezone,
  getTimezoneClockParts,
  getTodayIsoInTimezone,
  shiftIsoDate,
  formatTimeInTimezone,
  formatDateInTimezone,
  formatDateTimeInTimezone,
  formatMonthYearInTimezone,
  formatHeaderDateInTimezone,
  formatWeekdayInTimezone,
  getTimezoneShortName,
};

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatSecondsToHHMM(seconds?: number | null): string {
  if (!seconds || seconds <= 0) return '00:00';
  const totalMins = Math.floor(seconds / 60);
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function formatHoursToHHMM(hours?: number | null): string {
  if (!hours || hours <= 0) return '00:00';
  return formatSecondsToHHMM(Math.round(hours * 3600));
}

export function formatHoursDecimal(hours: number): string {
  return formatHoursToHHMM(hours);
}

export function formatCurrency(amount: number, settings?: { currencySymbol?: string; currencyCode?: string }): string {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: settings?.currencyCode || 'INR',
      maximumFractionDigits: 0,
    }).format(amount).replace(/^[a-zA-Z]+/, settings?.currencySymbol || '₹');
  } catch {
    return `${settings?.currencySymbol || '₹'}${amount.toLocaleString()}`;
  }
}

export function formatDate(dateString?: string | null, timeZone?: string | null): string {
  return formatDateInTimezone(dateString, timeZone, 'medium');
}

export function formatShortDate(dateString?: string | null, timeZone?: string | null): string {
  return formatDateInTimezone(dateString, timeZone, 'short');
}

export function formatDateDDMMYYYY(dateString?: string | null, timeZone?: string | null): string {
  return formatDateInTimezone(dateString, timeZone, 'ddmmyyyy');
}

export function calculateDateDiffDays(startDate: string, endDate: string, isHalfDay?: boolean): number {
  if (isHalfDay) return 0.5;
  if (!startDate || !endDate) return 1;
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end.getTime() - start.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;
  return diffDays;
}

export function formatDurationHuman(seconds?: number): string {
  return formatSecondsToHHMM(seconds);
}

export function getTaskTotalSeconds(task?: { worklogs?: { durationSeconds?: number }[]; isTimerRunning?: boolean; activeTimerStart?: string; loggedHours?: number } | null): number {
  if (!task) return 0;
  const worklogs = Array.isArray(task.worklogs) ? task.worklogs : [];
  const worklogSecs = worklogs.reduce((acc, wl) => acc + (Number(wl.durationSeconds) || 0), 0);
  let liveSecs = 0;
  if (task.isTimerRunning && task.activeTimerStart) {
    liveSecs = Math.max(0, Math.round((Date.now() - new Date(task.activeTimerStart).getTime()) / 1000));
  }
  if (worklogs.length > 0 || task.isTimerRunning) {
    return worklogSecs + liveSecs;
  }
  return Math.max(0, Math.round((task.loggedHours || 0) * 3600));
}

/**
 * Parse time string like "09:55 AM", "10:06 pm", or "14:30" into minutes from midnight.
 */
export function parseTimeToMinutes(str?: string | null): number | null {
  if (!str) return null;
  const cleaned = str.trim().replace(/\u202f/g, ' ');
  const match = cleaned.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (!match) return null;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isNaN(h) || isNaN(m)) return null;
  const meridiem = match[3]?.toUpperCase();
  if (meridiem === 'PM' && h < 12) h += 12;
  if (meridiem === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

/**
 * Determine whether a check-in timestamp is late compared to morningPunchInThreshold.
 */
export function isCheckInLate(
  checkInStr?: string | null,
  thresholdStr?: string | null,
  fallbackIsLate = false
): boolean {
  const checkInMins = parseTimeToMinutes(checkInStr);
  const thresholdMins = parseTimeToMinutes(thresholdStr || '10:00 AM');
  if (checkInMins !== null && thresholdMins !== null) {
    return checkInMins > thresholdMins;
  }
  return Boolean(fallbackIsLate);
}

/**
 * Return all deduplicated members for a team, always counting Team Leader as a team member.
 */
export function getTeamMemberUsers<
  U extends { id: string; teamId?: string | null },
  T extends { id: string; leaderId?: string | null; memberIds?: string[] | null }
>(team: T, users: U[]): U[] {
  const memberIds = Array.isArray(team.memberIds) ? team.memberIds : [];
  return (users || []).filter(
    u => u.id === team.leaderId || memberIds.includes(u.id) || u.teamId === team.id
  );
}

/**
 * Group attendance records by (userId, date) so multiple punch-ins on the same day
 * do not double-count Present Days or Late Arrival Flags (earliest punch-in sets isLate).
 */
export function groupDailyAttendance<
  T extends { id: string; userId: string; date: string; checkIn?: string | null; checkOut?: string | null; workHours?: number; isLate?: boolean; status?: string }
>(records: T[], thresholdStr?: string | null): Array<T & { computedIsLate: boolean }> {
  const map = new Map<string, T & { earliestMins: number | null; totalHours: number }>();
  for (const rec of records || []) {
    const key = `${rec.userId}__${rec.date}`;
    const mins = parseTimeToMinutes(rec.checkIn);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        ...rec,
        earliestMins: mins,
        totalHours: Number(rec.workHours) || 0,
      });
    } else {
      existing.totalHours = Math.max(existing.totalHours, Number(rec.workHours) || 0);
      if (mins !== null && (existing.earliestMins === null || mins < existing.earliestMins)) {
        existing.earliestMins = mins;
        existing.checkIn = rec.checkIn;
      }
      if (rec.checkOut) existing.checkOut = rec.checkOut;
    }
  }
  return Array.from(map.values()).map(item => ({
    ...item,
    workHours: item.totalHours,
    computedIsLate: isCheckInLate(item.checkIn, thresholdStr, item.isLate),
  }));
}

/**
 * Compute next unique Employee ID in format "EMP001", "EMP002", etc.
 */
export function getNextEmployeeId(existingUsers: Array<{ employeeId?: string | null }>): string {
  const existingSet = new Set<string>();
  let maxNum = 0;

  for (const u of existingUsers) {
    const raw = (u.employeeId || '').trim().toUpperCase();
    if (!raw) continue;
    existingSet.add(raw);
    const match = raw.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!isNaN(n) && n > maxNum) maxNum = n;
    }
  }

  let candidateNum = Math.max(1, maxNum + 1);
  let candidate = `EMP${String(candidateNum).padStart(3, '0')}`;
  while (existingSet.has(candidate)) {
    candidateNum += 1;
    candidate = `EMP${String(candidateNum).padStart(3, '0')}`;
  }
  return candidate;
}

/**
 * Format "Employee Name (EMP001)" consistently across the system.
 */
export function formatUserWithId(name?: string | null, employeeId?: string | null): string {
  const cleanName = (name || 'User').trim();
  const cleanId = (employeeId || '').trim();
  if (!cleanId) return cleanName;
  if (cleanName.includes(cleanId)) return cleanName;
  return `${cleanName} (${cleanId})`;
}

/**
 * Return all team IDs that a user belongs to or leads.
 */
export function getUserTeamIds(
  teams: Array<{ id: string; leaderId?: string | null; memberIds?: string[] | null }>,
  user?: { id: string; teamId?: string | null } | null
): string[] {
  if (!user) return [];
  const ids = new Set<string>();
  if (user.teamId) ids.add(user.teamId);
  for (const t of teams || []) {
    if (t.leaderId === user.id || (Array.isArray(t.memberIds) && t.memberIds.includes(user.id))) {
      ids.add(t.id);
    }
  }
  return Array.from(ids);
}

/**
 * Return only projects accessible to the user:
 * - SUPER_ADMIN: all projects
 * - Everyone else: strictly projects assigned by Super Admin to their team(s) or directly to them individually.
 */
export function getAccessibleProjects<
  T extends { id: string; assignmentType?: string; teamId?: string | null; assignedUserIds?: string[] | null }
>(
  projects: T[],
  user?: { id: string; role: string; teamId?: string | null } | null,
  teams: Array<{ id: string; leaderId?: string | null; memberIds?: string[] | null }> = []
): T[] {
  if (!user) return [];
  if (user.role === 'SUPER_ADMIN') return projects;
  const userTeamIds = getUserTeamIds(teams, user);
  return (projects || []).filter((p) => {
    const viaTeam = Boolean(p.assignmentType !== 'INDIVIDUAL' && p.teamId && userTeamIds.includes(p.teamId));
    const viaUser = Array.isArray(p.assignedUserIds) && p.assignedUserIds.includes(user.id);
    return viaTeam || viaUser;
  });
}

export function hasTaskStarted(task: {
  loggedHours?: number;
  worklogs?: unknown[];
  isTimerRunning?: boolean;
}): boolean {
  return Boolean(
    task.isTimerRunning ||
      (task.loggedHours || 0) > 0 ||
      (Array.isArray(task.worklogs) && task.worklogs.length > 0)
  );
}

/**
 * Task Edit Rules:
 * - SUPER_ADMIN can edit any task (even completed or started).
 * - Completed tasks cannot be edited by owner or team leader (view details/log only).
 * - Non-completed tasks must NOT be started to be edited by owner or creator's/owner's team leader.
 */
export function canEditTask(
  task: {
    status: string;
    assigneeId: string;
    creatorId: string;
    loggedHours?: number;
    worklogs?: unknown[];
    isTimerRunning?: boolean;
  },
  user?: { id: string; role: string } | null,
  teams: Array<{ id: string; leaderId?: string | null; memberIds?: string[] | null }> = []
): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (task.status === 'COMPLETED') return false;
  if (hasTaskStarted(task)) return false;

  const isOwner = task.assigneeId === user.id || task.creatorId === user.id;
  if (isOwner) return true;

  if (user.role === 'TEAM_LEADER') {
    return teams.some(
      (t) =>
        t.leaderId === user.id &&
        ((Array.isArray(t.memberIds) &&
          (t.memberIds.includes(task.creatorId) || t.memberIds.includes(task.assigneeId))) ||
          t.leaderId === task.creatorId ||
          t.leaderId === task.assigneeId)
    );
  }
  return false;
}

/**
 * Task Delete Rules:
 * - SUPER_ADMIN can delete any task (including completed).
 * - Owner or owner's Team Leader CANNOT delete a COMPLETED task.
 * - Unstarted non-completed task: owner, owner's Team Leader, and Super Admin can delete.
 * - Once started/used by owner: owner CANNOT delete; only owner's Team Leader (if not completed) and Super Admin can delete.
 */
export function canDeleteTask(
  task: {
    status: string;
    assigneeId: string;
    creatorId: string;
    loggedHours?: number;
    worklogs?: unknown[];
    isTimerRunning?: boolean;
  },
  user?: { id: string; role: string } | null,
  teams: Array<{ id: string; leaderId?: string | null; memberIds?: string[] | null }> = []
): boolean {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (task.status === 'COMPLETED') return false;

  const isOwnersTeamLead =
    user.role === 'TEAM_LEADER' &&
    teams.some(
      (t) =>
        t.leaderId === user.id &&
        ((Array.isArray(t.memberIds) && t.memberIds.includes(task.assigneeId)) ||
          t.leaderId === task.assigneeId)
    );

  if (hasTaskStarted(task)) {
    return isOwnersTeamLead;
  }

  const isOwner = task.assigneeId === user.id || task.creatorId === user.id;
  return isOwner || isOwnersTeamLead;
}

/**
 * Task Reminder Rules:
 * - Only SUPER_ADMIN and the assignee's respective TEAM_LEADER can remind an assignee.
 * - Employees (even task creators) and HR/other TLs cannot send task reminder notifications.
 */
export function canRemindTaskAssignee(
  task: {
    assigneeId: string;
    status?: string;
  },
  user?: { id: string; role: string } | null,
  teams: Array<{ id: string; leaderId?: string | null; memberIds?: string[] | null }> = [],
  assigneeTeamId?: string | null
): boolean {
  if (!user || task.status === 'COMPLETED') return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (user.role === 'TEAM_LEADER') {
    return teams.some(
      (t) =>
        t.leaderId === user.id &&
        (t.leaderId === task.assigneeId ||
          (Array.isArray(t.memberIds) && t.memberIds.includes(task.assigneeId)) ||
          Boolean(assigneeTeamId && t.id === assigneeTeamId))
    );
  }
  return false;
}

/**
 * Resolve a task's access date (YYYY-MM-DD) for ascending sorting.
 */
export function getTaskAccessDate(task: {
  worklogs?: Array<{ date?: string }>;
  activeTimerStart?: string;
  startDate?: string;
  dueDate?: string;
  createdAt?: string;
}): string {
  const worklogDates = (task.worklogs || [])
    .map((w) => (w.date ? w.date.split('T')[0] : ''))
    .filter(Boolean)
    .sort();
  if (worklogDates.length > 0) {
    return worklogDates[worklogDates.length - 1];
  }
  if (task.activeTimerStart) return task.activeTimerStart.split('T')[0];
  return (task.startDate || task.createdAt || task.dueDate || '9999-12-31').split('T')[0];
}

/**
 * Sort tasks:
 * 1) Currently running timer tasks on top
 * 2) Tasks accessed/used today right after running tasks
 * 3) Remaining tasks in ascending order by access date
 */
export function sortTasksPriorityOrder<
  T extends {
    isTimerRunning?: boolean;
    worklogs?: Array<{ date?: string }>;
    activeTimerStart?: string;
    startDate?: string;
    dueDate?: string;
    createdAt?: string;
  }
>(tasks: T[], todayStr: string): T[] {
  return [...tasks].sort((a, b) => {
    const aRun = Boolean(a.isTimerRunning);
    const bRun = Boolean(b.isTimerRunning);
    if (aRun !== bRun) return aRun ? -1 : 1;

    const aUsedToday =
      Array.isArray(a.worklogs) && a.worklogs.some((w) => (w.date || '').split('T')[0] === todayStr);
    const bUsedToday =
      Array.isArray(b.worklogs) && b.worklogs.some((w) => (w.date || '').split('T')[0] === todayStr);
    if (aUsedToday !== bUsedToday) return aUsedToday ? -1 : 1;

    const aDate = getTaskAccessDate(a);
    const bDate = getTaskAccessDate(b);
    const cmp = aDate.localeCompare(bDate);
    if (cmp !== 0) return cmp;
    return (a.dueDate || '').localeCompare(b.dueDate || '');
  });
}

/**
 * Check if a SystemAlert should be visible to a given user.
 */
export function isAlertVisibleToUser(
  alert: {
    targetScope?: string;
    targetTeamId?: string | null;
    targetUserId?: string | null;
    createdById?: string;
    validUntil?: string | null;
  },
  user?: { id: string; teamId?: string | null } | null,
  teams: Array<{ id: string; leaderId?: string | null; memberIds?: string[] | null }> = [],
  todayStr?: string
): boolean {
  if (!user) return false;
  if (todayStr && alert.validUntil && alert.validUntil < todayStr) return false;
  if (!alert.targetScope || alert.targetScope === 'ALL') return true;
  if (alert.targetScope === 'TEAM') {
    return Boolean(alert.targetTeamId && getUserTeamIds(teams, user).includes(alert.targetTeamId));
  }
  if (alert.targetScope === 'USER') {
    return alert.targetUserId === user.id || alert.createdById === user.id;
  }
  return false;
}




