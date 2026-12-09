'use client';

import React, { useState, useEffect } from 'react';
import { useSystem } from '@/context/SystemContext';
import { formatDateDDMMYYYY } from '@/lib/utils';
import {
  X,
  User,
  Mail,
  Lock,
  Camera,
  Shield,
  Phone,
  MapPin,
  Calendar,
  Briefcase,
  CheckCircle2,
  AlertCircle,
  FileText,
  HeartHandshake,
  Upload,
  Edit,
  Trash2,
  ExternalLink,
  Plus,
  Eye,
  Download
} from 'lucide-react';
import { UserDocument } from '@/lib/types';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'profile' | 'documents' | 'edit' | 'password';
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({ isOpen, onClose, initialTab = 'profile' }) => {
  const { currentUser, updateUser, addDocument, editDocument, deleteDocument, teams, leaveApplications } = useSystem();

  const [activeTab, setActiveTab] = useState<'profile' | 'documents' | 'edit' | 'password'>(initialTab);

  // Personal Documents states
  const [editingDoc, setEditingDoc] = useState<UserDocument | null>(null);
  const [viewingDoc, setViewingDoc] = useState<UserDocument | null>(null);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState('ID_PROOF');
  const [docUrl, setDocUrl] = useState('');
  const [docNotes, setDocNotes] = useState('');

  // Edit fields
  const [personalEmail, setPersonalEmail] = useState(currentUser?.email || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [address, setAddress] = useState(currentUser?.address || '');
  const [avatarUrl, setAvatarUrl] = useState(currentUser?.avatar || '');

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Status & Feedback
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen && currentUser) {
      setActiveTab(initialTab);
      setPersonalEmail(currentUser.email || '');
      setPhone(currentUser.phone || '');
      setAddress(currentUser.address || '');
      setAvatarUrl(currentUser.avatar || '');
      setStatusMessage(null);
      setViewingDoc(null);
    }
  }, [isOpen, currentUser, initialTab]);

  if (!isOpen || !currentUser) return null;

  const userTeam = teams.find(t => t.id === currentUser.teamId);
  const approvedLeavesUsed = leaveApplications
    .filter(l => l.userId === currentUser.id && !l.isSoftDeleted && l.status === 'APPROVED')
    .reduce((sum, l) => sum + l.days, 0);

  const resizeImageToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Invalid image format.'));
        };
        img.onload = () => {
          const maxDim = 256;
          const canvas = document.createElement('canvas');
          let w = img.width;
          let h = img.height;
          if (w > h && w > maxDim) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else if (h >= w && h > maxDim) {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
          canvas.width = Math.max(1, w);
          canvas.height = Math.max(1, h);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(typeof reader.result === 'string' ? reader.result : '');
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result as string;
      };
      reader.readAsDataURL(file);
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>, autoPersist = false) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setStatusMessage({ type: 'error', text: 'Please select a valid image file (JPG, PNG, WEBP).' });
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setStatusMessage({ type: 'error', text: 'Image size should be under 10MB.' });
      return;
    }

    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setAvatarUrl(dataUrl);
      if (autoPersist) {
        await updateUser(currentUser.id, { avatar: dataUrl });
        setStatusMessage({ type: 'success', text: 'Profile photo updated!' });
        setTimeout(() => setStatusMessage(null), 3000);
      } else {
        setStatusMessage({ type: 'success', text: 'Photo selected! Click "Save Profile Changes" to confirm.' });
      }
    } catch {
      setStatusMessage({ type: 'error', text: 'Could not process the selected image.' });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setStatusMessage(null);

    try {
      updateUser(currentUser.id, {
        email: personalEmail.trim(),
        phone: phone.trim(),
        address: address.trim(),
        avatar: avatarUrl
      });
      setStatusMessage({ type: 'success', text: 'Profile details updated successfully!' });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Failed to update profile details.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMessage(null);

    if (newPassword.length < 6) {
      setStatusMessage({ type: 'error', text: 'New password must be at least 6 characters long.' });
      return;
    }

    if (newPassword !== confirmPassword) {
      setStatusMessage({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setIsSaving(true);
    try {
      updateUser(currentUser.id, {
        password: newPassword
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatusMessage({ type: 'success', text: 'Password changed successfully!' });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Failed to change password.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDocumentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim()) {
      setStatusMessage({ type: 'error', text: 'Document title is required.' });
      return;
    }
    if (editingDoc) {
      if (editingDoc.status === 'VERIFIED' && currentUser.role !== 'SUPER_ADMIN') {
        setStatusMessage({ type: 'error', text: 'Confirmed documents cannot be edited.' });
        return;
      }
      editDocument(currentUser.id, editingDoc.id, {
        name: docName.trim(),
        type: docType,
        url: docUrl.trim() || editingDoc.url,
        notes: docNotes.trim(),
      });
      setEditingDoc(null);
      setStatusMessage({ type: 'success', text: 'Document updated successfully!' });
    } else {
      addDocument(currentUser.id, {
        name: docName.trim(),
        type: docType,
        url: docUrl.trim() || '#uploaded-document',
        status: 'PENDING',
        notes: docNotes.trim(),
      });
      setStatusMessage({ type: 'success', text: 'Document uploaded successfully!' });
    }
    setDocName('');
    setDocType('ID_PROOF');
    setDocUrl('');
    setDocNotes('');
    setTimeout(() => setStatusMessage(null), 3000);
  };

  const renderDocumentsSection = () => (
    <div className="space-y-4">
      <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900">
        You can add or update your documents while pending review. Once confirmed (<strong>VERIFIED</strong>) by Super Admin, documents become view-only.
      </div>

      {/* Add / Edit Document Form */}
      <form
        onSubmit={handleDocumentSubmit}
        className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-3"
      >
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-xs text-zinc-900 flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-brand-500" />
            {editingDoc ? `Editing: ${editingDoc.name}` : 'Upload / Add New Document'}
          </h4>
          {editingDoc && (
            <button
              type="button"
              onClick={() => {
                setEditingDoc(null);
                setDocName('');
                setDocUrl('');
                setDocNotes('');
              }}
              className="text-[11px] text-zinc-500 hover:text-zinc-800 font-bold cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-zinc-600 mb-1">Document Name *</label>
            <input
              type="text"
              required
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="e.g., Aadhaar Card / PAN / Degree"
              className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs focus:border-brand-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-zinc-600 mb-1">Document Category</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
              className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs focus:border-brand-500 focus:outline-none"
            >
              <option value="ID_PROOF">ID Proof</option>
              <option value="ADDRESS_PROOF">Address Proof</option>
              <option value="TAX_FORM">PAN / Tax Form</option>
              <option value="OFFER_LETTER">Offer Letter</option>
              <option value="EXPERIENCE_LETTER">Experience Certificate</option>
              <option value="OTHER">Other Document</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-zinc-600 mb-1">Attach File (Optional)</label>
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
              className="text-[11px] text-zinc-600 w-full file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-brand-50 file:text-brand-700 cursor-pointer"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-zinc-600 mb-1">Document URL / Reference</label>
            <input
              type="text"
              value={docUrl.startsWith('data:') ? '(Attached File Ready)' : docUrl}
              onChange={(e) => setDocUrl(e.target.value)}
              placeholder="https://... or upload file"
              className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs focus:border-brand-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-bold text-zinc-600 mb-1">Notes</label>
          <input
            type="text"
            value={docNotes}
            onChange={(e) => setDocNotes(e.target.value)}
            placeholder="Optional notes or verification details..."
            className="w-full px-3 py-1.5 bg-white border border-zinc-200 rounded-lg text-xs focus:border-brand-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-1.5 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{editingDoc ? 'Update Document' : 'Save Document'}</span>
          </button>
        </div>
      </form>

      {/* Document List */}
      <div className="space-y-2">
        {(!currentUser.documents || currentUser.documents.length === 0) ? (
          <p className="text-center text-zinc-400 py-4 text-xs italic">No documents uploaded yet.</p>
        ) : (
          currentUser.documents.map((doc) => {
            const isConfirmed = doc.status === 'VERIFIED';
            const canModify = currentUser.role === 'SUPER_ADMIN' || !isConfirmed;
            return (
              <div key={doc.id} className="p-3 bg-white border border-zinc-200 rounded-xl flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-zinc-900">{doc.name}</span>
                    <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 text-[9px] font-bold uppercase">
                      {doc.type.replace('_', ' ')}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[9px] font-bold ${
                      isConfirmed ? 'bg-emerald-100 text-emerald-800' :
                      doc.status === 'REJECTED' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {isConfirmed ? 'CONFIRMED (VIEW ONLY)' : doc.status}
                    </span>
                  </div>
                  <p className="text-[10px] text-zinc-500 mt-0.5">
                    Uploaded: {formatDateDDMMYYYY(doc.uploadDate)} {doc.notes ? `• ${doc.notes}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewingDoc(doc)}
                    className="px-2.5 py-1 bg-zinc-100 hover:bg-zinc-200 text-zinc-800 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="View Document"
                  >
                    <Eye className="w-3 h-3" />
                    <span>View</span>
                  </button>
                  {canModify && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDoc(doc);
                          setDocName(doc.name);
                          setDocType(doc.type);
                          setDocUrl(doc.url);
                          setDocNotes(doc.notes || '');
                        }}
                        className="p-1.5 text-zinc-600 hover:bg-zinc-100 rounded-lg cursor-pointer"
                        title="Edit Document"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (confirm(`Delete document "${doc.name}"?`)) {
                            deleteDocument(currentUser.id, doc.id);
                          }
                        }}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        title="Delete Document"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Inline Document Preview Box */}
      {viewingDoc && (
        <div className="p-4 bg-zinc-950 text-white rounded-xl border border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-2">
            <div>
              <p className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-brand-400" />
                <span>{viewingDoc.name}</span>
              </p>
              <p className="text-[10px] text-zinc-400 mt-0.5">
                {viewingDoc.type.replace('_', ' ')} • Uploaded {formatDateDDMMYYYY(viewingDoc.uploadDate)} • Status: {viewingDoc.status === 'VERIFIED' ? 'CONFIRMED' : viewingDoc.status}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {viewingDoc.url && viewingDoc.url !== '#uploaded-document' && (
                <a
                  href={viewingDoc.url}
                  download={viewingDoc.url.startsWith('data:') ? viewingDoc.name : undefined}
                  target={viewingDoc.url.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                  className="px-2.5 py-1 bg-brand-500 hover:bg-brand-600 text-white rounded-lg text-[10px] font-bold inline-flex items-center gap-1"
                >
                  {viewingDoc.url.startsWith('data:') ? <Download className="w-3 h-3" /> : <ExternalLink className="w-3 h-3" />}
                  <span>{viewingDoc.url.startsWith('data:') ? 'Download' : 'Open Link'}</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => setViewingDoc(null)}
                className="p-1 text-zinc-400 hover:text-white rounded-lg cursor-pointer"
                title="Close Preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {viewingDoc.notes && (
            <p className="text-[11px] text-zinc-300 bg-zinc-900 p-2.5 rounded-lg border border-zinc-800">
              <span className="text-zinc-400 font-bold">Notes:</span> {viewingDoc.notes}
            </p>
          )}

          {viewingDoc.url && (viewingDoc.url.startsWith('data:image/') || /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(viewingDoc.url)) && (
            <div className="bg-zinc-900 p-2 rounded-lg border border-zinc-800 flex justify-center">
              <img src={viewingDoc.url} alt={viewingDoc.name} className="max-h-56 rounded object-contain" />
            </div>
          )}

          {viewingDoc.url && (viewingDoc.url.startsWith('data:application/pdf') || /\.pdf(\?.*)?$/i.test(viewingDoc.url)) && (
            <iframe
              src={viewingDoc.url}
              title={viewingDoc.name}
              className="w-full h-64 rounded-lg border border-zinc-800 bg-white"
            />
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95">
        
        {/* Header with Avatar & Persona */}
        <div className="bg-gradient-to-r from-obsidian-950 to-zinc-900 text-white p-6 relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-4">
            <div className="relative group">
              <img
                src={avatarUrl || currentUser.avatar}
                alt={currentUser.name}
                className="w-16 h-16 rounded-2xl object-cover ring-2 ring-brand-500 shadow-lg"
              />
              <label
                htmlFor="avatar-upload"
                className="absolute inset-0 bg-black/50 rounded-2xl flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                title="Change Photo"
              >
                <Camera className="w-5 h-5" />
              </label>
              <input
                id="avatar-upload"
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePhotoUpload(e, true)}
              />
            </div>

            <div>
              <div className="flex items-center space-x-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-brand-500 text-white">
                  {currentUser.role.replace('_', ' ')}
                </span>
                <span className="text-xs font-mono font-bold text-brand-400">
                  ID: {currentUser.employeeId || `#${currentUser.id.slice(-6)}`}
                </span>
              </div>
              <h2 className="text-lg font-black tracking-tight text-white mt-1">
                {currentUser.name} {currentUser.employeeId ? `(${currentUser.employeeId})` : ''}
              </h2>
              <p className="text-xs text-zinc-300">{currentUser.title} {userTeam ? `• ${userTeam.name}` : ''}</p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center space-x-2 mt-5 border-t border-white/10 pt-3 text-xs font-bold">
            <button
              onClick={() => setActiveTab('profile')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'profile' ? 'bg-brand-500 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              My Information
            </button>
            <button
              onClick={() => setActiveTab('documents')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'documents' ? 'bg-brand-500 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              My Documents ({currentUser.documents?.length || 0})
            </button>
            <button
              onClick={() => setActiveTab('edit')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'edit' ? 'bg-brand-500 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Edit Details & Photo
            </button>
            <button
              onClick={() => setActiveTab('password')}
              className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                activeTab === 'password' ? 'bg-brand-500 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Change Password
            </button>
          </div>
        </div>

        {/* Feedback Alert */}
        {statusMessage && (
          <div
            className={`px-5 py-3 text-xs flex items-center gap-2 border-b ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-rose-200'
            }`}
          >
            {statusMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-rose-600" />}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 text-xs">
          
          {/* TAB 1: Complete User Info Overview */}
          {activeTab === 'profile' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Email Address</span>
                  <span className="font-semibold text-zinc-900 flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-brand-500" /> {currentUser.email}
                  </span>
                </div>

                <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Contact Phone</span>
                  <span className="font-semibold text-zinc-900 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-brand-500" /> {currentUser.phone || 'Not specified'}
                  </span>
                </div>

                <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Joining Date</span>
                  <span className="font-semibold text-zinc-900 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand-500" /> {formatDateDDMMYYYY(currentUser.joiningDate)}
                  </span>
                </div>

                <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Date of Birth</span>
                  <span className="font-semibold text-zinc-900 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand-500" /> {formatDateDDMMYYYY(currentUser.birthDate)}
                  </span>
                </div>

                <div className="p-3.5 bg-zinc-50 border border-zinc-200 rounded-xl space-y-1 sm:col-span-2">
                  <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-wider block">Residential Address</span>
                  <span className="font-semibold text-zinc-900 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-brand-500 flex-shrink-0" /> {currentUser.address || 'Not specified'}
                  </span>
                </div>
              </div>

              {/* Leave Balances */}
              <div className="p-4 bg-purple-50/50 border border-purple-100 rounded-xl space-y-2">
                <p className="text-[11px] font-bold text-purple-900 uppercase tracking-wider">Leave Balance Summary</p>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-white p-2.5 rounded-lg border border-purple-200">
                    <p className="text-[10px] text-zinc-500 font-semibold">Paid Leave</p>
                    <p className="font-black text-sm text-purple-700">{currentUser.leaveBalance?.paid || 0} Available</p>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-indigo-200">
                    <p className="text-[10px] text-zinc-500 font-semibold">Comp-off</p>
                    <p className="font-black text-sm text-indigo-700">{currentUser.leaveBalance?.compOff || 0} Available</p>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-zinc-200">
                    <p className="text-[10px] text-zinc-500 font-semibold">Approved Leaves Taken</p>
                    <p className="font-black text-sm text-zinc-700">{approvedLeavesUsed} Day(s)</p>
                  </div>
                </div>
              </div>

              {/* Emergency Contacts */}
              {(currentUser.emergencyContacts || []).length > 0 && (
                <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-xl space-y-2">
                  <p className="text-[11px] font-bold text-zinc-700 uppercase tracking-wider flex items-center gap-1.5">
                    <HeartHandshake className="w-4 h-4 text-rose-500" /> Emergency Contacts
                  </p>
                  <div className="space-y-1.5">
                    {currentUser.emergencyContacts?.map((c, i) => (
                      <div key={i} className="flex items-center justify-between bg-white p-2 rounded-lg border border-zinc-200">
                        <span className="font-bold text-zinc-800">{c.name} ({c.relationship})</span>
                        <span className="text-zinc-600 font-mono">{c.phone}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 1B: Personal Documents (Editable until Super Admin confirms) */}
          {activeTab === 'documents' && renderDocumentsSection()}

          {/* TAB 2: Edit Personal Details, Photo & Verification Documents */}
          {activeTab === 'edit' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Personal / System Email ID
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={personalEmail}
                      onChange={(e) => setPersonalEmail(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                      placeholder="user@enterprise.com"
                    />
                  </div>
                  <p className="text-[10px] text-zinc-400 mt-1">This email is used for system logins and task notifications.</p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Contact Phone Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                      placeholder="+91 98765 43210"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Residential Address
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-zinc-400 absolute left-3 top-2.5" />
                    <textarea
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                      placeholder="Street, City, State, ZIP"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                    Profile Photo
                  </label>
                  <div className="flex items-center space-x-3">
                    <img
                      src={avatarUrl || currentUser.avatar}
                      alt="Preview"
                      className="w-12 h-12 rounded-xl object-cover ring-1 ring-zinc-300"
                    />
                    <div className="flex-1">
                      <input
                        type="file"
                        id="edit-avatar-upload"
                        accept="image/*"
                        onChange={(e) => handlePhotoUpload(e, false)}
                        className="text-xs text-zinc-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100 cursor-pointer"
                      />
                      <p className="text-[10px] text-zinc-400 mt-1">Auto-resized square JPG/PNG, up to 10MB.</p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-100 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-glow-orange cursor-pointer transition-all disabled:opacity-50"
                  >
                    {isSaving ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>

              <div className="pt-5 border-t border-zinc-200 space-y-3">
                <h4 className="text-xs font-extrabold text-zinc-900 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-brand-500" />
                  <span>My Verification Documents ({currentUser.documents?.length || 0})</span>
                </h4>
                {renderDocumentsSection()}
              </div>
            </div>
          )}

          {/* TAB 3: Change Password */}
          {activeTab === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-4 max-w-md mx-auto py-2">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-[11px] space-y-0.5">
                <p className="font-bold flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-700" /> Password Security Guidelines
                </p>
                <p className="text-amber-800">Must be at least 6 characters. Use letters, numbers, and special symbols for stronger security.</p>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                    placeholder="Enter new password"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-zinc-700 uppercase mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-zinc-300 rounded-xl focus:outline-none focus:border-brand-500"
                    placeholder="Confirm new password"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100 flex justify-end">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 bg-brand-500 hover:bg-brand-600 text-white font-bold rounded-xl shadow-glow-orange cursor-pointer transition-all disabled:opacity-50"
                >
                  {isSaving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-100 bg-zinc-50 flex items-center justify-between">
          <span className="text-[11px] text-zinc-400">Penguin Peak PRO Enterprise Security</span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-zinc-200 hover:bg-zinc-300 text-zinc-800 font-bold rounded-xl text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>

      </div>
    </div>
  );
};
