import React from 'react';
import { ArrowRight } from 'lucide-react';

interface CompanyHomePageProps {
  onExploreVacancies?: () => void;
}

export const CompanyHomePage: React.FC<CompanyHomePageProps> = ({ onExploreVacancies }) => {
  return (
    <div className="mx-auto max-w-5xl space-y-20 py-8 sm:py-14">
      {/* Editorial Hero */}
      <section className="max-w-3xl space-y-6">
        <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-slate-900 leading-[1.1] text-balance">
          Structured recruitment built on transparency and merit.
        </h1>
        <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
          Vacancy connects qualified professionals with leading organizations through verified applications, standardized online written examinations, and clear hiring workflows.
        </p>

        {onExploreVacancies && (
          <div className="pt-2">
            <button
              onClick={onExploreVacancies}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-900 transition"
            >
              <span>Browse Open Positions</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>

      {/* Mission & Vision — Clean Hairline Columns */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-10 border-t border-slate-200 pt-12">
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-emerald-800">Our Mission</h2>
          <p className="text-base text-slate-700 leading-relaxed">
            To modernize hiring through objective evaluation, verified credential review, and fair access to career opportunities for every candidate.
          </p>
        </div>

        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-emerald-800">Our Vision</h2>
          <p className="text-base text-slate-700 leading-relaxed">
            To serve as a trusted recruitment standard that helps organizations identify high-caliber talent while giving applicants a straightforward, respectful process.
          </p>
        </div>
      </section>

      {/* Core Principles — Numbered Editorial Columns */}
      <section className="border-t border-slate-200 pt-12 space-y-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            How We Work
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Every vacancy follows the same clear, auditable recruitment standard.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          <div className="space-y-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
              01
            </span>
            <h3 className="text-base font-bold text-slate-900">
              Verified Applications
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Candidate submissions and supporting credentials are reviewed systematically to ensure accuracy and role alignment.
            </p>
          </div>

          <div className="space-y-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
              02
            </span>
            <h3 className="text-base font-bold text-slate-900">
              Standardized Written Exams
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Shortlisted candidates complete timed online assessments under consistent evaluation criteria with controlled result visibility.
            </p>
          </div>

          <div className="space-y-2.5">
            <span className="font-mono text-xs font-semibold text-emerald-800 tabular-nums">
              03
            </span>
            <h3 className="text-base font-bold text-slate-900">
              Direct Hiring Pipeline
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Hiring teams review qualified applicants efficiently across departments with clear milestones from application to selection.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

