'use client';

import React, { useState, useMemo } from 'react';
import { useSystem } from '@/context/SystemContext';
import { UserProfile, DocumentStatus, UserDocument, Team } from '@/lib/types';
import { formatDate, formatCurrency, getTeamMemberUsers, getTodayIsoInTimezone } from '@/lib/utils';
import { InfoTooltip } from '@/components/common/InfoTooltip';
import { PageTitleBar } from '@/components/common/PageTitleBar';
import {
  Users,
  Plus,
  ShieldCheck,
  FileCheck,
  CheckCircle2,
  XCircle,
  Clock,
  DollarSign,
  UserPlus,
  X,
  Upload,
  Calendar,
  Mail,
  Phone,
  Edit,
  Trash2,
  Crown,
  Search,
  Filter,
  Check,
  ExternalLink,
  FileText,
  AlertCircle,
  ArrowRightLeft,
  UserCheck,
  UserMinus,
  FolderKanban,
  Send,
  Sparkles,
  Eye,
  Download
} from 'lucide-react';
import UserFormModal from '@/components/modals/UserFormModal';
import { UserProfileModal } from '@/components/modals/UserProfileModal';

export default function TeamsPage() {
  const {
    currentUser,
    teams,
    users,
    projects,
    customRoles,
    myTeamMemberIds,
    systemSettings,
    teamMemberRequests,
    requestTeamMember,
    reviewTeamMemberRequest,
    addTeam,
    updateTeam,
    deleteTeam,
    addTeamMembers,
    removeTeamMember,
    changeTeamLeader,
    addUser,
    deleteUser,
    deleteTeamMemberRequest,
    addDocument,
    editDocument,
    deleteDocument,
    verifyDocument,
    addSalaryIncrement,
    deleteSalaryIncrement
  } = useSystem();

  const [activeTab, setActiveTab] = useState<'teams' | 'employees'>('teams');
  const [employeeSearchQuery, setEmployeeSearchQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  
  // Base Modals
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showMyEditProfileModal, setShowMyEditProfileModal] = useState(false);
  const [showIncrementModal, setShowIncrementModal] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);

  // New/Edit Team Form State
  const [teamName, setTeamName] = useState('');
  const [teamCode, setTeamCode] = useState('');
  const [teamLeaderId, setTeamLeaderId] = useState(users[0]?.id || '');
  const [teamDesc, setTeamDesc] = useState('');

  // Salary Increment Form State
  const [incNewSalary, setIncNewSalary] = useState(9000);
  const [incPercent, setIncPercent] = useState(12.5);
  const [incNotes, setIncNotes] = useState('Annual performance review increment');

  // --- Document Management State ---
  const [showDocModal, setShowDocModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<UserDocument | null>(null);
  const [viewingDoc, setViewingDoc] = useState<UserDocument | null>(null);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('ID_PROOF');
  const [docUrl, setDocUrl] = useState('');
  const [docStatus, setDocStatus] = useState<DocumentStatus>('VERIFIED');
  const [docNotes, setDocNotes] = useState('');

  // --- Add Team Member Directly from Card State ---
  const [showAddMemberModal, setShowAddMemberModal] = useState(false);
  const [activeTeamForAddMember, setActiveTeamForAddMember] = useState<Team | null>(null);
  const [selectedMemberIdsToAdd, setSelectedMemberIdsToAdd] = useState<string[]>([]);
  const [memberRoleFilter, setMemberRoleFilter] = useState<string>('ALL');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'ALL' | 'UNASSIGNED' | 'ASSIGNED'>('ALL');

  // --- Request Additional Team Member Modal (For Team Leaders) ---
  const [showRequestMemberModal, setShowRequestMemberModal] = useState(false);
  const [requestForTeamId, setRequestForTeamId] = useState('');
  const [requestCandidateUserId, setRequestCandidateUserId] = useState('');
  const [requestFromDate, setRequestFromDate] = useState(getTodayIsoInTimezone(systemSettings?.timezone));
  const [requestToDate, setRequestToDate] = useState(getTodayIsoInTimezone(systemSettings?.timezone));
  const [requestReason, setRequestReason] = useState('');
  const [requestError, setRequestError] = useState('');

  // --- Change Team Leader Directly from Card State ---
  const [showChangeLeaderModal, setShowChangeLeaderModal] = useState(false);
  const [activeTeamForLeader, setActiveTeamForLeader] = useState<Team | null>(null);
  const [leaderSearchQuery, setLeaderSearchQuery] = useState('');

  // --- Inspect Team Details Modal (For Employee & All Roles) ---
  const [inspectingTeam, setInspectingTeam] = useState<Team | null>(null);

  const isAdminOrHR = currentUser?.role === 'SUPER_ADMIN' || currentUser?.role === 'ADMIN_HR';
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isTeamLeader = currentUser?.role === 'TEAM_LEADER';
  const isEmployee = currentUser?.role === 'EMPLOYEE';

  const visibleTeams = isAdminOrHR 
    ? teams 
    : isTeamLeader 
    ? (currentUser ? teams.filter(t => t.leaderId === currentUser.id) : [])
    : (currentUser ? teams.filter(t => (Array.isArray(t.memberIds) && t.memberIds.includes(currentUser.id)) || t.leaderId === currentUser.id || currentUser.teamId === t.id) : []);

  const visibleUsers = isAdminOrHR ? users : (isTeamLeader && currentUser ? users.filter(u => myTeamMemberIds.includes(u.id) || u.id === currentUser.id) : []);

  // Update selectedUser reference when users state changes
  const activeUser = selectedUser ? users.find(u => u.id === selectedUser.id) || selectedUser : null;

  const handleCreateTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;

    if (editingTeamId) {
      updateTeam(editingTeamId, {
        name: teamName,
        code: teamCode || teamName.substring(0, 4).toUpperCase(),
        leaderId: teamLeaderId,
        description: teamDesc
      });
    } else {
      addTeam({
        name: teamName,
        code: teamCode || teamName.substring(0, 4).toUpperCase(),
        leaderId: teamLeaderId,
        memberIds: [teamLeaderId],
        description: teamDesc
      });
    }

    setTeamName('');
    setTeamCode('');
    setTeamDesc('');
    setEditingTeamId(null);
    setShowTeamModal(false);
  };

  const openEditTeam = (t: typeof teams[0]) => {
    setEditingTeamId(t.id);
    setTeamName(t.name);
    setTeamCode(t.code);
    setTeamLeaderId(t.leaderId);
    setTeamDesc(t.description || '');
    setShowTeamModal(true);
  };

  const handleAddIncrement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUser) return;
    const numericNewSalary = Number(incNewSalary);
    if (!Number.isFinite(numericNewSalary) || numericNewSalary <= 0) return;

    addSalaryIncrement(activeUser.id, numericNewSalary, Number(incPercent) || 0, incNotes.trim() || 'Salary increment');
    setShowIncrementModal(false);
  };

  // --- Document Action Handlers ---
  const openAddDocModal = () => {
    setEditingDoc(null);
    setDocName('');
    setDocType('ID_PROOF');
    setDocUrl('');
    setDocStatus(isSuperAdmin ? 'VERIFIED' : 'PENDING');
    setDocNotes(isSuperAdmin ? 'Verified by Super Admin' : '');
    setShowDocModal(true);
  };

  const openEditDocModal = (doc: UserDocument) => {
    setEditingDoc(doc);
    setDocName(doc.name);
    setDocType(doc.type);
    setDocUrl(doc.url || '');
    setDocStatus(doc.status);
    setDocNotes(doc.notes || '');
    setShowDocModal(true);
  };

  const handleSaveDocument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUser || !docName.trim()) return;

    if (editingDoc) {
      editDocument(activeUser.id, editingDoc.id, {
        name: docName,
        type: docType,
        url: docUrl || 'https://example.com/documents/doc-sample.pdf',
        status: docStatus,
        notes: docNotes,
        verifiedBy: docStatus === 'VERIFIED' ? (currentUser?.name || 'Admin') : undefined
      });
    } else {
      addDocument(activeUser.id, {
        name: docName,
        type: docType,
        url: docUrl || 'https://example.com/documents/doc-sample.pdf',
        status: docStatus,
        notes: docNotes,
        verifiedBy: docStatus === 'VERIFIED' ? (currentUser?.name || 'Admin') : undefined
      });
    }

    setShowDocModal(false);
    setEditingDoc(null);
  };

  const handleDeleteDocument = (docId: string, docTitle: string) => {
    if (!activeUser) return;
    if (window.confirm(`Are you sure you want to delete the document "${docTitle}"?`)) {
      deleteDocument(activeUser.id, docId);
    }
  };

  // --- Add Team Member Modal Open ---
  const openAddMemberModal = (team: Team) => {
    setInspectingTeam(null);
    setActiveTeamForAddMember(team);
    setSelectedMemberIdsToAdd([]);
    setMemberRoleFilter('ALL');
    setMemberSearchQuery('');
    setMemberStatusFilter('ALL');
    setShowAddMemberModal(true);
  };

  const handleSaveTeamMembers = () => {
    if (!activeTeamForAddMember || selectedMemberIdsToAdd.length === 0) return;
    addTeamMembers(activeTeamForAddMember.id, selectedMemberIdsToAdd);
    setShowAddMemberModal(false);
    setActiveTeamForAddMember(null);
    setSelectedMemberIdsToAdd([]);
  };

  // --- Request Additional Member (TL) ---
  const openRequestMemberModal = (team: Team) => {
    setRequestForTeamId(team.id);
    const nonMembers = users.filter(u => !team.memberIds.includes(u.id));
    setRequestCandidateUserId(nonMembers[0]?.id || users[0]?.id || '');
    const today = getTodayIsoInTimezone(systemSettings?.timezone);
    setRequestFromDate(today);
    setRequestToDate(today);
    setRequestReason('');
    setRequestError('');
    setShowRequestMemberModal(true);
  };

  const handleSendMemberRequest = (e: React.FormEvent) => {
    e.preventDefault();
    setRequestError('');

    const todayStr = getTodayIsoInTimezone(systemSettings?.timezone);
    if (requestFromDate < todayStr) {
      setRequestError('Start date must be from today onwards.');
      return;
    }
    if (requestFromDate && requestToDate && requestToDate < requestFromDate) {
      setRequestError('To Date must be greater than or equal to From Date.');
      return;
    }

    if (!requestCandidateUserId || !requestReason.trim()) {
      setRequestError('Please select an employee and provide a reason.');
      return;
    }

    const team = teams.find(t => t.id === requestForTeamId);
    const candidate = users.find(u => u.id === requestCandidateUserId);

    requestTeamMember({
      teamId: requestForTeamId,
      teamName: team?.name || 'Team',
      userId: requestCandidateUserId,
      userName: candidate?.name || 'User',
      userEmployeeId: candidate?.employeeId,
      startDate: requestFromDate,
      endDate: requestToDate,
      reason: requestReason.trim()
    });

    setShowRequestMemberModal(false);
  };

  // --- Change Team Leader Modal Open ---
  const openChangeLeaderModal = (team: Team) => {
    setActiveTeamForLeader(team);
    setLeaderSearchQuery('');
    setShowChangeLeaderModal(true);
  };

  const handleSelectLeader = (newLeaderId: string) => {
    if (!activeTeamForLeader) return;
    changeTeamLeader(activeTeamForLeader.id, newLeaderId);
    setShowChangeLeaderModal(false);
    setActiveTeamForLeader(null);
  };

  // Filtered members for Add Member modal
  const filteredUsersForTeam = useMemo(() => {
    if (!activeTeamForAddMember) return [];
    const teamMemberSet = new Set(Array.isArray(activeTeamForAddMember.memberIds) ? activeTeamForAddMember.memberIds : []);

    return users.filter(u => {
      const query = memberSearchQuery.toLowerCase();
      const matchesSearch = !query || 
        u.name.toLowerCase().includes(query) || 
        u.email.toLowerCase().includes(query) || 
        u.title.toLowerCase().includes(query) ||
        (u.employeeId && u.employeeId.toLowerCase().includes(query));

      if (!matchesSearch) return false;

      if (memberRoleFilter !== 'ALL') {
        if (u.role !== memberRoleFilter && u.customRoleId !== memberRoleFilter) {
          return false;
        }
      }

      if (memberStatusFilter === 'UNASSIGNED') {
        return !u.teamId;
      }
      if (memberStatusFilter === 'ASSIGNED') {
        return !!u.teamId && !teamMemberSet.has(u.id);
      }

      return true;
    });
  }, [users, activeTeamForAddMember, memberSearchQuery, memberRoleFilter, memberStatusFilter]);

  // Filtered users for Change Leader modal
  const filteredLeaderCandidates = useMemo(() => {
    if (!activeTeamForLeader) return [];
    const query = leaderSearchQuery.toLowerCase();
    return users.filter(u => 
      !query || 
      u.name.toLowerCase().includes(query) || 
      u.email.toLowerCase().includes(query) || 
      u.title.toLowerCase().includes(query) ||
      u.role.toLowerCase().includes(query) ||
      (u.employeeId && u.employeeId.toLowerCase().includes(query))
    );
  }, [users, activeTeamForLeader, leaderSearchQuery]);

  if (!currentUser) return null;

  // Pending member requests for HR / Super Admin approval
  const pendingMemberRequests = teamMemberRequests.filter(r => r.status === 'PENDING');

  return (
    <div className="space-y-6">
      
      {/* Header Banner (Pure Black + Orange Title + <=3 buttons inside right side) */}
      <PageTitleBar
        title={
          <h1 className="text-2xl font-extrabold text-brand-500 tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-brand-500" /> {isAdminOrHR ? 'Users & Teams' : 'Me & My Team'}
          </h1>
        }
        subtitle={
          isEmployee
            ? 'View information about the teams you belong to, leadership details, colleagues, and assigned projects.'
            : 'Manage teams, assigned projects, member requests, verify employee documents, and track salary structures.'
        }
        actionButtonCount={isAdminOrHR ? 2 : 1}
        actions={
          isAdminOrHR ? (
            <>
              <button
                onClick={() => {
                  setEditingTeamId(null);
                  setTeamName('');
                  setTeamCode('');
                  setTeamLeaderId(users[0]?.id || '');
                  setTeamDesc('');
                  setShowTeamModal(true);
                }}
                className="px-3.5 py-2 bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 rounded-xl text-xs font-bold border border-zinc-700 hover:border-brand-500 cursor-pointer flex items-center space-x-1.5 transition-all shadow-sm whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Create Team</span>
              </button>

              <button
                onClick={() => { setSelectedUser(null); setShowUserModal(true); }}
                className="px-3.5 py-2 bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 rounded-xl text-xs font-bold border border-zinc-700 hover:border-brand-500 shadow-sm cursor-pointer flex items-center space-x-1.5 transition-all whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add New Employee</span>
              </button>
            </>
          ) : (
            <button
              onClick={() => setShowMyEditProfileModal(true)}
              className="px-3.5 py-2 bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 rounded-xl text-xs font-bold border border-zinc-700 hover:border-brand-500 shadow-sm cursor-pointer flex items-center space-x-1.5 transition-all whitespace-nowrap"
            >
              <Edit className="w-4 h-4" />
              <span>Edit My Profile &amp; Docs</span>
            </button>
          )
        }
      />

      {/* Individual Tabs: Teams vs Employees (For Super Admin, HR, Team Leaders) */}
      {!isEmployee && (
        <div className="border-b border-zinc-200 flex items-center space-x-6 text-xs font-bold">
          <button
            onClick={() => setActiveTab('teams')}
            className={`pb-3 border-b-2 cursor-pointer transition-all flex items-center space-x-2 ${
              activeTab === 'teams'
                ? 'border-brand-500 text-brand-600 font-extrabold'
                : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Teams ({visibleTeams.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('employees')}
            className={`pb-3 border-b-2 cursor-pointer transition-all flex items-center space-x-2 ${
              activeTab === 'employees'
                ? 'border-brand-500 text-brand-600 font-extrabold'
                : 'border-transparent text-zinc-500 hover:text-zinc-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Employees ({visibleUsers.length})</span>
          </button>
        </div>
      )}

      {/* TAB 1: TEAMS VIEW */}
      {(isEmployee || activeTab === 'teams') && (
        <div className="space-y-6">
          {/* Pending Team Member Requests Approval Queue (For HR / Super Admin) */}
          {isAdminOrHR && pendingMemberRequests.length > 0 && (
            <div className="card-clean p-4 border-2 border-amber-300 bg-amber-50/40 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="p-1.5 bg-amber-100 text-amber-700 rounded-lg">
                    <Clock className="w-4 h-4" />
                  </span>
                  <h3 className="text-sm font-extrabold text-zinc-900">
                    Team Member Allocation Requests ({pendingMemberRequests.length} Pending)
                  </h3>
                </div>
              </div>

              <div className="space-y-2">
                {pendingMemberRequests.map(req => {
                  const reqUser = users.find(u => u.id === req.userId);
                  return (
                    <div key={req.id} className="p-3 bg-white border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-zinc-900">
                          Request for <span className="text-brand-600 font-extrabold">{req.userName} {reqUser?.employeeId ? `(${reqUser.employeeId})` : ''}</span> to join <strong className="text-zinc-950">{req.teamName}</strong>
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          Requested by: <strong>{req.requestedByName}</strong> • Duration: {formatDate(req.startDate)} to {formatDate(req.endDate)}
                        </p>
                        <p className="text-[11px] text-zinc-700 italic mt-0.5">Reason: "{req.reason}"</p>
                      </div>

                      <div className="flex items-center space-x-2 flex-shrink-0">
                        <button
                          onClick={() => reviewTeamMemberRequest(req.id, 'APPROVED')}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs cursor-pointer flex items-center gap-1 shadow-xs"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve & Allocate
                        </button>
                        <button
                          onClick={() => reviewTeamMemberRequest(req.id, 'REJECTED')}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs cursor-pointer flex items-center gap-1 shadow-xs"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                        {isSuperAdmin && (
                          <button
                            onClick={() => {
                              if (window.confirm(`Delete allocation request for ${req.userName}?`)) {
                                deleteTeamMemberRequest(req.id);
                              }
                            }}
                            className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                            title="Delete Request"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty State when no teams assigned */}
          {visibleTeams.length === 0 && (
            <div className="card-clean p-12 text-center space-y-3">
              <div className="w-12 h-12 bg-zinc-100 text-zinc-400 rounded-2xl flex items-center justify-center mx-auto">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="font-extrabold text-sm text-zinc-800">No Team Assignments Found</h3>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto">
                {isEmployee
                  ? 'You are not currently assigned to any active teams. Once assigned by your Team Leader or Admin, your team details will appear here.'
                  : 'No teams found matching your scope.'}
              </p>
            </div>
          )}

          {/* Teams Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleTeams.map((t, teamIdx) => {
              const leader = users.find(u => u.id === t.leaderId);
              const members = getTeamMemberUsers(t, users);
              const nonLeaderMembers = members.filter(m => m.id !== t.leaderId);

              // Assigned projects strictly for this team (never individual leader/member projects)
              const teamProjects = projects.filter(p => 
                p.assignmentType !== 'INDIVIDUAL' && p.teamId === t.id
              );

              const TEAM_CARD_PALETTE = [
                'bg-orange-50/70 border-orange-200 border-l-4 border-l-brand-500',
                'bg-sky-50/70 border-sky-200 border-l-4 border-l-sky-500',
                'bg-emerald-50/70 border-emerald-200 border-l-4 border-l-emerald-500',
                'bg-violet-50/70 border-violet-200 border-l-4 border-l-violet-500',
                'bg-amber-50/70 border-amber-200 border-l-4 border-l-amber-500',
                'bg-rose-50/70 border-rose-200 border-l-4 border-l-rose-500',
              ];
              const cardThemeClass = TEAM_CARD_PALETTE[teamIdx % TEAM_CARD_PALETTE.length];

              return (
                <div
                  key={t.id}
                  onClick={() => setInspectingTeam(t)}
                  className={`rounded-2xl border p-5 space-y-4 hover:shadow-md transition-all shadow-sm cursor-pointer group ${cardThemeClass}`}
                  title="Click to view team, member & project details"
                >
                  
                  {/* Card Header */}
                  <div className="flex items-start justify-between border-b border-zinc-200/70 pb-3" onClick={(e) => e.stopPropagation()}>
                    <div onClick={() => setInspectingTeam(t)} className="cursor-pointer">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-extrabold text-brand-600 bg-white px-2 py-0.5 rounded-md border border-brand-200 uppercase tracking-wider">
                          {t.code}
                        </span>
                        <span className="text-xs text-zinc-700 font-bold bg-white/80 px-2 py-0.5 rounded-md border border-zinc-200/60">
                          {members.length} {members.length === 1 ? 'Member' : 'Members'}
                        </span>
                        <InfoTooltip
                          title={t.name}
                          align="left"
                          content={`Team Leader: ${leader?.name || 'Unassigned'} • ${members.length} member(s) • ${teamProjects.length} assigned project(s). Click card to open full team & member roster.`}
                        />
                      </div>
                      <h3 className="font-extrabold text-base text-zinc-900 mt-1.5 group-hover:text-brand-600 transition-colors flex items-center gap-1.5">
                        {t.name}
                        <Sparkles className="w-3.5 h-3.5 text-brand-400 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isAdminOrHR ? (
                        <>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openAddMemberModal(t);
                            }}
                            className="px-2.5 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors border border-brand-200/60"
                            title="Add Team Member"
                          >
                            <UserPlus className="w-3.5 h-3.5 text-brand-600" />
                            <span>Add Member</span>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditTeam(t);
                            }}
                            className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-lg cursor-pointer transition-colors"
                            title="Edit Team Details"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          {isSuperAdmin && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (window.confirm(`Are you sure you want to permanently delete team "${t.name}"?`)) {
                                  deleteTeam(t.id);
                                }
                              }}
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer transition-colors"
                              title="Delete Team"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      ) : isTeamLeader && t.leaderId === currentUser.id ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openRequestMemberModal(t);
                          }}
                          className="px-2.5 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors border border-brand-200/60"
                          title="Request Additional Team Member"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-brand-600" />
                          <span>Request Member</span>
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <p className="text-xs text-zinc-600 line-clamp-2">{t.description || 'No description provided.'}</p>

                  {/* Assigned Projects Section with Due Dates */}
                  <div className="p-3 bg-zinc-50/70 border border-zinc-200/80 rounded-xl space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold text-zinc-500 uppercase tracking-wider flex items-center gap-1">
                        <FolderKanban className="w-3.5 h-3.5 text-brand-500" /> Assigned Projects ({teamProjects.length})
                      </span>
                    </div>
                    {teamProjects.length === 0 ? (
                      <p className="text-[11px] text-zinc-400 italic">No active projects assigned to this team.</p>
                    ) : (
                      <div className="space-y-1 max-h-24 overflow-y-auto">
                        {teamProjects.map(p => (
                          <div key={p.id} className="flex items-center justify-between text-xs bg-white px-2.5 py-1 rounded-lg border border-zinc-200/60">
                            <span className="font-bold text-zinc-800 truncate max-w-[180px]">📁 {p.name}</span>
                            <div className="flex items-center space-x-2 text-[10px]">
                              <span className={`px-1.5 py-0.2 rounded font-bold ${
                                p.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
                                p.status === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-100 text-zinc-700'
                              }`}>
                                {p.status.replace('_', ' ')}
                              </span>
                              <span className="text-zinc-500 font-medium">Due: {p.endDate || p.deadline ? formatDate(p.endDate || p.deadline!) : 'Open'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Team Leader Section */}
                  <div className="p-3 bg-zinc-50 border border-zinc-200/80 rounded-xl flex items-center justify-between">
                    <div className="flex items-center space-x-2.5">
                      <div className="relative">
                        <img
                          src={leader?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                          alt={leader?.name || 'Leader'}
                          className="w-8 h-8 rounded-full object-cover ring-2 ring-amber-400"
                        />
                        <Crown className="w-3.5 h-3.5 text-amber-500 fill-amber-500 absolute -top-1.5 -right-1" />
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider">Team Leader</span>
                        </div>
                        <p className="font-bold text-xs text-zinc-900 leading-tight">
                          {leader?.name || 'Unassigned'} {leader?.employeeId ? `(${leader.employeeId})` : ''}
                        </p>
                        <p className="text-[10px] text-zinc-500">{leader?.title || leader?.role}</p>
                      </div>
                    </div>

                    {isAdminOrHR && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openChangeLeaderModal(t);
                        }}
                        className="px-2.5 py-1 bg-white hover:bg-amber-50 text-amber-700 border border-amber-200/80 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-all shadow-2xs"
                      >
                        <ArrowRightLeft className="w-3 h-3" />
                        <span>Change Leader</span>
                      </button>
                    )}
                  </div>

                  {/* Team Members List with Employee IDs (excluding Team Leader displayed above) */}
                  <div className="pt-1 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-500 font-bold text-[11px]">
                        Team Members ({members.length} incl. Leader):
                      </span>
                      {isAdminOrHR && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openAddMemberModal(t);
                          }}
                          className="text-[11px] text-brand-600 hover:text-brand-700 font-bold cursor-pointer hover:underline flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" /> Add Member
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                      {nonLeaderMembers.length === 0 ? (
                        <p className="text-zinc-400 text-xs italic">No members assigned yet.</p>
                      ) : (
                        nonLeaderMembers.map(m => (
                          <div
                            key={m.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border bg-zinc-100 border-zinc-200 text-zinc-800"
                          >
                            <img src={m.avatar} alt={m.name} className="w-4 h-4 rounded-full object-cover" />
                            <span className="truncate max-w-[140px]">
                              {m.name} {m.employeeId ? `(${m.employeeId})` : ''}
                            </span>
                            {isAdminOrHR && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (window.confirm(`Remove ${m.name} from ${t.name}?`)) {
                                    removeTeamMember(t.id, m.id);
                                  }
                                }}
                                className="text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded p-0.5 cursor-pointer ml-0.5"
                                title={`Remove ${m.name}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: EMPLOYEES DIRECTORY VIEW (Only for Admins / Team Leaders) */}
      {!isEmployee && activeTab === 'employees' && (
        <div className="card-clean p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-100 pb-3">
            <div>
              <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-brand-500" /> Employee Directory & Profiles
              </h3>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                {visibleUsers.length} Total Staff Member(s) in Directory
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search employee name, ID, role..."
                value={employeeSearchQuery}
                onChange={(e) => setEmployeeSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:outline-none focus:bg-white focus:border-brand-500"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-100 border-b border-zinc-200 text-zinc-500 font-bold uppercase tracking-wider">
                <tr>
                  <th className="p-3">Employee ID & Name</th>
                  <th className="p-3">Role & Title</th>
                  <th className="p-3">Assigned Team</th>
                  <th className="p-3">Joining Date</th>
                  <th className="p-3">Contact</th>
                  {isAdminOrHR && <th className="p-3">Documents</th>}
                  {isAdminOrHR && <th className="p-3">Monthly Salary</th>}
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {visibleUsers
                  .filter(u => {
                    const q = employeeSearchQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      u.name.toLowerCase().includes(q) ||
                      u.email.toLowerCase().includes(q) ||
                      u.title.toLowerCase().includes(q) ||
                      u.role.toLowerCase().includes(q) ||
                      (u.employeeId && u.employeeId.toLowerCase().includes(q))
                    );
                  })
                  .map((u) => {
                  const userTeam = teams.find(t => t.id === u.teamId);
                  const pendingDocs = (u.documents || []).filter(d => d.status === 'PENDING').length;
                  const verifiedDocs = (u.documents || []).filter(d => d.status === 'VERIFIED').length;
                  const totalSalary = u.salary ? (u.salary.basic + u.salary.hra + u.salary.specialAllowance) : 0;

                  return (
                    <tr key={u.id} className="hover:bg-zinc-50/80 cursor-pointer transition-colors" onClick={() => setSelectedUser(u)}>
                      <td className="p-3">
                        <div className="flex items-center space-x-3">
                          <img src={u.avatar} alt={u.name} className="w-9 h-9 rounded-full object-cover" />
                          <div>
                            <div className="flex items-center space-x-1.5">
                              <p className="font-bold text-zinc-900">{u.name}</p>
                              {u.employeeId && (
                                <span className="text-[10px] font-mono px-1.5 py-0.2 bg-zinc-200 text-zinc-800 rounded font-bold">
                                  {u.employeeId}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-zinc-400">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-800 text-white block w-fit mb-0.5">
                          {u.role.replace('_', ' ')}
                        </span>
                        <span className="text-[11px] text-zinc-600">{u.title}</span>
                      </td>
                      <td className="p-3">
                        {userTeam ? (
                          <span className="px-2 py-0.5 bg-brand-50 text-brand-700 border border-brand-200 rounded font-semibold text-[10px]">
                            {userTeam.name}
                          </span>
                        ) : (
                          <span className="text-zinc-400 italic text-[11px]">Unassigned</span>
                        )}
                      </td>
                      <td className="p-3 font-semibold text-zinc-700">{formatDate(u.joiningDate)}</td>
                      <td className="p-3 font-mono text-zinc-600">{u.phone}</td>
                      {isAdminOrHR && (
                        <td className="p-3">
                          {pendingDocs > 0 ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 flex items-center gap-1 w-fit">
                              <Clock className="w-3 h-3" /> {pendingDocs} Pending
                            </span>
                          ) : (u.documents && u.documents.length > 0) ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1 w-fit">
                              <CheckCircle2 className="w-3 h-3" /> {verifiedDocs} Verified
                            </span>
                          ) : (
                            <span className="text-zinc-400 text-[10px] italic">0 Docs</span>
                          )}
                        </td>
                      )}
                      {isAdminOrHR && (
                        <td className="p-3 font-mono font-bold text-zinc-800">
                          {formatCurrency(totalSalary, systemSettings)}
                        </td>
                      )}
                      <td className="p-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end space-x-1.5">
                          <button
                            onClick={() => setSelectedUser(u)}
                            className="px-3 py-1 bg-brand-50 text-brand-700 hover:bg-brand-100 rounded-lg text-xs font-bold transition-colors cursor-pointer border border-brand-200/50"
                          >
                            View Profile
                          </button>
                          {isSuperAdmin && u.id !== currentUser.id && (
                            <button
                              onClick={() => {
                                if (window.confirm(`Are you sure you want to permanently delete employee "${u.name}"?`)) {
                                  deleteUser(u.id);
                                }
                              }}
                              className="p-1.5 text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Employee"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Request Additional Team Member Modal (For TL) */}
      {showRequestMemberModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-base font-black text-zinc-900">Request Additional Team Member</h3>
                <p className="text-xs text-zinc-500">Submit an allocation request to HR & Super Admin.</p>
              </div>
              <button
                onClick={() => setShowRequestMemberModal(false)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {requestError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs">
                {requestError}
              </div>
            )}

            <form onSubmit={handleSendMemberRequest} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Target Team *</label>
                <select
                  value={requestForTeamId}
                  onChange={(e) => setRequestForTeamId(e.target.value)}
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 bg-white"
                >
                  {(isTeamLeader ? teams.filter(t => t.leaderId === currentUser.id) : teams).map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Select Employee *</label>
                <select
                  value={requestCandidateUserId}
                  onChange={(e) => setRequestCandidateUserId(e.target.value)}
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 bg-white"
                >
                  {users.map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name} {u.employeeId ? `(${u.employeeId})` : ''} - {u.role.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">From Date (&gt;= Today) *</label>
                  <input
                    type="date"
                    required
                    min={getTodayIsoInTimezone(systemSettings?.timezone)}
                    value={requestFromDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRequestFromDate(val);
                      if (val && requestToDate && requestToDate < val) setRequestToDate(val);
                    }}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">To Date *</label>
                  <input
                    type="date"
                    required
                    min={requestFromDate || getTodayIsoInTimezone(systemSettings?.timezone)}
                    value={requestToDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setRequestToDate(requestFromDate && val && val < requestFromDate ? requestFromDate : val);
                    }}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Reason & Project Context *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Explain why this team member is needed for your project timeline..."
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="pt-3 border-t border-zinc-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowRequestMemberModal(false)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs shadow-glow-orange cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Request to HR</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Selected Employee Detailed Profile & Verification Drawer */}
      {activeUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-end animate-in fade-in">
          <div className="bg-white w-full max-w-xl h-full p-6 shadow-2xl overflow-y-auto space-y-6 animate-in slide-in-from-right duration-200">
            
            {/* Drawer Header */}
            <div className="border-b border-zinc-100 pb-4 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <img src={activeUser.avatar} alt={activeUser.name} className="w-12 h-12 rounded-full object-cover ring-2 ring-brand-500/20" />
                <div>
                  <h3 className="font-extrabold text-lg text-zinc-900 flex items-center gap-2">
                    {activeUser.name}
                    {activeUser.employeeId && (
                      <span className="text-xs font-mono px-2 py-0.5 bg-brand-50 text-brand-700 rounded-md font-bold">
                        {activeUser.employeeId}
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-zinc-500">{activeUser.title} • <span className="font-bold text-zinc-700">{activeUser.role.replace('_', ' ')}</span></p>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                {isAdminOrHR && (
                  <button
                    onClick={() => setShowUserModal(true)}
                    className="p-2 text-brand-600 hover:bg-brand-50 rounded-xl cursor-pointer transition-colors"
                    title="Edit Full Profile"
                  >
                    <Edit className="w-5 h-5" />
                  </button>
                )}
                {isSuperAdmin && activeUser.id !== currentUser.id && (
                  <button
                    onClick={() => {
                      if (window.confirm(`Are you sure you want to permanently delete employee "${activeUser.name}"?`)) {
                        deleteUser(activeUser.id);
                        setSelectedUser(null);
                      }
                    }}
                    className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl cursor-pointer transition-colors"
                    title="Delete Employee"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                )}
                <button
                  onClick={() => setSelectedUser(null)}
                  className="p-2 text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100 rounded-xl cursor-pointer transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Personal Details */}
            <div className="space-y-3 text-xs">
              <h4 className="font-bold text-zinc-900 border-b border-zinc-100 pb-1.5">Personal & Contact Info</h4>
              <div className="grid grid-cols-2 gap-3 text-zinc-600 bg-zinc-50 p-3.5 rounded-xl border border-zinc-200">
                <div>
                  <span className="text-zinc-400 block text-[10px] font-bold uppercase">Employee ID</span>
                  <strong className="text-brand-700 text-xs font-mono">{activeUser.employeeId || 'N/A'}</strong>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[10px] font-bold uppercase">Email Address</span>
                  <strong className="text-zinc-800 text-xs break-all">{activeUser.email}</strong>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[10px] font-bold uppercase">Phone Number</span>
                  <strong className="text-zinc-800 text-xs font-mono">{activeUser.phone}</strong>
                </div>
                <div>
                  <span className="text-zinc-400 block text-[10px] font-bold uppercase">Joining Date</span>
                  <span className="font-bold text-zinc-900">{formatDate(activeUser.joiningDate)}</span>
                </div>
                <div className="col-span-2 pt-1 border-t border-zinc-200">
                  <span className="text-zinc-400 block text-[10px] font-bold uppercase">Residential Address</span>
                  <span className="text-zinc-800">{activeUser.address}</span>
                </div>
              </div>
            </div>

            {/* Documents & Compliance Management (Super Admin + User viewing own docs until confirmed) */}
            {(isAdminOrHR || activeUser.id === currentUser?.id) && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
                  <div>
                    <h4 className="font-bold text-zinc-900 flex items-center gap-1.5">
                      <FileCheck className="w-4 h-4 text-brand-500" /> Verification Documents & Compliance
                    </h4>
                    <p className="text-[11px] text-zinc-500">
                      {isSuperAdmin
                        ? 'Add, edit, confirm (verify), or remove employee documentation'
                        : 'Add or update your documents until confirmed by Super Admin (read-only once confirmed)'}
                    </p>
                  </div>
                  {(isSuperAdmin || activeUser.id === currentUser?.id) && (
                    <button
                      onClick={openAddDocModal}
                      className="px-3 py-1.5 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1 shadow-glow-orange transition-all"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Document</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {(!activeUser.documents || activeUser.documents.length === 0) ? (
                    <div className="p-4 bg-zinc-50 border border-dashed border-zinc-300 rounded-xl text-center space-y-2">
                      <FileText className="w-8 h-8 text-zinc-300 mx-auto" />
                      <p className="text-zinc-500 text-xs font-medium">No verification documents uploaded yet.</p>
                    </div>
                  ) : (
                    activeUser.documents.map((doc) => {
                      const isConfirmed = doc.status === 'VERIFIED';
                      const canModifyDoc = isSuperAdmin || (activeUser.id === currentUser?.id && !isConfirmed);
                      return (
                      <div key={doc.id} className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2.5 hover:border-zinc-300 transition-colors">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <FileText className="w-4 h-4 text-brand-600" />
                              <p className="font-bold text-zinc-900 text-xs">{doc.name}</p>
                            </div>
                            <p className="text-[10px] text-zinc-500">
                              Type: <span className="font-semibold text-zinc-700">{doc.type.replace('_', ' ')}</span> • Uploaded: {formatDate(doc.uploadDate)}
                            </p>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              doc.status === 'VERIFIED' ? 'bg-emerald-100 text-emerald-800' :
                              doc.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {isConfirmed ? 'CONFIRMED' : doc.status}
                            </span>
                            
                            <div className="flex items-center space-x-1 pt-1">
                              <button
                                type="button"
                                onClick={() => setViewingDoc(doc)}
                                className="px-2 py-0.5 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 rounded text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                <span>View</span>
                              </button>
                              {canModifyDoc && (
                                <>
                                  <button
                                    onClick={() => openEditDocModal(doc)}
                                    className="p-1 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200 rounded cursor-pointer"
                                    title="Edit Document"
                                  >
                                    <Edit className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteDocument(doc.id, doc.name)}
                                    className="p-1 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                    title="Delete Document"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Salary Structure & Increment History */}
            {isAdminOrHR && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center justify-between border-b border-zinc-100 pb-1.5">
                  <h4 className="font-bold text-zinc-900 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-brand-500" /> Salary Structure & Increment History
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      const currentGross = (activeUser.salary?.basic || 0) + (activeUser.salary?.hra || 0) + (activeUser.salary?.specialAllowance || 0);
                      setIncPercent(currentGross > 0 ? 15 : 0);
                      setIncNewSalary(currentGross > 0 ? Math.round(currentGross * 1.15) : 9000);
                      setIncNotes('Annual performance review increment');
                      setShowIncrementModal(true);
                    }}
                    className="px-2.5 py-1 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-lg text-[10px] cursor-pointer"
                  >
                    + Log Increment
                  </button>
                </div>

                <div className="p-3.5 bg-zinc-100 text-zinc-900 border border-zinc-200 rounded-xl space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Basic Salary:</span>
                    <span className="font-mono font-bold text-zinc-900">{formatCurrency(activeUser.salary?.basic || 0, systemSettings)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">HRA Allowance:</span>
                    <span className="font-mono font-bold text-zinc-900">{formatCurrency(activeUser.salary?.hra || 0, systemSettings)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-600">Special Allowance:</span>
                    <span className="font-mono font-bold text-zinc-900">{formatCurrency(activeUser.salary?.specialAllowance || 0, systemSettings)}</span>
                  </div>
                  <div className="pt-2 border-t border-zinc-200 flex justify-between text-brand-600 font-extrabold">
                    <span>Gross Monthly Total:</span>
                    <span className="font-mono">{formatCurrency((activeUser.salary?.basic || 0) + (activeUser.salary?.hra || 0) + (activeUser.salary?.specialAllowance || 0), systemSettings)}</span>
                  </div>
                </div>

                {activeUser.salary?.increments && activeUser.salary.increments.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[10px] font-bold uppercase text-zinc-400">Increment History</p>
                    {activeUser.salary.increments.map((inc) => (
                      <div key={inc.id} className="p-2.5 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between text-[11px]">
                        <div>
                          <p className="font-bold text-zinc-900">
                            {formatCurrency(inc.oldSalary, systemSettings)} ➔ {formatCurrency(inc.newSalary, systemSettings)} (+{inc.percentage}%)
                          </p>
                          <p className="text-[10px] text-zinc-500">{formatDate(inc.date)} • {inc.notes}</p>
                        </div>
                        {isSuperAdmin && (
                          <button
                            onClick={() => {
                              if (window.confirm('Delete this increment history record?')) {
                                deleteSalaryIncrement(activeUser.id, inc.id);
                              }
                            }}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                            title="Delete Increment Record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

          </div>
        </div>
      )}

      {/* User Form Modal */}
      {showUserModal && (
        <UserFormModal
          user={selectedUser}
          onClose={() => {
            setShowUserModal(false);
            setSelectedUser(null);
          }}
          onSave={() => {
            setShowUserModal(false);
            setSelectedUser(null);
          }}
        />
      )}

      {/* Employee / Self Profile & Documents Edit Dialog */}
      {showMyEditProfileModal && (
        <UserProfileModal
          isOpen={showMyEditProfileModal}
          onClose={() => setShowMyEditProfileModal(false)}
          initialTab="edit"
        />
      )}

      {/* Log Salary Increment Modal */}
      {showIncrementModal && activeUser && (() => {
        const currentGross = (activeUser.salary?.basic || 0) + (activeUser.salary?.hra || 0) + (activeUser.salary?.specialAllowance || 0);
        const previewBasic = Math.round((Number(incNewSalary) || 0) * 0.6);
        const previewHra = Math.round((Number(incNewSalary) || 0) * 0.25);
        const previewSpecial = (Number(incNewSalary) || 0) - previewBasic - previewHra;

        return (
          <div className="fixed inset-0 z-[60] bg-zinc-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white border border-zinc-200 rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
              <div className="p-5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-zinc-900 flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-brand-500" />
                    <span>Log Salary Increment</span>
                  </h3>
                  <p className="text-[11px] text-zinc-500 mt-0.5">
                    {activeUser.name} ({activeUser.title || activeUser.role.replace('_', ' ')})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIncrementModal(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-200/60 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAddIncrement} className="p-5 space-y-4 text-xs">
                <div className="p-3 bg-zinc-100 border border-zinc-200 rounded-xl flex items-center justify-between">
                  <span className="font-bold text-zinc-600">Current Monthly Gross:</span>
                  <span className="font-mono font-extrabold text-zinc-900">
                    {formatCurrency(currentGross, systemSettings)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-zinc-700 block">Increment (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={incPercent}
                      onChange={(e) => {
                        const pct = Number(e.target.value);
                        setIncPercent(pct);
                        if (currentGross > 0 && Number.isFinite(pct)) {
                          setIncNewSalary(Math.round(currentGross * (1 + pct / 100)));
                        }
                      }}
                      className="w-full px-3 py-2 border border-zinc-200 rounded-xl font-mono focus:border-brand-500 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-zinc-700 block">New Monthly Gross *</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={incNewSalary}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setIncNewSalary(val);
                        if (currentGross > 0 && Number.isFinite(val)) {
                          setIncPercent(Number((((val - currentGross) / currentGross) * 100).toFixed(2)));
                        }
                      }}
                      className="w-full px-3 py-2 border border-zinc-200 rounded-xl font-mono font-bold focus:border-brand-500 outline-none"
                    />
                  </div>
                </div>

                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1 text-[11px]">
                  <p className="font-bold text-zinc-500 uppercase text-[10px]">Revised Structure Preview</p>
                  <div className="flex justify-between text-zinc-700">
                    <span>Basic (60%):</span>
                    <span className="font-mono font-bold">{formatCurrency(previewBasic, systemSettings)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-700">
                    <span>HRA (25%):</span>
                    <span className="font-mono font-bold">{formatCurrency(previewHra, systemSettings)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-700">
                    <span>Special Allowance (15%):</span>
                    <span className="font-mono font-bold">{formatCurrency(previewSpecial, systemSettings)}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-zinc-700 block">Increment Notes / Appraisal Reason</label>
                  <textarea
                    rows={2}
                    required
                    value={incNotes}
                    onChange={(e) => setIncNotes(e.target.value)}
                    placeholder="e.g., Annual performance review increment"
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500 outline-none resize-none"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-zinc-100">
                  <button
                    type="button"
                    onClick={() => setShowIncrementModal(false)}
                    className="px-4 py-2 border border-zinc-200 rounded-xl font-bold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-bold shadow-glow-orange cursor-pointer"
                  >
                    Add Log Increment
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Document Preview Modal */}
      {viewingDoc && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-[60] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-zinc-950 text-white w-full max-w-xl rounded-2xl p-5 border border-zinc-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm font-black flex items-center gap-2">
                  <FileText className="w-4 h-4 text-brand-400" />
                  <span>{viewingDoc.name}</span>
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  {viewingDoc.type.replace('_', ' ')} • Uploaded {formatDate(viewingDoc.uploadDate)} • Status: {viewingDoc.status === 'VERIFIED' ? 'CONFIRMED' : viewingDoc.status}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {viewingDoc.url && viewingDoc.url !== '#uploaded-document' && (
                  <a
                    href={viewingDoc.url}
                    download={viewingDoc.url.startsWith('data:') ? viewingDoc.name : undefined}
                    target={viewingDoc.url.startsWith('http') ? '_blank' : undefined}
                    rel="noreferrer"
                    className="px-3 py-1.5 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1"
                  >
                    {viewingDoc.url.startsWith('data:') ? <Download className="w-3.5 h-3.5" /> : <ExternalLink className="w-3.5 h-3.5" />}
                    <span>{viewingDoc.url.startsWith('data:') ? 'Download' : 'Open Link'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setViewingDoc(null)}
                  className="p-1.5 text-zinc-400 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {viewingDoc.notes && (
              <p className="text-xs text-zinc-300 bg-zinc-900 p-3 rounded-xl border border-zinc-800">
                <strong className="text-zinc-400">Notes:</strong> {viewingDoc.notes}
              </p>
            )}

            {viewingDoc.url && (viewingDoc.url.startsWith('data:image/') || /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(viewingDoc.url)) && (
              <div className="bg-zinc-900 p-2 rounded-xl border border-zinc-800 flex justify-center">
                <img src={viewingDoc.url} alt={viewingDoc.name} className="max-h-72 rounded object-contain" />
              </div>
            )}

            {viewingDoc.url && (viewingDoc.url.startsWith('data:application/pdf') || /\.pdf(\?.*)?$/i.test(viewingDoc.url)) && (
              <iframe
                src={viewingDoc.url}
                title={viewingDoc.name}
                className="w-full h-80 rounded-xl border border-zinc-800 bg-white"
              />
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Document Modal */}
      {showDocModal && activeUser && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[60] flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-base font-black text-zinc-900 flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-brand-500" />
                <span>{editingDoc ? `Edit Document: ${editingDoc.name}` : `Add Document for ${activeUser.name}`}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowDocModal(false)}
                className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDocument} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Document Name *</label>
                <input
                  type="text"
                  required
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="e.g., Aadhaar Card / PAN / Degree"
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Category</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 bg-white"
                  >
                    <option value="ID_PROOF">ID Proof</option>
                    <option value="ADDRESS_PROOF">Address Proof</option>
                    <option value="TAX_FORM">PAN / Tax Form</option>
                    <option value="OFFER_LETTER">Offer Letter</option>
                    <option value="EXPERIENCE_LETTER">Experience Certificate</option>
                    <option value="OTHER">Other Document</option>
                  </select>
                </div>

                {isSuperAdmin && (
                  <div>
                    <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Verification Status</label>
                    <select
                      value={docStatus}
                      onChange={(e) => setDocStatus(e.target.value as DocumentStatus)}
                      className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 bg-white font-bold"
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="VERIFIED">CONFIRMED (VERIFIED)</option>
                      <option value="REJECTED">REJECTED</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Attach File (Optional)</label>
                <input
                  type="file"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (!docName.trim()) setDocName(file.name.replace(/\.[^.]+$/, ''));
                    const reader = new FileReader();
                    reader.onload = () => {
                      if (typeof reader.result === 'string') setDocUrl(reader.result);
                    };
                    reader.readAsDataURL(file);
                  }}
                  className="text-xs text-zinc-600 w-full file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-brand-50 file:text-brand-700 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Document URL / Reference</label>
                <input
                  type="text"
                  value={docUrl.startsWith('data:') ? '(Attached File Ready)' : docUrl}
                  onChange={(e) => setDocUrl(e.target.value)}
                  placeholder="https://... or attach file above"
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Notes</label>
                <input
                  type="text"
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Verification notes or remarks..."
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="pt-3 border-t border-zinc-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowDocModal(false)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs shadow-glow-orange cursor-pointer"
                >
                  {editingDoc ? 'Update Document' : 'Save Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Team Add / Edit Modal */}
      {showTeamModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="text-base font-black text-zinc-900">
                {editingTeamId ? 'Edit Team Details' : 'Create New Team'}
              </h3>
              <button onClick={() => setShowTeamModal(false)} className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTeam} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Team Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Core Engineering"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Team Code</label>
                  <input
                    type="text"
                    placeholder="e.g. ENG"
                    value={teamCode}
                    onChange={(e) => setTeamCode(e.target.value.toUpperCase())}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 uppercase font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Team Leader *</label>
                  <select
                    value={teamLeaderId}
                    onChange={(e) => setTeamLeaderId(e.target.value)}
                    className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500 bg-white"
                  >
                    {users.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.name} {u.employeeId ? `(${u.employeeId})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">Description</label>
                <textarea
                  rows={3}
                  placeholder="Describe team domain and core responsibilities..."
                  value={teamDesc}
                  onChange={(e) => setTeamDesc(e.target.value)}
                  className="w-full p-2.5 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="pt-3 border-t border-zinc-100 flex items-center justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowTeamModal(false)}
                  className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs shadow-glow-orange cursor-pointer"
                >
                  {editingTeamId ? 'Save Changes' : 'Create Team'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Member Direct Modal */}
      {showAddMemberModal && activeTeamForAddMember && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-base font-black text-zinc-900">Add Members to {activeTeamForAddMember.name}</h3>
                <p className="text-xs text-zinc-500">Select employees to attach to this team.</p>
              </div>
              <button onClick={() => setShowAddMemberModal(false)} className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Search by name, email, or employee ID..."
                  value={memberSearchQuery}
                  onChange={(e) => setMemberSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="max-h-60 overflow-y-auto space-y-1.5">
                {filteredUsersForTeam.map(u => {
                  const isSelected = selectedMemberIdsToAdd.includes(u.id);
                  return (
                    <div
                      key={u.id}
                      onClick={() => {
                        setSelectedMemberIdsToAdd(prev => 
                          isSelected ? prev.filter(id => id !== u.id) : [...prev, u.id]
                        );
                      }}
                      className={`p-2.5 rounded-xl border flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected ? 'bg-brand-50 border-brand-500' : 'bg-zinc-50 border-zinc-200 hover:bg-zinc-100'
                      }`}
                    >
                      <div className="flex items-center space-x-2.5">
                        <img src={u.avatar} alt={u.name} className="w-7 h-7 rounded-full object-cover" />
                        <div>
                          <p className="font-bold text-zinc-900">{u.name} {u.employeeId ? `(${u.employeeId})` : ''}</p>
                          <p className="text-[10px] text-zinc-500">{u.role.replace('_', ' ')} • {u.title}</p>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => {}}
                        className="rounded text-brand-500 focus:ring-brand-500 w-4 h-4"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-100 flex items-center justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowAddMemberModal(false)}
                className="px-4 py-2 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-bold rounded-xl text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveTeamMembers}
                disabled={selectedMemberIdsToAdd.length === 0}
                className="px-5 py-2 bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold rounded-xl text-xs shadow-glow-orange cursor-pointer"
              >
                Add {selectedMemberIdsToAdd.length} Member(s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Team Leader Modal */}
      {showChangeLeaderModal && activeTeamForLeader && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-md rounded-2xl p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <div>
                <h3 className="text-base font-black text-zinc-900">Change Leader for {activeTeamForLeader.name}</h3>
                <p className="text-xs text-zinc-500">Assign a new designated Team Leader.</p>
              </div>
              <button onClick={() => setShowChangeLeaderModal(false)} className="p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-3" />
                <input
                  type="text"
                  placeholder="Search candidate by name or ID..."
                  value={leaderSearchQuery}
                  onChange={(e) => setLeaderSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="max-h-60 overflow-y-auto space-y-1.5">
                {filteredLeaderCandidates.map(u => (
                  <div
                    key={u.id}
                    onClick={() => handleSelectLeader(u.id)}
                    className="p-2.5 rounded-xl border border-zinc-200 bg-zinc-50 hover:bg-brand-50 hover:border-brand-300 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div className="flex items-center space-x-2.5">
                      <img src={u.avatar} alt={u.name} className="w-7 h-7 rounded-full object-cover" />
                      <div>
                        <p className="font-bold text-zinc-900">{u.name} {u.employeeId ? `(${u.employeeId})` : ''}</p>
                        <p className="text-[10px] text-zinc-500">{u.role.replace('_', ' ')} • {u.title}</p>
                      </div>
                    </div>
                    <span className="text-[11px] text-brand-600 font-bold">Assign →</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Team Details, Members & Projects Full Inspection Modal */}
      {inspectingTeam && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden animate-in zoom-in-95 max-h-[85vh] flex flex-col">
            {/* Modal Header */}
            <div className="p-5 border-b border-zinc-100 bg-zinc-50 flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold text-brand-600 bg-brand-50 px-2 py-0.5 rounded-md border border-brand-200 uppercase tracking-wider">
                    {inspectingTeam.code}
                  </span>
                  <span className="text-xs text-zinc-500 font-bold bg-zinc-100 px-2 py-0.5 rounded-md">
                    {getTeamMemberUsers(inspectingTeam, users).length} Members
                  </span>
                </div>
                <h3 className="text-lg font-black text-zinc-900 mt-1">{inspectingTeam.name}</h3>
                <p className="text-xs text-zinc-600 mt-1">{inspectingTeam.description || 'No detailed description provided.'}</p>
              </div>
              <button
                onClick={() => setInspectingTeam(null)}
                className="p-1.5 text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 rounded-lg cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto text-xs">
              {/* 1. Team Leader Card */}
              {(() => {
                const leader = users.find(u => u.id === inspectingTeam.leaderId);
                return (
                  <div className="space-y-2">
                    <h4 className="font-extrabold text-xs text-zinc-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Crown className="w-4 h-4 text-amber-500" /> Designated Team Leader
                    </h4>
                    <div className="p-3.5 bg-amber-50/50 border border-amber-200 rounded-xl flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <img
                          src={leader?.avatar || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                          alt={leader?.name || 'Leader'}
                          className="w-10 h-10 rounded-full object-cover ring-2 ring-amber-400"
                        />
                        <div>
                          <p className="font-extrabold text-sm text-zinc-900">
                            {leader?.name || 'Unassigned'} {leader?.employeeId ? `(${leader.employeeId})` : ''}
                          </p>
                          <p className="text-[11px] text-zinc-500">{leader?.title || leader?.role}</p>
                          <div className="flex items-center gap-3 text-[10px] text-zinc-400 mt-0.5">
                            <span>📧 {leader?.email}</span>
                            {leader?.phone && <span>📞 {leader?.phone}</span>}
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-200 text-amber-900">
                        LEADER
                      </span>
                    </div>
                  </div>
                );
              })()}

              {/* 2. Team Members */}
              {(() => {
                const members = getTeamMemberUsers(inspectingTeam, users);
                return (
                  <div className="space-y-2">
                    <h4 className="font-extrabold text-xs text-zinc-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-brand-500" /> Team Members ({members.length} incl. Leader)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto">
                      {members.map(m => (
                        <div key={m.id} className="p-2.5 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <img src={m.avatar} alt={m.name} className="w-8 h-8 rounded-full object-cover" />
                            <div>
                              <p className="font-bold text-zinc-900">
                                {m.name} {m.employeeId ? `(${m.employeeId})` : ''}
                              </p>
                              <p className="text-[10px] text-zinc-500">{m.title || m.role.replace('_', ' ')}</p>
                            </div>
                          </div>
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                            m.status === 'ONLINE' ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-100 text-zinc-600'
                          }`}>
                            {m.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {/* 3. Assigned Projects (strictly assigned to this team, never individual projects) */}
              {(() => {
                const teamProjects = projects.filter(p => 
                  p.assignmentType !== 'INDIVIDUAL' && p.teamId === inspectingTeam.id
                );

                return (
                  <div className="space-y-2">
                    <h4 className="font-extrabold text-xs text-zinc-900 uppercase tracking-wider flex items-center gap-1.5">
                      <FolderKanban className="w-4 h-4 text-blue-500" /> Assigned Projects ({teamProjects.length})
                    </h4>
                    {teamProjects.length === 0 ? (
                      <p className="p-3 bg-zinc-50 rounded-xl text-center text-zinc-400 italic">No projects currently assigned to this team.</p>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto">
                        {teamProjects.map(p => (
                          <div key={p.id} className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl flex items-center justify-between">
                            <div>
                              <div className="flex items-center space-x-2">
                                <span className="font-bold text-zinc-900">📁 {p.name}</span>
                                {p.clientName && <span className="text-[10px] text-zinc-400">({p.clientName})</span>}
                              </div>
                              <p className="text-[10px] text-zinc-500 mt-0.5 line-clamp-1">{p.description || 'No description'}</p>
                              <p className="text-[10px] text-zinc-400 mt-0.5">
                                Deadline: <strong>{p.endDate || p.deadline ? formatDate(p.endDate || p.deadline!) : 'Open'}</strong>
                              </p>
                            </div>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              p.status === 'COMPLETED' ? 'bg-emerald-100 text-emerald-800' :
                              p.status === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-100 text-zinc-700'
                            }`}>
                              {p.status.replace('_', ' ')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="p-4 border-t border-zinc-100 bg-zinc-50/70 flex items-center justify-between">
              {isSuperAdmin ? (
                <button
                  onClick={() => {
                    if (window.confirm(`Are you sure you want to permanently delete team "${inspectingTeam.name}"?`)) {
                      deleteTeam(inspectingTeam.id);
                      setInspectingTeam(null);
                    }
                  }}
                  className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Team</span>
                </button>
              ) : (
                <div />
              )}
              <button
                onClick={() => setInspectingTeam(null)}
                className="px-4 py-2 bg-zinc-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

