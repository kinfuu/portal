import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api';
import { Application, User, Vacancy, isVacancyClosed } from '../types';
import {
  Users,
  Briefcase,
  CheckCircle2,
  Search,
  FileText,
  FileSpreadsheet,
  Eye,
  RefreshCw,
  Star,
  Plus,
  UserPlus,
  Trash2,
  Calendar,
  AlertTriangle,
  Lock,
  EyeOff,
  CheckCircle,
  Monitor,
  UserCheck,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Home,
  LayoutDashboard,
} from 'lucide-react';
import { ApplicationDetailModal } from './ApplicationDetailModal';
import { CreateVacancyModal } from './CreateVacancyModal';
import { ExportClosedApplicantsModal } from './ExportClosedApplicantsModal';
import { ExamReviewModal } from './ExamReviewModal';
import { WorkspaceShell, WorkspaceNavItem, KpiProgressCard } from './WorkspaceShell';
import { TopCandidatesPanel } from './TopCandidatesPanel';
import { exportClosedApplicantsToExcel, exportClosedApplicantsToWord } from '../utils/exportClosedVacancies';
import { formatDeadline, getDeadlineBadge } from './CandidatePortal';

interface RecruiterDashboardProps {
  currentUser: User;
  onLogout?: () => void;
  onPreviewPublicPortal?: () => void;
  onGoHome?: () => void;
}

export const RecruiterDashboard: React.FC<RecruiterDashboardProps> = ({
  currentUser,
  onLogout,
  onPreviewPublicPortal,
  onGoHome,
}) => {
  const isHrAdmin = currentUser.role === 'hr_admin' || currentUser.role === 'system_admin';

  const [activeTab, setActiveTab] = useState<'pipeline' | 'vacancies' | 'team'>('pipeline');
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
  const [showFilters, setShowFilters] = useState(false);

  // Selection & pagination state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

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
      const [appsData, vacsData] = await Promise.all([
        api.getApplications({
          search: search || undefined,
          status: statusFilter !== 'All' ? statusFilter : undefined,
          department: deptFilter !== 'All' ? deptFilter : undefined,
        }),
        api.getVacancies({ includeExpired: true }),
      ]);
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

  useEffect(() => {
    setCurrentPage(1);
    setSelectedIds([]);
  }, [statusFilter, deptFilter, search, pageSize]);

  const handleSearchSubmit = () => {
    loadDashboard();
  };

  const filteredApplications = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return applications;
    return applications.filter((a) =>
      [a.applicantName, a.applicantEmail, a.applicantPhone, a.vacancyTitle, a.department, a.appCode]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q))
    );
  }, [applications, search]);

  const totalPages = Math.max(1, Math.ceil(filteredApplications.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const paginatedApplications = filteredApplications.slice(startIdx, startIdx + pageSize);

  const toggleSelectAll = () => {
    const pageIds = paginatedApplications.map((a) => String(a.id));
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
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
        deadline:
          newStatus === 'Closed'
            ? new Date(Date.now() - 86400000).toISOString()
            : new Date(Date.now() + 30 * 86400000).toISOString(),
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
        text: `Approved "${app.applicantName}" after passing all written exams.`,
        type: 'success',
      });
      loadDashboard();
    } catch (err: any) {
      setActionNotice({ text: err.message || 'Failed to approve applicant', type: 'error' });
    } finally {
      setApprovingId(null);
    }
  };

  // KPI counts
  const totalApps = applications.length;
  const screeningCount = applications.filter(
    (a) => a.status === 'Under Review' || a.status === 'Submitted' || a.status === 'Shortlisted'
  ).length;
  const interviewCount = applications.filter((a) => a.status === 'Interview').length;
  const hiredCount = applications.filter((a) => a.status === 'Accepted').length;
  const completedExamsCount = applications.filter((a) => a.examStatus === 'Completed').length;

  const stageStyles: Record<string, string> = {
    Submitted: 'bg-slate-100 text-slate-600',
    'Under Review': 'bg-blue-50 text-blue-700',
    Shortlisted: 'bg-violet-50 text-violet-700',
    Interview: 'bg-amber-50 text-amber-700',
    Accepted: 'bg-emerald-50 text-emerald-700',
    Hired: 'bg-emerald-50 text-emerald-700',
    Rejected: 'bg-rose-50 text-rose-700',
  };

  const primaryNav: WorkspaceNavItem[] = [
    {
      id: 'pipeline',
      label: 'Candidate Pipeline',
      icon: LayoutDashboard,
      count: totalApps,
      active: activeTab === 'pipeline',
      onClick: () => setActiveTab('pipeline'),
    },
    {
      id: 'vacancies',
      label: 'Jobs & Vacancies',
      icon: Briefcase,
      count: vacancies.length,
      active: activeTab === 'vacancies',
      onClick: () => setActiveTab('vacancies'),
    },
    ...(isHrAdmin
      ? [
          {
            id: 'team',
            label: 'HR Team',
            icon: Users,
            count: teamMembers.length,
            active: activeTab === 'team',
            onClick: () => setActiveTab('team'),
          } as WorkspaceNavItem,
        ]
      : []),
  ];

  const toolNav: WorkspaceNavItem[] = [
    {
      id: 'export',
      label: 'Closed Report',
      icon: FileSpreadsheet,
      onClick: () => setShowExportModal(true),
    },
    ...(onPreviewPublicPortal
      ? [
          {
            id: 'portal',
            label: 'Public Portal',
            icon: Eye,
            onClick: onPreviewPublicPortal,
          } as WorkspaceNavItem,
        ]
      : []),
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

  const pageMeta = {
    pipeline: {
      title: 'Candidate Pipeline',
      subtitle: 'Manage your candidates efficiently',
    },
    vacancies: {
      title: 'Jobs & Vacancies',
      subtitle: 'Create, monitor, and archive open positions',
    },
    team: {
      title: 'HR Team',
      subtitle: 'Coordinate recruitment officers and reviewers',
    },
  }[activeTab];

  const headerActions = (
    <>
      <button
        type="button"
        onClick={loadDashboard}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        <span>Refresh</span>
      </button>

      {isHrAdmin && activeTab === 'team' ? (
        <button
          type="button"
          onClick={() => {
            setNewMemberError(null);
            setShowAddTeamModal(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4.5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 transition whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add HR Officer</span>
        </button>
      ) : isHrAdmin ? (
        <button
          type="button"
          onClick={() => setShowCreateVacancy(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4.5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 transition whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Post Vacancy</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setShowExportModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4.5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700 transition whitespace-nowrap"
        >
          <FileSpreadsheet className="h-4 w-4" />
          <span>Closed Report</span>
        </button>
      )}
    </>
  );

  return (
    <WorkspaceShell
      currentUser={currentUser}
      roleLabel={currentUser.role === 'hr_admin' ? 'HR Director' : 'HR Officer'}
      pageTitle={pageMeta.title}
      pageSubtitle={pageMeta.subtitle}
      searchValue={search}
      searchPlaceholder="Search here..."
      onSearchChange={setSearch}
      onSearchSubmit={handleSearchSubmit}
      primaryNav={primaryNav}
      toolNav={toolNav}
      headerActions={headerActions}
      onBrandClick={onGoHome}
      onLogout={onLogout}
    >
      {/* Status Banner */}
      {actionNotice && (
        <div
          className={`flex items-center justify-between rounded-2xl px-4 py-3 text-xs font-semibold ${
            actionNotice.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
              : 'bg-rose-50 text-rose-800 border border-rose-200/80'
          }`}
        >
          <span>{actionNotice.text}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-slate-400 hover:text-slate-700 px-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* 4 Signature KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiProgressCard
          label="Applied Jobs"
          value={totalApps}
          icon={Briefcase}
          progress={totalApps > 0 ? Math.min(100, (totalApps / Math.max(totalApps, 20)) * 100) : 0}
          active={activeTab === 'pipeline' && statusFilter === 'All'}
          onClick={() => {
            setActiveTab('pipeline');
            setStatusFilter('All');
          }}
        />
        <KpiProgressCard
          label="Screening Round"
          value={screeningCount}
          icon={Monitor}
          progress={totalApps > 0 ? (screeningCount / totalApps) * 100 : 0}
          active={activeTab === 'pipeline' && statusFilter === 'Under Review'}
          onClick={() => {
            setActiveTab('pipeline');
            setStatusFilter('Under Review');
          }}
        />
        <KpiProgressCard
          label="Interview Scheduled"
          value={interviewCount}
          icon={Calendar}
          progress={totalApps > 0 ? (interviewCount / totalApps) * 100 : 0}
          active={activeTab === 'pipeline' && statusFilter === 'Interview'}
          onClick={() => {
            setActiveTab('pipeline');
            setStatusFilter('Interview');
          }}
        />
        <KpiProgressCard
          label="Hired Candidates"
          value={hiredCount}
          icon={UserCheck}
          progress={totalApps > 0 ? (hiredCount / totalApps) * 100 : 0}
          active={activeTab === 'pipeline' && statusFilter === 'Accepted'}
          onClick={() => {
            setActiveTab('pipeline');
            setStatusFilter('Accepted');
          }}
        />
      </div>

      {/* Tab 1: Candidate Pipeline (Table + Right Top Candidates Panel) */}
      {activeTab === 'pipeline' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_316px] items-start">
          <section className="surface-card rounded-2xl overflow-hidden flex flex-col">
            {/* Table Toolbar */}
            <div className="flex flex-col gap-3 p-5 pb-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-[17px] font-bold tracking-tight text-slate-900">
                  Candidate List
                </h2>
                <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 tabular-nums">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{completedExamsCount} exams completed</span>
                  {selectedIds.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-blue-600">{selectedIds.length} selected</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 sm:flex-none sm:w-60">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search here..."
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex h-8.5 w-8.5 items-center justify-center rounded-xl border transition ${
                    showFilters || statusFilter !== 'All' || deptFilter !== 'All'
                      ? 'border-blue-200 bg-[#EEF4FF] text-blue-600'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                  }`}
                  title="Toggle filters"
                  aria-label="Toggle filters"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Expandable Filter Row */}
            {showFilters && (
              <div className="flex flex-wrap items-center gap-2.5 border-y border-slate-100 bg-[#F8FAFD] px-5 py-3 text-xs">
                <select
                  value={deptFilter}
                  onChange={(e) => setDeptFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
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

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="All">All Stages</option>
                  <option value="Submitted">Submitted</option>
                  <option value="Under Review">Under Review</option>
                  <option value="Shortlisted">Shortlisted</option>
                  <option value="Interview">Interview</option>
                  <option value="Accepted">Accepted / Hired</option>
                  <option value="Rejected">Rejected</option>
                </select>

                {(deptFilter !== 'All' || statusFilter !== 'All' || search) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeptFilter('All');
                      setStatusFilter('All');
                      setSearch('');
                    }}
                    className="rounded-lg px-2.5 py-1.5 font-semibold text-blue-600 hover:bg-blue-50"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead>
                  <tr className="border-y border-slate-100 text-xs font-semibold text-slate-700">
                    <th className="w-11 py-3.5 pl-5 pr-2">
                      <input
                        type="checkbox"
                        checked={
                          paginatedApplications.length > 0 &&
                          paginatedApplications.every((a) => selectedIds.includes(String(a.id)))
                        }
                        onChange={toggleSelectAll}
                        aria-label="Select all candidates"
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </th>
                    <th className="px-3 py-3.5">Candidate Name</th>
                    <th className="px-3 py-3.5">Role</th>
                    <th className="px-3 py-3.5">Stage</th>
                    <th className="px-3 py-3.5">Exam Score</th>
                    <th className="px-3 py-3.5">Rating</th>
                    <th className="px-3 py-3.5">Applied On</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading && paginatedApplications.length === 0 ? (
                    [1, 2, 3, 4, 5].map((n) => (
                      <tr key={n}>
                        <td colSpan={8} className="px-5 py-4">
                          <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                        </td>
                      </tr>
                    ))
                  ) : paginatedApplications.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-5 py-12 text-center text-xs text-slate-500">
                        No applications found matching your current filters.
                      </td>
                    </tr>
                  ) : (
                    paginatedApplications.map((app) => {
                      const isChecked = selectedIds.includes(String(app.id));
                      const hasExam = app.examStatus === 'Completed';
                      const examPct = app.examPercentage ?? app.examScore ?? 0;

                      return (
                        <tr
                          key={app.id}
                          className={`transition-colors ${
                            isChecked ? 'bg-[#F1F6FF]' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td className="py-3.5 pl-5 pr-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectOne(String(app.id))}
                              aria-label={`Select ${app.applicantName}`}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                          </td>

                          <td className="px-3 py-3.5">
                            <button
                              type="button"
                              onClick={() => setSelectedAppId(app.id)}
                              className="text-left group"
                            >
                              <div className="font-semibold text-slate-900 group-hover:text-blue-600 transition">
                                {app.applicantName}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate max-w-[190px]">
                                {app.applicantEmail}
                              </div>
                            </button>
                          </td>

                          <td className="px-3 py-3.5">
                            <div className="font-medium text-slate-700 truncate max-w-[165px]">
                              {app.vacancyTitle}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate max-w-[165px]">
                              {app.department || app.vacancyDepartment}
                            </div>
                          </td>

                          <td className="px-3 py-3.5">
                            <span
                              className={`inline-flex items-center justify-center rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                                stageStyles[app.status] || 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {app.status}
                            </span>
                          </td>

                          <td className="px-3 py-3.5">
                            {hasExam ? (
                              <button
                                type="button"
                                onClick={() => setReviewingExamApp(app)}
                                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums transition ${
                                  examPct >= 60
                                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                }`}
                                title="Inspect exam answers & integrity report"
                              >
                                {examPct}%
                                {app.examHideScore && <EyeOff className="h-3 w-3 opacity-75" />}
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Pending</span>
                            )}
                          </td>

                          <td className="px-3 py-3.5">
                            <div className="flex items-center gap-0.5" aria-label={`Rating ${app.recruiterRating || 0} of 5`}>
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

                          <td className="px-3 py-3.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                            {new Date(app.createdAt).toLocaleDateString('en-US', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>

                          <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {isHrAdmin &&
                                hasExam &&
                                examPct >= 60 &&
                                app.status !== 'Accepted' && (
                                  <button
                                    type="button"
                                    onClick={() => handleApproveApplicant(app)}
                                    disabled={approvingId === app.id}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                  >
                                    <CheckCircle className="h-3 w-3" />
                                    <span>{approvingId === app.id ? '...' : 'Approve'}</span>
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => setSelectedAppId(app.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#EEF4FF] px-2.5 py-1.5 text-[11px] font-semibold text-blue-600 hover:bg-blue-100 transition"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Review</span>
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

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3.5 text-xs text-slate-500">
              <div className="flex items-center gap-2 tabular-nums">
                <span>Showing</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 bg-[#F8FAFD] px-2 py-1 text-xs font-semibold text-blue-600 focus:border-blue-500 focus:outline-none"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
                <span>
                  Rows | {filteredApplications.length === 0 ? 0 : startIdx + 1}-
                  {Math.min(startIdx + pageSize, filteredApplications.length)} of{' '}
                  {filteredApplications.length} Entries
                </span>
              </div>

              <div className="flex items-center gap-1.5 tabular-nums">
                <span className="mr-1">Page</span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg border border-slate-200 bg-[#F8FAFD] px-2 font-semibold text-slate-800">
                  {safePage}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                <span className="ml-1">of {totalPages}</span>
              </div>
            </div>
          </section>

          {/* Right Panel: Top Candidates (Real Data) */}
          <TopCandidatesPanel
            applications={applications}
            onSelectCandidate={(app) => setSelectedAppId(app.id)}
            onInspectExam={(app) => setReviewingExamApp(app)}
          />
        </div>
      )}

      {/* Tab 2: Vacancies List */}
      {activeTab === 'vacancies' && (
        <div className="space-y-4">
          {vacancies.some((v) => isVacancyClosed(v)) && (
            <div className="surface-card rounded-2xl flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <FileSpreadsheet className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    Closed Vacancies Report Ready
                  </div>
                  <div className="text-xs text-slate-500">
                    Export closed-position applicants sorted alphabetically into Excel (.xlsx) or Word (.docx).
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(true)}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
              >
                Open Exporter
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {vacancies.map((v, idx) => {
              const seqPadded = v.seqId || String(idx + 1).padStart(2, '0');
              const code = v.jobCode || `VAC-${seqPadded}`;
              const closed = isVacancyClosed(v);

              return (
                <div key={v.id} className="surface-card surface-card-hover rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono font-semibold text-blue-600">{code}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{v.department}</span>
                        </div>
                        <h3 className="mt-1.5 text-[15px] font-bold text-slate-900 truncate">
                          {v.title}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {v.location} · {v.type}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          closed
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {closed ? 'Closed' : 'Open'}
                      </span>
                    </div>

                    <p className="mt-3 text-xs text-slate-600 line-clamp-3 leading-relaxed">
                      {v.description}
                    </p>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                      <span className="font-semibold text-slate-800">
                        {v.salaryRange || 'Competitive ETB'}
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {v.applicantCount || 0} applicants
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                        <span>{formatDeadline(v.deadline)}</span>
                      </span>
                      {getDeadlineBadge(v.deadline)}
                    </div>

                    {closed && (
                      <div className="mt-3 flex items-center gap-2 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => exportClosedApplicantsToExcel(applications, vacancies, String(v.id))}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 transition"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          <span>Excel</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => exportClosedApplicantsToWord(applications, vacancies, String(v.id))}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-700 transition"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Word</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isHrAdmin && (
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                      <span className="text-[11px] font-medium text-slate-500 flex items-center gap-1">
                        {v.hideExamScore ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        {v.hideExamScore ? 'Scores hidden' : 'Scores visible'}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleCloseVacancy(v)}
                          className="rounded-lg px-2.5 py-1.5 font-semibold text-slate-600 hover:bg-slate-100 transition inline-flex items-center gap-1"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>{closed ? 'Reopen' : 'Close'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteVacancy(v)}
                          className="rounded-lg px-2 py-1.5 text-rose-600 hover:bg-rose-50 transition"
                          aria-label={`Delete ${v.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 3: HR Team Management */}
      {activeTab === 'team' && isHrAdmin && (
        <section className="surface-card rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
            <div>
              <h2 className="text-[17px] font-bold text-slate-900">HR Recruitment Team</h2>
              <p className="text-xs text-slate-500 mt-0.5">Officers assigned to screen applications and evaluate candidates</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setNewMemberError(null);
                setShowAddTeamModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add HR Officer</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-semibold text-slate-700">
                  <th className="px-5 py-3.5">Officer & Staff ID</th>
                  <th className="px-5 py-3.5">Contact</th>
                  <th className="px-5 py-3.5">Position & Location</th>
                  <th className="px-5 py-3.5">Assigned Since</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teamMembers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-10 text-center text-xs text-slate-500">
                      No HR Officers registered yet. Click &ldquo;Add HR Officer&rdquo; to register staff.
                    </td>
                  </tr>
                ) : (
                  teamMembers.map((member) => (
                    <tr key={member.id} className="hover:bg-slate-50/70 transition">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">{member.fullName}</div>
                        {member.employeeId && (
                          <div className="mt-0.5 font-mono text-[11px] text-blue-600 tabular-nums">
                            {member.employeeId}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-xs text-slate-700">{member.email}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                          {member.phone || '—'}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="font-medium text-slate-800">{member.jobTitle || 'HR Recruitment Officer'}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {member.department || 'Human Resources'}
                          {member.location ? ` · ${member.location}` : ''}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                        {member.createdAt ? new Date(member.createdAt).toLocaleDateString() : 'Active'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Register HR Recruitment Officer</h3>
                <p className="text-xs text-slate-500">Add contact info, job title, and sign-in credentials</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddTeamModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddEmployee} className="overflow-y-auto p-6 space-y-4 text-xs">
              {newMemberError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {newMemberError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="e.g. Almaz Kebede"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Work Email *</label>
                  <input
                    type="email"
                    required
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    placeholder="name@company.et"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={newMemberPhone}
                    onChange={(e) => setNewMemberPhone(e.target.value)}
                    placeholder="e.g. +251 911 234 567"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Office Location / City</label>
                  <input
                    type="text"
                    value={newMemberLocation}
                    onChange={(e) => setNewMemberLocation(e.target.value)}
                    placeholder="e.g. Addis Ababa"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Job Title / Position *</label>
                  <input
                    type="text"
                    required
                    value={newMemberJobTitle}
                    onChange={(e) => setNewMemberJobTitle(e.target.value)}
                    placeholder="e.g. HR Recruitment Officer"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Employee / Staff ID</label>
                  <input
                    type="text"
                    value={newMemberEmployeeId}
                    onChange={(e) => setNewMemberEmployeeId(e.target.value)}
                    placeholder="e.g. EMP-018"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 font-mono text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Initial Password *</label>
                  <div className="relative mt-1">
                    <input
                      type={showMemberPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newMemberPassword}
                      onChange={(e) => setNewMemberPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-9 text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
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
                  <label className="font-semibold text-slate-700">Confirm Password *</label>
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
                        : 'border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
                    }`}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddTeamModal(false)}
                  className="rounded-xl px-4 py-2 font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={memberLoading}
                  className="rounded-xl bg-blue-600 px-5 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {memberLoading ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete Vacancy Confirmation */}
      {confirmDeleteVacancy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center gap-3 border-b border-rose-100 bg-rose-50 px-6 py-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Vacancy</h3>
                <p className="text-xs text-rose-700">Permanent Action</p>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Are you sure you want to permanently delete vacancy{' '}
                <strong className="text-slate-900 font-bold">&ldquo;{confirmDeleteVacancy.title}&rdquo;</strong>?
                All submitted applications for this vacancy will also be deleted.
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteVacancy(null)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeDeleteVacancy}
                  disabled={deleteLoading}
                  className="rounded-xl bg-rose-600 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {deleteLoading ? 'Deleting...' : 'Delete Vacancy'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Export Closed Applicants */}
      {showExportModal && (
        <ExportClosedApplicantsModal
          vacancies={vacancies}
          applications={applications}
          onClose={() => setShowExportModal(false)}
          onRefreshData={() => loadDashboard()}
        />
      )}

      {/* Modal: Exam Review */}
      {reviewingExamApp && (
        <ExamReviewModal
          application={reviewingExamApp}
          vacancy={vacancies.find((v) => v.id === reviewingExamApp.vacancyId) || null}
          onClose={() => setReviewingExamApp(null)}
          onVisibilityChanged={() => loadDashboard()}
        />
      )}
    </WorkspaceShell>
  );
};
