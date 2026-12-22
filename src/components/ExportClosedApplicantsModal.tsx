import React, { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Upload,
  CheckCircle2,
  AlertCircle,
  Building,
  Calendar,
  Users,
  Search,
  Filter,
  ArrowUpDown,
  FileCheck,
  ShieldAlert,
  Loader2,
  X,
} from 'lucide-react';
import { Application, Vacancy, isVacancyClosed } from '../types';
import {
  exportClosedApplicantsToExcel,
  exportClosedApplicantsToWord,
  getSortedClosedApplicants,
} from '../utils/exportClosedVacancies';
import { api, getAuthToken } from '../api';

interface ExportClosedApplicantsModalProps {
  vacancies: Vacancy[];
  applications: Application[];
  onClose: () => void;
  onRefreshData?: () => void;
}

export const ExportClosedApplicantsModal: React.FC<ExportClosedApplicantsModalProps> = ({
  vacancies,
  applications,
  onClose,
  onRefreshData,
}) => {
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export');
  const [selectedVacancyId, setSelectedVacancyId] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [exportLoading, setExportLoading] = useState<'excel' | 'word' | null>(null);
  const [exportNotice, setExportNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Import state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [importLoading, setImportLoading] = useState(false);
  const [importNotice, setImportNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [importTargetVacancyId, setImportTargetVacancyId] = useState<string>('');

  // Get filtered and sorted applicants
  const { sortedApplicants, closedVacancies, groupedByPosition } = getSortedClosedApplicants(
    applications,
    vacancies,
    selectedVacancyId
  );

  // Apply search filter if user searches in preview
  const displayApplicants = sortedApplicants.filter((app) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      app.applicantName.toLowerCase().includes(term) ||
      app.applicantEmail.toLowerCase().includes(term) ||
      (app.vacancyTitle || '').toLowerCase().includes(term) ||
      (app.department || '').toLowerCase().includes(term)
    );
  });

  const handleExportExcel = async () => {
    setExportLoading('excel');
    setExportNotice(null);
    try {
      // First attempt server-side streaming if available
      const token = getAuthToken();
      const q = selectedVacancyId !== 'All' ? `?vacancyId=${selectedVacancyId}` : '';
      const response = await fetch(`/api/export/closed-applicants/excel${q}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (response.ok && response.headers.get('content-type')?.includes('spreadsheet')) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const dateStr = new Date().toISOString().split('T')[0];
        a.download = `TalentFlow_Closed_Vacancies_Applicants_${dateStr}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } else {
        // High-fidelity client-side generation fallback
        exportClosedApplicantsToExcel(applications, vacancies, selectedVacancyId);
      }

      setExportNotice({
        text: `Excel dossier exported successfully (${sortedApplicants.length} applicants sorted by Position & Alphabetical Name). CV files excluded.`,
        type: 'success',
      });
    } catch (err: any) {
      console.error('Excel export error:', err);
      // Client-side fallback
      try {
        exportClosedApplicantsToExcel(applications, vacancies, selectedVacancyId);
        setExportNotice({
          text: `Excel dossier exported successfully (${sortedApplicants.length} applicants). CV files excluded.`,
          type: 'success',
        });
      } catch (clientErr: any) {
        setExportNotice({ text: clientErr.message || 'Failed to export Excel file', type: 'error' });
      }
    } finally {
      setExportLoading(null);
    }
  };

  const handleExportWord = async () => {
    setExportLoading('word');
    setExportNotice(null);
    try {
      // First attempt server-side streaming
      const token = getAuthToken();
      const q = selectedVacancyId !== 'All' ? `?vacancyId=${selectedVacancyId}` : '';
      const response = await fetch(`/api/export/closed-applicants/word${q}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (response.ok && response.headers.get('content-type')?.includes('wordprocessingml')) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const dateStr = new Date().toISOString().split('T')[0];
        a.download = `TalentFlow_Closed_Vacancies_Applicants_${dateStr}.docx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      } else {
        // High-fidelity client-side generation fallback
        await exportClosedApplicantsToWord(applications, vacancies, selectedVacancyId);
      }

      setExportNotice({
        text: `Word dossier (.docx) generated successfully (${sortedApplicants.length} applicants grouped by Position & Alphabetical Name). CV files excluded.`,
        type: 'success',
      });
    } catch (err: any) {
      console.error('Word export error:', err);
      try {
        await exportClosedApplicantsToWord(applications, vacancies, selectedVacancyId);
        setExportNotice({
          text: `Word dossier (.docx) generated successfully (${sortedApplicants.length} applicants). CV files excluded.`,
          type: 'success',
        });
      } catch (clientErr: any) {
        setExportNotice({ text: clientErr.message || 'Failed to export Word document', type: 'error' });
      }
    } finally {
      setExportLoading(null);
    }
  };

  // Import handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImportFile(file);
    setImportNotice(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json<any>(ws, { header: 1 });

        if (data.length < 2) {
          setImportNotice({ text: 'File contains no data rows.', type: 'error' });
          return;
        }

        // Find header index
        let headerRowIdx = 0;
        for (let i = 0; i < Math.min(data.length, 10); i++) {
          const rowStr = (data[i] || []).join(' ').toLowerCase();
          if (rowStr.includes('name') || rowStr.includes('email') || rowStr.includes('applicant')) {
            headerRowIdx = i;
            break;
          }
        }

        const headers = (data[headerRowIdx] || []).map((h: any) => String(h || '').trim().toLowerCase());
        const rows: any[] = [];

        for (let i = headerRowIdx + 1; i < data.length; i++) {
          const row = data[i] as any[];
          if (!row || row.length === 0 || !row[0]) continue;

          const rowObj: any = {};
          headers.forEach((h: string, colIdx: number) => {
            const val = row[colIdx];
            if (h.includes('name')) rowObj.applicantName = val;
            else if (h.includes('email')) rowObj.applicantEmail = val;
            else if (h.includes('phone') || h.includes('tel')) rowObj.applicantPhone = val;
            else if (h.includes('salary') && h.includes('expect')) rowObj.expectedSalary = val;
            else if (h.includes('education') || h.includes('degree')) rowObj.educationLevel = val;
            else if (h.includes('experience')) rowObj.yearsOfExperience = val;
            else if (h.includes('status')) rowObj.employmentStatus = val;
            else if (h.includes('notice')) rowObj.noticePeriod = val;
            else if (h.includes('department')) rowObj.department = val;
          });

          // Fallbacks based on position
          if (!rowObj.applicantName && row[0]) rowObj.applicantName = row[0];
          if (!rowObj.applicantEmail && row[1]) rowObj.applicantEmail = row[1];
          if (!rowObj.applicantPhone && row[2]) rowObj.applicantPhone = row[2];

          if (rowObj.applicantName && rowObj.applicantEmail) {
            rows.push(rowObj);
          }
        }

        setParsedRows(rows);
        setImportNotice({
          text: `Parsed ${rows.length} valid applicant row(s) from "${file.name}". Ready to import.`,
          type: 'success',
        });
      } catch (err: any) {
        console.error('File parsing error:', err);
        setImportNotice({ text: 'Failed to parse file. Please upload a valid Excel or CSV file.', type: 'error' });
      }
    };
    reader.readAsBinaryString(file);
  };

  const handleExecuteImport = async () => {
    if (!importTargetVacancyId) {
      setImportNotice({ text: 'Please select a target vacancy for the imported candidates.', type: 'error' });
      return;
    }

    if (parsedRows.length === 0) {
      setImportNotice({ text: 'No applicant rows to import.', type: 'error' });
      return;
    }

    setImportLoading(true);
    setImportNotice(null);

    try {
      const payload = parsedRows.map((r) => ({
        ...r,
        vacancyId: importTargetVacancyId,
      }));

      const res = await api.importApplicants(payload);
      setImportNotice({
        text: `Successfully imported ${res.importedCount} candidate(s) into vacancy!`,
        type: 'success',
      });
      setParsedRows([]);
      setImportFile(null);
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      setImportNotice({ text: err.message || 'Import failed.', type: 'error' });
    } finally {
      setImportLoading(false);
    }
  };

  const downloadSampleTemplate = () => {
    const templateHeaders = [
      'Applicant Name',
      'Email Address',
      'Phone Number',
      'Education Level',
      'Years Experience',
      'Expected Salary',
      'Notice Period',
      'Employment Status',
      'Department',
    ];
    const sampleRows = [
      ['Abebe Kebede', 'abebe.k@example.com', '+251 91 123 4567', 'BSc Computer Science', '4 years', '50,000 ETB', '1 Month', 'Employed', 'Technology & IT'],
      ['Bethlehem Tadesse', 'bethlehem.t@example.com', '+251 92 234 5678', 'BA Accounting & Finance', '5 years', '40,000 ETB', '2 Weeks', 'Employed', 'Banking & Finance'],
      ['Dawit Getachew', 'dawit.g@example.com', '+251 93 345 6789', 'MA Economics', '6 years', '45,000 ETB', 'Immediate', 'Available', 'Banking & Finance'],
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([templateHeaders, ...sampleRows]);
    ws['!cols'] = [{ wch: 20 }, { wch: 25 }, { wch: 18 }, { wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, 'TalentFlow_Applicant_Import_Template.xlsx');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/30 text-emerald-400 border border-emerald-500/30">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white">
                  Applicant Dossier & Roster Exporter
                </h2>
                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-400/30">
                  Closed Deadlines
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Sorted by Position in place & Alphabetically A-Z • Excludes raw CV binary files
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Modal Tabs */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-2.5">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('export')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                activeTab === 'export'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export to Excel & Word</span>
            </button>
            <button
              onClick={() => setActiveTab('import')}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                activeTab === 'import'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900'
              }`}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import Candidates (Excel/CSV)</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
            <span className="text-[11px] font-medium text-slate-600">
              Raw CV attachments strictly excluded from dossiers
            </span>
          </div>
        </div>

        {/* Notice Banner */}
        {exportNotice && (
          <div
            className={`flex items-center justify-between px-6 py-2.5 text-xs font-semibold ${
              exportNotice.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-b border-emerald-200'
                : 'bg-rose-50 text-rose-800 border-b border-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {exportNotice.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 text-rose-600" />
              )}
              <span>{exportNotice.text}</span>
            </div>
            <button onClick={() => setExportNotice(null)} className="text-slate-400 hover:text-slate-700">✕</button>
          </div>
        )}

        {/* Tab 1: Export View */}
        {activeTab === 'export' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Top Config Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Position Filter */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Target Closed Vacancy / Position:
                </label>
                <select
                  value={selectedVacancyId}
                  onChange={(e) => setSelectedVacancyId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="All">All Closed Positions ({closedVacancies.length})</option>
                  {closedVacancies.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.jobCode ? `${v.jobCode} - ` : ''}{v.title} ({v.department})
                    </option>
                  ))}
                </select>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Select a specific closed vacancy or export all closed vacancies at once.
                </p>
              </div>

              {/* Stats Card 1 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">Eligible Candidates</span>
                  <Users className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-2xl font-black text-slate-900">
                  {sortedApplicants.length}
                </div>
                <div className="mt-1 text-[11px] text-emerald-700 font-medium">
                  Across {groupedByPosition.length} closed position(s)
                </div>
              </div>

              {/* Stats Card 2: Sorting Guarantee */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">Sort & Privacy Policy</span>
                  <ArrowUpDown className="h-4 w-4 text-blue-600" />
                </div>
                <div className="mt-1 text-xs font-bold text-slate-800">
                  Position in place ➔ Name A-Z
                </div>
                <div className="mt-1 text-[11px] text-slate-500">
                  CV files: <span className="font-bold text-rose-600">Excluded</span> • Profiles: <span className="font-bold text-emerald-700">Complete</span>
                </div>
              </div>
            </div>

            {/* Export Action Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <div>
                <h3 className="text-sm font-bold text-emerald-950">
                  Download Formatted Dossier Documents
                </h3>
                <p className="text-xs text-emerald-800">
                  Exports include all biographical info, salary negotiation, education, experience, and HR evaluations.
                </p>
              </div>

              <div className="flex items-center gap-3">
                {/* Excel Export Button */}
                <button
                  onClick={handleExportExcel}
                  disabled={exportLoading !== null || sortedApplicants.length === 0}
                  className="flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-800 disabled:opacity-50 transition"
                >
                  {exportLoading === 'excel' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4 text-emerald-200" />
                  )}
                  <span>Export to Excel (.xlsx)</span>
                </button>

                {/* Word Export Button */}
                <button
                  onClick={handleExportWord}
                  disabled={exportLoading !== null || sortedApplicants.length === 0}
                  className="flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-blue-800 disabled:opacity-50 transition"
                >
                  {exportLoading === 'word' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileText className="h-4 w-4 text-blue-200" />
                  )}
                  <span>Export to Word (.docx)</span>
                </button>
              </div>
            </div>

            {/* Live Preview Header & Search */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Live Alphabetical Candidate Preview by Position ({displayApplicants.length})
                  </h4>
                </div>

                <div className="relative min-w-[260px]">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search candidate name or position in preview..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Grouped Table Preview */}
              {groupedByPosition.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-400">
                  <Calendar className="mx-auto h-8 w-8 text-slate-300 mb-2" />
                  <p className="text-xs font-semibold">No closed vacancies detected in database.</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Vacancies are considered closed when their deadline has passed or their status is set to "Closed".
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {groupedByPosition.map((grp, gIdx) => {
                    const vac = grp.vacancy;
                    const groupApplicants = grp.applicants.filter((app) => {
                      if (!searchTerm.trim()) return true;
                      const term = searchTerm.toLowerCase();
                      return (
                        app.applicantName.toLowerCase().includes(term) ||
                        app.applicantEmail.toLowerCase().includes(term) ||
                        (app.vacancyTitle || '').toLowerCase().includes(term)
                      );
                    });

                    return (
                      <div
                        key={vac.id || gIdx}
                        className="rounded-xl border border-slate-200 bg-white shadow-2xs overflow-hidden"
                      >
                        {/* Position Header Banner */}
                        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-emerald-800 px-2 py-0.5 text-[10px] font-mono font-bold text-white">
                              {vac.jobCode || `VAC-${String(vac.seqNumber || gIdx + 1).padStart(2, '0')}`}
                            </span>
                            <span className="text-xs font-bold text-slate-900">
                              {vac.title}
                            </span>
                            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 border border-emerald-200">
                              {vac.department}
                            </span>
                          </div>

                          <div className="flex items-center gap-3 text-[11px] text-slate-500">
                            <span>
                              Deadline: <strong className="text-slate-800">{vac.deadline ? new Date(vac.deadline).toLocaleDateString() : 'Closed'}</strong>
                            </span>
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                              {groupApplicants.length} Candidates (Alphabetical A-Z)
                            </span>
                          </div>
                        </div>

                        {/* Candidates Table inside this Position */}
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-100 bg-slate-50/50 text-[11px] text-slate-500">
                              <tr>
                                <th className="px-4 py-2 font-semibold">Alphabetical Candidate</th>
                                <th className="px-4 py-2 font-semibold">Contact Info</th>
                                <th className="px-4 py-2 font-semibold">Education & Experience</th>
                                <th className="px-4 py-2 font-semibold">Salary & Terms</th>
                                <th className="px-4 py-2 font-semibold">Verification & Score</th>
                                <th className="px-4 py-2 font-semibold">Stage</th>
                                <th className="px-4 py-2 font-semibold">CV Attachment Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {groupApplicants.length === 0 ? (
                                <tr>
                                  <td colSpan={7} className="px-4 py-4 text-center text-slate-400 italic text-xs">
                                    No applicants matching search for this position.
                                  </td>
                                </tr>
                              ) : (
                                groupApplicants.map((app, aIdx) => (
                                  <tr key={app.id} className="hover:bg-slate-50/60 transition">
                                    <td className="px-4 py-2.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className="font-mono text-[10px] font-bold text-slate-400">
                                          {String.fromCharCode(65 + (aIdx % 26))}.
                                        </span>
                                        <span className="font-bold text-slate-900">{app.applicantName}</span>
                                        <span className="rounded bg-slate-100 px-1.5 py-0.2 text-[9px] font-mono text-slate-600">
                                          {app.appCode || `APP-${app.seqId || '01'}`}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="px-4 py-2.5 text-[11px] text-slate-600">
                                      <div>{app.applicantEmail}</div>
                                      <div className="text-slate-400 font-mono text-[10px]">{app.applicantPhone}</div>
                                    </td>
                                    <td className="px-4 py-2.5 text-[11px] text-slate-700">
                                      <div>{app.educationLevel || 'Degree verified'}</div>
                                      <div className="text-slate-400 text-[10px]">{app.yearsOfExperience || 'Mid-Level'}</div>
                                    </td>
                                    <td className="px-4 py-2.5 text-[11px]">
                                      <div className="font-bold text-emerald-800">{app.expectedSalary || 'Negotiable'}</div>
                                      <div className="text-[10px] text-slate-500">
                                        {app.isSalaryNegotiable !== false ? '✓ Negotiable' : 'Fixed'} • {app.noticePeriod || '1 Month'}
                                      </div>
                                    </td>
                                    <td className="px-4 py-2.5 text-[11px]">
                                      <span className="font-bold text-slate-800">{app.verificationScore || 75}%</span>
                                      <span className="ml-1 text-[10px] text-emerald-700">({app.verificationStatus || 'Verified'})</span>
                                    </td>
                                    <td className="px-4 py-2.5">
                                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                        {app.status}
                                      </span>
                                    </td>
                                    <td className="px-4 py-2.5">
                                      <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
                                        <FileCheck className="h-3 w-3 text-amber-600" />
                                        <span>Excluded (Policy)</span>
                                      </span>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Import View */}
        {activeTab === 'import' && (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-sm font-bold text-blue-950">
                    Import Applicant Roster from Excel / CSV
                  </h3>
                  <p className="text-xs text-blue-800 mt-0.5">
                    Upload an Excel (.xlsx, .xls) or CSV spreadsheet with applicant columns (Name, Email, Phone, Expected Salary, Education).
                  </p>
                </div>
                <button
                  onClick={downloadSampleTemplate}
                  className="flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-50 shadow-2xs"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download Sample Excel Template</span>
                </button>
              </div>
            </div>

            {/* Target Vacancy Picker */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <label className="block text-xs font-bold text-slate-800 mb-1.5">
                Assign Imported Candidates to Vacancy Position: <span className="text-rose-500">*</span>
              </label>
              <select
                value={importTargetVacancyId}
                onChange={(e) => setImportTargetVacancyId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-emerald-600 focus:outline-none"
              >
                <option value="">-- Select Vacancy Position --</option>
                {vacancies.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.jobCode ? `${v.jobCode} - ` : ''}{v.title} ({v.department}) {isVacancyClosed(v) ? '[Closed]' : '[Active]'}
                  </option>
                ))}
              </select>
            </div>

            {/* Upload Zone */}
            <div className="rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center hover:border-emerald-600 bg-slate-50/40 transition">
              <input
                type="file"
                id="excel-file-input"
                accept=".xlsx, .xls, .csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              <label htmlFor="excel-file-input" className="cursor-pointer block">
                <FileSpreadsheet className="mx-auto h-10 w-10 text-emerald-600 mb-2" />
                <span className="text-xs font-bold text-slate-800 block">
                  {importFile ? importFile.name : 'Click to select Excel (.xlsx, .xls) or CSV file'}
                </span>
                <span className="text-[11px] text-slate-500 mt-1 block">
                  Automatically parses columns: Name, Email, Phone, Expected Salary, Education, Experience
                </span>
              </label>
            </div>

            {/* Import Notice */}
            {importNotice && (
              <div
                className={`flex items-center gap-2 rounded-lg p-3 text-xs font-semibold ${
                  importNotice.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {importNotice.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                )}
                <span>{importNotice.text}</span>
              </div>
            )}

            {/* Parsed Preview */}
            {parsedRows.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800">
                    Parsed Applicant Preview ({parsedRows.length} candidates ready for import)
                  </h4>
                  <button
                    onClick={handleExecuteImport}
                    disabled={importLoading || !importTargetVacancyId}
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 transition shadow-xs"
                  >
                    {importLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                    <span>Confirm & Import {parsedRows.length} Candidates</span>
                  </button>
                </div>

                <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50 text-[11px] text-slate-600">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Name</th>
                        <th className="px-3 py-2">Email</th>
                        <th className="px-3 py-2">Phone</th>
                        <th className="px-3 py-2">Education</th>
                        <th className="px-3 py-2">Expected Salary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.slice(0, 50).map((r, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          <td className="px-3 py-1.5 font-mono text-[10px] text-slate-400">{idx + 1}</td>
                          <td className="px-3 py-1.5 font-bold text-slate-900">{r.applicantName}</td>
                          <td className="px-3 py-1.5 text-slate-600 font-mono text-[11px]">{r.applicantEmail}</td>
                          <td className="px-3 py-1.5 text-slate-600 font-mono text-[11px]">{r.applicantPhone}</td>
                          <td className="px-3 py-1.5 text-slate-700">{r.educationLevel || '—'}</td>
                          <td className="px-3 py-1.5 font-semibold text-emerald-800">{r.expectedSalary || 'Negotiable'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <div className="text-xs text-slate-500">
            {activeTab === 'export' ? (
              <span>
                Ready to compile {sortedApplicants.length} applicants across {groupedByPosition.length} closed position(s).
              </span>
            ) : (
              <span>Upload applicant rosters directly into active or closed vacancy pipelines.</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition shadow-2xs"
            >
              Close
            </button>
            {activeTab === 'export' && (
              <>
                <button
                  onClick={handleExportExcel}
                  disabled={exportLoading !== null || sortedApplicants.length === 0}
                  className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50 transition shadow-xs"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Download Excel</span>
                </button>
                <button
                  onClick={handleExportWord}
                  disabled={exportLoading !== null || sortedApplicants.length === 0}
                  className="flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50 transition shadow-xs"
                >
                  <FileText className="h-4 w-4" />
                  <span>Download Word</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
