'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import './globals.css';
import { SystemProvider, useSystem } from '@/context/SystemContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { Navbar } from '@/components/layout/Navbar';
import { GlobalAlertBanner } from '@/components/layout/GlobalAlertBanner';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { CheckInReminderPopup } from '@/components/modals/CheckInReminderPopup';
import { DailyBriefingPopup } from '@/components/modals/DailyBriefingPopup';
import { isMobileOrTabletDevice } from '@/lib/deviceLocation';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

function LayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    currentUser,
    isLoading,
    isCheckedIn,
    isProcessingRequest,
    processingMessage,
    refreshAllData,
    systemSettings,
    logout,
    toastMessage,
    dismissToast,
  } = useSystem();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const isLoginPage = pathname === '/login';
  const mustCheckInFirst =
    Boolean(currentUser) &&
    (currentUser?.role === 'EMPLOYEE' || currentUser?.role === 'TEAM_LEADER') &&
    !isCheckedIn;

  // Close mobile menu and refresh data on route navigation so every page reflects latest activity
  useEffect(() => {
    setIsMobileMenuOpen(false);
    if (currentUser && !isLoginPage) {
      refreshAllData();
    }
  }, [pathname]);

  // Strict authentication & role route guards
  useEffect(() => {
    if (!isLoading && !currentUser && !isLoginPage) {
      router.replace('/login');
      return;
    }
    if (!isLoading && currentUser) {
      if (pathname === '/chat') {
        router.replace('/requests');
        return;
      }
      if (pathname === '/admin' && currentUser.role !== 'SUPER_ADMIN' && currentUser.role !== 'ADMIN_HR') {
        router.replace('/');
        return;
      }
      if (pathname === '/team-dashboard' && currentUser.role !== 'TEAM_LEADER') {
        router.replace('/');
        return;
      }
      if (
        systemSettings.restrictMobileToSuperAdmin &&
        currentUser.role !== 'SUPER_ADMIN' &&
        isMobileOrTabletDevice()
      ) {
        logout();
        router.replace('/login');
        return;
      }
    }
  }, [isLoading, currentUser, isLoginPage, pathname, router, systemSettings.restrictMobileToSuperAdmin, logout]);

  const processingOverlay = isProcessingRequest ? (
    <div
      role="status"
      aria-live="assertive"
      aria-busy="true"
      className="fixed inset-0 z-[95] bg-zinc-950/50 backdrop-blur-[2px] flex items-center justify-center p-4 cursor-wait select-none"
    >
      <div className="bg-white border border-zinc-200 rounded-3xl px-7 py-6 shadow-2xl flex flex-col items-center gap-3.5 max-w-xs w-full text-center animate-in fade-in zoom-in-95 duration-150">
        <div className="relative flex items-center justify-center w-12 h-12">
          <div className="absolute inset-0 rounded-full border-4 border-brand-500/20" />
          <div className="w-12 h-12 rounded-full border-4 border-zinc-200 border-t-brand-500 animate-spin" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-black text-zinc-950 tracking-tight">
            {processingMessage || 'Working on your request...'}
          </p>
          <p className="text-[11px] font-medium text-zinc-500">
            Please wait until this request finishes processing.
          </p>
        </div>
        <div className="w-full h-1.5 bg-zinc-100 rounded-full overflow-hidden">
          <div className="h-full w-1/2 bg-brand-500 rounded-full animate-pulse" />
        </div>
      </div>
    </div>
  ) : null;

  if (isLoginPage) {
    return (
      <>
        <main className="min-h-screen bg-black">{children}</main>
        {processingOverlay}
      </>
    );
  }

  if (isLoading || !currentUser) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 rounded-full border-4 border-zinc-200 border-t-brand-500 animate-spin" />
        <p className="text-zinc-600 text-sm font-semibold tracking-tight">
          {isLoading ? 'Initializing Penguin Peak OS…' : 'Authentication required. Redirecting to sign in…'}
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-white text-zinc-950 antialiased">
      {/* Responsive Sidebar (Desktop fixed + Mobile slide-out drawer) */}
      <Sidebar
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        <Navbar onOpenMobileMenu={() => setIsMobileMenuOpen(true)} />
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-24 lg:pb-8 overflow-y-auto bg-white w-full">
          <GlobalAlertBanner />
          {children}
        </main>
      </div>

      {/* Mobile & Tablet Thumb-Friendly Bottom Navigation */}
      <MobileBottomNav onOpenMoreMenu={() => setIsMobileMenuOpen(true)} />

      {/* Mandatory Check-In Gate for Employee & Team Leader before accessing any function */}
      <CheckInReminderPopup />

      {/* Unified First-Login-of-Day Briefing Popup (shown after Check-In is satisfied) */}
      {!mustCheckInFirst && <DailyBriefingPopup />}

      {/* Global Request Processing Blocking Overlay */}
      {processingOverlay}

      {/* Global Action Toast Feedback (Success / Error / Updated) */}
      {toastMessage && (
        <div className="fixed top-20 right-4 z-[98] max-w-sm w-full animate-in fade-in slide-in-from-top-3 pointer-events-auto">
          <div
            className={`rounded-2xl p-3.5 shadow-2xl border flex items-start gap-2.5 text-xs ${
              toastMessage.type === 'error'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : toastMessage.type === 'info'
                ? 'bg-blue-50 border-blue-300 text-blue-900'
                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
            }`}
          >
            <div className="flex-shrink-0 mt-0.5">
              {toastMessage.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              ) : toastMessage.type === 'info' ? (
                <Info className="w-4 h-4 text-blue-600" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              )}
            </div>
            <p className="flex-1 font-bold leading-snug">{toastMessage.text}</p>
            <button
              type="button"
              onClick={dismissToast}
              className="p-0.5 rounded-lg hover:bg-black/5 cursor-pointer flex-shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="bg-white">
      <head>
        <title>Penguin Peak Engine | Task & HR System</title>
        <link rel="icon" href="/penguinpeak-logo.png" />
        <meta name="description" content="Production-ready enterprise Task & HR Platform" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
      </head>
      <body className="bg-white text-zinc-950 font-sans antialiased selection:bg-brand-500 selection:text-white">
        <SystemProvider>
          <LayoutContent>{children}</LayoutContent>
        </SystemProvider>
      </body>
    </html>
  );
}
