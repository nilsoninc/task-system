'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useSystem } from '@/context/SystemContext';
import { formatDateDDMMYYYY, isAlertVisibleToUser } from '@/lib/utils';
import {
  X,
  Cake,
  Calendar,
  Flag,
  Users,
  CheckSquare,
  BellRing,
  Sparkles,
  LogIn,
  AlertTriangle,
  ArrowRight,
  Clock
} from 'lucide-react';

interface DailyBriefingPopupProps {
  onVisibilityChange?: (visible: boolean) => void;
}

export const DailyBriefingPopup: React.FC<DailyBriefingPopupProps> = ({ onVisibilityChange }) => {
  const {
    currentUser,
    users,
    teams,
    tasks,
    events,
    leaveApplications,
    systemAlerts,
    isCheckedIn,
    toggleCheckIn
  } = useSystem();

  const [isOpen, setIsOpen] = useState(false);

  const today = useMemo(() => new Date(), []);
  const todayStr = useMemo(() => {
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, [today]);

  const loginSessionTs =
    currentUser && typeof window !== 'undefined'
      ? localStorage.getItem(`task_system_login_ts_${currentUser.id}`) || 'session'
      : 'session';
  const storageKey = currentUser
    ? `daily_briefing_seen_${currentUser.id}_${todayStr}_${loginSessionTs}`
    : null;

  // Helper: compare YYYY-MM-DD day difference from today
  const getDayDiff = (dateStr: string): number => {
    const clean = dateStr.split('T')[0];
    const target = new Date(`${clean}T00:00:00`);
    const base = new Date(`${todayStr}T00:00:00`);
    return Math.round((target.getTime() - base.getTime()) / (1000 * 60 * 60 * 24));
  };

  // End of current week (Sunday)
  const endOfWeekDiff = useMemo(() => {
    const day = today.getDay(); // 0=Sun, 1=Mon ... 6=Sat
    return day === 0 ? 0 : 7 - day;
  }, [today]);

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  // 1. Today's Birthdays (matched by MM-DD)
  const todaysBirthdays = useMemo(() => {
    const todayMMDD = todayStr.slice(5); // MM-DD
    return users.filter(u => u.birthDate && u.birthDate.slice(5) === todayMMDD);
  }, [users, todayStr]);

  // 2. Upcoming Public Holidays (coming in next 5 days OR within current week)
  const upcomingHolidays = useMemo(() => {
    const maxDiff = Math.max(5, endOfWeekDiff);
    return events
      .filter(ev => {
        if (!ev.isHoliday && ev.type !== 'HOLIDAY') return false;
        const diff = getDayDiff(ev.date);
        return diff >= 0 && diff <= maxDiff;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [events, endOfWeekDiff, todayStr]);

  // 3. Today's & Upcoming Events (coming in next 3 days OR within current week)
  const upcomingEvents = useMemo(() => {
    const maxDiff = Math.max(3, endOfWeekDiff);
    return events
      .filter(ev => {
        if (ev.isHoliday || ev.type === 'HOLIDAY') return false;
        const diff = getDayDiff(ev.date);
        return diff >= 0 && diff <= maxDiff;
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [events, endOfWeekDiff, todayStr]);

  // 4. Super Admin: Employees on Approved Leave Today
  const employeesOnLeaveToday = useMemo(() => {
    if (!isSuperAdmin) return [];
    const activeUserIds = new Set(users.map(u => u.id));
    return leaveApplications.filter(l => {
      if (l.isSoftDeleted || l.status !== 'APPROVED' || !activeUserIds.has(l.userId)) return false;
      return todayStr >= l.startDate && todayStr <= l.endDate;
    });
  }, [isSuperAdmin, leaveApplications, users, todayStr]);

  // 5. Employee / Team Leader: Specific Tasks (with priority & deadline, red highlight for overdue/today/urgent)
  const myActiveTasks = useMemo(() => {
    if (!currentUser || isSuperAdmin) return [];
    return tasks
      .filter(t => !t.isSoftDeleted && t.status !== 'COMPLETED' && t.assigneeId === currentUser.id)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [tasks, currentUser, isSuperAdmin]);

  // 6. Alerts from Team Leader / Super Admin (All Users, Specific Team, or User-Specific)
  const activeAlerts = useMemo(() => {
    if (!currentUser) return [];
    return systemAlerts
      .filter(a => isAlertVisibleToUser(a, currentUser, teams, todayStr))
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
  }, [systemAlerts, currentUser, teams, todayStr]);

  const hasAnyContent =
    todaysBirthdays.length > 0 ||
    upcomingHolidays.length > 0 ||
    upcomingEvents.length > 0 ||
    employeesOnLeaveToday.length > 0 ||
    myActiveTasks.length > 0 ||
    activeAlerts.length > 0;

  useEffect(() => {
    if (!currentUser || !storageKey || !hasAnyContent) {
      setIsOpen(false);
      onVisibilityChange?.(false);
      return;
    }

    const alreadySeen = typeof window !== 'undefined' ? localStorage.getItem(storageKey) : '1';
    if (!alreadySeen) {
      setIsOpen(true);
      onVisibilityChange?.(true);
    } else {
      setIsOpen(false);
      onVisibilityChange?.(false);
    }
  }, [currentUser, storageKey, hasAnyContent, onVisibilityChange]);

  const handleDismiss = () => {
    if (storageKey && typeof window !== 'undefined') {
      localStorage.setItem(storageKey, '1');
    }
    setIsOpen(false);
    onVisibilityChange?.(false);
  };

  if (!currentUser || !isOpen || !hasAnyContent) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95">
        
        {/* Obsidian + Royal Orange Header */}
        <div className="bg-zinc-950 text-white p-6 relative overflow-hidden">
          <div className="absolute -right-10 -top-10 w-44 h-44 bg-brand-500/20 rounded-full blur-2xl pointer-events-none" />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-brand-500 text-white">
                  Daily Briefing
                </span>
                <span className="text-xs text-zinc-400 font-mono">{formatDateDDMMYYYY(todayStr)}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-brand-500" />
                Welcome back, {currentUser.name}{currentUser.employeeId ? ` (${currentUser.employeeId})` : ''}
              </h2>
              <p className="text-xs text-zinc-400 mt-1">
                {isSuperAdmin
                  ? "Today's workforce overview, upcoming holidays, birthdays & company events."
                  : "Your daily tasks, birthdays, upcoming holidays, events & team alerts."}
              </p>
            </div>
            <button
              onClick={handleDismiss}
              className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-xl transition-colors cursor-pointer"
              aria-label="Close daily briefing"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Unified Content Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-xs flex-1">
          
          {/* Optional Inline Check-In Prompt (avoids two overlapping popups at login) */}
          {!isCheckedIn && !isSuperAdmin && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center flex-shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-extrabold text-rose-950">Attendance Check-In Pending</p>
                  <p className="text-[11px] text-rose-800">Check in now to start tracking work hours and task timers.</p>
                </div>
              </div>
              <button
                onClick={toggleCheckIn}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5 flex-shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Check In Now</span>
              </button>
            </div>
          )}

          {/* 1. Today's Birthdays */}
          {todaysBirthdays.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="font-black text-xs uppercase tracking-wider text-zinc-900 flex items-center gap-1.5">
                <Cake className="w-4 h-4 text-brand-500" /> Today&apos;s Birthday Celebration ({todaysBirthdays.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {todaysBirthdays.map(b => (
                  <div key={b.id} className="p-3 bg-orange-50/70 border border-orange-200 rounded-2xl flex items-center gap-3">
                    <img
                      src={b.avatar}
                      alt={b.name}
                      className="w-11 h-11 rounded-full object-cover ring-2 ring-brand-500 flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-extrabold text-sm text-zinc-950 truncate">
                        {b.name} {b.employeeId ? `(${b.employeeId})` : ''} 🎂
                      </p>
                      <p className="text-[11px] font-bold text-brand-700 truncate">{b.title}</p>
                      <p className="text-[10px] text-zinc-500">Wishing them a wonderful birthday today!</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. Prominent Alerts from Team Leader / Super Admin */}
          {activeAlerts.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="font-black text-xs uppercase tracking-wider text-zinc-950 flex items-center gap-1.5">
                <BellRing className="w-4 h-4 text-brand-500" /> Prominent System Alerts &amp; Announcements ({activeAlerts.length})
              </h3>
              <div className="space-y-2.5">
                {activeAlerts.map(al => {
                  const isUrgent = al.severity === 'URGENT';
                  const isWarning = al.severity === 'WARNING';
                  return (
                    <div
                      key={al.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border-2 border-l-8 shadow-xs ${
                        isUrgent
                          ? 'bg-rose-50 border-rose-400 border-l-rose-600 text-rose-950'
                          : isWarning
                          ? 'bg-amber-50 border-amber-400 border-l-amber-600 text-amber-950'
                          : 'bg-sky-50 border-sky-300 border-l-sky-600 text-sky-950'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                              isUrgent
                                ? 'bg-rose-600 text-white'
                                : isWarning
                                ? 'bg-amber-500 text-zinc-950'
                                : 'bg-sky-600 text-white'
                            }`}
                          >
                            {al.severity || 'INFO'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-black/10">
                            {al.category || 'General'}
                          </span>
                          <span className="font-black text-xs sm:text-sm">{al.title}</span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-zinc-200 text-zinc-700">
                          From: {al.createdByName} ({al.createdByRole.replace('_', ' ')})
                        </span>
                      </div>
                      <p className="text-xs mt-1.5 leading-relaxed font-semibold opacity-95">{al.message}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Super Admin: Employees on Leave Today */}
          {isSuperAdmin && employeesOnLeaveToday.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="font-black text-xs uppercase tracking-wider text-zinc-900 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-brand-500" /> Employees on Leave Today ({employeesOnLeaveToday.length})
              </h3>
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-2xl overflow-hidden">
                {employeesOnLeaveToday.map(l => (
                  <div key={l.id} className="p-3 bg-zinc-50/70 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-zinc-950">
                        {l.userName}
                        {(() => {
                          const emp = users.find(u => u.id === l.userId);
                          return emp?.employeeId ? ` (${emp.employeeId})` : '';
                        })()}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {l.leaveType} ({l.days}d) • {formatDateDDMMYYYY(l.startDate)} – {formatDateDDMMYYYY(l.endDate)}
                      </p>
                    </div>
                    {l.workInAbsence && (
                      <span className="text-[10px] font-semibold bg-orange-50 text-brand-700 border border-orange-200 px-2 py-1 rounded-lg">
                        Handover: {l.workInAbsence}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Employee / Team Leader: Specific Tasks with Priority & Deadline */}
          {!isSuperAdmin && myActiveTasks.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-xs uppercase tracking-wider text-zinc-900 flex items-center gap-1.5">
                  <CheckSquare className="w-4 h-4 text-brand-500" /> Your Priority & Deadline Tasks ({myActiveTasks.length})
                </h3>
                <Link
                  href="/tasks"
                  onClick={handleDismiss}
                  className="text-[11px] font-bold text-brand-600 hover:underline flex items-center gap-0.5"
                >
                  Open Task Board <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {myActiveTasks.map(t => {
                  const isOverdueOrToday = t.dueDate <= todayStr;
                  const isHighRisk = isOverdueOrToday || t.priority === 'URGENT';
                  return (
                    <div
                      key={t.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                        isHighRisk
                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                          : 'bg-zinc-50 border-zinc-200 text-zinc-900'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[9px] font-black uppercase ${
                              isHighRisk ? 'bg-rose-600 text-white' : 'bg-zinc-200 text-zinc-800'
                            }`}
                          >
                            {t.priority}
                          </span>
                          <span className={`text-[10px] font-bold flex items-center gap-1 ${isHighRisk ? 'text-rose-700' : 'text-zinc-500'}`}>
                            <Clock className="w-3 h-3" />
                            Due: {formatDateDDMMYYYY(t.dueDate)}
                            {t.dueDate < todayStr ? ' (Overdue)' : t.dueDate === todayStr ? ' (Due Today)' : ''}
                          </span>
                        </div>
                        <p className={`font-bold text-xs mt-1 truncate ${isHighRisk ? 'text-rose-950' : 'text-zinc-900'}`}>
                          {t.title}
                        </p>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-white border border-zinc-200 text-zinc-700 flex-shrink-0">
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 5. Upcoming Public Holidays (Next 5 Days / Current Week) */}
          {upcomingHolidays.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="font-black text-xs uppercase tracking-wider text-zinc-900 flex items-center gap-1.5">
                <Flag className="w-4 h-4 text-brand-500" /> Upcoming Public Holidays ({upcomingHolidays.length})
              </h3>
              <div className="space-y-2">
                {upcomingHolidays.map(h => (
                  <div key={h.id} className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-amber-950">{h.title}</p>
                      <p className="text-[11px] text-amber-800 mt-0.5">{h.description}</p>
                    </div>
                    <span className="px-2.5 py-1 bg-amber-200 text-amber-950 rounded-lg font-mono font-black text-[11px] flex-shrink-0">
                      {formatDateDDMMYYYY(h.date)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. Today's & Upcoming Events (Next 3 Days / Current Week) */}
          {upcomingEvents.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="font-black text-xs uppercase tracking-wider text-zinc-900 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-brand-500" /> Today&apos;s & Upcoming Events ({upcomingEvents.length})
              </h3>
              <div className="space-y-2">
                {upcomingEvents.map(ev => (
                  <div key={ev.id} className="p-3 bg-zinc-50 border border-zinc-200 rounded-2xl flex items-center justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-zinc-950">{ev.title}</p>
                      <p className="text-[11px] text-zinc-600 mt-0.5">{ev.description}</p>
                    </div>
                    <span className="px-2.5 py-1 bg-zinc-950 text-white rounded-lg font-mono font-bold text-[11px] flex-shrink-0">
                      {formatDateDDMMYYYY(ev.date)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-100 bg-zinc-50 flex justify-end">
          <button
            onClick={handleDismiss}
            className="px-6 py-2.5 bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 border border-zinc-800 hover:border-brand-500 rounded-xl text-xs font-extrabold cursor-pointer transition-all shadow-sm"
          >
            Acknowledge &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
};
