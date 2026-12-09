'use client';

import React, { useState, useMemo } from 'react';
import {
  AttendanceRecord,
  SystemSettings,
  Team,
  UserProfile,
} from '@/lib/types';
import {
  formatDateDDMMYYYY,
  formatSecondsToHHMM,
  formatDurationCompact,
  formatWeekdayInTimezone,
  getAttendanceSessionSeconds,
  getTeamMemberUsers,
  getTimezoneClockParts,
  isCheckInLate,
  parseTimeToMinutes,
  shiftIsoDate,
} from '@/lib/utils';
import { SearchableSelect, SelectOption } from '@/components/common/SearchableSelect';
import { InfoTooltip } from '@/components/common/InfoTooltip';
import {
  Calendar,
  Clock,
  Download,
  LogIn,
  LogOut,
  MapPin,
  Monitor,
  Smartphone,
  Tablet,
  User,
  Users,
  ArrowUpDown,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

interface CheckInOutReportProps {
  currentUser: UserProfile;
  users: UserProfile[];
  teams: Team[];
  attendance: AttendanceRecord[];
  systemSettings: SystemSettings;
  isCheckedIn: boolean;
  currentSessionSeconds: number;
  primaryTab: 'my' | 'team';
  onPrimaryTabChange?: (tab: 'my' | 'team') => void;
  selectedTeamId: string;
  onSelectedTeamIdChange?: (teamId: string) => void;
}

interface SessionEntry {
  record: AttendanceRecord;
  entryNumber: number;
  sessionSeconds: number;
  isActiveToday: boolean;
  isMissingCheckout: boolean;
  isFirstEntryLate: boolean;
}

interface DayGroup {
  key: string;
  userId: string;
  user?: UserProfile;
  date: string;
  weekday: string;
  sessions: SessionEntry[];
  dayTotalSeconds: number;
}

export const CheckInOutReport: React.FC<CheckInOutReportProps> = ({
  currentUser,
  users,
  teams,
  attendance,
  systemSettings,
  isCheckedIn,
  currentSessionSeconds,
  primaryTab,
  onPrimaryTabChange,
  selectedTeamId,
  onSelectedTeamIdChange,
}) => {
  const tzParts = getTimezoneClockParts(new Date(), systemSettings?.timezone);
  const todayStr = tzParts.isoDate;
  const monthStartStr = `${tzParts.year}-${tzParts.month}-01`;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isAdminOrHR = isSuperAdmin || currentUser.role === 'ADMIN_HR';
  const isTeamLead = currentUser.role === 'TEAM_LEADER';
  const isEmployee = currentUser.role === 'EMPLOYEE';

  const [fromDate, setFromDate] = useState<string>(monthStartStr);
  const [toDate, setToDate] = useState<string>(todayStr);
  const [selectedUserId, setSelectedUserId] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const userMap = useMemo(() => new Map(users.map(u => [u.id, u])), [users]);

  const myLedTeams = useMemo(
    () => teams.filter(t => t.leaderId === currentUser.id),
    [teams, currentUser.id]
  );

  // Determine which users are selectable based on role & primaryTab
  const selectableUsers = useMemo<UserProfile[]>(() => {
    if (isEmployee || primaryTab === 'my') {
      return [currentUser];
    }

    if (isAdminOrHR) {
      if (selectedTeamId === 'ALL') {
        return users;
      }
      const team = teams.find(t => t.id === selectedTeamId);
      return team ? getTeamMemberUsers(team, users) : users;
    }

    if (isTeamLead) {
      if (selectedTeamId === 'ALL') {
        const ids = new Set<string>([currentUser.id]);
        myLedTeams.forEach(t => {
          getTeamMemberUsers(t, users).forEach(u => ids.add(u.id));
        });
        return users.filter(u => ids.has(u.id));
      }
      const team = teams.find(t => t.id === selectedTeamId);
      if (!team) return [currentUser];
      return getTeamMemberUsers(team, users);
    }

    return [currentUser];
  }, [isEmployee, primaryTab, isAdminOrHR, isTeamLead, selectedTeamId, teams, users, myLedTeams, currentUser]);

  // Ensure selectedUserId stays valid when team/tab changes
  const effectiveUserId = useMemo(() => {
    if (isEmployee || primaryTab === 'my') return currentUser.id;
    if (selectedUserId === 'ALL') return 'ALL';
    return selectableUsers.some(u => u.id === selectedUserId) ? selectedUserId : 'ALL';
  }, [isEmployee, primaryTab, currentUser.id, selectedUserId, selectableUsers]);

  const targetUserIds = useMemo(() => {
    if (effectiveUserId !== 'ALL') return [effectiveUserId];
    return selectableUsers.map(u => u.id);
  }, [effectiveUserId, selectableUsers]);

  const userSelectOptions = useMemo<SelectOption[]>(() => {
    const opts: SelectOption[] = [
      {
        value: 'ALL',
        label: isTeamLead ? `All Team Members (${selectableUsers.length})` : `All Users (${selectableUsers.length})`,
        subLabel: 'Combined day-wise log',
      },
    ];
    selectableUsers.forEach(u => {
      opts.push({
        value: u.id,
        label: u.employeeId ? `${u.name} (${u.employeeId})` : u.name,
        subLabel: u.title || u.role.replace('_', ' '),
        avatar: u.avatar,
      });
    });
    return opts;
  }, [selectableUsers, isTeamLead]);

  const safeFromDate = fromDate && toDate && fromDate > toDate ? toDate : fromDate;
  const safeToDate = fromDate && toDate && fromDate > toDate ? fromDate : toDate;

  // Build day-wise grouped check-in/check-out entries
  const dayGroups = useMemo<DayGroup[]>(() => {
    const targetSet = new Set(targetUserIds);
    const filtered = attendance.filter(rec => {
      if (!targetSet.has(rec.userId)) return false;
      if (safeFromDate && rec.date < safeFromDate) return false;
      if (safeToDate && rec.date > safeToDate) return false;
      return true;
    });

    const groupedMap = new Map<string, { userId: string; date: string; records: AttendanceRecord[] }>();
    filtered.forEach(rec => {
      const k = `${rec.userId}__${rec.date}`;
      const existing = groupedMap.get(k);
      if (existing) {
        existing.records.push(rec);
      } else {
        groupedMap.set(k, { userId: rec.userId, date: rec.date, records: [rec] });
      }
    });

    const groups: DayGroup[] = Array.from(groupedMap.entries()).map(([key, g]) => {
      const sortedRecords = [...g.records].sort((a, b) => {
        const ma = parseTimeToMinutes(a.checkIn) ?? 0;
        const mb = parseTimeToMinutes(b.checkIn) ?? 0;
        if (ma !== mb) return ma - mb;
        return a.id.localeCompare(b.id);
      });

      let dayTotalSeconds = 0;
      const sessions: SessionEntry[] = sortedRecords.map((rec, idx) => {
        const isCurrentUserActive = rec.userId === currentUser.id && isCheckedIn;
        const sessionSeconds = getAttendanceSessionSeconds(rec, {
          todayStr,
          isCurrentUserActive,
          liveSessionSeconds: currentSessionSeconds,
        });
        dayTotalSeconds += sessionSeconds;

        const isActiveToday = !rec.checkOut && rec.date === todayStr;
        const isMissingCheckout = !rec.checkOut && rec.date < todayStr;
        const isFirstEntryLate =
          idx === 0 &&
          isCheckInLate(rec.checkIn, systemSettings.morningPunchInThreshold, rec.isLate);

        return {
          record: rec,
          entryNumber: idx + 1,
          sessionSeconds,
          isActiveToday,
          isMissingCheckout,
          isFirstEntryLate,
        };
      });

      let weekday = '';
      try {
        weekday = formatWeekdayInTimezone(g.date, systemSettings?.timezone);
      } catch {
        weekday = '';
      }

      return {
        key,
        userId: g.userId,
        user: userMap.get(g.userId),
        date: g.date,
        weekday,
        sessions,
        dayTotalSeconds,
      };
    });

    groups.sort((a, b) => {
      const dateCmp = sortOrder === 'asc'
        ? a.date.localeCompare(b.date)
        : b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return (a.user?.name || '').localeCompare(b.user?.name || '');
    });

    return groups;
  }, [
    attendance,
    targetUserIds,
    safeFromDate,
    safeToDate,
    currentUser.id,
    isCheckedIn,
    todayStr,
    currentSessionSeconds,
    systemSettings.morningPunchInThreshold,
    systemSettings?.timezone,
    userMap,
    sortOrder,
  ]);

  // User-wise summary (helpful when viewing ALL users or ALL team members)
  const userSummaries = useMemo(() => {
    const map = new Map<
      string,
      {
        userId: string;
        user?: UserProfile;
        daysCount: number;
        entriesCount: number;
        totalSeconds: number;
      }
    >();

    dayGroups.forEach(dg => {
      const prev = map.get(dg.userId);
      if (!prev) {
        map.set(dg.userId, {
          userId: dg.userId,
          user: dg.user,
          daysCount: 1,
          entriesCount: dg.sessions.length,
          totalSeconds: dg.dayTotalSeconds,
        });
      } else {
        prev.daysCount += 1;
        prev.entriesCount += dg.sessions.length;
        prev.totalSeconds += dg.dayTotalSeconds;
      }
    });

    return Array.from(map.values()).sort((a, b) =>
      (a.user?.name || '').localeCompare(b.user?.name || '')
    );
  }, [dayGroups]);

  const grandTotalSeconds = useMemo(
    () => dayGroups.reduce((sum, dg) => sum + dg.dayTotalSeconds, 0),
    [dayGroups]
  );
  const grandTotalEntries = useMemo(
    () => dayGroups.reduce((sum, dg) => sum + dg.sessions.length, 0),
    [dayGroups]
  );

  const applyQuickRange = (preset: 'today' | 'week' | 'month' | 'last_month') => {
    if (preset === 'today') {
      setFromDate(todayStr);
      setToDate(todayStr);
      return;
    }
    if (preset === 'week') {
      setFromDate(shiftIsoDate(todayStr, -6));
      setToDate(todayStr);
      return;
    }
    if (preset === 'month') {
      setFromDate(monthStartStr);
      setToDate(todayStr);
      return;
    }
    // last_month
    const yearNum = parseInt(tzParts.year, 10);
    const monthNum = parseInt(tzParts.month, 10);
    const prevMonthYear = monthNum === 1 ? yearNum - 1 : yearNum;
    const prevMonth = monthNum === 1 ? 12 : monthNum - 1;
    const prevMonthStr = String(prevMonth).padStart(2, '0');
    const lastDayPrev = new Date(Date.UTC(prevMonthYear, prevMonth, 0)).getUTCDate();
    setFromDate(`${prevMonthYear}-${prevMonthStr}-01`);
    setToDate(`${prevMonthYear}-${prevMonthStr}-${String(lastDayPrev).padStart(2, '0')}`);
  };

  const formatSessionTimeDisplay = (seconds: number) => {
    if (seconds > 0 && seconds < 60) {
      return `${seconds}s (<1m)`;
    }
    return formatSecondsToHHMM(seconds);
  };

  const handleExportCsv = () => {
    const header = [
      'Date',
      'Day',
      'Employee Name',
      'Employee ID',
      'Role',
      'Entry #',
      'Check In',
      'Check Out',
      'Time Spent (HH:MM)',
      'Time Spent (Hours)',
      'Day Total (Hours)',
      'Device',
      'Notes',
    ];

    const rows: string[][] = [];
    dayGroups.forEach(dg => {
      const dayHrs = (dg.dayTotalSeconds / 3600).toFixed(2);
      dg.sessions.forEach(s => {
        const hrs = (s.sessionSeconds / 3600).toFixed(2);
        rows.push([
          dg.date,
          dg.weekday,
          (dg.user?.name || 'Unknown').replace(/,/g, ' '),
          dg.user?.employeeId || '',
          (dg.user?.role || '').replace('_', ' '),
          String(s.entryNumber),
          s.record.checkIn || '',
          s.record.checkOut || (s.isActiveToday ? 'Active' : 'Not Checked Out'),
          formatSessionTimeDisplay(s.sessionSeconds),
          hrs,
          dayHrs,
          s.record.checkInDevice || 'DESKTOP',
          (s.record.notes || '').replace(/,/g, ';'),
        ]);
      });
    });

    rows.push([
      'TOTAL',
      '',
      `${userSummaries.length} User(s)`,
      '',
      '',
      `${grandTotalEntries} Entries`,
      '',
      '',
      formatSecondsToHHMM(grandTotalSeconds),
      (grandTotalSeconds / 3600).toFixed(2),
      (grandTotalSeconds / 3600).toFixed(2),
      '',
      `${dayGroups.length} Day(s)`,
    ]);

    const csv = [header.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `checkin-checkout-report-${safeFromDate || 'start'}-to-${safeToDate || 'end'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const canChooseUsers = !isEmployee && primaryTab === 'team';

  return (
    <div className="space-y-4">
      {/* Info Banner + Role Scope Switcher */}
      <div className="bg-brand-50/70 border border-brand-200 p-4 rounded-2xl text-xs text-brand-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start space-x-3">
          <Clock className="w-5 h-5 text-brand-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-extrabold text-sm">Day-Wise Check-In &amp; Check-Out Session Report</p>
            <p className="text-zinc-600 mt-0.5">
              {isEmployee
                ? 'Individual attendance log displaying every daily check-in and check-out entry, time spent per session, daily totals, and cumulative total hours.'
                : isTeamLead
                ? 'View your individual check-in/out log or switch to Team Reports to inspect each team member’s daily sessions and total hours.'
                : 'Super Admin view: audit any user across all teams with day-wise multiple check-in/out logs, session durations, and total hours.'}
            </p>
          </div>
        </div>

        {(isTeamLead || isAdminOrHR) && onPrimaryTabChange && (
          <div className="flex items-center bg-white border border-brand-200 p-1 rounded-xl self-start sm:self-center flex-shrink-0">
            <button
              type="button"
              onClick={() => onPrimaryTabChange('my')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                primaryTab === 'my'
                  ? 'bg-brand-500 text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>My Report</span>
            </button>
            <button
              type="button"
              onClick={() => onPrimaryTabChange('team')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                primaryTab === 'team'
                  ? 'bg-brand-500 text-white shadow-xs'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>{isSuperAdmin ? 'All Users Report' : 'Team Member Report'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Filters Card: Date Selection + User Selection + Quick Presets + CSV Export */}
      <div className="card-clean p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-bold text-zinc-500 mr-1">Quick Range:</span>
            <button
              type="button"
              onClick={() => applyQuickRange('today')}
              className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-brand-500 text-zinc-800 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => applyQuickRange('week')}
              className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-brand-500 text-zinc-800 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
            >
              Last 7 Days
            </button>
            <button
              type="button"
              onClick={() => applyQuickRange('month')}
              className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-brand-500 text-zinc-800 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() => applyQuickRange('last_month')}
              className="px-2.5 py-1 rounded-lg bg-zinc-100 hover:bg-brand-500 text-zinc-800 hover:text-white text-[11px] font-bold cursor-pointer transition-colors"
            >
              Last Month
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Toggle date sort direction"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Date: {sortOrder === 'asc' ? 'Oldest First' : 'Newest First'}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-xl bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {/* From Date */}
          <div>
            <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900 focus:outline-none focus:border-brand-500"
            />
          </div>

          {/* To Date */}
          <div>
            <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900 focus:outline-none focus:border-brand-500"
            />
          </div>

          {/* Team Filter (for TL with multiple teams or Super Admin in Team/All view) */}
          {canChooseUsers && onSelectedTeamIdChange && (
            <div>
              <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                {isTeamLead ? 'My Led Team' : 'Filter by Team'}
              </label>
              <select
                value={selectedTeamId}
                onChange={(e) => {
                  onSelectedTeamIdChange(e.target.value);
                  setSelectedUserId('ALL');
                }}
                className="w-full px-3 py-2 bg-zinc-50 border border-zinc-200 rounded-xl font-bold text-zinc-900 focus:outline-none focus:border-brand-500 cursor-pointer"
              >
                <option value="ALL">
                  {isTeamLead ? `All Led Teams (${myLedTeams.length})` : `All Teams (${teams.length})`}
                </option>
                {(isTeamLead ? myLedTeams : teams).map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({getTeamMemberUsers(t, users).length} members)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* User Selection (TL & SuperAdmin in Team/All view; locked display for Employee or My Report) */}
          <div className={canChooseUsers && onSelectedTeamIdChange ? '' : 'lg:col-span-2'}>
            {canChooseUsers ? (
              <SearchableSelect
                label={isSuperAdmin ? 'Select User' : 'Select Team Member'}
                options={userSelectOptions}
                value={effectiveUserId}
                onChange={(val) => setSelectedUserId(val || 'ALL')}
                placeholder="Select user..."
                searchPlaceholder="Search by name or ID..."
              />
            ) : (
              <div>
                <label className="block text-[10px] font-bold text-zinc-500 uppercase mb-1">
                  User (Individual Report)
                </label>
                <div className="w-full px-3 py-2 bg-zinc-100 border border-zinc-200 rounded-xl font-bold text-zinc-700 flex items-center justify-between">
                  <span className="truncate">
                    {currentUser.name} {currentUser.employeeId ? `(${currentUser.employeeId})` : ''}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-white border border-zinc-200 text-zinc-500 uppercase">
                    {currentUser.role.replace('_', ' ')}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Top KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card-clean p-4 border-l-4 border-l-brand-500">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Selected Duration</p>
            <Calendar className="w-4 h-4 text-brand-500" />
          </div>
          <p className="text-sm font-black text-zinc-900 mt-1.5 font-mono">
            {safeFromDate ? formatDateDDMMYYYY(safeFromDate) : 'Start'} → {safeToDate ? formatDateDDMMYYYY(safeToDate) : 'End'}
          </p>
          <p className="text-[10px] text-zinc-500 mt-0.5">
            {userSummaries.length} user(s) with records
          </p>
        </div>

        <div className="card-clean p-4 border-l-4 border-l-blue-500">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Days Logged</p>
            <CheckCircle2 className="w-4 h-4 text-blue-500" />
          </div>
          <p className="text-2xl font-black text-zinc-900 font-mono mt-1">{dayGroups.length}</p>
          <p className="text-[10px] text-zinc-500 mt-0.5">User-day log group(s)</p>
        </div>

        <div className="card-clean p-4 border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Check-In / Out Entries</p>
            <LogIn className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-emerald-700 font-mono mt-1">{grandTotalEntries}</p>
          <p className="text-[10px] text-zinc-500 mt-0.5">Total recorded sessions</p>
        </div>

        <div className="card-clean p-4 border-l-4 border-l-zinc-900 bg-zinc-950 text-white">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider">Total Hours</p>
            <InfoTooltip
              title="Total Hours"
              content="Sum of time spent across all check-in and check-out sessions within the selected date range."
            />
          </div>
          <p className="text-2xl font-black text-brand-400 font-mono mt-1">
            {formatSecondsToHHMM(grandTotalSeconds)}
          </p>
          <p className="text-[10px] text-zinc-400 font-mono mt-0.5">
            {(grandTotalSeconds / 3600).toFixed(2)} hrs total
          </p>
        </div>
      </div>

      {/* User-Wise Summary Breakdown when viewing multiple users */}
      {canChooseUsers && effectiveUserId === 'ALL' && userSummaries.length > 1 && (
        <div className="card-clean overflow-hidden">
          <div className="p-4 border-b border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
            <h3 className="font-extrabold text-sm text-zinc-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-brand-500" />
              User-Wise Total Hours Summary
            </h3>
            <span className="text-xs font-bold text-zinc-500">{userSummaries.length} User(s)</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4 text-center">Days Logged</th>
                  <th className="py-2.5 px-4 text-center">Check-In / Out Entries</th>
                  <th className="py-2.5 px-4 text-right">Total Time Spent</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {userSummaries.map(us => (
                  <tr key={us.userId} className="hover:bg-zinc-50 transition-colors">
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-2">
                        {us.user?.avatar ? (
                          <img
                            src={us.user.avatar}
                            alt={us.user.name}
                            className="w-7 h-7 rounded-full object-cover border border-zinc-200"
                          />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-brand-100 text-brand-700 font-bold flex items-center justify-center text-[11px]">
                            {us.user?.name?.charAt(0) || 'U'}
                          </div>
                        )}
                        <div>
                          <p className="font-bold text-zinc-900">
                            {us.user?.name || 'Unknown'}{' '}
                            {us.user?.employeeId && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[9px] font-mono font-bold text-zinc-700">
                                {us.user.employeeId}
                              </span>
                            )}
                          </p>
                          <p className="text-[10px] text-zinc-500">{us.user?.title || us.user?.role?.replace('_', ' ')}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono font-bold text-zinc-800">{us.daysCount}</td>
                    <td className="py-2.5 px-4 text-center font-mono font-bold text-zinc-800">{us.entriesCount}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-extrabold text-brand-600">
                      {formatSecondsToHHMM(us.totalSeconds)}{' '}
                      <span className="text-[10px] text-zinc-500 font-normal">
                        ({(us.totalSeconds / 3600).toFixed(2)} hrs)
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedUserId(us.userId)}
                        className="px-2.5 py-1 rounded-lg bg-brand-50 hover:bg-brand-500 text-brand-700 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                      >
                        View User Log →
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main Day-Wise Check-In & Check-Out Log Table */}
      <div className="card-clean overflow-hidden">
        <div className="p-4 border-b border-zinc-100 bg-zinc-50/70 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-extrabold text-sm text-zinc-900">
              Day-Wise Check-In &amp; Check-Out Log
            </h3>
            <p className="text-[11px] text-zinc-500">
              Showing {dayGroups.length} day(s) and {grandTotalEntries} check-in / check-out session(s)
            </p>
          </div>
          {effectiveUserId !== 'ALL' && canChooseUsers && (
            <button
              type="button"
              onClick={() => setSelectedUserId('ALL')}
              className="px-3 py-1 rounded-lg bg-zinc-200 hover:bg-zinc-300 text-zinc-800 text-[11px] font-bold cursor-pointer"
            >
              Show All Users in Scope
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-600 font-bold uppercase tracking-wider text-[10px]">
              <tr>
                <th className="py-3 px-4">Date &amp; Day</th>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4 text-center">Entry</th>
                <th className="py-3 px-4">Check In</th>
                <th className="py-3 px-4">Check Out</th>
                <th className="py-3 px-4 text-right">Duration (Time Spent)</th>
                <th className="py-3 px-4">Device &amp; Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {dayGroups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-zinc-400 font-medium">
                    No check-in / check-out records found for the selected user and date range.
                  </td>
                </tr>
              ) : (
                dayGroups.map(dg => (
                  <React.Fragment key={dg.key}>
                    {/* Day Group Banner Row */}
                    <tr className="bg-zinc-50/90 border-t border-zinc-200">
                      <td colSpan={5} className="py-2 px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-extrabold text-zinc-950">
                            {formatDateDDMMYYYY(dg.date)}
                          </span>
                          <span className="text-[11px] font-semibold text-zinc-500">
                            ({dg.weekday})
                          </span>
                          <span className="text-zinc-300">•</span>
                          <span className="font-bold text-zinc-800">
                            {dg.user?.name || 'Unknown'}
                          </span>
                          {dg.user?.employeeId && (
                            <span className="px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-800 text-[9px] font-mono font-black">
                              {dg.user.employeeId}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-[10px] font-bold">
                            {dg.sessions.length} {dg.sessions.length === 1 ? 'Entry' : 'Entries'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-4 text-right whitespace-nowrap">
                        <span className="text-[10px] font-bold text-zinc-500 uppercase mr-1.5">Day Total:</span>
                        <span className="font-mono font-black text-brand-600">
                          {formatDurationCompact(dg.dayTotalSeconds)}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500 ml-1">
                          ({(dg.dayTotalSeconds / 3600).toFixed(2)}h)
                        </span>
                      </td>
                      <td className="py-2 px-4" />
                    </tr>

                    {/* Individual Check-In / Check-Out Session Rows */}
                    {dg.sessions.map(s => {
                      const DeviceIcon =
                        s.record.checkInDevice === 'MOBILE'
                          ? Smartphone
                          : s.record.checkInDevice === 'TABLET'
                          ? Tablet
                          : Monitor;

                      return (
                        <tr key={s.record.id} className="hover:bg-orange-50/30 transition-colors">
                          <td className="py-2.5 px-4 text-zinc-400 font-mono text-[11px] pl-6">
                            ↳ {formatDateDDMMYYYY(dg.date)}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="font-semibold text-zinc-700">{dg.user?.name || 'Unknown'}</span>
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-700 font-mono font-bold text-[10px]">
                              #{s.entryNumber}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="font-mono font-bold text-emerald-700">
                                {s.record.checkIn || '--:--'}
                              </span>
                              {s.isFirstEntryLate && (
                                <span
                                  className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold border border-amber-200 inline-flex items-center gap-0.5"
                                  title={`First punch-in after ${systemSettings.morningPunchInThreshold || '09:30 AM'}`}
                                >
                                  <AlertTriangle className="w-2.5 h-2.5" /> Late
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {s.record.checkOut ? (
                              <div className="flex items-center gap-1.5">
                                <LogOut className="w-3.5 h-3.5 text-rose-600" />
                                <span className="font-mono font-bold text-rose-700">
                                  {s.record.checkOut}
                                </span>
                              </div>
                            ) : s.isActiveToday ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold inline-flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                Active Session
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                Not Checked Out
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <span className="font-mono font-extrabold text-zinc-900">
                              {formatSessionTimeDisplay(s.sessionSeconds)}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-500 ml-1.5">
                              ({(s.sessionSeconds / 3600).toFixed(2)} hrs)
                            </span>
                          </td>
                          <td className="py-2.5 px-4 max-w-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 text-[10px] font-bold">
                                <DeviceIcon className="w-3 h-3" />
                                {s.record.checkInDevice || 'DESKTOP'}
                              </span>
                              {s.record.checkInLocationLabel && (
                                <span
                                  className="inline-flex items-center gap-1 text-[10px] text-zinc-500 truncate max-w-[160px]"
                                  title={s.record.checkInLocationLabel}
                                >
                                  <MapPin className="w-3 h-3 text-brand-500 flex-shrink-0" />
                                  <span className="truncate">{s.record.checkInLocationLabel}</span>
                                </span>
                              )}
                            </div>
                            {s.record.notes && (
                              <p className="text-[10px] text-zinc-500 truncate mt-0.5" title={s.record.notes}>
                                {s.record.notes}
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>

            {/* End of Report: Grand Total Hours Row */}
            <tfoot className="bg-zinc-950 text-white border-t-2 border-brand-500">
              <tr>
                <td colSpan={3} className="py-3.5 px-4 font-extrabold text-xs uppercase tracking-wider">
                  End of Report — Total Summary
                </td>
                <td colSpan={2} className="py-3.5 px-4 text-xs text-zinc-300 font-semibold">
                  {dayGroups.length} Day(s) • {grandTotalEntries} Check-In / Check-Out Session(s)
                </td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                  <div className="font-mono font-black text-base text-brand-400">
                    {formatSecondsToHHMM(grandTotalSeconds)}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-300">
                    Total: {(grandTotalSeconds / 3600).toFixed(2)} hrs
                  </div>
                </td>
                <td className="py-3.5 px-4 text-[11px] text-zinc-400">
                  {safeFromDate ? formatDateDDMMYYYY(safeFromDate) : 'Start'} to{' '}
                  {safeToDate ? formatDateDDMMYYYY(safeToDate) : 'End'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};
