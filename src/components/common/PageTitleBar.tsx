'use client';

import React from 'react';
import { useSystem } from '@/context/SystemContext';
import { formatTime } from '@/lib/utils';
import { LogIn, LogOut } from 'lucide-react';

interface PageTitleBarProps {
  badge?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  /** Actions rendered inside the Title bar (if totalButtons <= 3) or right-aligned below it (if > 3) */
  actions?: React.ReactNode;
  /** Number of interactive buttons inside `actions` (not counting Check-In/Out, which is added automatically) */
  actionButtonCount?: number;
  /** Whether to show the right-side Check In / Check Out button for non-Superadmin roles (default: true) */
  showCheckInControl?: boolean;
  /** Force keeping action buttons inside the Title Bar right side */
  keepActionsInTitleBar?: boolean;
}

export const PageTitleBar: React.FC<PageTitleBarProps> = ({
  badge,
  title,
  subtitle,
  actions,
  actionButtonCount = 0,
  showCheckInControl = true,
  keepActionsInTitleBar = false,
}) => {
  const { currentUser, isCheckedIn, activeWorkSeconds, toggleCheckIn } = useSystem();

  if (!currentUser) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const hasCheckInButton = showCheckInControl && !isSuperAdmin;
  const totalButtons = actionButtonCount + (hasCheckInButton ? 1 : 0);

  // Rule: "only put the button outside the title bar where we have more then 3 button, else keep into the bar"
  const putActionsOutside = !keepActionsInTitleBar && Boolean(actions) && totalButtons > 3;

  const checkInButtonWidget = hasCheckInButton ? (
    <div className="flex items-center gap-2.5 bg-zinc-900/90 border border-zinc-700/90 px-3 py-1.5 rounded-2xl shadow-sm">
      <div className="text-left leading-tight hidden sm:block">
        <span className="text-[9px] uppercase font-black text-zinc-400 tracking-wider flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${isCheckedIn ? 'bg-emerald-500 animate-pulse' : 'bg-zinc-500'}`} />
          {isCheckedIn ? 'Checked In' : 'Checked Out'}
        </span>
        <span className="font-mono text-xs font-extrabold text-white block mt-0.5">
          {formatTime(activeWorkSeconds)}
        </span>
      </div>
      <button
        type="button"
        onClick={toggleCheckIn}
        className="px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer flex items-center gap-1.5 shadow-sm bg-brand-500 hover:bg-white text-white hover:text-brand-500 active:scale-95 whitespace-nowrap"
        title={isCheckedIn ? 'Click to Check Out (auto-stops running task)' : 'Click to Check In'}
      >
        {isCheckedIn ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
        <span>{isCheckedIn ? 'Check Out' : 'Check In'}</span>
      </button>
    </div>
  ) : null;

  return (
    <div className="space-y-3">
      {/* Black Title Bar Block (Buttons: Orange bg + White text -> Hover: White bg + Orange text) */}
      <section className="title-bar-block bg-zinc-950 text-white rounded-3xl p-4 sm:p-6 shadow-bento border border-zinc-900 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-72 h-72 bg-brand-500/12 rounded-full blur-3xl pointer-events-none -mr-16 -mt-16" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left Side: Title + Subtitle */}
          <div className="space-y-1.5 min-w-0">
            {badge && <div className="flex flex-wrap items-center gap-2">{badge}</div>}
            <div className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight flex flex-wrap items-center gap-2">
              {title}
            </div>
            {subtitle && (
              <p className="text-xs sm:text-sm text-zinc-300 max-w-3xl leading-relaxed font-normal">
                {subtitle}
              </p>
            )}
          </div>

          {/* Right Side: <= 3 buttons stay inside the Title Bar + Check In/Out always in Title Bar right side */}
          {(checkInButtonWidget || (!putActionsOutside && actions)) && (
            <div className="flex flex-wrap items-center justify-start lg:justify-end gap-2.5 flex-shrink-0">
              {!putActionsOutside && actions}
              {checkInButtonWidget}
            </div>
          )}
        </div>
      </section>

      {/* Overflow Action Bar (> 3 total buttons): placed outside below the Title Bar, right aligned */}
      {putActionsOutside && actions && (
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {actions}
        </div>
      )}
    </div>
  );
};
