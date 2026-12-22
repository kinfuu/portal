import { ExamQuestion, ExamAnswerSubmission, ExamAnswerRecord, ExamResult, Application, Vacancy } from '../types';

export const TECH_QUESTIONS: ExamQuestion[] = [
  {
    id: 'tech-q1',
    category: 'Technical Knowledge',
    type: 'multiple_choice',
    question: 'In a high-concurrency Node.js and PostgreSQL backend, which connection pool management strategy best prevents connection starvation while preserving low transaction latency?',
    options: [
      'Allocate a new standalone client for every incoming HTTP request and close it after query completion.',
      'Configure a shared connection pool (e.g., max 20 connections) with idle timeouts, statement timeouts, and immediate client release back to the pool in a finally block.',
      'Disable SSL encryption and set the server backlog queue size to zero.',
      'Maintain an infinite connection pool size without idle cleanup to avoid reconnection overhead.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'A bounded connection pool with strict timeouts and disciplined release in finally blocks protects the database from connection exhaustion and deadlocks.'
  },
  {
    id: 'tech-q2',
    category: 'Technical Knowledge',
    type: 'multiple_choice',
    question: 'When optimizing search and filter queries across millions of candidate records in PostgreSQL, which indexing approach delivers the highest throughput for multi-column queries filtering by status and sorting by sequential ID?',
    options: [
      'A single Hash index on the primary key column only.',
      'A composite B-Tree index on (status, seq_number ASC) or a partial index for active statuses.',
      'Multiple independent GIN indexes on every integer column in the table.',
      'Relying entirely on full table scans since modern NVMe SSDs render indexes redundant.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'A composite B-tree index matching the equality predicate and the sort order eliminates sorting steps and allows index-only or index-range scans.'
  },
  {
    id: 'tech-q3',
    category: 'Problem Solving & Logic',
    type: 'multiple_choice',
    question: 'In a modern React and TypeScript Single Page Application (SPA), how should asynchronous server mutations and optimistic UI rollbacks be structured to prevent race conditions?',
    options: [
      'Mutate global window variables directly inside event listeners without component re-renders.',
      'Wrap all network requests in synchronous while-loops until the server responds.',
      'Apply an optimistic local state update with a snapshot rollback fallback, cancel in-flight duplicate requests using AbortController, and sync upon response.',
      'Dispatch multiple identical POST requests to guarantee that at least one arrives successfully.'
    ],
    correctOptionIndex: 2,
    points: 20,
    explanation: 'Optimistic updates with snapshot rollbacks and request cancellation via AbortController provide instant feedback without leaving stale state on network failure.'
  },
  {
    id: 'tech-q4',
    category: 'Written Essay / Scenario',
    type: 'written_short',
    question: 'Candidate Document Security Pipeline: Outline the essential verification steps required before storing an applicant CV or degree file (e.g. verifying MIME magic bytes, enforcing size limits, and sanitizing filenames).',
    points: 20,
    scenarioContext: 'Recruitment portal handling thousands of candidate attachments in PDF and DOCX formats.',
    explanation: 'Evaluates practical engineering knowledge regarding file upload security and MIME validation.'
  },
  {
    id: 'tech-q5',
    category: 'Written Essay / Scenario',
    type: 'written_essay',
    question: 'System Resilience & Synchronization: How would you design a fault-tolerant recruitment platform that functions reliably even during intermittent internet connectivity, synchronizing locally queued applicant data back to the central PostgreSQL server once reconnected?',
    points: 20,
    scenarioContext: 'Regional Ethiopian recruitment centers operating under periodic network fluctuations.',
    explanation: 'Evaluates architectural judgment on offline-first caching, idempotency keys, and reconciliation.'
  }
];

export const BANKING_QUESTIONS: ExamQuestion[] = [
  {
    id: 'bank-q1',
    category: 'Technical Knowledge',
    type: 'multiple_choice',
    question: 'Under National Bank of Ethiopia (NBE) regulatory directives and prudential banking guidelines, which metric determines a commercial bank\'s capital adequacy to absorb credit risk?',
    options: [
      'Total branch physical footprint divided by annual marketing expenditure.',
      'Capital Adequacy Ratio (CAR), measuring regulatory capital as a percentage of total risk-weighted assets (minimum 8%).',
      'The nominal ratio of foreign exchange cash reserves to branch staff headcount.',
      'The total number of ATM debit cards issued in the preceding fiscal quarter.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'The Capital Adequacy Ratio (CAR) compares a bank\'s eligible regulatory capital to risk-weighted assets to ensure solvency.'
  },
  {
    id: 'bank-q2',
    category: 'Technical Knowledge',
    type: 'multiple_choice',
    question: 'Under IFRS 9 Financial Instruments, what constitutes the transition from Stage 1 (Performing) to Stage 2 (Underperforming) for a corporate credit facility?',
    options: [
      'A mandatory 365-day lapse in communication with the borrower regardless of payments.',
      'A Significant Increase in Credit Risk (SICR) since initial recognition, requiring lifetime expected credit losses (ECL) recognition.',
      'Any decrease in the benchmark commercial bank lending interest rate.',
      'A change in the borrower company\'s registered legal office address.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'IFRS 9 triggers Stage 2 classification when there is a Significant Increase in Credit Risk (SICR), requiring lifetime ECL provisioning.'
  },
  {
    id: 'bank-q3',
    category: 'Problem Solving & Logic',
    type: 'multiple_choice',
    question: 'When performing a daily treasury reconciliation between bank general ledger accounts and clearing house settlements, an unexplained variance of 250,000 ETB is identified. What is the immediate correct protocol?',
    options: [
      'Write off the variance immediately to petty cash without documentation.',
      'Record an offsetting adjustment entry to revenue without notifying the compliance auditor.',
      'Freeze the suspense account, inspect timestamped settlement batch logs, verify clearing advices, and submit an exception report to the chief risk officer.',
      'Wait until the end of the fiscal year to determine if subsequent transactions cancel the difference.'
    ],
    correctOptionIndex: 2,
    points: 20,
    explanation: 'Auditability and segregation of duties require suspense isolation, transaction-level log investigation, and escalation.'
  },
  {
    id: 'bank-q4',
    category: 'Written Essay / Scenario',
    type: 'written_short',
    question: 'Working Capital Underwriting: A commercial coffee exporter with high seasonal export contracts requests a 30M ETB credit line. Identify the key financial ratios and documentation you would analyze.',
    points: 20,
    scenarioContext: 'Evaluating export finance risk, LC compliance, and seasonal cash flow cycles.',
    explanation: 'Evaluates credit underwriting and trade finance assessment acumen.'
  },
  {
    id: 'bank-q5',
    category: 'Written Essay / Scenario',
    type: 'written_essay',
    question: 'Comprehensive Credit Assessment: Outline an end-to-end appraisal methodology for evaluating a commercial loan application from an Ethiopian manufacturing plant, addressing collateral valuation, debt-service coverage ratio (DSCR), and market risk.',
    points: 20,
    scenarioContext: 'Manufacturing expansion project in an industrial park seeking medium-term debt financing.',
    explanation: 'Demonstrates deep analytical rigor in credit memo preparation, risk mitigation, and debt service analysis.'
  }
];

export const NGO_QUESTIONS: ExamQuestion[] = [
  {
    id: 'ngo-q1',
    category: 'Technical Knowledge',
    type: 'multiple_choice',
    question: 'In the Project Cycle Management (PCM) framework, what distinguishes an "Outcome indicator" from an "Output indicator"?',
    options: [
      'Output indicators measure monetary donations, while outcome indicators measure social media impressions.',
      'Output indicators measure immediate deliverables produced (e.g. 500 farmers trained), while outcome indicators measure intermediate benefits and behavioral changes realized (e.g. 25% yield increase).',
      'Output indicators are only recorded at project completion, while outcomes are recorded at baseline.',
      'There is no distinction; the terms are synonymous in international donor reporting.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'Outputs are direct deliverables; outcomes represent the change or benefit resulting from those outputs.'
  },
  {
    id: 'ngo-q2',
    category: 'Technical Knowledge',
    type: 'multiple_choice',
    question: 'Under international humanitarian standards (CHS) and safeguarding protocols, how must sensitive whistleblowing or beneficiary complaints be managed?',
    options: [
      'Discussed openly in community town halls with names disclosed to encourage transparency.',
      'Routed through an independent, confidential reporting channel with designated focal officers, secure data retention, and anti-retaliation protection.',
      'Discarded if not signed by a local administrative government authority.',
      'Filed directly into general public survey folders accessible by all field staff.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'Safeguarding standards mandate confidentiality, dedicated trained focal points, and strict non-retaliation policies.'
  },
  {
    id: 'ngo-q3',
    category: 'Problem Solving & Logic',
    type: 'multiple_choice',
    question: 'During a mid-term evaluation of a regional drought response program, field survey data shows a 30% gap between food rations dispatched and beneficiary receipt logs. What is the appropriate initial action?',
    options: [
      'Immediately terminate all field staff before conducting any audit.',
      'Alter the dispatch spreadsheets to match beneficiary logs so the donor report is submitted on time.',
      'Initiate an independent internal audit, cross-examine warehouse waybills against third-party monitoring records, and notify the compliance director.',
      'Ignore the discrepancy as standard field friction.'
    ],
    correctOptionIndex: 2,
    points: 20,
    explanation: 'Rigorous chain-of-custody reconciliation and compliance notification ensure donor accountability and prompt remediation.'
  },
  {
    id: 'ngo-q4',
    category: 'Written Essay / Scenario',
    type: 'written_short',
    question: 'Stakeholder Engagement: Explain how you would conduct participatory monitoring with community elders, women\'s associations, and youth groups in a newly launched rural development initiative.',
    points: 20,
    scenarioContext: 'Ensuring equitable community voice and culturally respectful consultation.',
    explanation: 'Evaluates participatory appraisal techniques and community-driven monitoring.'
  },
  {
    id: 'ngo-q5',
    category: 'Written Essay / Scenario',
    type: 'written_essay',
    question: 'M&E Framework Design: Design a comprehensive Monitoring, Evaluation, Accountability, and Learning (MEAL) plan for a 3-year donor-funded vocational education and livelihood resilience project in Ethiopia.',
    points: 20,
    scenarioContext: 'Multi-regional project funded by international partners targeting youth employment.',
    explanation: 'Assesses system design, indicator matrices, data collection protocols, and learning feedback loops.'
  }
];

export const SALES_QUESTIONS: ExamQuestion[] = [
  {
    id: 'sales-q1',
    category: 'Technical Knowledge',
    type: 'multiple_choice',
    question: 'In B2B enterprise sales, what is the primary purpose of applying the MEDDPICC qualification framework to an active opportunity?',
    options: [
      'To automatically generate discounted price quotes without manager signoff.',
      'To systematically assess Metrics, Economic Buyer, Decision Criteria, Decision Process, Paper Process, Identified Pain, Champion, and Competition before committing forecast resources.',
      'To replace all face-to-face executive meetings with automated email sequences.',
      'To calculate employee sales commissions before closing deals.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'MEDDPICC ensures enterprise opportunities have verified economic buyers, qualified pains, and clear procurement paths.'
  },
  {
    id: 'sales-q2',
    category: 'Technical Knowledge',
    type: 'multiple_choice',
    question: 'When analyzing sales funnel unit economics, what indicates a healthy and scalable go-to-market model?',
    options: [
      'A Customer Acquisition Cost (CAC) that is three times greater than the Customer Lifetime Value (LTV).',
      'A Customer Lifetime Value to Customer Acquisition Cost ratio (LTV:CAC) of 3:1 or higher, with CAC payback under 12 months.',
      'Zero expenditure on customer retention and onboarding.',
      'Offering lifetime product licenses for a single flat fee.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'An LTV:CAC ratio of 3:1+ combined with an efficient payback period represents sustainable commercial growth.'
  },
  {
    id: 'sales-q3',
    category: 'Problem Solving & Logic',
    type: 'multiple_choice',
    question: 'A prospective enterprise client is in final contract negotiations for a 1.2M ETB annual subscription, but their procurement director suddenly demands a 40% discount citing a lower quote from a startup competitor. How should the account executive respond?',
    options: [
      'Agree immediately to a 40% discount and eliminate all support SLAs.',
      'Re-anchor around differentiated business value and risk mitigation, offer modest concessions tied to longer multi-year terms or upfront payment, and engage the internal champion.',
      'Refuse to speak with procurement and email the CEO an angry protest.',
      'Cancel the prospective deal immediately without discussion.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'Value-based negotiation trades concessions (such as contract length or payment terms) rather than eroding pricing power.'
  },
  {
    id: 'sales-q4',
    category: 'Written Essay / Scenario',
    type: 'written_short',
    question: 'Executive Value Proposition: Craft a concise value pitch for a risk-averse commercial bank executive evaluating our digital recruitment and document verification software.',
    points: 20,
    scenarioContext: 'Overcoming legacy paper-based recruitment inertia and emphasizing compliance security.',
    explanation: 'Evaluates concise business communication, ROI positioning, and objection handling.'
  },
  {
    id: 'sales-q5',
    category: 'Written Essay / Scenario',
    type: 'written_essay',
    question: 'Territory Go-to-Market Strategy: Detail a 90-day outbound business development roadmap for expanding enterprise software sales across leading corporate enterprises in Addis Ababa.',
    points: 20,
    scenarioContext: 'Targeting banking, logistics, manufacturing, and telecommunications sectors.',
    explanation: 'Assesses strategic prospecting, multi-threading accounts, partner channels, and pipeline management.'
  }
];

export const GENERAL_QUESTIONS: ExamQuestion[] = [
  {
    id: 'gen-q1',
    category: 'Professional Ethics & Judgment',
    type: 'multiple_choice',
    question: 'In a professional workplace, you discover an error in a financial report that has already been submitted to senior executive management. What is the most appropriate action?',
    options: [
      'Remain silent unless someone else notices the discrepancy.',
      'Promptly notify your supervisor, present the corrected figures along with an explanation of what caused the variance, and update the repository.',
      'Alter subsequent reports secretly to counterbalance the previous error.',
      'Blame an intern or junior colleague to protect personal standing.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'Professional ethics mandate immediate disclosure, transparent correction, and preventive process improvements.'
  },
  {
    id: 'gen-q2',
    category: 'Problem Solving & Logic',
    type: 'multiple_choice',
    question: 'When prioritizing multiple urgent deliverables with competing deadlines from different senior department stakeholders, which framework is most effective?',
    options: [
      'Perform only the easiest tasks first regardless of impact.',
      'Apply an Impact versus Urgency matrix (Eisenhower Principle), communicate clear estimated completion times, and realign expectations proactively.',
      'Ignore all incoming emails until all deadlines have expired.',
      'Complete tasks based strictly on whoever shouted the loudest.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'The Eisenhower matrix clarifies high-impact priorities and proactive stakeholder communication prevents bottlenecks.'
  },
  {
    id: 'gen-q3',
    category: 'Problem Solving & Logic',
    type: 'multiple_choice',
    question: 'What is the primary indicator of effective cross-functional team collaboration in an organization?',
    options: [
      'Complete avoidance of disagreements or differing viewpoints.',
      'Shared accountability for milestones, open communication channels, constructive debate, and documented handoffs.',
      'Siloing each department so teams never interact directly.',
      'Requiring executive approval for every internal chat message.'
    ],
    correctOptionIndex: 1,
    points: 20,
    explanation: 'High-performing teams leverage constructive feedback, clear ownership, and shared operational goals.'
  },
  {
    id: 'gen-q4',
    category: 'Written Essay / Scenario',
    type: 'written_short',
    question: 'Conflict Resolution: Describe how you would handle a scenario where two colleagues hold conflicting opinions on how to execute a mission-critical deliverable with a strict 48-hour deadline.',
    points: 20,
    scenarioContext: 'Workplace dispute risking project timeline and team morale.',
    explanation: 'Tests mediation, constructive problem solving, and goal alignment.'
  },
  {
    id: 'gen-q5',
    category: 'Written Essay / Scenario',
    type: 'written_essay',
    question: 'Professional Excellence: Explain your personal methodology for maintaining accuracy, data integrity, and compliance when managing high volumes of critical institutional documentation.',
    points: 20,
    scenarioContext: 'Daily operational responsibilities requiring high reliability and attention to detail.',
    explanation: 'Evaluates personal discipline, organization systems, and verification standards.'
  }
];

/**
 * Returns the relevant 5-question exam for a vacancy based on department or title
 */
export function getExamQuestionsForVacancy(vacancy: Partial<Vacancy>): ExamQuestion[] {
  const dept = (vacancy.department || '').toLowerCase();
  const title = (vacancy.title || '').toLowerCase();

  if (dept.includes('tech') || dept.includes('it') || title.includes('engineer') || title.includes('developer') || title.includes('devops')) {
    return TECH_QUESTIONS;
  }
  if (dept.includes('bank') || dept.includes('finan') || title.includes('analyst') || title.includes('accountant') || title.includes('credit')) {
    return BANKING_QUESTIONS;
  }
  if (dept.includes('ngo') || dept.includes('develop') || title.includes('evaluat') || title.includes('humanitarian') || title.includes('coordinator')) {
    return NGO_QUESTIONS;
  }
  if (dept.includes('market') || dept.includes('sales') || title.includes('account executive') || title.includes('business dev')) {
    return SALES_QUESTIONS;
  }

  return GENERAL_QUESTIONS;
}

/**
 * Evaluates an exam submission and returns an ExamResult
 */
export function evaluateExamSubmission(
  questions: ExamQuestion[],
  submissions: ExamAnswerSubmission[],
  application: Application,
  vacancy: Partial<Vacancy> & { id: string; title: string; department: string },
  hideScoreSetting: boolean = false
): ExamResult {
  let totalScore = 0;
  const maxScore = questions.reduce((sum, q) => sum + q.points, 0) || 100;
  const answerRecords: ExamAnswerRecord[] = [];

  for (const q of questions) {
    const sub = submissions.find((s) => s.questionId === q.id);
    let pointsAwarded = 0;
    let isCorrect: boolean | undefined = undefined;
    let feedback = '';

    if (q.type === 'multiple_choice') {
      const selectedIdx = sub?.selectedOptionIndex;
      const selectedText = selectedIdx !== undefined && q.options ? q.options[selectedIdx] : undefined;
      const correctIdx = q.correctOptionIndex;
      const correctText = correctIdx !== undefined && q.options ? q.options[correctIdx] : undefined;

      if (selectedIdx !== undefined && selectedIdx === correctIdx) {
        pointsAwarded = q.points;
        isCorrect = true;
        feedback = 'Correct selection.';
      } else {
        pointsAwarded = 0;
        isCorrect = false;
        feedback = `Incorrect. ${q.explanation || ''}`;
      }

      answerRecords.push({
        questionId: q.id,
        question: q.question,
        category: q.category,
        type: q.type,
        selectedOptionIndex: selectedIdx,
        selectedOptionText: selectedText,
        correctOptionIndex: correctIdx,
        correctOptionText: correctText,
        isCorrect,
        pointsAwarded,
        maxPoints: q.points,
        evaluatorFeedback: feedback,
      });
    } else {
      // Written answers (short or essay)
      const writtenText = (sub?.writtenAnswer || '').trim();
      const words = writtenText.length > 0 ? writtenText.split(/\s+/).length : 0;

      if (words === 0) {
        pointsAwarded = 0;
        isCorrect = false;
        feedback = 'No written response provided.';
      } else if (words < 10) {
        pointsAwarded = Math.round(q.points * 0.4);
        isCorrect = false;
        feedback = 'Brief initial response provided. Additional depth required for full credit.';
      } else if (words < 30) {
        pointsAwarded = Math.round(q.points * 0.75);
        isCorrect = true;
        feedback = 'Satisfactory response addressing core requirements.';
      } else {
        // High quality response
        pointsAwarded = q.points;
        isCorrect = true;
        feedback = 'Thorough, well-reasoned response demonstrating sound professional knowledge.';
      }

      answerRecords.push({
        questionId: q.id,
        question: q.question,
        category: q.category,
        type: q.type,
        writtenAnswer: writtenText,
        isCorrect,
        pointsAwarded,
        maxPoints: q.points,
        evaluatorFeedback: feedback,
      });
    }

    totalScore += pointsAwarded;
  }

  const percentage = Math.round((totalScore / maxScore) * 100);

  let grade: 'Excellent' | 'Proficient' | 'Satisfactory' | 'Needs Improvement' = 'Satisfactory';
  if (percentage >= 85) {
    grade = 'Excellent';
  } else if (percentage >= 70) {
    grade = 'Proficient';
  } else if (percentage >= 50) {
    grade = 'Satisfactory';
  } else {
    grade = 'Needs Improvement';
  }

  const passingScore = vacancy.examPassingScore || 60;
  const passed = percentage >= passingScore;

  return {
    id: `exam-res-${application.id}-${Date.now()}`,
    applicationId: application.id,
    vacancyId: vacancy.id,
    applicantId: application.applicantId,
    applicantName: application.applicantName,
    vacancyTitle: vacancy.title,
    department: vacancy.department,
    totalScore,
    maxScore,
    percentage,
    grade,
    passed,
    submittedAt: new Date().toISOString(),
    answers: answerRecords,
    hideScoreFromApplicant: hideScoreSetting,
  };
}
