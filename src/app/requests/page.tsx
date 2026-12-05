'use client';

import React, { useMemo, useState } from 'react';
import { useSystem } from '@/context/SystemContext';
import { SupportRequest, SupportRequestStatus } from '@/lib/types';
import { formatDateDDMMYYYY } from '@/lib/utils';
import { InfoTooltip } from '@/components/common/InfoTooltip';
import { PageTitleBar } from '@/components/common/PageTitleBar';
import {
  MessageSquarePlus,
  Send,
  ShieldCheck,
  UserCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Trash2,
  Plus,
  X,
  Inbox,
  Filter,
  AlertCircle,
  Reply,
  RotateCcw,
  Archive
} from 'lucide-react';

export default function RequestsPage() {
  const {
    currentUser,
    users,
    teams,
    myTeamMemberIds,
    supportRequests,
    addSupportRequest,
    replySupportRequest,
    updateSupportRequestStatus,
    deleteSupportRequest,
    restoreSupportRequest
  } = useSystem();

  const [showNewModal, setShowNewModal] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'ALL' | SupportRequestStatus>('ALL');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [viewArchiveMode, setViewArchiveMode] = useState<'ACTIVE' | 'ALL_INCLUDING_DELETED' | 'DELETED_ONLY'>('ACTIVE');
  const [searchTerm, setSearchTerm] = useState('');

  // Form states for new request
  const [category, setCategory] = useState<'PROJECT_ACCESS' | 'REQUIREMENT' | 'IT_SUPPORT' | 'GENERAL'>('PROJECT_ACCESS');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [targetType, setTargetType] = useState<'SUPER_ADMIN' | 'TEAM_LEADER'>('SUPER_ADMIN');
  const [targetUserId, setTargetUserId] = useState<string>('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Reply box state
  const [replyText, setReplyText] = useState('');
  const [replyError, setReplyError] = useState('');

  if (!currentUser) return null;

  const isSuperAdmin = currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'ADMIN_HR';
  const isTeamLead = currentUser.role === 'TEAM_LEADER';

  const myTeam = teams.find(t => t.id === currentUser.teamId);
  const myTeamLeader = myTeam ? users.find(u => u.id === myTeam.leaderId) : null;
  const teamLeaders = users.filter(u => u.role === 'TEAM_LEADER');
  const superAdmins = users.filter(u => u.role === 'SUPER_ADMIN' || u.role === 'ADMIN_HR');

  // Role-scoped requests visibility
  const visibleRequests = useMemo(() => {
    return supportRequests.filter((r) => {
      if (isSuperAdmin) {
        if (viewArchiveMode === 'ACTIVE') return !r.isSoftDeleted;
        if (viewArchiveMode === 'DELETED_ONLY') return Boolean(r.isSoftDeleted);
        return true; // ALL_INCLUDING_DELETED
      }
      if (r.isSoftDeleted) return false;
      if (isTeamLead) {
        return r.requesterId === currentUser.id || myTeamMemberIds.includes(r.requesterId);
      }
      return r.requesterId === currentUser.id;
    });
  }, [supportRequests, isSuperAdmin, viewArchiveMode, isTeamLead, currentUser.id, myTeamMemberIds]);

  const deletedRequestsCount = useMemo(
    () => supportRequests.filter(r => Boolean(r.isSoftDeleted)).length,
    [supportRequests]
  );

  const filteredRequests = useMemo(() => {
    return visibleRequests.filter((r) => {
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      if (filterCategory !== 'ALL' && r.category !== filterCategory) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hit =
          r.title.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          r.requesterName.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [visibleRequests, filterStatus, filterCategory, searchTerm]);

  const selectedRequest: SupportRequest | null = useMemo(() => {
    if (filteredRequests.length === 0) return null;
    return filteredRequests.find(r => r.id === selectedRequestId) || filteredRequests[0];
  }, [filteredRequests, selectedRequestId]);

  const openModalWithDefaults = () => {
    setFormErrors({});
    setCategory('PROJECT_ACCESS');
    setTargetType('SUPER_ADMIN');
    setTargetUserId(superAdmins[0]?.id || '');
    setSubject('');
    setDescription('');
    setShowNewModal(true);
  };

  const handleTargetTypeChange = (nextType: 'SUPER_ADMIN' | 'TEAM_LEADER') => {
    setTargetType(nextType);
    if (nextType === 'SUPER_ADMIN') {
      setTargetUserId(superAdmins[0]?.id || '');
    } else {
      setTargetUserId(myTeamLeader?.id || teamLeaders[0]?.id || '');
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!subject.trim()) errs.subject = 'Request subject is required.';
    if (!description.trim()) errs.description = 'Request details / requirements are required.';
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    const recipient = users.find(u => u.id === targetUserId);
    addSupportRequest({
      category,
      priority,
      targetType,
      targetUserId: recipient?.id,
      targetUserName: recipient?.name || (targetType === 'SUPER_ADMIN' ? 'Super Admin' : 'Team Leader'),
      title: subject.trim(),
      description: description.trim()
    });

    setShowNewModal(false);
    setSubject('');
    setDescription('');
    setFormErrors({});
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest) return;
    if (!replyText.trim()) {
      setReplyError('Please enter a message before sending.');
      return;
    }
    setReplyError('');
    replySupportRequest(selectedRequest.id, replyText.trim());
    setReplyText('');
  };

  const statusBadge = (status: SupportRequestStatus) => {
    switch (status) {
      case 'OPEN':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'IN_PROGRESS':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'RESOLVED':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'CLOSED':
        return 'bg-zinc-200 text-zinc-700 border-zinc-300';
    }
  };

  const categoryLabel = (cat: string) => {
    switch (cat) {
      case 'PROJECT_ACCESS':
        return 'Project Access';
      case 'REQUIREMENT':
        return 'Specific Requirement';
      case 'IT_SUPPORT':
        return 'IT / System Access';
      default:
        return 'General Request';
    }
  };

  const canManageStatus =
    isSuperAdmin ||
    (selectedRequest &&
      isTeamLead &&
      myTeamMemberIds.includes(selectedRequest.requesterId));

  const canDeleteSelected =
    selectedRequest &&
    !selectedRequest.isSoftDeleted &&
    (isSuperAdmin || (isTeamLead && myTeamMemberIds.includes(selectedRequest.requesterId)));

  return (
    <div className="space-y-6 bg-white text-zinc-950">
      {/* Header with Right-Side Check In/Out & <=3 action button inside */}
      <PageTitleBar
        title={
          <h1 className="text-2xl sm:text-3xl font-black text-brand-500 tracking-tight flex items-center gap-2.5">
            <MessageSquarePlus className="w-6 h-6 text-brand-500" />
            <span>Requests &amp; Support Center</span>
          </h1>
        }
        subtitle={
          isSuperAdmin
            ? 'Full organization visibility: review project access requests, team requirements, update statuses, and reply directly.'
            : isTeamLead
            ? 'Send requests to Super Admin or respond to project access & requirement requests from your team.'
            : 'Send specific requirements, project access requests, or approvals directly to your Team Leader or Super Admin.'
        }
        actionButtonCount={1}
        actions={
          <button
            onClick={openModalWithDefaults}
            className="px-4 py-2 bg-zinc-950 hover:bg-brand-500 text-white hover:text-zinc-950 border border-zinc-700 hover:border-brand-500 rounded-xl text-xs font-bold shadow-sm cursor-pointer flex items-center gap-2 transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Request</span>
          </button>
        }
      />

      {/* Colored Status Banner */}
      {visibleRequests.filter(r => r.status === 'OPEN' && !r.isSoftDeleted).length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 border-l-4 border-l-amber-500 text-xs text-amber-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <span>
            <strong>Open Requests:</strong> {visibleRequests.filter(r => r.status === 'OPEN' && !r.isSoftDeleted).length} open request(s) awaiting response or resolution.
          </span>
        </div>
      )}

      {/* Filters Toolbar */}
      <div className="card-clean p-3.5 flex flex-wrap items-center gap-3 bg-zinc-50/70">
        <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-700">
          <Filter className="w-3.5 h-3.5 text-brand-500" />
          <span>Filter:</span>
          <InfoTooltip
            title="Requests Center"
            align="left"
            content="Submit project access, tool, or general requests to your Team Leader or Super Admin. Deleted items remain retained for Super Admin audit."
          />
        </div>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value as 'ALL' | SupportRequestStatus)}
          className="px-3 py-1.5 bg-white border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 focus:outline-none focus:border-brand-500"
        >
          <option value="ALL">All Statuses ({visibleRequests.length})</option>
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
        </select>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="px-3 py-1.5 bg-white border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-800 focus:outline-none focus:border-brand-500"
        >
          <option value="ALL">All Categories</option>
          <option value="PROJECT_ACCESS">Project Access</option>
          <option value="REQUIREMENT">Specific Requirement</option>
          <option value="IT_SUPPORT">IT / System Access</option>
          <option value="GENERAL">General Request</option>
        </select>

        {isSuperAdmin && (
          <select
            value={viewArchiveMode}
            onChange={(e) => setViewArchiveMode(e.target.value as any)}
            className="px-3 py-1.5 bg-white border border-zinc-200 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
            title="Super Admin Record Retention Filter"
          >
            <option value="ACTIVE">Active Requests</option>
            <option value="ALL_INCLUDING_DELETED">All Records ({supportRequests.length})</option>
            <option value="DELETED_ONLY">Deleted / Archived ({deletedRequestsCount})</option>
          </select>
        )}

        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search subject, details, or employee..."
          className="flex-1 min-w-[200px] px-3 py-1.5 bg-white border border-zinc-200 rounded-xl text-xs focus:outline-none focus:border-brand-500"
        />
      </div>

      {/* Main Split View: List + Conversation Thread */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Request List */}
        <div className="lg:col-span-5 space-y-2.5 max-h-[68vh] overflow-y-auto pr-1">
          {filteredRequests.length === 0 ? (
            <div className="card-clean p-10 text-center space-y-2">
              <Inbox className="w-8 h-8 text-zinc-300 mx-auto" />
              <p className="text-sm font-bold text-zinc-700">No requests found</p>
              <p className="text-xs text-zinc-400">Click &quot;+ New Request&quot; to send a request to your Team Leader or Super Admin.</p>
            </div>
          ) : (
            filteredRequests.map((req) => {
              const isSelected = selectedRequest?.id === req.id;
              return (
                <div
                  key={req.id}
                  onClick={() => setSelectedRequestId(req.id)}
                  className={`p-4 rounded-2xl border cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-orange-50/60 border-brand-500 shadow-sm'
                      : 'bg-white border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-zinc-950 text-white text-[10px] font-bold">
                        {categoryLabel(req.category)}
                      </span>
                      {req.isSoftDeleted && (
                        <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[10px] font-bold">
                          Archived
                        </span>
                      )}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${statusBadge(req.status)}`}>
                      {req.status.replace('_', ' ')}
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-zinc-950 mt-2 line-clamp-1">{req.title}</h3>
                  <p className="text-xs text-zinc-500 mt-0.5 line-clamp-2">{req.description}</p>

                  <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-zinc-100 text-[11px] text-zinc-500">
                    <span>
                      From <strong className="text-zinc-800">
                        {req.requesterName}
                        {(() => {
                          const ru = users.find(u => u.id === req.requesterId);
                          return ru?.employeeId ? ` (${ru.employeeId})` : '';
                        })()}
                      </strong> ➔{' '}
                      <strong className="text-brand-700">
                        {req.targetUserName || (req.targetType === 'SUPER_ADMIN' ? 'Super Admin' : 'Team Leader')}
                        {(() => {
                          const tu = users.find(u => u.id === req.targetUserId);
                          return tu?.employeeId ? ` (${tu.employeeId})` : '';
                        })()}
                      </strong>
                    </span>
                    <span className="font-mono">{formatDateDDMMYYYY(req.createdAt.split('T')[0])}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right: Request Details & Reply Thread */}
        <div className="lg:col-span-7">
          {!selectedRequest ? (
            <div className="card-clean p-12 text-center text-zinc-400 text-xs">
              Select a request from the list to view full details and replies.
            </div>
          ) : (
            <div className="card-clean overflow-hidden flex flex-col">
              {/* Top Detail Header */}
              <div className="p-5 border-b border-zinc-100 bg-zinc-50/70 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-zinc-950 text-white text-[10px] font-bold">
                        {categoryLabel(selectedRequest.category)}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${statusBadge(selectedRequest.status)}`}>
                        {selectedRequest.status.replace('_', ' ')}
                      </span>
                      <span className="text-[11px] text-zinc-500 font-mono">
                        {formatDateDDMMYYYY(selectedRequest.createdAt.split('T')[0])}
                      </span>
                    </div>
                    <h2 className="text-lg font-black text-zinc-950 mt-2">{selectedRequest.title}</h2>
                  </div>

                  <div className="flex items-center gap-2">
                    {canManageStatus && (
                      <select
                        value={selectedRequest.status}
                        onChange={(e) => updateSupportRequestStatus(selectedRequest.id, e.target.value as SupportRequestStatus)}
                        className="px-3 py-1.5 bg-white border border-zinc-300 rounded-xl text-xs font-bold text-zinc-800 focus:outline-none focus:border-brand-500"
                        title="Update Request Status"
                      >
                        <option value="OPEN">Status: Open</option>
                        <option value="IN_PROGRESS">Status: In Progress</option>
                        <option value="RESOLVED">Status: Resolved</option>
                        <option value="CLOSED">Status: Closed</option>
                      </select>
                    )}
                    {canDeleteSelected && (
                      <button
                        onClick={() => {
                          if (confirm(`Are you sure you want to delete request "${selectedRequest.title}"? (Retained in Super Admin archive)`)) {
                            deleteSupportRequest(selectedRequest.id);
                            setSelectedRequestId(null);
                          }
                        }}
                        className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                        title="Delete Request"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    {isSuperAdmin && selectedRequest.isSoftDeleted && (
                      <button
                        onClick={() => restoreSupportRequest(selectedRequest.id)}
                        className="px-3 py-1.5 bg-zinc-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1"
                        title="Restore Request"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedRequest.isSoftDeleted && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-[11px] text-rose-800 font-semibold flex items-center gap-2">
                    <Archive className="w-4 h-4 text-rose-600 flex-shrink-0" />
                    <span>
                      Archived by {selectedRequest.softDeletedBy || 'Manager'} on {selectedRequest.softDeletedAt || '-'}. Retained for Super Admin visibility.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-600 pt-1">
                  <span className="flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-brand-500" />
                    Requester: <strong className="text-zinc-900">{selectedRequest.requesterName}</strong> ({selectedRequest.requesterRole.replace('_', ' ')})
                  </span>
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Directed To: <strong className="text-zinc-900">{selectedRequest.targetUserName || selectedRequest.targetType.replace('_', ' ')}</strong>
                  </span>
                </div>

                <div className="p-3.5 bg-white rounded-xl border border-zinc-200 text-xs text-zinc-800 whitespace-pre-wrap leading-relaxed">
                  {selectedRequest.description}
                </div>
              </div>

              {/* Conversation Thread */}
              <div className="p-5 space-y-3 max-h-[34vh] overflow-y-auto bg-white">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Reply className="w-3.5 h-3.5 text-brand-500" />
                  Responses &amp; Updates ({selectedRequest.replies?.length || 0})
                </p>

                {(selectedRequest.replies || []).length === 0 ? (
                  <p className="text-xs text-zinc-400 italic py-4 text-center">
                    No replies yet. Super Admin, Team Leader, or requester can respond below.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {selectedRequest.replies.map((rep) => {
                      const isMine = rep.senderId === currentUser.id;
                      return (
                        <div
                          key={rep.id}
                          className={`p-3 rounded-xl border text-xs ${
                            isMine
                              ? 'bg-orange-50/70 border-orange-200 ml-6'
                              : 'bg-zinc-50 border-zinc-200 mr-6'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-bold text-zinc-900">
                              {rep.senderName}{' '}
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-200 text-zinc-700 ml-1">
                                {rep.senderRole.replace('_', ' ')}
                              </span>
                            </span>
                            <span className="text-[10px] text-zinc-400 font-mono">
                              {formatDateDDMMYYYY(rep.createdAt.split('T')[0])}
                            </span>
                          </div>
                          <p className="text-zinc-700 whitespace-pre-wrap">{rep.message}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Reply Input */}
              <form onSubmit={handleSendReply} noValidate className="p-4 border-t border-zinc-100 bg-zinc-50/80 space-y-2">
                {replyError && (
                  <p className="text-[11px] text-rose-600 font-bold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {replyError}
                  </p>
                )}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => {
                      setReplyText(e.target.value);
                      if (replyError) setReplyError('');
                    }}
                    placeholder="Write a reply or action note..."
                    className="flex-1 px-3.5 py-2 bg-white border border-zinc-200 rounded-xl text-xs focus:outline-none focus:border-brand-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-zinc-950 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5 transition-all"
                  >
                    <Send className="w-3.5 h-3.5 text-brand-400" />
                    <span>Send Reply</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* New Request Modal */}
      {showNewModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-zinc-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
              <h3 className="font-black text-base text-zinc-950 flex items-center gap-2">
                <MessageSquarePlus className="w-5 h-5 text-brand-500" /> Submit Requirement / Access Request
              </h3>
              <button onClick={() => setShowNewModal(false)} className="text-zinc-400 hover:text-zinc-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} noValidate className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Request Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as any)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500 bg-white font-medium"
                  >
                    <option value="PROJECT_ACCESS">Project Access</option>
                    <option value="REQUIREMENT">Specific Requirement</option>
                    <option value="IT_SUPPORT">IT / Tool Access</option>
                    <option value="GENERAL">General Request</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Send To Role *</label>
                  <select
                    value={targetType}
                    onChange={(e) => handleTargetTypeChange(e.target.value as 'SUPER_ADMIN' | 'TEAM_LEADER')}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500 bg-white font-medium"
                  >
                    <option value="SUPER_ADMIN">Super Admin (Direct)</option>
                    <option value="TEAM_LEADER">Concern Team Leader</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">
                  Concern Person ({targetType === 'SUPER_ADMIN' ? 'Super Admin / HR' : 'Team Leader'})
                </label>
                <select
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500 bg-white font-medium"
                >
                  {(targetType === 'SUPER_ADMIN' ? superAdmins : teamLeaders).map(u => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.title || u.role.replace('_', ' ')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Subject / Title *</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="e.g., Access needed for Enterprise Portal v2 project"
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500"
                />
                {formErrors.subject && <p className="text-[11px] text-rose-600 font-semibold mt-1">{formErrors.subject}</p>}
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Detailed Requirement *</label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the project, resource, permission, or requirement you need..."
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-brand-500"
                />
                {formErrors.description && <p className="text-[11px] text-rose-600 font-semibold mt-1">{formErrors.description}</p>}
              </div>

              <div className="pt-3 border-t border-zinc-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 text-zinc-600 hover:bg-zinc-100 rounded-xl font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-bold shadow-glow-orange cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit Request</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
