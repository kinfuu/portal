import { pgTable, text, timestamp, bigserial, bigint, integer, boolean, varchar } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: varchar('full_name', { length: 255 }).notNull(),
  role: varchar('role', { length: 50 }).notNull().default('applicant'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const vacancies = pgTable('vacancies', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  seqNumber: integer('seq_number'), // 1, 2, 3...
  jobCode: varchar('job_code', { length: 50 }), // 'VAC-01', 'VAC-02'...
  title: varchar('title', { length: 255 }).notNull(),
  department: varchar('department', { length: 150 }).notNull(),
  location: varchar('location', { length: 150 }).notNull(),
  type: varchar('type', { length: 50 }).notNull().default('Full-time'),
  experienceLevel: varchar('experience_level', { length: 50 }).notNull().default('Mid-Level'),
  salaryRange: varchar('salary_range', { length: 100 }),
  minSalary: integer('min_salary'),
  maxSalary: integer('max_salary'),
  currency: varchar('currency', { length: 20 }).default('ETB'),
  isNegotiable: boolean('is_negotiable').default(true),
  negotiationNotes: text('negotiation_notes'),
  description: text('description').notNull(),
  requirements: text('requirements').notNull(),
  status: varchar('status', { length: 50 }).notNull().default('Open'),
  requiredDocuments: text('required_documents').notNull().default('Resume, ID Proof, Degree Certificate'),
  deadline: timestamp('deadline'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  createdBy: bigint('created_by', { mode: 'number' }).references(() => users.id),
});

export const applications = pgTable('applications', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  seqNumber: integer('seq_number'), // 1, 2, 3...
  appCode: varchar('app_code', { length: 50 }), // 'APP-01', 'APP-02'...
  vacancyId: bigint('vacancy_id', { mode: 'number' }).references(() => vacancies.id).notNull(),
  applicantId: bigint('applicant_id', { mode: 'number' }).references(() => users.id).notNull(),
  applicantName: varchar('applicant_name', { length: 255 }).notNull(),
  applicantEmail: varchar('applicant_email', { length: 255 }).notNull(),
  applicantPhone: varchar('applicant_phone', { length: 50 }).notNull(),
  department: varchar('department', { length: 150 }),
  
  // Related application fields & salary negotiations
  expectedSalary: varchar('expected_salary', { length: 100 }),
  isSalaryNegotiable: boolean('is_salary_negotiable').default(true),
  salaryNegotiationPreference: varchar('salary_negotiation_preference', { length: 100 }).default('Negotiable'),
  currentSalary: varchar('current_salary', { length: 100 }),
  noticePeriod: varchar('notice_period', { length: 100 }).default('1 Month'),
  yearsOfExperience: varchar('years_of_experience', { length: 100 }),
  educationLevel: varchar('education_level', { length: 150 }),
  employmentStatus: varchar('employment_status', { length: 100 }),
  
  coverLetter: text('cover_letter'),
  portfolioUrl: varchar('portfolio_url', { length: 500 }),
  linkedinUrl: varchar('linkedin_url', { length: 500 }),
  
  status: varchar('status', { length: 50 }).notNull().default('Submitted'),
  verificationStatus: varchar('verification_status', { length: 50 }).notNull().default('Pending'),
  verificationScore: integer('verification_score').default(0),
  recruiterNotes: text('recruiter_notes'),
  recruiterRating: integer('recruiter_rating').default(0),
  rejectionReason: text('rejection_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  applicationId: bigint('application_id', { mode: 'number' }).references(() => applications.id).notNull(),
  documentType: varchar('document_type', { length: 100 }).notNull(),
  fileName: varchar('file_name', { length: 255 }).notNull(),
  fileSize: integer('file_size').notNull(),
  mimeType: varchar('mime_type', { length: 100 }).notNull(),
  fileData: text('file_data').notNull(),
  
  status: varchar('status', { length: 50 }).notNull().default('Pending'),
  automatedCheckStatus: varchar('automated_check_status', { length: 50 }).default('Pending'),
  automatedCheckDetails: text('automated_check_details'),
  verifiedBy: bigint('verified_by', { mode: 'number' }).references(() => users.id),
  verificationComment: text('verification_comment'),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const applicationTimeline = pgTable('application_timeline', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  applicationId: bigint('application_id', { mode: 'number' }).references(() => applications.id).notNull(),
  status: varchar('status', { length: 100 }).notNull(),
  actorName: varchar('actor_name', { length: 255 }).notNull(),
  comment: text('comment'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
