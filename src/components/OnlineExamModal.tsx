import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Application, Vacancy, ExamQuestion, ExamAnswerSubmission, ExamResult, VacancyExamConfig } from '../types';
import { api } from '../api';
import {
  Clock,
  CheckCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Send,
  EyeOff,
  HelpCircle,
  Check,
  Lock,
  Flag,
  RotateCcw,
  ShieldAlert,
  LogOut,
  FileCheck2,
  BookmarkCheck
} from 'lucide-react';

interface OnlineExamModalProps {
  application: Application;
  vacancy: Vacancy;
  onClose: () => void;
  onExamSubmitted?: () => void;
  previewMode?: boolean;
  previewQuestions?: ExamQuestion[];
  previewDurationMinutes?: number;
  previewPassingScore?: number;
  previewHideScore?: boolean;
}

interface StoredExamSession {
  endTimeMs: number;
  startedAtMs: number;
  submissions: ExamAnswerSubmission[];
  flaggedIds: string[];
  tabSwitchCount: number;
}

const getSessionKey = (appId: string) => `talentflow_exam_session_${appId}`;

const readStoredSession = (appId: string): StoredExamSession | null => {
  try {
    const raw = localStorage.getItem(getSessionKey(appId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.endTimeMs === 'number' &&
      typeof parsed?.startedAtMs === 'number' &&
      Array.isArray(parsed?.submissions)
    ) {
      return {
        endTimeMs: parsed.endTimeMs,
        startedAtMs: parsed.startedAtMs,
        submissions: parsed.submissions,
        flaggedIds: Array.isArray(parsed.flaggedIds) ? parsed.flaggedIds : [],
        tabSwitchCount: Number(parsed.tabSwitchCount) || 0,
      };
    }
    return null;
  } catch {
    return null;
  }
};

const writeStoredSession = (appId: string, session: StoredExamSession) => {
  try {
    localStorage.setItem(getSessionKey(appId), JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
};

const clearStoredSession = (appId: string) => {
  try {
    localStorage.removeItem(getSessionKey(appId));
  } catch {
    // Ignore
  }
};

const isSubmissionAnswered = (sub?: ExamAnswerSubmission): boolean => {
  if (!sub) return false;
  return sub.selectedOptionIndex !== undefined || Boolean(sub.writtenAnswer && sub.writtenAnswer.trim().length > 0);
};

export const OnlineExamModal: React.FC<OnlineExamModalProps> = ({
  application,
  vacancy,
  onClose,
  onExamSubmitted,
  previewMode = false,
  previewQuestions,
  previewDurationMinutes,
  previewPassingScore,
  previewHideScore,
}) => {
  const [examStarted, setExamStarted] = useState(false);
  const [examConfig, setExamConfig] = useState<VacancyExamConfig | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [submissions, setSubmissions] = useState<ExamAnswerSubmission[]>([]);
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [timeLeft, setTimeLeft] = useState<number>(25 * 60);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);
  const [showConfirmExit, setShowConfirmExit] = useState(false);
  const [examResult, setExamResult] = useState<ExamResult | null>(null);
  const [existingResultLoading, setExistingResultLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showInstructions, setShowInstructions] = useState(true);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [showTabWarning, setShowTabWarning] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  // Refs for drift-free timer, safe auto-submit, and latest values
  const attemptLoggedRef = useRef<string | null>(null);
  const endTimeMsRef = useRef<number | null>(null);
  const startedAtMsRef = useRef<number | null>(null);
  const submissionsRef = useRef<ExamAnswerSubmission[]>([]);
  const tabSwitchCountRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);
  const examResultRef = useRef<ExamResult | null>(null);

  useEffect(() => {
    submissionsRef.current = submissions;
  }, [submissions]);

  useEffect(() => {
    tabSwitchCountRef.current = tabSwitchCount;
  }, [tabSwitchCount]);

  useEffect(() => {
    examResultRef.current = examResult;
  }, [examResult]);

  const handleSubmitFinalExam = useCallback(
    async (isAutoSubmit = false) => {
      if (autoSubmittedRef.current && isAutoSubmit) return;
      if (isAutoSubmit) autoSubmittedRef.current = true;

      setIsSubmitting(true);
      setSubmitError(null);
      setShowConfirmSubmit(false);
      setShowConfirmExit(false);

      const elapsedSeconds = startedAtMsRef.current
        ? Math.max(0, Math.round((Date.now() - startedAtMsRef.current) / 1000))
        : undefined;

      if (previewMode) {
        const currentQs = questions;
        let totalScore = 0;
        let maxScore = 0;
        const gradedAnswers = currentQs.map((q) => {
          const pts = Math.max(1, Number(q.points) || 20);
          maxScore += pts;
          const sub = submissionsRef.current.find((s) => s.questionId === q.id);
          const isMcq = q.type === 'multiple_choice';
          const isCorrect = isMcq && q.correctOptionIndex !== undefined && sub?.selectedOptionIndex === q.correctOptionIndex;
          const earned = isCorrect ? pts : 0;
          totalScore += earned;
          return {
            questionId: q.id,
            question: q.question,
            category: q.category,
            type: q.type,
            maxPoints: pts,
            pointsAwarded: earned,
            selectedOptionIndex: sub?.selectedOptionIndex,
            selectedOptionText:
              isMcq && sub?.selectedOptionIndex !== undefined && q.options
                ? q.options[sub.selectedOptionIndex]
                : undefined,
            correctOptionIndex: isMcq ? q.correctOptionIndex : undefined,
            correctOptionText:
              isMcq && q.correctOptionIndex !== undefined && q.options
                ? q.options[q.correctOptionIndex]
                : undefined,
            writtenAnswer: sub?.writtenAnswer,
            isCorrect: isMcq ? isCorrect : undefined,
          };
        });
        const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 100) : 0;
        const threshold = examConfig?.passingScore || previewPassingScore || vacancy.examPassingScore || 60;
        const passed = percentage >= threshold;
        const grade: ExamResult['grade'] =
          percentage >= 85
            ? 'Excellent'
            : percentage >= 75
            ? 'Proficient'
            : percentage >= threshold
            ? 'Satisfactory'
            : 'Needs Improvement';
        const localResult: ExamResult = {
          id: `preview-result-${vacancy.id}`,
          applicationId: application.id,
          vacancyId: vacancy.id,
          applicantId: application.applicantId,
          applicantName: application.applicantName,
          vacancyTitle: vacancy.title,
          department: vacancy.department || 'General',
          submittedAt: new Date().toISOString(),
          totalScore,
          maxScore,
          percentage,
          grade,
          passingScore: threshold,
          passed,
          hideScoreFromApplicant: Boolean(previewHideScore ?? examConfig?.hideScore ?? false),
          answers: gradedAnswers,
        };
        setExamResult(localResult);
        examResultRef.current = localResult;
        setIsSubmitting(false);
        return;
      }

      try {
        const result = await api.submitExam(
          application.id,
          submissionsRef.current,
          isAutoSubmit,
          {
            tabSwitchCount: tabSwitchCountRef.current,
            timeSpentSeconds: elapsedSeconds,
          }
        );
        clearStoredSession(application.id);
        setExamResult(result);
        examResultRef.current = result;
        if (onExamSubmitted) {
          onExamSubmitted();
        }
      } catch (err: any) {
        console.error('Failed to submit exam:', err);
        if (isAutoSubmit) {
          autoSubmittedRef.current = false;
        }
        // If server returned 409 (already submitted), load existing result cleanly
        if (err?.message && /already been submitted/i.test(err.message)) {
          try {
            const existing = await api.getExamResult(application.id);
            clearStoredSession(application.id);
            setExamResult(existing);
            examResultRef.current = existing;
            if (onExamSubmitted) onExamSubmitted();
            return;
          } catch {
            // Fall through to showing error
          }
        }
        setSubmitError(err.message || 'Failed to submit exam. Your answers are saved locally — please try again.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [application.id, application.applicantName, onExamSubmitted, previewMode, previewPassingScore, previewHideScore, questions, examConfig, vacancy.title, vacancy.examPassingScore]
  );

  // Initialize: fetch existing result if Completed, otherwise load uploaded questions and restore any active draft
  useEffect(() => {
    let active = true;
    const initExamModal = async () => {
      setExistingResultLoading(true);
      setLoadError(null);
      setSubmitError(null);
      autoSubmittedRef.current = false;

      try {
        if (!previewMode && application.examStatus === 'Completed') {
          const res = await api.getExamResult(application.id);
          if (!active) return;
          clearStoredSession(application.id);
          setExamResult(res);
          examResultRef.current = res;
          return;
        }

        let cfg: VacancyExamConfig;
        if (previewMode && Array.isArray(previewQuestions) && previewQuestions.length > 0) {
          cfg = {
            vacancyId: String(vacancy.id),
            vacancyTitle: vacancy.title,
            department: vacancy.department,
            available: true,
            questions: previewQuestions,
            hideScore: Boolean(previewHideScore ?? vacancy.hideExamScore),
            durationMinutes: previewDurationMinutes || vacancy.examDurationMinutes || 25,
            passingScore: previewPassingScore || vacancy.examPassingScore || 60,
          };
        } else {
          cfg = await api.getVacancyExamConfig(vacancy.id);
        }
        if (!active) return;
        setExamConfig(cfg);
        const qs = cfg.questions || [];
        setQuestions(qs);

        if (cfg.available && qs.length > 0) {
          const durationMs = (cfg.durationMinutes || vacancy.examDurationMinutes || 25) * 60 * 1000;
          const saved = previewMode ? null : readStoredSession(application.id);

          let initialSubs: ExamAnswerSubmission[];
          let initialFlags: string[] = [];
          let initialTabs = 0;
          let endTimeMs: number;
          let startedAtMs: number;

          if (saved && saved.endTimeMs > Date.now() - 10 * 60 * 1000) {
            // Merge saved answers against current question IDs
            const savedMap = new Map(saved.submissions.map((s) => [s.questionId, s]));
            initialSubs = qs.map((q) => savedMap.get(q.id) || { questionId: q.id });
            initialFlags = saved.flaggedIds.filter((id) => qs.some((q) => q.id === id));
            initialTabs = saved.tabSwitchCount || 0;
            endTimeMs = saved.endTimeMs;
            startedAtMs = saved.startedAtMs;
            setDraftSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
          } else {
            startedAtMs = Date.now();
            endTimeMs = startedAtMs + durationMs;
            initialSubs = qs.map((q) => ({ questionId: q.id }));
            if (!previewMode) {
              writeStoredSession(application.id, {
                endTimeMs,
                startedAtMs,
                submissions: initialSubs,
                flaggedIds: [],
                tabSwitchCount: 0,
              });
            }
          }

          endTimeMsRef.current = endTimeMs;
          startedAtMsRef.current = startedAtMs;
          setSubmissions(initialSubs);
          submissionsRef.current = initialSubs;
          setFlaggedIds(initialFlags);
          setTabSwitchCount(initialTabs);
          tabSwitchCountRef.current = initialTabs;

          const remainingSec = Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
          setTimeLeft(remainingSec);
          setExamStarted(true);

          // Log attempt start once per fresh real session
          if (!previewMode && !saved && attemptLoggedRef.current !== application.id) {
            attemptLoggedRef.current = application.id;
            api.startExamAttempt(application.id).catch((err) => {
              console.warn('Exam attempt start audit log warning:', err);
            });
          }
        }
      } catch (err: any) {
        if (!active) return;
        console.error('Error initializing exam:', err);
        setLoadError(err.message || 'Could not load written exam questions.');
      } finally {
        if (active) setExistingResultLoading(false);
      }
    };
    initExamModal();

    return () => {
      active = false;
    };
  }, [application.id, application.examStatus, vacancy.id, vacancy.title, vacancy.department, vacancy.hideExamScore, vacancy.examDurationMinutes, vacancy.examPassingScore, previewMode, previewQuestions, previewDurationMinutes, previewPassingScore, previewHideScore]);

  // Persist draft answers, flags, and tab switch count automatically
  useEffect(() => {
    if (previewMode || !examStarted || examResult !== null || !endTimeMsRef.current || !startedAtMsRef.current) return;
    writeStoredSession(application.id, {
      endTimeMs: endTimeMsRef.current,
      startedAtMs: startedAtMsRef.current,
      submissions,
      flaggedIds,
      tabSwitchCount,
    });
    setDraftSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }, [submissions, flaggedIds, tabSwitchCount, examStarted, examResult, application.id, previewMode]);

  // Drift-free monotonic countdown timer (NEVER restarts on typing or option click)
  useEffect(() => {
    if (!examStarted || examResult !== null) return;

    const tick = () => {
      if (examResultRef.current || !endTimeMsRef.current) return;
      const remaining = Math.max(0, Math.ceil((endTimeMsRef.current - Date.now()) / 1000));
      setTimeLeft(remaining);
      if (remaining <= 0 && !autoSubmittedRef.current) {
        handleSubmitFinalExam(true);
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [examStarted, examResult, handleSubmitFinalExam]);

  // Integrity monitor: detect tab/window switching during active exam
  useEffect(() => {
    if (previewMode || !examStarted || examResult !== null) return;

    const handleVisibilityChange = () => {
      if (document.hidden && !examResultRef.current) {
        setTabSwitchCount((prev) => prev + 1);
        setShowTabWarning(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [examStarted, examResult, previewMode]);

  // Keyboard shortcuts when not focused inside a textarea/input
  useEffect(() => {
    if (!examStarted || examResult !== null || showConfirmSubmit || showConfirmExit) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'textarea' || tag === 'input' || tag === 'select') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIndex((prev) => Math.max(0, prev - 1));
      } else if (/^[a-dA-D]$/.test(e.key)) {
        const q = questions[currentIndex];
        if (q?.type === 'multiple_choice' && q.options) {
          const idx = e.key.toUpperCase().charCodeAt(0) - 65;
          if (idx >= 0 && idx < q.options.length) {
            setSubmissions((prev) =>
              prev.map((sub) =>
                sub.questionId === q.id ? { ...sub, selectedOptionIndex: idx } : sub
              )
            );
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [examStarted, examResult, showConfirmSubmit, showConfirmExit, questions, currentIndex]);

  const formatTimer = (seconds: number) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const currentQ = questions[currentIndex];
  const currentSub = submissions.find((s) => s.questionId === currentQ?.id);
  const isCurrentFlagged = currentQ ? flaggedIds.includes(currentQ.id) : false;

  const answeredCount = submissions.filter(isSubmissionAnswered).length;
  const unansweredIndices = questions
    .map((q, idx) => (!isSubmissionAnswered(submissions.find((s) => s.questionId === q.id)) ? idx : -1))
    .filter((i) => i !== -1);
  const flaggedIndices = questions
    .map((q, idx) => (flaggedIds.includes(q.id) ? idx : -1))
    .filter((i) => i !== -1);

  const passingScore = examConfig?.passingScore || examResult?.passingScore || vacancy.examPassingScore || 60;
  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);
  const progressPct = questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  const handleSelectOption = (optIndex: number) => {
    if (!currentQ) return;
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.questionId === currentQ.id ? { ...sub, selectedOptionIndex: optIndex } : sub
      )
    );
  };

  const handleClearSelection = () => {
    if (!currentQ) return;
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.questionId === currentQ.id ? { ...sub, selectedOptionIndex: undefined } : sub
      )
    );
  };

  const handleTextChange = (text: string) => {
    if (!currentQ) return;
    setSubmissions((prev) =>
      prev.map((sub) =>
        sub.questionId === currentQ.id ? { ...sub, writtenAnswer: text } : sub
      )
    );
  };

  const toggleFlagCurrent = () => {
    if (!currentQ) return;
    setFlaggedIds((prev) =>
      prev.includes(currentQ.id) ? prev.filter((id) => id !== currentQ.id) : [...prev, currentQ.id]
    );
  };

  const jumpToNextUnanswered = () => {
    if (unansweredIndices.length === 0) return;
    const afterCurrent = unansweredIndices.find((i) => i > currentIndex);
    setCurrentIndex(afterCurrent !== undefined ? afterCurrent : unansweredIndices[0]);
  };

  const wordCount = currentSub?.writtenAnswer
    ? currentSub.writtenAnswer.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const charCount = currentSub?.writtenAnswer ? currentSub.writtenAnswer.length : 0;

  // 1. Loading state
  if (existingResultLoading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
        <div className="rounded-2xl bg-white px-7 py-6 shadow-2xl flex items-center gap-3.5">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-700 border-t-transparent" />
          <div>
            <div className="text-sm font-bold text-slate-900">Loading Written Examination...</div>
            <div className="text-xs text-slate-500">Preparing questions and verifying session status</div>
          </div>
        </div>
      </div>
    );
  }

  // 1b. Questions unavailable / load error screen
  if (!examResult && (loadError || !examConfig?.available || questions.length === 0)) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
        <div className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Written Exam Questions Not Available Yet
            </h3>
            <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
              {loadError
                ? loadError
                : `No written exam questions have been uploaded for "${examConfig?.vacancyTitle || vacancy.title}" by the System Administrator yet. Please check back later once published.`}
            </p>
          </div>
          <div className="pt-2">
            <button
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition"
            >
              Return to Applicant Portal
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Clean Post-Exam Result & Confirmation View
  if (examResult) {
    const isScoreHidden = examResult.hideScoreFromApplicant;
    const totalCount = examResult.answers.length;
    const resultAnsweredCount = examResult.answers.filter(
      (a) =>
        a.selectedOptionIndex !== undefined ||
        Boolean(a.selectedOptionText) ||
        Boolean(a.writtenAnswer && a.writtenAnswer.trim().length > 0)
    ).length;
    const resultPassingThreshold = examResult.passingScore || passingScore;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
        <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
            <div className="min-w-0 pr-3">
              <p className="text-[11px] font-medium text-emerald-300 truncate">
                {examResult.vacancyTitle || vacancy.title}
              </p>
              <h2 className="text-base font-bold text-white mt-0.5">
                Online Written Exam
              </h2>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition shrink-0"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Submission Confirmation */}
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-700 text-white shadow-sm">
                <Check className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Exam Submitted Successfully
              </h3>
              <p className="text-xs text-slate-500">
                {examResult.applicantName} · {new Date(examResult.submittedAt).toLocaleString()}
              </p>
            </div>

            {isScoreHidden ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 text-center space-y-2.5">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-900">
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Score Pending Release</span>
                </div>
                <p className="text-xs text-amber-900 leading-relaxed">
                  Your responses have been securely recorded. Score visibility is currently restricted by the administrator.
                </p>
                <div className="pt-2 border-t border-amber-200/70 text-xs font-medium text-amber-800">
                  Answered: <strong className="font-mono">{resultAnsweredCount} / {totalCount}</strong>
                </div>
              </div>
            ) : (
              <div
                className={`rounded-2xl border p-6 text-center space-y-3 ${
                  examResult.passed
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-rose-200 bg-rose-50/60'
                }`}
              >
                <div
                  className={`text-xs font-bold uppercase tracking-wider ${
                    examResult.passed ? 'text-emerald-800' : 'text-rose-800'
                  }`}
                >
                  Final Exam Score
                </div>
                <div
                  className={`text-5xl font-black font-mono tracking-tight ${
                    examResult.passed ? 'text-emerald-950' : 'text-rose-950'
                  }`}
                >
                  {examResult.percentage}%
                </div>
                <div className="text-xs font-semibold text-slate-600">
                  {examResult.totalScore} / {examResult.maxScore} Points
                </div>
                <div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold border ${
                      examResult.passed
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-rose-100 text-rose-800 border-rose-300'
                    }`}
                  >
                    {examResult.passed ? '✓ Passed' : 'Below Pass Mark'}
                  </span>
                </div>
                <div
                  className={`pt-3 mt-3 border-t flex items-center justify-center gap-6 text-xs text-slate-600 ${
                    examResult.passed ? 'border-emerald-200/80' : 'border-rose-200/80'
                  }`}
                >
                  <span>
                    Answered: <strong className="text-slate-900 font-mono">{resultAnsweredCount} / {totalCount}</strong>
                  </span>
                  <span>
                    Pass Mark: <strong className="text-slate-900 font-mono">{resultPassingThreshold}%</strong>
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 px-6 py-4 bg-slate-50 flex justify-end">
            <button
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-6 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Full-Viewport Professional Examination Workspace
  const timerSeverity =
    timeLeft <= 120
      ? 'bg-rose-600/20 text-rose-200 border-rose-500 animate-pulse'
      : timeLeft <= 300
      ? 'bg-amber-500/20 text-amber-200 border-amber-400'
      : 'bg-slate-800 text-emerald-300 border-slate-700';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-100">
      {/* Top Executive Exam Bar */}
      <header className="flex items-center justify-between gap-3 bg-slate-900 px-4 sm:px-6 py-3 text-white shadow-md shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`rounded px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-white ${previewMode ? 'bg-purple-600' : 'bg-emerald-600'}`}>
              {previewMode ? 'Exam Preview' : 'Online Exam'}
            </span>
            <span className="text-[11px] text-slate-300 font-medium hidden sm:inline">
              {questions.length} Questions · {totalPoints} Points · Pass Mark {passingScore}%
            </span>
            {!previewMode && draftSavedAt && (
              <span className="hidden md:inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] text-emerald-300 border border-slate-700">
                <FileCheck2 className="h-3 w-3" />
                Draft saved {draftSavedAt}
              </span>
            )}
          </div>
          <h1 className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
            {vacancy.title} <span className="text-slate-400 font-normal">— {application.applicantName}</span>
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-mono font-bold ${timerSeverity}`}>
            <Clock className="h-4 w-4 shrink-0" />
            <span>{formatTimer(timeLeft)}</span>
          </div>

          <button
            onClick={() => setShowConfirmSubmit(true)}
            disabled={isSubmitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 sm:px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition shadow-sm"
          >
            <Send className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Submit Exam</span>
            <span className="sm:hidden">Submit</span>
          </button>

          <button
            onClick={() => (previewMode ? onClose() : setShowConfirmExit(true))}
            title={previewMode ? 'Close Exam Preview' : 'Exit Exam (Progress Saved)'}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{previewMode ? 'Exit Preview' : 'Exit'}</span>
          </button>
        </div>
      </header>

      {/* Error Banner if Submission Failed */}
      {submitError && (
        <div className="bg-rose-50 border-b border-rose-200 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-rose-900 shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span className="font-semibold">{submitError}</span>
          </div>
          <button onClick={() => setSubmitError(null)} className="font-bold text-rose-700 hover:text-rose-950">
            ✕
          </button>
        </div>
      )}

      {/* Integrity Tab-Switch Warning Banner */}
      {showTabWarning && (
        <div className="bg-amber-50 border-b border-amber-300 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-950 shrink-0">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
            <span>
              <strong>Exam Integrity Notice:</strong> Leaving this exam window is recorded ({tabSwitchCount} {tabSwitchCount === 1 ? 'switch' : 'switches'} logged). Please remain on this screen until you submit.
            </span>
          </div>
          <button
            onClick={() => setShowTabWarning(false)}
            className="text-amber-800 hover:text-amber-950 font-bold shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Dismissible Instructions Strip */}
      {showInstructions && (
        <div className="border-b border-emerald-200 bg-emerald-50 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-[11px] text-emerald-950 shrink-0">
          <div className="flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-emerald-700 shrink-0" />
            <span>
              Complete all <strong>{questions.length}</strong> questions within <strong>{examConfig?.durationMinutes || vacancy.examDurationMinutes || 25} minutes</strong>. Your answers save automatically. Use <strong>Flag for Review</strong> to mark uncertain items.
              <span className="hidden lg:inline text-emerald-800"> Shortcuts: ←/→ navigate, A–D answer multiple choice.</span>
            </span>
          </div>
          <button
            onClick={() => setShowInstructions(false)}
            className="text-emerald-800 hover:text-emerald-950 font-bold shrink-0"
          >
            Hide
          </button>
        </div>
      )}

      {/* Mobile Compact Question Strip */}
      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-white px-4 py-2 shrink-0">
        {questions.map((q, idx) => {
          const isAnswered = isSubmissionAnswered(submissions.find((s) => s.questionId === q.id));
          const isFlagged = flaggedIds.includes(q.id);
          const isCurrent = idx === currentIndex;
          return (
            <button
              key={q.id}
              onClick={() => setCurrentIndex(idx)}
              className={`relative flex h-8 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-bold shrink-0 transition ${
                isCurrent
                  ? 'bg-slate-900 text-white shadow-xs'
                  : isAnswered
                  ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  : 'bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              {idx + 1}
              {isFlagged && (
                <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-amber-500 border border-white" />
              )}
            </button>
          );
        })}
      </div>

      {/* Main Two-Column Exam Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left: Question Canvas */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8">
          {currentQ && (
            <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              {/* Question Header Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 sm:px-7 py-3.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white">
                    Question {currentIndex + 1} of {questions.length}
                  </span>
                  <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
                    {currentQ.category}
                  </span>
                  <span className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 border border-slate-200">
                    {currentQ.type === 'multiple_choice'
                      ? 'Multiple Choice'
                      : currentQ.type === 'written_essay'
                      ? 'Written Essay'
                      : 'Written Short Answer'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-xs font-mono font-bold text-slate-700">
                    {currentQ.points} {currentQ.points === 1 ? 'Point' : 'Points'}
                  </span>
                  <button
                    type="button"
                    onClick={toggleFlagCurrent}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      isCurrentFlagged
                        ? 'border-amber-400 bg-amber-100 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-amber-50 hover:border-amber-300 hover:text-amber-800'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    <span>{isCurrentFlagged ? 'Flagged' : 'Flag'}</span>
                  </button>
                </div>
              </div>

              {/* Question Body */}
              <div className="p-5 sm:p-7 space-y-5">
                {currentQ.scenarioContext && (
                  <div className="rounded-xl border-l-4 border-emerald-700 bg-slate-50 px-4 py-3 text-xs text-slate-700 leading-relaxed">
                    <span className="font-bold text-slate-900 uppercase tracking-wide text-[10px] block mb-1">
                      Scenario / Context
                    </span>
                    {currentQ.scenarioContext}
                  </div>
                )}

                <h2 className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
                  {currentQ.question}
                </h2>

                {/* Multiple Choice Options */}
                {currentQ.type === 'multiple_choice' && currentQ.options && (
                  <div className="space-y-3 pt-1">
                    {currentQ.options.map((opt, optIdx) => {
                      const isSelected = currentSub?.selectedOptionIndex === optIdx;
                      const letter = String.fromCharCode(65 + optIdx);
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectOption(optIdx)}
                          className={`w-full text-left flex items-start gap-3.5 rounded-xl border-2 p-4 transition ${
                            isSelected
                              ? 'border-emerald-700 bg-emerald-50/70 shadow-xs'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                              isSelected
                                ? 'bg-emerald-700 text-white'
                                : 'bg-slate-100 text-slate-600 border border-slate-300'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="text-sm text-slate-800 leading-relaxed pt-0.5 flex-1">
                            {opt}
                          </span>
                          {isSelected && (
                            <CheckCircle className="h-5 w-5 text-emerald-700 shrink-0 mt-1" />
                          )}
                        </button>
                      );
                    })}

                    {currentSub?.selectedOptionIndex !== undefined && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={handleClearSelection}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-rose-600 transition"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Clear selected option</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Written Answer Response Editor */}
                {currentQ.type !== 'multiple_choice' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        Write your professional response below:
                      </span>
                      <div className="flex items-center gap-3 font-mono text-[11px]">
                        <span>
                          Words: <strong className="text-slate-900">{wordCount}</strong>
                        </span>
                        <span>
                          Characters: <strong className="text-slate-900">{charCount}</strong>
                        </span>
                      </div>
                    </div>
                    <textarea
                      rows={currentQ.type === 'written_essay' ? 12 : 8}
                      value={currentSub?.writtenAnswer || ''}
                      onChange={(e) => handleTextChange(e.target.value)}
                      placeholder="Write a clear, structured, and well-reasoned response..."
                      className="w-full rounded-xl border-2 border-slate-200 p-4 text-sm text-slate-900 leading-relaxed placeholder-slate-400 focus:border-emerald-700 focus:outline-none transition resize-y"
                    />
                    <p className="text-[11px] text-slate-500">
                      Your written answer is saved automatically as you type and will be reviewed by the evaluation committee.
                    </p>
                  </div>
                )}
              </div>

              {/* Bottom Question Navigation Footer */}
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 sm:px-7 py-3.5">
                <button
                  type="button"
                  onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                  disabled={currentIndex === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Previous</span>
                </button>

                <span className="text-xs font-semibold text-slate-500 hidden sm:inline">
                  {answeredCount} of {questions.length} answered ({progressPct}%)
                </span>

                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800 transition"
                  >
                    <span>Next Question</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowConfirmSubmit(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 shadow-sm transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Review & Submit</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </main>

        {/* Right: Desktop Question Navigator Sidebar */}
        <aside className="hidden lg:flex w-72 flex-col border-l border-slate-200 bg-white p-5 space-y-5 overflow-y-auto shrink-0">
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-800 mb-2">
              <span>Exam Progress</span>
              <span className="font-mono text-emerald-700">{progressPct}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 py-2">
                <div className="text-sm font-black text-emerald-900">{answeredCount}</div>
                <div className="text-[10px] font-semibold text-emerald-700">Answered</div>
              </div>
              <div className="rounded-lg bg-amber-50 border border-amber-200 py-2">
                <div className="text-sm font-black text-amber-900">{flaggedIndices.length}</div>
                <div className="text-[10px] font-semibold text-amber-700">Flagged</div>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 py-2">
                <div className="text-sm font-black text-slate-900">{unansweredIndices.length}</div>
                <div className="text-[10px] font-semibold text-slate-600">Left</div>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Question Navigator
            </div>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isAnswered = isSubmissionAnswered(submissions.find((s) => s.questionId === q.id));
                const isFlagged = flaggedIds.includes(q.id);
                const isCurrent = idx === currentIndex;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`relative h-10 rounded-lg text-xs font-bold transition ${
                      isCurrent
                        ? 'bg-slate-900 text-white ring-2 ring-emerald-500 ring-offset-1'
                        : isAnswered
                        ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 hover:bg-emerald-200'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                    {isFlagged && (
                      <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-amber-500 border-2 border-white" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 space-y-1.5 text-[11px] text-slate-500 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300" />
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-amber-500" />
                <span>Flagged for review</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-slate-50 border border-slate-200" />
                <span>Not answered yet</span>
              </div>
            </div>
          </div>

          <div className="mt-auto space-y-2 pt-3 border-t border-slate-100">
            {unansweredIndices.length > 0 && (
              <button
                type="button"
                onClick={jumpToNextUnanswered}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition"
              >
                Jump to Next Unanswered
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowConfirmSubmit(true)}
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 shadow-sm transition disabled:opacity-50"
            >
              <BookmarkCheck className="h-4 w-4" />
              <span>Review & Submit Exam</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Review & Submit Confirmation Modal */}
      {showConfirmSubmit && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-800">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  Review & Submit Assessment
                </h4>
                <p className="text-xs text-slate-500">
                  Once submitted, answers cannot be edited.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                <div className="text-lg font-black text-emerald-900">{answeredCount}</div>
                <div className="text-[10px] font-semibold text-emerald-700">Answered</div>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div className="text-lg font-black text-slate-900">{unansweredIndices.length}</div>
                <div className="text-[10px] font-semibold text-slate-600">Unanswered</div>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
                <div className="text-lg font-black text-amber-900">{flaggedIndices.length}</div>
                <div className="text-[10px] font-semibold text-amber-700">Flagged</div>
              </div>
            </div>

            {unansweredIndices.length > 0 && (
              <div className="rounded-xl bg-rose-50 p-3 border border-rose-200 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>Unanswered questions (click to jump):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unansweredIndices.map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setShowConfirmSubmit(false);
                      }}
                      className="rounded-md bg-white border border-rose-300 px-2.5 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-100"
                    >
                      Q{idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {flaggedIndices.length > 0 && (
              <div className="rounded-xl bg-amber-50 p-3 border border-amber-200 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-amber-900">
                  <Flag className="h-4 w-4 shrink-0" />
                  <span>Flagged for review (click to jump):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {flaggedIndices.map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setShowConfirmSubmit(false);
                      }}
                      className="rounded-md bg-white border border-amber-300 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                    >
                      Q{idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowConfirmSubmit(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                onClick={() => handleSubmitFinalExam(false)}
                disabled={isSubmitting}
                className="rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800 shadow-md transition inline-flex items-center gap-2 disabled:opacity-50"
              >
                {isSubmitting && (
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                )}
                <span>Confirm & Submit</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Exit Exam Confirmation Modal */}
      {showConfirmExit && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-100 p-2.5 text-amber-800">
                <LogOut className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">Exit Exam Session?</h4>
                <p className="text-xs text-slate-500">Your answers are saved as a draft.</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              You have answered <strong>{answeredCount} of {questions.length}</strong> questions. Your progress is saved in this browser, and your countdown timer will continue running until you return or time expires.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmExit(false)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 transition"
              >
                Continue Exam
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Exit & Resume Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
