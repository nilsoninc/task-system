'use client';

import React from 'react';
import { useSystem } from '@/context/SystemContext';
import { Siren, X } from 'lucide-react';

/**
 * Renders immediate action alerts (e.g., Check-In GPS permission failure) as a prominent popup dialog.
 * Daily system alerts, birthdays, holidays, events, and priority tasks display exclusively inside
 * the login DailyBriefingPopup modal dialog on every login.
 */
export const GlobalAlertBanner: React.FC = () => {
  const { currentUser, actionAlert, dismissActionAlert } = useSystem();

  if (!currentUser || !actionAlert) return null;

  const isUrgent = actionAlert.severity === 'URGENT';
  const isWarning = actionAlert.severity === 'WARNING';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      className="fixed inset-0 z-[75] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
    >
      <div className="bg-white w-full max-w-md rounded-3xl border border-zinc-200 shadow-2xl overflow-hidden animate-in zoom-in-95">
        <div
          className={`p-5 flex items-center justify-between gap-3 ${
            isUrgent
              ? 'bg-rose-600 text-white'
              : isWarning
              ? 'bg-amber-500 text-zinc-950'
              : 'bg-zinc-950 text-white'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-black/20">
              <Siren className="w-5 h-5" />
            </div>
            <h3 className="text-sm sm:text-base font-black tracking-tight">{actionAlert.title}</h3>
          </div>
          <button
            type="button"
            onClick={dismissActionAlert}
            className="p-1.5 rounded-lg hover:bg-black/20 transition-colors cursor-pointer"
            aria-label="Close alert dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-xs sm:text-sm text-zinc-800 font-medium leading-relaxed">
            {actionAlert.message}
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={dismissActionAlert}
              className="px-5 py-2.5 bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 border border-zinc-800 hover:border-brand-500 rounded-xl text-xs font-extrabold cursor-pointer transition-all"
            >
              Acknowledge
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
