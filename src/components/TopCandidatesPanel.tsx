import React from 'react';
import { Application } from '../types';
import { Users } from 'lucide-react';

interface TopCandidatesPanelProps {
  applications: Application[];
  title?: string;
  subtitle?: string;
  onSelectCandidate: (app: Application) => void;
  onInspectExam?: (app: Application) => void;
}

const AVATAR_TONES = [
  'bg-blue-600 text-white',
  'bg-indigo-600 text-white',
  'bg-sky-600 text-white',
  'bg-slate-800 text-white',
];

function getInitials(name?: string) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
}

function getCandidatePriority(app: Application): {
  label: string;
  score: number;
  tone: string;
} {
  const examScore = app.examStatus === 'Completed' ? (app.examPercentage ?? app.examScore ?? 0) : null;
  const ratingScore = app.recruiterRating ? app.recruiterRating * 20 : 0;
  const score = examScore !== null ? examScore : ratingScore || 0;

  if (score >= 80) {
    return {
      label: 'Very High',
      score,
      tone: 'bg-rose-50 text-rose-700',
    };
  }
  if (score >= 60) {
    return {
      label: 'Strong',
      score,
      tone: 'bg-amber-50 text-amber-700',
    };
  }
  return {
    label: app.examStatus === 'Completed' ? 'Reviewed' : 'In Pipeline',
    score,
    tone: 'bg-blue-50 text-blue-700',
  };
}

export const TopCandidatesPanel: React.FC<TopCandidatesPanelProps> = ({
  applications,
  title = 'Top Candidates',
  subtitle = 'Highest-ranked applicants',
  onSelectCandidate,
  onInspectExam,
}) => {
  const ranked = [...applications]
    .sort((a, b) => {
      const aExam = a.examStatus === 'Completed' ? (a.examPercentage ?? a.examScore ?? 0) : -1;
      const bExam = b.examStatus === 'Completed' ? (b.examPercentage ?? b.examScore ?? 0) : -1;
      if (bExam !== aExam) return bExam - aExam;
      const aRate = a.recruiterRating || 0;
      const bRate = b.recruiterRating || 0;
      if (bRate !== aRate) return bRate - aRate;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .slice(0, 4);

  return (
    <aside className="surface-card rounded-2xl p-5 flex flex-col gap-4">
      <div>
        <h2 className="text-[17px] font-bold tracking-tight text-slate-900">
          {title}
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>

      <div className="text-xs font-semibold text-slate-700 pt-1">
        Priority Matches
      </div>

      {ranked.length === 0 ? (
        <div className="rounded-2xl bg-[#F8FAFD] px-4 py-8 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Users className="h-5 w-5" />
          </div>
          <p className="mt-3 text-xs font-semibold text-slate-700">
            No candidates yet
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Applicants with exam scores and ratings will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {ranked.map((app, index) => {
            const meta = getCandidatePriority(app);
            const hasExam = app.examStatus === 'Completed';
            const examPct = app.examPercentage ?? app.examScore ?? 0;

            return (
              <div
                key={app.id}
                className="rounded-2xl bg-[#F6F8FC] border border-slate-100 p-4 space-y-3 transition hover:border-blue-100 hover:bg-[#F1F5FE]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        AVATAR_TONES[index % AVATAR_TONES.length]
                      }`}
                    >
                      {getInitials(app.applicantName)}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-bold text-slate-900">
                        {app.applicantName}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {app.vacancyTitle || 'Open Position'}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${meta.tone}`}
                  >
                    {meta.label}
                  </span>
                </div>

                <p className="text-[12px] leading-relaxed text-slate-600">
                  {hasExam ? (
                    <>
                      Scored <strong className="font-semibold text-slate-900 tabular-nums">{examPct}%</strong> on written exam
                      {app.recruiterRating ? ` · ${app.recruiterRating}/5 rating` : ''} · {app.status}
                    </>
                  ) : app.recruiterRating ? (
                    <>
                      Rated <strong className="font-semibold text-slate-900 tabular-nums">{app.recruiterRating}/5</strong> by reviewer · Stage: {app.status}
                    </>
                  ) : (
                    <>
                      Stage: <strong className="font-semibold text-slate-900">{app.status}</strong> · Applied{' '}
                      <span className="tabular-nums">{new Date(app.createdAt).toLocaleDateString()}</span>
                    </>
                  )}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    hasExam && onInspectExam && app.status === 'Submitted'
                      ? onInspectExam(app)
                      : onSelectCandidate(app)
                  }
                  className="w-full rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700 active:bg-blue-800 transition whitespace-nowrap"
                >
                  Review Candidate
                </button>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
