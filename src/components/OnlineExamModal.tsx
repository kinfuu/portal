import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Application,
  Vacancy,
  ExamQuestion,
  ExamAnswerSubmission,
  ExamResult,
  VacancyExamConfig,
  ExamIntegritySummary,
  ExamIntegrityViolation,
  ExamIntegrityViolationType
} from '../types';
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
  ShieldCheck,
  LogOut,
  FileCheck2,
  BookmarkCheck,
  Camera,
  CameraOff,
  Maximize2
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
  windowBlurCount?: number;
  fullscreenExitCount?: number;
  copyPasteAttempts?: number;
  blockedShortcutAttempts?: number;
  cameraAlertCount?: number;
  violations?: ExamIntegrityViolation[];
}

const MAX_INTEGRITY_WARNINGS = 3;

// Deterministic per-application shuffle so each candidate sees a unique question order
const shuffleQuestionsForCandidate = (qs: ExamQuestion[], seedStr: string): ExamQuestion[] => {
  const arr = [...qs];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  const nextRand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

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
        windowBlurCount: Number(parsed.windowBlurCount) || 0,
        fullscreenExitCount: Number(parsed.fullscreenExitCount) || 0,
        copyPasteAttempts: Number(parsed.copyPasteAttempts) || 0,
        blockedShortcutAttempts: Number(parsed.blockedShortcutAttempts) || 0,
        cameraAlertCount: Number(parsed.cameraAlertCount) || 0,
        violations: Array.isArray(parsed.violations) ? parsed.violations : [],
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
  const [windowBlurCount, setWindowBlurCount] = useState(0);
  const [fullscreenExitCount, setFullscreenExitCount] = useState(0);
  const [copyPasteAttempts, setCopyPasteAttempts] = useState(0);
  const [blockedShortcutAttempts, setBlockedShortcutAttempts] = useState(0);
  const [cameraAlertCount, setCameraAlertCount] = useState(0);
  const [violations, setViolations] = useState<ExamIntegrityViolation[]>([]);
  const [integrityWarningText, setIntegrityWarningText] = useState<string | null>(null);
  const [showTabWarning, setShowTabWarning] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  // Anti-cheat gate, focus blur, fullscreen & local webcam monitor state
  const [showSecurityGate, setShowSecurityGate] = useState(false);
  const [rulesAccepted, setRulesAccepted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [isWindowFocused, setIsWindowFocused] = useState(true);
  const [screenFlashShield, setScreenFlashShield] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [watermarkTick, setWatermarkTick] = useState(0);
  const [autoSubmittedForIntegrity, setAutoSubmittedForIntegrity] = useState(false);

  // Refs for drift-free timer, safe auto-submit, webcam, and latest values
  const attemptLoggedRef = useRef<string | null>(null);
  const endTimeMsRef = useRef<number | null>(null);
  const startedAtMsRef = useRef<number | null>(null);
  const submissionsRef = useRef<ExamAnswerSubmission[]>([]);
  const tabSwitchCountRef = useRef<number>(0);
  const windowBlurCountRef = useRef<number>(0);
  const fullscreenExitCountRef = useRef<number>(0);
  const copyPasteAttemptsRef = useRef<number>(0);
  const blockedShortcutAttemptsRef = useRef<number>(0);
  const cameraAlertCountRef = useRef<number>(0);
  const cameraEnabledRef = useRef<boolean>(false);
  const violationsRef = useRef<ExamIntegrityViolation[]>([]);
  const lastFocusViolationAtRef = useRef<number>(0);
  const darkFrameStreakRef = useRef<number>(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const autoSubmittedRef = useRef<boolean>(false);
  const autoSubmittedForIntegrityRef = useRef<boolean>(false);
  const examResultRef = useRef<ExamResult | null>(null);
  const examStartedRef = useRef<boolean>(false);
  const pendingDurationMsRef = useRef<number>(25 * 60 * 1000);
  const pendingQuestionsRef = useRef<ExamQuestion[]>([]);

  const stopCameraStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    submissionsRef.current = submissions;
  }, [submissions]);

  useEffect(() => {
    tabSwitchCountRef.current = tabSwitchCount;
  }, [tabSwitchCount]);

  useEffect(() => {
    windowBlurCountRef.current = windowBlurCount;
  }, [windowBlurCount]);

  useEffect(() => {
    fullscreenExitCountRef.current = fullscreenExitCount;
  }, [fullscreenExitCount]);

  useEffect(() => {
    copyPasteAttemptsRef.current = copyPasteAttempts;
  }, [copyPasteAttempts]);

  useEffect(() => {
    blockedShortcutAttemptsRef.current = blockedShortcutAttempts;
  }, [blockedShortcutAttempts]);

  useEffect(() => {
    cameraAlertCountRef.current = cameraAlertCount;
  }, [cameraAlertCount]);

  useEffect(() => {
    cameraEnabledRef.current = cameraEnabled;
  }, [cameraEnabled]);

  useEffect(() => {
    violationsRef.current = violations;
  }, [violations]);

  useEffect(() => {
    examResultRef.current = examResult;
  }, [examResult]);

  useEffect(() => {
    examStartedRef.current = examStarted;
  }, [examStarted]);

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const buildIntegritySummary = useCallback(
    (elapsedSeconds?: number, forcedAutoIntegrity = false): ExamIntegritySummary => {
      const tab = tabSwitchCountRef.current;
      const blur = windowBlurCountRef.current;
      const fs = fullscreenExitCountRef.current;
      const cp = copyPasteAttemptsRef.current;
      const sc = blockedShortcutAttemptsRef.current;
      const camAlerts = cameraAlertCountRef.current;
      const total = tab + blur + fs + cp + sc + camAlerts;
      const serious = tab + blur + fs + camAlerts;
      const autoFlag = forcedAutoIntegrity || autoSubmittedForIntegrityRef.current;
      const status: ExamIntegritySummary['status'] =
        autoFlag || serious >= MAX_INTEGRITY_WARNINGS ? 'Flagged' : total > 0 ? 'Warning' : 'Clean';
      return {
        tabSwitchCount: tab,
        windowBlurCount: blur,
        fullscreenExitCount: fs,
        copyPasteAttempts: cp,
        blockedShortcutAttempts: sc,
        cameraEnabled: cameraEnabledRef.current,
        cameraAlertCount: camAlerts,
        totalViolations: total,
        autoSubmittedForIntegrity: autoFlag,
        status,
        violations: violationsRef.current.slice(-50),
        timeSpentSeconds: elapsedSeconds ?? null,
      };
    },
    []
  );

  const handleSubmitFinalExam = useCallback(
    async (isAutoSubmit = false, forcedIntegrityAuto = false) => {
      if (autoSubmittedRef.current && isAutoSubmit) return;
      if (isAutoSubmit) autoSubmittedRef.current = true;
      if (forcedIntegrityAuto) {
        autoSubmittedForIntegrityRef.current = true;
        setAutoSubmittedForIntegrity(true);
      }

      setIsSubmitting(true);
      setSubmitError(null);
      setShowConfirmSubmit(false);
      setShowConfirmExit(false);
      stopCameraStream();
      try {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      } catch {
        // ignore
      }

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
        const integritySummary = buildIntegritySummary(elapsedSeconds, forcedIntegrityAuto);
        const result = await api.submitExam(
          application.id,
          submissionsRef.current,
          isAutoSubmit,
          {
            tabSwitchCount: tabSwitchCountRef.current,
            timeSpentSeconds: elapsedSeconds,
            integritySummary,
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
    [
      application.id,
      application.applicantId,
      application.applicantName,
      onExamSubmitted,
      previewMode,
      previewPassingScore,
      previewHideScore,
      questions,
      examConfig,
      vacancy.id,
      vacancy.title,
      vacancy.department,
      vacancy.examPassingScore,
      buildIntegritySummary,
      stopCameraStream,
    ]
  );

  const recordViolation = useCallback(
    (type: ExamIntegrityViolationType, detail: string, countsAsStrike: boolean) => {
      if (previewMode || !examStartedRef.current || examResultRef.current || autoSubmittedRef.current) return;

      const entry: ExamIntegrityViolation = {
        type,
        timestamp: new Date().toISOString(),
        detail,
      };
      violationsRef.current = [...violationsRef.current.slice(-49), entry];
      setViolations(violationsRef.current);

      if (type === 'tab_switch') {
        tabSwitchCountRef.current += 1;
        setTabSwitchCount(tabSwitchCountRef.current);
      } else if (type === 'window_blur') {
        windowBlurCountRef.current += 1;
        setWindowBlurCount(windowBlurCountRef.current);
      } else if (type === 'fullscreen_exit') {
        fullscreenExitCountRef.current += 1;
        setFullscreenExitCount(fullscreenExitCountRef.current);
      } else if (type === 'copy_paste') {
        copyPasteAttemptsRef.current += 1;
        setCopyPasteAttempts(copyPasteAttemptsRef.current);
      } else if (type === 'shortcut_blocked') {
        blockedShortcutAttemptsRef.current += 1;
        setBlockedShortcutAttempts(blockedShortcutAttemptsRef.current);
      } else if (type === 'camera_lost' || type === 'camera_blocked') {
        cameraAlertCountRef.current += 1;
        setCameraAlertCount(cameraAlertCountRef.current);
      }

      setIntegrityWarningText(detail);
      setShowTabWarning(true);

      if (countsAsStrike) {
        const strikes =
          tabSwitchCountRef.current +
          windowBlurCountRef.current +
          fullscreenExitCountRef.current +
          cameraAlertCountRef.current;
        if (strikes >= MAX_INTEGRITY_WARNINGS) {
          handleSubmitFinalExam(true, true);
        }
      }
    },
    [previewMode, handleSubmitFinalExam]
  );

  const beginRealExamSession = useCallback(
    (enableCam: boolean) => {
      const qs = pendingQuestionsRef.current;
      const durationMs = pendingDurationMsRef.current;
      const startedAtMs = Date.now();
      const endTimeMs = startedAtMs + durationMs;
      const initialSubs = qs.map((q) => ({ questionId: q.id }));

      writeStoredSession(application.id, {
        endTimeMs,
        startedAtMs,
        submissions: initialSubs,
        flaggedIds: [],
        tabSwitchCount: 0,
        windowBlurCount: 0,
        fullscreenExitCount: 0,
        copyPasteAttempts: 0,
        blockedShortcutAttempts: 0,
        cameraAlertCount: 0,
        violations: [],
      });

      endTimeMsRef.current = endTimeMs;
      startedAtMsRef.current = startedAtMs;
      setSubmissions(initialSubs);
      submissionsRef.current = initialSubs;
      setFlaggedIds([]);
      setTabSwitchCount(0);
      setWindowBlurCount(0);
      setFullscreenExitCount(0);
      setCopyPasteAttempts(0);
      setBlockedShortcutAttempts(0);
      setCameraAlertCount(0);
      setViolations([]);
      setCameraEnabled(enableCam);
      cameraEnabledRef.current = enableCam;
      setTimeLeft(Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000)));
      setShowSecurityGate(false);
      setExamStarted(true);
      examStartedRef.current = true;

      try {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } catch {
        // Ignore if fullscreen is blocked by browser or iframe policy
      }

      if (attemptLoggedRef.current !== application.id) {
        attemptLoggedRef.current = application.id;
        api.startExamAttempt(application.id).catch((err) => {
          console.warn('Exam attempt start audit log warning:', err);
        });
      }
    },
    [application.id]
  );

  const handleStartWithCamera = async () => {
    setCameraError(null);
    setCameraStarting(true);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera is not supported on this browser or device. You can start without camera monitoring.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      beginRealExamSession(true);
    } catch {
      setCameraError('Camera permission was denied or no webcam was found. Please allow camera access or continue without camera.');
    } finally {
      setCameraStarting(false);
    }
  };

  const handleEnterFullscreen = () => {
    try {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      // ignore
    }
  };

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
        const rawQs = cfg.questions || [];
        const qs = previewMode ? rawQs : shuffleQuestionsForCandidate(rawQs, String(application.id));
        setQuestions(qs);
        pendingQuestionsRef.current = qs;

        if (cfg.available && qs.length > 0) {
          const durationMs = (cfg.durationMinutes || vacancy.examDurationMinutes || 25) * 60 * 1000;
          pendingDurationMsRef.current = durationMs;

          if (previewMode) {
            const startedAtMs = Date.now();
            const endTimeMs = startedAtMs + durationMs;
            const initialSubs = qs.map((q) => ({ questionId: q.id }));
            endTimeMsRef.current = endTimeMs;
            startedAtMsRef.current = startedAtMs;
            setSubmissions(initialSubs);
            submissionsRef.current = initialSubs;
            setFlaggedIds([]);
            setTimeLeft(Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000)));
            setExamStarted(true);
            examStartedRef.current = true;
          } else {
            const saved = readStoredSession(application.id);
            if (saved && saved.endTimeMs > Date.now() - 10 * 60 * 1000) {
              // Resume active session immediately
              const savedMap = new Map(saved.submissions.map((s) => [s.questionId, s]));
              const initialSubs = qs.map((q) => savedMap.get(q.id) || { questionId: q.id });
              const initialFlags = saved.flaggedIds.filter((id) => qs.some((q) => q.id === id));
              endTimeMsRef.current = saved.endTimeMs;
              startedAtMsRef.current = saved.startedAtMs;
              setSubmissions(initialSubs);
              submissionsRef.current = initialSubs;
              setFlaggedIds(initialFlags);
              setTabSwitchCount(saved.tabSwitchCount || 0);
              tabSwitchCountRef.current = saved.tabSwitchCount || 0;
              setWindowBlurCount(saved.windowBlurCount || 0);
              windowBlurCountRef.current = saved.windowBlurCount || 0;
              setFullscreenExitCount(saved.fullscreenExitCount || 0);
              fullscreenExitCountRef.current = saved.fullscreenExitCount || 0;
              setCopyPasteAttempts(saved.copyPasteAttempts || 0);
              copyPasteAttemptsRef.current = saved.copyPasteAttempts || 0;
              setBlockedShortcutAttempts(saved.blockedShortcutAttempts || 0);
              blockedShortcutAttemptsRef.current = saved.blockedShortcutAttempts || 0;
              setCameraAlertCount(saved.cameraAlertCount || 0);
              cameraAlertCountRef.current = saved.cameraAlertCount || 0;
              setViolations(saved.violations || []);
              violationsRef.current = saved.violations || [];
              setDraftSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
              setTimeLeft(Math.max(0, Math.ceil((saved.endTimeMs - Date.now()) / 1000)));
              setExamStarted(true);
              examStartedRef.current = true;
            } else {
              // Fresh real exam: show security & integrity gate before starting clock
              setShowSecurityGate(true);
            }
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

  // Attach active webcam stream to video element and monitor camera disconnection / lens obstruction
  useEffect(() => {
    if (!examStarted || !cameraEnabled || examResult !== null) return;
    const stream = mediaStreamRef.current;
    if (!stream) return;

    if (videoRef.current && videoRef.current.srcObject !== stream) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }

    const videoTrack = stream.getVideoTracks()[0];
    const handleTrackEnded = () => {
      recordViolation(
        'camera_lost',
        'Webcam was disconnected or stopped during the exam.',
        true
      );
      setCameraEnabled(false);
      cameraEnabledRef.current = false;
    };
    videoTrack?.addEventListener('ended', handleTrackEnded);
    videoTrack?.addEventListener('mute', handleTrackEnded);

    // Local in-browser lens obstruction / covered-camera check (no frames leave the browser)
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 36;
    const ctx = canvas.getContext('2d');
    const checkTimer = setInterval(() => {
      if (!videoRef.current || !ctx || examResultRef.current || autoSubmittedRef.current) return;
      if (videoRef.current.readyState < 2) return;
      try {
        ctx.drawImage(videoRef.current, 0, 0, 48, 36);
        const data = ctx.getImageData(0, 0, 48, 36).data;
        let sum = 0;
        const pixels = data.length / 4;
        for (let i = 0; i < data.length; i += 4) {
          sum += (data[i] + data[i + 1] + data[i + 2]) / 3;
        }
        const avgBrightness = sum / pixels;
        if (avgBrightness < 12) {
          darkFrameStreakRef.current += 1;
          if (darkFrameStreakRef.current === 2) {
            recordViolation(
              'camera_blocked',
              'Webcam appears covered or too dark. Please uncover your camera.',
              true
            );
          }
        } else {
          darkFrameStreakRef.current = 0;
        }
      } catch {
        // ignore canvas errors
      }
    }, 4000);

    return () => {
      videoTrack?.removeEventListener('ended', handleTrackEnded);
      videoTrack?.removeEventListener('mute', handleTrackEnded);
      clearInterval(checkTimer);
    };
  }, [examStarted, cameraEnabled, examResult, recordViolation]);

  // Subtle moving watermark refresh every 15 seconds (deters phone camera leaks)
  useEffect(() => {
    if (previewMode || !examStarted || examResult !== null) return;
    const wmTimer = setInterval(() => setWatermarkTick((t) => t + 1), 15000);
    return () => clearInterval(wmTimer);
  }, [previewMode, examStarted, examResult]);

  // Persist draft answers, flags, and integrity counters automatically
  useEffect(() => {
    if (previewMode || !examStarted || examResult !== null || !endTimeMsRef.current || !startedAtMsRef.current) return;
    writeStoredSession(application.id, {
      endTimeMs: endTimeMsRef.current,
      startedAtMs: startedAtMsRef.current,
      submissions,
      flaggedIds,
      tabSwitchCount,
      windowBlurCount,
      fullscreenExitCount,
      copyPasteAttempts,
      blockedShortcutAttempts,
      cameraAlertCount,
      violations,
    });
    setDraftSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  }, [
    submissions,
    flaggedIds,
    tabSwitchCount,
    windowBlurCount,
    fullscreenExitCount,
    copyPasteAttempts,
    blockedShortcutAttempts,
    cameraAlertCount,
    violations,
    examStarted,
    examResult,
    application.id,
    previewMode,
  ]);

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

  // Anti-cheat integrity monitor: tab switching, window blur, fullscreen exit, copy/paste, print/devtools shortcuts
  useEffect(() => {
    if (previewMode || !examStarted || examResult !== null) return;

    const recordFocusLoss = (type: 'tab_switch' | 'window_blur', detail: string) => {
      const now = Date.now();
      // Debounce paired visibilitychange + blur events within 2.5s
      if (now - lastFocusViolationAtRef.current < 2500) return;
      lastFocusViolationAtRef.current = now;
      recordViolation(type, detail, true);
    };

    const handleVisibilityChange = () => {
      if (document.hidden && !examResultRef.current) {
        setIsWindowFocused(false);
        recordFocusLoss(
          'tab_switch',
          'Tab switch detected. Leaving the exam to check another tab or app (such as AI tools) is not allowed.'
        );
      } else {
        setIsWindowFocused(true);
      }
    };

    const handleWindowBlur = () => {
      if (!examResultRef.current) {
        setIsWindowFocused(false);
        recordFocusLoss(
          'window_blur',
          'Exam window lost focus. Please stay inside the exam window until you submit.'
        );
      }
    };

    const handleWindowFocus = () => {
      setIsWindowFocused(true);
    };

    const handleFullscreenChange = () => {
      const fsActive = Boolean(document.fullscreenElement);
      setIsFullscreen(fsActive);
      if (!fsActive && !examResultRef.current && !autoSubmittedRef.current && !showConfirmSubmit && !showConfirmExit) {
        recordViolation(
          'fullscreen_exit',
          'Fullscreen mode was exited during the exam. Please return to fullscreen.',
          true
        );
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      recordViolation('copy_paste', 'Right-click menu is disabled during the exam.', false);
    };

    const handleClipboardBlock = (e: ClipboardEvent) => {
      e.preventDefault();
      recordViolation(
        'copy_paste',
        `${e.type === 'paste' ? 'Pasting' : e.type === 'cut' ? 'Cutting' : 'Copying'} content is disabled during the exam.`,
        false
      );
    };

    const handleDragStart = (e: DragEvent) => {
      e.preventDefault();
    };

    const handleKeyShield = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (e.key === 'PrintScreen') {
        e.preventDefault();
        setScreenFlashShield(true);
        setTimeout(() => setScreenFlashShield(false), 1800);
        recordViolation('shortcut_blocked', 'Screenshot key (PrintScreen) is blocked during the exam.', false);
        return;
      }

      if (
        e.key === 'F12' ||
        (ctrlOrMeta && e.shiftKey && ['i', 'j', 'c', 's'].includes(key)) ||
        (ctrlOrMeta && ['p', 's', 'u'].includes(key))
      ) {
        e.preventDefault();
        recordViolation('shortcut_blocked', 'Restricted browser shortcut blocked during the exam.', false);
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const isTextField = tag === 'textarea' || tag === 'input';

      if (ctrlOrMeta && ['c', 'x', 'v'].includes(key)) {
        e.preventDefault();
        recordViolation('copy_paste', 'Copy/Cut/Paste shortcuts are disabled during the exam.', false);
        return;
      }

      if (ctrlOrMeta && key === 'a' && !isTextField) {
        e.preventDefault();
      }
    };

    setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleClipboardBlock);
    document.addEventListener('cut', handleClipboardBlock);
    document.addEventListener('paste', handleClipboardBlock);
    document.addEventListener('dragstart', handleDragStart);
    window.addEventListener('keydown', handleKeyShield, true);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleClipboardBlock);
      document.removeEventListener('cut', handleClipboardBlock);
      document.removeEventListener('paste', handleClipboardBlock);
      document.removeEventListener('dragstart', handleDragStart);
      window.removeEventListener('keydown', handleKeyShield, true);
    };
  }, [examStarted, examResult, previewMode, recordViolation, showConfirmSubmit, showConfirmExit]);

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
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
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

  // 1c. Pre-Exam Security & Integrity Gate (real candidate exams only)
  if (showSecurityGate && !examStarted && !examResult && !previewMode) {
    const durationMins = examConfig?.durationMinutes || vacancy.examDurationMinutes || 25;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs">
        <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-slate-900 px-6 py-4 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-bold truncate">Exam Security & Integrity Check</h2>
                <p className="text-[11px] text-slate-300 truncate">{vacancy.title}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                stopCameraStream();
                onClose();
              }}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            >
              ✕
            </button>
          </div>

          <div className="p-6 space-y-4 text-xs text-slate-700">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
              <span>{questions.length} Questions · {totalPoints} Points</span>
              <span>{durationMins} Minutes · Pass Mark {passingScore}%</span>
            </div>

            <div className="space-y-2">
              <p className="font-bold text-slate-900">Active Anti-Cheat Protections</p>
              <ul className="space-y-1.5 text-slate-600 list-disc pl-4 leading-relaxed">
                <li>Fullscreen mode is enforced and <strong>tab/window switches</strong> are logged (auto-submits after <strong>{MAX_INTEGRITY_WARNINGS}</strong> warnings).</li>
                <li><strong>Copy, paste, right-click, printing,</strong> and screenshot shortcuts are blocked to prevent external AI lookups.</li>
                <li>Your name, email, and live timestamp appear as a <strong>watermark</strong> across each question to discourage phone camera photos.</li>
                <li>Optional local <strong>webcam monitoring</strong> checks that your camera stays active and uncovered (no video is uploaded).</li>
              </ul>
            </div>

            {cameraError && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] font-medium text-amber-900">
                {cameraError}
              </div>
            )}

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50 transition">
              <input
                type="checkbox"
                checked={rulesAccepted}
                onChange={(e) => setRulesAccepted(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-emerald-700 rounded"
              />
              <span className="text-[11px] text-slate-700 leading-relaxed">
                I agree to complete this examination independently without using external websites, AI tools (such as ChatGPT), or another camera/device.
              </span>
            </label>

            <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={!rulesAccepted || cameraStarting}
                onClick={() => beginRealExamSession(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition inline-flex items-center justify-center gap-1.5"
              >
                <CameraOff className="h-3.5 w-3.5" />
                <span>Start Without Camera</span>
              </button>
              <button
                type="button"
                disabled={!rulesAccepted || cameraStarting}
                onClick={handleStartWithCamera}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-40 transition inline-flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Camera className="h-4 w-4" />
                <span>{cameraStarting ? 'Starting Camera...' : 'Enable Camera & Start'}</span>
              </button>
            </div>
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
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-sm">
                <Check className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                {autoSubmittedForIntegrity
                  ? 'Exam Auto-Submitted (Integrity Limit Reached)'
                  : 'Exam Submitted Successfully'}
              </h3>
              <p className="text-xs text-slate-500">
                {examResult.applicantName} · {new Date(examResult.submittedAt).toLocaleString()}
              </p>
              {autoSubmittedForIntegrity && (
                <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2 mt-2">
                  Your exam reached the maximum number of integrity warnings ({MAX_INTEGRITY_WARNINGS}/{MAX_INTEGRITY_WARNINGS}) and was submitted automatically for review.
                </p>
              )}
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

  const strikeCount = tabSwitchCount + windowBlurCount + fullscreenExitCount + cameraAlertCount;
  const watermarkLabel = `${application.applicantName} · ${application.applicantEmail} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  const showBlurShield = !previewMode && (!isWindowFocused || screenFlashShield) && !showConfirmSubmit && !showConfirmExit;

  return (
    <div className={`fixed inset-0 z-50 flex flex-col bg-slate-100 ${previewMode ? '' : 'select-none'}`}>
      {/* Focus-loss / Screenshot Deterrent Overlay */}
      {showBlurShield && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-900/90 p-6 backdrop-blur-md">
          <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-700">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {screenFlashShield ? 'Screen Capture Blocked' : 'Exam Window Unfocused'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {screenFlashShield
                ? 'Screenshot shortcuts are restricted during this examination and this event has been logged.'
                : 'Exam questions are hidden while this window is not active. Return to the exam window to continue.'}
            </p>
            <p className="text-[11px] font-bold text-rose-700 tabular-nums">
              Warnings recorded: {strikeCount} / {MAX_INTEGRITY_WARNINGS}
            </p>
          </div>
        </div>
      )}

      {/* Top Executive Exam Bar */}
      <header className="flex items-center justify-between gap-3 bg-slate-900 px-4 sm:px-6 py-3 text-white shadow-md shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`rounded px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-white ${previewMode ? 'bg-blue-600' : 'bg-emerald-600'}`}>
              {previewMode ? 'Exam Preview' : 'Protected Exam'}
            </span>
            {!previewMode && (
              <span
                className={`hidden sm:inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold border tabular-nums ${
                  strikeCount >= 2
                    ? 'bg-rose-900/60 text-rose-200 border-rose-500'
                    : strikeCount > 0
                    ? 'bg-amber-900/60 text-amber-200 border-amber-500'
                    : 'bg-slate-800 text-emerald-300 border-slate-700'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                Warnings {strikeCount}/{MAX_INTEGRITY_WARNINGS}
              </span>
            )}
            <span className="text-[11px] text-slate-300 font-medium hidden md:inline">
              {questions.length} Questions · {totalPoints} Points · Pass Mark {passingScore}%
            </span>
            {!previewMode && draftSavedAt && (
              <span className="hidden xl:inline-flex items-center gap-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] text-emerald-300 border border-slate-700">
                <FileCheck2 className="h-3 w-3" />
                Saved {draftSavedAt}
              </span>
            )}
          </div>
          <h1 className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
            {vacancy.title} <span className="text-slate-400 font-normal">— {application.applicantName}</span>
          </h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!previewMode && !isFullscreen && (
            <button
              type="button"
              onClick={handleEnterFullscreen}
              title="Return to Fullscreen Mode"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-amber-500/60 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/30 transition"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>Fullscreen</span>
            </button>
          )}

          <div className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-mono font-bold tabular-nums ${timerSeverity}`}>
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

      {/* Integrity Warning Banner */}
      {showTabWarning && (
        <div
          className={`border-b px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0 ${
            strikeCount >= 2
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : 'bg-amber-50 border-amber-300 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className={`h-4 w-4 shrink-0 ${strikeCount >= 2 ? 'text-rose-600' : 'text-amber-600'}`} />
            <span>
              <strong>Exam Integrity Notice:</strong>{' '}
              {integrityWarningText || 'Leaving this exam window is recorded.'}{' '}
              <span className="font-bold tabular-nums">
                ({strikeCount}/{MAX_INTEGRITY_WARNINGS} warnings)
              </span>
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {!previewMode && !isFullscreen && (
              <button
                type="button"
                onClick={handleEnterFullscreen}
                className="font-bold underline hover:opacity-80"
              >
                Return to Fullscreen
              </button>
            )}
            <button
              onClick={() => setShowTabWarning(false)}
              className="font-bold hover:opacity-80"
            >
              Dismiss
            </button>
          </div>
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

              {/* Question Body with Dynamic Anti-Leak Watermark Overlay */}
              <div className="relative p-5 sm:p-7 space-y-5 overflow-hidden">
                {!previewMode && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 overflow-hidden z-10 flex flex-col justify-around"
                    style={{ transform: `rotate(-18deg) translateY(${(watermarkTick % 3) * 8 - 8}px)` }}
                  >
                    {[0, 1, 2, 3].map((rowIdx) => (
                      <div
                        key={rowIdx}
                        className="whitespace-nowrap text-[11px] font-mono font-semibold text-slate-900/[0.055] tracking-wider text-center"
                      >
                        {watermarkLabel} &nbsp;·&nbsp; {watermarkLabel} &nbsp;·&nbsp; {watermarkLabel}
                      </div>
                    ))}
                  </div>
                )}

                <div className="relative z-20 space-y-5">
                  {currentQ.scenarioContext && (
                    <div className="rounded-xl border-l-4 border-blue-600 bg-slate-50 px-4 py-3 text-xs text-slate-700 leading-relaxed">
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
                              ? 'border-blue-600 bg-emerald-50/70 shadow-xs'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                              isSelected
                                ? 'bg-blue-600 text-white'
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
                      className="w-full rounded-xl border-2 border-slate-200 p-4 text-sm text-slate-900 leading-relaxed placeholder-slate-400 focus:border-blue-500 focus:outline-none transition resize-y select-text"
                    />
                    <p className="text-[11px] text-slate-500">
                      Your written answer is saved automatically as you type. Pasting external text is disabled.
                    </p>
                  </div>
                )}
                </div>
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
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-blue-700 shadow-sm transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Review & Submit</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </main>

        {/* Right: Desktop Question Navigator & Camera Monitor Sidebar */}
        <aside className="hidden lg:flex w-72 flex-col border-l border-slate-200 bg-white p-5 space-y-5 overflow-y-auto shrink-0">
          {!previewMode && cameraEnabled && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
              <div className="relative aspect-4/3 w-full bg-slate-900">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  autoPlay
                  className="h-full w-full object-cover scale-x-[-1]"
                />
                <span className="absolute bottom-2 left-2 rounded bg-slate-900/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Camera Active
                </span>
              </div>
            </div>
          )}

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
                        ? 'bg-slate-900 text-white ring-2 ring-blue-500 ring-offset-1'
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
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-blue-700 shadow-sm transition disabled:opacity-50"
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
                className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 shadow-md transition inline-flex items-center gap-2 disabled:opacity-50"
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
