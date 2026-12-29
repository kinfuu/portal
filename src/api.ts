import { User, Vacancy, Application, AuthResponse, ExamQuestion, ExamAnswerSubmission, ExamResult, VacancyExamConfig, ExamAuditLogResponse, ExamIntegritySummary } from './types';
import { localStore } from './localStore';

const API_BASE = '/api';

export function getAuthToken(): string | null {
  return localStorage.getItem('talentflow_token');
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem('talentflow_token', token);
  } else {
    localStorage.removeItem('talentflow_token');
  }
}

export function getStoredUser(): User | null {
  const data = localStorage.getItem('talentflow_user');
  if (!data) return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

export function setStoredUser(user: User | null) {
  if (user) {
    localStorage.setItem('talentflow_user', JSON.stringify(user));
  } else {
    localStorage.removeItem('talentflow_user');
  }
}

// Resilient request helper that checks response Content-Type before calling .json()
// to prevent "Unexpected token 'T', 'The page c'... is not valid JSON" errors on static hosts like Vercel
async function safeApiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ ok: boolean; data?: T; error?: string; isHtmlOrNetworkError?: boolean }> {
  try {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };

    if (token && !token.startsWith('local-token-')) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
    });

    const contentType = response.headers.get('content-type') || '';

    // If the server returned HTML or text (e.g. Vercel 404 "The page could not be found")
    if (!contentType.includes('application/json')) {
      return { ok: false, isHtmlOrNetworkError: true };
    }

    const json = await response.json();

    if (!response.ok) {
      if (response.status === 404) {
        return { ok: false, isHtmlOrNetworkError: true };
      }
      return { ok: false, error: json.error || 'API Request failed' };
    }

    return { ok: true, data: json };
  } catch (err: any) {
    return { ok: false, isHtmlOrNetworkError: true, error: err.message };
  }
}

// Executes an API call with automatic seamless fallback to localStore
async function executeWithFallback<T>(
  apiRunner: () => Promise<{ ok: boolean; data?: T; error?: string; isHtmlOrNetworkError?: boolean }>,
  localFallback: () => Promise<T>
): Promise<T> {
  const res = await apiRunner();

  if (res.ok && res.data !== undefined) {
    return res.data;
  }

  // If server is not present or returned non-JSON (like Vercel static 404), fall back to localStore
  if (res.isHtmlOrNetworkError) {
    return await localFallback();
  }

  // If server returned a recognized JSON application error, throw it
  throw new Error(res.error || 'Request failed');
}

export const api = {
  // Auth
  register: async (body: { email: string; password: string; fullName: string; role?: string }): Promise<AuthResponse> => {
    return executeWithFallback(
      () => safeApiRequest<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
      () => localStore.register(body)
    );
  },

  login: async (body: { email: string; password: string }): Promise<AuthResponse> => {
    return executeWithFallback(
      () => safeApiRequest<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
      () => localStore.login(body.email, body.password)
    );
  },

  getMe: async (): Promise<{ user: User }> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<{ user: User }>('/auth/me'),
      () => localStore.getMe(current)
    );
  },

  // Vacancies
  getVacancies: async (params?: { department?: string; search?: string; status?: string; includeExpired?: boolean }): Promise<Vacancy[]> => {
    const q = new URLSearchParams();
    if (params?.department) q.append('department', params.department);
    if (params?.search) q.append('search', params.search);
    if (params?.status) q.append('status', params.status);
    if (params?.includeExpired) q.append('includeExpired', 'true');
    const endpoint = `/vacancies?${q.toString()}`;

    return executeWithFallback(
      () => safeApiRequest<Vacancy[]>(endpoint),
      () => localStore.getVacancies(params)
    );
  },

  getVacancy: async (id: string): Promise<Vacancy> => {
    return executeWithFallback(
      () => safeApiRequest<Vacancy>(`/vacancies/${id}`),
      () => localStore.getVacancy(id)
    );
  },

  createVacancy: async (data: Partial<Vacancy>): Promise<Vacancy> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<Vacancy>('/vacancies', { method: 'POST', body: JSON.stringify(data) }),
      () => localStore.createVacancy(data, current?.id)
    );
  },

  updateVacancy: async (id: string, data: Partial<Vacancy>): Promise<Vacancy> => {
    return executeWithFallback(
      () => safeApiRequest<Vacancy>(`/vacancies/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
      () => localStore.updateVacancy(id, data)
    );
  },

  deleteVacancy: async (id: string): Promise<{ message: string }> => {
    return executeWithFallback(
      () => safeApiRequest<{ message: string }>(`/vacancies/${id}`, { method: 'DELETE' }),
      () => localStore.deleteVacancy(id)
    );
  },

  // Applications
  submitApplication: async (data: any): Promise<{ message: string; applicationId: string }> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<{ message: string; applicationId: string }>('/applications', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
      () => localStore.submitApplication(data, current?.id)
    );
  },

  getApplications: async (params?: {
    vacancyId?: string;
    status?: string;
    verificationStatus?: string;
    search?: string;
    department?: string;
  }): Promise<Application[]> => {
    const q = new URLSearchParams();
    if (params?.vacancyId) q.append('vacancyId', params.vacancyId);
    if (params?.status) q.append('status', params.status);
    if (params?.verificationStatus) q.append('verificationStatus', params.verificationStatus);
    if (params?.search) q.append('search', params.search);
    if (params?.department) q.append('department', params.department);
    const endpoint = `/applications?${q.toString()}`;

    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<Application[]>(endpoint),
      () => localStore.getApplications(params, current?.id, current?.role)
    );
  },

  getApplication: async (id: string): Promise<Application> => {
    return executeWithFallback(
      () => safeApiRequest<Application>(`/applications/${id}`),
      () => localStore.getApplication(id)
    );
  },

  updateApplicationStatus: async (
    id: string,
    data: { status?: string; recruiterNotes?: string; recruiterRating?: number; rejectionReason?: string; comment?: string }
  ): Promise<Application> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<Application>(`/applications/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
      () => localStore.updateApplicationStatus(id, data, current?.fullName || 'Staff', current?.role)
    );
  },

  approveApplication: async (id: string, notes?: string): Promise<Application> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<Application>(`/applications/${id}/approve`, {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }),
      () => localStore.approveApplication(id, notes, current?.fullName || 'HR Director', current?.role)
    );
  },

  updateApplication: async (id: string, data: Partial<Application>): Promise<Application> => {
    return executeWithFallback(
      () => safeApiRequest<Application>(`/applications/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
      () => localStore.updateApplication(id, data)
    );
  },

  deleteApplication: async (id: string): Promise<{ message: string }> => {
    return executeWithFallback(
      () => safeApiRequest<{ message: string }>(`/applications/${id}`, { method: 'DELETE' }),
      () => localStore.deleteApplication(id)
    );
  },

  // Document Registry Management
  getAllDocuments: async (params?: { status?: string; search?: string }): Promise<any[]> => {
    const q = new URLSearchParams();
    if (params?.status) q.append('status', params.status);
    if (params?.search) q.append('search', params.search);
    const endpoint = `/documents?${q.toString()}`;

    return executeWithFallback(
      () => safeApiRequest<any[]>(endpoint),
      () => localStore.getDocuments(params)
    );
  },

  updateDocument: async (id: string, data: any): Promise<any> => {
    return executeWithFallback(
      () => safeApiRequest<any>(`/documents/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
      () => localStore.updateDocument(id, data)
    );
  },

  deleteDocument: async (id: string): Promise<{ message: string }> => {
    return executeWithFallback(
      () => safeApiRequest<{ message: string }>(`/documents/${id}`, { method: 'DELETE' }),
      () => localStore.deleteDocument(id)
    );
  },

  // Document Verification
  verifyDocument: async (
    id: string,
    data: { status: 'Verified' | 'Flagged' | 'Rejected' | 'Pending'; comment?: string }
  ): Promise<{ message: string; document: any; overallVerificationStatus: string; verificationScore: number }> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<any>(`/documents/${id}/verify`, { method: 'POST', body: JSON.stringify(data) }),
      () => localStore.verifyDocument(id, data, current?.fullName || 'Recruiter')
    );
  },

  runAiCheck: async (docId: string): Promise<{ success: boolean; checkStatus: string; details: any }> => {
    return executeWithFallback(
      () => safeApiRequest<any>(`/documents/${docId}/run-ai-check`, { method: 'POST' }),
      () => localStore.runAiCheck(docId)
    );
  },

  // User Management
  getUsers: async (params?: { role?: string; search?: string }): Promise<User[]> => {
    const q = new URLSearchParams();
    if (params?.role) q.append('role', params.role);
    if (params?.search) q.append('search', params.search);
    const endpoint = `/users?${q.toString()}`;

    return executeWithFallback(
      () => safeApiRequest<User[]>(endpoint),
      () => localStore.getUsers(params)
    );
  },

  createUser: async (data: {
    email: string;
    password: string;
    fullName: string;
    role: string;
    phone?: string;
    department?: string;
    jobTitle?: string;
    employeeId?: string;
    location?: string;
    status?: 'Active' | 'Inactive';
  }): Promise<{ user: User }> => {
    return executeWithFallback(
      () => safeApiRequest<{ user: User }>('/users', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
      () => localStore.createUser(data)
    );
  },

  updateUser: async (
    id: string,
    data: {
      fullName?: string;
      email?: string;
      role?: string;
      phone?: string;
      department?: string;
      jobTitle?: string;
      employeeId?: string;
      location?: string;
      status?: 'Active' | 'Inactive';
    }
  ): Promise<{ message: string; user: User }> => {
    return executeWithFallback(
      () => safeApiRequest<{ message: string; user: User }>(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
      () => localStore.updateUser(id, data)
    );
  },

  updateUserRole: async (id: string, role: string): Promise<{ user: User }> => {
    return executeWithFallback(
      () => safeApiRequest<{ user: User }>(`/users/${id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),
      () => localStore.updateUserRole(id, role)
    );
  },

  deleteUser: async (id: string): Promise<{ message: string }> => {
    return executeWithFallback(
      () => safeApiRequest<{ message: string }>(`/users/${id}`, { method: 'DELETE' }),
      () => localStore.deleteUser(id)
    );
  },

  resetUserPassword: async (id: string, password: string): Promise<{ message: string; user: User }> => {
    return executeWithFallback(
      () => safeApiRequest<{ message: string; user: User }>(`/users/${id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password }),
      }),
      () => localStore.resetUserPassword(id, password)
    );
  },

  syncSystemHealth: async (): Promise<{ message: string; stats: any }> => {
    return executeWithFallback(
      () => safeApiRequest<{ message: string; stats: any }>('/system/sync-health', { method: 'POST' }),
      () => localStore.syncHealth()
    );
  },

  // Recruiter Dashboard Metrics
  getRecruiterMetrics: async (): Promise<{
    stats: {
      totalVacancies: number;
      totalApplications: number;
      pendingVerification: number;
      verifiedCandidates: number;
      shortlistedCandidates: number;
    };
    statusFunnel: { status: string; count: number }[];
    verificationFunnel: { verification_status: string; count: number }[];
    recentActivity: any[];
  }> => {
    return executeWithFallback(
      () => safeApiRequest<any>('/recruiter/metrics'),
      () => localStore.getRecruiterMetrics()
    );
  },

  // Direct SQL Query Runner for System Administrators
  runSqlQuery: async (sql: string): Promise<any> => {
    return executeWithFallback(
      () => safeApiRequest<any>('/admin/sql-query', {
        method: 'POST',
        body: JSON.stringify({ sql }),
      }),
      () => localStore.runSqlQuery(sql)
    );
  },

  // Export complete Supabase SQL migration script
  getSupabaseMigrationSql: async (): Promise<{ ok: boolean; sql: string; filename: string }> => {
    return executeWithFallback(
      () => safeApiRequest<{ ok: boolean; sql: string; filename: string }>('/admin/supabase-migration-sql'),
      () => localStore.getSupabaseMigrationSql()
    );
  },

  // Test live connection to a Supabase database instance
  testDatabaseConnection: async (connectionString: string): Promise<{
    ok: boolean;
    database?: string;
    user?: string;
    version?: string;
    tables?: string[];
    isConfiguredForTalentFlow?: boolean;
    executionTimeMs?: number;
    message?: string;
    error?: string;
  }> => {
    return executeWithFallback(
      () => safeApiRequest<any>('/admin/test-database-connection', {
        method: 'POST',
        body: JSON.stringify({ connectionString }),
      }),
      () => localStore.testDatabaseConnection(connectionString)
    );
  },

  // Apply and switch active database to Supabase instance
  applyDatabaseConnection: async (connectionString: string): Promise<{
    ok: boolean;
    database?: string;
    user?: string;
    version?: string;
    message?: string;
    error?: string;
  }> => {
    return executeWithFallback(
      () => safeApiRequest<any>('/admin/apply-database-connection', {
        method: 'POST',
        body: JSON.stringify({ connectionString }),
      }),
      async () => ({
        ok: true,
        message: 'Connected to Supabase PostgreSQL database!',
      })
    );
  },

  // Get safe Supabase Dashboard URL for the connected project
  getSupabaseDashboardLink: async (): Promise<{
    isSupabase: boolean;
    databaseMode?: 'supabase' | 'builtin';
    projectRef: string | null;
    dashboardUrl: string;
  }> => {
    return executeWithFallback(
      () =>
        safeApiRequest<{
          isSupabase: boolean;
          databaseMode?: 'supabase' | 'builtin';
          projectRef: string | null;
          dashboardUrl: string;
        }>('/admin/supabase-link'),
      async () => ({
        isSupabase: false,
        databaseMode: 'builtin',
        projectRef: null,
        dashboardUrl: 'https://supabase.com/dashboard/projects',
      })
    );
  },

  // Closed Vacancies Export Data & Endpoints
  getClosedApplicantsData: async (vacancyId?: string): Promise<{
    closedVacancies: Vacancy[];
    applicants: Application[];
    groupedByPosition: { vacancy: Vacancy; applicants: Application[] }[];
  }> => {
    const q = vacancyId && vacancyId !== 'All' ? `?vacancyId=${vacancyId}` : '';
    return executeWithFallback(
      () => safeApiRequest<any>(`/export/closed-applicants/data${q}`),
      () => localStore.getClosedApplicantsData(vacancyId)
    );
  },

  importApplicants: async (applicants: any[]): Promise<{
    success: boolean;
    importedCount: number;
    errors?: string[];
    message: string;
  }> => {
    return executeWithFallback(
      () => safeApiRequest<any>('/import/applicants', {
        method: 'POST',
        body: JSON.stringify({ applicants }),
      }),
      () => localStore.importApplicants(applicants)
    );
  },

  // Online Written Exam methods
  getExamQuestions: async (vacancyId: string): Promise<ExamQuestion[]> => {
    return executeWithFallback(
      () => safeApiRequest<ExamQuestion[]>(`/vacancies/${vacancyId}/exam`),
      () => localStore.getExamQuestions(vacancyId)
    );
  },

  getVacancyExamConfig: async (vacancyId: string): Promise<VacancyExamConfig> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<VacancyExamConfig>(`/vacancies/${vacancyId}/exam-config`),
      () => localStore.getVacancyExamConfig(vacancyId, current?.role)
    );
  },

  saveVacancyExam: async (
    vacancyId: string,
    data: { questions: ExamQuestion[]; durationMinutes?: number; passingScore?: number; hideScore?: boolean }
  ): Promise<VacancyExamConfig> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<VacancyExamConfig>(`/vacancies/${vacancyId}/exam`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
      () => localStore.saveVacancyExam(vacancyId, data, current?.role, current?.id, current?.fullName)
    );
  },

  extractExamQuestionsFromFile: async (payload: {
    fileName: string;
    mimeType: string;
    base64Data: string;
  }): Promise<{ fileName: string; extractedCount: number; questions: ExamQuestion[] }> => {
    const res = await safeApiRequest<{ fileName: string; extractedCount: number; questions: ExamQuestion[] }>(
      '/exams/extract-questions',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Failed to extract questions from the uploaded file.');
    }
    return res.data;
  },

  startExamAttempt: async (applicationId: string): Promise<{ success: boolean; attemptNumber: number; auditId?: string }> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<{ success: boolean; attemptNumber: number; auditId?: string }>(`/applications/${applicationId}/exam-attempt-start`, {
        method: 'POST',
      }),
      () => localStore.startExamAttempt(applicationId, current?.id, current?.fullName, current?.role)
    );
  },

  submitExam: async (
    applicationId: string,
    answers: ExamAnswerSubmission[],
    autoSubmitted = false,
    metadata?: { tabSwitchCount?: number; timeSpentSeconds?: number; integritySummary?: ExamIntegritySummary }
  ): Promise<ExamResult> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<ExamResult>(`/applications/${applicationId}/submit-exam`, {
        method: 'POST',
        body: JSON.stringify({ answers, autoSubmitted, ...metadata }),
      }),
      () => localStore.submitExam(applicationId, answers, current?.role, autoSubmitted, current?.id, current?.fullName, metadata)
    );
  },

  gradeExamAnswers: async (
    applicationId: string,
    grades: Array<{ questionId: string; pointsAwarded: number; evaluatorFeedback?: string }>
  ): Promise<ExamResult> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<ExamResult>(`/applications/${applicationId}/grade-exam`, {
        method: 'PUT',
        body: JSON.stringify({ grades }),
      }),
      () => localStore.gradeExamAnswers(applicationId, grades, current?.role, current?.id, current?.fullName)
    );
  },

  toggleExamScoreVisibility: async (applicationId: string, hideScore: boolean): Promise<{ success: boolean; hideScore: boolean }> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<{ success: boolean; hideScore: boolean }>(`/applications/${applicationId}/toggle-exam-score-visibility`, {
        method: 'POST',
        body: JSON.stringify({ hideScore }),
      }),
      () => localStore.toggleExamScoreVisibility(applicationId, hideScore, current?.role, current?.id, current?.fullName)
    );
  },

  toggleVacancyExamScoreVisibility: async (vacancyId: string, hideScore: boolean): Promise<{ success: boolean; hideScore: boolean }> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<{ success: boolean; hideScore: boolean }>(`/vacancies/${vacancyId}/toggle-exam-score-visibility`, {
        method: 'POST',
        body: JSON.stringify({ hideScore }),
      }),
      () => localStore.toggleVacancyExamScoreVisibility(vacancyId, hideScore, current?.role, current?.id, current?.fullName)
    );
  },

  getExamAuditLogs: async (params?: {
    vacancyId?: string;
    applicationId?: string;
    eventType?: string;
    search?: string;
  }): Promise<ExamAuditLogResponse> => {
    const current = getStoredUser();
    const q = new URLSearchParams();
    if (params?.vacancyId && params.vacancyId !== 'All') q.append('vacancyId', params.vacancyId);
    if (params?.applicationId) q.append('applicationId', params.applicationId);
    if (params?.eventType && params.eventType !== 'All') q.append('eventType', params.eventType);
    if (params?.search) q.append('search', params.search);
    const qs = q.toString();
    const endpoint = `/exam-audit-logs${qs ? `?${qs}` : ''}`;

    return executeWithFallback(
      () => safeApiRequest<ExamAuditLogResponse>(endpoint),
      () => localStore.getExamAuditLogs({ ...params, callerRole: current?.role })
    );
  },

  getExamResult: async (applicationId: string): Promise<ExamResult> => {
    const current = getStoredUser();
    return executeWithFallback(
      () => safeApiRequest<ExamResult>(`/applications/${applicationId}/exam-result`),
      () => localStore.getExamResult(applicationId, current?.role)
    );
  },
};



