'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import './globals.css';
import { SystemProvider, useSystem } from '@/context/SystemContext';
import { Sidebar } from '@/components/layout/Sidebar';
import { Navbar } from '@/components/layout/Navbar';
import { CheckInReminderPopup } from '@/components/modals/CheckInReminderPopup';

function LayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { currentUser, isLoading } = useSystem();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const isLoginPage = pathname === '/login';

  // Automatically close mobile menu when route changes
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isLoading && !currentUser && !isLoginPage) {
      router.push('/login');
    }
  }, [isLoading, currentUser, isLoginPage, router]);

  if (isLoginPage) {
    return <main className="min-h-screen bg-white">{children}</main>;
  }

  if (isLoading || !currentUser) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 rounded-full border-4 border-zinc-200 border-t-brand-500 animate-spin" />
        <p className="text-zinc-600 text-sm font-semibold tracking-tight">
          {isLoading ? 'Initializing Penguin Peak OS…' : 'Redirecting to sign in…'}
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
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto bg-white max-w-7xl mx-auto w-full">
          {children}
        </main>
      </div>

      <CheckInReminderPopup />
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
