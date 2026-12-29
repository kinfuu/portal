import React, { useState, useEffect } from 'react';
import { Application, Vacancy, ExamResult, ExamAuditLog } from '../types';
import { api, getStoredUser } from '../api';
import {
  Shield,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  CheckCircle,
  Clock,
  Award,
  FileText,
  AlertTriangle,
  Check,
  X,
  User,
  Briefcase
} from 'lucide-react';

interface ExamReviewModalProps {
  application: Application;
  vacancy?: Vacancy | null;
  onClose: () => void;
  onVisibilityChanged?: () => void;
}

export const ExamReviewModal: React.FC<ExamReviewModalProps> = ({
  application,
  vacancy,
  onClose,
  onVisibilityChanged,
}) => {
  const [examResult, setExamResult] = useState<ExamResult | null>(null);
  const [auditLogs, setAuditLogs] = useState<ExamAuditLog[]>([]);
  const [auditChainValid, setAuditChainValid] = useState(true);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [savingGrades, setSavingGrades] = useState(false);
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, { pointsAwarded: number; evaluatorFeedback: string }>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const currentUserRole = getStoredUser()?.role;
  const canViewAuditLogs = currentUserRole === 'system_admin' || currentUserRole === 'hr_admin';
  const canGradeExam = currentUserRole === 'system_admin' || currentUserRole === 'hr_admin';

  const loadAuditLogs = async () => {
    if (!canViewAuditLogs) return;
    try {
      const res = await api.getExamAuditLogs({ applicationId: application.id });
      setAuditLogs(res.logs || []);
      setAuditChainValid(res.chainValid);
    } catch (err) {
      console.warn('Could not load application exam audit trail:', err);
    }
  };

  const loadResult = async () => {
    try {
      setLoading(true);
      const res = await api.getExamResult(application.id);
      setExamResult(res);
      const drafts: Record<string, { pointsAwarded: number; evaluatorFeedback: string }> = {};
      (res.answers || []).forEach((a) => {
        if (a.type !== 'multiple_choice') {
          drafts[a.questionId] = {
            pointsAwarded: a.pointsAwarded,
            evaluatorFeedback: a.evaluatorFeedback || '',
          };
        }
      });
      setGradeDrafts(drafts);
      await loadAuditLogs();
    } catch (err: any) {
      console.error('Error fetching exam result for review:', err);
      setNotice(err.message || 'Could not load exam submission');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveGrades = async () => {
    if (!examResult) return;
    try {
      setSavingGrades(true);
      const payload = Object.entries(gradeDrafts).map(([questionId, val]) => ({
        questionId,
        pointsAwarded: Number(val.pointsAwarded) || 0,
        evaluatorFeedback: val.evaluatorFeedback,
      }));
      const updated = await api.gradeExamAnswers(application.id, payload);
      setExamResult(updated);
      await loadAuditLogs();
      setNotice(`Grades saved. Updated score: ${updated.totalScore}/${updated.maxScore} (${updated.percentage}%).`);
      if (onVisibilityChanged) {
        onVisibilityChanged();
      }
      setTimeout(() => setNotice(null), 4000);
    } catch (err: any) {
      setNotice(err.message || 'Failed to save grades');
    } finally {
      setSavingGrades(false);
    }
  };

  useEffect(() => {
    loadResult();
  }, [application.id]);

  const handleToggleScoreVisibility = async () => {
    if (!examResult) return;
    try {
      setToggling(true);
      const newHideState = !examResult.hideScoreFromApplicant;
      await api.toggleExamScoreVisibility(application.id, newHideState);
      setExamResult({
        ...examResult,
        hideScoreFromApplicant: newHideState,
      });
      await loadAuditLogs();
      setNotice(
        newHideState
          ? 'Exam score is now HIDDEN from the applicant.'
          : 'Exam score is now VISIBLE to the applicant.'
      );
      if (onVisibilityChanged) {
        onVisibilityChanged();
      }
      setTimeout(() => setNotice(null), 3000);
    } catch (err: any) {
      setNotice(err.message || 'Failed to update visibility setting');
    } finally {
      setToggling(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
        <div className="rounded-2xl bg-white p-6 shadow-xl flex items-center gap-3">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
          <span className="text-sm font-semibold text-slate-800">
            Loading Assessment Submission...
          </span>
        </div>
      </div>
    );
  }

  if (!examResult) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
        <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Clock className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900">No Assessment Record Found</h3>
          <p className="text-xs text-slate-500">
            This candidate has not yet completed the online written examination for this position.
          </p>
          <div className="pt-2">
            <button
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isHidden = examResult.hideScoreFromApplicant;
  const isSystemAdminUser = getStoredUser()?.role === 'system_admin';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 bg-slate-50">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-mono font-bold text-white">
                {application.appCode || 'APP-01'}
              </span>
              <span className="text-xs font-semibold text-slate-600">
                {examResult.vacancyTitle}
              </span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-1 flex items-center gap-2">
              <span>Candidate Written Exam Review</span>
              <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-xs font-bold border border-emerald-200">
                Admin Evaluation
              </span>
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
          >
            ✕
          </button>
        </div>

        {notice && (
          <div className="bg-emerald-600 text-white text-xs px-6 py-2.5 font-medium flex items-center justify-between shadow-2xs">
            <span>{notice}</span>
            <button onClick={() => setNotice(null)} className="text-white hover:opacity-80">✕</button>
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Candidate & Assessment Overview Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] text-slate-500 font-medium">Candidate Name</div>
              <div className="mt-1 text-sm font-bold text-slate-900 truncate">
                {examResult.applicantName}
              </div>
              <div className="text-[10px] text-slate-500">{application.applicantEmail}</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] text-slate-500 font-medium">Overall Score</div>
              <div className="mt-1 text-lg font-bold text-emerald-900 font-mono">
                {examResult.totalScore} / {examResult.maxScore} ({examResult.percentage}%)
              </div>
              <div className="text-[10px] text-emerald-700 font-semibold">
                Grade: {examResult.grade}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] text-slate-500 font-medium">Qualification Status</div>
              <div className="mt-1">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  examResult.passed
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}>
                  {examResult.passed
                    ? `✓ Passed (>=${examResult.passingScore || vacancy?.examPassingScore || 60}%)`
                    : `Needs Review (<${examResult.passingScore || vacancy?.examPassingScore || 60}%)`}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">
                Submitted {new Date(examResult.submittedAt).toLocaleDateString()}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] text-slate-500 font-medium">Candidate Score Display</div>
              <div className="mt-1">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold flex items-center gap-1 w-fit ${
                  isHidden
                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                }`}>
                  {isHidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  <span>{isHidden ? 'Score Hidden' : 'Score Visible'}</span>
                </span>
              </div>
              <div className="text-[10px] text-slate-400 mt-1">
                {isHidden ? 'Withheld from candidate' : 'Candidate can see score'}
              </div>
            </div>
          </div>

          {/* Exam Integrity & Anti-Cheat Monitoring Report (Staff only) */}
          {examResult.examIntegrity && (
            <div
              className={`rounded-2xl border p-5 space-y-3 ${
                examResult.examIntegrity.status === 'Flagged'
                  ? 'border-rose-200 bg-rose-50/70'
                  : examResult.examIntegrity.status === 'Warning'
                  ? 'border-amber-200 bg-amber-50/70'
                  : 'border-emerald-200 bg-emerald-50/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {examResult.examIntegrity.status === 'Clean' ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <ShieldAlert
                      className={`h-4 w-4 ${
                        examResult.examIntegrity.status === 'Flagged' ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    />
                  )}
                  <h4 className="text-sm font-bold text-slate-900">
                    Exam Integrity Report
                  </h4>
                </div>
                <span
                  className={`text-xs font-bold ${
                    examResult.examIntegrity.status === 'Flagged'
                      ? 'text-rose-800'
                      : examResult.examIntegrity.status === 'Warning'
                      ? 'text-amber-800'
                      : 'text-emerald-800'
                  }`}
                >
                  {examResult.examIntegrity.autoSubmittedForIntegrity
                    ? 'Flagged · Auto-Submitted'
                    : examResult.examIntegrity.status}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="rounded-xl bg-white/90 border border-slate-200 px-3 py-2">
                  <div className="text-[10px] text-slate-500">Tab / Focus Away</div>
                  <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {examResult.examIntegrity.tabSwitchCount + examResult.examIntegrity.windowBlurCount}
                  </div>
                </div>
                <div className="rounded-xl bg-white/90 border border-slate-200 px-3 py-2">
                  <div className="text-[10px] text-slate-500">Fullscreen Exits</div>
                  <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {examResult.examIntegrity.fullscreenExitCount}
                  </div>
                </div>
                <div className="rounded-xl bg-white/90 border border-slate-200 px-3 py-2">
                  <div className="text-[10px] text-slate-500">Copy / Paste Blocked</div>
                  <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {examResult.examIntegrity.copyPasteAttempts + examResult.examIntegrity.blockedShortcutAttempts}
                  </div>
                </div>
                <div className="rounded-xl bg-white/90 border border-slate-200 px-3 py-2">
                  <div className="text-[10px] text-slate-500">Camera Monitor</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {examResult.examIntegrity.cameraEnabled ? 'Enabled' : 'Not Enabled'}
                  </div>
                </div>
                <div className="rounded-xl bg-white/90 border border-slate-200 px-3 py-2">
                  <div className="text-[10px] text-slate-500">Camera Alerts</div>
                  <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                    {examResult.examIntegrity.cameraAlertCount}
                  </div>
                </div>
              </div>

              {examResult.examIntegrity.violations && examResult.examIntegrity.violations.length > 0 && (
                <div className="rounded-xl bg-white/90 border border-slate-200 p-3 space-y-1.5 max-h-36 overflow-y-auto">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Recorded Events ({examResult.examIntegrity.violations.length})
                  </div>
                  {examResult.examIntegrity.violations.map((ev, i) => (
                    <div key={i} className="flex items-start justify-between gap-3 text-[11px] text-slate-700">
                      <span>{ev.detail || ev.type}</span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                        {new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* System Admin Score Visibility Switcher Card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-emerald-700" />
                  <h4 className="text-sm font-bold text-slate-900">
                    Administrator Score Release Policy Control
                  </h4>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Control whether this applicant sees their numerical exam mark and performance grade, or receives a generic "Submission Confirmed / Withheld for Screening" notice.
                </p>
              </div>

              {isSystemAdminUser ? (
                <button
                  onClick={handleToggleScoreVisibility}
                  disabled={toggling}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition shadow-xs shrink-0 ${
                    isHidden
                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                      : 'bg-amber-600 hover:bg-amber-700 text-white'
                  }`}
                >
                  {toggling ? (
                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : isHidden ? (
                    <Eye className="h-4 w-4" />
                  ) : (
                    <EyeOff className="h-4 w-4" />
                  )}
                  <span>
                    {isHidden ? 'Make Result Visible to Applicant' : 'Hide Result from Applicant'}
                  </span>
                </button>
              ) : (
                <span className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[11px] font-semibold text-slate-500 shrink-0">
                  Controlled by System Admin
                </span>
              )}
            </div>

            <div className="rounded-xl bg-white p-3 border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
              <span className="font-semibold text-slate-700">Current status:</span>
              {isHidden ? (
                <span className="text-amber-700 font-medium flex items-center gap-1">
                  <EyeOff className="h-3.5 w-3.5" />
                  Applicant only sees submission verification; numeric score is hidden per administrative order.
                </span>
              ) : (
                <span className="text-emerald-700 font-medium flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5" />
                  Applicant can view their final percentage ({examResult.percentage}%) and grade ({examResult.grade}).
                </span>
              )}
            </div>
          </div>

          {/* Candidate Exam Attempt & Visibility Compliance Audit Trail */}
          {canViewAuditLogs && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {auditChainValid ? (
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-rose-600" />
                  )}
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Candidate Exam Attempt & Visibility Audit Trail ({auditLogs.length})
                  </h4>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                    auditChainValid
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border-rose-200'
                  }`}
                >
                  {auditChainValid ? 'SHA-256 Ledger Verified' : 'Hash Chain Alert'}
                </span>
              </div>

              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-400 italic">
                  No candidate-specific audit events logged yet. Future attempts and System Admin visibility changes appear here automatically.
                </p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-[10px] font-bold text-slate-500">
                            #{String(log.seqNumber).padStart(3, '0')}
                          </span>
                          <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-600">
                            {log.eventType}
                          </span>
                          {log.attemptNumber && (
                            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-900">
                              Attempt #{log.attemptNumber}
                            </span>
                          )}
                          <span className="text-[11px] font-semibold text-slate-800">
                            by {log.actorName} ({log.actorRole})
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600">{log.details}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[11px] font-semibold text-slate-700">
                          {new Date(log.createdAt).toLocaleString()}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {log.integrityHash.slice(0, 12)}…
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Full Question-by-Question Submission Breakdown */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Submitted Answers & Rubric Breakdown ({examResult.answers.length} Questions)
              </h4>
              <span className="text-xs text-slate-500">
                Full answers recorded from applicant
              </span>
            </div>

            <div className="space-y-3">
              {examResult.answers.map((ans, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          Question {idx + 1}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-500">
                          {ans.category}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 uppercase">
                          ({ans.type.replace('_', ' ')})
                        </span>
                      </div>
                      <h5 className="mt-1 text-xs font-bold text-slate-900">
                        {ans.question}
                      </h5>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-mono font-bold ${
                        ans.pointsAwarded === ans.maxPoints
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : ans.pointsAwarded > 0
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-rose-50 text-rose-800 border border-rose-200'
                      }`}>
                        {ans.pointsAwarded} / {ans.maxPoints} pts
                      </span>
                    </div>
                  </div>

                  {ans.type === 'multiple_choice' ? (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500">Candidate Selected:</span>
                        <span className={`font-semibold ${ans.isCorrect ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {ans.selectedOptionText || 'No answer selected'}
                        </span>
                        {ans.isCorrect ? (
                          <span className="rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[10px] font-bold">
                            ✓ Correct
                          </span>
                        ) : (
                          <span className="rounded bg-rose-100 text-rose-800 px-1.5 py-0.2 text-[10px] font-bold">
                            ✗ Incorrect
                          </span>
                        )}
                      </div>
                      {!ans.isCorrect && ans.correctOptionText && (
                        <div className="text-slate-500 text-[11px]">
                          Correct Answer: <strong className="text-slate-800">{ans.correctOptionText}</strong>
                        </div>
                      )}
                      {ans.evaluatorFeedback && (
                        <div className="text-[11px] text-slate-500 italic mt-1 bg-slate-50 p-2 rounded-lg">
                          Feedback: {ans.evaluatorFeedback}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      <div className="text-slate-500 font-medium">Candidate Written Response:</div>
                      <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-200 text-slate-800 whitespace-pre-wrap leading-relaxed font-sans text-xs">
                        {ans.writtenAnswer || '(Candidate left this section blank)'}
                      </div>
                      {canGradeExam && gradeDrafts[ans.questionId] ? (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-emerald-950">
                              Evaluator Manual Grading
                            </span>
                            <div className="flex items-center gap-1.5">
                              <label className="text-[11px] font-semibold text-slate-700">Score:</label>
                              <input
                                type="number"
                                min={0}
                                max={ans.maxPoints}
                                step="0.5"
                                value={gradeDrafts[ans.questionId].pointsAwarded}
                                onChange={(e) => {
                                  const raw = Number(e.target.value);
                                  const clamped = Number.isFinite(raw) ? Math.min(ans.maxPoints, Math.max(0, raw)) : 0;
                                  setGradeDrafts((prev) => ({
                                    ...prev,
                                    [ans.questionId]: {
                                      ...prev[ans.questionId],
                                      pointsAwarded: clamped,
                                    },
                                  }));
                                }}
                                className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono font-bold text-slate-900 text-xs focus:border-blue-500 focus:outline-none"
                              />
                              <span className="text-[11px] font-mono text-slate-600">/ {ans.maxPoints} pts</span>
                            </div>
                          </div>
                          <textarea
                            rows={2}
                            value={gradeDrafts[ans.questionId].evaluatorFeedback}
                            onChange={(e) =>
                              setGradeDrafts((prev) => ({
                                ...prev,
                                [ans.questionId]: {
                                  ...prev[ans.questionId],
                                  evaluatorFeedback: e.target.value,
                                },
                              }))
                            }
                            placeholder="Add optional evaluator feedback for this written response..."
                            className="w-full rounded-lg border border-slate-300 bg-white p-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                      ) : (
                        ans.evaluatorFeedback && (
                          <div className="text-[11px] italic bg-emerald-50/60 text-emerald-900 p-2 rounded-lg border border-emerald-200">
                            Evaluator note: {ans.evaluatorFeedback}
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-6 py-3.5 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            Audit ID: {examResult.id}
          </span>
          <div className="flex items-center gap-2">
            {canGradeExam && Object.keys(gradeDrafts).length > 0 && (
              <button
                onClick={handleSaveGrades}
                disabled={savingGrades}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700 transition inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {savingGrades && (
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                )}
                <span>Save Written Grades</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800 transition"
            >
              Close Review
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
