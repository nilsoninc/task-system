'use client';

import React, { useState, useMemo } from 'react';
import { useSystem } from '@/context/SystemContext';
import { Task, TaskPriority, TaskStatus, TaskAttachment } from '@/lib/types';
import { formatHoursDecimal, formatDate, formatDurationHuman, getTaskTotalSeconds, getAccessibleProjects, getUserTeamIds, canDeleteTask, sortTasksPriorityOrder, getTodayIsoInTimezone } from '@/lib/utils';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { TaskDetailsModal } from '@/components/modals/TaskDetailsModal';
import { TaskEditModal } from '@/components/modals/TaskEditModal';
import { TaskWorklogModal } from '@/components/modals/TaskWorklogModal';
import { InfoTooltip } from '@/components/common/InfoTooltip';
import { PageTitleBar } from '@/components/common/PageTitleBar';
import {
  CheckSquare,
  Plus,
  Play,
  Square,
  Clock,
  Filter,
  Kanban,
  List,
  Users,
  X,
  UserCheck,
  AlertCircle,
  Paperclip,
  Trash2,
  RotateCcw,
  ShieldAlert,
  Calendar,
  FileText,
  Upload,
  AlertTriangle,
  LogIn,
  FolderKanban
} from 'lucide-react';

export default function TasksPage() {
  const {
    currentUser,
    myTeamMemberIds,
    tasks,
    projects,
    taskTypes,
    users,
    teams,
    addTask,
    assignTaskToTeam,
    assignTaskToAllMembers,
    updateTaskStatus,
    toggleTaskTimer,
    canStartTaskTimer,
    canStopTaskTimer,
    deleteTask,
    restoreTask,
    hardDeleteTask,
    isCheckedIn,
    toggleCheckIn,
    systemSettings
  } = useSystem();

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [activeTab, setActiveTab] = useState<'active' | 'deleted'>('active');

  // Filters State (6 dimensions: Team, Project, Member, Type, Priority, Status)
  const [filterTeam, setFilterTeam] = useState<string>('ALL');
  const [filterProject, setFilterProject] = useState<string>('ALL');
  const [filterAssignee, setFilterAssignee] = useState<string>('ALL');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterPriority, setFilterPriority] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  // Modals & Selection State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showCheckInAlert, setShowCheckInAlert] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [worklogTask, setWorklogTask] = useState<Task | null>(null);

  // Form State for Creating Task (1 particular user per task)
  const [createTeamId, setCreateTeamId] = useState('');
  const [newProjectId, setNewProjectId] = useState('');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [createError, setCreateError] = useState('');
  const [newTypeId, setNewTypeId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPriority, setNewPriority] = useState<TaskPriority>('HIGH');
  const [newEstHours, setNewEstHours] = useState(8);
  const defaultTodayIso = getTodayIsoInTimezone(systemSettings?.timezone);
  const [newStartDate, setNewStartDate] = useState(defaultTodayIso);
  const [newDueDate, setNewDueDate] = useState(defaultTodayIso);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);

  if (!currentUser) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isAdminOrHR = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR';
  const isTeamLead = currentUser.role === 'TEAM_LEADER';
  const isRegularEmployee = currentUser.role === 'EMPLOYEE';

  // Teams led by this user
  const myTeams = teams.filter(t => t.leaderId === currentUser.id);

  // Scoped projects: only Super Admin sees all projects; others only see projects assigned to them or their team
  const myScopedProjects = useMemo(() => {
    return getAccessibleProjects(projects, currentUser, teams);
  }, [projects, currentUser, teams]);

  // Running timer owned or started by current user (never block one user because another user has a running timer)
  const runningTaskId = tasks.find(t => {
    if (!t.isTimerRunning) return false;
    const starter = typeof window !== 'undefined' ? localStorage.getItem(`task_timer_starter_${t.id}`) : null;
    return t.assigneeId === currentUser.id || starter === currentUser.id;
  })?.id;

  // Deleted tasks count (for Super Admin / TL tab)
  const deletedTasks = tasks.filter((t) => t.isSoftDeleted);

  // Filter active vs deleted tasks based on role visibility
  const baseTasks = activeTab === 'deleted'
    ? deletedTasks
    : tasks.filter((t) => !t.isSoftDeleted);

  // Projects assigned to the user (individual or via team)
  const myAssignedProjectIds = useMemo(() => {
    return myScopedProjects.map(p => p.id);
  }, [myScopedProjects]);

  const visibleTasks = baseTasks.filter((t) => {
    if (isAdminOrHR) return true;
    if (isTeamLead) {
      return t.assigneeId === currentUser.id || myTeamMemberIds.includes(t.assigneeId || '') || t.creatorId === currentUser.id;
    }
    // Employee: strictly view only tasks assigned to or created by the logged-in user
    return t.assigneeId === currentUser.id || t.creatorId === currentUser.id;
  });

  const filteredTasks = visibleTasks.filter((t) => {
    if (filterTeam !== 'ALL') {
      const teamObj = teams.find((tm) => tm.id === filterTeam);
      if (teamObj) {
        const teamUserIds = Array.from(new Set([...(teamObj.memberIds || []), teamObj.leaderId]));
        if (!teamUserIds.includes(t.assigneeId)) return false;
      }
    }
    if (filterProject !== 'ALL' && t.projectId !== filterProject) return false;
    if (filterAssignee !== 'ALL' && t.assigneeId !== filterAssignee) return false;
    if (filterType !== 'ALL' && t.typeId !== filterType) return false;
    if (filterPriority !== 'ALL' && t.priority !== filterPriority) return false;
    if (filterStatus !== 'ALL' && t.status !== filterStatus) return false;
    return true;
  });

  const todayStr = getTodayIsoInTimezone(systemSettings?.timezone);

  // Sort tasks: currently running on top, then tasks used today, then ascending by access date
  const sortedTasks = sortTasksPriorityOrder(filteredTasks, todayStr);

  const handleStartStopClick = (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const target = tasks.find(t => t.id === taskId);
    const willStart = target ? !target.isTimerRunning : true;
    if (willStart && !isCheckedIn && currentUser.role !== 'SUPER_ADMIN') {
      setShowCheckInAlert(true);
      return;
    }
    toggleTaskTimer(taskId);
  };

  // Teams user belongs to or leads
  const userTeams = useMemo(() => {
    if (isSuperAdmin) return teams;
    const myTeamIdsSet = new Set(getUserTeamIds(teams, currentUser));
    return teams.filter(t => myTeamIdsSet.has(t.id));
  }, [isSuperAdmin, teams, currentUser]);

  const getTeamAssignees = (teamId: string) => {
    if (isRegularEmployee) return [currentUser];
    if (teamId) {
      const selectedTeam = teams.find(t => t.id === teamId);
      if (selectedTeam) {
        const teamUserIds = Array.from(new Set([...(selectedTeam.memberIds || []), selectedTeam.leaderId]));
        return users.filter(u => teamUserIds.includes(u.id));
      }
    }
    if (isTeamLead) {
      return users.filter(u => myTeamMemberIds.includes(u.id) || u.id === currentUser.id);
    }
    return users;
  };

  // Projects strictly assigned to the selected assignee (and within TL's accessible scope when TL creates)
  const getProjectsForAssignee = (assigneeId: string, teamId?: string) => {
    const targetUser = users.find(u => u.id === assigneeId) || currentUser;
    let assigneeProjects = getAccessibleProjects(projects, targetUser, teams);
    if (!isSuperAdmin) {
      const actorIds = new Set(myScopedProjects.map(p => p.id));
      assigneeProjects = assigneeProjects.filter(p => actorIds.has(p.id));
    }
    if (teamId) {
      const matchingTeam = assigneeProjects.filter(p => p.teamId === teamId || p.assignedUserIds?.includes(targetUser.id));
      if (matchingTeam.length > 0) return matchingTeam;
    }
    return assigneeProjects;
  };

  const handleOpenCreateModal = () => {
    if (!isCheckedIn && currentUser.role !== 'SUPER_ADMIN') {
      setShowCheckInAlert(true);
      return;
    }
    setCreateError('');
    const defaultTeam = userTeams[0]?.id || teams[0]?.id || '';
    const defaultAssignees = getTeamAssignees(defaultTeam);
    const defaultAssigneeId = isRegularEmployee
      ? currentUser.id
      : (defaultAssignees.find(u => u.id === currentUser.id)?.id || defaultAssignees[0]?.id || currentUser.id);
    const initialProjects = getProjectsForAssignee(defaultAssigneeId, defaultTeam);

    setCreateTeamId(defaultTeam);
    setNewAssigneeId(defaultAssigneeId);
    setNewProjectId(initialProjects[0]?.id || '');
    setNewTypeId(taskTypes[0]?.id || '');
    setNewTitle('');
    setNewDesc('');
    const todayIso = getTodayIsoInTimezone(systemSettings?.timezone);
    setNewStartDate(todayIso);
    setNewDueDate(todayIso);
    setAttachments([]);
    setShowCreateModal(true);
  };

  const availableCreateAssignees = useMemo(() => {
    return getTeamAssignees(createTeamId);
  }, [isRegularEmployee, currentUser, createTeamId, isTeamLead, teams, users, myTeamMemberIds]);

  const effectiveCreateAssigneeId = isRegularEmployee
    ? currentUser.id
    : (newAssigneeId || availableCreateAssignees[0]?.id || currentUser.id);

  // Strict project list assigned to that target user
  const availableCreateProjects = useMemo(() => {
    return getProjectsForAssignee(effectiveCreateAssigneeId, createTeamId);
  }, [effectiveCreateAssigneeId, createTeamId, projects, teams, users, myScopedProjects, isSuperAdmin]);

  const handleCreateTeamChange = (nextTeamId: string) => {
    setCreateTeamId(nextTeamId);
    setCreateError('');
    const nextMembers = getTeamAssignees(nextTeamId);
    const nextAssignee = isRegularEmployee
      ? currentUser.id
      : (nextMembers.some(u => u.id === newAssigneeId) ? newAssigneeId : (nextMembers[0]?.id || currentUser.id));
    setNewAssigneeId(nextAssignee);
    const nextProjects = getProjectsForAssignee(nextAssignee, nextTeamId);
    if (!nextProjects.some(p => p.id === newProjectId)) {
      setNewProjectId(nextProjects[0]?.id || '');
    }
  };

  const handleCreateAssigneeChange = (nextAssigneeId: string) => {
    setNewAssigneeId(nextAssigneeId);
    setCreateError('');
    const nextProjects = getProjectsForAssignee(nextAssigneeId, createTeamId);
    if (!nextProjects.some(p => p.id === newProjectId)) {
      setNewProjectId(nextProjects[0]?.id || '');
    }
  };

  const handleAddAttachment = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);
    const newAtts: TaskAttachment[] = files.map((f, idx) => ({
      id: `att-${Date.now()}-${idx}`,
      name: f.name,
      size: `${(f.size / (1024 * 1024)).toFixed(2)} MB`,
      type: f.type || 'Document',
      uploadDate: getTodayIsoInTimezone(systemSettings?.timezone)
    }));
    setAttachments((prev) => [...prev, ...newAtts]);
    e.target.value = '';
  };

  const handleRemoveAttachment = (id: string) => {
    if (!confirm('Are you sure you want to remove this attachment?')) return;
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    if (newStartDate && newDueDate && newDueDate < newStartDate) {
      setCreateError('Due Date must be greater than or equal to Start Date.');
      return;
    }

    const targetAssigneeId = isRegularEmployee ? currentUser.id : (newAssigneeId || availableCreateAssignees[0]?.id || currentUser.id);
    const chosenProject = availableCreateProjects.find(p => p.id === (newProjectId || availableCreateProjects[0]?.id));
    if (!chosenProject) {
      setCreateError('The selected user has no assigned projects available. Ask Super Admin to assign a project first.');
      return;
    }

    addTask({
      title: newTitle.trim(),
      description: newDesc.trim(),
      projectId: chosenProject.id,
      typeId: newTypeId || taskTypes[0]?.id,
      priority: newPriority,
      status: 'TODO' as TaskStatus,
      creatorId: currentUser.id,
      assigneeId: targetAssigneeId,
      estimatedHours: Number(newEstHours),
      startDate: newStartDate,
      dueDate: newDueDate,
      attachments: attachments
    });

    setCreateError('');
    setShowCreateModal(false);
  };

  const columns: { status: TaskStatus; label: string; bg: string }[] = [
    { status: 'TODO', label: 'To Do', bg: 'border-zinc-300' },
    { status: 'IN_PROGRESS', label: 'In Progress / Live Timer', bg: 'border-brand-500' },
    { status: 'IN_REVIEW', label: 'In Review', bg: 'border-blue-500' },
    { status: 'COMPLETED', label: 'Completed', bg: 'border-emerald-500' }
  ];

  const projectOptions = [
    { value: 'ALL', label: `All Projects (${myScopedProjects.length})` },
    ...myScopedProjects.map((p) => ({ value: p.id, label: p.name, subLabel: `Status: ${p.status}` }))
  ];

  const taskTypeOptions = [
    { value: 'ALL', label: `All Task Types (${taskTypes.length})` },
    ...taskTypes.map((tt) => ({ value: tt.id, label: tt.name, color: tt.color, subLabel: tt.code }))
  ];

  const assigneeOptions = [
    { value: 'ALL', label: 'All Assignees' },
    ...(isSuperAdmin ? users : users.filter(u => myTeamMemberIds.includes(u.id) || u.id === currentUser.id)).map((u) => ({
      value: u.id,
      label: u.employeeId ? `${u.name} (${u.employeeId})` : u.name,
      avatar: u.avatar,
      subLabel: u.role.replace('_', ' ')
    }))
  ];

  const priorityFilterOptions = [
    { value: 'ALL', label: 'All Priorities' },
    { value: 'URGENT', label: 'Urgent', color: '#EF4444' },
    { value: 'HIGH', label: 'High', color: '#F59E0B' },
    { value: 'MEDIUM', label: 'Medium', color: '#3B82F6' },
    { value: 'LOW', label: 'Low', color: '#10B981' }
  ];

  const statusFilterOptions = [
    { value: 'ALL', label: 'All Statuses' },
    { value: 'TODO', label: 'To Do' },
    { value: 'IN_PROGRESS', label: 'In Progress' },
    { value: 'IN_REVIEW', label: 'In Review' },
    { value: 'COMPLETED', label: 'Completed' }
  ];

  const teamFilterOptions = [
    { value: 'ALL', label: `All Teams (${(isSuperAdmin ? teams : myTeams).length})` },
    ...(isSuperAdmin ? teams : myTeams).map((t) => ({
      value: t.id,
      label: t.name,
      subLabel: `${t.memberIds.length} Members`
    }))
  ];

  // End of date/today declarations before return

  return (
    <div className="space-y-6">
      
      {/* Check-In Warning Banner if not checked in */}
      {!isCheckedIn && currentUser.role !== 'SUPER_ADMIN' && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-center justify-between shadow-xs">
          <div className="flex items-center space-x-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
            <div>
              <h4 className="text-xs font-bold text-amber-900">Check-In Required to Log Task Work Hours</h4>
              <p className="text-[11px] text-amber-800 mt-0.5">
                You must Check In before starting live task timers or creating tasks.
              </p>
            </div>
          </div>
          <button
            onClick={toggleCheckIn}
            className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-all cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Check In Now</span>
          </button>
        </div>
      )}

      {/* Title Bar with 3 Action Buttons (Board, List, Create Task) Inside Title Bar + Right-Side Check In/Out */}
      <PageTitleBar
        title={
          <div className="flex items-center space-x-2 flex-wrap gap-y-1">
            <h1 className="text-2xl font-extrabold text-brand-500 tracking-tight flex items-center gap-2">
              <CheckSquare className="w-6 h-6 text-brand-500" /> Tasks &amp; Live Worklog Timer
            </h1>
            {deletedTasks.length > 0 && isSuperAdmin && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                {deletedTasks.length} in trash
              </span>
            )}
          </div>
        }
        subtitle={
          isRegularEmployee
            ? 'Access your assigned tasks, start & stop live work session timers, and view comprehensive session logs.'
            : isTeamLead
            ? 'Manage team member tasks, track active timers & worklogs, and filter by project and individual.'
            : 'Create multi-scope tasks, manage team member assignments, track live timers, and review task histories.'
        }
        actionButtonCount={3}
        keepActionsInTitleBar={true}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap no-underline ${
                viewMode === 'kanban' ? 'font-black ring-2 ring-white/80' : ''
              }`}
              title="Board View"
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap no-underline ${
                viewMode === 'list' ? 'font-black ring-2 ring-white/80' : ''
              }`}
              title="List View"
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-4 py-2 rounded-xl text-xs font-bold shadow-sm cursor-pointer flex items-center gap-1.5 transition-all whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isRegularEmployee ? 'Create My Task' : 'Create & Assign Task'}</span>
            </button>
          </div>
        }
      />

      {/* Super Admin Tabs: Active Tasks vs Deleted Queue */}
      {isSuperAdmin && (
        <div className="border-b border-zinc-200 flex items-center space-x-6 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`pb-3 border-b-2 cursor-pointer transition-colors ${
              activeTab === 'active'
                ? 'border-brand-500 text-brand-600 font-extrabold'
                : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            All Tasks ({visibleTasks.length} total • {visibleTasks.filter(t => t.status !== 'COMPLETED').length} active)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('deleted')}
            className={`pb-3 border-b-2 cursor-pointer transition-colors flex items-center gap-1.5 ${
              activeTab === 'deleted'
                ? 'border-brand-500 text-brand-600 font-extrabold'
                : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Deleted Queue ({deletedTasks.length})</span>
          </button>
        </div>
      )}

      {/* Colored Status Notification Banner */}
      {(() => {
        const overdueCount = sortedTasks.filter(t => t.status !== 'COMPLETED' && t.dueDate < todayStr).length;
        const activeRunningTask = visibleTasks.find(t => t.isTimerRunning);
        if (overdueCount > 0) {
          return (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 border-l-4 border-l-rose-500 text-xs text-rose-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span><strong>Overdue Alert:</strong> {overdueCount} task(s) are past their due date. Prioritize or update deadlines.</span>
            </div>
          );
        }
        if (activeRunningTask) {
          return (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 border-l-4 border-l-emerald-500 text-xs text-emerald-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-600 flex-shrink-0 animate-pulse" />
              <span><strong>Live Timer Running:</strong> &quot;{activeRunningTask.title}&quot; is actively logging work session time.</span>
            </div>
          );
        }
        return null;
      })()}

      {/* Filters Toolbar with 6 SearchableSelect Dropdowns */}
      <div className={`card-clean p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2.5 items-center text-xs`}>
        {/* 1. Team Filter */}
        {!isRegularEmployee && (
          <SearchableSelect
            options={teamFilterOptions}
            value={filterTeam}
            onChange={setFilterTeam}
            placeholder="Filter by Team"
          />
        )}

        {/* 2. Project Filter */}
        <SearchableSelect
          options={projectOptions}
          value={filterProject}
          onChange={setFilterProject}
          placeholder="Filter by Project"
        />

        {/* 3. Assignee / Member Filter */}
        {!isRegularEmployee && (
          <SearchableSelect
            options={assigneeOptions}
            value={filterAssignee}
            onChange={setFilterAssignee}
            placeholder="Filter by Member"
          />
        )}

        {/* 4. Task Type Filter */}
        <SearchableSelect
          options={taskTypeOptions}
          value={filterType}
          onChange={setFilterType}
          placeholder="Filter by Task Type"
        />

        {/* 5. Priority Filter */}
        <SearchableSelect
          options={priorityFilterOptions}
          value={filterPriority}
          onChange={setFilterPriority}
          placeholder="Filter by Priority"
        />

        {/* 6. Status Filter */}
        <SearchableSelect
          options={statusFilterOptions}
          value={filterStatus}
          onChange={setFilterStatus}
          placeholder="Filter by Status"
        />
      </div>

      {/* Kanban Board View */}
      {viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {columns.map((col) => {
            const colTasks = sortedTasks.filter((t) => t.status === col.status);
            return (
              <div
                key={col.status}
                className="bg-zinc-100/70 border border-zinc-200/80 rounded-2xl p-3.5 flex flex-col space-y-3 min-h-[500px]"
              >
                <div className={`flex items-center justify-between pb-2 border-b-2 ${col.bg}`}>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-xs text-zinc-900 uppercase tracking-wider">{col.label}</span>
                    <InfoTooltip
                      title={`${col.label} Tasks`}
                      align="left"
                      content={`Tasks currently in ${col.label} status matching your active filters. Click any card to view worklogs or manage timers.`}
                    />
                  </div>
                  <span className="w-5 h-5 rounded-full bg-white border border-zinc-300 text-[10px] font-bold flex items-center justify-center text-zinc-800">
                    {colTasks.length}
                  </span>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto">
                  {colTasks.length === 0 ? (
                    <p className="text-[11px] text-zinc-400 text-center py-8">No tasks in {col.label}</p>
                  ) : (
                    colTasks.map((t) => {
                      const assignee = users.find((u) => u.id === t.assigneeId);
                      const creator = users.find((u) => u.id === t.creatorId);
                      const taskType = taskTypes.find((tt) => tt.id === t.typeId);
                      const project = projects.find((p) => p.id === t.projectId);
                      const isOverdue = t.status !== 'COMPLETED' && t.dueDate < todayStr;
                      const isDueToday = t.status !== 'COMPLETED' && t.dueDate === todayStr;
                      const isExceeded = t.loggedHours > t.estimatedHours;
                      const isThisRunning = Boolean(t.isTimerRunning);
                      const isAnotherRunning = Boolean(runningTaskId && runningTaskId !== t.id);
                      const canStartThis = canStartTaskTimer(t);
                      const isStartDisabled = Boolean(runningTaskId) || !canStartThis;
                      const isTlOwnSelfTask = isTeamLead && t.creatorId === currentUser.id && t.assigneeId === currentUser.id;
                      const isCompleted = t.status === 'COMPLETED';
                      const totalTaskSecs = getTaskTotalSeconds(t);

                      return (
                        <div
                          key={t.id}
                          onClick={() => setSelectedTask(t)}
                          className={`card-clean p-4 space-y-3 cursor-pointer hover:border-brand-500 transition-all ${
                            isThisRunning
                              ? 'ring-2 ring-brand-500 border-brand-500 bg-brand-50/20 shadow-md'
                              : isTlOwnSelfTask
                              ? 'border-indigo-400 ring-1 ring-indigo-300 bg-indigo-50/85 hover:border-indigo-500'
                              : isOverdue
                              ? 'border-rose-400 ring-1 ring-rose-400/40 bg-rose-50/20'
                              : isDueToday
                              ? 'border-amber-400 ring-1 ring-amber-400/30'
                              : ''
                          }`}
                        >
                          {/* Badges: Type, Own Task, Priority, Overdue Alert */}
                          <div className="flex items-center justify-between flex-wrap gap-1">
                            <div className="flex items-center gap-1 flex-wrap">
                              <span
                                className="px-2 py-0.5 rounded text-[9px] font-bold uppercase text-white shadow-xs"
                                style={{ backgroundColor: taskType?.color || '#F97316' }}
                              >
                                {taskType?.name || 'Task'}
                              </span>
                              {isTlOwnSelfTask && (
                                <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase bg-indigo-600 text-white shadow-xs">
                                  Own Task
                                </span>
                              )}
                            </div>

                            <div className="flex items-center space-x-1">
                              {isOverdue && (
                                <span className="px-1.5 py-0.5 rounded text-[8px] font-black uppercase bg-rose-600 text-white animate-pulse">
                                  Overdue
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                                  t.priority === 'URGENT'
                                    ? 'bg-rose-100 text-rose-700'
                                    : t.priority === 'HIGH'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-zinc-100 text-zinc-700'
                                }`}
                              >
                                {t.priority}
                              </span>
                            </div>
                          </div>

                          {/* Title & Project Name */}
                          <div>
                            <h4 className="text-xs font-bold text-zinc-900 leading-snug">{t.title}</h4>
                            <div className="flex items-center space-x-2 text-[10px] text-zinc-500 mt-1">
                              <span className="font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded">
                                📁 {project?.name || 'General Project'}
                              </span>
                            </div>
                            <div className="flex items-center space-x-2 text-[10px] text-zinc-400 mt-1">
                              <span>Created: {formatDate(t.createdAt)}</span>
                              <span>•</span>
                              <span className={isOverdue ? 'text-rose-600 font-bold' : ''}>
                                Due: {formatDate(t.dueDate)}
                              </span>
                            </div>
                          </div>

                          {/* Highlighted Assignee & Assigned By display with photo & Employee ID */}
                          <div className="pt-2 border-t border-zinc-100/80 space-y-1.5">
                            <div className="flex items-center justify-between gap-1">
                              <div className="flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-orange-50 border border-orange-200 max-w-[210px]">
                                <span className="text-[9px] font-black uppercase text-brand-700 flex-shrink-0">Assignee:</span>
                                {assignee?.avatar ? (
                                  <img
                                    src={assignee.avatar}
                                    alt={assignee.name}
                                    className="w-4 h-4 rounded-full object-cover border border-orange-300 flex-shrink-0"
                                  />
                                ) : (
                                  <div className="w-4 h-4 rounded-full bg-brand-200 text-brand-900 text-[9px] font-bold flex items-center justify-center flex-shrink-0">
                                    {assignee?.name?.charAt(0) || 'U'}
                                  </div>
                                )}
                                <span className="text-[11px] font-extrabold text-brand-950 truncate">
                                  {assignee?.name || 'Unassigned'}
                                </span>
                                {assignee?.employeeId && (
                                  <span className="text-[9px] font-mono px-1 py-0.2 bg-white/80 text-brand-800 rounded border border-orange-200 flex-shrink-0">
                                    {assignee.employeeId}
                                  </span>
                                )}
                              </div>

                              {t.attachments && t.attachments.length > 0 && (
                                <div className="flex items-center space-x-0.5 text-[10px] text-zinc-400 font-medium flex-shrink-0">
                                  <Paperclip className="w-3 h-3 text-brand-500" />
                                  <span>{t.attachments.length}</span>
                                </div>
                              )}
                            </div>

                            {/* Assigned By (Creator) */}
                            <div className="flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-sky-50 border border-sky-200 text-[10px] w-fit max-w-full">
                              <span className="text-[9px] font-black uppercase text-sky-700 flex-shrink-0">Assigned By:</span>
                              <span className="font-extrabold text-sky-950 truncate">
                                {creator?.name || 'Admin'}
                              </span>
                              {creator?.role && (
                                <span className="text-[9px] font-bold px-1 bg-white/80 text-sky-800 border border-sky-200 rounded flex-shrink-0">
                                  {creator.role === 'TEAM_LEADER' ? 'TL' : creator.role === 'SUPER_ADMIN' ? 'Super Admin' : creator.role.replace('_', ' ')}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Footer Info: Total Time Taken & START/STOP Button & View Log */}
                          <div className="pt-2 border-t border-zinc-100 flex items-center justify-between text-xs">
                            <div className="text-left">
                              <span className="text-[9px] font-bold text-zinc-400 uppercase tracking-wider block">
                                Total Time
                              </span>
                              <span
                                className={`text-xs font-mono font-black flex items-center gap-1 ${
                                  isExceeded
                                    ? 'text-rose-600'
                                    : isThisRunning
                                    ? 'text-brand-600 animate-pulse'
                                    : 'text-zinc-900'
                                }`}
                              >
                                <Clock className="w-3 h-3 text-brand-500 flex-shrink-0" />
                                {formatDurationHuman(totalTaskSecs)}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-400 block mt-0.5">
                                {formatDurationHuman(totalTaskSecs)} / {formatHoursDecimal(t.estimatedHours)}
                              </span>
                            </div>

                            <div className="flex items-center space-x-1.5" onClick={(e) => e.stopPropagation()}>
                              {/* View Log Button */}
                              <button
                                onClick={() => setWorklogTask(t)}
                                className="px-2 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                                title="View Session Worklog"
                              >
                                Log
                              </button>

                              {isSuperAdmin && activeTab === 'deleted' ? (
                                <button
                                  onClick={() => restoreTask(t.id)}
                                  className="px-2 py-1 bg-zinc-900 hover:bg-black text-white rounded-lg text-[10px] font-bold cursor-pointer"
                                  title="Restore Task"
                                >
                                  Restore
                                </button>
                              ) : canDeleteTask(t, currentUser, teams) && (
                                <button
                                  onClick={() => {
                                    if (confirm(`Delete task "${t.title}"? (Retained in Deleted Queue for audit)`)) {
                                      deleteTask(t.id);
                                    }
                                  }}
                                  className="p-1 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  title="Delete Task"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Live Timer START / STOP Button (disabled/hidden for COMPLETED tasks) */}
                              {!isCompleted && isThisRunning ? (
                                <div className="flex items-center space-x-1">
                                  <button
                                    onClick={(e) => handleStartStopClick(t.id, e)}
                                    disabled={!canStopTaskTimer(t)}
                                    className={`btn-timer-active px-2.5 py-1 rounded-lg text-white bg-emerald-500 hover:bg-emerald-600 transition-all flex items-center space-x-1.5 font-extrabold text-[10px] animate-pulse shadow-sm ${
                                      canStopTaskTimer(t) ? 'cursor-pointer' : 'cursor-not-allowed'
                                    }`}
                                    title={canStopTaskTimer(t) ? 'Active — Click to Stop Timer' : 'Active — Task owner is currently checked in'}
                                  >
                                    <span className="w-2 h-2 rounded-full bg-white animate-ping flex-shrink-0" />
                                    <span>{canStopTaskTimer(t) ? 'Active • Stop' : 'Active'}</span>
                                  </button>
                                </div>
                              ) : !isCompleted && !isSuperAdmin ? (
                                <button
                                  onClick={(e) => handleStartStopClick(t.id, e)}
                                  disabled={isStartDisabled}
                                  className={`px-2.5 py-1 rounded-lg font-bold text-[10px] flex items-center space-x-1 transition-all ${
                                    isStartDisabled
                                      ? 'bg-zinc-200 text-zinc-400 cursor-not-allowed border border-zinc-200 opacity-60'
                                      : 'bg-brand-500 hover:bg-brand-600 text-white shadow-sm cursor-pointer'
                                  }`}
                                  title={
                                    !canStartThis
                                      ? 'Only Assignee or Assigned By can start/stop this task'
                                      : runningTaskId
                                      ? 'Another task timer is already running. Stop it first.'
                                      : 'Start Timer'
                                  }
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Start</span>
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List / Table View */
        <div className="card-clean overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-500 font-bold uppercase tracking-wider">
              <tr>
                <th className="p-3">Task Title & Details</th>
                <th className="p-3">Project</th>
                <th className="p-3">Task Type</th>
                <th className="p-3">Assignee</th>
                <th className="p-3">Assigned By</th>
                <th className="p-3">Priority</th>
                <th className="p-3">Dates</th>
                <th className="p-3">Status</th>
                <th className="p-3">Total Time Taken</th>
                <th className="p-3 text-right">Actions & Timer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {sortedTasks.length === 0 ? (
                <tr>
                  <td colSpan={10} className="p-8 text-center text-zinc-400">
                    No tasks match the filter criteria.
                  </td>
                </tr>
              ) : (
                sortedTasks.map((t) => {
                  const assignee = users.find((u) => u.id === t.assigneeId);
                  const creator = users.find((u) => u.id === t.creatorId);
                  const project = projects.find((p) => p.id === t.projectId);
                  const taskType = taskTypes.find((tt) => tt.id === t.typeId);
                  const isOverdue = t.status !== 'COMPLETED' && t.dueDate < todayStr;
                  const isExceeded = t.loggedHours > t.estimatedHours;
                  const isThisRunning = Boolean(t.isTimerRunning);
                  const isAnotherRunning = Boolean(runningTaskId && runningTaskId !== t.id);
                  const canStartThis = canStartTaskTimer(t);
                  const isStartDisabled = Boolean(runningTaskId) || !canStartThis;
                  const isTlOwnSelfTask = isTeamLead && t.creatorId === currentUser.id && t.assigneeId === currentUser.id;
                  const isCompleted = t.status === 'COMPLETED';
                  const totalTaskSecs = getTaskTotalSeconds(t);

                  return (
                    <tr
                      key={t.id}
                      className={`cursor-pointer transition-colors ${
                        isTlOwnSelfTask
                          ? 'bg-indigo-50/80 hover:bg-indigo-100/70 border-l-4 border-l-indigo-500'
                          : 'hover:bg-zinc-50/80'
                      }`}
                      onClick={() => setSelectedTask(t)}
                    >
                      <td className="p-3 max-w-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-zinc-900 truncate">{t.title}</p>
                          {isTlOwnSelfTask && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[9px] font-black uppercase">
                              Own Task
                            </span>
                          )}
                        </div>
                        {t.attachments && t.attachments.length > 0 && (
                          <span className="text-[10px] text-brand-600 font-medium flex items-center gap-1 mt-0.5">
                            <Paperclip className="w-2.5 h-2.5" /> {t.attachments.length} files attached
                          </span>
                        )}
                      </td>

                      {/* Project Column */}
                      <td className="p-3 whitespace-nowrap">
                        <span className="font-semibold text-brand-700 bg-brand-50 px-2 py-0.5 rounded text-[11px]">
                          📁 {project?.name || 'General Project'}
                        </span>
                      </td>

                      <td className="p-3 whitespace-nowrap">
                        <span
                          className="px-2 py-0.5 rounded text-[9px] font-bold uppercase text-white shadow-xs"
                          style={{ backgroundColor: taskType?.color || '#F97316' }}
                        >
                          {taskType?.name || 'Task'}
                        </span>
                      </td>

                      {/* Highlighted Assignee Column */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="inline-flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-orange-50 border border-orange-200">
                          {assignee?.avatar ? (
                            <img
                              src={assignee.avatar}
                              alt={assignee.name}
                              className="w-5 h-5 rounded-full object-cover border border-orange-300"
                            />
                          ) : (
                            <div className="w-5 h-5 rounded-full bg-brand-200 text-brand-900 text-[10px] font-bold flex items-center justify-center">
                              {assignee?.name?.charAt(0) || 'U'}
                            </div>
                          )}
                          <div>
                            <span className="text-brand-950 font-extrabold block">{assignee?.name || 'Unassigned'}</span>
                            {assignee?.employeeId && (
                              <span className="text-[9px] font-mono font-bold text-brand-700">{assignee.employeeId}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Highlighted Assigned By Column */}
                      <td className="p-3 whitespace-nowrap">
                        <div className="inline-flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-sky-50 border border-sky-200">
                          <div>
                            <span className="text-sky-950 font-extrabold block">{creator?.name || 'Admin'}</span>
                            {creator?.role && (
                              <span className="text-[9px] font-bold text-sky-700">
                                {creator.role === 'TEAM_LEADER' ? 'Team Leader' : creator.role === 'SUPER_ADMIN' ? 'Super Admin' : creator.role.replace('_', ' ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="p-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase ${
                            t.priority === 'URGENT'
                              ? 'bg-rose-100 text-rose-700'
                              : t.priority === 'HIGH'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-zinc-100 text-zinc-700'
                          }`}
                        >
                          {t.priority}
                        </span>
                      </td>

                      <td className="p-3 whitespace-nowrap text-zinc-500 text-[11px]">
                        <span className={isOverdue ? 'text-rose-600 font-bold' : ''}>
                          Due: {formatDate(t.dueDate)}
                        </span>
                      </td>

                      <td className="p-3 whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isThisRunning ? 'btn-timer-active bg-emerald-500 text-white animate-pulse' :
                          t.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
                          t.status === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-100 text-zinc-700'
                        }`}>
                          {isThisRunning ? '● Active' : t.status.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="p-3 whitespace-nowrap font-mono">
                        <div className="flex items-center space-x-1.5">
                          <Clock className="w-3.5 h-3.5 text-brand-500 flex-shrink-0" />
                          <div>
                            <span className={`font-black text-xs block ${
                              isExceeded ? 'text-rose-600' : isThisRunning ? 'text-brand-600 animate-pulse' : 'text-zinc-900'
                            }`}>
                              {formatDurationHuman(totalTaskSecs)}
                            </span>
                            <span className="text-[10px] text-zinc-400 block mt-0.5">
                              {formatDurationHuman(totalTaskSecs)} / {formatHoursDecimal(t.estimatedHours)}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="p-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end space-x-1.5">
                          {/* View Log Button */}
                          <button
                            onClick={() => setWorklogTask(t)}
                            className="px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                            title="View Session Worklog"
                          >
                            View Log
                          </button>

                          {isSuperAdmin && activeTab === 'deleted' ? (
                            <button
                              onClick={() => restoreTask(t.id)}
                              className="px-2.5 py-1 bg-zinc-900 hover:bg-black text-white rounded-lg text-xs font-bold cursor-pointer"
                              title="Restore Task"
                            >
                              Restore
                            </button>
                          ) : canDeleteTask(t, currentUser, teams) && (
                            <button
                              onClick={() => {
                                if (confirm(`Delete task "${t.title}"? (Retained in Deleted Queue for audit)`)) {
                                  deleteTask(t.id);
                                }
                              }}
                              className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* START / STOP Live Timer Button (hidden for COMPLETED tasks) */}
                          {!isCompleted && isThisRunning ? (
                            <button
                              onClick={(e) => handleStartStopClick(t.id, e)}
                              disabled={!canStopTaskTimer(t)}
                              className={`btn-timer-active px-3 py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-extrabold flex items-center space-x-1.5 animate-pulse shadow-sm ${
                                canStopTaskTimer(t) ? 'cursor-pointer' : 'cursor-not-allowed'
                              }`}
                              title={canStopTaskTimer(t) ? 'Active — Click to Stop Timer' : 'Active — Task owner is currently checked in'}
                            >
                              <span className="w-2 h-2 rounded-full bg-white animate-ping flex-shrink-0" />
                              <span>{canStopTaskTimer(t) ? 'Active • Stop' : 'Active'}</span>
                            </button>
                          ) : !isCompleted && !isSuperAdmin ? (
                            <button
                              onClick={(e) => handleStartStopClick(t.id, e)}
                              disabled={isStartDisabled}
                              className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center space-x-1 transition-all ${
                                isStartDisabled
                                  ? 'bg-zinc-200 text-zinc-400 cursor-not-allowed border border-zinc-200 opacity-60'
                                  : 'bg-brand-500 hover:bg-brand-600 text-white shadow-sm cursor-pointer'
                              }`}
                              title={
                                !canStartThis
                                  ? 'Only Assignee or Assigned By can start/stop this task'
                                  : runningTaskId
                                  ? 'Another task timer is already running. Stop it first.'
                                  : 'Start Timer'
                              }
                            >
                              <Play className="w-3.5 h-3.5 fill-current" />
                              <span>Start</span>
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Task Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden animate-in zoom-in-95">
            <div className="p-5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div>
                <h3 className="text-base font-black text-zinc-900">
                  {isRegularEmployee ? 'Create My Task' : 'Create & Assign Task'}
                </h3>
                <p className="text-xs text-zinc-500">
                  {isRegularEmployee
                    ? 'New task will be automatically assigned to you.'
                    : isTeamLead
                    ? 'Select team and project to assign tasks to individual members or entire team.'
                    : 'Assign new task to individuals or teams.'}
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
              {createError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl font-bold">
                  {createError}
                </div>
              )}

              {/* FIELD ORDER 1: Team & Assignee Selection (1 Particular User Only) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Team *
                  </label>
                  <select
                    value={createTeamId}
                    onChange={(e) => handleCreateTeamChange(e.target.value)}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs bg-white font-medium"
                  >
                    {userTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.memberIds.length} members)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Assign To (Single User) *
                  </label>
                  <select
                    value={effectiveCreateAssigneeId}
                    onChange={(e) => handleCreateAssigneeChange(e.target.value)}
                    disabled={isRegularEmployee}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs bg-white font-medium disabled:bg-zinc-100"
                  >
                    {availableCreateAssignees.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.id === currentUser.id ? `Myself - ${u.name}` : u.name} {u.employeeId ? `(${u.employeeId})` : ''} - {u.role.replace('_', ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* FIELD ORDER 2: Project Selection (Strictly Assigned Projects for Selected User) */}
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                  Project * (Assigned to Selected User)
                </label>
                {availableCreateProjects.length === 0 ? (
                  <p className="p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl font-semibold">
                    No project assigned to this user. Super Admin must assign a project first.
                  </p>
                ) : (
                  <select
                    value={newProjectId}
                    onChange={(e) => setNewProjectId(e.target.value)}
                    required
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs bg-white font-medium"
                  >
                    {availableCreateProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* FIELD ORDER 3: Task Type */}
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                  Task Type *
                </label>
                <select
                  value={newTypeId}
                  onChange={(e) => setNewTypeId(e.target.value)}
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs bg-white font-medium"
                >
                  {taskTypes.map((tt) => (
                    <option key={tt.id} value={tt.id}>
                      {tt.name} ({tt.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* FIELD ORDER 4: Task Title */}
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Design responsive dashboard UI"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs font-bold"
                />
              </div>

              {/* FIELD ORDER 5: Description */}
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Provide task instructions and context..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs"
                />
              </div>

              {/* Priority & Est Hours */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Priority
                  </label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Estimated Hours
                  </label>
                  <input
                    type="number"
                    min="0.5"
                    step="0.5"
                    value={newEstHours}
                    onChange={(e) => setNewEstHours(Number(e.target.value))}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs"
                  />
                </div>
              </div>

              {/* Start Date & Due Date */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={newStartDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewStartDate(val);
                      if (val && newDueDate && newDueDate < val) setNewDueDate(val);
                    }}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Due Date *
                  </label>
                  <input
                    type="date"
                    required
                    min={newStartDate || undefined}
                    value={newDueDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewDueDate(newStartDate && val && val < newStartDate ? newStartDate : val);
                    }}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 text-xs"
                  />
                </div>
              </div>

              {/* Attachments */}
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                  Attachments & Documents
                </label>
                <input
                  type="file"
                  multiple
                  onChange={handleAddAttachment}
                  className="w-full text-xs text-zinc-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100 cursor-pointer"
                />
                {attachments.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {attachments.map((att) => (
                      <div key={att.id} className="flex items-center justify-between p-2 bg-zinc-50 rounded-lg text-xs">
                        <span className="truncate max-w-[200px] font-medium">{att.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(att.id)}
                          className="text-rose-500 font-bold hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-zinc-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs shadow-glow-orange cursor-pointer"
                >
                  Save & Create Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Check-In Alert Modal */}
      {showCheckInAlert && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-zinc-900">Attendance Check-In Required</h3>
              <p className="text-xs text-zinc-600 leading-relaxed">
                You must Check In before starting a task timer or creating tasks. Would you like to check in now?
              </p>
            </div>

            <div className="pt-2 flex items-center justify-end space-x-2 text-xs font-bold">
              <button
                onClick={() => setShowCheckInAlert(false)}
                className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  toggleCheckIn();
                  setShowCheckInAlert(false);
                }}
                className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl shadow-glow-orange cursor-pointer flex items-center space-x-1.5"
              >
                <LogIn className="w-4 h-4" />
                <span>Check In Now</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Task Details Modal */}
      {selectedTask && (
        <TaskDetailsModal
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          onEdit={(t) => {
            setSelectedTask(null);
            setEditingTask(t);
          }}
        />
      )}

      {/* Task Edit Modal */}
      {editingTask && (
        <TaskEditModal
          task={editingTask}
          isOpen={Boolean(editingTask)}
          onClose={() => setEditingTask(null)}
        />
      )}

      {/* Task Worklog Modal */}
      {worklogTask && (
        <TaskWorklogModal
          task={worklogTask}
          projectName={projects.find(p => p.id === worklogTask.projectId)?.name}
          onClose={() => setWorklogTask(null)}
        />
      )}

    </div>
  );
}
