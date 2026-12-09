'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useSystem } from '@/context/SystemContext';
import {
  AlertTriangle,
  LogIn,
  LogOut,
  Clock,
  Calendar,
  ShieldAlert,
} from 'lucide-react';
import { formatTimeInTimezone, resolveSystemTimezone } from '@/lib/utils';

export const CheckInReminderPopup: React.FC = () => {
  const router = useRouter();
  const { currentUser, isCheckedIn, toggleCheckIn, logout, systemSettings } = useSystem();
  const [currentTime, setCurrentTime] = useState('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        formatTimeInTimezone(now, systemSettings.timezone, {
          includeSeconds: true,
          timeFormat: systemSettings.timeFormat,
        })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [systemSettings.timezone, systemSettings.timeFormat]);

  // Force mandatory Check-In gate exclusively for Employee and Team Leader roles until checked in
  if (!currentUser || (currentUser.role !== 'EMPLOYEE' && currentUser.role !== 'TEAM_LEADER') || isCheckedIn) {
    return null;
  }

  const todayDateStr = new Intl.DateTimeFormat('en-US', {
    timeZone: resolveSystemTimezone(systemSettings.timezone),
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date());

  const handleCheckInClick = () => {
    toggleCheckIn();
  };

  const handleSignOutClick = () => {
    logout();
    router.replace('/login');
  };

  // Full Non-Dismissible Blocking Check-In Gate Modal
  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[55] bg-black/75 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200 select-none"
    >
      <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border-2 border-rose-500/50 animate-in zoom-in-95 duration-200">
        
        {/* Top Vibrant Header */}
        <div className="bg-gradient-to-r from-rose-600 via-brand-500 to-orange-600 text-white p-6 relative overflow-hidden">
          <div className="absolute -right-8 -bottom-8 w-36 h-36 bg-white/10 rounded-full blur-xl pointer-events-none" />
          
          <div className="flex items-start justify-between relative z-10">
            <div className="flex items-center space-x-3">
              <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center ring-2 ring-white/40 shadow-inner">
                <AlertTriangle className="w-6 h-6 text-amber-200 animate-pulse" />
              </div>
              <div>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-white/20 text-white border border-white/30">
                  Mandatory Action Required
                </span>
                <h2 className="text-xl font-black tracking-tight mt-1 text-white">
                  Check-In Required to Continue
                </h2>
              </div>
            </div>
          </div>

          {/* Date & Time Bar */}
          <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between text-xs text-white/95 font-semibold">
            <div className="flex items-center space-x-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-200" />
              <span>{todayDateStr}</span>
            </div>
            <div className="flex items-center space-x-1.5 font-mono">
              <Clock className="w-3.5 h-3.5 text-amber-200 animate-pulse" />
              <span>{currentTime}</span>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4 text-xs">
          <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 text-rose-900 space-y-2">
            <p className="font-extrabold text-sm text-rose-950 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-600" /> Hello, {currentUser.name}!
            </p>
            <p className="text-zinc-700 leading-relaxed">
              Team Leader and Employee users <strong>must Check In first</strong> before creating records or accessing any system functionality. Please complete Check-In below to unlock your workspace.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="font-bold text-zinc-800 text-[11px] uppercase tracking-wider">
              System Access Locked Until Check-In:
            </p>
            <div className="grid grid-cols-1 gap-2 text-zinc-600">
              <div className="flex items-center space-x-2 bg-zinc-50 p-2.5 rounded-xl border border-zinc-100">
                <span className="w-2 h-2 rounded-full bg-rose-500 flex-shrink-0" />
                <span>Tasks, timers, leaves, projects &amp; requests are locked until Check-In</span>
              </div>
              <div className="flex items-center space-x-2 bg-zinc-50 p-2.5 rounded-xl border border-zinc-100">
                <span className="w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />
                <span>You must Check In first to record your shift start time</span>
              </div>
              <div className="flex items-center space-x-2 bg-zinc-50 p-2.5 rounded-xl border border-zinc-100">
                <span className="w-2 h-2 rounded-full bg-emerald-500 flex-shrink-0" />
                <span>All modules unlock immediately once Check-In completes</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-zinc-100 flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              onClick={handleCheckInClick}
              className="w-full sm:flex-1 py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-extrabold rounded-2xl text-sm shadow-lg shadow-emerald-500/25 transition-all cursor-pointer flex items-center justify-center space-x-2 hover:scale-[1.02]"
            >
              <LogIn className="w-4 h-4" />
              <span>Check In Now (Unlock Access)</span>
            </button>

            <button
              type="button"
              onClick={handleSignOutClick}
              className="w-full sm:w-auto px-4 py-3.5 text-zinc-600 hover:text-rose-700 hover:bg-rose-50 border border-zinc-200 font-bold rounded-2xl transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
