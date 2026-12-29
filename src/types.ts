export type UserRole = 'system_admin' | 'hr_admin' | 'hr_employee' | 'applicant';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  phone?: string | null;
  department?: string | null;
  jobTitle?: string | null;
  employeeId?: string | null;
  location?: string | null;
  status?: 'Active' | 'Inactive';
  createdAt?: string;
  applicationCount?: number;
}

export interface Vacancy {
  id: string;
  seqNumber?: number;
  jobCode?: string; // 'VAC-01', 'VAC-02'...
  seqId?: string;   // '01', '02', '03'...
  title: string;
  department: string;
  location: string;
  type: string;
  experienceLevel: string;
  salaryRange?: string | null;
  minSalary?: number | null;
  maxSalary?: number | null;
  currency?: string;
  isNegotiable?: boolean;
  negotiationNotes?: string | null;
  description: string;
  requirements: string;
  status: 'Open' | 'Closed' | 'Draft';
  requiredDocuments: string;
  deadline?: string | null;
  createdAt: string;
  createdBy?: string | null;
  applicantCount?: number;
  hideExamScore?: boolean;
  examDurationMinutes?: number;
  examPassingScore?: number;
  examQuestions?: ExamQuestion[];
  examQuestionCount?: number;
}

export interface VacancyExamConfig {
  vacancyId: string;
  vacancyTitle: string;
  department: string;
  available: boolean;
  questions: ExamQuestion[];
  hideScore: boolean;
  durationMinutes: number;
  passingScore: number;
}

export interface ExamQuestion {
  id: string;
  question: string;
  category: 'Technical Knowledge' | 'Problem Solving & Logic' | 'Professional Ethics & Judgment' | 'Written Essay / Scenario';
  type: 'multiple_choice' | 'written_short' | 'written_essay';
  options?: string[];
  correctOptionIndex?: number;
  points: number;
  explanation?: string;
  scenarioContext?: string;
}

export interface ExamAnswerSubmission {
  questionId: string;
  selectedOptionIndex?: number;
  writtenAnswer?: string;
}

export interface ExamAnswerRecord {
  questionId: string;
  question: string;
  category: string;
  type: 'multiple_choice' | 'written_short' | 'written_essay';
  selectedOptionIndex?: number;
  selectedOptionText?: string;
  correctOptionIndex?: number;
  correctOptionText?: string;
  writtenAnswer?: string;
  isCorrect?: boolean;
  pointsAwarded: number;
  maxPoints: number;
  evaluatorFeedback?: string;
}

export type ExamIntegrityViolationType =
  | 'tab_switch'
  | 'window_blur'
  | 'fullscreen_exit'
  | 'copy_paste'
  | 'shortcut_blocked'
  | 'camera_lost'
  | 'camera_blocked';

export interface ExamIntegrityViolation {
  type: ExamIntegrityViolationType;
  timestamp: string;
  detail: string;
}

export interface ExamIntegritySummary {
  tabSwitchCount: number;
  windowBlurCount: number;
  fullscreenExitCount: number;
  copyPasteAttempts: number;
  blockedShortcutAttempts: number;
  cameraEnabled: boolean;
  cameraAlertCount: number;
  totalViolations: number;
  autoSubmittedForIntegrity: boolean;
  status: 'Clean' | 'Warning' | 'Flagged';
  violations: ExamIntegrityViolation[];
  timeSpentSeconds?: number | null;
}

export interface ExamResult {
  id: string;
  applicationId: string;
  vacancyId: string;
  applicantId: string;
  applicantName: string;
  vacancyTitle: string;
  department: string;
  totalScore: number;
  maxScore: number;
  percentage: number;
  grade: 'Excellent' | 'Proficient' | 'Satisfactory' | 'Needs Improvement';
  passed: boolean;
  submittedAt: string;
  answers: ExamAnswerRecord[];
  hideScoreFromApplicant: boolean;
  passingScore?: number;
  examIntegrity?: ExamIntegritySummary | null;
}

export type ExamAuditEventType =
  | 'EXAM_ATTEMPT_STARTED'
  | 'EXAM_ATTEMPT_SUBMITTED'
  | 'EXAM_ATTEMPT_AUTO_SUBMITTED'
  | 'EXAM_VISIBILITY_TOGGLED_APPLICATION'
  | 'EXAM_VISIBILITY_TOGGLED_VACANCY'
  | 'EXAM_QUESTIONS_PUBLISHED'
  | 'EXAM_GRADED';

export interface ExamAuditLog {
  id: string;
  seqNumber: number;
  eventType: ExamAuditEventType;
  applicationId?: string | null;
  appCode?: string | null;
  vacancyId?: string | null;
  vacancyCode?: string | null;
  vacancyTitle?: string | null;
  applicantId?: string | null;
  applicantName?: string | null;
  actorId?: string | null;
  actorName: string;
  actorRole: string;
  attemptNumber?: number | null;
  examScore?: number | null;
  examMaxScore?: number | null;
  examPercentage?: number | null;
  examPassed?: boolean | null;
  previousHideScore?: boolean | null;
  newHideScore?: boolean | null;
  ipAddress?: string | null;
  details?: string | null;
  previousHash: string;
  integrityHash: string;
  createdAt: string;
}

export interface ExamAuditLogResponse {
  logs: ExamAuditLog[];
  chainValid: boolean;
  totalCount: number;
  brokenSequenceNumbers: number[];
}

export function isVacancyClosed(vacancy: { status?: string; deadline?: string | null }): boolean {
  if (vacancy.status === 'Closed') return true;
  if (!vacancy.deadline) return false;
  try {
    const d = new Date(vacancy.deadline);
    if (isNaN(d.getTime())) return false;
    return d.getTime() < Date.now();
  } catch {
    return false;
  }
}

/**
 * Returns clean sequential display ID starting from '01' (e.g. 01, 02, 03... or VAC-01, APP-01)
 */
export function formatSequentialId(
  seqNumber?: number | null,
  fallbackId?: string,
  prefix?: string
): string {
  if (typeof seqNumber === 'number' && seqNumber > 0) {
    const padded = String(seqNumber).padStart(2, '0');
    return prefix ? `${prefix}-${padded}` : padded;
  }
  if (!fallbackId) return prefix ? `${prefix}-01` : '01';

  // If already matches something like VAC-01 or APP-01
  const codeMatch = fallbackId.match(/^(?:VAC|APP|USR|DOC)-(\d+)/i);
  if (codeMatch && codeMatch[1]) {
    const num = parseInt(codeMatch[1], 10);
    const padded = String(num).padStart(2, '0');
    return prefix ? `${prefix}-${padded}` : padded;
  }

  // If numeric or ends with number
  const numMatch = fallbackId.match(/(\d+)$/);
  if (numMatch && numMatch[1]) {
    const num = parseInt(numMatch[1], 10);
    if (!isNaN(num) && num > 0 && num < 1000) {
      const padded = String(num).padStart(2, '0');
      return prefix ? `${prefix}-${padded}` : padded;
    }
  }

  return prefix ? `${prefix}-01` : '01';
}

export interface ApplicationDocument {
  id: string;
  applicationId: string;
  documentType: 'Resume' | 'ID Proof' | 'Degree Certificate' | 'Experience Letter' | 'Other';
  fileName: string;
  fileSize: number;
  mimeType: string;
  fileData?: string;
  status: 'Pending' | 'Verified' | 'Flagged' | 'Rejected';
  automatedCheckStatus?: 'Passed' | 'Warning' | 'Failed' | 'Pending';
  automatedCheckDetails?: string; // JSON with checks
  verifiedBy?: string | null;
  verificationComment?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
}

export interface ApplicationTimelineItem {
  id: string;
  applicationId: string;
  status: string;
  actorName: string;
  comment?: string | null;
  createdAt: string;
}

export interface Application {
  id: string;
  seqNumber?: number;
  appCode?: string; // 'APP-01', 'APP-02'...
  seqId?: string;   // '01', '02', '03'...
  vacancyId: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  department?: string;
  
  // Related fields & salary negotiations
  expectedSalary?: string | null;
  isSalaryNegotiable?: boolean;
  salaryNegotiationPreference?: string; // 'Negotiable' | 'Open to discussion' | 'Non-negotiable'
  currentSalary?: string | null;
  noticePeriod?: string; // 'Immediate' | '1 Week' | '2 Weeks' | '1 Month' | 'Negotiable'
  yearsOfExperience?: string;
  educationLevel?: string;
  employmentStatus?: string;

  coverLetter?: string | null;
  portfolioUrl?: string | null;
  linkedinUrl?: string | null;
  status: 'Submitted' | 'Under Review' | 'Verification Pending' | 'Verified' | 'Shortlisted' | 'Interview' | 'Accepted' | 'Rejected';
  verificationStatus: 'Pending' | 'In Progress' | 'Verified' | 'Flagged' | 'Rejected';
  verificationScore?: number;
  recruiterNotes?: string | null;
  recruiterRating?: number;
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
  vacancyTitle?: string;
  vacancyDepartment?: string;
  documents?: ApplicationDocument[];
  timeline?: ApplicationTimelineItem[];

  // Online Written Exam tracking
  examStatus?: 'Not Started' | 'In Progress' | 'Completed';
  examScore?: number;
  examMaxScore?: number;
  examPercentage?: number;
  examGrade?: 'Excellent' | 'Proficient' | 'Satisfactory' | 'Needs Improvement';
  examSubmittedAt?: string;
  examHideScore?: boolean;
  examAnswers?: ExamAnswerRecord[];
  examQuestionCount?: number;
  examDurationMinutes?: number;
  examPassingScore?: number;
  examIntegrity?: ExamIntegritySummary | null;
}

export interface AuthResponse {
  user: User;
  token: string;
}
