'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSystem } from '@/context/SystemContext';
import {
  LayoutDashboard,
  CheckSquare,
  Clock,
  CalendarDays,
  Menu,
  Users
} from 'lucide-react';

interface MobileBottomNavProps {
  onOpenMoreMenu: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({ onOpenMoreMenu }) => {
  const pathname = usePathname();
  const { currentUser } = useSystem();

  if (!currentUser) return null;

  const isTeamLeader = currentUser.role === 'TEAM_LEADER';

  const quickTabs = [
    {
      href: isTeamLeader ? '/team-dashboard' : '/',
      label: isTeamLeader ? 'Team' : 'Home',
      icon: isTeamLeader ? Users : LayoutDashboard,
    },
    { href: '/tasks', label: 'Tasks', icon: CheckSquare },
    { href: '/attendance', label: 'Attendance', icon: Clock },
    { href: '/leaves', label: 'Leaves', icon: CalendarDays },
  ];

  return (
    <nav
      aria-label="Mobile Quick Navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-zinc-950/95 backdrop-blur-md border-t border-zinc-800 px-2 py-1.5 shadow-2xl"
    >
      <div className="grid grid-cols-5 gap-1 max-w-xl mx-auto">
        {quickTabs.map((tab) => {
          const isActive = pathname === tab.href;
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-bold transition-all min-h-[46px] ${
                isActive
                  ? 'bg-brand-500 text-zinc-950 font-extrabold shadow-xs'
                  : 'text-zinc-300 hover:text-white hover:bg-zinc-900'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 flex-shrink-0" />
              <span className="truncate max-w-full">{tab.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={onOpenMoreMenu}
          className="flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-[10px] font-bold text-zinc-300 hover:text-white hover:bg-zinc-900 transition-all cursor-pointer min-h-[46px]"
          aria-label="Open full navigation menu"
        >
          <Menu className="w-4 h-4 mb-0.5 flex-shrink-0" />
          <span>More</span>
        </button>
      </div>
    </nav>
  );
};
