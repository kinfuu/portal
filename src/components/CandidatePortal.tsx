import React, { useState, useEffect } from 'react';
import { Vacancy, Application, User, isVacancyClosed } from '../types';
import { api } from '../api';
import {
  MapPin,
  Clock,
  DollarSign,
  Search,
  CheckCircle,
  FileText,
  Building,
  Send,
  ArrowRight,
  Calendar,
  Award,
  EyeOff,
  PlayCircle,
  BookOpen,
  Lock
} from 'lucide-react';
import { ApplyModal } from './ApplyModal';
import { OnlineExamModal } from './OnlineExamModal';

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

export function getDeadlineBadge(deadlineStr?: string | null) {
  if (!deadlineStr) return null;
  try {
    const d = new Date(deadlineStr);
    const now = new Date();
    const diffDays = Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) {
      return (
        <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 border border-rose-200">
          Closed / Expired
        </span>
      );
    }
    if (diffDays <= 7) {
      return (
        <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
          Closing in {diffDays} {diffDays === 1 ? 'day' : 'days'}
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

interface CandidatePortalProps {
  currentUser: User | null;
  onOpenAuth: (pendingVacancy?: Vacancy, initialMode?: 'login' | 'register') => void;
  pendingVacancyToApply?: Vacancy | null;
  onClearPendingVacancy?: () => void;
}

export const CandidatePortal: React.FC<CandidatePortalProps> = ({
  currentUser,
  onOpenAuth,
  pendingVacancyToApply,
  onClearPendingVacancy,
}) => {
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [myApplications, setMyApplications] = useState<Application[]>([]);
  const [selectedVacancy, setSelectedVacancy] = useState<Vacancy | null>(null);
  const [applyingVacancy, setApplyingVacancy] = useState<Vacancy | null>(null);
  const [takingExamApp, setTakingExamApp] = useState<{ app: Application; vacancy: Vacancy } | null>(null);
  const [loading, setLoading] = useState(true);

  // Search & Filter
  const [search, setSearch] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [selectedCity, setSelectedCity] = useState('All');

  const [deadlineNotice, setDeadlineNotice] = useState<string | null>(null);

  // Trigger apply modal if pending vacancy was remembered across register/sign-in
  useEffect(() => {
    if (pendingVacancyToApply && currentUser) {
      if (isVacancyClosed(pendingVacancyToApply)) {
        setDeadlineNotice(`The application deadline for "${pendingVacancyToApply.title}" has closed. This position is no longer accepting applications.`);
      } else {
        setApplyingVacancy(pendingVacancyToApply);
      }
      if (onClearPendingVacancy) {
        onClearPendingVacancy();
      }
    }
  }, [pendingVacancyToApply, currentUser]);

  const loadData = async () => {
    try {
      setLoading(true);
      const [vacs, apps] = await Promise.all([
        api.getVacancies({
          search: search || undefined,
          department: selectedDept !== 'All' ? selectedDept : undefined,
          status: 'Open',
        }),
        currentUser?.role === 'applicant' ? api.getApplications() : Promise.resolve([]),
      ]);

      // Remove any vacancies whose deadline is passed or status is Closed from public view
      let filtered = vacs.filter((v) => !isVacancyClosed(v));

      if (selectedCity !== 'All') {
        filtered = filtered.filter((v) =>
          v.location.toLowerCase().includes(selectedCity.toLowerCase())
        );
      }

      setVacancies(filtered);
      setMyApplications(apps);

      // Keep current selection if still active, otherwise select first active or null
      if (filtered.length > 0) {
        if (!selectedVacancy || isVacancyClosed(selectedVacancy) || !filtered.some((v) => v.id === selectedVacancy.id)) {
          setSelectedVacancy(filtered[0]);
        }
      } else {
        setSelectedVacancy(null);
      }
    } catch (err: any) {
      console.error('Error fetching portal data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDept, selectedCity, currentUser]);

  // Auto-refresh applicant exam availability when returning to this tab
  useEffect(() => {
    if (currentUser?.role !== 'applicant' || takingExamApp) return;
    const handleFocus = () => {
      loadData();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [currentUser?.role, takingExamApp]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadData();
  };

  const departments = ['All', 'Technology & IT', 'Banking & Finance', 'NGO & Development', 'Marketing & Sales'];
  const cities = ['All', 'Addis Ababa', 'Hawassa', 'Dire Dawa', 'Bahir Dar'];

  const getApplicationForVacancy = (vacId: string) => {
    return myApplications.find((a) => a.vacancyId === vacId);
  };

  const openExamForApp = (app: Application) => {
    const v = vacancies.find((vac) => String(vac.id) === String(app.vacancyId)) || {
      id: app.vacancyId,
      title: app.vacancyTitle || 'Position',
      department: app.department || app.vacancyDepartment || 'General',
      hideExamScore: Boolean(app.examHideScore),
      examDurationMinutes: app.examDurationMinutes || 25,
      examPassingScore: app.examPassingScore || 60,
      examQuestionCount: app.examQuestionCount || 0,
    };
    setTakingExamApp({ app, vacancy: v as Vacancy });
  };

  const isAppliedApplicant = currentUser?.role === 'applicant' && myApplications.length > 0;

  if (loading && currentUser?.role === 'applicant' && myApplications.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-2xs">
        <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
        <p className="mt-3 text-xs font-semibold text-slate-600">Loading your applicant portal...</p>
      </div>
    );
  }

  if (isAppliedApplicant) {
    return (
      <div className="space-y-6">
        {/* Clean Focused Applicant Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-semibold text-emerald-800">Applicant Portal</p>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">
              Welcome, {currentUser.fullName}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Your applied position and online written examination.
            </p>
          </div>

          <button
            onClick={loadData}
            className="self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            Refresh
          </button>
        </div>

        {/* Applied Positions & Online Written Exam Only */}
        <div className="space-y-4">
          {myApplications.map((app) => {
            const qCount = app.examQuestionCount ?? 0;
            const isCompleted = app.examStatus === 'Completed';
            const isReady = !isCompleted && qCount > 0;

            return (
              <div
                key={app.id}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
              >
                {/* Applied Position Info */}
                <div className="border-b border-slate-100 pb-4 space-y-1">
                  <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                    <span className="font-medium text-emerald-800">Applied Position</span>
                    <span aria-hidden="true">·</span>
                    <span>{app.department || app.vacancyDepartment || 'General'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Applied {new Date(app.createdAt).toLocaleDateString()}</span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {app.vacancyTitle}
                  </h2>
                </div>

                {/* Online Written Exam Box */}
                <div
                  className={`rounded-lg border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isCompleted
                      ? 'border-slate-200 bg-slate-50'
                      : isReady
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : 'border-slate-200 bg-slate-50'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4 text-emerald-700 shrink-0" />
                      <h3 className="text-sm font-bold text-slate-900">Online Written Exam</h3>
                    </div>

                    {isCompleted ? (
                      <p className="text-xs text-slate-600">
                        Exam completed online
                        {app.examSubmittedAt
                          ? ` on ${new Date(app.examSubmittedAt).toLocaleString()}`
                          : ''}
                        .
                        {app.examHideScore
                          ? ' Score visibility is currently restricted by the System Administrator.'
                          : ''}
                      </p>
                    ) : isReady ? (
                      <p className="text-xs text-emerald-900">
                        <strong>{qCount} questions</strong> uploaded • Duration:{' '}
                        <strong>{app.examDurationMinutes || 25} mins</strong> • Pass mark:{' '}
                        <strong>{app.examPassingScore || 60}%</strong>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Written exam questions have not been uploaded by the System Administrator yet.
                      </p>
                    )}
                  </div>

                  <div className="shrink-0">
                    {isCompleted ? (
                      app.examHideScore ? (
                        <button
                          onClick={() => openExamForApp(app)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 border border-amber-200 hover:bg-amber-100 transition"
                        >
                          <EyeOff className="h-4 w-4 text-amber-600" />
                          <span>Exam Submitted (Score Hidden)</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => openExamForApp(app)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 transition"
                        >
                          <Award className="h-4 w-4" />
                          <span>Score: {app.examPercentage ?? app.examScore ?? 0}% • View Result</span>
                        </button>
                      )
                    ) : isReady ? (
                      <button
                        onClick={() => openExamForApp(app)}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-800 transition"
                      >
                        <PlayCircle className="h-4 w-4" />
                        <span>Start Exam</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-500">
                        <Lock className="h-3.5 w-3.5" />
                        <span>Awaiting Questions</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Online Written Exam Modal for Candidate */}
        {takingExamApp && (
          <OnlineExamModal
            application={takingExamApp.app}
            vacancy={takingExamApp.vacancy}
            onClose={() => setTakingExamApp(null)}
            onExamSubmitted={() => {
              loadData();
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Clean Portal Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {currentUser?.role === 'applicant'
              ? `Welcome, ${currentUser.fullName}`
              : 'Open Positions'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Review active roles, qualifications, and deadlines, then submit your application online.
          </p>
        </div>

        <div className="text-sm text-slate-600 tabular-nums shrink-0">
          <strong className="font-bold text-slate-900">{vacancies.length}</strong>{' '}
          {vacancies.length === 1 ? 'open position' : 'open positions'}
        </div>
      </div>

      {/* In-app Notice if applicant attempted to view or apply to a closed vacancy */}
      {deadlineNotice && (
        <div className="flex items-center justify-between rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <span className="font-bold">Notice:</span>
            <span>{deadlineNotice}</span>
          </div>
          <button
            onClick={() => setDeadlineNotice(null)}
            className="text-amber-700 hover:text-amber-900 font-bold px-2 py-1 rounded"
          >
            ✕
          </button>
        </div>
      )}

      {/* Job Openings Browser */}
      <div className="space-y-6">
        {/* Search & Location Filter Bar */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Job title, skills (e.g. React, Accounting, Project Lead)..."
                className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-xs text-slate-800 placeholder-slate-400 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {/* City Filter */}
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-emerald-700 shrink-0" />
              <select
                value={selectedCity}
                onChange={(e) => setSelectedCity(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 focus:border-emerald-600 focus:outline-none"
              >
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? 'All Ethiopian Locations' : c}
                  </option>
                ))}
              </select>
            </div>

            {/* Department Filter */}
            <div className="flex items-center gap-2">
              <Building className="h-4 w-4 text-emerald-700 shrink-0" />
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 focus:border-emerald-600 focus:outline-none"
              >
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Sectors' : d}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 transition"
            >
              Find Jobs
            </button>
          </form>
        </div>

        {/* Two-Column Job Directory: Left list, Right detail */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Vacancy Card List */}
          <div className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Available Positions ({vacancies.length})
              </span>
              <span className="text-xs text-slate-400">Click a job to view details</span>
            </div>

            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                <div className="flex items-center justify-center gap-2.5">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
                  <span>Loading open positions...</span>
                </div>
              </div>
            ) : vacancies.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 space-y-1">
                <p className="font-bold text-slate-700">No active vacancies available</p>
                <p className="text-[11px] text-slate-400">
                  Positions past their application deadline are automatically closed and archived in the admin database. Please check back soon or adjust your search.
                </p>
              </div>
            ) : (
              vacancies.map((v, idx) => {
                const applied = getApplicationForVacancy(v.id);
                const isSelected = selectedVacancy?.id === v.id;
                const seqPadded = v.seqId || String(idx + 1).padStart(2, '0');
                const code = v.jobCode || `VAC-${seqPadded}`;

                return (
                  <div
                    key={v.id}
                    onClick={() => setSelectedVacancy(v)}
                    className={`cursor-pointer rounded-xl border p-4 transition ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-50/50 ring-1 ring-emerald-600 shadow-sm'
                        : 'border-slate-200 bg-white hover:border-slate-300 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <span className="font-mono font-medium text-slate-600">{code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{v.department}</span>
                        </div>
                        <h3 className="mt-1 text-sm font-bold text-slate-900">{v.title}</h3>
                      </div>
                      {applied && (
                        <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1 shrink-0">
                          <CheckCircle className="h-3.5 w-3.5" /> Applied
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-y-1 gap-x-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1 font-medium text-slate-700">
                        <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                        {v.location}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {v.type}
                      </span>
                      {v.salaryRange && (
                        <div className="flex items-center gap-1 font-bold text-emerald-700">
                          <DollarSign className="h-3.5 w-3.5" />
                          <span>{v.salaryRange}</span>
                          <span className={`ml-1 rounded px-1.5 py-0.2 text-[9px] font-bold ${
                            v.isNegotiable !== false
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {v.isNegotiable !== false ? 'Negotiable' : 'Fixed'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Job Deadline on Card */}
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                      <span className="flex items-center gap-1.5 text-slate-600 text-[11px] font-medium">
                        <Calendar className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        <span>Deadline: <strong className="text-slate-900 font-bold">{formatDeadline(v.deadline)}</strong></span>
                      </span>
                      {getDeadlineBadge(v.deadline)}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Vacancy Detail Pane */}
          <div className="lg:col-span-7">
            {selectedVacancy ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
                      <span className="font-mono font-medium text-slate-700">
                        {selectedVacancy.jobCode || `VAC-${selectedVacancy.seqId || '01'}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedVacancy.department}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedVacancy.location}</span>
                    </div>
                    <h2 className="mt-1.5 text-xl font-bold text-slate-900">
                      {selectedVacancy.title}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span>{selectedVacancy.type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{selectedVacancy.experienceLevel}</span>
                      {selectedVacancy.salaryRange && (
                        <>
                          <span>•</span>
                          <span className="font-bold text-emerald-700">
                            {selectedVacancy.salaryRange}
                          </span>
                          <span className={`rounded px-1.5 py-0.2 text-[10px] font-bold ${
                            selectedVacancy.isNegotiable !== false
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {selectedVacancy.isNegotiable !== false ? '✓ Salary is Negotiable' : 'Fixed Salary'}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Deadline Highlight Bar */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs text-emerald-900 font-medium">
                        <Calendar className="h-4 w-4 text-emerald-700 shrink-0" />
                        <span>Application Deadline: <strong className="font-bold text-emerald-950">{formatDeadline(selectedVacancy.deadline)}</strong></span>
                      </div>
                      {getDeadlineBadge(selectedVacancy.deadline)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {currentUser ? (
                      <button
                        onClick={() => setApplyingVacancy(selectedVacancy)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-800 transition"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Apply for this Vacancy
                      </button>
                    ) : (
                      <button
                        onClick={() => onOpenAuth(selectedVacancy, 'register')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-emerald-800 transition"
                      >
                        <span>Apply Now</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Job Description */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    About the Job Role
                  </h4>
                  <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
                    {selectedVacancy.description}
                  </p>
                </div>

                {/* Requirements */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Qualifications & Candidate Requirements
                  </h4>
                  <div className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 border border-slate-200">
                    {selectedVacancy.requirements}
                  </div>
                </div>

                {/* Submission note */}
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-4 text-xs">
                  <h4 className="font-bold text-emerald-950 flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-emerald-700" />
                    Required for Application: Resume / CV
                  </h4>
                  <p className="mt-1 text-emerald-800">
                    Please attach your updated CV (PDF or DOCX). Your contact details and resume will be securely saved in the database for the recruiter to review and contact you.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex h-96 items-center justify-center rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-400">
                Select any job posting on the left to see full requirements and apply.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Apply Modal */}
      {applyingVacancy && currentUser && (
        <ApplyModal
          vacancy={applyingVacancy}
          applicantUser={currentUser}
          onClose={() => setApplyingVacancy(null)}
          onSuccess={() => {
            loadData();
          }}
        />
      )}

      {/* Online Written Exam Modal for Candidate */}
      {takingExamApp && (
        <OnlineExamModal
          application={takingExamApp.app}
          vacancy={takingExamApp.vacancy}
          onClose={() => setTakingExamApp(null)}
          onExamSubmitted={() => {
            loadData();
          }}
        />
      )}
    </div>
  );
};
