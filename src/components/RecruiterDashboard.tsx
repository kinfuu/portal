import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { Application, User, Vacancy, isVacancyClosed } from '../types';
import {
  Users,
  Briefcase,
  CheckCircle2,
  Clock,
  Search,
  Filter,
  FileText,
  FileSpreadsheet,
  Eye,
  RefreshCw,
  Phone,
  Mail,
  Download,
  Star,
  PlusCircle,
  UserPlus,
  Trash2,
  LogOut,
  ShieldCheck,
  Building,
  Calendar,
  AlertTriangle,
  Lock,
  EyeOff,
  Award,
  CheckCircle,
} from 'lucide-react';
import { ApplicationDetailModal } from './ApplicationDetailModal';
import { CreateVacancyModal } from './CreateVacancyModal';
import { ExportClosedApplicantsModal } from './ExportClosedApplicantsModal';
import { ExamReviewModal } from './ExamReviewModal';
import { exportClosedApplicantsToExcel, exportClosedApplicantsToWord } from '../utils/exportClosedVacancies';
import { formatDeadline, getDeadlineBadge } from './CandidatePortal';

interface RecruiterDashboardProps {
  currentUser: User;
  onLogout?: () => void;
  onPreviewPublicPortal?: () => void;
}

export const RecruiterDashboard: React.FC<RecruiterDashboardProps> = ({
  currentUser,
  onLogout,
  onPreviewPublicPortal,
}) => {
  const isHrAdmin = currentUser.role === 'hr_admin' || currentUser.role === 'system_admin';

  const [activeTab, setActiveTab] = useState<'pipeline' | 'vacancies' | 'team'>('pipeline');
  const [metrics, setMetrics] = useState<any>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [teamMembers, setTeamMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [reviewingExamApp, setReviewingExamApp] = useState<Application | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [showCreateVacancy, setShowCreateVacancy] = useState(false);
  const [showAddTeamModal, setShowAddTeamModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [confirmDeleteVacancy, setConfirmDeleteVacancy] = useState<Vacancy | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // New team member state
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [newMemberJobTitle, setNewMemberJobTitle] = useState('HR Recruitment Officer');
  const [newMemberEmployeeId, setNewMemberEmployeeId] = useState('');
  const [newMemberLocation, setNewMemberLocation] = useState('');
  const [newMemberPassword, setNewMemberPassword] = useState('');
  const [newMemberConfirmPassword, setNewMemberConfirmPassword] = useState('');
  const [showMemberPassword, setShowMemberPassword] = useState(false);
  const [newMemberError, setNewMemberError] = useState<string | null>(null);
  const [memberLoading, setMemberLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');

  const loadDashboard = async () => {
    try {
      setLoading(true);
      const [metricsData, appsData, vacsData] = await Promise.all([
        api.getRecruiterMetrics(),
        api.getApplications({
          search: search || undefined,
          status: statusFilter !== 'All' ? statusFilter : undefined,
          department: deptFilter !== 'All' ? deptFilter : undefined,
        }),
        api.getVacancies({ includeExpired: true }),
      ]);
      setMetrics(metricsData);
      setApplications(appsData);
      setVacancies(vacsData);

      if (isHrAdmin) {
        const usersData = await api.getUsers({ role: 'hr_employee' });
        setTeamMembers(usersData);
      }
    } catch (err: any) {
      console.error('Failed to load recruiter data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [statusFilter, deptFilter, activeTab]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadDashboard();
  };

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewMemberError(null);
    setActionNotice(null);

    const trimmedPhone = newMemberPhone.trim();
    if (!/^[+\d\s()-]{7,25}$/.test(trimmedPhone)) {
      setNewMemberError('Please enter a valid phone number (e.g. +251 911 234 567).');
      return;
    }
    if (newMemberPassword.length < 6) {
      setNewMemberError('Password must be at least 6 characters long.');
      return;
    }
    if (newMemberPassword !== newMemberConfirmPassword) {
      setNewMemberError('Passwords do not match.');
      return;
    }

    setMemberLoading(true);
    try {
      await api.createUser({
        email: newMemberEmail.trim(),
        fullName: newMemberName.trim(),
        password: newMemberPassword,
        role: 'hr_employee',
        phone: trimmedPhone,
        department: 'Human Resources',
        jobTitle: newMemberJobTitle.trim() || 'HR Recruitment Officer',
        employeeId: newMemberEmployeeId.trim() || undefined,
        location: newMemberLocation.trim() || undefined,
        status: 'Active',
      });
      setActionNotice({ text: `HR Officer "${newMemberName.trim()}" added to team.`, type: 'success' });
      setShowAddTeamModal(false);
      setNewMemberEmail('');
      setNewMemberName('');
      setNewMemberPhone('');
      setNewMemberJobTitle('HR Recruitment Officer');
      setNewMemberEmployeeId('');
      setNewMemberLocation('');
      setNewMemberPassword('');
      setNewMemberConfirmPassword('');
      setShowMemberPassword(false);
      loadDashboard();
    } catch (err: any) {
      const msg = err.message || 'Failed to add HR employee';
      setNewMemberError(msg);
      setActionNotice({ text: msg, type: 'error' });
    } finally {
      setMemberLoading(false);
    }
  };

  const handleDeleteVacancy = (vac: Vacancy) => {
    setConfirmDeleteVacancy(vac);
  };

  const executeDeleteVacancy = async () => {
    if (!confirmDeleteVacancy) return;
    setDeleteLoading(true);
    try {
      await api.deleteVacancy(confirmDeleteVacancy.id);
      setActionNotice({ text: `Vacancy "${confirmDeleteVacancy.title}" deleted.`, type: 'success' });
      setConfirmDeleteVacancy(null);
      loadDashboard();
    } catch (err: any) {
      setActionNotice({ text: err.message || 'Failed to delete vacancy', type: 'error' });
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleToggleCloseVacancy = async (vac: Vacancy) => {
    try {
      const isCurrentlyClosed = isVacancyClosed(vac);
      const newStatus = isCurrentlyClosed ? 'Open' : 'Closed';
      await api.updateVacancy(vac.id, {
        status: newStatus,
        deadline: newStatus === 'Closed' ? new Date(Date.now() - 86400000).toISOString() : new Date(Date.now() + 30 * 86400000).toISOString(),
      });
      setActionNotice({
        text: `Vacancy "${vac.title}" is now marked as ${newStatus}.`,
        type: 'success',
      });
      loadDashboard();
    } catch (err: any) {
      setActionNotice({ text: err.message || 'Failed to update vacancy status', type: 'error' });
    }
  };

  const handleApproveApplicant = async (app: Application) => {
    try {
      setApprovingId(app.id);
      await api.approveApplication(app.id);
      setActionNotice({
        text: `HR Director approved "${app.applicantName}" after passing all written exams.`,
        type: 'success',
      });
      loadDashboard();
    } catch (err: any) {
      setActionNotice({ text: err.message || 'Failed to approve applicant', type: 'error' });
    } finally {
      setApprovingId(null);
    }
  };

  const statusColors: Record<string, string> = {
    Submitted: 'bg-slate-100 text-slate-700 border-slate-200',
    'Under Review': 'bg-blue-50 text-blue-700 border-blue-200',
    Shortlisted: 'bg-purple-50 text-purple-700 border-purple-200',
    Interview: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    Accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Hired: 'bg-teal-50 text-teal-800 border-teal-200',
    Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <div className="space-y-6">
      {/* Clean Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold text-emerald-800">
            {currentUser.role === 'hr_admin' ? 'HR Director' : 'HR Officer'}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
            Hiring & Applications
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {currentUser.role === 'hr_admin'
              ? 'Manage job postings, review applications, and coordinate your hiring team.'
              : 'Review candidate profiles, verify resumes, and update application stages.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onPreviewPublicPortal && (
            <button
              onClick={onPreviewPublicPortal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Eye className="h-3.5 w-3.5" />
              Portal View
            </button>
          )}

          <button
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>

          <button
            onClick={() => setShowExportModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            title="Export closed vacancies applicant report to Excel and Word"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Closed Report</span>
          </button>

          {isHrAdmin && (
            <button
              onClick={() => setShowCreateVacancy(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 transition"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              Post Vacancy
            </button>
          )}
        </div>
      </div>

      {/* Global Status Banner */}
      {actionNotice && (
        <div
          className={`flex items-center justify-between rounded-xl p-3.5 text-xs font-semibold ${
            actionNotice.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
              : 'bg-rose-50 text-rose-900 border border-rose-200'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button onClick={() => setActionNotice(null)} className="text-slate-400 hover:text-slate-600">
            ✕
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 pb-3 gap-1.5">
        <button
          onClick={() => setActiveTab('pipeline')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition tabular-nums ${
            activeTab === 'pipeline'
              ? 'bg-emerald-800 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Applications ({applications.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('vacancies')}
          className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition tabular-nums ${
            activeTab === 'vacancies'
              ? 'bg-emerald-800 text-white'
              : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <Briefcase className="h-3.5 w-3.5" />
          <span>Vacancies ({vacancies.length})</span>
        </button>

        {isHrAdmin && (
          <button
            onClick={() => setActiveTab('team')}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition tabular-nums ${
              activeTab === 'team'
                ? 'bg-emerald-800 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>HR Team ({teamMembers.length})</span>
          </button>
        )}
      </div>

      {/* KPI Stats Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Active Vacancies</span>
            <Briefcase className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {metrics?.stats?.totalVacancies ?? vacancies.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Total postings</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Applications</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {applications.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Received candidates</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Under Review</span>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {applications.filter((a) => a.status === 'Under Review' || a.status === 'Submitted').length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Pending decision</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Shortlisted</span>
            <CheckCircle2 className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {applications.filter((a) => a.status === 'Shortlisted' || a.status === 'Interview').length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">Interview & qualified</div>
        </div>
      </div>

      {/* Tab 1: Applications Pipeline */}
      {activeTab === 'pipeline' && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
          {/* Filter bar */}
          <div className="border-b border-slate-200 bg-slate-50/70 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-[240px] max-w-md">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search candidate name, email, or Ethiopian phone..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                />
              </form>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 font-semibold">Department:</span>
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 shadow-2xs focus:border-emerald-600 focus:outline-none"
                >
                  <option value="All">All Departments</option>
                  <option value="Technology & IT">Technology & IT</option>
                  <option value="Banking & Finance">Banking & Finance</option>
                  <option value="NGO & Development">NGO & Development</option>
                  <option value="Marketing & Sales">Marketing & Sales</option>
                  <option value="Engineering & Operations">Engineering & Operations</option>
                  <option value="Healthcare & Medical">Healthcare & Medical</option>
                  <option value="Human Resources">Human Resources</option>
                  <option value="Accounting & Audit">Accounting & Audit</option>
                  <option value="Legal & Compliance">Legal & Compliance</option>
                  <option value="Supply Chain & Logistics">Supply Chain & Logistics</option>
                </select>

                <span className="text-slate-500 font-semibold ml-1">Stage:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 shadow-2xs focus:border-emerald-600 focus:outline-none"
                >
                  <option value="All">All Application Stages</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Shortlisted">Shortlisted</option>
                  <option value="Interview">Interview</option>
                  <option value="Accepted">Accepted / Hired</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>
            </div>
          </div>

          {/* Closed Vacancies Dossier Export Banner */}
          {vacancies.some((v) => isVacancyClosed(v)) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-100 bg-emerald-50/80 px-5 py-3 text-xs text-emerald-950">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-700 text-white font-bold shadow-2xs">
                  <FileSpreadsheet className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-bold text-slate-900">
                    Closed Vacancies Dossier Available
                  </div>
                  <div className="text-[11px] text-emerald-800">
                    Export all applicants grouped by Position in place and sorted Alphabetically (A-Z) into Excel (.xlsx) & Word (.docx). Raw CV files excluded.
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowExportModal(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs hover:bg-emerald-800 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Open Dossier Exporter</span>
                </button>
              </div>
            </div>
          )}

          {/* Applications Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-5 py-3.5 font-bold">Candidate Info</th>
                  <th className="px-5 py-3.5 font-bold">Applied Vacancy</th>
                  <th className="px-5 py-3.5 font-bold">Resume / CV</th>
                  <th className="px-5 py-3.5 font-bold">Written Exam</th>
                  <th className="px-5 py-3.5 font-bold">Tracking Stage</th>
                  <th className="px-5 py-3.5 font-bold">HR Rating</th>
                  <th className="px-5 py-3.5 font-bold">Applied Date</th>
                  <th className="px-5 py-3.5 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-12 text-center text-slate-400">
                      No applications found matching the filter criteria.
                    </td>
                  </tr>
                ) : (
                  applications.map((app, idx) => {
                    const seqPadded = app.seqId || String(idx + 1).padStart(2, '0');
                    const code = app.appCode || `APP-${seqPadded}`;
                    return (
                      <tr key={app.id} className="hover:bg-slate-50/70 transition">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-emerald-100 text-emerald-900 font-mono font-bold text-[10px] px-2 py-0.5 shadow-2xs">
                              #{seqPadded} ({code})
                            </span>
                            <div className="font-bold text-slate-900">{app.applicantName}</div>
                          </div>
                          <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500">
                            <span className="flex items-center gap-1 font-mono">
                              <Mail className="h-3 w-3 text-slate-400" /> {app.applicantEmail}
                            </span>
                            <span className="flex items-center gap-1 font-mono">
                              <Phone className="h-3 w-3 text-slate-400" /> {app.applicantPhone}
                            </span>
                          </div>
                          {app.expectedSalary && (
                            <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                              <span className="font-bold text-emerald-800">Expected: {app.expectedSalary}</span>
                              <span className={`rounded px-1.5 py-0.2 text-[9px] font-bold ${
                                app.isSalaryNegotiable !== false
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}>
                                {app.salaryNegotiationPreference || (app.isSalaryNegotiable !== false ? 'Negotiable' : 'Fixed')}
                              </span>
                            </div>
                          )}
                        </td>

                      <td className="px-5 py-4">
                        <div className="font-semibold text-slate-800">{app.vacancyTitle}</div>
                        <div className="mt-1">
                          <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 border border-emerald-200">
                            {app.department || app.vacancyDepartment}
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        {app.documents && app.documents.length > 0 ? (
                          <div className="flex items-center gap-1.5">
                            <FileText className="h-4 w-4 text-emerald-600" />
                            <span className="font-medium text-slate-700 truncate max-w-[120px]">
                              {app.documents[0].fileName}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">No document</span>
                        )}
                      </td>

                      <td className="px-5 py-4">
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
                              className="text-[11px] font-semibold text-emerald-700 hover:underline flex items-center gap-1"
                            >
                              <Eye className="h-3 w-3" /> Inspect Exam
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 font-medium">Not Taken</span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-md border px-2.5 py-1 text-[11px] font-bold ${
                            statusColors[app.status] || 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {app.status}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1 text-amber-500">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-3.5 w-3.5 ${
                                star <= (app.recruiterRating || 0)
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-200'
                              }`}
                            />
                          ))}
                        </div>
                      </td>

                      <td className="px-5 py-4 text-slate-500 text-[11px]">
                        {new Date(app.createdAt).toLocaleDateString()}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {isHrAdmin &&
                            app.examStatus === 'Completed' &&
                            (app.examPercentage ?? app.examScore ?? 0) >= 60 &&
                            app.status !== 'Accepted' && (
                              <button
                                onClick={() => handleApproveApplicant(app)}
                                disabled={approvingId === app.id}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 transition shadow-2xs disabled:opacity-50"
                                title="HR Director Approval: Applicant passed all written exams"
                              >
                                <CheckCircle className="h-3.5 w-3.5" />
                                <span>{approvingId === app.id ? 'Approving...' : 'Approve'}</span>
                              </button>
                            )}
                          <button
                            onClick={() => setSelectedAppId(app.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition shadow-2xs"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Review & Score</span>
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
      )}

      {/* Tab 2: Vacancies List */}
      {activeTab === 'vacancies' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-800">
              Vacancies Postings ({vacancies.length})
            </h3>
            {isHrAdmin && (
              <button
                onClick={() => setShowCreateVacancy(true)}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Post Vacancy</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {vacancies.map((v, idx) => {
              const seqPadded = v.seqId || String(idx + 1).padStart(2, '0');
              const code = v.jobCode || `VAC-${seqPadded}`;
              return (
              <div key={v.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-md bg-emerald-800 px-2 py-0.5 text-[10px] font-mono font-bold text-white shadow-2xs">
                          #{seqPadded} ({code})
                        </span>
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                          {v.department}
                        </span>
                      </div>
                      <h4 className="mt-1.5 text-base font-bold text-slate-900">{v.title}</h4>
                      <p className="text-xs text-slate-500">{v.location} • {v.type}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 border border-slate-200">
                        {v.status}
                      </span>
                      {isVacancyClosed(v) ? (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-[9px] font-bold text-amber-800 border border-amber-200">
                          Closed / Archived in DB
                        </span>
                      ) : (
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-800 border border-emerald-200">
                          Active Public
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-slate-600 line-clamp-3">{v.description}</p>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
                    <div>
                      <span className="font-bold text-emerald-800">{v.salaryRange || 'Competitive ETB'}</span>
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

                  {/* Deadline on Vacancy Card */}
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
                    <span className="flex items-center gap-1.5 text-slate-600 font-medium">
                      <Calendar className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      <span>Deadline: <strong className="text-slate-900 font-bold">{formatDeadline(v.deadline)}</strong></span>
                    </span>
                    {getDeadlineBadge(v.deadline)}
                  </div>

                  {/* Closed Vacancy Export Strip */}
                  {isVacancyClosed(v) && (
                    <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
                      <div className="flex items-center justify-between text-[11px] mb-1.5">
                        <span className="font-bold text-emerald-950 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>Deadline Closed — Ready for Export</span>
                        </span>
                        <span className="text-[10px] text-emerald-800 font-semibold bg-emerald-100/70 px-1.5 py-0.2 rounded">
                          CV Excluded
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => exportClosedApplicantsToExcel(applications, vacancies, String(v.id))}
                          className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-emerald-700 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 transition shadow-2xs"
                          title="Download Excel spreadsheet of applicants for this closed position"
                        >
                          <FileSpreadsheet className="h-3 w-3" />
                          <span>Excel (.xlsx)</span>
                        </button>
                        <button
                          onClick={() => exportClosedApplicantsToWord(applications, vacancies, String(v.id))}
                          className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-blue-700 py-1.5 text-[11px] font-bold text-white hover:bg-blue-800 transition shadow-2xs"
                          title="Download Word dossier document for this closed position"
                        >
                          <FileText className="h-3 w-3" />
                          <span>Word (.docx)</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {isHrAdmin && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                        v.hideExamScore
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-slate-50 text-slate-600 border border-slate-200'
                      }`}
                      title="Result visibility is managed by System Admin"
                    >
                      {v.hideExamScore ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      <span>{v.hideExamScore ? 'Result Hidden (Admin)' : 'Result Visible (Admin)'}</span>
                    </span>

                    <button
                      onClick={() => handleToggleCloseVacancy(v)}
                      className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        isVacancyClosed(v)
                          ? 'text-emerald-700 hover:bg-emerald-50'
                          : 'text-amber-700 hover:bg-amber-50'
                      }`}
                      title={isVacancyClosed(v) ? 'Re-open this vacancy for applications' : 'Close this vacancy deadline now'}
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>{isVacancyClosed(v) ? 'Reopen Vacancy' : 'Close Vacancy'}</span>
                    </button>

                    <button
                      onClick={() => handleDeleteVacancy(v)}
                      className="flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* Tab 3: HR Team Management (HR Admin only) */}
      {activeTab === 'team' && isHrAdmin && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-800">HR Recruitment Team Members</h3>
              <p className="text-xs text-slate-500">Officers assigned to screen applications and evaluate candidates</p>
            </div>
            <button
              onClick={() => {
                setNewMemberError(null);
                setShowAddTeamModal(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-800"
            >
              <UserPlus className="h-4 w-4" />
              <span>Add HR Officer</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-bold">Officer & Staff ID</th>
                  <th className="px-5 py-3 font-bold">Contact</th>
                  <th className="px-5 py-3 font-bold">Position & Location</th>
                  <th className="px-5 py-3 font-bold">Assigned Since</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teamMembers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-slate-400">
                      No HR Officers registered yet. Click "Add HR Officer" to register staff.
                    </td>
                  </tr>
                ) : (
                  teamMembers.map((member) => (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-slate-900">{member.fullName}</div>
                        {member.employeeId && (
                          <div className="mt-0.5 font-mono text-[11px] text-emerald-700 tabular-nums">
                            {member.employeeId}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-mono text-[11px] text-slate-700">{member.email}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          {member.phone || '—'}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-800">{member.jobTitle || 'HR Recruitment Officer'}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {member.department || 'Human Resources'}
                          {member.location ? ` · ${member.location}` : ''}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 tabular-nums">
                        {member.createdAt ? new Date(member.createdAt).toLocaleDateString() : 'Active'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal: Application Review & Scoring */}
      {selectedAppId && (
        <ApplicationDetailModal
          applicationId={selectedAppId}
          onClose={() => setSelectedAppId(null)}
          onUpdate={() => loadDashboard()}
        />
      )}

      {/* Modal: Create Vacancy */}
      {showCreateVacancy && (
        <CreateVacancyModal
          onClose={() => setShowCreateVacancy(false)}
          onSuccess={() => {
            setShowCreateVacancy(false);
            loadDashboard();
          }}
        />
      )}

      {/* Modal: Add HR Employee */}
      {showAddTeamModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="bg-emerald-800 px-6 py-4 text-white">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold leading-tight">Register HR Recruitment Officer</h3>
                  <p className="text-[11px] text-emerald-100/90">Add contact info, job title, and sign-in credentials</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddTeamModal(false)}
                  className="text-emerald-200 hover:text-white"
                >
                  ✕
                </button>
              </div>
            </div>

            <form onSubmit={handleAddEmployee} className="overflow-y-auto p-6 space-y-4 text-xs">
              {newMemberError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {newMemberError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-bold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="e.g. Almaz Kebede"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Work Email *</label>
                  <input
                    type="email"
                    required
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    placeholder="name@company.et"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={newMemberPhone}
                    onChange={(e) => setNewMemberPhone(e.target.value)}
                    placeholder="e.g. +251 911 234 567"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Office Location / City</label>
                  <input
                    type="text"
                    value={newMemberLocation}
                    onChange={(e) => setNewMemberLocation(e.target.value)}
                    placeholder="e.g. Addis Ababa"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Job Title / Position *</label>
                  <input
                    type="text"
                    required
                    value={newMemberJobTitle}
                    onChange={(e) => setNewMemberJobTitle(e.target.value)}
                    placeholder="e.g. HR Recruitment Officer"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Employee / Staff ID</label>
                  <input
                    type="text"
                    value={newMemberEmployeeId}
                    onChange={(e) => setNewMemberEmployeeId(e.target.value)}
                    placeholder="e.g. EMP-018"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700">Initial Password *</label>
                  <div className="relative mt-1">
                    <input
                      type={showMemberPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newMemberPassword}
                      onChange={(e) => setNewMemberPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 pr-9 text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMemberPassword((v) => !v)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-700"
                      tabIndex={-1}
                    >
                      {showMemberPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-700">Confirm Password *</label>
                  <input
                    type={showMemberPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newMemberConfirmPassword}
                    onChange={(e) => setNewMemberConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className={`mt-1 w-full rounded-xl border px-3 py-2 text-slate-900 focus:outline-none ${
                      newMemberConfirmPassword && newMemberConfirmPassword !== newMemberPassword
                        ? 'border-rose-400 focus:border-rose-500'
                        : 'border-slate-300 focus:border-emerald-600'
                    }`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddTeamModal(false)}
                  className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={memberLoading}
                  className="rounded-xl bg-emerald-800 px-5 py-2 font-bold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {memberLoading ? 'Registering...' : 'Register HR Officer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete Vacancy In-App Confirmation */}
      {confirmDeleteVacancy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 border-b border-rose-100 bg-rose-50 px-6 py-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Vacancy</h3>
                <p className="text-xs text-rose-700">Permanent Action Warning</p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Are you sure you want to permanently delete vacancy <strong className="text-slate-900 font-bold">"{confirmDeleteVacancy.title}"</strong>? All submitted applicant submissions for this vacancy will also be deleted.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteVacancy(null)}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeDeleteVacancy}
                  disabled={deleteLoading}
                  className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-bold text-white hover:bg-rose-700 shadow-xs disabled:opacity-50"
                >
                  {deleteLoading ? 'Deleting...' : 'Yes, Delete Vacancy'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Export Closed Applicants to Excel & Word */}
      {showExportModal && (
        <ExportClosedApplicantsModal
          vacancies={vacancies}
          applications={applications}
          onClose={() => setShowExportModal(false)}
          onRefreshData={() => loadDashboard()}
        />
      )}

      {/* Modal: Online Written Exam Review & Score Visibility */}
      {reviewingExamApp && (
        <ExamReviewModal
          application={reviewingExamApp}
          vacancy={vacancies.find((v) => v.id === reviewingExamApp.vacancyId) || null}
          onClose={() => setReviewingExamApp(null)}
          onVisibilityChanged={() => loadDashboard()}
        />
      )}
    </div>
  );
};
