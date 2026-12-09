'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSystem } from '@/context/SystemContext';
import { getAccessibleProjects } from '@/lib/utils';
import {
  LayoutDashboard,
  CheckSquare,
  Clock,
  CalendarDays,
  Inbox,
  Users,
  FolderKanban,
  FileText,
  BarChart3,
  ShieldCheck,
  X
} from 'lucide-react';

interface SidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isMobileOpen = false, onCloseMobile }) => {
  const pathname = usePathname();
  const { currentUser, tasks, leaveApplications, compOffRequests, customRoles, teams, users, supportRequests, projects, myTeamMemberIds } = useSystem();

  if (!currentUser) return null;

  const activeUserIds = new Set(users.map(u => u.id));
  const isAdminOrHR = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR';
  const isTeamLeaderRole = currentUser.role === 'TEAM_LEADER';

  const openSupportRequestsCount = (supportRequests || []).filter(r => {
    if (r.isSoftDeleted || r.status === 'CLOSED' || r.status === 'RESOLVED' || !activeUserIds.has(r.requesterId)) return false;
    if (isAdminOrHR) return true;
    if (isTeamLeaderRole) {
      return r.requesterId === currentUser.id || myTeamMemberIds.includes(r.requesterId) || r.targetUserId === currentUser.id;
    }
    return r.requesterId === currentUser.id;
  }).length;

  const isTeamLeaderOrAdmin = currentUser.role === 'SUPER_ADMIN' || 
    currentUser.role === 'ADMIN_HR' || 
    currentUser.role === 'TEAM_LEADER' || 
    (teams && teams.some(t => t.leaderId === currentUser.id));

  const teamPendingLeavesCount = leaveApplications.filter(l => {
    if (l.status !== 'PENDING' || l.isSoftDeleted || !activeUserIds.has(l.userId)) return false;
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR') return true;
    return myTeamMemberIds.includes(l.userId) && l.userId !== currentUser.id;
  }).length;

  const pendingLeavesCount = leaveApplications.filter(l => {
    if (l.status !== 'PENDING' || l.isSoftDeleted || !activeUserIds.has(l.userId)) return false;
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR') return true;
    if (currentUser.role === 'TEAM_LEADER') return l.userId === currentUser.id || myTeamMemberIds.includes(l.userId);
    return l.userId === currentUser.id;
  }).length;

  const pendingCompOffCount = (compOffRequests || []).filter(co => {
    if (!activeUserIds.has(co.userId)) return false;
    if (co.status !== 'PENDING' && co.status !== 'APPROVED_BY_TL') return false;
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR') return true;
    if (currentUser.role === 'TEAM_LEADER') {
      if (co.status === 'PENDING') return co.userId === currentUser.id || myTeamMemberIds.includes(co.userId);
      return co.userId === currentUser.id;
    }
    return co.userId === currentUser.id;
  }).length;

  const totalPendingLeavesAndCompOff = pendingLeavesCount + pendingCompOffCount;

  const activeTasksCount = tasks.filter(t => {
    if (t.isSoftDeleted || t.status === 'COMPLETED') return false;
    if (currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR') return true;
    if (currentUser.role === 'TEAM_LEADER') {
      return t.assigneeId === currentUser.id || myTeamMemberIds.includes(t.assigneeId || '') || t.creatorId === currentUser.id;
    }
    return t.assigneeId === currentUser.id || t.creatorId === currentUser.id;
  }).length;

  const accessibleProjectsCount = getAccessibleProjects(projects, currentUser, teams).length;

  const navItems = [
    { href: '/', label: 'My Dashboard', icon: LayoutDashboard, badge: null, key: 'dashboard' },
    { 
      href: '/team-dashboard', 
      label: 'Team Dashboard', 
      icon: Users, 
      badge: teamPendingLeavesCount > 0 ? `${teamPendingLeavesCount} Pending` : (isTeamLeaderOrAdmin ? 'Team' : null), 
      key: 'team_dashboard' 
    },
    { href: '/projects', label: 'My Projects', icon: FolderKanban, badge: `${accessibleProjectsCount}`, key: 'projects' },
    { href: '/teams', label: isAdminOrHR ? 'Users & Teams' : 'Me & My Team', icon: Users, badge: null, key: 'teams' },
    { href: '/tasks', label: 'Task & Timers', icon: CheckSquare, badge: activeTasksCount > 0 ? `${activeTasksCount} Active` : null, key: 'tasks' },
    { href: '/leaves', label: 'Leaves & Comp-off', icon: CalendarDays, badge: totalPendingLeavesAndCompOff > 0 ? `${totalPendingLeavesAndCompOff} Pending` : null, key: 'leaves' },
    { href: '/attendance', label: 'Attendance & Hours', icon: Clock, badge: null, key: 'attendance' },
    { href: '/payslips', label: 'My Payslips', icon: FileText, badge: null, key: 'payslips' },
    { href: '/reports', label: 'Reports & Analytics', icon: BarChart3, badge: null, key: 'reports' },
    { href: '/requests', label: 'Requests & Support', icon: Inbox, badge: openSupportRequestsCount > 0 ? `${openSupportRequestsCount} Open` : null, key: 'requests' },
    { href: '/admin', label: 'Web Admin Master', icon: ShieldCheck, badge: 'Settings', key: 'admin' },
  ];

  const userCustomRole = currentUser.customRoleId ? customRoles.find(r => r.id === currentUser.customRoleId) : null;

  const visibleNavItems = navItems.filter(item => {
    // Team Dashboard is strictly for Team Leader login only
    if (item.key === 'team_dashboard') {
      return currentUser.role === 'TEAM_LEADER';
    }

    // Super Admin sees everything else
    if (currentUser.role === 'SUPER_ADMIN') return true;

    // If user has a custom role, check 'canAccess' property for this menu key
    if (userCustomRole) {
      const perm = userCustomRole.permissions.find(p => p.key === item.key);
      if (perm) return perm.canAccess;
    }
    
    // Default fallback based on system roles if no custom role
    if (item.key === 'admin' && currentUser.role !== 'ADMIN_HR') return false;
    
    return true;
  });

  const sidebarContent = (
    <>
      {/* Brand Header */}
      <div className="p-4 border-b border-zinc-800/80 flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0 bg-black px-3 py-2 rounded-xl border border-zinc-800/90 flex items-center justify-center">
          <img
            src="/penguinpeak-logo.png"
            alt="Penguin Peak Technologies Pvt. Ltd."
            className="h-9 w-auto max-w-full object-contain"
          />
        </div>

        {/* Close Button for Mobile Drawer */}
        {onCloseMobile && (
          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
            aria-label="Close navigation drawer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Main Navigation Links */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main Navigation">
        <p className="px-3 text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2">Main Menu</p>
        
        {visibleNavItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => {
                if (onCloseMobile) onCloseMobile();
              }}
              className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                isActive
                  ? 'bg-brand-500 text-white shadow-glow-orange font-bold'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-900 active:scale-[0.99]'
              }`}
            >
              <div className="flex items-center space-x-3">
                <Icon className={`w-4 h-4 transition-transform duration-200 group-hover:scale-110 flex-shrink-0 ${isActive ? 'text-white' : 'text-zinc-400 group-hover:text-brand-400'}`} />
                <span className="truncate">{item.label}</span>
              </div>

              {item.badge && (
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded-full transition-colors flex-shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : item.badge === 'Live'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : item.badge === 'Settings'
                      ? 'bg-zinc-800 text-zinc-300 border border-zinc-700'
                      : 'bg-brand-500/20 text-brand-400 border border-brand-500/30'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex w-64 bg-zinc-950 text-white min-h-screen flex-col border-r border-zinc-800/80 select-none flex-shrink-0 sticky top-0 h-screen z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity duration-300 animate-in fade-in"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          {/* Drawer container */}
          <aside className="fixed inset-y-0 left-0 w-72 bg-zinc-950 text-white flex flex-col border-r border-zinc-800 z-50 shadow-2xl animate-in slide-in-from-left duration-200">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
