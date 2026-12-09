'use client';

import React, { useState } from 'react';
import { useSystem } from '@/context/SystemContext';
import { Task, TaskPriority } from '@/lib/types';
import { getAccessibleProjects, canEditTask, canRemindTaskAssignee } from '@/lib/utils';
import { SearchableSelect } from '@/components/common/SearchableSelect';
import { X, Edit3, Save, Bell } from 'lucide-react';

interface TaskEditModalProps {
  task: Task | null;
  isOpen: boolean;
  onClose: () => void;
}

export const TaskEditModal: React.FC<TaskEditModalProps> = ({
  task,
  isOpen,
  onClose
}) => {
  const {
    currentUser,
    users,
    teams,
    projects,
    taskTypes,
    myTeamMemberIds,
    editTask,
    sendTaskReminder
  } = useSystem();
  const [reminderSent, setReminderSent] = useState(false);

  const [title, setTitle] = useState(task?.title || '');
  const [description, setDescription] = useState(task?.description || '');
  const [projectId, setProjectId] = useState(task?.projectId || '');
  const [typeId, setTypeId] = useState(task?.typeId || taskTypes[0]?.id || '');
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId || '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority || 'MEDIUM');
  const [estimatedHours, setEstimatedHours] = useState(task?.estimatedHours || 8);
  const [startDate, setStartDate] = useState(task?.startDate || '');
  const [dueDate, setDueDate] = useState(task?.dueDate || '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync state if task changes
  React.useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
      setProjectId(task.projectId);
      setTypeId(task.typeId);
      setAssigneeId(task.assigneeId);
      setPriority(task.priority);
      setEstimatedHours(task.estimatedHours);
      setStartDate(task.startDate || '');
      setDueDate(task.dueDate);
      setErrorMsg(null);
    }
  }, [task]);

  if (!isOpen || !task || !currentUser) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN';
  const isTeamLead = currentUser.role === 'TEAM_LEADER';
  const editable = canEditTask(task, currentUser, teams);
  const taskAssignee = users.find(u => u.id === task.assigneeId);
  const canRemind = canRemindTaskAssignee(task, currentUser, teams, taskAssignee?.teamId);

  // Allowed assignees
  const availableAssignees = isSuperAdmin
    ? users
    : isTeamLead
    ? users.filter(u => myTeamMemberIds.includes(u.id) || u.id === currentUser.id)
    : [currentUser];

  // Strictly scope available projects to the selected assignee's assigned projects
  const targetAssignee = users.find(u => u.id === assigneeId) || currentUser;
  const scopedProjectsForAssignee = getAccessibleProjects(projects, targetAssignee, teams);

  const handleAssigneeChange = (nextAssigneeId: string) => {
    setAssigneeId(nextAssigneeId);
    const nextUser = users.find(u => u.id === nextAssigneeId) || currentUser;
    const nextUserProjects = getAccessibleProjects(projects, nextUser, teams);
    if (!nextUserProjects.some(p => p.id === projectId)) {
      setProjectId(nextUserProjects[0]?.id || '');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editable) {
      setErrorMsg('You do not have permission to edit this task.');
      return;
    }
    if (!title.trim()) return;
    if (!projectId || !scopedProjectsForAssignee.some(p => p.id === projectId)) {
      setErrorMsg('Selected project is not assigned to the chosen assignee.');
      return;
    }
    if (startDate && dueDate && dueDate < startDate) {
      setErrorMsg('Due Date must be greater than or equal to Start Date.');
      return;
    }

    const res = editTask(task.id, {
      title,
      description,
      projectId,
      typeId,
      assigneeId,
      priority,
      estimatedHours: Number(estimatedHours),
      startDate: startDate || undefined,
      dueDate
    });

    if (res && !res.success) {
      setErrorMsg(res.message || 'Unable to update task');
      return;
    }

    onClose();
  };

  const projectOptions = scopedProjectsForAssignee.map(p => ({
    value: p.id,
    label: p.name,
    subLabel: `Status: ${p.status}`
  }));

  const taskTypeOptions = taskTypes.map(tt => ({
    value: tt.id,
    label: tt.name,
    color: tt.color,
    subLabel: tt.code
  }));

  const userOptions = availableAssignees.map(u => ({
    value: u.id,
    label: u.employeeId ? `${u.name} (${u.employeeId})` : u.name,
    avatar: u.avatar,
    subLabel: u.role.replace('_', ' ')
  }));

  const priorityOptions = [
    { value: 'LOW', label: 'Low Priority', color: '#10B981' },
    { value: 'MEDIUM', label: 'Medium Priority', color: '#3B82F6' },
    { value: 'HIGH', label: 'High Priority', color: '#F59E0B' },
    { value: 'URGENT', label: 'Urgent Priority', color: '#EF4444' }
  ];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
          <h3 className="font-bold text-base text-zinc-900 flex items-center gap-2">
            <Edit3 className="w-5 h-5 text-brand-500" /> Edit Task Details
          </h3>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-600 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-3.5 text-xs">
          {errorMsg && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl font-bold text-xs">
              {errorMsg}
            </div>
          )}
          {/* 1. Project & Task Type Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-zinc-700 block mb-1">Project *</label>
              <SearchableSelect
                options={projectOptions}
                value={projectId}
                onChange={setProjectId}
                placeholder="Select Project"
              />
            </div>

            <div>
              <label className="font-bold text-zinc-700 block mb-1">Task Type *</label>
              <SearchableSelect
                options={taskTypeOptions}
                value={typeId}
                onChange={setTypeId}
                placeholder="Select Type"
              />
            </div>
          </div>

          {/* 2. Assignee & Priority Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-zinc-700 block mb-1">Assignee *</label>
              <SearchableSelect
                options={userOptions}
                value={assigneeId}
                onChange={handleAssigneeChange}
                placeholder="Select Assignee"
                disabled={!isSuperAdmin && !isTeamLead}
              />
            </div>

            <div>
              <label className="font-bold text-zinc-700 block mb-1">Priority *</label>
              <SearchableSelect
                options={priorityOptions}
                value={priority}
                onChange={(val) => setPriority(val as TaskPriority)}
                placeholder="Select Priority"
              />
            </div>
          </div>

          {/* 3. Task Title */}
          <div>
            <label className="font-bold text-zinc-700 block mb-1">Task Title *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500 focus:outline-none font-bold"
            />
          </div>

          {/* 4. Description */}
          <div>
            <label className="font-bold text-zinc-700 block mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500 focus:outline-none"
            />
          </div>

          {/* 5. Est Hours, Start Date, Due Date */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="font-bold text-zinc-700 block mb-1">Est. Hours</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                required
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(Number(e.target.value))}
                className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500"
              />
            </div>
            <div>
              <label className="font-bold text-zinc-700 block mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (val && dueDate && dueDate < val) setDueDate(val);
                }}
                className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500"
              />
            </div>
            <div>
              <label className="font-bold text-zinc-700 block mb-1">Due Date *</label>
              <input
                type="date"
                required
                min={startDate || undefined}
                value={dueDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setDueDate(startDate && val && val < startDate ? startDate : val);
                }}
                className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2">
            {canRemind ? (
              <button
                type="button"
                onClick={() => {
                  sendTaskReminder(task.id);
                  setReminderSent(true);
                  setTimeout(() => setReminderSent(false), 3000);
                }}
                className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold flex items-center space-x-1.5 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>{reminderSent ? 'Reminder Sent!' : 'Remind Assignee'}</span>
              </button>
            ) : <span />}
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-zinc-600 hover:bg-zinc-100 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-bold flex items-center space-x-1.5 shadow-glow-orange cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
