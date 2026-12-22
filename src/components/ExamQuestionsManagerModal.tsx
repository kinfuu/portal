import React, { useState, useEffect, useRef } from 'react';
import { Vacancy, ExamQuestion } from '../types';
import { api } from '../api';
import { getExamQuestionsForVacancy } from '../utils/examQuestions';
import {
  Upload,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle,
  FileText,
  Download,
  Sparkles,
  Edit3,
  Save,
  Clock,
  Award,
  AlertCircle,
  PlayCircle,
} from 'lucide-react';
import { OnlineExamModal } from './OnlineExamModal';

interface ExamQuestionsManagerModalProps {
  vacancy: Vacancy;
  onClose: () => void;
  onSaved: (savedCount?: number) => void;
}

const CATEGORIES: ExamQuestion['category'][] = [
  'Technical Knowledge',
  'Problem Solving & Logic',
  'Professional Ethics & Judgment',
  'Written Essay / Scenario',
];

const parseCsvLine = (line: string): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

const parseUploadedFileContent = (text: string, filename: string): ExamQuestion[] => {
  const lower = filename.toLowerCase();

  // 1. JSON format
  if (lower.endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{')) {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.questions) ? parsed.questions : [];
    return list
      .filter((item: any) => item && typeof item.question === 'string' && item.question.trim().length > 0)
      .map((item: any, idx: number) => {
        const qType: ExamQuestion['type'] =
          item.type === 'written_short' || item.type === 'written_essay' ? item.type : 'multiple_choice';
        return {
          id: item.id || `upload-json-${Date.now()}-${idx + 1}`,
          question: item.question.trim(),
          category: CATEGORIES.includes(item.category) ? item.category : 'Technical Knowledge',
          type: qType,
          options:
            qType === 'multiple_choice'
              ? Array.isArray(item.options) && item.options.length >= 2
                ? item.options.map(String)
                : ['Option A', 'Option B', 'Option C', 'Option D']
              : undefined,
          correctOptionIndex:
            qType === 'multiple_choice' ? Math.max(0, Number(item.correctOptionIndex ?? 0)) : undefined,
          points: Math.max(1, Number(item.points) || 20),
          scenarioContext: item.scenarioContext ? String(item.scenarioContext) : undefined,
          explanation: item.explanation ? String(item.explanation) : undefined,
        };
      });
  }

  // 2. CSV format: type,category,points,question,optionA,optionB,optionC,optionD,correctOption,scenarioContext
  if (lower.endsWith('.csv')) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return [];

    const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
    const startIdx = firstCols.includes('question') || firstCols.includes('type') ? 1 : 0;

    const questions: ExamQuestion[] = [];
    for (let i = startIdx; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      if (cols.length < 4) continue;
      const rawType = (cols[0] || '').toLowerCase();
      const qType: ExamQuestion['type'] = rawType.includes('essay')
        ? 'written_essay'
        : rawType.includes('short') || rawType.includes('written')
        ? 'written_short'
        : 'multiple_choice';
      const category = (CATEGORIES.find((c) => c.toLowerCase() === (cols[1] || '').toLowerCase()) ||
        'Technical Knowledge') as ExamQuestion['category'];
      const points = Math.max(1, parseInt(cols[2], 10) || 20);
      const questionText = (cols[3] || '').trim();
      if (!questionText) continue;

      if (qType === 'multiple_choice') {
        const options = [cols[4], cols[5], cols[6], cols[7]].filter((o) => o && o.trim().length > 0);
        const rawAns = (cols[8] || 'A').trim().toUpperCase();
        let correctIdx = 0;
        if (['A', '1'].includes(rawAns)) correctIdx = 0;
        else if (['B', '2'].includes(rawAns)) correctIdx = 1;
        else if (['C', '3'].includes(rawAns)) correctIdx = 2;
        else if (['D', '4'].includes(rawAns)) correctIdx = 3;

        questions.push({
          id: `upload-csv-${Date.now()}-${i}`,
          type: 'multiple_choice',
          category,
          points,
          question: questionText,
          options: options.length >= 2 ? options : ['Option A', 'Option B', 'Option C', 'Option D'],
          correctOptionIndex: Math.min(correctIdx, Math.max(0, options.length - 1)),
          scenarioContext: cols[9] || undefined,
        });
      } else {
        questions.push({
          id: `upload-csv-${Date.now()}-${i}`,
          type: qType,
          category: 'Written Essay / Scenario',
          points,
          question: questionText,
          scenarioContext: cols[9] || cols[4] || undefined,
        });
      }
    }
    return questions;
  }

  // 3. TXT block format
  const blocks = text.split(/\n\s*\n/).filter((b) => b.trim().length > 0);
  const parsedTxt: ExamQuestion[] = [];
  blocks.forEach((block, idx) => {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let question = '';
    const options: string[] = [];
    let correctOptionIndex = 0;
    let qType: ExamQuestion['type'] = 'multiple_choice';
    let points = 20;

    for (const line of lines) {
      if (/^(Q\d*[:.]|Question[:.])/i.test(line)) {
        question = line.replace(/^(Q\d*[:.]|Question[:.])\s*/i, '').trim();
      } else if (/^Type[:.]/i.test(line)) {
        const t = line.replace(/^Type[:.]\s*/i, '').toLowerCase();
        if (t.includes('essay')) qType = 'written_essay';
        else if (t.includes('short') || t.includes('written')) qType = 'written_short';
      } else if (/^Points[:.]/i.test(line)) {
        points = Math.max(1, parseInt(line.replace(/^Points[:.]\s*/i, ''), 10) || 20);
      } else if (/^[A-D][).]\s+/i.test(line)) {
        options.push(line.replace(/^[A-D][).]\s+/i, '').trim());
      } else if (/^Answer[:.]/i.test(line)) {
        const ans = line.replace(/^Answer[:.]\s*/i, '').trim().toUpperCase();
        if (ans.startsWith('B') || ans === '2') correctOptionIndex = 1;
        else if (ans.startsWith('C') || ans === '3') correctOptionIndex = 2;
        else if (ans.startsWith('D') || ans === '4') correctOptionIndex = 3;
        else correctOptionIndex = 0;
      } else if (!question) {
        question = line;
      }
    }

    if (question) {
      if (options.length < 2 && qType === 'multiple_choice') {
        qType = 'written_short';
      }
      parsedTxt.push({
        id: `upload-txt-${Date.now()}-${idx + 1}`,
        question,
        category: qType === 'multiple_choice' ? 'Technical Knowledge' : 'Written Essay / Scenario',
        type: qType,
        options: qType === 'multiple_choice' ? options : undefined,
        correctOptionIndex: qType === 'multiple_choice' ? correctOptionIndex : undefined,
        points,
      });
    }
  });
  return parsedTxt;
};

export const ExamQuestionsManagerModal: React.FC<ExamQuestionsManagerModalProps> = ({
  vacancy,
  onClose,
  onSaved,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [hideScore, setHideScore] = useState<boolean>(Boolean(vacancy.hideExamScore));
  const [durationMinutes, setDurationMinutes] = useState<number>(vacancy.examDurationMinutes || 25);
  const [passingScore, setPassingScore] = useState<number>(vacancy.examPassingScore || 60);
  const [notice, setNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [showPreviewExam, setShowPreviewExam] = useState(false);
  const [extractingFile, setExtractingFile] = useState<string | null>(null);

  // Add / Edit Question Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [qType, setQType] = useState<ExamQuestion['type']>('multiple_choice');
  const [qCategory, setQCategory] = useState<ExamQuestion['category']>('Technical Knowledge');
  const [qText, setQText] = useState('');
  const [qContext, setQContext] = useState('');
  const [qPoints, setQPoints] = useState(20);
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qExplanation, setQExplanation] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const fetchConfig = async () => {
      try {
        setLoading(true);
        const cfg = await api.getVacancyExamConfig(vacancy.id);
        setQuestions(cfg.questions || []);
        setHideScore(Boolean(cfg.hideScore));
        setDurationMinutes(cfg.durationMinutes || 25);
        setPassingScore(cfg.passingScore || 60);
      } catch (err: any) {
        setNotice({ text: err.message || 'Failed to load exam settings', type: 'error' });
      } finally {
        setLoading(false);
      }
    };
    fetchConfig();
  }, [vacancy.id]);

  const resetQuestionForm = () => {
    setShowAddForm(false);
    setEditingIndex(null);
    setQType('multiple_choice');
    setQCategory('Technical Knowledge');
    setQText('');
    setQContext('');
    setQPoints(20);
    setQOptions(['', '', '', '']);
    setQCorrectIdx(0);
    setQExplanation('');
  };

  const handleEditQuestion = (idx: number) => {
    const q = questions[idx];
    setEditingIndex(idx);
    setQType(q.type);
    setQCategory(q.category);
    setQText(q.question);
    setQContext(q.scenarioContext || '');
    setQPoints(q.points);
    setQOptions(
      q.options && q.options.length > 0
        ? [...q.options, '', '', '', ''].slice(0, 4)
        : ['', '', '', '']
    );
    setQCorrectIdx(q.correctOptionIndex ?? 0);
    setQExplanation(q.explanation || '');
    setShowAddForm(true);
  };

  const handleSaveQuestionItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qText.trim()) {
      setNotice({ text: 'Please enter the question prompt.', type: 'error' });
      return;
    }

    const cleanedOptions = qOptions.map((o) => o.trim()).filter(Boolean);
    if (qType === 'multiple_choice' && cleanedOptions.length < 2) {
      setNotice({ text: 'Please provide at least 2 answer options for a multiple-choice question.', type: 'error' });
      return;
    }

    const item: ExamQuestion = {
      id: editingIndex !== null ? questions[editingIndex].id : `q-${Date.now()}`,
      type: qType,
      category: qCategory,
      question: qText.trim(),
      scenarioContext: qContext.trim() || undefined,
      points: Math.max(1, Number(qPoints) || 20),
      options: qType === 'multiple_choice' ? cleanedOptions : undefined,
      correctOptionIndex:
        qType === 'multiple_choice' ? Math.min(qCorrectIdx, cleanedOptions.length - 1) : undefined,
      explanation: qExplanation.trim() || undefined,
    };

    if (editingIndex !== null) {
      setQuestions((prev) => prev.map((q, i) => (i === editingIndex ? item : q)));
    } else {
      setQuestions((prev) => [...prev, item]);
    }

    resetQuestionForm();
    setNotice({ text: 'Question updated in exam draft. Click "Save & Publish Exam" to persist.', type: 'success' });
  };

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        resolve(base64);
      };
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(file);
    });

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    const mime = (file.type || '').toLowerCase();
    const isPdf = mime === 'application/pdf' || lowerName.endsWith('.pdf');
    const isImage =
      mime.startsWith('image/') ||
      /\.(png|jpe?g|webp|gif)$/i.test(lowerName);

    try {
      if (isPdf || isImage) {
        if (file.size > 15 * 1024 * 1024) {
          setNotice({
            text: `File "${file.name}" exceeds the 15 MB limit. Please upload a smaller PDF or image.`,
            type: 'error',
          });
          return;
        }
        setExtractingFile(file.name);
        setNotice(null);
        const base64Data = await readFileAsBase64(file);
        const resolvedMime =
          mime ||
          (isPdf
            ? 'application/pdf'
            : lowerName.endsWith('.png')
            ? 'image/png'
            : lowerName.endsWith('.webp')
            ? 'image/webp'
            : lowerName.endsWith('.gif')
            ? 'image/gif'
            : 'image/jpeg');
        const extracted = await api.extractExamQuestionsFromFile({
          fileName: file.name,
          mimeType: resolvedMime,
          base64Data,
        });
        setQuestions((prev) => [...prev, ...extracted.questions]);
        setNotice({
          text: `Extracted ${extracted.extractedCount} question(s) from "${file.name}". Review the extracted questions and verify correct answers before clicking "Save & Publish Exam".`,
          type: 'success',
        });
        return;
      }

      const text = await file.text();
      const imported = parseUploadedFileContent(text, file.name);
      if (imported.length === 0) {
        setNotice({
          text: 'No valid questions found in file. Use PDF, image (PNG/JPG/WEBP/GIF), CSV, JSON, or TXT format.',
          type: 'error',
        });
      } else {
        setQuestions((prev) => [...prev, ...imported]);
        setNotice({
          text: `Loaded ${imported.length} question(s) from "${file.name}". Review and click "Save & Publish Exam".`,
          type: 'success',
        });
      }
    } catch (err: any) {
      setNotice({
        text: `Failed to import "${file.name}": ${err.message || 'Invalid file content'}`,
        type: 'error',
      });
    } finally {
      setExtractingFile(null);
      e.target.value = '';
    }
  };

  const handleDownloadSampleCsv = () => {
    const csv = [
      'type,category,points,question,optionA,optionB,optionC,optionD,correctOption,scenarioContext',
      'multiple_choice,Technical Knowledge,20,"Which HTTP status code indicates a resource was successfully created?",200 OK,201 Created,204 No Content,400 Bad Request,B,"REST API design"',
      'written_short,Written Essay / Scenario,30,"Describe your approach to validating uploaded candidate documents before database storage.",,,,,, "Document security"',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'exam_questions_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSampleJson = () => {
    const sample = getExamQuestionsForVacancy(vacancy);
    const blob = new Blob([JSON.stringify(sample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(vacancy.jobCode || 'vacancy').toLowerCase()}_exam_template.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleLoadSectorBank = () => {
    const starter = getExamQuestionsForVacancy(vacancy).map((q, idx) => ({
      ...q,
      id: `${vacancy.id}-q${idx + 1}-${Date.now()}`,
    }));
    setQuestions(starter);
    setNotice({
      text: `Loaded ${starter.length} sector questions for ${vacancy.department}. Click "Save & Publish Exam" to make them live.`,
      type: 'success',
    });
  };

  const handleSaveAndPublish = async () => {
    try {
      setSaving(true);
      await api.saveVacancyExam(vacancy.id, {
        questions,
        durationMinutes,
        passingScore,
        hideScore,
      });
      onSaved(questions.length);
      onClose();
    } catch (err: any) {
      setNotice({ text: err.message || 'Failed to save exam settings', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const totalPoints = questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 sm:p-6 backdrop-blur-xs">
      <div className="flex max-h-[93vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-purple-900 px-2 py-0.5 text-[10px] font-mono font-bold text-white">
                {vacancy.jobCode || 'VAC'}
              </span>
              <span className="text-xs font-semibold text-purple-800">{vacancy.department}</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              Manage Written Exam & Result Visibility
            </h2>
            <p className="text-xs text-slate-500">
              Position: <strong className="text-slate-700">{vacancy.title}</strong>
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {notice && (
            <div
              className={`rounded-xl border p-3 text-xs font-semibold flex items-center justify-between ${
                notice.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <span>{notice.text}</span>
              <button onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">✕</button>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-purple-700 border-t-transparent" />
              <span>Loading vacancy exam configuration...</span>
            </div>
          ) : (
            <>
              {/* 1. System Admin Result Visibility & Exam Settings */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Applicant Result Visibility (System Admin Control)
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Decide whether applicants see their exam score after finishing or if the result remains hidden.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setHideScore(false)}
                      className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                        !hideScore
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Result Visible</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHideScore(true)}
                      className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                        hideScore
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>Result Hidden</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-t border-slate-200 pt-3 text-xs">
                  <div>
                    <label className="font-semibold text-slate-700 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-purple-700" />
                      Time Limit (Minutes)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Math.max(5, Number(e.target.value) || 25))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono font-bold text-slate-900 focus:border-purple-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 flex items-center gap-1">
                      <Award className="h-3.5 w-3.5 text-purple-700" />
                      Passing Score (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={passingScore}
                      onChange={(e) => setPassingScore(Math.min(100, Math.max(1, Number(e.target.value) || 60)))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono font-bold text-slate-900 focus:border-purple-600 focus:outline-none"
                    />
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200 p-2.5 flex flex-col justify-center">
                    <span className="text-[11px] text-slate-500">Exam Availability Status</span>
                    <span className={`font-bold text-xs mt-0.5 flex items-center gap-1 ${
                      questions.length > 0 ? 'text-emerald-700' : 'text-amber-700'
                    }`}>
                      {questions.length > 0 ? (
                        <>
                          <CheckCircle className="h-3.5 w-3.5" />
                          Available ({questions.length} Qs · {totalPoints} pts)
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-3.5 w-3.5" />
                          Unavailable (0 Questions Uploaded)
                        </>
                      )}
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Upload Questions Toolbar */}
              <div className="rounded-2xl border border-purple-200 bg-purple-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-purple-950">
                      Upload or Build Written Exam Questions
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      Upload a <strong>.PDF</strong>, image (<strong>.PNG, .JPG, .WEBP, .GIF</strong>), <strong>.CSV</strong>, <strong>.JSON</strong>, or <strong>.TXT</strong> question file, load a starter set, or add questions manually.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.json,.csv,.txt,application/pdf,image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={Boolean(extractingFile)}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1.5 rounded-xl bg-purple-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-purple-950 disabled:opacity-60 shadow-xs transition"
                    >
                      {extractingFile ? (
                        <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>{extractingFile ? 'Extracting Questions...' : 'Upload Question File'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleLoadSectorBank}
                      className="flex items-center gap-1.5 rounded-xl border border-purple-300 bg-white px-3 py-2 text-xs font-bold text-purple-900 hover:bg-purple-50 transition"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-purple-700" />
                      <span>Load Sector Template (5 Qs)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        resetQuestionForm();
                        setShowAddForm(true);
                      }}
                      className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800 transition"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Question</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-purple-200/70 pt-2.5 text-[11px]">
                  <div className="flex items-center gap-3 text-slate-600">
                    <button
                      type="button"
                      onClick={handleDownloadSampleCsv}
                      className="inline-flex items-center gap-1 font-semibold text-purple-800 hover:underline"
                    >
                      <Download className="h-3 w-3" />
                      Download Sample CSV Template
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadSampleJson}
                      className="inline-flex items-center gap-1 font-semibold text-purple-800 hover:underline"
                    >
                      <Download className="h-3 w-3" />
                      Download Sample JSON Template
                    </button>
                  </div>
                  {questions.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuestions([]);
                        setNotice({ text: 'Cleared all questions. Save to mark exam as unavailable for applicants.', type: 'success' });
                      }}
                      className="font-semibold text-rose-600 hover:underline"
                    >
                      Clear All Questions
                    </button>
                  )}
                </div>
              </div>

              {/* 3. Inline Add / Edit Question Form */}
              {showAddForm && (
                <form
                  onSubmit={handleSaveQuestionItem}
                  className="rounded-2xl border border-emerald-300 bg-emerald-50/40 p-4 space-y-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-emerald-950">
                      {editingIndex !== null ? `Edit Question #${editingIndex + 1}` : 'Create New Exam Question'}
                    </h4>
                    <button type="button" onClick={resetQuestionForm} className="text-slate-400 hover:text-slate-700">
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Question Type</label>
                      <select
                        value={qType}
                        onChange={(e) => setQType(e.target.value as ExamQuestion['type'])}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900"
                      >
                        <option value="multiple_choice">Multiple Choice</option>
                        <option value="written_short">Written Short Answer</option>
                        <option value="written_essay">Written Essay</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Category</label>
                      <select
                        value={qCategory}
                        onChange={(e) => setQCategory(e.target.value as ExamQuestion['category'])}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Points</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={qPoints}
                        onChange={(e) => setQPoints(Math.max(1, Number(e.target.value) || 20))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-900 font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Question Prompt *</label>
                    <textarea
                      rows={2}
                      required
                      value={qText}
                      onChange={(e) => setQText(e.target.value)}
                      placeholder="Enter the written exam question..."
                      className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Scenario Context (Optional)</label>
                    <input
                      type="text"
                      value={qContext}
                      onChange={(e) => setQContext(e.target.value)}
                      placeholder="Optional background context..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-slate-900"
                    />
                  </div>

                  {qType === 'multiple_choice' && (
                    <div className="space-y-2 border-t border-emerald-200 pt-2">
                      <label className="font-semibold text-slate-700 block">
                        Answer Options (Select radio button for the correct answer)
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {qOptions.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                            <input
                              type="radio"
                              name="correctOptionSelect"
                              checked={qCorrectIdx === oIdx}
                              onChange={() => setQCorrectIdx(oIdx)}
                              className="h-4 w-4 text-emerald-700"
                            />
                            <span className="font-mono font-bold text-slate-500 text-[11px]">
                              {String.fromCharCode(65 + oIdx)}.
                            </span>
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const next = [...qOptions];
                                next[oIdx] = e.target.value;
                                setQOptions(next);
                              }}
                              placeholder={`Option ${String.fromCharCode(65 + oIdx)}`}
                              className="flex-1 text-xs text-slate-900 focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={resetQuestionForm}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-700 px-4 py-1.5 font-bold text-white hover:bg-emerald-800"
                    >
                      {editingIndex !== null ? 'Update Question' : 'Add Question to Exam'}
                    </button>
                  </div>
                </form>
              )}

              {/* 4. Current Questions List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Uploaded Questions ({questions.length}) · Total {totalPoints} Points
                  </h4>
                </div>

                {questions.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center space-y-2">
                    <FileText className="mx-auto h-8 w-8 text-slate-400" />
                    <p className="text-xs font-bold text-slate-700">
                      No Written Exam Questions Uploaded Yet
                    </p>
                    <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                      When an applicant clicks "Take Written Exam" on this vacancy, it will inform them that questions are not available yet until you upload questions above and click "Save & Publish Exam".
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {questions.map((q, idx) => (
                      <div
                        key={q.id || idx}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-purple-100 px-2 py-0.5 font-mono text-[10px] font-bold text-purple-900">
                              Q{idx + 1}
                            </span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              {q.type === 'multiple_choice'
                                ? 'Multiple Choice'
                                : q.type === 'written_essay'
                                ? 'Written Essay'
                                : 'Written Short Answer'}
                            </span>
                            <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 border border-emerald-200">
                              {q.category}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-slate-500">
                              {q.points} pts
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-900">{q.question}</p>
                          {q.type === 'multiple_choice' && q.options && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 text-[11px] text-slate-600">
                              {q.options.map((opt, oIdx) => (
                                <div
                                  key={oIdx}
                                  className={`rounded px-2 py-0.5 border ${
                                    q.correctOptionIndex === oIdx
                                      ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900'
                                      : 'border-slate-100 bg-slate-50'
                                  }`}
                                >
                                  {String.fromCharCode(65 + oIdx)}. {opt}{' '}
                                  {q.correctOptionIndex === oIdx && '✓'}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditQuestion(idx)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-purple-50 hover:text-purple-700 transition"
                            title="Edit Question"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                            title="Remove Question"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-4">
          <div className="text-xs text-slate-500">
            Visibility:{' '}
            <strong className={hideScore ? 'text-amber-700' : 'text-emerald-700'}>
              {hideScore ? 'Result Hidden from Applicant' : 'Result Visible to Applicant'}
            </strong>
          </div>
          <div className="flex items-center gap-2">
            {questions.length > 0 && (
              <button
                type="button"
                onClick={() => setShowPreviewExam(true)}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 transition"
              >
                <PlayCircle className="h-3.5 w-3.5" />
                <span>Start Exam</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving || loading}
              onClick={handleSaveAndPublish}
              className="flex items-center gap-1.5 rounded-xl bg-purple-900 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-purple-950 disabled:opacity-50 transition"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save & Publish Exam'}</span>
            </button>
          </div>
        </div>
      </div>

      {showPreviewExam && (
        <OnlineExamModal
          application={{
            id: `preview-${vacancy.id}`,
            vacancyId: vacancy.id,
            applicantId: 'admin-preview',
            applicantName: 'Exam Preview',
            applicantEmail: '',
            applicantPhone: '',
            status: 'Submitted',
            verificationStatus: 'Pending',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            vacancyTitle: vacancy.title,
          }}
          vacancy={vacancy}
          previewMode
          previewQuestions={questions}
          previewDurationMinutes={durationMinutes}
          previewPassingScore={passingScore}
          previewHideScore={hideScore}
          onClose={() => setShowPreviewExam(false)}
        />
      )}
    </div>
  );
};
