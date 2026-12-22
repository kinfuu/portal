import React, { useState, useEffect, useCallback } from 'react';
import { Vacancy, ExamAuditLog, ExamAuditLogResponse, ExamAuditEventType } from '../types';
import { api } from '../api';
import {
  ShieldCheck,
  ShieldAlert,
  Search,
  RefreshCw,
  Download,
  Clock,
  Eye,
  EyeOff,
  PlayCircle,
  CheckCircle2,
  AlertTriangle,
  Upload,
  FileJson,
  FileSpreadsheet,
  Lock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface ExamAuditLogPanelProps {
  vacancies: Vacancy[];
}

const EVENT_LABELS: Record<ExamAuditEventType, string> = {
  EXAM_ATTEMPT_STARTED: 'Attempt Started',
  EXAM_ATTEMPT_SUBMITTED: 'Exam Submitted',
  EXAM_ATTEMPT_AUTO_SUBMITTED: 'Auto-Submitted (Timeout)',
  EXAM_VISIBILITY_TOGGLED_APPLICATION: 'Visibility Toggle (Candidate)',
  EXAM_VISIBILITY_TOGGLED_VACANCY: 'Visibility Toggle (Vacancy)',
  EXAM_QUESTIONS_PUBLISHED: 'Questions Published',
  EXAM_GRADED: 'Exam Graded',
};

export const ExamAuditLogPanel: React.FC<ExamAuditLogPanelProps> = ({ vacancies }) => {
  const [auditData, setAuditData] = useState<ExamAuditLogResponse>({
    logs: [],
    chainValid: true,
    totalCount: 0,
    brokenSequenceNumbers: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [vacancyFilter, setVacancyFilter] = useState<string>('All');
  const [eventFilter, setEventFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getExamAuditLogs({
        vacancyId: vacancyFilter !== 'All' ? vacancyFilter : undefined,
        eventType: eventFilter !== 'All' ? eventFilter : undefined,
        search: searchQuery.trim() || undefined,
      });
      setAuditData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load exam compliance audit trail.');
    } finally {
      setLoading(false);
    }
  }, [vacancyFilter, eventFilter, searchQuery]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const formatTimestamp = (iso: string) => {
    try {
      const d = new Date(iso);
      return {
        local: d.toLocaleString('en-US', {
          year: 'numeric',
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        iso: d.toISOString(),
      };
    } catch {
      return { local: iso, iso };
    }
  };

  const renderEventBadge = (eventType: ExamAuditEventType) => {
    switch (eventType) {
      case 'EXAM_ATTEMPT_STARTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-800 border border-blue-200">
            <PlayCircle className="h-3 w-3" />
            {EVENT_LABELS[eventType]}
          </span>
        );
      case 'EXAM_ATTEMPT_SUBMITTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="h-3 w-3" />
            {EVENT_LABELS[eventType]}
          </span>
        );
      case 'EXAM_ATTEMPT_AUTO_SUBMITTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
            <Clock className="h-3 w-3" />
            {EVENT_LABELS[eventType]}
          </span>
        );
      case 'EXAM_VISIBILITY_TOGGLED_APPLICATION':
      case 'EXAM_VISIBILITY_TOGGLED_VACANCY':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-purple-50 px-2 py-0.5 text-[10px] font-bold text-purple-900 border border-purple-200">
            <Eye className="h-3 w-3" />
            {EVENT_LABELS[eventType]}
          </span>
        );
      case 'EXAM_QUESTIONS_PUBLISHED':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-800 border border-slate-300">
            <Upload className="h-3 w-3" />
            {EVENT_LABELS[eventType]}
          </span>
        );
      case 'EXAM_GRADED':
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-900 border border-teal-200">
            <CheckCircle2 className="h-3 w-3" />
            {EVENT_LABELS[eventType]}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
            {eventType}
          </span>
        );
    }
  };

  const renderVisibilityChange = (log: ExamAuditLog) => {
    const hasPrev = log.previousHideScore !== null && log.previousHideScore !== undefined;
    const hasNew = log.newHideScore !== null && log.newHideScore !== undefined;
    if (!hasPrev && !hasNew) {
      return <span className="text-slate-400">—</span>;
    }

    const formatVis = (hidden: boolean | null | undefined) =>
      hidden ? (
        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
          <EyeOff className="h-2.5 w-2.5" />
          Hidden
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
          <Eye className="h-2.5 w-2.5" />
          Visible
        </span>
      );

    if (hasPrev && hasNew && log.previousHideScore !== log.newHideScore) {
      return (
        <div className="flex items-center gap-1 flex-wrap">
          {formatVis(log.previousHideScore)}
          <span className="text-slate-400 font-bold">→</span>
          {formatVis(log.newHideScore)}
        </div>
      );
    }

    return formatVis(hasNew ? log.newHideScore : log.previousHideScore);
  };

  const handleExportCsv = () => {
    const headers = [
      'SeqNumber',
      'TimestampISO',
      'EventType',
      'ActorName',
      'ActorRole',
      'VacancyCode',
      'VacancyTitle',
      'ApplicationCode',
      'ApplicantName',
      'AttemptNumber',
      'ExamScore',
      'ExamMaxScore',
      'ExamPercentage',
      'ExamPassed',
      'PreviousVisibility',
      'NewVisibility',
      'IPAddress',
      'Details',
      'PreviousHash',
      'IntegrityHash',
    ];

    const escapeCell = (val: unknown) => {
      const s = val === null || val === undefined ? '' : String(val);
      return `"${s.replace(/"/g, '""')}"`;
    };

    const rows = auditData.logs.map((log) =>
      [
        log.seqNumber,
        log.createdAt,
        log.eventType,
        log.actorName,
        log.actorRole,
        log.vacancyCode || '',
        log.vacancyTitle || '',
        log.appCode || '',
        log.applicantName || '',
        log.attemptNumber ?? '',
        log.examScore ?? '',
        log.examMaxScore ?? '',
        log.examPercentage ?? '',
        log.examPassed ?? '',
        log.previousHideScore === null || log.previousHideScore === undefined
          ? ''
          : log.previousHideScore
          ? 'Hidden'
          : 'Visible',
        log.newHideScore === null || log.newHideScore === undefined
          ? ''
          : log.newHideScore
          ? 'Hidden'
          : 'Visible',
        log.ipAddress || '',
        log.details || '',
        log.previousHash,
        log.integrityHash,
      ]
        .map(escapeCell)
        .join(',')
    );

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `written_exam_compliance_audit_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      chainIntegrityVerified: auditData.chainValid,
      brokenSequenceNumbers: auditData.brokenSequenceNumbers,
      totalAuditRecords: auditData.totalCount,
      filteredRecordCount: auditData.logs.length,
      logs: auditData.logs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `written_exam_compliance_audit_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const attemptCount = auditData.logs.filter(
    (l) =>
      l.eventType === 'EXAM_ATTEMPT_STARTED' ||
      l.eventType === 'EXAM_ATTEMPT_SUBMITTED' ||
      l.eventType === 'EXAM_ATTEMPT_AUTO_SUBMITTED'
  ).length;

  const visibilityToggleCount = auditData.logs.filter(
    (l) =>
      l.eventType === 'EXAM_VISIBILITY_TOGGLED_APPLICATION' ||
      l.eventType === 'EXAM_VISIBILITY_TOGGLED_VACANCY'
  ).length;

  return (
    <div className="space-y-4">
      {/* Integrity Status & Compliance Header */}
      <div
        className={`flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-2xl border p-4 ${
          auditData.chainValid
            ? 'border-emerald-200 bg-emerald-50/70'
            : 'border-rose-300 bg-rose-50'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`rounded-xl p-2.5 text-white shrink-0 ${
              auditData.chainValid ? 'bg-emerald-700' : 'bg-rose-600'
            }`}
          >
            {auditData.chainValid ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <ShieldAlert className="h-5 w-5" />
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-slate-900">
                {auditData.chainValid
                  ? 'SHA-256 Tamper-Evident Audit Chain Verified'
                  : 'Integrity Warning: Hash Chain Mismatch Detected'}
              </h4>
              <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[10px] font-mono font-bold text-slate-700 border border-slate-200">
                <Lock className="h-3 w-3 text-slate-500" />
                Append-Only Ledger ({auditData.totalCount} total records)
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              {auditData.chainValid
                ? 'Every written exam attempt start, submission, timeout auto-submit, and System Admin score visibility toggle is cryptographically chained from GENESIS_HASH_TALENTFLOW_2026.'
                : `Sequence number(s) ${auditData.brokenSequenceNumbers.join(', ')} failed SHA-256 verification.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={handleExportCsv}
            disabled={auditData.logs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={handleExportJson}
            disabled={auditData.logs.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition"
          >
            <FileJson className="h-3.5 w-3.5 text-purple-700" />
            <span>Export JSON</span>
          </button>
          <button
            onClick={loadAuditLogs}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Verify Chain</span>
          </button>
        </div>
      </div>

      {/* Quick Compliance Counters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between">
          <div>
            <div className="text-slate-500 font-medium">Logged Exam Attempts & Submissions</div>
            <div className="text-xl font-black text-slate-900 mt-0.5">{attemptCount}</div>
          </div>
          <PlayCircle className="h-6 w-6 text-blue-600 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between">
          <div>
            <div className="text-slate-500 font-medium">Admin Visibility Toggles</div>
            <div className="text-xl font-black text-purple-900 mt-0.5">{visibilityToggleCount}</div>
          </div>
          <EyeOff className="h-6 w-6 text-purple-700 opacity-80" />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between">
          <div>
            <div className="text-slate-500 font-medium">Matching Compliance Events</div>
            <div className="text-xl font-black text-emerald-800 mt-0.5">{auditData.logs.length}</div>
          </div>
          <Download className="h-6 w-6 text-emerald-700 opacity-80" />
        </div>
      </div>

      {/* Filters Bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center gap-3 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search candidate, actor, vacancy, or SHA-256 hash..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-slate-900 focus:border-purple-600 focus:outline-none"
          />
        </div>

        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 focus:border-purple-600 focus:outline-none"
        >
          <option value="All">All Compliance Events</option>
          <option value="EXAM_ATTEMPT_STARTED">Exam Attempt Started</option>
          <option value="EXAM_ATTEMPT_SUBMITTED">Exam Attempt Submitted</option>
          <option value="EXAM_ATTEMPT_AUTO_SUBMITTED">Auto-Submitted (Timeout)</option>
          <option value="EXAM_VISIBILITY_TOGGLED_APPLICATION">Visibility Toggled (Candidate)</option>
          <option value="EXAM_VISIBILITY_TOGGLED_VACANCY">Visibility Toggled (Vacancy)</option>
          <option value="EXAM_QUESTIONS_PUBLISHED">Exam Questions Published</option>
        </select>

        <select
          value={vacancyFilter}
          onChange={(e) => setVacancyFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700 focus:border-purple-600 focus:outline-none max-w-[240px]"
        >
          <option value="All">All Vacancies</option>
          {vacancies.map((v) => (
            <option key={v.id} value={v.id}>
              {v.jobCode ? `${v.jobCode} - ` : ''}{v.title}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Immutable Compliance Ledger Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              <th className="px-4 py-3 font-bold">Seq</th>
              <th className="px-4 py-3 font-bold">Timestamp (UTC / Local)</th>
              <th className="px-4 py-3 font-bold">Event Type</th>
              <th className="px-4 py-3 font-bold">Actor</th>
              <th className="px-4 py-3 font-bold">Vacancy & Candidate</th>
              <th className="px-4 py-3 font-bold">Attempt / Score</th>
              <th className="px-4 py-3 font-bold">Score Visibility Status</th>
              <th className="px-4 py-3 font-bold text-right">Hash Proof</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                  Verifying cryptographic audit chain...
                </td>
              </tr>
            ) : auditData.logs.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                  No written exam audit events recorded yet. Events are automatically logged when exams are published, started, submitted, or visibility is toggled.
                </td>
              </tr>
            ) : (
              auditData.logs.map((log) => {
                const ts = formatTimestamp(log.createdAt);
                const isBroken = auditData.brokenSequenceNumbers.includes(log.seqNumber);
                const isExpanded = expandedSeq === log.seqNumber;

                return (
                  <React.Fragment key={log.id}>
                    <tr
                      className={`transition ${
                        isBroken ? 'bg-rose-50/70' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-bold text-slate-700">
                        #{String(log.seqNumber).padStart(3, '0')}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800">{ts.local}</div>
                        <div className="text-[10px] font-mono text-slate-400">{ts.iso}</div>
                      </td>
                      <td className="px-4 py-3">{renderEventBadge(log.eventType)}</td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{log.actorName}</div>
                        <div className="text-[10px] font-mono text-slate-500">{log.actorRole}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">
                          {log.vacancyCode && (
                            <span className="mr-1 rounded bg-purple-100 px-1 py-0.5 text-[10px] font-mono font-bold text-purple-900">
                              {log.vacancyCode}
                            </span>
                          )}
                          {log.vacancyTitle || '—'}
                        </div>
                        {log.applicantName && (
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Candidate: <strong className="text-slate-700">{log.applicantName}</strong>
                            {log.appCode ? ` (${log.appCode})` : ''}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {log.attemptNumber ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono font-bold text-slate-800 border border-slate-200">
                            Attempt #{log.attemptNumber}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                        {log.examScore !== null && log.examScore !== undefined && (
                          <div className="mt-1 font-mono text-[11px] font-bold text-emerald-800">
                            {log.examScore}/{log.examMaxScore ?? 100} ({log.examPercentage ?? 0}%)
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">{renderVisibilityChange(log)}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setExpandedSeq(isExpanded ? null : log.seqNumber)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-mono font-bold text-slate-700 hover:bg-slate-100 transition"
                          title="Inspect cryptographic hash proof & details"
                        >
                          <span>{log.integrityHash.slice(0, 10)}…</span>
                          {isExpanded ? (
                            <ChevronUp className="h-3 w-3" />
                          ) : (
                            <ChevronDown className="h-3 w-3" />
                          )}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/90">
                        <td colSpan={8} className="px-5 py-3.5 text-[11px] text-slate-700 border-t border-slate-100">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <span className="font-bold text-slate-900">Event Details:</span>
                              <p className="mt-0.5 text-slate-600">{log.details || 'No additional notes.'}</p>
                              <div className="mt-2 text-slate-500">
                                <span className="font-semibold text-slate-700">Client IP Address:</span>{' '}
                                <span className="font-mono">{log.ipAddress || 'unknown'}</span>
                              </div>
                            </div>
                            <div className="space-y-1.5 font-mono text-[10px] bg-white p-3 rounded-xl border border-slate-200">
                              <div className="break-all">
                                <span className="font-bold text-slate-500">PREVIOUS HASH: </span>
                                <span className="text-slate-700">{log.previousHash}</span>
                              </div>
                              <div className="break-all">
                                <span className="font-bold text-emerald-700">SHA-256 PROOF: </span>
                                <span className="text-emerald-900">{log.integrityHash}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
