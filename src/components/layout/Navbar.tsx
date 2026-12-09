'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useSystem } from '@/context/SystemContext';
import {
  formatTime,
  getAccessibleProjects,
  formatTimeInTimezone,
  formatHeaderDateInTimezone,
  getTimezoneShortName
} from '@/lib/utils';
import { UserProfileModal } from '@/components/modals/UserProfileModal';
import Link from 'next/link';
import {
  Clock,
  LogOut,
  LogIn,
  Bell,
  Search,
  Power,
  Calendar,
  AlertTriangle,
  CheckCircle,
  Command,
  X,
  CheckSquare,
  FolderKanban,
  Users
} from 'lucide-react';

interface NavbarProps {
  onOpenMobileMenu?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenMobileMenu }) => {
  const router = useRouter();
  const {
    currentUser,
    logout,
    isCheckedIn,
    activeWorkSeconds,
    toggleCheckIn,
    notifications,
    markNotificationAsRead,
    clearAllNotifications,
    teams,
    tasks,
    projects,
    users,
    myTeamMemberIds,
    systemSettings
  } = useSystem();

  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDateFormatted, setCurrentDateFormatted] = useState<string>('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Format today's date in Day, Date Month (4 char) Year (e.g. Tuesday, 1 Sept 2026)
  const formatHeaderDate = (d: Date) => {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan.', 'Feb.', 'Mar.', 'Apr.', 'May.', 'June', 'July', 'Aug.', 'Sept', 'Oct.', 'Nov.', 'Dec.'];
    return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  // Filter relevant notifications for current user / role / team
  const myTeamIds = currentUser ? teams.filter(t => t.leaderId === currentUser.id).map(t => t.id) : [];

  const relevantNotifications = (notifications || []).filter(n => {
    if (n.userId === 'ALL') return true;
    if (n.userId === currentUser?.id) return true;
    if (currentUser?.role === 'SUPER_ADMIN' && (n.userId === 'SUPER_ADMIN' || n.targetRole === 'SUPER_ADMIN')) return true;
    if (currentUser?.role === 'ADMIN_HR' && (n.targetRole === 'ADMIN_HR' || n.targetRole === 'SUPER_ADMIN')) return true;
    if (currentUser?.role === 'TEAM_LEADER' && n.teamId && myTeamIds.includes(n.teamId)) return true;
    return false;
  });

  const unreadCount = relevantNotifications.filter(n => !n.isRead).length;

  useEffect(() => {
    const updateDateTime = () => {
      const now = new Date();
      setCurrentTime(
        formatTimeInTimezone(now, systemSettings.timezone, {
          includeSeconds: true,
          timeFormat: systemSettings.timeFormat,
        })
      );
      setCurrentDateFormatted(formatHeaderDateInTimezone(now, systemSettings.timezone));
    };
    updateDateTime();
    const timer = setInterval(updateDateTime, 1000);
    return () => clearInterval(timer);
  }, [systemSettings.timeFormat, systemSettings.timezone]);

  // Global Cmd+K / Ctrl+K shortcut for Top Search Bar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setShowSearchDropdown(true);
      }
      if (e.key === 'Escape') {
        setShowSearchDropdown(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !currentUser) return [];

    const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
    const isAdminOrHR = isSuperAdmin || currentUser.role === 'ADMIN_HR';
    const isTeamLead = currentUser.role === 'TEAM_LEADER';

    const scopedTasks = (tasks || []).filter(t => {
      if (t.isSoftDeleted) return false;
      if (isAdminOrHR) return true;
      if (isTeamLead) return t.assigneeId === currentUser.id || t.creatorId === currentUser.id || myTeamMemberIds.includes(t.assigneeId);
      return t.assigneeId === currentUser.id || t.creatorId === currentUser.id;
    });

    const scopedProjects = getAccessibleProjects(projects || [], currentUser, teams || []);
    const scopedTeams = isAdminOrHR
      ? (teams || [])
      : (teams || []).filter(t => t.leaderId === currentUser.id || t.memberIds?.includes(currentUser.id) || t.id === currentUser.teamId);

    const results: Array<{ id: string; kind: 'Task' | 'Project' | 'Team' | 'Staff'; title: string; subtitle: string; href: string }> = [];

    scopedTasks
      .filter(t => t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q))
      .slice(0, 4)
      .forEach(t => {
        const proj = projects.find(p => p.id === t.projectId);
        results.push({
          id: `t-${t.id}`,
          kind: 'Task',
          title: t.title,
          subtitle: `${proj?.name || 'Task'} • ${t.status}`,
          href: '/tasks',
        });
      });

    scopedProjects
      .filter(p => p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q))
      .slice(0, 3)
      .forEach(p => {
        results.push({
          id: `p-${p.id}`,
          kind: 'Project',
          title: p.name,
          subtitle: `Project • ${p.status.replace('_', ' ')}`,
          href: '/projects',
        });
      });

    scopedTeams
      .filter(t => t.name.toLowerCase().includes(q) || (t.code || '').toLowerCase().includes(q))
      .slice(0, 3)
      .forEach(t => {
        results.push({
          id: `tm-${t.id}`,
          kind: 'Team',
          title: t.name,
          subtitle: `Team • ${t.code}`,
          href: '/teams',
        });
      });

    (users || [])
      .filter(u =>
        u.name.toLowerCase().includes(q) ||
        (u.employeeId || '').toLowerCase().includes(q) ||
        (u.title || '').toLowerCase().includes(q)
      )
      .slice(0, 4)
      .forEach(u => {
        results.push({
          id: `u-${u.id}`,
          kind: 'Staff',
          title: u.employeeId ? `${u.name} (${u.employeeId})` : u.name,
          subtitle: `${u.title || u.role.replace('_', ' ')}`,
          href: '/teams',
        });
      });

    return results;
  }, [searchQuery, currentUser, tasks, projects, teams, users, myTeamMemberIds]);

  const handleLogoutClick = () => {
    if (isCheckedIn) {
      setShowLogoutConfirm(true);
    } else {
      logout();
      router.push('/login');
    }
  };

  const confirmCheckOutAndLogout = () => {
    setShowLogoutConfirm(false);
    logout();
    router.push('/login');
  };

  if (!currentUser) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';

  return (
    <>
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-zinc-200/80 shadow-subtle px-4 sm:px-6 py-3 transition-colors">
        <div className="flex items-center justify-between gap-3 w-full">
          
          {/* Left: Top-Left Logo on Mobile/Tablet (3-line menu removed) + Search & Date/Clock Widget */}
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            {/* Mobile/Tablet Top-Left Brand Logo */}
            <Link
              href={currentUser.role === 'TEAM_LEADER' ? '/team-dashboard' : '/'}
              className="lg:hidden bg-black px-2.5 py-1.5 rounded-xl border border-zinc-800 shadow-xs flex items-center justify-center flex-shrink-0"
              aria-label="Penguin Peak Home"
            >
              <img
                src="/penguinpeak-logo.png"
                alt="Penguin Peak Technologies Pvt. Ltd."
                className="h-7 sm:h-8 w-auto max-w-[140px] object-contain"
              />
            </Link>

            {/* Desktop & Tablet Live Search Bar */}
            <div className="relative hidden md:block w-64 lg:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onFocus={() => setShowSearchDropdown(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSearchDropdown(true);
                }}
                placeholder="Search tasks, staff, projects…"
                className="w-full pl-9 pr-14 py-1.5 text-xs bg-zinc-50 hover:bg-zinc-100/70 border border-zinc-200/80 rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all text-zinc-900 placeholder:text-zinc-400"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setShowSearchDropdown(false);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-zinc-200 bg-white text-[10px] text-zinc-400 font-mono pointer-events-none">
                  <Command className="w-2.5 h-2.5" /> K
                </div>
              )}

              {showSearchDropdown && searchQuery.trim() && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowSearchDropdown(false)}
                  />
                  <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-zinc-200 z-50 overflow-hidden max-h-80 overflow-y-auto divide-y divide-zinc-100">
                    {searchResults.length === 0 ? (
                      <div className="p-4 text-center text-xs text-zinc-500">
                        No matching tasks, projects, teams, or staff found for &quot;{searchQuery}&quot;.
                      </div>
                    ) : (
                      searchResults.map(res => (
                        <button
                          key={res.id}
                          type="button"
                          onClick={() => {
                            setShowSearchDropdown(false);
                            setSearchQuery('');
                            router.push(res.href);
                          }}
                          className="w-full px-3.5 py-2.5 hover:bg-orange-50/70 flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                        >
                          <div className="w-7 h-7 rounded-lg bg-zinc-100 text-zinc-700 flex items-center justify-center flex-shrink-0">
                            {res.kind === 'Task' ? (
                              <CheckSquare className="w-3.5 h-3.5 text-brand-500" />
                            ) : res.kind === 'Project' ? (
                              <FolderKanban className="w-3.5 h-3.5 text-blue-600" />
                            ) : (
                              <Users className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-zinc-900 truncate">{res.title}</p>
                            <p className="text-[10px] text-zinc-500 truncate">{res.subtitle}</p>
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[9px] font-bold uppercase flex-shrink-0">
                            {res.kind}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
            
            {/* Top Date in "Day, Month (4 char) Year" + Live Time */}
            <div className="hidden sm:flex items-center space-x-2 text-xs font-semibold px-3 py-1.5 bg-zinc-50 rounded-xl border border-zinc-200/80 text-zinc-700 shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-brand-500 flex-shrink-0" />
              <span className="font-bold text-zinc-900">{currentDateFormatted || 'Loading date…'}</span>
              <span className="text-zinc-300 font-light">|</span>
              <Clock className="w-3.5 h-3.5 text-brand-500 animate-pulse flex-shrink-0" />
              <span className="font-mono text-zinc-800 font-medium">{currentTime || '09:00:00 AM'}</span>
              <span className="px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 text-[10px] font-extrabold border border-brand-200/70">
                {getTimezoneShortName(systemSettings.timezone)}
              </span>
            </div>
          </div>

          {/* Right Controls: Check-in (EXCEPT Super Admin), Notifications, Profile, Logout */}
          <div className="flex items-center space-x-2 sm:space-x-3">
            
            {/* Attendance Check-in Widget (EXCLUDED FOR SUPER ADMIN, hidden on mobile since Title Bar carries it right-aligned) */}
            {!isSuperAdmin && (
              <div className="hidden md:flex items-center space-x-2 bg-zinc-50 border border-zinc-200/80 p-1.5 rounded-xl">
                <div className="text-right px-2 hidden sm:block">
                  <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider block">Today Session</span>
                  <span className="font-mono text-xs font-bold text-zinc-900">{formatTime(activeWorkSeconds)}</span>
                </div>

                <button
                  onClick={toggleCheckIn}
                  className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 active:scale-95 bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950"
                  title={isCheckedIn ? 'Click to record Check Out' : 'Click to record Check In'}
                >
                  {isCheckedIn ? <LogOut className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
                  <span>{isCheckedIn ? 'Check Out' : 'Check In'}</span>
                </button>
              </div>
            )}

            {/* Live Notifications Dropdown */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="p-2 text-zinc-600 hover:text-black hover:bg-zinc-100 rounded-xl transition-all duration-200 relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                title="System Notifications"
                aria-label="System Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-brand-500 text-white text-[9px] font-extrabold rounded-full flex items-center justify-center ring-2 ring-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <>
                  <div
                    className="fixed inset-0 bg-black/20 sm:bg-transparent z-40"
                    onClick={() => setShowNotifications(false)}
                    aria-hidden="true"
                  />
                  <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 w-auto sm:w-96 bg-white border border-zinc-200/90 rounded-2xl shadow-2xl py-2 z-50 max-h-[75vh] flex flex-col animate-in fade-in zoom-in-95">
                    <div className="px-4 py-2.5 border-b border-zinc-100 flex items-center justify-between flex-shrink-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-zinc-950">Notifications</span>
                        {unreadCount > 0 && (
                          <span className="text-[10px] bg-brand-50 text-brand-700 border border-brand-200/60 px-2 py-0.5 rounded-full font-bold">
                            {unreadCount} Unread
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {relevantNotifications.length > 0 && (
                          <button
                            onClick={clearAllNotifications}
                            className="text-[11px] text-zinc-500 hover:text-zinc-800 font-semibold cursor-pointer transition-colors"
                          >
                            Clear All
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowNotifications(false)}
                          className="sm:hidden p-1 text-zinc-500 hover:text-zinc-900 rounded-lg cursor-pointer"
                          aria-label="Close notifications"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-zinc-100 overflow-y-auto flex-1">
                      {relevantNotifications.length === 0 ? (
                        <div className="p-8 text-center text-zinc-400 text-xs flex flex-col items-center gap-2">
                          <CheckCircle className="w-7 h-7 text-zinc-300" />
                          <span>All caught up! No unread notifications.</span>
                        </div>
                      ) : (
                        relevantNotifications.map((notif) => {
                          const typeTone =
                            notif.type === 'SYSTEM'
                              ? 'border-l-4 border-l-rose-500 bg-rose-50/40'
                              : notif.type === 'LEAVE_APPLIED'
                              ? 'border-l-4 border-l-amber-500 bg-amber-50/40'
                              : notif.type === 'LEAVE_STATUS'
                              ? 'border-l-4 border-l-emerald-500 bg-emerald-50/40'
                              : 'border-l-4 border-l-blue-500 bg-blue-50/40';
                          const badgeTone =
                            notif.type === 'SYSTEM'
                              ? 'bg-rose-100 text-rose-800'
                              : notif.type === 'LEAVE_APPLIED'
                              ? 'bg-amber-100 text-amber-800'
                              : notif.type === 'LEAVE_STATUS'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800';
                          return (
                            <div
                              key={notif.id}
                              onClick={() => {
                                markNotificationAsRead(notif.id);
                                if (notif.linkUrl) {
                                  router.push(notif.linkUrl);
                                  setShowNotifications(false);
                                }
                              }}
                              className={`px-4 py-3 hover:bg-zinc-50 transition-colors cursor-pointer text-left ${typeTone} ${
                                !notif.isRead ? 'font-semibold' : 'opacity-80'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${badgeTone}`}>
                                    {notif.type.replace('_', ' ')}
                                  </span>
                                  <p className="text-xs font-bold text-zinc-950 leading-snug">{notif.title}</p>
                                </div>
                                <span className="text-[10px] text-zinc-500 font-mono whitespace-nowrap">{notif.timestamp}</span>
                              </div>
                              <p className="text-[11px] text-zinc-700 mt-1 line-clamp-2 leading-relaxed">{notif.message}</p>
                              {notif.linkUrl && (
                                <span className="text-[11px] text-brand-600 font-bold mt-1.5 inline-flex items-center gap-1 hover:text-brand-700">
                                  View Details ➔
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* User Profile Avatar & Clickable Profile Opener */}
            <button
              onClick={() => setShowProfileModal(true)}
              className="flex items-center space-x-2 pl-2 border-l border-zinc-200 hover:opacity-90 transition-opacity cursor-pointer group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-lg p-1"
              title="Click to view & edit your profile"
            >
              <div className="relative">
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  className="w-8 h-8 rounded-full object-cover ring-2 ring-brand-500/20 group-hover:ring-brand-500 transition-all"
                />
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
              </div>
              <div className="hidden xl:block">
                <p className="text-xs font-bold text-zinc-950 leading-tight group-hover:text-brand-600 transition-colors">
                  {currentUser.name}{' '}
                  {currentUser.employeeId && (
                    <span className="font-mono text-[10px] font-black text-brand-600">({currentUser.employeeId})</span>
                  )}
                </p>
                <span className="text-[10px] bg-zinc-100 text-zinc-700 font-bold px-1.5 py-0.5 rounded border border-zinc-200/60">
                  {currentUser.role.replace('_', ' ')}
                </span>
              </div>
            </button>

            {/* Logout Button */}
            <button
              onClick={handleLogoutClick}
              className="p-2 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 active:scale-95"
              title="Logout of System"
              aria-label="Sign out"
            >
              <Power className="w-4 h-4" />
            </button>

          </div>

        </div>
      </header>

      {/* Profile Modal */}
      {showProfileModal && (
        <UserProfileModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
        />
      )}

      {/* Logout Warning Modal if Checked In */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-zinc-950 tracking-tight">Check Out &amp; Logout</h3>
              <p className="text-xs text-zinc-600 leading-relaxed">
                You are currently Checked In. Logging out will automatically stop any running task and record your Check Out now.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-2 text-xs font-bold">
              <button
                onClick={() => setShowLogoutConfirm(false)}
                className="w-full sm:w-auto px-4 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={confirmCheckOutAndLogout}
                className="w-full sm:w-auto px-4 py-2.5 bg-brand-500 hover:bg-brand-600 text-white rounded-xl shadow-glow-orange transition-all cursor-pointer font-bold"
              >
                Check Out &amp; Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
