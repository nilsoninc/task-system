import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatHoursDecimal(hours: number): string {
  return `${hours.toFixed(1)} hrs`;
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

export function formatDate(dateString?: string | null): string {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    }).format(date);
  } catch {
    return dateString || '-';
  }
}

export function formatShortDate(dateString?: string | null): string {
  if (!dateString) return '-';
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric'
    }).format(date);
  } catch {
    return dateString || '-';
  }
}

export function formatDateDDMMYYYY(dateString?: string | null): string {
  if (!dateString) return '-';
  try {
    const clean = dateString.split('T')[0];
    const parts = clean.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
    }
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = date.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  } catch {
    return dateString || '-';
  }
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
  if (!seconds || seconds <= 0) return '0h 00m 00s';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  return `${hrs}h ${mins.toString().padStart(2, '0')}m ${secs.toString().padStart(2, '0')}s`;
}

export function getTaskTotalSeconds(task?: { worklogs?: { durationSeconds?: number }[]; isTimerRunning?: boolean; activeTimerStart?: string; loggedHours?: number } | null): number {
  if (!task) return 0;
  const worklogSecs = (task.worklogs || []).reduce((acc, wl) => acc + (wl.durationSeconds || 0), 0);
  let liveSecs = 0;
  if (task.isTimerRunning && task.activeTimerStart) {
    liveSecs = Math.max(0, Math.round((Date.now() - new Date(task.activeTimerStart).getTime()) / 1000));
  }
  const total = worklogSecs + liveSecs;
  if (total > 0) return total;
  return Math.round((task.loggedHours || 0) * 3600);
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


