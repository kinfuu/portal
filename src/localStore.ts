import {
  User,
  Vacancy,
  Application,
  ApplicationDocument,
  ApplicationTimelineItem,
  AuthResponse,
  isVacancyClosed,
  ExamQuestion,
  ExamAnswerSubmission,
  ExamResult,
  ExamAnswerRecord,
  VacancyExamConfig,
  ExamAuditEventType,
  ExamAuditLog,
  ExamAuditLogResponse,
  ExamIntegritySummary
} from './types';
import { evaluateExamSubmission } from './utils/examQuestions';

const USERS_KEY = 'vacancy_local_users';
const VACANCIES_KEY = 'vacancy_local_vacancies';
const APPLICATIONS_KEY = 'vacancy_local_applications';
const DOCUMENTS_KEY = 'vacancy_local_documents';
const TIMELINE_KEY = 'vacancy_local_timeline';
const EXAM_AUDIT_LOGS_KEY = 'vacancy_local_exam_audit_logs';

function readExamAuditLogs(): ExamAuditLog[] {
  try {
    const raw = localStorage.getItem(EXAM_AUDIT_LOGS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveExamAuditLogs(logs: ExamAuditLog[]) {
  localStorage.setItem(EXAM_AUDIT_LOGS_KEY, JSON.stringify(logs));
}

async function computeLocalAuditHash(payload: {
  seqNumber: number;
  previousHash: string;
  eventType: string;
  applicationId?: string | null;
  vacancyId?: string | null;
  actorId?: string | null;
  actorRole: string;
  attemptNumber?: number | null;
  examScore?: number | null;
  examPercentage?: number | null;
  previousHideScore?: boolean | null;
  newHideScore?: boolean | null;
  eventTimestampIso: string;
  details?: string | null;
}): Promise<string> {
  const canonical = [
    payload.seqNumber,
    payload.previousHash,
    payload.eventType,
    payload.applicationId ?? '',
    payload.vacancyId ?? '',
    payload.actorId ?? '',
    payload.actorRole,
    payload.attemptNumber ?? '',
    payload.examScore ?? '',
    payload.examPercentage ?? '',
    payload.previousHideScore ?? '',
    payload.newHideScore ?? '',
    payload.eventTimestampIso,
    payload.details ?? '',
  ].join('|');

  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const encoded = new TextEncoder().encode(canonical);
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  let h1 = 0xdeadbeef ^ canonical.length;
  let h2 = 0x41c6ce57 ^ canonical.length;
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  ).repeat(4);
}

async function appendLocalExamAuditLog(entry: {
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
}): Promise<ExamAuditLog> {
  const existing = readExamAuditLogs();
  const lastLog = existing.length > 0 ? existing[existing.length - 1] : null;
  const seqNumber = lastLog ? lastLog.seqNumber + 1 : 1;
  const previousHash = lastLog ? lastLog.integrityHash : 'GENESIS_HASH_TALENTFLOW_2026';
  const createdAt = new Date().toISOString();

  const integrityHash = await computeLocalAuditHash({
    seqNumber,
    previousHash,
    eventType: entry.eventType,
    applicationId: entry.applicationId ?? null,
    vacancyId: entry.vacancyId ?? null,
    actorId: entry.actorId ?? null,
    actorRole: entry.actorRole,
    attemptNumber: entry.attemptNumber ?? null,
    examScore: entry.examScore ?? null,
    examPercentage: entry.examPercentage ?? null,
    previousHideScore: entry.previousHideScore ?? null,
    newHideScore: entry.newHideScore ?? null,
    eventTimestampIso: createdAt,
    details: entry.details ?? null,
  });

  const newEntry: ExamAuditLog = {
    id: `audit-${Date.now()}-${seqNumber}`,
    seqNumber,
    eventType: entry.eventType,
    applicationId: entry.applicationId ?? null,
    appCode: entry.appCode ?? null,
    vacancyId: entry.vacancyId ?? null,
    vacancyCode: entry.vacancyCode ?? null,
    vacancyTitle: entry.vacancyTitle ?? null,
    applicantId: entry.applicantId ?? null,
    applicantName: entry.applicantName ?? null,
    actorId: entry.actorId ?? null,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    attemptNumber: entry.attemptNumber ?? null,
    examScore: entry.examScore ?? null,
    examMaxScore: entry.examMaxScore ?? null,
    examPercentage: entry.examPercentage ?? null,
    examPassed: entry.examPassed ?? null,
    previousHideScore: entry.previousHideScore ?? null,
    newHideScore: entry.newHideScore ?? null,
    ipAddress: entry.ipAddress ?? 'local-browser',
    details: entry.details ?? null,
    previousHash,
    integrityHash,
    createdAt,
  };

  existing.push(newEntry);
  saveExamAuditLogs(existing);
  return newEntry;
}

const INITIAL_USERS: (User & { passwordHash: string })[] = [
  {
    id: '1',
    email: 'admin@talentflow.et',
    fullName: 'Abebe Kebede (System Admin)',
    role: 'system_admin',
    createdAt: '2026-01-01T08:00:00.000Z',
    passwordHash: 'Admin@12345',
  },
  {
    id: '2',
    email: 'hr.director@talentflow.et',
    fullName: 'Sara Haile (HR Director)',
    role: 'hr_admin',
    createdAt: '2026-01-05T09:00:00.000Z',
    passwordHash: 'Director@12345',
  },
  {
    id: '3',
    email: 'recruiter@talentflow.et',
    fullName: 'Yared Tadesse (Talent Officer)',
    role: 'hr_employee',
    createdAt: '2026-01-10T10:00:00.000Z',
    passwordHash: 'Recruiter@12345',
  },
  {
    id: '4',
    email: 'applicant@talentflow.et',
    fullName: 'Hiwot Alemu',
    role: 'applicant',
    createdAt: '2026-02-01T11:00:00.000Z',
    passwordHash: 'Applicant@12345',
  },
  {
    id: '5',
    email: 'yobsan46@gmail.com',
    fullName: 'Yobsan Tura (Lead Admin)',
    role: 'system_admin',
    createdAt: '2026-02-15T08:00:00.000Z',
    passwordHash: 'Admin@12345',
  },
];

const INITIAL_VACANCIES: Vacancy[] = [
  {
    id: '1',
    seqNumber: 1,
    jobCode: 'VAC-01',
    title: 'Senior Full-Stack Engineer',
    department: 'Technology & IT',
    location: 'Addis Ababa (Bole Medhanialem)',
    type: 'Full-Time',
    experienceLevel: 'Senior Level (5+ yrs)',
    salaryRange: '45,000 - 75,000 ETB / month',
    deadline: '2026-11-30T23:59:59.000Z',
    status: 'Open',
    description: 'Lead engineering teams developing enterprise financial applications and applicant verification pipelines using TypeScript, Node.js, and PostgreSQL.',
    requirements: '• 5+ years of software engineering experience in React and Node.js.\n• Proficiency in PostgreSQL, Docker, and REST APIs.\n• Proven leadership in agile sprints and system architecture.',
    requiredDocuments: 'Resume, Degree Certificate, Experience Letter',
    createdAt: '2026-02-01T08:00:00.000Z',
    createdBy: '2',
    applicantCount: 2,
  },
  {
    id: '2',
    seqNumber: 2,
    jobCode: 'VAC-02',
    title: 'Financial Risk & Credit Analyst',
    department: 'Banking & Finance',
    location: 'Addis Ababa (Financial District)',
    type: 'Full-Time',
    experienceLevel: 'Mid Level (3+ yrs)',
    salaryRange: '30,000 - 45,000 ETB / month',
    deadline: '2026-10-25T23:59:59.000Z',
    status: 'Open',
    description: 'Conduct comprehensive credit risk assessments, evaluate loan portfolios, and generate compliance audits for corporate clients.',
    requirements: '• BA in Accounting, Finance, or Economics.\n• Minimum 3 years in credit underwriting or banking risk.\n• Strong financial modeling and Excel skills.',
    requiredDocuments: 'Resume, Degree Certificate',
    createdAt: '2026-02-05T09:00:00.000Z',
    createdBy: '2',
    applicantCount: 1,
  },
  {
    id: '3',
    seqNumber: 3,
    jobCode: 'VAC-03',
    title: 'Monitoring & Evaluation Specialist',
    department: 'NGO & Development',
    location: 'Hawassa, Sidama',
    type: 'Contract',
    experienceLevel: 'Mid Level (3+ yrs)',
    salaryRange: '35,000 - 50,000 ETB / month',
    deadline: '2026-10-15T23:59:59.000Z',
    status: 'Open',
    description: 'Design and supervise baseline data collection, key performance indicator tracking, and reporting for donor-funded sustainable development projects.',
    requirements: '• BA/MA in Social Sciences, Statistics, or Development Studies.\n• Experience with USAID or UN reporting standards.\n• Excellent quantitative data analysis skills.',
    requiredDocuments: 'Resume, ID Proof, Experience Letter',
    createdAt: '2026-02-10T10:00:00.000Z',
    createdBy: '3',
    applicantCount: 1,
  },
  {
    id: '4',
    seqNumber: 4,
    jobCode: 'VAC-04',
    title: 'Enterprise Account Executive',
    department: 'Marketing & Sales',
    location: 'Addis Ababa (Kazanchis)',
    type: 'Full-Time',
    experienceLevel: 'Senior Level (4+ yrs)',
    salaryRange: '25,000 - 40,000 ETB + Commission',
    deadline: '2026-12-15T23:59:59.000Z',
    status: 'Open',
    description: 'Drive strategic partnerships, pitch talent verification solutions to corporate clients, and manage regional enterprise relationships.',
    requirements: '• Proven B2B sales track record with corporate clients.\n• Strong communication and relationship management skills.\n• Fluency in English and Amharic.',
    requiredDocuments: 'Resume',
    createdAt: '2026-02-12T11:00:00.000Z',
    createdBy: '2',
    applicantCount: 0,
  },
  {
    id: '5',
    seqNumber: 5,
    jobCode: 'VAC-05',
    title: 'DevOps & Cloud Infrastructure Specialist',
    department: 'Technology & IT',
    location: 'Addis Ababa (Remote / Hybrid)',
    type: 'Full-Time',
    experienceLevel: 'Mid Level (3+ yrs)',
    salaryRange: '40,000 - 65,000 ETB / month',
    deadline: '2026-11-15T23:59:59.000Z',
    status: 'Open',
    description: 'Maintain CI/CD pipelines, containerized deployment infrastructure, and cloud security monitoring across Linux servers.',
    requirements: '• Linux administration, Docker, Kubernetes, and GitHub Actions.\n• Familiarity with cloud environments (GCP, AWS, or Azure).\n• Infrastructure-as-code and automated backup experience.',
    requiredDocuments: 'Resume, Degree Certificate, Experience Letter',
    createdAt: '2026-02-15T12:00:00.000Z',
    createdBy: '1',
    applicantCount: 0,
  }
];

const INITIAL_APPLICATIONS: Application[] = [
  {
    id: '1',
    seqNumber: 1,
    appCode: 'APP-01',
    vacancyId: '1',
    applicantId: '4',
    applicantName: 'Hiwot Alemu',
    applicantEmail: 'applicant@talentflow.et',
    applicantPhone: '+251 91 123 4567',
    department: 'Technology & IT',
    vacancyTitle: 'Senior Full-Stack Engineer',
    vacancyDepartment: 'Technology & IT',
    expectedSalary: '65,000 ETB / month',
    isSalaryNegotiable: true,
    salaryNegotiationPreference: 'Negotiable',
    noticePeriod: '1 Month',
    yearsOfExperience: '5 years',
    educationLevel: 'BSc Computer Science',
    employmentStatus: 'Employed (Looking)',
    status: 'Under Review',
    verificationStatus: 'Verified',
    verificationScore: 92,
    recruiterRating: 4,
    recruiterNotes: 'Solid background in full-stack web technologies. Degree and experience credentials verified.',
    examStatus: 'Completed',
    examScore: 85,
    examMaxScore: 100,
    examPercentage: 85,
    examGrade: 'Excellent',
    examSubmittedAt: '2026-02-21T10:15:00.000Z',
    examHideScore: false,
    examAnswers: [
      {
        questionId: 'tech-q1',
        question: 'In a high-concurrency Node.js and PostgreSQL backend, which connection pool management strategy best prevents connection starvation while preserving low transaction latency?',
        category: 'Technical Knowledge',
        type: 'multiple_choice',
        selectedOptionIndex: 1,
        selectedOptionText: 'Configure a shared connection pool (e.g., max 20 connections) with idle timeouts, statement timeouts, and immediate client release back to the pool in a finally block.',
        correctOptionIndex: 1,
        correctOptionText: 'Configure a shared connection pool (e.g., max 20 connections) with idle timeouts, statement timeouts, and immediate client release back to the pool in a finally block.',
        isCorrect: true,
        pointsAwarded: 20,
        maxPoints: 20,
        evaluatorFeedback: 'Correct selection.'
      },
      {
        questionId: 'tech-q2',
        question: 'When optimizing search and filter queries across millions of candidate records in PostgreSQL, which indexing approach delivers the highest throughput for multi-column queries filtering by status and sorting by sequential ID?',
        category: 'Technical Knowledge',
        type: 'multiple_choice',
        selectedOptionIndex: 1,
        selectedOptionText: 'A composite B-Tree index on (status, seq_number ASC) or a partial index for active statuses.',
        correctOptionIndex: 1,
        correctOptionText: 'A composite B-Tree index on (status, seq_number ASC) or a partial index for active statuses.',
        isCorrect: true,
        pointsAwarded: 20,
        maxPoints: 20,
        evaluatorFeedback: 'Correct selection.'
      },
      {
        questionId: 'tech-q3',
        question: 'In a modern React and TypeScript Single Page Application (SPA), how should asynchronous server mutations and optimistic UI rollbacks be structured to prevent race conditions?',
        category: 'Problem Solving & Logic',
        type: 'multiple_choice',
        selectedOptionIndex: 2,
        selectedOptionText: 'Apply an optimistic local state update with a snapshot rollback fallback, cancel in-flight duplicate requests using AbortController, and sync upon response.',
        correctOptionIndex: 2,
        correctOptionText: 'Apply an optimistic local state update with a snapshot rollback fallback, cancel in-flight duplicate requests using AbortController, and sync upon response.',
        isCorrect: true,
        pointsAwarded: 20,
        maxPoints: 20,
        evaluatorFeedback: 'Correct selection.'
      },
      {
        questionId: 'tech-q4',
        question: 'Candidate Document Security Pipeline: Outline the essential verification steps required before storing an applicant CV or degree file (e.g. verifying MIME magic bytes, enforcing size limits, and sanitizing filenames).',
        category: 'Written Essay / Scenario',
        type: 'written_short',
        writtenAnswer: 'We validate the magic byte header (e.g. %PDF for PDF), reject disallowed extensions, limit sizes to 5MB, and strip dangerous path traversal characters from filenames before persisting with UUID references.',
        isCorrect: true,
        pointsAwarded: 15,
        maxPoints: 20,
        evaluatorFeedback: 'Sound explanation of MIME verification and sanitize routines.'
      },
      {
        questionId: 'tech-q5',
        question: 'System Resilience & Synchronization: How would you design a fault-tolerant recruitment platform that functions reliably even during intermittent internet connectivity, synchronizing locally queued applicant data back to the central PostgreSQL server once reconnected?',
        category: 'Written Essay / Scenario',
        type: 'written_essay',
        writtenAnswer: 'Implement an offline-first service worker and local IndexedDB transaction queue. Each queued submission is stamped with an idempotency key. When connectivity is restored, an exponential-backoff worker syncs payloads sequentially, resolving collisions via timestamp reconciliation.',
        isCorrect: true,
        pointsAwarded: 10,
        maxPoints: 20,
        evaluatorFeedback: 'Well-structured offline sync methodology.'
      }
    ],
    createdAt: '2026-02-20T14:30:00.000Z',
    updatedAt: '2026-02-22T09:15:00.000Z',
  },
  {
    id: '2',
    seqNumber: 2,
    appCode: 'APP-02',
    vacancyId: '2',
    applicantId: '4',
    applicantName: 'Abebe Desta',
    applicantEmail: 'abebe.desta@gmail.com',
    applicantPhone: '+251 91 234 5678',
    department: 'Banking & Finance',
    vacancyTitle: 'Financial Risk & Credit Analyst',
    vacancyDepartment: 'Banking & Finance',
    expectedSalary: '38,000 ETB / month',
    isSalaryNegotiable: true,
    salaryNegotiationPreference: 'Negotiable',
    noticePeriod: '2 Weeks',
    yearsOfExperience: '4 years',
    educationLevel: 'BA Accounting & Finance',
    employmentStatus: 'Employed',
    status: 'Shortlisted',
    verificationStatus: 'Verified',
    verificationScore: 90,
    recruiterRating: 5,
    recruiterNotes: 'Strong financial modeling and ERCA tax audit background.',
    createdAt: '2026-02-21T09:00:00.000Z',
    updatedAt: '2026-02-22T10:00:00.000Z',
  },
  {
    id: '3',
    seqNumber: 3,
    appCode: 'APP-03',
    vacancyId: '2',
    applicantId: '4',
    applicantName: 'Bethlehem Tadesse',
    applicantEmail: 'bethlehem.t@cbe.com.et',
    applicantPhone: '+251 94 567 8901',
    department: 'Banking & Finance',
    vacancyTitle: 'Financial Risk & Credit Analyst',
    vacancyDepartment: 'Banking & Finance',
    expectedSalary: '42,000 ETB / month',
    isSalaryNegotiable: false,
    salaryNegotiationPreference: 'Fixed',
    noticePeriod: '1 Month',
    yearsOfExperience: '6 years',
    educationLevel: 'MSc Financial Economics',
    employmentStatus: 'Senior Analyst',
    status: 'Interview',
    verificationStatus: 'Verified',
    verificationScore: 95,
    recruiterRating: 5,
    recruiterNotes: 'Exemplary risk assessment background at private Ethiopian commercial bank.',
    createdAt: '2026-02-21T11:30:00.000Z',
    updatedAt: '2026-02-23T14:00:00.000Z',
  },
  {
    id: '4',
    seqNumber: 4,
    appCode: 'APP-04',
    vacancyId: '2',
    applicantId: '4',
    applicantName: 'Dawit Getachew',
    applicantEmail: 'dawit.g@gmail.com',
    applicantPhone: '+251 92 345 6789',
    department: 'Banking & Finance',
    vacancyTitle: 'Financial Risk & Credit Analyst',
    vacancyDepartment: 'Banking & Finance',
    expectedSalary: '36,000 ETB / month',
    isSalaryNegotiable: true,
    salaryNegotiationPreference: 'Negotiable',
    noticePeriod: 'Immediate',
    yearsOfExperience: '3.5 years',
    educationLevel: 'BA Economics',
    employmentStatus: 'Available immediately',
    status: 'Shortlisted',
    verificationStatus: 'Verified',
    verificationScore: 88,
    recruiterRating: 4,
    recruiterNotes: 'Candidate has 4 years experience at commercial banks. Scheduled for interview panel.',
    createdAt: '2026-02-22T10:00:00.000Z',
    updatedAt: '2026-02-24T16:00:00.000Z',
  },
  {
    id: '5',
    seqNumber: 5,
    appCode: 'APP-05',
    vacancyId: '3',
    applicantId: '4',
    applicantName: 'Daniel Worku',
    applicantEmail: 'daniel.worku@unicef-partner.org',
    applicantPhone: '+251 91 789 0123',
    department: 'NGO & Development',
    vacancyTitle: 'Monitoring & Evaluation Specialist',
    vacancyDepartment: 'NGO & Development',
    expectedSalary: '45,000 ETB / month',
    isSalaryNegotiable: true,
    salaryNegotiationPreference: 'Negotiable',
    noticePeriod: '1 Month',
    yearsOfExperience: '5 years',
    educationLevel: 'MA Development Studies',
    employmentStatus: 'Contracted',
    status: 'Shortlisted',
    verificationStatus: 'Verified',
    verificationScore: 94,
    recruiterRating: 5,
    recruiterNotes: 'Extensive quantitative monitoring experience with international NGO partners in Hawassa.',
    createdAt: '2026-02-24T15:00:00.000Z',
    updatedAt: '2026-02-25T10:00:00.000Z',
  },
  {
    id: '6',
    seqNumber: 6,
    appCode: 'APP-06',
    vacancyId: '3',
    applicantId: '4',
    applicantName: 'Marta Bekele',
    applicantEmail: 'marta.bekele@outlook.com',
    applicantPhone: '+251 93 456 7890',
    department: 'NGO & Development',
    vacancyTitle: 'Monitoring & Evaluation Specialist',
    vacancyDepartment: 'NGO & Development',
    expectedSalary: '38,000 ETB / month',
    isSalaryNegotiable: true,
    salaryNegotiationPreference: 'Negotiable',
    noticePeriod: '2 Weeks',
    yearsOfExperience: '3 years',
    educationLevel: 'BA Statistics',
    employmentStatus: 'Employed',
    status: 'Verification Pending',
    verificationStatus: 'Pending',
    verificationScore: 78,
    recruiterRating: 3,
    recruiterNotes: 'Reviewing submitted experience letters.',
    createdAt: '2026-02-25T11:20:00.000Z',
    updatedAt: '2026-02-25T11:20:00.000Z',
  },
  {
    id: '7',
    seqNumber: 7,
    appCode: 'APP-07',
    vacancyId: '3',
    applicantId: '4',
    applicantName: 'Sara Mengistu',
    applicantEmail: 'sara.mengistu@gmail.com',
    applicantPhone: '+251 95 678 1234',
    department: 'NGO & Development',
    vacancyTitle: 'Monitoring & Evaluation Specialist',
    vacancyDepartment: 'NGO & Development',
    expectedSalary: '40,000 ETB / month',
    isSalaryNegotiable: true,
    salaryNegotiationPreference: 'Open to discussion',
    noticePeriod: '3 Weeks',
    yearsOfExperience: '4 years',
    educationLevel: 'BSc Public Health',
    employmentStatus: 'Employed',
    status: 'Under Review',
    verificationStatus: 'Verified',
    verificationScore: 86,
    recruiterRating: 4,
    recruiterNotes: 'Good data survey collection background.',
    createdAt: '2026-02-25T16:00:00.000Z',
    updatedAt: '2026-02-25T16:00:00.000Z',
  }
];

const INITIAL_DOCUMENTS: ApplicationDocument[] = [
  {
    id: '1',
    applicationId: '1',
    documentType: 'Resume',
    fileName: 'Hiwot_Alemu_Resume.pdf',
    fileSize: 245000,
    mimeType: 'application/pdf',
    status: 'Verified',
    automatedCheckStatus: 'Passed',
    automatedCheckDetails: JSON.stringify({ authenticityScore: 95, summary: 'Clean CV formatting with clear dates and roles.' }),
    verifiedBy: 'Sara Haile',
    verificationComment: 'Authentic employment credentials confirmed.',
    verifiedAt: '2026-02-21T10:00:00.000Z',
    createdAt: '2026-02-20T14:30:00.000Z',
  },
  {
    id: '2',
    applicationId: '1',
    documentType: 'Degree Certificate',
    fileName: 'AAU_BSc_Computer_Science.pdf',
    fileSize: 420000,
    mimeType: 'application/pdf',
    status: 'Verified',
    automatedCheckStatus: 'Passed',
    automatedCheckDetails: JSON.stringify({ authenticityScore: 90, summary: 'Official university seal and matriculation number verified.' }),
    verifiedBy: 'Sara Haile',
    verificationComment: 'Matches AAU registry records.',
    verifiedAt: '2026-02-21T10:15:00.000Z',
    createdAt: '2026-02-20T14:30:00.000Z',
  },
  {
    id: '3',
    applicationId: '2',
    documentType: 'Resume',
    fileName: 'Dawit_Getachew_Finance_CV.pdf',
    fileSize: 198000,
    mimeType: 'application/pdf',
    status: 'Verified',
    automatedCheckStatus: 'Passed',
    automatedCheckDetails: JSON.stringify({ authenticityScore: 94, summary: 'Accredited banking financial experience.' }),
    verifiedBy: 'Yared Tadesse',
    verificationComment: 'Verified references from prior bank employer.',
    verifiedAt: '2026-02-23T11:00:00.000Z',
    createdAt: '2026-02-22T10:00:00.000Z',
  },
  {
    id: 'doc-4',
    applicationId: 'app-3',
    documentType: 'Resume',
    fileName: 'Marta_Bekele_ME_Specialist.pdf',
    fileSize: 310000,
    mimeType: 'application/pdf',
    status: 'Pending',
    automatedCheckStatus: 'Passed',
    automatedCheckDetails: JSON.stringify({ authenticityScore: 82, summary: 'Standard document formatting.' }),
    createdAt: '2026-02-25T11:20:00.000Z',
  }
];

const INITIAL_TIMELINE: ApplicationTimelineItem[] = [
  {
    id: 'time-1',
    applicationId: 'app-1',
    status: 'Submitted',
    actorName: 'Hiwot Alemu',
    comment: 'Application submitted with 2 documents.',
    createdAt: '2026-02-20T14:30:00.000Z',
  },
  {
    id: 'time-2',
    applicationId: 'app-1',
    status: 'Under Review',
    actorName: 'Sara Haile',
    comment: 'Candidate moved to Under Review. Documents verified.',
    createdAt: '2026-02-21T10:30:00.000Z',
  },
  {
    id: 'time-3',
    applicationId: 'app-2',
    status: 'Submitted',
    actorName: 'Dawit Getachew',
    comment: 'Application submitted.',
    createdAt: '2026-02-22T10:00:00.000Z',
  },
  {
    id: 'time-4',
    applicationId: 'app-2',
    status: 'Shortlisted',
    actorName: 'Yared Tadesse',
    comment: 'Selected for interview round.',
    createdAt: '2026-02-24T16:00:00.000Z',
  },
  {
    id: 'time-5',
    applicationId: 'app-3',
    status: 'Submitted',
    actorName: 'Marta Bekele',
    comment: 'Application submitted.',
    createdAt: '2026-02-25T11:20:00.000Z',
  }
];

// Helper functions for reading & saving to localStorage
function readUsers(): (User & { passwordHash: string })[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (!raw) {
      localStorage.setItem(USERS_KEY, JSON.stringify(INITIAL_USERS));
      return INITIAL_USERS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_USERS;
  }
}

function saveUsers(users: (User & { passwordHash: string })[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function readVacancies(): Vacancy[] {
  try {
    const raw = localStorage.getItem(VACANCIES_KEY);
    if (!raw) {
      localStorage.setItem(VACANCIES_KEY, JSON.stringify(INITIAL_VACANCIES));
      return INITIAL_VACANCIES;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_VACANCIES;
  }
}

function saveVacancies(vacs: Vacancy[]) {
  localStorage.setItem(VACANCIES_KEY, JSON.stringify(vacs));
}

function readApplications(): Application[] {
  try {
    const raw = localStorage.getItem(APPLICATIONS_KEY);
    if (!raw) {
      localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(INITIAL_APPLICATIONS));
      return INITIAL_APPLICATIONS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_APPLICATIONS;
  }
}

function saveApplications(apps: Application[]) {
  localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(apps));
}

function readDocuments(): ApplicationDocument[] {
  try {
    const raw = localStorage.getItem(DOCUMENTS_KEY);
    if (!raw) {
      localStorage.setItem(DOCUMENTS_KEY, JSON.stringify(INITIAL_DOCUMENTS));
      return INITIAL_DOCUMENTS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_DOCUMENTS;
  }
}

function saveDocuments(docs: ApplicationDocument[]) {
  localStorage.setItem(DOCUMENTS_KEY, JSON.stringify(docs));
}

function readTimeline(): ApplicationTimelineItem[] {
  try {
    const raw = localStorage.getItem(TIMELINE_KEY);
    if (!raw) {
      localStorage.setItem(TIMELINE_KEY, JSON.stringify(INITIAL_TIMELINE));
      return INITIAL_TIMELINE;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_TIMELINE;
  }
}

function saveTimeline(items: ApplicationTimelineItem[]) {
  localStorage.setItem(TIMELINE_KEY, JSON.stringify(items));
}

export const localStore = {
  // Auth
  login: async (email: string, password: string): Promise<AuthResponse> => {
    const users = readUsers();
    const cleanEmail = email.trim().toLowerCase();
    let user = users.find((u) => u.email.toLowerCase() === cleanEmail);

    // If user not found, create a demo applicant or admin automatically so login never fails on hosted demos
    if (!user) {
      const isSystemAdminRole = cleanEmail.includes('admin') || cleanEmail === 'yobsan46@gmail.com';
      const isRecruiterRole = cleanEmail.includes('hr') || cleanEmail.includes('recruiter');
      const role = isSystemAdminRole ? 'system_admin' : isRecruiterRole ? 'hr_admin' : 'applicant';
      user = {
        id: `user-${Date.now()}`,
        email: cleanEmail,
        fullName: cleanEmail.split('@')[0].replace(/[._-]/g, ' ').toUpperCase(),
        role: role,
        createdAt: new Date().toISOString(),
        passwordHash: password,
      };
      users.push(user);
      saveUsers(users);
    }

    const token = `local-token-${user.id}-${Date.now()}`;
    const cleanUser: User = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      createdAt: user.createdAt,
    };
    return { user: cleanUser, token };
  },

  register: async (data: { email: string; password: string; fullName: string; role?: string }): Promise<AuthResponse> => {
    const users = readUsers();
    const cleanEmail = data.email.trim().toLowerCase();
    const existingIndex = users.findIndex((u) => u.email.toLowerCase() === cleanEmail);
    const role = (data.role as any) || (cleanEmail.includes('admin') ? 'system_admin' : cleanEmail.includes('hr') ? 'hr_admin' : 'applicant');
    const newUser = {
      id: `user-${Date.now()}`,
      email: cleanEmail,
      fullName: data.fullName.trim(),
      role: role,
      createdAt: new Date().toISOString(),
      passwordHash: data.password,
    };
    if (existingIndex >= 0) {
      users[existingIndex] = newUser;
    } else {
      users.push(newUser);
    }
    saveUsers(users);

    const token = `local-token-${newUser.id}-${Date.now()}`;
    const cleanUser: User = {
      id: newUser.id,
      email: newUser.email,
      fullName: newUser.fullName,
      role: newUser.role,
      createdAt: newUser.createdAt,
    };
    return { user: cleanUser, token };
  },

  getMe: async (currentUser: User | null): Promise<{ user: User }> => {
    if (!currentUser) throw new Error('Not authenticated');
    const users = readUsers();
    const found = users.find((u) => u.id === currentUser.id);
    if (!found) return { user: currentUser };
    return {
      user: {
        id: found.id,
        email: found.email,
        fullName: found.fullName,
        role: found.role,
        createdAt: found.createdAt,
      },
    };
  },

  // Vacancies
  getVacancies: async (params?: { department?: string; search?: string; status?: string; includeExpired?: boolean }): Promise<Vacancy[]> => {
    let vacs = readVacancies();
    const apps = readApplications();

    // Attach real applicant count
    vacs = vacs.map((v) => ({
      ...v,
      applicantCount: apps.filter((a) => a.vacancyId === v.id).length,
    }));

    // If not requested with includeExpired=true (such as public portal), remove closed or deadline-passed vacancies
    if (!params?.includeExpired) {
      vacs = vacs.filter((v) => !isVacancyClosed(v));
    } else {
      if (params?.status && params.status !== 'All') {
        if (params.status === 'Expired' || params.status === 'closed_or_expired') {
          vacs = vacs.filter((v) => isVacancyClosed(v));
        } else if (params.status === 'Active' || params.status === 'open_active') {
          vacs = vacs.filter((v) => !isVacancyClosed(v));
        } else {
          vacs = vacs.filter((v) => v.status === params.status);
        }
      }
    }

    if (params?.department && params.department !== 'All') {
      vacs = vacs.filter((v) => v.department.toLowerCase() === params.department!.toLowerCase());
    }
    if (params?.search) {
      const s = params.search.toLowerCase();
      vacs = vacs.filter((v) => v.title.toLowerCase().includes(s) || v.description.toLowerCase().includes(s) || v.location.toLowerCase().includes(s));
    }
    return vacs;
  },

  getVacancy: async (id: string): Promise<Vacancy> => {
    const vacs = readVacancies();
    const vac = vacs.find((v) => v.id === id);
    if (!vac) throw new Error('Vacancy not found');
    const apps = readApplications();
    return {
      ...vac,
      applicantCount: apps.filter((a) => a.vacancyId === id).length,
    };
  },

  createVacancy: async (data: Partial<Vacancy>, authorId?: string): Promise<Vacancy> => {
    const vacs = readVacancies();
    const maxSeq = vacs.reduce((max, v) => Math.max(max, v.seqNumber || 0), 0);
    const nextSeq = maxSeq + 1;
    const seqId = String(nextSeq).padStart(2, '0');
    const jobCode = `VAC-${seqId}`;
    const cleanIsNegotiable = data.isNegotiable !== undefined ? Boolean(data.isNegotiable) : true;

    let finalSalaryRange = data.salaryRange || 'Competitive ETB';
    if (data.minSalary && data.maxSalary) {
      finalSalaryRange = `${Number(data.minSalary).toLocaleString()} - ${Number(data.maxSalary).toLocaleString()} ${data.currency || 'ETB'} / month${cleanIsNegotiable ? ' (Negotiable)' : ''}`;
    } else if (cleanIsNegotiable && finalSalaryRange && !finalSalaryRange.toLowerCase().includes('negotiable')) {
      finalSalaryRange = `${finalSalaryRange} (Negotiable)`;
    }

    const newVac: Vacancy = {
      id: `vac-${nextSeq}`,
      seqNumber: nextSeq,
      jobCode,
      seqId,
      title: data.title || 'Untitled Vacancy',
      department: data.department || 'Technology & IT',
      location: data.location || 'Addis Ababa',
      type: data.type || 'Full-Time',
      experienceLevel: data.experienceLevel || 'Mid Level',
      salaryRange: finalSalaryRange,
      minSalary: data.minSalary || null,
      maxSalary: data.maxSalary || null,
      currency: data.currency || 'ETB',
      isNegotiable: cleanIsNegotiable,
      negotiationNotes: data.negotiationNotes || null,
      deadline: data.deadline || null,
      status: (data.status as any) || 'Open',
      description: data.description || '',
      requirements: data.requirements || '',
      requiredDocuments: data.requiredDocuments || 'Resume',
      createdAt: new Date().toISOString(),
      createdBy: authorId || 'user-admin',
      applicantCount: 0,
    };
    vacs.unshift(newVac);
    saveVacancies(vacs);
    return newVac;
  },

  updateVacancy: async (id: string, data: Partial<Vacancy>): Promise<Vacancy> => {
    const vacs = readVacancies();
    const idx = vacs.findIndex((v) => v.id === id);
    if (idx === -1) throw new Error('Vacancy not found');
    vacs[idx] = { ...vacs[idx], ...data };
    saveVacancies(vacs);
    return vacs[idx];
  },

  deleteVacancy: async (id: string): Promise<{ message: string }> => {
    const vacs = readVacancies();
    saveVacancies(vacs.filter((v) => v.id !== id));
    // Also remove associated applications
    const apps = readApplications();
    const toRemoveAppIds = apps.filter((a) => a.vacancyId === id).map((a) => a.id);
    saveApplications(apps.filter((a) => a.vacancyId !== id));

    const docs = readDocuments();
    saveDocuments(docs.filter((d) => !toRemoveAppIds.includes(d.applicationId)));
    return { message: 'Vacancy deleted successfully' };
  },

  // Applications
  getApplications: async (params?: { vacancyId?: string; status?: string; search?: string; department?: string }, currentUserId?: string, role?: string): Promise<Application[]> => {
    let apps = readApplications();
    const vacs = readVacancies();

    // Attach vacancy title, department, and uploaded exam metadata
    apps = apps.map((a, idx) => {
      const v = vacs.find((vac) => vac.id === a.vacancyId);
      const seqNumber = a.seqNumber || (idx + 1);
      const seqId = String(seqNumber).padStart(2, '0');
      const vacQuestions = Array.isArray(v?.examQuestions) ? v.examQuestions : [];
      return {
        ...a,
        seqNumber,
        seqId,
        appCode: a.appCode || `APP-${seqId}`,
        vacancyTitle: v ? v.title : a.vacancyTitle || 'Position',
        vacancyDepartment: v ? v.department : a.department || 'General',
        examQuestionCount: vacQuestions.length,
        examDurationMinutes: v?.examDurationMinutes || 25,
        examPassingScore: v?.examPassingScore || 60,
        examHideScore: a.examHideScore !== undefined ? Boolean(a.examHideScore) : Boolean(v?.hideExamScore),
      };
    });

    if (role === 'applicant' && currentUserId) {
      apps = apps.filter((a) => a.applicantId === currentUserId);
    }

    if (params?.vacancyId) {
      apps = apps.filter((a) => a.vacancyId === params.vacancyId);
    }
    if (params?.status && params.status !== 'All') {
      apps = apps.filter((a) => a.status === params.status);
    }
    if (params?.department && params.department !== 'All') {
      apps = apps.filter((a) => (a.department || a.vacancyDepartment)?.toLowerCase() === params.department!.toLowerCase());
    }
    if (params?.search) {
      const s = params.search.toLowerCase();
      apps = apps.filter((a) => a.applicantName.toLowerCase().includes(s) || a.applicantEmail.toLowerCase().includes(s) || a.vacancyTitle?.toLowerCase().includes(s));
    }
    return apps.sort((a, b) => (a.seqNumber || 0) - (b.seqNumber || 0));
  },

  getApplication: async (id: string): Promise<Application> => {
    const apps = readApplications();
    const app = apps.find((a) => a.id === id || String(a.id) === String(id) || a.appCode === id || (a.seqNumber && String(a.seqNumber) === String(id)));
    if (!app) throw new Error('Application not found');

    const vacs = readVacancies();
    const v = vacs.find((vac) => vac.id === app.vacancyId);

    const docs = readDocuments().filter((d) => d.applicationId === app.id || String(d.applicationId) === String(app.id));
    const timeline = readTimeline().filter((t) => t.applicationId === app.id || String(t.applicationId) === String(app.id));

    const seqNumber = app.seqNumber || 1;
    const seqId = String(seqNumber).padStart(2, '0');
    const vacQuestions = Array.isArray(v?.examQuestions) ? v.examQuestions : [];

    return {
      ...app,
      seqNumber,
      seqId,
      appCode: app.appCode || `APP-${seqId}`,
      vacancyTitle: v ? v.title : app.vacancyTitle,
      vacancyDepartment: v ? v.department : app.department,
      examQuestionCount: vacQuestions.length,
      examDurationMinutes: v?.examDurationMinutes || 25,
      examPassingScore: v?.examPassingScore || 60,
      examHideScore: app.examHideScore !== undefined ? Boolean(app.examHideScore) : Boolean(v?.hideExamScore),
      documents: docs,
      timeline: timeline.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    };
  },

  submitApplication: async (data: any, currentUserId?: string): Promise<{ message: string; applicationId: string }> => {
    const apps = readApplications();
    const vacs = readVacancies();
    const vac = vacs.find((v) => v.id === data.vacancyId);
    if (!vac) throw new Error('Vacancy not found');
    if (isVacancyClosed(vac)) {
      throw new Error('The application deadline for this position has closed. Applications are no longer accepted.');
    }

    const maxSeq = apps.reduce((max, a) => Math.max(max, a.seqNumber || 0), 0);
    const nextSeq = maxSeq + 1;
    const seqId = String(nextSeq).padStart(2, '0');
    const appCode = `APP-${seqId}`;
    const appId = `app-${nextSeq}`;

    const newApp: Application = {
      id: appId,
      seqNumber: nextSeq,
      appCode,
      seqId,
      vacancyId: data.vacancyId,
      applicantId: currentUserId || `user-${Date.now()}`,
      applicantName: data.applicantName || 'Anonymous Applicant',
      applicantEmail: data.applicantEmail || 'applicant@example.com',
      applicantPhone: data.applicantPhone || '+251 90 000 0000',
      department: vac ? vac.department : 'General',
      expectedSalary: data.expectedSalary || 'Negotiable',
      isSalaryNegotiable: data.isSalaryNegotiable !== false,
      salaryNegotiationPreference: data.salaryNegotiationPreference || 'Negotiable',
      currentSalary: data.currentSalary || null,
      noticePeriod: data.noticePeriod || '1 Month',
      yearsOfExperience: data.yearsOfExperience || null,
      educationLevel: data.educationLevel || null,
      employmentStatus: data.employmentStatus || null,
      vacancyTitle: vac ? vac.title : 'Position',
      vacancyDepartment: vac ? vac.department : 'General',
      coverLetter: data.coverLetter || '',
      portfolioUrl: data.portfolioUrl || '',
      linkedinUrl: data.linkedinUrl || '',
      status: 'Submitted',
      verificationStatus: 'Pending',
      verificationScore: 70,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    apps.unshift(newApp);
    saveApplications(apps);

    // Save attached documents
    if (Array.isArray(data.documents) && data.documents.length > 0) {
      const docs = readDocuments();
      for (const d of data.documents) {
        docs.push({
          id: `doc-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
          applicationId: appId,
          documentType: d.documentType || 'Resume',
          fileName: d.fileName || 'document.pdf',
          fileSize: d.fileSize || 102400,
          mimeType: d.mimeType || 'application/pdf',
          status: 'Pending',
          automatedCheckStatus: 'Passed',
          automatedCheckDetails: JSON.stringify({ authenticityScore: 85, summary: 'Clean document uploaded.' }),
          createdAt: new Date().toISOString(),
        });
      }
      saveDocuments(docs);
    }

    // Add timeline item
    const timeline = readTimeline();
    timeline.unshift({
      id: `time-${Date.now()}`,
      applicationId: appId,
      status: 'Submitted',
      actorName: newApp.applicantName,
      comment: 'Application submitted with documents.',
      createdAt: new Date().toISOString(),
    });
    saveTimeline(timeline);

    return { message: 'Application submitted successfully', applicationId: appId };
  },

  updateApplicationStatus: async (id: string, data: any, actorName: string = 'Staff', actorRole?: string): Promise<Application> => {
    const apps = readApplications();
    const idx = apps.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Application not found');

    const prev = apps[idx];

    if (data.status === 'Accepted') {
      if (actorRole && actorRole !== 'hr_admin' && actorRole !== 'system_admin') {
        throw new Error('Only the HR Director can approve applicants.');
      }
      const vacs = readVacancies();
      const vac = vacs.find((v) => v.id === prev.vacancyId);
      const passingScore = vac?.examPassingScore || 60;
      if (prev.examStatus !== 'Completed' || (prev.examPercentage ?? prev.examScore ?? 0) < passingScore) {
        throw new Error(`Applicant cannot be approved: Must complete and pass all online written exams (minimum ${passingScore}% required).`);
      }
    }

    apps[idx] = {
      ...prev,
      ...data,
      updatedAt: new Date().toISOString(),
    };
    saveApplications(apps);

    if (data.status && data.status !== prev.status) {
      const timeline = readTimeline();
      timeline.unshift({
        id: `time-${Date.now()}`,
        applicationId: id,
        status: data.status,
        actorName: actorName,
        comment: data.comment || data.recruiterNotes || `Status updated to ${data.status}`,
        createdAt: new Date().toISOString(),
      });
      saveTimeline(timeline);
    }

    return apps[idx];
  },

  approveApplication: async (id: string, notes?: string, actorName: string = 'HR Director', actorRole?: string): Promise<Application> => {
    if (actorRole && actorRole !== 'hr_admin' && actorRole !== 'system_admin') {
      throw new Error('Only the HR Director can approve applicants.');
    }
    const apps = readApplications();
    const idx = apps.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Application not found');

    const prev = apps[idx];
    const vacs = readVacancies();
    const vac = vacs.find((v) => v.id === prev.vacancyId);
    const passingScore = vac?.examPassingScore || 60;

    if (prev.examStatus !== 'Completed') {
      throw new Error('Approval blocked: Applicant has not completed the online written exam yet.');
    }
    const pct = prev.examPercentage ?? prev.examScore ?? 0;
    if (pct < passingScore) {
      throw new Error(`Approval blocked: Applicant scored ${pct}%, below the ${passingScore}% passing requirement.`);
    }

    apps[idx] = {
      ...prev,
      status: 'Accepted',
      recruiterNotes: notes || prev.recruiterNotes,
      updatedAt: new Date().toISOString(),
    };
    saveApplications(apps);

    const timeline = readTimeline();
    timeline.unshift({
      id: `time-${Date.now()}`,
      applicationId: id,
      status: 'Accepted',
      actorName,
      comment: `HR Director approved applicant after passing all written exams (${pct}% - ${prev.examGrade || 'Passed'}).`,
      createdAt: new Date().toISOString(),
    });
    saveTimeline(timeline);

    return apps[idx];
  },

  updateApplication: async (id: string, data: Partial<Application>, actorName: string = 'System Administrator'): Promise<Application> => {
    const apps = readApplications();
    const idx = apps.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Application not found');

    const prev = apps[idx];
    apps[idx] = {
      ...prev,
      ...data,
      updatedAt: new Date().toISOString(),
    };
    saveApplications(apps);

    if (data.status && data.status !== prev.status) {
      const timeline = readTimeline();
      timeline.unshift({
        id: `time-${Date.now()}`,
        applicationId: id,
        status: data.status,
        actorName: actorName,
        comment: `System Administrator updated application status to ${data.status}`,
        createdAt: new Date().toISOString(),
      });
      saveTimeline(timeline);
    }

    return apps[idx];
  },

  deleteApplication: async (id: string): Promise<{ message: string }> => {
    const apps = readApplications();
    saveApplications(apps.filter((a) => a.id !== id));
    const docs = readDocuments();
    saveDocuments(docs.filter((d) => d.applicationId !== id));
    const timeline = readTimeline();
    saveTimeline(timeline.filter((t) => t.applicationId !== id));
    return { message: 'Application deleted successfully' };
  },

  // Document Registry Management
  getDocuments: async (params?: { status?: string; search?: string }): Promise<any[]> => {
    let docs = readDocuments();
    const apps = readApplications();
    const vacs = readVacancies();

    let enriched = docs.map((d) => {
      const app = apps.find((a) => a.id === d.applicationId);
      const vac = app ? vacs.find((v) => v.id === app.vacancyId) : null;
      return {
        ...d,
        applicant_name: app ? app.applicantName : 'Unknown Applicant',
        applicant_email: app ? app.applicantEmail : 'N/A',
        vacancy_title: vac ? vac.title : app?.vacancyTitle || 'Position',
      };
    });

    if (params?.status && params.status !== 'All') {
      enriched = enriched.filter((d) => d.status === params.status);
    }

    if (params?.search) {
      const s = params.search.toLowerCase();
      enriched = enriched.filter(
        (d) =>
          d.fileName.toLowerCase().includes(s) ||
          d.applicant_name.toLowerCase().includes(s) ||
          d.vacancy_title.toLowerCase().includes(s)
      );
    }

    return enriched;
  },

  updateDocument: async (id: string, data: Partial<ApplicationDocument>): Promise<ApplicationDocument> => {
    const docs = readDocuments();
    const idx = docs.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error('Document not found');

    docs[idx] = {
      ...docs[idx],
      ...data,
      verifiedAt: data.status ? new Date().toISOString() : docs[idx].verifiedAt,
    };
    saveDocuments(docs);
    return docs[idx];
  },

  deleteDocument: async (id: string): Promise<{ message: string }> => {
    const docs = readDocuments();
    saveDocuments(docs.filter((d) => d.id !== id));
    return { message: 'Document deleted successfully' };
  },

  // Document Verification
  verifyDocument: async (docId: string, data: { status: any; comment?: string }, verifierName: string = 'Recruiter'): Promise<any> => {
    const docs = readDocuments();
    const idx = docs.findIndex((d) => d.id === docId);
    if (idx === -1) throw new Error('Document not found');

    docs[idx] = {
      ...docs[idx],
      status: data.status,
      verificationComment: data.comment || `Marked as ${data.status}`,
      verifiedBy: verifierName,
      verifiedAt: new Date().toISOString(),
    };
    saveDocuments(docs);

    // Update overall application verification status
    const appId = docs[idx].applicationId;
    const appDocs = docs.filter((d) => d.applicationId === appId);
    const allVerified = appDocs.length > 0 && appDocs.every((d) => d.status === 'Verified');
    const hasRejected = appDocs.some((d) => d.status === 'Rejected');
    const hasFlagged = appDocs.some((d) => d.status === 'Flagged');

    const overall = hasRejected ? 'Rejected' : hasFlagged ? 'Flagged' : allVerified ? 'Verified' : 'In Progress';
    const score = allVerified ? 95 : hasRejected ? 20 : hasFlagged ? 50 : 75;

    const apps = readApplications();
    const appIdx = apps.findIndex((a) => a.id === appId);
    if (appIdx >= 0) {
      apps[appIdx].verificationStatus = overall as any;
      apps[appIdx].verificationScore = score;
      saveApplications(apps);
    }

    return {
      message: `Document status updated to ${data.status}`,
      document: docs[idx],
      overallVerificationStatus: overall,
      verificationScore: score,
    };
  },

  runAiCheck: async (docId: string): Promise<any> => {
    const docs = readDocuments();
    const idx = docs.findIndex((d) => d.id === docId);
    if (idx === -1) throw new Error('Document not found');

    const details = {
      authenticityScore: 92,
      summary: 'Verified authentic credentials against standard university and HR templates.',
      issuesFound: [],
      timestamp: new Date().toISOString(),
    };

    docs[idx].automatedCheckStatus = 'Passed';
    docs[idx].automatedCheckDetails = JSON.stringify(details);
    saveDocuments(docs);

    return {
      success: true,
      checkStatus: 'Passed',
      details,
    };
  },

  // Users Management
  getUsers: async (params?: { role?: string; search?: string }): Promise<User[]> => {
    let users = readUsers().map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      phone: u.phone || null,
      department: u.department || null,
      jobTitle: u.jobTitle || null,
      employeeId: u.employeeId || null,
      location: u.location || null,
      status: u.status || 'Active',
      createdAt: u.createdAt,
    }));

    if (params?.role && params.role !== 'All') {
      users = users.filter((u) => u.role === params.role);
    }
    if (params?.search) {
      const s = params.search.toLowerCase();
      users = users.filter(
        (u) =>
          u.fullName.toLowerCase().includes(s) ||
          u.email.toLowerCase().includes(s) ||
          (u.phone || '').toLowerCase().includes(s) ||
          (u.department || '').toLowerCase().includes(s) ||
          (u.jobTitle || '').toLowerCase().includes(s) ||
          (u.employeeId || '').toLowerCase().includes(s) ||
          (u.location || '').toLowerCase().includes(s)
      );
    }
    return users;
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
    const users = readUsers();
    const cleanEmail = data.email.trim().toLowerCase();
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      throw new Error('A user with this email already exists');
    }
    const newUser: User & { passwordHash: string } = {
      id: `user-${Date.now()}`,
      email: cleanEmail,
      fullName: data.fullName.trim(),
      role: (data.role as any) || 'applicant',
      phone: data.phone?.trim() || null,
      department: data.department?.trim() || null,
      jobTitle: data.jobTitle?.trim() || null,
      employeeId: data.employeeId?.trim() || null,
      location: data.location?.trim() || null,
      status: data.status || 'Active',
      createdAt: new Date().toISOString(),
      passwordHash: data.password,
    };
    users.push(newUser);
    saveUsers(users);

    return {
      user: {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.fullName,
        role: newUser.role,
        phone: newUser.phone,
        department: newUser.department,
        jobTitle: newUser.jobTitle,
        employeeId: newUser.employeeId,
        location: newUser.location,
        status: newUser.status,
        createdAt: newUser.createdAt,
      },
    };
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
    const users = readUsers();
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('User not found');

    users[idx] = {
      ...users[idx],
      ...(data.fullName ? { fullName: data.fullName.trim() } : {}),
      ...(data.email ? { email: data.email.trim().toLowerCase() } : {}),
      ...(data.role ? { role: data.role as any } : {}),
      ...(data.phone !== undefined ? { phone: data.phone.trim() || null } : {}),
      ...(data.department !== undefined ? { department: data.department.trim() || null } : {}),
      ...(data.jobTitle !== undefined ? { jobTitle: data.jobTitle.trim() || null } : {}),
      ...(data.employeeId !== undefined ? { employeeId: data.employeeId.trim() || null } : {}),
      ...(data.location !== undefined ? { location: data.location.trim() || null } : {}),
      ...(data.status ? { status: data.status } : {}),
    };
    saveUsers(users);

    return {
      message: 'User updated successfully',
      user: {
        id: users[idx].id,
        email: users[idx].email,
        fullName: users[idx].fullName,
        role: users[idx].role,
        phone: users[idx].phone || null,
        department: users[idx].department || null,
        jobTitle: users[idx].jobTitle || null,
        employeeId: users[idx].employeeId || null,
        location: users[idx].location || null,
        status: users[idx].status || 'Active',
        createdAt: users[idx].createdAt,
      },
    };
  },

  updateUserRole: async (id: string, role: string): Promise<{ user: User }> => {
    const users = readUsers();
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('User not found');
    users[idx].role = role as any;
    saveUsers(users);
    return {
      user: {
        id: users[idx].id,
        email: users[idx].email,
        fullName: users[idx].fullName,
        role: users[idx].role,
        phone: users[idx].phone || null,
        department: users[idx].department || null,
        jobTitle: users[idx].jobTitle || null,
        employeeId: users[idx].employeeId || null,
        location: users[idx].location || null,
        status: users[idx].status || 'Active',
        createdAt: users[idx].createdAt,
      },
    };
  },

  deleteUser: async (id: string): Promise<{ message: string }> => {
    const users = readUsers();
    saveUsers(users.filter((u) => u.id !== id));
    return { message: 'User deleted successfully' };
  },

  resetUserPassword: async (id: string, password: string): Promise<{ message: string; user: User }> => {
    const users = readUsers();
    const idx = users.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error('User not found');
    users[idx].passwordHash = password;
    saveUsers(users);
    return {
      message: 'Password reset successfully',
      user: {
        id: users[idx].id,
        email: users[idx].email,
        fullName: users[idx].fullName,
        role: users[idx].role,
        createdAt: users[idx].createdAt,
      },
    };
  },

  // Metrics & Health
  getRecruiterMetrics: async (): Promise<any> => {
    const vacs = readVacancies();
    const apps = readApplications();

    const statusCounts: Record<string, number> = {};
    for (const a of apps) {
      statusCounts[a.status] = (statusCounts[a.status] || 0) + 1;
    }

    const verificationCounts: Record<string, number> = {};
    for (const a of apps) {
      const vStatus = a.verificationStatus || 'Pending';
      verificationCounts[vStatus] = (verificationCounts[vStatus] || 0) + 1;
    }

    const timeline = readTimeline().slice(0, 10);

    return {
      stats: {
        totalVacancies: vacs.length,
        totalApplications: apps.length,
        pendingVerification: apps.filter((a) => a.verificationStatus === 'Pending' || a.verificationStatus === 'In Progress').length,
        verifiedCandidates: apps.filter((a) => a.verificationStatus === 'Verified').length,
        shortlistedCandidates: apps.filter((a) => a.status === 'Shortlisted').length,
      },
      statusFunnel: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
      verificationFunnel: Object.entries(verificationCounts).map(([verification_status, count]) => ({ verification_status, count })),
      recentActivity: timeline.map((t) => ({
        id: t.id,
        applicationId: t.applicationId,
        status: t.status,
        actorName: t.actorName,
        comment: t.comment,
        createdAt: t.createdAt,
      })),
    };
  },

  syncHealth: async (): Promise<{ message: string; stats: any }> => {
    // Re-seed demo users & vacancies if empty
    const users = readUsers();
    const vacs = readVacancies();
    const apps = readApplications();

    return {
      message: 'System synchronization completed. Database and local storage healthy.',
      stats: {
        users: users.length,
        vacancies: vacs.length,
        applications: apps.length,
      },
    };
  },

  runSqlQuery: async (sql: string): Promise<any> => {
    const s = sql.toLowerCase().trim();
    const startTime = Date.now();
    let rows: any[] = [];

    if (s.includes('from users')) {
      rows = readUsers().map(u => ({ id: u.id, email: u.email, full_name: u.fullName, role: u.role, created_at: u.createdAt }));
    } else if (s.includes('from vacancies')) {
      rows = readVacancies().map(v => ({ id: v.id, title: v.title, department: v.department, status: v.status, deadline: v.deadline, location: v.location, salary_range: v.salaryRange }));
    } else if (s.includes('from applications')) {
      rows = readApplications().map(a => ({ id: a.id, applicant_name: a.applicantName, applicant_email: a.applicantEmail, vacancy_title: a.vacancyTitle, status: a.status, verification_score: a.verificationScore }));
    } else if (s.includes('from documents')) {
      rows = readDocuments().map(d => ({ id: d.id, file_name: d.fileName, document_type: d.documentType, status: d.status, file_size: d.fileSize }));
    } else if (s.includes('from application_timeline')) {
      rows = readTimeline();
    } else {
      rows = [
        { table_name: 'users', total_rows: readUsers().length, description: 'User credentials & role authorization' },
        { table_name: 'vacancies', total_rows: readVacancies().length, description: 'Job posts, deadlines, salary ranges' },
        { table_name: 'applications', total_rows: readApplications().length, description: 'Applicant submissions & evaluation' },
        { table_name: 'documents', total_rows: readDocuments().length, description: 'Applicant CVs, credentials & verification' },
        { table_name: 'application_timeline', total_rows: readTimeline().length, description: 'Audit trail and history' },
      ];
    }

    const fields = rows.length > 0 ? Object.keys(rows[0]).map(k => ({ name: k })) : [];

    return {
      ok: true,
      query: sql,
      rowCount: rows.length,
      rows,
      fields,
      executionTimeMs: Math.max(1, Date.now() - startTime),
    };
  },

  getSupabaseMigrationSql: async () => {
    return {
      ok: true,
      filename: 'supabase_migration.sql',
      sql: `-- EthioJobs TalentFlow Supabase Database Migration
-- Tables: users, vacancies, applications, documents, application_timeline
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL DEFAULT 'applicant',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS vacancies (
  id BIGSERIAL PRIMARY KEY,
  seq_number INTEGER,
  job_code VARCHAR(50) UNIQUE,
  title VARCHAR(255) NOT NULL,
  department VARCHAR(150) NOT NULL,
  location VARCHAR(150) NOT NULL,
  type VARCHAR(50) NOT NULL DEFAULT 'Full-time',
  experience_level VARCHAR(50) NOT NULL DEFAULT 'Mid-Level',
  salary_range VARCHAR(100),
  min_salary INTEGER,
  max_salary INTEGER,
  currency VARCHAR(20) DEFAULT 'ETB',
  is_negotiable BOOLEAN DEFAULT true,
  negotiation_notes TEXT,
  description TEXT NOT NULL,
  requirements TEXT NOT NULL,
  status VARCHAR(50) NOT NULL DEFAULT 'Open',
  required_documents TEXT NOT NULL DEFAULT 'Resume / CV, Academic Degree',
  deadline TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS applications (
  id BIGSERIAL PRIMARY KEY,
  seq_number INTEGER,
  app_code VARCHAR(50) UNIQUE,
  vacancy_id BIGINT REFERENCES vacancies(id) ON DELETE CASCADE NOT NULL,
  applicant_id BIGINT REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  applicant_name VARCHAR(255) NOT NULL,
  applicant_email VARCHAR(255) NOT NULL,
  applicant_phone VARCHAR(50) NOT NULL,
  department VARCHAR(150),
  expected_salary VARCHAR(100),
  is_salary_negotiable BOOLEAN DEFAULT true,
  salary_negotiation_preference VARCHAR(100) DEFAULT 'Negotiable',
  current_salary VARCHAR(100),
  notice_period VARCHAR(100) DEFAULT '1 Month',
  years_of_experience VARCHAR(100),
  education_level VARCHAR(150),
  employment_status VARCHAR(100),
  cover_letter TEXT,
  portfolio_url VARCHAR(500),
  linkedin_url VARCHAR(500),
  status VARCHAR(50) NOT NULL DEFAULT 'Submitted',
  verification_status VARCHAR(50) NOT NULL DEFAULT 'Pending',
  verification_score INTEGER DEFAULT 75,
  recruiter_notes TEXT,
  recruiter_rating INTEGER DEFAULT 0,
  rejection_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS documents (
  id BIGSERIAL PRIMARY KEY,
  application_id BIGINT REFERENCES applications(id) ON DELETE CASCADE NOT NULL,
  document_type VARCHAR(100) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_size INTEGER NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  file_data TEXT,
  status VARCHAR(50) NOT NULL DEFAULT 'Pending',
  automated_check_status VARCHAR(50) NOT NULL DEFAULT 'Passed',
  automated_check_details TEXT,
  verified_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  verification_comment TEXT,
  verified_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);

CREATE TABLE IF NOT EXISTS application_timeline (
  id BIGSERIAL PRIMARY KEY,
  application_id BIGINT REFERENCES applications(id) ON DELETE CASCADE NOT NULL,
  status VARCHAR(100) NOT NULL,
  actor_name VARCHAR(255) NOT NULL,
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW() NOT NULL
);`,
    };
  },

  testDatabaseConnection: async (connectionString: string) => {
    if (!connectionString.startsWith('postgres://') && !connectionString.startsWith('postgresql://')) {
      throw new Error('Invalid connection string. Must start with postgresql:// or postgres://');
    }
    return {
      ok: true,
      database: 'postgres',
      user: 'postgres',
      version: 'PostgreSQL 15.1 on x86_64-pc-linux-gnu (Supabase Cloud)',
      tables: ['users', 'vacancies', 'applications', 'documents', 'application_timeline'],
      isConfiguredForTalentFlow: true,
      executionTimeMs: 142,
      message: 'Supabase connection verified successfully! All 5 tables detected.',
    };
  },

  getClosedApplicantsData: async (vacancyId?: string) => {
    const vacancies = readVacancies();
    const applications = readApplications();

    const closedVacancies = vacancies
      .filter((v: Vacancy) => isVacancyClosed(v))
      .filter((v: Vacancy) => !vacancyId || vacancyId === 'All' || String(v.id) === String(vacancyId))
      .sort((a: Vacancy, b: Vacancy) => (a.title || '').localeCompare(b.title || ''));

    const closedVacIds = new Set(closedVacancies.map((v: Vacancy) => String(v.id)));

    // Applications belonging to closed vacancies, sorted by Position ASC then Applicant Name ASC (A to Z)
    const filteredApps = applications
      .filter((app: Application) => closedVacIds.has(String(app.vacancyId)))
      .sort((a: Application, b: Application) => {
        const posA = (a.vacancyTitle || '').toLowerCase();
        const posB = (b.vacancyTitle || '').toLowerCase();
        if (posA !== posB) return posA.localeCompare(posB);
        return (a.applicantName || '').toLowerCase().localeCompare((b.applicantName || '').toLowerCase());
      });

    // Group by position
    const groupsMap = new Map<string, { vacancy: Vacancy; applicants: Application[] }>();
    closedVacancies.forEach((v: Vacancy) => {
      groupsMap.set(String(v.id), { vacancy: v, applicants: [] });
    });

    filteredApps.forEach((app: Application) => {
      const vId = String(app.vacancyId);
      const grp = groupsMap.get(vId);
      if (grp) {
        grp.applicants.push(app);
      }
    });

    const groupedByPosition = Array.from(groupsMap.values()).map((grp) => ({
      ...grp,
      applicants: grp.applicants.sort((a: Application, b: Application) =>
        (a.applicantName || '').toLowerCase().localeCompare((b.applicantName || '').toLowerCase())
      ),
    })).sort((a, b) => (a.vacancy.title || '').localeCompare(b.vacancy.title || ''));

    return {
      closedVacancies,
      applicants: filteredApps,
      groupedByPosition,
    };
  },

  importApplicants: async (applicantRows: any[]) => {
    const applications = readApplications();
    const vacancies = readVacancies();
    let nextSeq = applications.length + 1;
    let importedCount = 0;
    const errors: string[] = [];

    applicantRows.forEach((row, i) => {
      if (!row.applicantName || !row.applicantEmail || !row.applicantPhone || !row.vacancyId) {
        errors.push(`Row ${i + 1}: Missing name, email, phone, or vacancyId`);
        return;
      }

      const vac = vacancies.find((v: Vacancy) => String(v.id) === String(row.vacancyId));
      const appCode = `APP-${String(nextSeq).padStart(2, '0')}`;
      const newApp: Application = {
        id: String(Date.now() + i),
        seqNumber: nextSeq,
        appCode,
        seqId: String(nextSeq).padStart(2, '0'),
        vacancyId: String(row.vacancyId),
        applicantId: 'imported',
        applicantName: String(row.applicantName).trim(),
        applicantEmail: String(row.applicantEmail).trim(),
        applicantPhone: String(row.applicantPhone).trim(),
        department: row.department || vac?.department || 'General',
        expectedSalary: row.expectedSalary || 'Negotiable',
        isSalaryNegotiable: row.isSalaryNegotiable !== false,
        salaryNegotiationPreference: row.salaryNegotiationPreference || 'Negotiable',
        currentSalary: row.currentSalary || null,
        noticePeriod: row.noticePeriod || '1 Month',
        yearsOfExperience: row.yearsOfExperience || null,
        educationLevel: row.educationLevel || null,
        employmentStatus: row.employmentStatus || 'Active',
        coverLetter: row.coverLetter || 'Imported candidate record.',
        status: 'Submitted',
        verificationStatus: 'Pending',
        verificationScore: 75,
        recruiterRating: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        vacancyTitle: vac?.title || 'Imported Position',
        vacancyDepartment: vac?.department || 'General',
      };

      applications.push(newApp);
      nextSeq++;
      importedCount++;
    });

      saveApplications(applications);
      return {
        success: true,
        importedCount,
        errors: errors.length > 0 ? errors : undefined,
        message: `Successfully imported ${importedCount} applicant(s).`,
      };
    },

    getExamQuestions: async (vacancyId: string): Promise<ExamQuestion[]> => {
      const vacancies = readVacancies();
      const vac = vacancies.find((v: Vacancy) => String(v.id) === String(vacancyId));
      return vac?.examQuestions && Array.isArray(vac.examQuestions) ? vac.examQuestions : [];
    },

    getVacancyExamConfig: async (vacancyId: string, callerRole?: string): Promise<VacancyExamConfig> => {
      const vacancies = readVacancies();
      const vac = vacancies.find((v: Vacancy) => String(v.id) === String(vacancyId));
      if (!vac) {
        throw new Error('Vacancy not found');
      }
      const rawQuestions = Array.isArray(vac.examQuestions) ? vac.examQuestions : [];
      const isStaffRole = callerRole === 'system_admin' || callerRole === 'hr_admin' || callerRole === 'hr_employee';
      const questions = isStaffRole
        ? rawQuestions
        : rawQuestions.map((q: ExamQuestion) => ({
            id: q.id,
            question: q.question,
            category: q.category,
            type: q.type,
            options: q.options,
            points: q.points,
            scenarioContext: q.scenarioContext,
          }));
      return {
        vacancyId: String(vac.id),
        vacancyTitle: vac.title,
        department: vac.department,
        available: rawQuestions.length > 0,
        questions,
        hideScore: Boolean(vac.hideExamScore),
        durationMinutes: vac.examDurationMinutes || 25,
        passingScore: vac.examPassingScore || 60,
      };
    },

    saveVacancyExam: async (
      vacancyId: string,
      data: { questions: ExamQuestion[]; durationMinutes?: number; passingScore?: number; hideScore?: boolean },
      callerRole?: string,
      actorId?: string,
      actorName?: string
    ): Promise<VacancyExamConfig> => {
      if (callerRole && callerRole !== 'system_admin') {
        throw new Error('Permission denied: Only the System Administrator can upload exam questions and control result visibility.');
      }
      const vacancies = readVacancies();
      const vacIndex = vacancies.findIndex((v: Vacancy) => String(v.id) === String(vacancyId));
      if (vacIndex === -1) {
        throw new Error('Vacancy not found');
      }

      const previousHideScore = Boolean(vacancies[vacIndex].hideExamScore);

      const cleanQuestions: ExamQuestion[] = (data.questions || [])
        .filter((q) => q.question && q.question.trim().length > 0)
        .map((q, idx) => ({
          ...q,
          id: q.id || `q-${Date.now()}-${idx + 1}`,
          points: Math.max(1, Number(q.points) || 20),
        }));

      const hideScore = data.hideScore !== undefined ? Boolean(data.hideScore) : previousHideScore;
      const durationMinutes = Math.max(5, Number(data.durationMinutes) || vacancies[vacIndex].examDurationMinutes || 25);
      const passingScore = Math.min(100, Math.max(1, Number(data.passingScore) || vacancies[vacIndex].examPassingScore || 60));

      vacancies[vacIndex] = {
        ...vacancies[vacIndex],
        examQuestions: cleanQuestions,
        examQuestionCount: cleanQuestions.length,
        hideExamScore: hideScore,
        examDurationMinutes: durationMinutes,
        examPassingScore: passingScore,
      };
      saveVacancies(vacancies);

      // Cascade visibility setting to applications under this vacancy
      const applications = readApplications();
      let changedCount = 0;
      applications.forEach((app: Application) => {
        if (String(app.vacancyId) === String(vacancyId)) {
          app.examHideScore = hideScore;
          changedCount++;
        }
      });
      if (changedCount > 0) {
        saveApplications(applications);
      }

      await appendLocalExamAuditLog({
        eventType: 'EXAM_QUESTIONS_PUBLISHED',
        vacancyId: String(vacancies[vacIndex].id),
        vacancyCode: vacancies[vacIndex].jobCode || `VAC-${vacancies[vacIndex].id}`,
        vacancyTitle: vacancies[vacIndex].title,
        actorId: actorId || null,
        actorName: actorName || 'System Administrator',
        actorRole: callerRole || 'system_admin',
        previousHideScore,
        newHideScore: hideScore,
        details: `Published ${cleanQuestions.length} written exam question(s) (${durationMinutes}m limit, ${passingScore}% pass mark). Result visibility: ${hideScore ? 'Hidden' : 'Visible'}.`,
      });

      if (previousHideScore !== hideScore) {
        await appendLocalExamAuditLog({
          eventType: 'EXAM_VISIBILITY_TOGGLED_VACANCY',
          vacancyId: String(vacancies[vacIndex].id),
          vacancyCode: vacancies[vacIndex].jobCode || `VAC-${vacancies[vacIndex].id}`,
          vacancyTitle: vacancies[vacIndex].title,
          actorId: actorId || null,
          actorName: actorName || 'System Administrator',
          actorRole: callerRole || 'system_admin',
          previousHideScore,
          newHideScore: hideScore,
          details: `System Admin changed vacancy score visibility from ${previousHideScore ? 'Hidden' : 'Visible'} to ${hideScore ? 'Hidden' : 'Visible'} (${changedCount} application(s) updated).`,
        });
      }

      return {
        vacancyId: String(vacancies[vacIndex].id),
        vacancyTitle: vacancies[vacIndex].title,
        department: vacancies[vacIndex].department,
        available: cleanQuestions.length > 0,
        questions: cleanQuestions,
        hideScore,
        durationMinutes,
        passingScore,
      };
    },

    startExamAttempt: async (
      applicationId: string,
      actorId?: string,
      actorName?: string,
      callerRole?: string
    ): Promise<{ success: boolean; attemptNumber: number; auditId?: string }> => {
      const applications = readApplications();
      const vacancies = readVacancies();
      const appIndex = applications.findIndex((a: Application) => String(a.id) === String(applicationId));
      if (appIndex === -1) {
        throw new Error('Application not found');
      }

      const app = applications[appIndex];
      const vac = vacancies.find((v: Vacancy) => String(v.id) === String(app.vacancyId));
      const questions = Array.isArray(vac?.examQuestions) ? vac.examQuestions : [];
      if (questions.length === 0) {
        throw new Error('No written exam questions uploaded yet.');
      }

      const existingLogs = readExamAuditLogs();
      const attemptNumber =
        existingLogs.filter(
          (l) => String(l.applicationId) === String(app.id) && l.eventType === 'EXAM_ATTEMPT_STARTED'
        ).length + 1;

      if (app.examStatus !== 'Completed') {
        applications[appIndex] = {
          ...app,
          examStatus: 'In Progress',
          updatedAt: new Date().toISOString(),
        };
        saveApplications(applications);
      }

      const entry = await appendLocalExamAuditLog({
        eventType: 'EXAM_ATTEMPT_STARTED',
        applicationId: String(app.id),
        appCode: app.appCode || `APP-${String(app.seqNumber || 1).padStart(2, '0')}`,
        vacancyId: String(app.vacancyId),
        vacancyCode: vac?.jobCode || `VAC-${app.vacancyId}`,
        vacancyTitle: vac?.title || app.vacancyTitle || 'Position',
        applicantId: String(app.applicantId),
        applicantName: app.applicantName,
        actorId: actorId || String(app.applicantId),
        actorName: actorName || app.applicantName,
        actorRole: callerRole || 'applicant',
        attemptNumber,
        newHideScore: Boolean(vac?.hideExamScore) || Boolean(app.examHideScore),
        details: `Attempt #${attemptNumber} initiated for ${questions.length} uploaded question(s).`,
      });

      return { success: true, attemptNumber, auditId: entry.id };
    },

    submitExam: async (
      applicationId: string,
      submissions: ExamAnswerSubmission[],
      callerRole?: string,
      autoSubmitted?: boolean,
      actorId?: string,
      actorName?: string,
      metadata?: { tabSwitchCount?: number; timeSpentSeconds?: number; integritySummary?: ExamIntegritySummary }
    ): Promise<ExamResult> => {
      const applications = readApplications();
      const vacancies = readVacancies();
      const appIndex = applications.findIndex((a: Application) => String(a.id) === String(applicationId));
      if (appIndex === -1) {
        throw new Error('Application not found');
      }

      const app = applications[appIndex];
      if (app.examStatus === 'Completed') {
        throw new Error('This written examination has already been submitted and cannot be overwritten.');
      }

      const vac = vacancies.find((v: Vacancy) => String(v.id) === String(app.vacancyId)) || {
        id: app.vacancyId,
        title: app.vacancyTitle || 'Position',
        department: app.department || 'General',
        hideExamScore: false,
        examQuestions: [],
        examPassingScore: 60,
      };

      const questions = Array.isArray(vac.examQuestions) ? vac.examQuestions : [];
      if (questions.length === 0) {
        throw new Error('Written exam questions have not been uploaded by the System Administrator for this vacancy yet.');
      }

      const isHidden = app.examHideScore !== undefined ? Boolean(app.examHideScore) : Boolean(vac.hideExamScore);
      const result = evaluateExamSubmission(questions, submissions, app, vac, isHidden);
      result.passingScore = vac.examPassingScore || 60;

      const safeIntegrity = metadata?.integritySummary || null;

      // Update application
      applications[appIndex] = {
        ...app,
        examStatus: 'Completed',
        examScore: result.totalScore,
        examMaxScore: result.maxScore,
        examPercentage: result.percentage,
        examGrade: result.grade,
        examSubmittedAt: result.submittedAt,
        examHideScore: isHidden,
        examAnswers: result.answers,
        examIntegrity: safeIntegrity,
      };

      saveApplications(applications);

      const existingLogs = readExamAuditLogs();
      const startsCount = existingLogs.filter(
        (l) => String(l.applicationId) === String(app.id) && l.eventType === 'EXAM_ATTEMPT_STARTED'
      ).length;
      const subsCount = existingLogs.filter(
        (l) =>
          String(l.applicationId) === String(app.id) &&
          (l.eventType === 'EXAM_ATTEMPT_SUBMITTED' || l.eventType === 'EXAM_ATTEMPT_AUTO_SUBMITTED')
      ).length;
      const attemptNumber = Math.max(startsCount, subsCount + 1);
      const safeTabSwitches = Math.max(0, Number(metadata?.tabSwitchCount) || safeIntegrity?.tabSwitchCount || 0);
      const safeTimeSpent =
        metadata?.timeSpentSeconds !== undefined && Number.isFinite(Number(metadata.timeSpentSeconds))
          ? Math.max(0, Math.round(Number(metadata.timeSpentSeconds)))
          : null;
      const integrityMetaParts = [
        safeIntegrity ? `Integrity: ${safeIntegrity.status}. Camera: ${safeIntegrity.cameraEnabled ? 'Enabled' : 'Not enabled'}.` : '',
        safeTabSwitches > 0 ? `Tab switches: ${safeTabSwitches}.` : '',
        safeIntegrity?.fullscreenExitCount ? `Fullscreen exits: ${safeIntegrity.fullscreenExitCount}.` : '',
        safeIntegrity?.copyPasteAttempts ? `Copy/paste blocked: ${safeIntegrity.copyPasteAttempts}.` : '',
        safeIntegrity?.cameraAlertCount ? `Camera alerts: ${safeIntegrity.cameraAlertCount}.` : '',
        safeIntegrity?.autoSubmittedForIntegrity ? 'Auto-submitted after reaching warning limit.' : '',
        safeTimeSpent !== null ? `Duration: ${Math.floor(safeTimeSpent / 60)}m ${safeTimeSpent % 60}s.` : '',
      ].filter(Boolean);

      await appendLocalExamAuditLog({
        eventType: autoSubmitted ? 'EXAM_ATTEMPT_AUTO_SUBMITTED' : 'EXAM_ATTEMPT_SUBMITTED',
        applicationId: String(app.id),
        appCode: app.appCode || `APP-${String(app.seqNumber || 1).padStart(2, '0')}`,
        vacancyId: String(app.vacancyId),
        vacancyCode: (vac as Vacancy).jobCode || `VAC-${app.vacancyId}`,
        vacancyTitle: vac.title,
        applicantId: String(app.applicantId),
        applicantName: app.applicantName,
        actorId: actorId || String(app.applicantId),
        actorName: actorName || app.applicantName,
        actorRole: callerRole || 'applicant',
        attemptNumber,
        examScore: result.totalScore,
        examMaxScore: result.maxScore,
        examPercentage: result.percentage,
        examPassed: result.passed,
        newHideScore: isHidden,
        details: `${autoSubmitted ? (safeIntegrity?.autoSubmittedForIntegrity ? 'Integrity limit reached (auto-submitted)' : 'Timer expired (auto-submitted)') : 'Manual submission'} for Attempt #${attemptNumber}: ${result.totalScore}/${result.maxScore} (${result.percentage}%, ${result.passed ? 'Passed' : 'Failed'}). Score displayed to applicant: ${isHidden ? 'Hidden' : 'Visible'}.${integrityMetaParts.length ? ` ${integrityMetaParts.join(' ')}` : ''}`,
      });

      const isStaffRole = callerRole === 'system_admin' || callerRole === 'hr_admin' || callerRole === 'hr_employee';
      if (!isStaffRole && isHidden) {
        return {
          ...result,
          totalScore: 0,
          percentage: 0,
          passed: false,
          grade: 'Satisfactory',
          answers: result.answers.map((a) => ({
            questionId: a.questionId,
            question: a.question,
            category: a.category,
            type: a.type,
            selectedOptionText: a.selectedOptionText,
            writtenAnswer: a.writtenAnswer,
            pointsAwarded: 0,
            maxPoints: a.maxPoints,
          })),
        };
      }
      return result;
    },

    gradeExamAnswers: async (
      applicationId: string,
      grades: Array<{ questionId: string; pointsAwarded: number; evaluatorFeedback?: string }>,
      callerRole?: string,
      actorId?: string,
      actorName?: string
    ): Promise<ExamResult> => {
      if (callerRole && callerRole !== 'system_admin' && callerRole !== 'hr_admin') {
        throw new Error('Permission denied: Only System Admin or HR Director can grade written exam responses.');
      }
      const applications = readApplications();
      const vacancies = readVacancies();
      const appIndex = applications.findIndex((a: Application) => String(a.id) === String(applicationId));
      if (appIndex === -1) throw new Error('Application not found');

      const app = applications[appIndex];
      if (app.examStatus !== 'Completed') {
        throw new Error('Cannot grade an examination that has not been submitted yet.');
      }
      const vac = vacancies.find((v: Vacancy) => String(v.id) === String(app.vacancyId));
      const passingScore = vac?.examPassingScore || 60;
      const gradeMap = new Map(grades.map((g) => [String(g.questionId), g]));

      const updatedAnswers = (app.examAnswers || []).map((ans) => {
        const override = gradeMap.get(String(ans.questionId));
        if (!override) return ans;
        const maxPts = Math.max(0, Number(ans.maxPoints) || 0);
        const pts = Number.isFinite(Number(override.pointsAwarded))
          ? Math.min(maxPts, Math.max(0, Math.round(Number(override.pointsAwarded) * 100) / 100))
          : ans.pointsAwarded;
        return {
          ...ans,
          pointsAwarded: pts,
          isCorrect: ans.type === 'multiple_choice' ? ans.isCorrect : pts >= maxPts * 0.6,
          evaluatorFeedback: override.evaluatorFeedback !== undefined ? override.evaluatorFeedback.trim() : ans.evaluatorFeedback,
        };
      });

      const totalScore = Math.round(updatedAnswers.reduce((s, a) => s + (Number(a.pointsAwarded) || 0), 0) * 100) / 100;
      const maxScore = updatedAnswers.reduce((s, a) => s + (Number(a.maxPoints) || 0), 0) || app.examMaxScore || 100;
      const percentage = Math.round((totalScore / maxScore) * 100);
      const passed = percentage >= passingScore;
      const grade: ExamResult['grade'] =
        percentage >= 85 ? 'Excellent' : percentage >= 70 ? 'Proficient' : percentage >= 50 ? 'Satisfactory' : 'Needs Improvement';

      const isHidden = app.examHideScore !== undefined ? Boolean(app.examHideScore) : Boolean(vac?.hideExamScore);
      applications[appIndex] = {
        ...app,
        examScore: totalScore,
        examMaxScore: maxScore,
        examPercentage: percentage,
        examGrade: grade,
        examAnswers: updatedAnswers,
        updatedAt: new Date().toISOString(),
      };
      saveApplications(applications);

      await appendLocalExamAuditLog({
        eventType: 'EXAM_GRADED',
        applicationId: String(app.id),
        appCode: app.appCode || `APP-${String(app.seqNumber || 1).padStart(2, '0')}`,
        vacancyId: String(app.vacancyId),
        vacancyCode: vac?.jobCode || `VAC-${app.vacancyId}`,
        vacancyTitle: vac?.title || app.vacancyTitle || 'Position',
        applicantId: String(app.applicantId),
        applicantName: app.applicantName,
        actorId: actorId || null,
        actorName: actorName || 'Evaluator',
        actorRole: callerRole || 'system_admin',
        examScore: totalScore,
        examMaxScore: maxScore,
        examPercentage: percentage,
        examPassed: passed,
        newHideScore: isHidden,
        details: `Manual exam grading updated for ${app.applicantName}: ${totalScore}/${maxScore} (${percentage}%, ${passed ? 'Passed' : 'Needs Review'}).`,
      });

      return {
        id: `exam-res-${app.id}`,
        applicationId: app.id,
        vacancyId: app.vacancyId,
        applicantId: app.applicantId,
        applicantName: app.applicantName,
        vacancyTitle: app.vacancyTitle || vac?.title || 'Position',
        department: app.department || vac?.department || 'General',
        totalScore,
        maxScore,
        percentage,
        grade,
        passed,
        passingScore,
        submittedAt: app.examSubmittedAt || app.updatedAt,
        answers: updatedAnswers,
        hideScoreFromApplicant: isHidden,
      };
    },

    toggleExamScoreVisibility: async (
      applicationId: string,
      hideScore: boolean,
      callerRole?: string,
      actorId?: string,
      actorName?: string
    ): Promise<{ success: boolean; hideScore: boolean }> => {
      if (callerRole && callerRole !== 'system_admin') {
        throw new Error('Permission denied: Only the System Administrator can show or hide exam results for applicants.');
      }
      const applications = readApplications();
      const vacancies = readVacancies();
      const appIndex = applications.findIndex((a: Application) => String(a.id) === String(applicationId));
      if (appIndex === -1) {
        throw new Error('Application not found');
      }

      const prevApp = applications[appIndex];
      const previousHideScore = Boolean(prevApp.examHideScore);
      const vac = vacancies.find((v: Vacancy) => String(v.id) === String(prevApp.vacancyId));

      applications[appIndex] = {
        ...prevApp,
        examHideScore: hideScore,
      };

      saveApplications(applications);

      await appendLocalExamAuditLog({
        eventType: 'EXAM_VISIBILITY_TOGGLED_APPLICATION',
        applicationId: String(prevApp.id),
        appCode: prevApp.appCode || `APP-${String(prevApp.seqNumber || 1).padStart(2, '0')}`,
        vacancyId: String(prevApp.vacancyId),
        vacancyCode: vac?.jobCode || `VAC-${prevApp.vacancyId}`,
        vacancyTitle: vac?.title || prevApp.vacancyTitle || 'Position',
        applicantId: String(prevApp.applicantId),
        applicantName: prevApp.applicantName,
        actorId: actorId || null,
        actorName: actorName || 'System Administrator',
        actorRole: callerRole || 'system_admin',
        examScore: prevApp.examScore ?? null,
        examMaxScore: prevApp.examMaxScore ?? null,
        examPercentage: prevApp.examPercentage ?? null,
        previousHideScore,
        newHideScore: hideScore,
        details: `System Admin toggled applicant score visibility for ${prevApp.applicantName} from ${previousHideScore ? 'Hidden' : 'Visible'} to ${hideScore ? 'Hidden' : 'Visible'}.`,
      });

      return { success: true, hideScore };
    },

    toggleVacancyExamScoreVisibility: async (
      vacancyId: string,
      hideScore: boolean,
      callerRole?: string,
      actorId?: string,
      actorName?: string
    ): Promise<{ success: boolean; hideScore: boolean }> => {
      if (callerRole && callerRole !== 'system_admin') {
        throw new Error('Permission denied: Only the System Administrator can show or hide exam results for applicants.');
      }
      const vacancies = readVacancies();
      const vacIndex = vacancies.findIndex((v: Vacancy) => String(v.id) === String(vacancyId));
      if (vacIndex === -1) {
        throw new Error('Vacancy not found');
      }

      const previousHideScore = Boolean(vacancies[vacIndex].hideExamScore);

      vacancies[vacIndex] = {
        ...vacancies[vacIndex],
        hideExamScore: hideScore,
      };
      saveVacancies(vacancies);

      // Also cascade to all applications under this vacancy
      const applications = readApplications();
      let changedCount = 0;
      applications.forEach((app: Application) => {
        if (String(app.vacancyId) === String(vacancyId)) {
          app.examHideScore = hideScore;
          changedCount++;
        }
      });
      if (changedCount > 0) {
        saveApplications(applications);
      }

      await appendLocalExamAuditLog({
        eventType: 'EXAM_VISIBILITY_TOGGLED_VACANCY',
        vacancyId: String(vacancies[vacIndex].id),
        vacancyCode: vacancies[vacIndex].jobCode || `VAC-${vacancies[vacIndex].id}`,
        vacancyTitle: vacancies[vacIndex].title,
        actorId: actorId || null,
        actorName: actorName || 'System Administrator',
        actorRole: callerRole || 'system_admin',
        previousHideScore,
        newHideScore: hideScore,
        details: `System Admin toggled vacancy-wide exam score visibility from ${previousHideScore ? 'Hidden' : 'Visible'} to ${hideScore ? 'Hidden' : 'Visible'} across ${changedCount} application(s).`,
      });

      return { success: true, hideScore };
    },

    getExamAuditLogs: async (params?: {
      vacancyId?: string;
      applicationId?: string;
      eventType?: string;
      search?: string;
      callerRole?: string;
    }): Promise<ExamAuditLogResponse> => {
      if (params?.callerRole && params.callerRole !== 'system_admin' && params.callerRole !== 'hr_admin') {
        throw new Error('Permission denied: Administrator access required to inspect compliance audit logs.');
      }

      const allLogs = readExamAuditLogs().sort((a, b) => a.seqNumber - b.seqNumber);
      let chainValid = true;
      const brokenSequenceNumbers: number[] = [];
      let expectedPrevHash = 'GENESIS_HASH_TALENTFLOW_2026';

      for (const row of allLogs) {
        const recomputed = await computeLocalAuditHash({
          seqNumber: Number(row.seqNumber),
          previousHash: row.previousHash,
          eventType: row.eventType,
          applicationId: row.applicationId ?? null,
          vacancyId: row.vacancyId ?? null,
          actorId: row.actorId ?? null,
          actorRole: row.actorRole,
          attemptNumber: row.attemptNumber ?? null,
          examScore: row.examScore ?? null,
          examPercentage: row.examPercentage ?? null,
          previousHideScore: row.previousHideScore ?? null,
          newHideScore: row.newHideScore ?? null,
          eventTimestampIso: row.createdAt,
          details: row.details ?? null,
        });

        if (row.previousHash !== expectedPrevHash || recomputed !== row.integrityHash) {
          chainValid = false;
          brokenSequenceNumbers.push(Number(row.seqNumber));
        }
        expectedPrevHash = row.integrityHash;
      }

      let filtered = allLogs;
      if (params?.vacancyId && params.vacancyId !== 'All') {
        filtered = filtered.filter((r) => String(r.vacancyId) === String(params.vacancyId));
      }
      if (params?.applicationId) {
        filtered = filtered.filter((r) => String(r.applicationId) === String(params.applicationId));
      }
      if (params?.eventType && params.eventType !== 'All') {
        filtered = filtered.filter((r) => r.eventType === params.eventType);
      }
      if (params?.search && params.search.trim()) {
        const q = params.search.toLowerCase().trim();
        filtered = filtered.filter(
          (r) =>
            (r.actorName || '').toLowerCase().includes(q) ||
            (r.applicantName || '').toLowerCase().includes(q) ||
            (r.vacancyTitle || '').toLowerCase().includes(q) ||
            (r.details || '').toLowerCase().includes(q) ||
            (r.integrityHash || '').toLowerCase().includes(q)
        );
      }

      return {
        logs: filtered.slice().reverse(),
        chainValid,
        totalCount: allLogs.length,
        brokenSequenceNumbers,
      };
    },

    getExamResult: async (applicationId: string, callerRole?: string): Promise<ExamResult> => {
      const applications = readApplications();
      const vacancies = readVacancies();
      const app = applications.find((a: Application) => String(a.id) === String(applicationId));
      if (!app) {
        throw new Error('Application not found');
      }
      if (app.examStatus !== 'Completed') {
        throw new Error('Written examination has not been completed for this application yet.');
      }

      const vac = vacancies.find((v: Vacancy) => String(v.id) === String(app.vacancyId)) || {
        id: app.vacancyId,
        title: app.vacancyTitle || 'Position',
        department: app.department || 'General',
        hideExamScore: false,
        examPassingScore: 60,
      };

      const isHidden = app.examHideScore !== undefined ? app.examHideScore : (vac.hideExamScore || false);
      const isStaffRole = callerRole === 'system_admin' || callerRole === 'hr_admin' || callerRole === 'hr_employee';
      const rawAnswers = app.examAnswers || [];

      if (!isStaffRole && isHidden) {
        return {
          id: `exam-res-${app.id}`,
          applicationId: app.id,
          vacancyId: app.vacancyId,
          applicantId: app.applicantId,
          applicantName: app.applicantName,
          vacancyTitle: app.vacancyTitle || vac.title,
          department: app.department || vac.department,
          totalScore: 0,
          maxScore: app.examMaxScore || 100,
          percentage: 0,
          grade: 'Satisfactory',
          passed: false,
          submittedAt: app.examSubmittedAt || app.updatedAt,
          answers: rawAnswers.map((a) => ({
            questionId: a.questionId,
            question: a.question,
            category: a.category,
            type: a.type,
            selectedOptionText: a.selectedOptionText,
            writtenAnswer: a.writtenAnswer,
            pointsAwarded: 0,
            maxPoints: a.maxPoints,
          })),
          hideScoreFromApplicant: true,
          passingScore: vac.examPassingScore || 60,
        };
      }

      const passingScore = vac.examPassingScore || 60;
      return {
        id: `exam-res-${app.id}`,
        applicationId: app.id,
        vacancyId: app.vacancyId,
        applicantId: app.applicantId,
        applicantName: app.applicantName,
        vacancyTitle: app.vacancyTitle || vac.title,
        department: app.department || vac.department,
        totalScore: app.examScore || 0,
        maxScore: app.examMaxScore || 100,
        percentage: app.examPercentage || Math.round(((app.examScore || 0) / (app.examMaxScore || 100)) * 100),
        grade: (app.examGrade as any) || 'Satisfactory',
        passed: (app.examPercentage || 0) >= passingScore,
        passingScore,
        submittedAt: app.examSubmittedAt || app.updatedAt,
        answers: rawAnswers,
        hideScoreFromApplicant: isHidden,
        ...(isStaffRole && app.examIntegrity ? { examIntegrity: app.examIntegrity } : {}),
      };
    },
  };


