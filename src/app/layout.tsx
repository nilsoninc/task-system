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

function LayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, isLoading, refreshAllData, systemSettings, logout } = useSystem();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isBriefingVisible, setIsBriefingVisible] = useState(false);
  const isLoginPage = pathname === '/login';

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

  if (isLoginPage) {
    return <main className="min-h-screen bg-black">{children}</main>;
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

      {/* Unified First-Login-of-Day Briefing Popup */}
      <DailyBriefingPopup onVisibilityChange={setIsBriefingVisible} />

      {/* Check-In Reminder only displays separately if Daily Briefing is not open */}
      {!isBriefingVisible && <CheckInReminderPopup />}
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
