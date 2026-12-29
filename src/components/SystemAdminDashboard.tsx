import React, { useState, useEffect } from 'react';
import { User, Vacancy, Application, isVacancyClosed, formatSequentialId } from '../types';
import { api } from '../api';
import {
  Users,
  Shield,
  Briefcase,
  FileText,
  Trash2,
  Edit,
  Plus,
  Search,
  CheckCircle,
  Database,
  Building,
  RefreshCw,
  Eye,
  LogOut,
  UserPlus,
  AlertTriangle,
  Calendar,
  XCircle,
  CheckCircle2,
  Key,
  Lock,
  X,
  Building2,
  Download,
  Code,
  Check,
  FileCheck,
  Phone,
  Mail,
  Terminal,
  Play,
  Table,
  Copy,
  Server,
  ExternalLink,
  EyeOff,
  Award,
  Upload,
  Home,
} from 'lucide-react';
import { CreateVacancyModal } from './CreateVacancyModal';
import { ApplicationDetailModal } from './ApplicationDetailModal';
import { ExamReviewModal } from './ExamReviewModal';
import { ExamQuestionsManagerModal } from './ExamQuestionsManagerModal';
import { ExamAuditLogPanel } from './ExamAuditLogPanel';
import { OnlineExamModal } from './OnlineExamModal';
import { WorkspaceShell, WorkspaceNavItem, KpiProgressCard } from './WorkspaceShell';
import { TopCandidatesPanel } from './TopCandidatesPanel';

export function formatDeadline(deadlineStr?: string | null) {
  if (!deadlineStr) return 'Rolling / Open';
  try {
    const d = new Date(deadlineStr);
    if (isNaN(d.getTime())) return 'Rolling / Open';
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return 'Rolling / Open';
  }
}

const STAFF_DEPARTMENTS = [
  'Human Resources',
  'Administration',
  'Finance & Accounting',
  'Information Technology',
  'Operations',
  'Sales & Marketing',
  'Customer Service',
  'Engineering',
  'Legal & Compliance',
  'Procurement & Logistics',
  'Executive Management',
  'Other',
];

const ROLE_LABELS: Record<string, string> = {
  system_admin: 'System Admin',
  hr_admin: 'HR Admin',
  hr_employee: 'HR Officer',
  applicant: 'Applicant',
};

export function getDeadlineBadge(deadlineStr?: string | null) {
  if (!deadlineStr) return null;
  try {
    const d = new Date(deadlineStr);
    const now = new Date();
    const diffDays = Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return (
        <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
          Expired
        </span>
      );
    }
    if (diffDays <= 7) {
      return (
        <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
          Closing in {diffDays}d
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
        {diffDays} days left
      </span>
    );
  } catch {
    return null;
  }
}

interface SystemAdminDashboardProps {
  currentUser: User;
  onLogout: () => void;
  onPreviewPublicPortal: () => void;
  onGoHome?: () => void;
}

export const SystemAdminDashboard: React.FC<SystemAdminDashboardProps> = ({
  currentUser,
  onLogout,
  onPreviewPublicPortal,
  onGoHome,
}) => {
  const [activeTab, setActiveTab] = useState<'users' | 'vacancies' | 'applications' | 'documents' | 'exams'>('applications');
  const [examSubTab, setExamSubTab] = useState<'setup' | 'audit'>('setup');
  const [examTabFilter, setExamTabFilter] = useState<'all' | 'closed' | 'open'>('all');
  const [users, setUsers] = useState<User[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Search & filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [appSearch, setAppSearch] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState('All');
  const [appDeptFilter, setAppDeptFilter] = useState('All');
  const [vacSearch, setVacSearch] = useState('');
  const [vacDeptFilter, setVacDeptFilter] = useState('All');
  const [vacVisibilityFilter, setVacVisibilityFilter] = useState<'All' | 'active' | 'closed'>('All');
  const [docSearch, setDocSearch] = useState('');
  const [docStatusFilter, setDocStatusFilter] = useState('All');

    const [rawRecordModal, setRawRecordModal] = useState<{ title: string; data: any } | null>(null);
  const [managingExamVacancy, setManagingExamVacancy] = useState<Vacancy | null>(null);
  const [previewExamVacancy, setPreviewExamVacancy] = useState<Vacancy | null>(null);
  const [lastPublishedExamVacancy, setLastPublishedExamVacancy] = useState<Vacancy | null>(null);

  // Modals & sub-modals
  const [showCreateStaffModal, setShowCreateStaffModal] = useState(false);
  const [showCreateVacancyModal, setShowCreateVacancyModal] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [reviewingExamApp, setReviewingExamApp] = useState<Application | null>(null);

  // Edit User modal state
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserEmail, setEditUserEmail] = useState('');
  const [editUserPhone, setEditUserPhone] = useState('');
  const [editUserDepartment, setEditUserDepartment] = useState('Human Resources');
  const [editUserJobTitle, setEditUserJobTitle] = useState('');
  const [editUserEmployeeId, setEditUserEmployeeId] = useState('');
  const [editUserLocation, setEditUserLocation] = useState('');
  const [editUserStatus, setEditUserStatus] = useState<'Active' | 'Inactive'>('Active');
  const [editUserRole, setEditUserRole] = useState('applicant');
  const [editUserError, setEditUserError] = useState<string | null>(null);
  const [editUserLoading, setEditUserLoading] = useState(false);

  // Reset Password modal state
  const [resettingUser, setResettingUser] = useState<User | null>(null);
  const [newPasswordVal, setNewPasswordVal] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Edit Vacancy modal state
  const [editingVacancy, setEditingVacancy] = useState<Vacancy | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editType, setEditType] = useState('Full-time');
  const [editExpLevel, setEditExpLevel] = useState('Mid-Level');
  const [editSalary, setEditSalary] = useState('');
  const [editMinSalary, setEditMinSalary] = useState('');
  const [editMaxSalary, setEditMaxSalary] = useState('');
  const [editIsNegotiable, setEditIsNegotiable] = useState(true);
  const [editNegotiationNotes, setEditNegotiationNotes] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editStatus, setEditStatus] = useState<'Open' | 'Closed'>('Open');
  const [editDescription, setEditDescription] = useState('');
  const [editRequirements, setEditRequirements] = useState('');
  const [editVacLoading, setEditVacLoading] = useState(false);

  // Edit Application modal state
  const [editingApplication, setEditingApplication] = useState<Application | null>(null);
  const [editAppName, setEditAppName] = useState('');
  const [editAppEmail, setEditAppEmail] = useState('');
  const [editAppPhone, setEditAppPhone] = useState('');
  const [editAppDept, setEditAppDept] = useState('');
  const [editExpectedSalary, setEditExpectedSalary] = useState('');
  const [editIsSalaryNegotiable, setEditIsSalaryNegotiable] = useState(true);
  const [editSalaryPref, setEditSalaryPref] = useState('Negotiable');
  const [editNoticePeriod, setEditNoticePeriod] = useState('1 Month');
  const [editEmploymentStatus, setEditEmploymentStatus] = useState('Active Candidate');
  const [editAppStatus, setEditAppStatus] = useState('Submitted');
  const [editAppVerifStatus, setEditAppVerifStatus] = useState('Pending');
  const [editAppVerifScore, setEditAppVerifScore] = useState(75);
  const [editAppRating, setEditAppRating] = useState(0);
  const [editAppNotes, setEditAppNotes] = useState('');
  const [editAppCoverLetter, setEditAppCoverLetter] = useState('');
  const [editAppLoading, setEditAppLoading] = useState(false);

  // Edit Document modal state
  const [editingDocument, setEditingDocument] = useState<any | null>(null);
  const [editDocStatus, setEditDocStatus] = useState<'Verified' | 'Flagged' | 'Rejected' | 'Pending'>('Pending');
  const [editDocComment, setEditDocComment] = useState('');
  const [editDocType, setEditDocType] = useState('Resume');
  const [editDocLoading, setEditDocLoading] = useState(false);

  // In-app Confirmation Dialog state
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);

  // New staff form state
  const [newStaffEmail, setNewStaffEmail] = useState('');
  const [newStaffName, setNewStaffName] = useState('');
  const [newStaffPhone, setNewStaffPhone] = useState('');
  const [newStaffDepartment, setNewStaffDepartment] = useState('Human Resources');
  const [newStaffJobTitle, setNewStaffJobTitle] = useState('');
  const [newStaffEmployeeId, setNewStaffEmployeeId] = useState('');
  const [newStaffLocation, setNewStaffLocation] = useState('');
  const [newStaffPassword, setNewStaffPassword] = useState('');
  const [newStaffConfirmPassword, setNewStaffConfirmPassword] = useState('');
  const [showNewStaffPassword, setShowNewStaffPassword] = useState(false);
  const [newStaffRole, setNewStaffRole] = useState<'system_admin' | 'hr_admin' | 'hr_employee' | 'applicant'>('hr_employee');
  const [newStaffError, setNewStaffError] = useState<string | null>(null);
  const [staffActionLoading, setStaffActionLoading] = useState(false);

  const [syncLoading, setSyncLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [supabaseDashboardUrl, setSupabaseDashboardUrl] = useState('https://supabase.com/dashboard/projects');
  const [isSupabaseLinked, setIsSupabaseLinked] = useState(false);
  const [showSupabaseGuide, setShowSupabaseGuide] = useState(false);
  const [copiedMigrationSql, setCopiedMigrationSql] = useState(false);

  const loadSupabaseLink = async () => {
    try {
      const info = await api.getSupabaseDashboardLink();
      if (info?.dashboardUrl && info.dashboardUrl.startsWith('https://supabase.com/dashboard/')) {
        setSupabaseDashboardUrl(info.dashboardUrl);
        setIsSupabaseLinked(Boolean(info.isSupabase));
      }
    } catch {
      // keep default Supabase projects URL
    }
  };

  const handleCopyMigrationSql = async () => {
    try {
      const res = await api.getSupabaseMigrationSql();
      if (res?.sql) {
        await navigator.clipboard.writeText(res.sql);
        setCopiedMigrationSql(true);
        setTimeout(() => setCopiedMigrationSql(false), 2000);
      }
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Could not load SQL migration script', type: 'error' });
    }
  };

  useEffect(() => {
    loadSupabaseLink();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [usersData, vacsData, appsData, docsData] = await Promise.all([
        api.getUsers({ role: roleFilter !== 'All' ? roleFilter : undefined, search: searchQuery || undefined }),
        api.getVacancies({ includeExpired: true }),
        api.getApplications(),
        api.getAllDocuments(),
      ]);
      setUsers(usersData);
      setVacancies(vacsData);
      setApplications(appsData);
      setDocuments(docsData);
    } catch (err: any) {
      console.error('Failed to load system admin data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeTab, roleFilter]);

  // User Actions
  const resetCreateStaffForm = () => {
    setNewStaffEmail('');
    setNewStaffName('');
    setNewStaffPhone('');
    setNewStaffDepartment('Human Resources');
    setNewStaffJobTitle('');
    setNewStaffEmployeeId('');
    setNewStaffLocation('');
    setNewStaffPassword('');
    setNewStaffConfirmPassword('');
    setShowNewStaffPassword(false);
    setNewStaffRole('hr_employee');
    setNewStaffError(null);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewStaffError(null);
    setStatusMessage(null);

    const trimmedName = newStaffName.trim();
    const trimmedEmail = newStaffEmail.trim();
    const trimmedPhone = newStaffPhone.trim();
    const trimmedJobTitle = newStaffJobTitle.trim();
    const isStaffRole = newStaffRole !== 'applicant';

    if (!trimmedName || !trimmedEmail || !trimmedPhone) {
      setNewStaffError('Full name, email address, and phone number are required.');
      return;
    }
    if (!/^[+\d\s()-]{7,25}$/.test(trimmedPhone)) {
      setNewStaffError('Please enter a valid phone number (e.g. +251 911 234 567).');
      return;
    }
    if (isStaffRole && (!newStaffDepartment.trim() || !trimmedJobTitle)) {
      setNewStaffError('Department and job title are required for staff accounts.');
      return;
    }
    if (newStaffPassword.length < 6) {
      setNewStaffError('Password must be at least 6 characters long.');
      return;
    }
    if (newStaffPassword !== newStaffConfirmPassword) {
      setNewStaffError('Passwords do not match.');
      return;
    }

    setStaffActionLoading(true);
    try {
      await api.createUser({
        email: trimmedEmail,
        fullName: trimmedName,
        password: newStaffPassword,
        role: newStaffRole,
        phone: trimmedPhone,
        department: isStaffRole ? newStaffDepartment.trim() : undefined,
        jobTitle: isStaffRole ? trimmedJobTitle : undefined,
        employeeId: newStaffEmployeeId.trim() || undefined,
        location: newStaffLocation.trim() || undefined,
        status: 'Active',
      });
      setStatusMessage({ text: `Account for "${trimmedName}" created successfully.`, type: 'success' });
      setShowCreateStaffModal(false);
      resetCreateStaffForm();
      loadData();
    } catch (err: any) {
      const msg = err.message || 'Failed to create staff member';
      setNewStaffError(msg);
      setStatusMessage({ text: msg, type: 'error' });
    } finally {
      setStaffActionLoading(false);
    }
  };

  const handleStartEditUser = (u: User) => {
    setEditingUser(u);
    setEditUserName(u.fullName);
    setEditUserEmail(u.email);
    setEditUserPhone(u.phone || '');
    setEditUserDepartment(u.department || 'Human Resources');
    setEditUserJobTitle(u.jobTitle || '');
    setEditUserEmployeeId(u.employeeId || '');
    setEditUserLocation(u.location || '');
    setEditUserStatus(u.status || 'Active');
    setEditUserRole(u.role);
    setEditUserError(null);
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditUserError(null);

    const trimmedPhone = editUserPhone.trim();
    if (trimmedPhone && !/^[+\d\s()-]{7,25}$/.test(trimmedPhone)) {
      setEditUserError('Please enter a valid phone number.');
      return;
    }

    setEditUserLoading(true);
    try {
      await api.updateUser(editingUser.id, {
        fullName: editUserName.trim(),
        email: editUserEmail.trim(),
        role: editUserRole,
        phone: trimmedPhone,
        department: editUserRole !== 'applicant' ? editUserDepartment.trim() : '',
        jobTitle: editUserRole !== 'applicant' ? editUserJobTitle.trim() : '',
        employeeId: editUserEmployeeId.trim(),
        location: editUserLocation.trim(),
        status: editUserStatus,
      });
      setStatusMessage({ text: `User "${editUserName.trim()}" updated successfully.`, type: 'success' });
      setEditingUser(null);
      loadData();
    } catch (err: any) {
      const msg = err.message || 'Failed to update user';
      setEditUserError(msg);
      setStatusMessage({ text: msg, type: 'error' });
    } finally {
      setEditUserLoading(false);
    }
  };

  const handleDeleteUser = (user: User) => {
    setConfirmModal({
      title: 'Delete User Account',
      message: `Permanently delete user "${user.fullName}" (${user.email}) from database? This action cannot be undone.`,
      confirmLabel: 'Yes, Delete User',
      onConfirm: async () => {
        try {
          await api.deleteUser(user.id);
          setStatusMessage({ text: `User "${user.fullName}" removed from database.`, type: 'success' });
          loadData();
        } catch (err: any) {
          setStatusMessage({ text: err.message || 'Failed to delete user', type: 'error' });
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingUser) return;
    setResetLoading(true);
    try {
      await api.resetUserPassword(resettingUser.id, newPasswordVal);
      setStatusMessage({ text: `Password for "${resettingUser.fullName}" updated in database!`, type: 'success' });
      setResettingUser(null);
      setNewPasswordVal('');
      loadData();
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Failed to reset password', type: 'error' });
    } finally {
      setResetLoading(false);
    }
  };

  // Vacancy Actions
  const handleToggleVacancyStatus = async (vac: Vacancy) => {
    const isClosedOrExpired = isVacancyClosed(vac);
    const nextStatus = isClosedOrExpired ? 'Open' : 'Closed';
    const updatePayload: any = { status: nextStatus };

    // If reopening a vacancy that was expired, renew deadline for 30 days so it appears on public portal
    if (nextStatus === 'Open' && vac.deadline && new Date(vac.deadline).getTime() < Date.now()) {
      const renewedDate = new Date();
      renewedDate.setDate(renewedDate.getDate() + 30);
      updatePayload.deadline = renewedDate.toISOString();
    }

    try {
      await api.updateVacancy(vac.id, updatePayload);
      setStatusMessage({
        text: nextStatus === 'Open'
          ? `Vacancy "${vac.title}" reopened and published to public portal (deadline extended 30 days).`
          : `Vacancy "${vac.title}" closed and safely archived to database.`,
        type: 'success',
      });
      loadData();
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Failed to update vacancy status', type: 'error' });
    }
  };

  const handleStartEditVacancy = (vac: Vacancy) => {
    setEditingVacancy(vac);
    setEditTitle(vac.title);
    setEditDept(vac.department);
    setEditLocation(vac.location);
    setEditType(vac.type);
    setEditExpLevel(vac.experienceLevel);
    setEditSalary(vac.salaryRange || '');
    setEditMinSalary(vac.minSalary ? String(vac.minSalary) : '');
    setEditMaxSalary(vac.maxSalary ? String(vac.maxSalary) : '');
    setEditIsNegotiable(vac.isNegotiable !== false);
    setEditNegotiationNotes(vac.negotiationNotes || '');
    setEditDeadline(vac.deadline ? new Date(vac.deadline).toISOString().split('T')[0] : '');
    setEditStatus(vac.status === 'Closed' ? 'Closed' : 'Open');
    setEditDescription(vac.description);
    setEditRequirements(vac.requirements);
  };

  const handleSaveEditVacancy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVacancy) return;
    setEditVacLoading(true);

    let finalSalaryRange = editSalary.trim();
    if (editMinSalary && editMaxSalary) {
      finalSalaryRange = `${Number(editMinSalary).toLocaleString()} - ${Number(editMaxSalary).toLocaleString()} ETB / month${editIsNegotiable ? ' (Negotiable)' : ''}`;
    } else if (editIsNegotiable && finalSalaryRange && !finalSalaryRange.toLowerCase().includes('negotiable')) {
      finalSalaryRange = `${finalSalaryRange} (Negotiable)`;
    }

    try {
      await api.updateVacancy(editingVacancy.id, {
        title: editTitle.trim(),
        department: editDept,
        location: editLocation.trim(),
        type: editType,
        experienceLevel: editExpLevel,
        salaryRange: finalSalaryRange || undefined,
        minSalary: editMinSalary ? parseInt(editMinSalary, 10) : undefined,
        maxSalary: editMaxSalary ? parseInt(editMaxSalary, 10) : undefined,
        isNegotiable: editIsNegotiable,
        negotiationNotes: editNegotiationNotes.trim() || undefined,
        deadline: editDeadline ? new Date(editDeadline).toISOString() : undefined,
        status: editStatus,
        description: editDescription.trim(),
        requirements: editRequirements.trim(),
      });
      setStatusMessage({ text: `Vacancy "${editTitle}" updated in database!`, type: 'success' });
      setEditingVacancy(null);
      loadData();
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Failed to update vacancy', type: 'error' });
    } finally {
      setEditVacLoading(false);
    }
  };

  const handleDeleteVacancy = (vac: Vacancy) => {
    setConfirmModal({
      title: 'Delete Vacancy',
      message: `Permanently delete vacancy "${vac.title}" from database? All submitted applications and records will be deleted.`,
      confirmLabel: 'Yes, Delete Vacancy',
      onConfirm: async () => {
        try {
          await api.deleteVacancy(vac.id);
          setStatusMessage({ text: `Vacancy "${vac.title}" deleted from database.`, type: 'success' });
          loadData();
        } catch (err: any) {
          setStatusMessage({ text: err.message || 'Failed to delete vacancy', type: 'error' });
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  // Application Actions (See & Edit All Application Data)
  const handleStartEditApplication = (app: Application) => {
    setEditingApplication(app);
    setEditAppName(app.applicantName);
    setEditAppEmail(app.applicantEmail);
    setEditAppPhone(app.applicantPhone);
    setEditAppDept(app.department || app.vacancyDepartment || 'Technology & IT');
    setEditExpectedSalary(app.expectedSalary || '');
    setEditIsSalaryNegotiable(app.isSalaryNegotiable !== false);
    setEditSalaryPref(app.salaryNegotiationPreference || 'Negotiable');
    setEditNoticePeriod(app.noticePeriod || '1 Month');
    setEditEmploymentStatus(app.employmentStatus || 'Active Candidate');
    setEditAppStatus(app.status);
    setEditAppVerifStatus(app.verificationStatus);
    setEditAppVerifScore(app.verificationScore ?? 75);
    setEditAppRating(app.recruiterRating ?? 0);
    setEditAppNotes(app.recruiterNotes || '');
    setEditAppCoverLetter(app.coverLetter || '');
  };

  const handleSaveEditApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApplication) return;
    setEditAppLoading(true);
    try {
      await api.updateApplication(editingApplication.id, {
        applicantName: editAppName.trim(),
        applicantEmail: editAppEmail.trim(),
        applicantPhone: editAppPhone.trim(),
        department: editAppDept,
        expectedSalary: editExpectedSalary.trim() || undefined,
        isSalaryNegotiable: editIsSalaryNegotiable,
        salaryNegotiationPreference: editSalaryPref,
        noticePeriod: editNoticePeriod,
        employmentStatus: editEmploymentStatus,
        status: editAppStatus as any,
        verificationStatus: editAppVerifStatus as any,
        verificationScore: Number(editAppVerifScore),
        recruiterRating: Number(editAppRating),
        recruiterNotes: editAppNotes.trim(),
        coverLetter: editAppCoverLetter.trim(),
      });
      setStatusMessage({ text: `Application for "${editAppName}" updated in database!`, type: 'success' });
      setEditingApplication(null);
      loadData();
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Failed to update application', type: 'error' });
    } finally {
      setEditAppLoading(false);
    }
  };

  const handleDeleteApplication = (app: Application) => {
    setConfirmModal({
      title: 'Delete Candidate Application',
      message: `Permanently delete application from "${app.applicantName}" for "${app.vacancyTitle}"?`,
      confirmLabel: 'Yes, Delete Application',
      onConfirm: async () => {
        try {
          await api.deleteApplication(app.id);
          setStatusMessage({ text: 'Application deleted from database.', type: 'success' });
          loadData();
        } catch (err: any) {
          setStatusMessage({ text: err.message || 'Failed to delete application', type: 'error' });
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  // Document Actions (See & Edit All Document Data)
  const handleStartEditDocument = (doc: any) => {
    setEditingDocument(doc);
    setEditDocStatus(doc.status || 'Pending');
    setEditDocComment(doc.verification_comment || doc.verificationComment || '');
    setEditDocType(doc.document_type || doc.documentType || 'Resume');
  };

  const handleSaveEditDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDocument) return;
    setEditDocLoading(true);
    try {
      await api.updateDocument(editingDocument.id, {
        status: editDocStatus,
        verificationComment: editDocComment.trim(),
        documentType: editDocType,
      });
      setStatusMessage({ text: `Document "${editingDocument.file_name || editingDocument.fileName}" updated in database!`, type: 'success' });
      setEditingDocument(null);
      loadData();
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Failed to update document', type: 'error' });
    } finally {
      setEditDocLoading(false);
    }
  };

  const handleDeleteDocument = (doc: any) => {
    setConfirmModal({
      title: 'Delete Document Record',
      message: `Permanently delete file record "${doc.file_name || doc.fileName}" from database?`,
      confirmLabel: 'Yes, Delete Document',
      onConfirm: async () => {
        try {
          await api.deleteDocument(doc.id);
          setStatusMessage({ text: 'Document record deleted from database.', type: 'success' });
          loadData();
        } catch (err: any) {
          setStatusMessage({ text: err.message || 'Failed to delete document', type: 'error' });
        } finally {
          setConfirmModal(null);
        }
      },
    });
  };

  const handleSyncHealth = async () => {
    setSyncLoading(true);
    try {
      const res = await api.syncSystemHealth();
      setStatusMessage({ text: res.message, type: 'success' });
      loadData();
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Database synchronization failed', type: 'error' });
    } finally {
      setSyncLoading(false);
    }
  };

  const handleToggleVacancyScoreVisibility = async (vac: Vacancy) => {
    try {
      const nextHide = !vac.hideExamScore;
      await api.toggleVacancyExamScoreVisibility(vac.id, nextHide);
      setStatusMessage({
        text: `Exam scores for "${vac.title}" are now ${nextHide ? 'HIDDEN from' : 'VISIBLE to'} applicants.`,
        type: 'success',
      });
      loadData();
    } catch (err: any) {
      setStatusMessage({ text: err.message || 'Failed to update exam score visibility', type: 'error' });
    }
  };

  // Filtered queries
  const filteredApplications = applications.filter((app) => {
    if (appStatusFilter !== 'All' && app.status !== appStatusFilter) return false;
    if (appDeptFilter !== 'All' && (app.department || app.vacancyDepartment) !== appDeptFilter) return false;
    if (appSearch) {
      const q = appSearch.toLowerCase();
      const nameMatch = app.applicantName?.toLowerCase().includes(q);
      const emailMatch = app.applicantEmail?.toLowerCase().includes(q);
      const titleMatch = app.vacancyTitle?.toLowerCase().includes(q);
      const deptMatch = (app.department || app.vacancyDepartment)?.toLowerCase().includes(q);
      if (!nameMatch && !emailMatch && !titleMatch && !deptMatch) return false;
    }
    return true;
  });

  const filteredDocuments = documents.filter((doc) => {
    if (docStatusFilter !== 'All' && doc.status !== docStatusFilter) return false;
    if (docSearch) {
      const q = docSearch.toLowerCase();
      const name = (doc.file_name || doc.fileName || '').toLowerCase();
      const applicant = (doc.applicant_name || '').toLowerCase();
      const title = (doc.vacancy_title || '').toLowerCase();
      if (!name.includes(q) && !applicant.includes(q) && !title.includes(q)) return false;
    }
    return true;
  });

  const openVacCount = vacancies.filter((v) => !isVacancyClosed(v)).length;
  const configuredExamsCount = vacancies.filter(
    (v) => (v.examQuestionCount ?? v.examQuestions?.length ?? 0) > 0
  ).length;

  const adminNav: WorkspaceNavItem[] = [
    {
      id: 'applications',
      label: 'Candidate Pipeline',
      icon: FileText,
      count: applications.length,
      active: activeTab === 'applications',
      onClick: () => setActiveTab('applications'),
    },
    {
      id: 'vacancies',
      label: 'Jobs & Vacancies',
      icon: Briefcase,
      count: vacancies.length,
      active: activeTab === 'vacancies',
      onClick: () => setActiveTab('vacancies'),
    },
    {
      id: 'users',
      label: 'Users & Staff',
      icon: Users,
      count: users.length,
      active: activeTab === 'users',
      onClick: () => setActiveTab('users'),
    },
    {
      id: 'documents',
      label: 'Documents',
      icon: FileCheck,
      count: documents.length,
      active: activeTab === 'documents',
      onClick: () => setActiveTab('documents'),
    },
    {
      id: 'exams',
      label: 'Written Exams',
      icon: Award,
      count: configuredExamsCount,
      active: activeTab === 'exams',
      onClick: () => setActiveTab('exams'),
    },
  ];

  const adminTools: WorkspaceNavItem[] = [
    isSupabaseLinked
      ? {
          id: 'supabase',
          label: 'Open Supabase',
          icon: Database,
          externalHref: supabaseDashboardUrl,
          onClick: () => undefined,
        }
      : {
          id: 'supabase-guide',
          label: 'Connect Supabase',
          icon: Database,
          onClick: () => setShowSupabaseGuide(true),
        },
    {
      id: 'public-portal',
      label: 'Public Portal',
      icon: Eye,
      onClick: onPreviewPublicPortal,
    },
    ...(onGoHome
      ? [
          {
            id: 'home',
            label: 'Home Page',
            icon: Home,
            onClick: onGoHome,
          } as WorkspaceNavItem,
        ]
      : []),
  ];

  const adminMeta: Record<typeof activeTab, { title: string; subtitle: string }> = {
    applications: {
      title: 'Candidate Pipeline',
      subtitle: 'Inspect, review, and manage candidate submissions',
    },
    vacancies: {
      title: 'Jobs & Vacancies',
      subtitle: 'Manage open and archived job postings',
    },
    users: {
      title: 'Users & Staff',
      subtitle: 'Manage administrators, HR officers, and applicants',
    },
    documents: {
      title: 'Documents Registry',
      subtitle: 'Verify uploaded candidate resumes and credentials',
    },
    exams: {
      title: 'Written Exams',
      subtitle: 'Configure question sets, visibility, and audit records',
    },
  };

  const activeSearchVal =
    activeTab === 'users'
      ? searchQuery
      : activeTab === 'vacancies'
      ? vacSearch
      : activeTab === 'documents'
      ? docSearch
      : appSearch;

  const handleAdminSearch = (val: string) => {
    if (activeTab === 'users') setSearchQuery(val);
    else if (activeTab === 'vacancies') setVacSearch(val);
    else if (activeTab === 'documents') setDocSearch(val);
    else setAppSearch(val);
  };

  const headerActions = (
    <>
      {isSupabaseLinked ? (
        <a
          href={supabaseDashboardUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Open your connected Supabase project database"
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition whitespace-nowrap"
        >
          <Database className="h-3.5 w-3.5" />
          <span>Open Supabase</span>
          <ExternalLink className="h-3 w-3 opacity-75" />
        </a>
      ) : (
        <button
          type="button"
          onClick={() => setShowSupabaseGuide(true)}
          title="Supabase is not connected yet — click for setup steps"
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition whitespace-nowrap"
        >
          <Database className="h-3.5 w-3.5" />
          <span>Connect Supabase</span>
        </button>
      )}

      <button
        type="button"
        onClick={loadData}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        <span>Refresh</span>
      </button>

      {activeTab === 'users' ? (
        <button
          type="button"
          onClick={() => {
            resetCreateStaffForm();
            setShowCreateStaffModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4.5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 transition whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add Staff</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowCreateVacancyModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4.5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 transition whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Post Vacancy</span>
        </button>
      )}
    </>
  );

  return (
    <WorkspaceShell
      currentUser={currentUser}
      roleLabel="System Administrator"
      pageTitle={adminMeta[activeTab].title}
      pageSubtitle={adminMeta[activeTab].subtitle}
      searchValue={activeSearchVal}
      searchPlaceholder="Search here..."
      onSearchChange={handleAdminSearch}
      onSearchSubmit={loadData}
      primaryNav={adminNav}
      toolNav={adminTools}
      headerActions={headerActions}
      onBrandClick={onGoHome}
      onLogout={onLogout}
    >

      {/* Modal: Connect Supabase Setup Guide (no secret input UI) */}
      {showSupabaseGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Database className="h-5 w-5 text-emerald-700" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Connect Your Supabase Database</h3>
                  <p className="text-[11px] text-slate-500">Currently using the built-in PostgreSQL database</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSupabaseGuide(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs text-slate-700">
              <p className="text-slate-600">
                No <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">DATABASE_URL</code> secret is configured yet, so this portal is running on the built-in PostgreSQL database instead of Supabase.
              </p>

              <ol className="list-decimal space-y-2.5 pl-4 text-slate-700">
                <li>
                  Open your project in Supabase and go to <strong>Connect → Transaction Pooler</strong> (port <code className="font-mono text-[11px]">6543</code>) to copy your PostgreSQL URI.
                </li>
                <li>
                  In AI Studio, open <strong>Settings → Secrets</strong> and add a secret named{' '}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-800">DATABASE_URL</code>{' '}
                  with your Supabase connection URI.
                </li>
                <li>
                  Optional: copy the setup SQL below and run it in Supabase <strong>SQL Editor</strong> to initialize all tables (or let the server create them automatically on startup).
                </li>
                <li>
                  Once connected, this button will change to <strong>Open Supabase</strong> and jump directly to your project dashboard.
                </li>
              </ol>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={handleCopyMigrationSql}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  {copiedMigrationSql ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedMigrationSql ? 'SQL Copied' : 'Copy Setup SQL'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSupabaseGuide(false)}
                    className="rounded-lg px-3.5 py-2 font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Close
                  </button>
                  <a
                    href={supabaseDashboardUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 transition"
                  >
                    <span>Open Supabase</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Status Banner */}
      {statusMessage && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl p-4 text-xs font-semibold ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-rose-50 text-rose-900 border border-rose-200'
          }`}
        >
          <span>{statusMessage.text}</span>
          <div className="flex items-center gap-2 shrink-0">
            {statusMessage.type === 'success' && lastPublishedExamVacancy && (
              <button
                onClick={() => setPreviewExamVacancy(lastPublishedExamVacancy)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Start Exam</span>
              </button>
            )}
            <button
              onClick={() => {
                setStatusMessage(null);
                setLastPublishedExamVacancy(null);
              }}
              className="text-slate-400 hover:text-slate-600 px-1"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* 4 Signature KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiProgressCard
          label="Total Users"
          value={users.length}
          icon={Users}
          progress={users.length > 0 ? Math.min(100, (users.length / Math.max(users.length, 15)) * 100) : 0}
          active={activeTab === 'users'}
          onClick={() => setActiveTab('users')}
        />
        <KpiProgressCard
          label="Vacancies"
          value={vacancies.length}
          icon={Briefcase}
          subtitle={`${openVacCount} open · ${vacancies.length - openVacCount} closed`}
          progress={vacancies.length > 0 ? (openVacCount / vacancies.length) * 100 : 0}
          active={activeTab === 'vacancies'}
          onClick={() => setActiveTab('vacancies')}
        />
        <KpiProgressCard
          label="Applications"
          value={applications.length}
          icon={FileText}
          progress={applications.length > 0 ? Math.min(100, (applications.length / Math.max(applications.length, 20)) * 100) : 0}
          active={activeTab === 'applications'}
          onClick={() => setActiveTab('applications')}
        />
        <KpiProgressCard
          label="Documents"
          value={documents.length}
          icon={FileCheck}
          progress={applications.length > 0 ? Math.min(100, (documents.length / Math.max(applications.length, 1)) * 100) : 0}
          active={activeTab === 'documents'}
          onClick={() => setActiveTab('documents')}
        />
      </div>

      {/* ---------------- Tab 1: Users Table ---------------- */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search user name or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadData()}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Roles</option>
                <option value="system_admin">System Admin</option>
                <option value="hr_admin">HR Admin</option>
                <option value="hr_employee">HR Employee</option>
                <option value="applicant">Applicant</option>
              </select>
            </div>

            <button
              onClick={() => {
                resetCreateStaffForm();
                setShowCreateStaffModal(true);
              }}
              className="flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 transition"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add Staff / User</span>
            </button>
          </div>

          <div className="overflow-x-auto surface-card rounded-2xl">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Name & Staff ID</th>
                  <th className="px-4 py-3 font-bold">Contact</th>
                  <th className="px-4 py-3 font-bold">Department & Position</th>
                  <th className="px-4 py-3 font-bold">Role & Status</th>
                  <th className="px-4 py-3 font-bold">Joined</th>
                  <th className="px-4 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((u, idx) => {
                    const seqPadded = String(idx + 1).padStart(2, '0');
                    const displayCode = u.employeeId || `USR-${seqPadded}`;
                    const isInactive = u.status === 'Inactive';
                    return (
                      <tr key={u.id} className={`hover:bg-slate-50/70 transition ${isInactive ? 'opacity-65' : ''}`}>
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{u.fullName}</div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
                            <span className="text-blue-700 font-semibold">{displayCode}</span>
                            {u.location && (
                              <>
                                <span>·</span>
                                <span className="font-sans text-slate-500">{u.location}</span>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(u.id);
                                setCopiedId(u.id);
                                setTimeout(() => setCopiedId(null), 1500);
                              }}
                              className="text-slate-300 hover:text-slate-700 transition p-0.5 rounded"
                              title={`Copy User ID: ${u.id}`}
                            >
                              {copiedId === u.id ? <Check className="h-3 w-3 text-emerald-600 inline" /> : <Copy className="h-3 w-3 inline" />}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-mono text-[11px] text-slate-800">{u.email}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            {u.phone || <span className="italic text-slate-400">No phone added</span>}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {u.jobTitle || u.department ? (
                            <>
                              <div className="font-semibold text-slate-800">{u.jobTitle || '—'}</div>
                              <div className="mt-0.5 text-[11px] text-slate-500">{u.department || '—'}</div>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{ROLE_LABELS[u.role] || u.role}</div>
                          <div className={`mt-0.5 text-[11px] font-medium ${isInactive ? 'text-rose-600' : 'text-emerald-700'}`}>
                            {isInactive ? 'Inactive' : 'Active'}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-500 tabular-nums">
                          {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'N/A'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleStartEditUser(u)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-blue-600 transition"
                              title="Edit User Profile & Role"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                setResettingUser(u);
                                setNewPasswordVal('');
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-700 transition"
                              title="Reset User Password"
                            >
                              <Key className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                setRawRecordModal({ title: `User Record (${u.email})`, data: u });
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 transition"
                              title="View Raw JSON"
                            >
                              <Code className="h-4 w-4" />
                            </button>
                            {currentUser.id !== u.id && (
                              <button
                                onClick={() => handleDeleteUser(u)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                                title="Delete User Account"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------- Tab 2: Vacancies Table ---------------- */}
      {activeTab === 'vacancies' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Live Vacancies in Database ({vacancies.length} Total Records)</h3>
              <p className="text-xs text-slate-500">
                Vacancies with expired deadlines or closed status are removed from public candidate pages but stored permanently here in the admin database.
              </p>
            </div>
            <button
              onClick={() => setShowCreateVacancyModal(true)}
              className="flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 transition"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Vacancy</span>
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search job title, location or requirements..."
                value={vacSearch}
                onChange={(e) => setVacSearch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Portal Visibility:</span>
              <select
                value={vacVisibilityFilter}
                onChange={(e) => setVacVisibilityFilter(e.target.value as any)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All in Database ({vacancies.length})</option>
                <option value="active">Active Public Portal Only ({vacancies.filter((v) => !isVacancyClosed(v)).length})</option>
                <option value="closed">Deadline Closed / Stored in DB ({vacancies.filter((v) => isVacancyClosed(v)).length})</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Department:</span>
              <select
                value={vacDeptFilter}
                onChange={(e) => setVacDeptFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Departments</option>
                <option value="Technology & IT">Technology & IT</option>
                <option value="Banking & Finance">Banking & Finance</option>
                <option value="NGO & Development">NGO & Development</option>
                <option value="Marketing & Sales">Marketing & Sales</option>
                <option value="Engineering & Operations">Engineering & Operations</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {vacancies
              .filter((v) => {
                if (vacVisibilityFilter === 'active' && isVacancyClosed(v)) return false;
                if (vacVisibilityFilter === 'closed' && !isVacancyClosed(v)) return false;
                if (vacDeptFilter !== 'All' && v.department !== vacDeptFilter) return false;
                if (vacSearch) {
                  const q = vacSearch.toLowerCase();
                  return (
                    v.title.toLowerCase().includes(q) ||
                    v.location.toLowerCase().includes(q) ||
                    v.description.toLowerCase().includes(q)
                  );
                }
                return true;
              })
              .map((v, idx) => {
                const closed = isVacancyClosed(v);
                const seqPadded = v.seqId || String(idx + 1).padStart(2, '0');
                const code = v.jobCode || `VAC-${seqPadded}`;
                return (
                  <div key={v.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded-md bg-blue-600 px-2 py-0.5 text-[11px] font-mono font-bold text-white shadow-2xs">
                              #{seqPadded} ({code})
                            </span>
                            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-600 border border-blue-200">
                              {v.department}
                            </span>
                          </div>
                          <h4 className="mt-1.5 text-base font-bold text-slate-900">{v.title}</h4>
                          <p className="text-xs text-slate-500">{v.location} • {v.type}</p>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                              v.status === 'Open'
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-700 border-slate-300'
                            }`}
                          >
                            {v.status}
                          </span>
                          {closed ? (
                            <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-800 border border-amber-200">
                              Deadline Closed (Stored in DB)
                            </span>
                          ) : (
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-800 border border-emerald-200">
                              Active Public Portal
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="mt-3 text-xs text-slate-600 line-clamp-3">{v.description}</p>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <div>
                          <span className="font-semibold text-emerald-800">{v.salaryRange || 'Competitive ETB'}</span>
                          <span className={`ml-2 inline-block rounded px-1.5 py-0.2 text-[9px] font-bold ${
                            v.isNegotiable !== false
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {v.isNegotiable !== false ? '✓ Negotiable' : 'Fixed'}
                          </span>
                        </div>
                        <span>{v.applicantCount || 0} Applicants</span>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                        <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                          <Calendar className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                          <span>Deadline: <strong className="text-slate-900 font-bold">{formatDeadline(v.deadline)}</strong></span>
                        </span>
                        {getDeadlineBadge(v.deadline)}
                      </div>

                      <div className="mt-2.5 flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[11px]">
                        <span className="font-semibold text-slate-600">Written Exam:</span>
                        {(v.examQuestionCount ?? v.examQuestions?.length ?? 0) > 0 ? (
                          <span className="font-bold text-emerald-700">
                            {v.examQuestionCount ?? v.examQuestions?.length} Qs Uploaded
                          </span>
                        ) : (
                          <span className="font-bold text-amber-700">Not Uploaded</span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-3 text-xs">
                      <button
                        onClick={() => setManagingExamVacancy(v)}
                        className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700 transition shadow-2xs"
                        title="Upload written exam questions (.PDF, image, .CSV, .JSON, .TXT or builder) and control result visibility"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>Manage Exam ({v.examQuestionCount ?? v.examQuestions?.length ?? 0})</span>
                      </button>

                      {(v.examQuestionCount ?? v.examQuestions?.length ?? 0) > 0 && (
                        <button
                          onClick={() => setPreviewExamVacancy(v)}
                          className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-blue-700 transition shadow-2xs"
                          title="Start and display the uploaded written exam"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>Start Exam</span>
                        </button>
                      )}

                      <button
                        onClick={() => handleToggleVacancyScoreVisibility(v)}
                        className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition border ${
                          v.hideExamScore
                            ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                        title={v.hideExamScore ? 'Exam scores are currently hidden from applicants. Click to make visible.' : 'Exam scores are visible to applicants. Click to hide.'}
                      >
                        {v.hideExamScore ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        <span>{v.hideExamScore ? 'Result Hidden' : 'Result Visible'}</span>
                      </button>

                      <button
                        onClick={() => handleToggleVacancyStatus(v)}
                        className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition border ${
                          closed
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                        title={closed ? 'Reopen and extend deadline by 30 days to publish to public portal' : 'Close and archive in database'}
                      >
                        {closed ? 'Reopen / Extend (30d)' : 'Close'}
                      </button>

                      <button
                        onClick={() => handleStartEditVacancy(v)}
                        className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100 transition"
                      >
                        <Edit className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>

                    <button
                      onClick={() => setRawRecordModal({ title: `Raw Database Record: Vacancy (${v.title})`, data: v })}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 transition"
                      title="View Raw JSON"
                    >
                      <Code className="h-3.5 w-3.5" />
                    </button>

                    <button
                      onClick={() => handleDeleteVacancy(v)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                      title="Delete Vacancy"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------------- Tab 3: Applications Table ---------------- */}
      {activeTab === 'applications' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_316px] items-start">
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="p-5 pb-3">
            <h3 className="text-[17px] font-bold text-slate-900">Candidate List</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Full inspection and management of candidate applications, stages, and written exams.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="Search candidate name, email, or position..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Stage:</span>
              <select
                value={appStatusFilter}
                onChange={(e) => setAppStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Stages</option>
                <option value="Submitted">Submitted</option>
                <option value="Under Review">Under Review</option>
                <option value="Shortlisted">Shortlisted</option>
                <option value="Interview">Interview</option>
                <option value="Accepted">Accepted</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Department:</span>
              <select
                value={appDeptFilter}
                onChange={(e) => setAppDeptFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Departments</option>
                <option value="Technology & IT">Technology & IT</option>
                <option value="Banking & Finance">Banking & Finance</option>
                <option value="NGO & Development">NGO & Development</option>
                <option value="Marketing & Sales">Marketing & Sales</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Candidate</th>
                  <th className="px-4 py-3 font-bold">Applied Vacancy</th>
                  <th className="px-4 py-3 font-bold">Hiring Stage</th>
                  <th className="px-4 py-3 font-bold">Written Exam</th>
                  <th className="px-4 py-3 font-bold">Verification</th>
                  <th className="px-4 py-3 font-bold">Date</th>
                  <th className="px-4 py-3 font-bold text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApplications.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                      No applications found.
                    </td>
                  </tr>
                ) : (
                  filteredApplications.map((app, idx) => {
                    const seqPadded = app.seqId || String(idx + 1).padStart(2, '0');
                    const code = app.appCode || `APP-${seqPadded}`;
                    return (
                      <tr key={app.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-blue-100 text-blue-600 font-mono font-bold text-[11px] px-2 py-0.5 shadow-2xs">
                              #{seqPadded} ({code})
                            </span>
                            <span className="font-bold text-slate-900">{app.applicantName}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-1">{app.applicantEmail} • {app.applicantPhone}</div>
                          {app.expectedSalary && (
                            <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                              <span className="font-bold text-emerald-800">Salary: {app.expectedSalary}</span>
                              <span className={`rounded px-1.5 py-0.2 text-[9px] font-bold ${
                                app.isSalaryNegotiable !== false
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}>
                                {app.salaryNegotiationPreference || (app.isSalaryNegotiable !== false ? 'Negotiable' : 'Fixed')}
                              </span>
                              {app.noticePeriod && (
                                <span className="text-slate-400">• {app.noticePeriod}</span>
                              )}
                            </div>
                          )}
                        </td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-800">{app.vacancyTitle}</div>
                        <div className="text-[11px] text-emerald-700 font-medium">{app.department || app.vacancyDepartment}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                          {app.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {app.examStatus === 'Completed' ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold font-mono border ${
                                  (app.examPercentage ?? app.examScore ?? 0) >= 60
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                <Award className="h-3 w-3" />
                                {app.examPercentage ?? app.examScore ?? 0}%
                              </span>
                              {app.examHideScore && (
                                <span
                                  className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200"
                                  title="Score hidden from applicant"
                                >
                                  <EyeOff className="h-2.5 w-2.5" /> Hidden
                                </span>
                              )}
                            </div>
                            <button
                              onClick={() => setReviewingExamApp(app)}
                              className="text-[11px] font-semibold text-blue-700 hover:underline flex items-center gap-1"
                            >
                              <Eye className="h-3 w-3" /> Inspect / Toggle Hide
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">Not Taken</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold border ${
                            app.verificationStatus === 'Verified'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : app.verificationStatus === 'Flagged'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {app.verificationStatus} ({app.verificationScore ?? 75}%)
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500">
                        {new Date(app.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleStartEditApplication(app)}
                            className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100 transition"
                            title="Edit Application Data"
                          >
                            <Edit className="h-3.5 w-3.5" />
                            <span>Edit Data</span>
                          </button>

                          <button
                            onClick={() => setSelectedAppId(app.id)}
                            className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
                            title="Review Candidate CV"
                          >
                            <Eye className="h-3.5 w-3.5 text-slate-500" />
                            <span>Review</span>
                          </button>

                          <button
                            onClick={() => setRawRecordModal({ title: `Raw Database Record: Application (${app.applicantName})`, data: app })}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 transition"
                            title="View Raw JSON"
                          >
                            <Code className="h-3.5 w-3.5" />
                          </button>

                          <button
                            onClick={() => handleDeleteApplication(app)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                            title="Delete Application"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
              </tbody>
            </table>
          </div>
        </div>
        <TopCandidatesPanel
          applications={applications}
          onSelectCandidate={(app) => setSelectedAppId(app.id)}
          onInspectExam={(app) => setReviewingExamApp(app)}
        />
        </div>
      )}

      {/* ---------------- Tab 4: Documents Registry ---------------- */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">All Candidate Documents in Database</h3>
            <p className="text-xs text-slate-500">
              Direct access to see, verify, and edit uploaded candidate resumes, degree certificates, and identity files.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Search file name, candidate name or position..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-slate-600">Verification Status:</span>
              <select
                value={docStatusFilter}
                onChange={(e) => setDocStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 focus:border-blue-600 focus:outline-none"
              >
                <option value="All">All Statuses</option>
                <option value="Verified">Verified</option>
                <option value="Pending">Pending</option>
                <option value="Flagged">Flagged</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div className="overflow-hidden surface-card rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Document Name & Type</th>
                  <th className="px-4 py-3 font-bold">Applicant Candidate</th>
                  <th className="px-4 py-3 font-bold">Position</th>
                  <th className="px-4 py-3 font-bold">Verification Status</th>
                  <th className="px-4 py-3 font-bold">File Size</th>
                  <th className="px-4 py-3 font-bold text-right">Admin Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDocuments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      No documents found in registry.
                    </td>
                  </tr>
                ) : (
                  filteredDocuments.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{doc.file_name || doc.fileName}</div>
                        <div className="text-[11px] text-blue-600 font-semibold">{doc.document_type || doc.documentType}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{doc.applicant_name}</div>
                        <div className="text-[10px] text-slate-500">{doc.applicant_email}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 font-medium">
                        {doc.vacancy_title}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-md px-2.5 py-0.5 text-[10px] font-bold border ${
                            doc.status === 'Verified'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : doc.status === 'Flagged'
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : doc.status === 'Rejected'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          {doc.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500">
                        {Math.round((doc.file_size || doc.fileSize || 0) / 1024)} KB
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleStartEditDocument(doc)}
                            className="flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100 transition"
                            title="Edit Document Status"
                          >
                            <Edit className="h-3.5 w-3.5" />
                            <span>Edit Status</span>
                          </button>

                          {(doc.file_data || doc.fileData) && (
                            <a
                              href={doc.file_data || doc.fileData}
                              download={doc.file_name || doc.fileName}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-700 transition"
                              title="Download File"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          )}

                          <button
                            onClick={() => setRawRecordModal({ title: `Raw Database Record: Document (${doc.file_name || doc.fileName})`, data: doc })}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800 transition"
                            title="View Raw JSON"
                          >
                            <Code className="h-3.5 w-3.5" />
                          </button>

                          <button
                            onClick={() => handleDeleteDocument(doc)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                            title="Delete Document"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ---------------- Tab 5: Written Exams Upload, Visibility & Compliance Audit ---------------- */}
      {activeTab === 'exams' && (
        <div className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Written Exam Management & Compliance Audit
              </h3>
              <p className="text-xs text-slate-500">
                Upload written exam questions, control applicant score visibility, and inspect the tamper-evident SHA-256 compliance audit log.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  onClick={() => setExamSubTab('setup')}
                  className={`rounded-lg px-3.5 py-1.5 font-bold transition ${
                    examSubTab === 'setup'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Exam Setup & Uploads
                </button>
                <button
                  onClick={() => setExamSubTab('audit')}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-bold transition ${
                    examSubTab === 'audit'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" />
                  <span>Compliance Audit Log</span>
                </button>
              </div>

              {examSubTab === 'setup' && (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setExamTabFilter('all')}
                    className={`rounded-lg px-3 py-1.5 font-bold border transition ${
                      examTabFilter === 'all'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    All ({vacancies.length})
                  </button>
                  <button
                    onClick={() => setExamTabFilter('closed')}
                    className={`rounded-lg px-3 py-1.5 font-bold border transition ${
                      examTabFilter === 'closed'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    Deadline Finished ({vacancies.filter((v) => isVacancyClosed(v)).length})
                  </button>
                  <button
                    onClick={() => setExamTabFilter('open')}
                    className={`rounded-lg px-3 py-1.5 font-bold border transition ${
                      examTabFilter === 'open'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                    }`}
                  >
                    Open ({vacancies.filter((v) => !isVacancyClosed(v)).length})
                  </button>
                </div>
              )}
            </div>
          </div>

          {examSubTab === 'audit' ? (
            <ExamAuditLogPanel vacancies={vacancies} />
          ) : (
            <div className="overflow-hidden surface-card rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-bold">Vacancy Position</th>
                  <th className="px-4 py-3 font-bold">Application Deadline</th>
                  <th className="px-4 py-3 font-bold">Applicants / Exam Taken</th>
                  <th className="px-4 py-3 font-bold">Exam Questions Status</th>
                  <th className="px-4 py-3 font-bold">Applicant Result Visibility</th>
                  <th className="px-4 py-3 font-bold text-right">Upload / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vacancies
                  .filter((v) => {
                    const closed = isVacancyClosed(v);
                    if (examTabFilter === 'closed') return closed;
                    if (examTabFilter === 'open') return !closed;
                    return true;
                  })
                  .sort((a, b) => Number(isVacancyClosed(b)) - Number(isVacancyClosed(a)))
                  .map((v, idx) => {
                    const closed = isVacancyClosed(v);
                    const qCount = v.examQuestionCount ?? v.examQuestions?.length ?? 0;
                    const vacApps = applications.filter((a) => String(a.vacancyId) === String(v.id));
                    const completedExamsCount = vacApps.filter((a) => a.examStatus === 'Completed').length;
                    const seqPadded = v.seqId || String(idx + 1).padStart(2, '0');
                    const code = v.jobCode || `VAC-${seqPadded}`;

                    return (
                      <tr key={v.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-blue-100 text-blue-600 font-mono font-bold text-[10px] px-1.5 py-0.5">
                              {code}
                            </span>
                            <span className="font-bold text-slate-900">{v.title}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{v.department} • {v.location}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-800">{formatDeadline(v.deadline)}</div>
                          <span
                            className={`mt-1 inline-block rounded px-2 py-0.5 text-[10px] font-bold border ${
                              closed
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {closed ? 'Deadline Finished' : 'Accepting Applications'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-800">{vacApps.length} Applied</div>
                          <div className="text-[11px] text-slate-500">{completedExamsCount} Completed Exam</div>
                        </td>
                        <td className="px-4 py-3.5">
                          {qCount > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 border border-emerald-200">
                              <CheckCircle className="h-3.5 w-3.5" />
                              {qCount} Questions Ready ({v.examDurationMinutes || 25}m)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 border border-amber-200">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              No Questions Uploaded
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <button
                            onClick={() => handleToggleVacancyScoreVisibility(v)}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold border transition ${
                              v.hideExamScore
                                ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            }`}
                          >
                            {v.hideExamScore ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            <span>{v.hideExamScore ? 'Result Hidden' : 'Result Visible'}</span>
                          </button>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            {qCount > 0 && (
                              <button
                                onClick={() => setPreviewExamVacancy(v)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 transition"
                              >
                                <Play className="h-3.5 w-3.5" />
                                <span>Start Exam</span>
                              </button>
                            )}
                            <button
                              onClick={() => setManagingExamVacancy(v)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-blue-700 transition"
                            >
                              <Upload className="h-3.5 w-3.5" />
                              <span>{qCount > 0 ? 'Edit / Upload Exam' : 'Upload Exam'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ---------------- Modals ---------------- */}

      {/* Modal: Application Review */}
      {selectedAppId && (
        <ApplicationDetailModal
          applicationId={selectedAppId}
          onClose={() => setSelectedAppId(null)}
          onUpdate={() => loadData()}
        />
      )}

      {/* Modal: Create Vacancy */}
      {showCreateVacancyModal && (
        <CreateVacancyModal
          onClose={() => setShowCreateVacancyModal(false)}
          onSuccess={() => loadData()}
        />
      )}

      {/* Modal: Add Staff Member */}
      {showCreateStaffModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-blue-600 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <UserPlus className="h-5 w-5 text-blue-200" />
                <div>
                  <h3 className="text-sm font-bold leading-tight">Add Staff or User</h3>
                  <p className="text-[11px] text-blue-200/90">Provide contact details, department, and login credentials</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateStaffModal(false)}
                className="rounded-lg p-1 text-blue-200 hover:bg-white/10 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="overflow-y-auto p-6 space-y-5 text-xs">
              {newStaffError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {newStaffError}
                </div>
              )}

              {/* Section 1: Personal & Contact */}
              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Personal & Contact Details
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="font-semibold text-slate-700">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={newStaffName}
                      onChange={(e) => setNewStaffName(e.target.value)}
                      placeholder="e.g. Solomon Girma"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={newStaffEmail}
                      onChange={(e) => setNewStaffEmail(e.target.value)}
                      placeholder="e.g. solomon@company.et"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Phone Number *</label>
                    <input
                      type="tel"
                      required
                      value={newStaffPhone}
                      onChange={(e) => setNewStaffPhone(e.target.value)}
                      placeholder="e.g. +251 911 234 567"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Office Location / City</label>
                    <input
                      type="text"
                      value={newStaffLocation}
                      onChange={(e) => setNewStaffLocation(e.target.value)}
                      placeholder="e.g. Addis Ababa"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Role & Organization */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Role & Organization
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="font-semibold text-slate-700">System Role *</label>
                    <select
                      value={newStaffRole}
                      onChange={(e) => setNewStaffRole(e.target.value as any)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="hr_employee">HR Officer (Talent Reviewer)</option>
                      <option value="hr_admin">HR Administrator (Director)</option>
                      <option value="system_admin">System Administrator</option>
                      <option value="applicant">Candidate / Applicant</option>
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">
                      Employee / Staff ID {newStaffRole === 'applicant' ? '(Optional)' : ''}
                    </label>
                    <input
                      type="text"
                      value={newStaffEmployeeId}
                      onChange={(e) => setNewStaffEmployeeId(e.target.value)}
                      placeholder="e.g. EMP-014"
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  {newStaffRole !== 'applicant' && (
                    <>
                      <div>
                        <label className="font-semibold text-slate-700">Department *</label>
                        <select
                          required
                          value={newStaffDepartment}
                          onChange={(e) => setNewStaffDepartment(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                        >
                          {STAFF_DEPARTMENTS.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="font-semibold text-slate-700">Job Title / Position *</label>
                        <input
                          type="text"
                          required
                          value={newStaffJobTitle}
                          onChange={(e) => setNewStaffJobTitle(e.target.value)}
                          placeholder="e.g. Senior HR Officer"
                          className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Section 3: Account Credentials */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Account Credentials
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="font-semibold text-slate-700">Initial Password *</label>
                    <div className="relative mt-1">
                      <input
                        type={showNewStaffPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={newStaffPassword}
                        onChange={(e) => setNewStaffPassword(e.target.value)}
                        placeholder="Min. 6 characters"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 pr-9 text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewStaffPassword((v) => !v)}
                        className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                        tabIndex={-1}
                        aria-label={showNewStaffPassword ? 'Hide password' : 'Show password'}
                      >
                        {showNewStaffPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700">Confirm Password *</label>
                    <input
                      type={showNewStaffPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newStaffConfirmPassword}
                      onChange={(e) => setNewStaffConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className={`mt-1 w-full rounded-xl border px-3 py-2 text-slate-900 focus:outline-none ${
                        newStaffConfirmPassword && newStaffConfirmPassword !== newStaffPassword
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-slate-300 focus:border-blue-600'
                      }`}
                    />
                    {newStaffConfirmPassword && newStaffConfirmPassword !== newStaffPassword && (
                      <p className="mt-1 text-[11px] text-rose-600">Passwords do not match</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateStaffModal(false)}
                  className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={staffActionLoading}
                  className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {staffActionLoading ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit User Profile & Role */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-blue-600 px-6 py-4 text-white">
              <div className="flex items-center gap-2.5">
                <Edit className="h-5 w-5 text-blue-200" />
                <div>
                  <h3 className="text-sm font-bold leading-tight">Edit User Profile</h3>
                  <p className="text-[11px] text-blue-200/90">Update contact details, role, and account status</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1 text-blue-200 hover:bg-white/10 hover:text-white transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditUser} className="overflow-y-auto p-6 space-y-4 text-xs">
              {editUserError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {editUserError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editUserName}
                    onChange={(e) => setEditUserName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={editUserEmail}
                    onChange={(e) => setEditUserEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Phone Number</label>
                  <input
                    type="tel"
                    value={editUserPhone}
                    onChange={(e) => setEditUserPhone(e.target.value)}
                    placeholder="e.g. +251 911 234 567"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Office Location / City</label>
                  <input
                    type="text"
                    value={editUserLocation}
                    onChange={(e) => setEditUserLocation(e.target.value)}
                    placeholder="e.g. Addis Ababa"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">System Role *</label>
                  <select
                    value={editUserRole}
                    onChange={(e) => setEditUserRole(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="system_admin">System Administrator</option>
                    <option value="hr_admin">HR Administrator (Director)</option>
                    <option value="hr_employee">HR Officer (Talent Reviewer)</option>
                    <option value="applicant">Candidate / Applicant</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Account Status</label>
                  <select
                    value={editUserStatus}
                    onChange={(e) => setEditUserStatus(e.target.value as 'Active' | 'Inactive')}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Employee / Staff ID</label>
                  <input
                    type="text"
                    value={editUserEmployeeId}
                    onChange={(e) => setEditUserEmployeeId(e.target.value)}
                    placeholder="e.g. EMP-014"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
                {editUserRole !== 'applicant' && (
                  <>
                    <div>
                      <label className="font-semibold text-slate-700">Department</label>
                      <select
                        value={editUserDepartment}
                        onChange={(e) => setEditUserDepartment(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {STAFF_DEPARTMENTS.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="font-semibold text-slate-700">Job Title / Position</label>
                      <input
                        type="text"
                        value={editUserJobTitle}
                        onChange={(e) => setEditUserJobTitle(e.target.value)}
                        placeholder="e.g. Senior HR Officer"
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editUserLoading}
                  className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {editUserLoading ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reset User Password */}
      {resettingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="bg-amber-600 px-6 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                <h3 className="font-bold">Reset User Password in DB</h3>
              </div>
              <button onClick={() => setResettingUser(null)} className="text-amber-200 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleResetPassword} className="p-6 space-y-4 text-xs">
              <div className="rounded-xl bg-amber-50 p-3 text-amber-900 border border-amber-200">
                <p className="font-bold">Target User: {resettingUser.fullName}</p>
                <p className="text-[11px] text-amber-800">{resettingUser.email} • Role: {resettingUser.role}</p>
              </div>

              <div>
                <label className="font-bold text-slate-700">New Password *</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={newPasswordVal}
                  onChange={(e) => setNewPasswordVal(e.target.value)}
                  placeholder="e.g. admin123"
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:border-amber-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResettingUser(null)}
                  className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetLoading || !newPasswordVal}
                  className="rounded-xl bg-amber-600 px-5 py-2 font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                >
                  {resetLoading ? 'Resetting...' : 'Update Password in DB'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Vacancy */}
      {editingVacancy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-blue-200 bg-blue-600 px-6 py-4 text-white">
              <div className="flex items-center gap-2">
                <Briefcase className="h-5 w-5 text-blue-200" />
                <h3 className="font-bold">Edit Vacancy in Database</h3>
              </div>
              <button onClick={() => setEditingVacancy(null)} className="text-blue-200 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSaveEditVacancy} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold text-slate-700">Job Title *</label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Department *</label>
                  <select
                    value={editDept}
                    onChange={(e) => setEditDept(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none font-semibold"
                  >
                    <option value="Technology & IT">Technology & IT</option>
                    <option value="Banking & Finance">Banking & Finance</option>
                    <option value="NGO & Development">NGO & Development</option>
                    <option value="Marketing & Sales">Marketing & Sales</option>
                    <option value="Engineering & Operations">Engineering & Operations</option>
                    <option value="Healthcare & Medical">Healthcare & Medical</option>
                    <option value="Human Resources">Human Resources</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Location in Ethiopia *</label>
                  <input
                    type="text"
                    required
                    value={editLocation}
                    onChange={(e) => setEditLocation(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Employment Type *</label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none font-semibold"
                  >
                    <option value="Full-time">Full-time</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                    <option value="Remote">Remote</option>
                    <option value="Internship">Internship</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Experience Level *</label>
                  <input
                    type="text"
                    required
                    value={editExpLevel}
                    onChange={(e) => setEditExpLevel(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="col-span-1 md:col-span-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3 space-y-2">
                  <label className="font-bold text-slate-800 block text-xs">Salary & Budget Negotiations (ETB)</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500 font-semibold block">Minimum Monthly Salary</span>
                      <input
                        type="number"
                        value={editMinSalary}
                        onChange={(e) => setEditMinSalary(e.target.value)}
                        placeholder="e.g. 40000"
                        className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 font-semibold block">Maximum Monthly Salary</span>
                      <input
                        type="number"
                        value={editMaxSalary}
                        onChange={(e) => setEditMaxSalary(e.target.value)}
                        placeholder="e.g. 65000"
                        className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 font-semibold block">Custom Salary Display Text</span>
                    <input
                      type="text"
                      value={editSalary}
                      onChange={(e) => setEditSalary(e.target.value)}
                      placeholder="e.g. 40,000 - 65,000 ETB / month"
                      className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="editIsNegotiableBox"
                      checked={editIsNegotiable}
                      onChange={(e) => setEditIsNegotiable(e.target.checked)}
                      className="h-4 w-4 rounded text-blue-600 focus:ring-blue-600"
                    />
                    <label htmlFor="editIsNegotiableBox" className="text-xs font-semibold text-slate-700 cursor-pointer">
                      Salary is negotiable based on candidate qualifications
                    </label>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Application Deadline</label>
                  <input
                    type="date"
                    value={editDeadline}
                    onChange={(e) => setEditDeadline(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Vacancy Status in Database *</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as any)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none font-semibold"
                  >
                    <option value="Open">Open (Active & Receiving Applications)</option>
                    <option value="Closed">Closed (Hidden from public applications)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Job Description *</label>
                <textarea
                  rows={3}
                  required
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Candidate Requirements & Qualifications *</label>
                <textarea
                  rows={3}
                  required
                  value={editRequirements}
                  onChange={(e) => setEditRequirements(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingVacancy(null)}
                  className="rounded-lg px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editVacLoading}
                  className="rounded-lg bg-blue-600 px-5 py-2 font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
                >
                  {editVacLoading ? 'Saving...' : 'Save Vacancy Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Application Data */}
      {editingApplication && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-blue-200 bg-blue-600 px-6 py-4 text-white">
              <div className="flex items-center gap-2">
                <Edit className="h-5 w-5 text-blue-200" />
                <h3 className="font-bold">Edit Candidate Application in Database</h3>
              </div>
              <button onClick={() => setEditingApplication(null)} className="text-blue-200 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSaveEditApplication} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold text-slate-700">Applicant Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editAppName}
                    onChange={(e) => setEditAppName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Applicant Email Address *</label>
                  <input
                    type="email"
                    required
                    value={editAppEmail}
                    onChange={(e) => setEditAppEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Applicant Telephone *</label>
                  <input
                    type="text"
                    required
                    value={editAppPhone}
                    onChange={(e) => setEditAppPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Department</label>
                  <input
                    type="text"
                    value={editAppDept}
                    onChange={(e) => setEditAppDept(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div className="col-span-1 md:col-span-2 rounded-xl border border-blue-100 bg-blue-50/50 p-3 space-y-2.5">
                  <span className="font-bold text-slate-800 block text-xs">Candidate Compensation & Availability</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="font-semibold text-slate-700 text-[11px]">Expected Monthly Salary (ETB)</label>
                      <input
                        type="text"
                        value={editExpectedSalary}
                        onChange={(e) => setEditExpectedSalary(e.target.value)}
                        placeholder="e.g. 55,000 ETB / month"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 focus:border-blue-600 focus:outline-none text-xs"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 text-[11px]">Salary Negotiation Preference</label>
                      <select
                        value={editSalaryPref}
                        onChange={(e) => setEditSalaryPref(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 focus:border-blue-600 focus:outline-none text-xs"
                      >
                        <option value="Negotiable">Negotiable</option>
                        <option value="Open to discussion">Open to discussion</option>
                        <option value="Non-negotiable">Non-negotiable</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 text-[11px]">Notice Period / Earliest Start</label>
                      <select
                        value={editNoticePeriod}
                        onChange={(e) => setEditNoticePeriod(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 focus:border-blue-600 focus:outline-none text-xs"
                      >
                        <option value="Immediate">Immediate</option>
                        <option value="1 Week">1 Week</option>
                        <option value="2 Weeks">2 Weeks</option>
                        <option value="1 Month">1 Month</option>
                        <option value="Negotiable">Negotiable</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 text-[11px]">Current Employment Status</label>
                      <select
                        value={editEmploymentStatus}
                        onChange={(e) => setEditEmploymentStatus(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 focus:border-blue-600 focus:outline-none text-xs"
                      >
                        <option value="Active Candidate">Active Candidate</option>
                        <option value="Employed (Looking)">Employed (Looking)</option>
                        <option value="Immediately Available">Immediately Available</option>
                        <option value="Notice Period Active">Notice Period Active</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="checkbox"
                      id="editIsSalaryNegotiableBox"
                      checked={editIsSalaryNegotiable}
                      onChange={(e) => setEditIsSalaryNegotiable(e.target.checked)}
                      className="h-4 w-4 rounded text-blue-600 focus:ring-blue-600"
                    />
                    <label htmlFor="editIsSalaryNegotiableBox" className="text-xs font-semibold text-slate-700 cursor-pointer">
                      Candidate is open to salary negotiations
                    </label>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Hiring Stage Status *</label>
                  <select
                    value={editAppStatus}
                    onChange={(e) => setEditAppStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Submitted">Submitted</option>
                    <option value="Under Review">Under Review</option>
                    <option value="Verification Pending">Verification Pending</option>
                    <option value="Verified">Verified</option>
                    <option value="Shortlisted">Shortlisted</option>
                    <option value="Interview">Interview</option>
                    <option value="Accepted">Accepted / Hired</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Verification Status *</label>
                  <select
                    value={editAppVerifStatus}
                    onChange={(e) => setEditAppVerifStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Verified">Verified</option>
                    <option value="Flagged">Flagged</option>
                    <option value="Rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Verification Score (0-100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editAppVerifScore}
                    onChange={(e) => setEditAppVerifScore(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700">Recruiter Rating (1-5)</label>
                  <select
                    value={editAppRating}
                    onChange={(e) => setEditAppRating(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value={0}>No Rating</option>
                    <option value={1}>1 Star</option>
                    <option value={2}>2 Stars</option>
                    <option value={3}>3 Stars</option>
                    <option value={4}>4 Stars</option>
                    <option value={5}>5 Stars</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Internal Evaluation Notes</label>
                <textarea
                  rows={2}
                  value={editAppNotes}
                  onChange={(e) => setEditAppNotes(e.target.value)}
                  placeholder="Internal administrator/recruiter notes..."
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700">Candidate Statement / Cover Letter</label>
                <textarea
                  rows={3}
                  value={editAppCoverLetter}
                  onChange={(e) => setEditAppCoverLetter(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingApplication(null)}
                  className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editAppLoading}
                  className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {editAppLoading ? 'Saving...' : 'Save Application Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Edit Document in Database */}
      {editingDocument && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-blue-200 bg-blue-600 px-6 py-4 text-white">
              <div className="flex items-center gap-2">
                <FileCheck className="h-5 w-5 text-blue-200" />
                <h3 className="font-bold">Edit Document Record in DB</h3>
              </div>
              <button onClick={() => setEditingDocument(null)} className="text-blue-200 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSaveEditDocument} className="p-6 space-y-4 text-xs">
              <div className="rounded-xl bg-slate-50 p-3 text-slate-700 border border-slate-200">
                <div className="font-bold text-slate-900">{editingDocument.file_name || editingDocument.fileName}</div>
                <div className="text-[11px] text-slate-500 font-mono">ID: {editingDocument.id}</div>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Document Type *</label>
                <select
                  value={editDocType}
                  onChange={(e) => setEditDocType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Resume">Resume / CV</option>
                  <option value="Degree Certificate">Degree Certificate</option>
                  <option value="Experience Letter">Experience Letter</option>
                  <option value="ID Proof">ID Proof / Passport</option>
                  <option value="Other">Other Certificate</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Verification Status in DB *</label>
                <select
                  value={editDocStatus}
                  onChange={(e) => setEditDocStatus(e.target.value as any)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-2.5 font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Verified">Verified (Accredited)</option>
                  <option value="Pending">Pending (Awaiting Audit)</option>
                  <option value="Flagged">Flagged (Discrepancy Detected)</option>
                  <option value="Rejected">Rejected (Invalid Document)</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700">Verification Audit Comment</label>
                <textarea
                  rows={2}
                  value={editDocComment}
                  onChange={(e) => setEditDocComment(e.target.value)}
                  placeholder="e.g. Verified official university stamp & transcripts..."
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingDocument(null)}
                  className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editDocLoading}
                  className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {editDocLoading ? 'Saving...' : 'Save Document Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: View Raw Database Record JSON */}
      {rawRecordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-slate-900 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div className="flex items-center gap-2">
                <Code className="h-5 w-5 text-blue-400" />
                <h3 className="font-bold text-sm">{rawRecordModal.title}</h3>
              </div>
              <button onClick={() => setRawRecordModal(null)} className="text-slate-400 hover:text-white">✕</button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 font-mono text-xs">
              <pre className="whitespace-pre-wrap rounded-xl bg-slate-950 p-4 text-emerald-400 border border-slate-800">
                {JSON.stringify(rawRecordModal.data, null, 2)}
              </pre>
            </div>

            <div className="border-t border-slate-800 px-6 py-3 flex justify-between items-center bg-slate-950">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify(rawRecordModal.data, null, 2));
                  setStatusMessage({ text: 'Raw record JSON copied to clipboard!', type: 'success' });
                }}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Copy JSON</span>
              </button>
              <button
                onClick={() => setRawRecordModal(null)}
                className="rounded-lg bg-slate-800 px-4 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: In-App Confirmation Dialog (100% reliable on all browsers & iframes) */}
      {confirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 border-b border-rose-100 bg-rose-50 px-6 py-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">{confirmModal.title}</h3>
                <p className="text-xs text-rose-700">Permanent Action Warning</p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmModal.message}
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmModal.onConfirm}
                  className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700 shadow-xs"
                >
                  {confirmModal.confirmLabel || 'Yes, Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Modal: Online Written Exam Review & Score Visibility */}
      {reviewingExamApp && (
        <ExamReviewModal
          application={reviewingExamApp}
          vacancy={vacancies.find((v) => v.id === reviewingExamApp.vacancyId) || null}
          onClose={() => setReviewingExamApp(null)}
          onVisibilityChanged={() => loadData()}
        />
      )}

      {/* Modal: System Admin Upload / Manage Written Exam Questions */}
      {managingExamVacancy && (
        <ExamQuestionsManagerModal
          vacancy={managingExamVacancy}
          onClose={() => setManagingExamVacancy(null)}
          onSaved={(savedCount) => {
            const savedVac = managingExamVacancy;
            setStatusMessage({
              text:
                savedCount && savedCount > 0
                  ? `Written exam (${savedCount} questions) published for "${savedVac.title}". Click "Start Exam" to display it.`
                  : `Written exam questions & result visibility saved for "${savedVac.title}".`,
              type: 'success',
            });
            setLastPublishedExamVacancy(savedCount && savedCount > 0 ? savedVac : null);
            loadData();
          }}
        />
      )}

      {/* Modal: Preview / Display Uploaded Exam */}
      {previewExamVacancy && (
        <OnlineExamModal
          application={{
            id: `preview-${previewExamVacancy.id}`,
            vacancyId: previewExamVacancy.id,
            applicantId: 'admin-preview',
            applicantName: currentUser?.fullName || 'Exam Preview',
            applicantEmail: currentUser?.email || '',
            applicantPhone: '',
            status: 'Submitted',
            verificationStatus: 'Pending',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            vacancyTitle: previewExamVacancy.title,
          }}
          vacancy={previewExamVacancy}
          previewMode
          onClose={() => setPreviewExamVacancy(null)}
        />
      )}
    </WorkspaceShell>
  );
};
