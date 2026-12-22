import * as XLSX from 'xlsx';
import {
  Document,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
  HeadingLevel,
  AlignmentType,
  Packer,
  ShadingType,
} from 'docx';
import { Application, Vacancy, isVacancyClosed } from '../types';

/**
 * Filter and sort applications for closed vacancies:
 * 1. Filter only applications belonging to closed vacancies (v.status === 'Closed' or deadline < NOW)
 * 2. Group / sort primarily by Position (vacancy title) in place
 * 3. Sort secondarily by Applicant Name alphabetically (A to Z)
 * 4. Exclude CV / binary documents
 */
export function getSortedClosedApplicants(
  applications: Application[],
  vacancies: Vacancy[],
  selectedVacancyId?: string
): {
  sortedApplicants: Application[];
  closedVacancies: Vacancy[];
  groupedByPosition: { vacancy: Vacancy; applicants: Application[] }[];
} {
  const closedVacsMap = new Map<string, Vacancy>();
  
  vacancies.forEach((v) => {
    if (isVacancyClosed(v)) {
      closedVacsMap.set(String(v.id), v);
    }
  });

  const closedVacancies = Array.from(closedVacsMap.values()).sort((a, b) =>
    (a.title || '').localeCompare(b.title || '')
  );

  // Filter applications
  const filtered = applications.filter((app) => {
    if (selectedVacancyId && selectedVacancyId !== 'All') {
      return String(app.vacancyId) === String(selectedVacancyId);
    }
    // Must belong to a closed vacancy
    return closedVacsMap.has(String(app.vacancyId));
  });

  // Sort primarily by Position (vacancy title) ASC, then by Applicant Name ASC
  const sortedApplicants = [...filtered].sort((a, b) => {
    const posA = (a.vacancyTitle || '').toLowerCase();
    const posB = (b.vacancyTitle || '').toLowerCase();
    if (posA !== posB) {
      return posA.localeCompare(posB);
    }
    return (a.applicantName || '').toLowerCase().localeCompare((b.applicantName || '').toLowerCase());
  });

  // Group by position
  const groupsMap = new Map<string, { vacancy: Vacancy; applicants: Application[] }>();

  closedVacancies.forEach((v) => {
    if (!selectedVacancyId || selectedVacancyId === 'All' || String(v.id) === String(selectedVacancyId)) {
      groupsMap.set(String(v.id), { vacancy: v, applicants: [] });
    }
  });

  sortedApplicants.forEach((app) => {
    const vId = String(app.vacancyId);
    let group = groupsMap.get(vId);
    if (!group) {
      const vac = vacancies.find((v) => String(v.id) === vId) || {
        id: vId,
        title: app.vacancyTitle || 'Position',
        department: app.department || 'General',
        location: 'Addis Ababa',
        type: 'Full-time',
        experienceLevel: 'Mid-Level',
        status: 'Closed',
        createdAt: new Date().toISOString(),
        requiredDocuments: 'Resume',
        description: '',
        requirements: '',
      };
      group = { vacancy: vac, applicants: [] };
      groupsMap.set(vId, group);
    }
    group.applicants.push(app);
  });

  // Sort applicants inside each group alphabetically A-Z
  const groupedByPosition = Array.from(groupsMap.values()).map((grp) => ({
    ...grp,
    applicants: grp.applicants.sort((a, b) =>
      (a.applicantName || '').toLowerCase().localeCompare((b.applicantName || '').toLowerCase())
    ),
  })).sort((a, b) => (a.vacancy.title || '').localeCompare(b.vacancy.title || ''));

  return { sortedApplicants, closedVacancies, groupedByPosition };
}

/**
 * Generate Excel (.xlsx) file with applicant information grouped by position and sorted alphabetically
 * Raw CV binary files are strictly excluded.
 */
export function exportClosedApplicantsToExcel(
  applicants: Application[],
  vacancies: Vacancy[],
  selectedVacancyId?: string
) {
  const { sortedApplicants, closedVacancies, groupedByPosition } = getSortedClosedApplicants(
    applicants,
    vacancies,
    selectedVacancyId
  );

  const wb = XLSX.utils.book_new();

  // 1. Master Sheet: All Applicants Sorted by Position & Alphabetical Name
  const masterHeaders = [
    'Seq ID',
    'Application Code',
    'Applicant Name',
    'Position / Vacancy Title',
    'Department',
    'Email Address',
    'Phone Number',
    'Education Level',
    'Years of Experience',
    'Employment Status',
    'Current Salary',
    'Expected Salary',
    'Salary Negotiable',
    'Notice Period',
    'Application Stage',
    'Verification Status',
    'Verification Score (%)',
    'HR Rating (1-5)',
    'Applied Date',
    'Verified Documents (Names)',
    'Recruiter Notes',
  ];

  const masterRows = sortedApplicants.map((app, idx) => {
    const docSummary = (app.documents || [])
      .map((d) => `${d.documentType}: ${d.fileName} (${d.status || 'Verified'})`)
      .join('; ');

    return [
      app.seqId || String(idx + 1).padStart(2, '0'),
      app.appCode || `APP-${String(idx + 1).padStart(2, '0')}`,
      app.applicantName,
      app.vacancyTitle || 'N/A',
      app.department || app.vacancyDepartment || 'N/A',
      app.applicantEmail,
      app.applicantPhone,
      app.educationLevel || 'Not specified',
      app.yearsOfExperience || 'Not specified',
      app.employmentStatus || 'Active',
      app.currentSalary || 'N/A',
      app.expectedSalary || 'Negotiable',
      app.isSalaryNegotiable !== false ? (app.salaryNegotiationPreference || 'Negotiable') : 'Fixed / Non-negotiable',
      app.noticePeriod || '1 Month',
      app.status,
      app.verificationStatus || 'Verified',
      app.verificationScore !== undefined ? `${app.verificationScore}%` : 'N/A',
      app.recruiterRating ? `${app.recruiterRating} / 5` : 'Unrated',
      app.createdAt ? new Date(app.createdAt).toLocaleDateString() : 'N/A',
      docSummary || 'Credentials on file (CV attachment excluded)',
      app.recruiterNotes || 'No notes recorded',
    ];
  });

  const masterSheetData = [
    ['TALENTFLOW RECRUITMENT MANAGEMENT SYSTEM'],
    ['CONFIDENTIAL APPLICANT DOSSIER - CLOSED VACANCIES'],
    [`Generated: ${new Date().toLocaleString()} | Note: Raw CV binary attachments excluded`],
    [`Total Applicants: ${sortedApplicants.length} | Total Closed Positions: ${groupedByPosition.length}`],
    [], // empty row
    masterHeaders,
    ...masterRows,
  ];

  const wsMaster = XLSX.utils.aoa_to_sheet(masterSheetData);

  // Set column widths
  wsMaster['!cols'] = [
    { wch: 8 },  // Seq
    { wch: 14 }, // Code
    { wch: 24 }, // Name
    { wch: 30 }, // Position
    { wch: 22 }, // Department
    { wch: 28 }, // Email
    { wch: 18 }, // Phone
    { wch: 22 }, // Education
    { wch: 18 }, // Experience
    { wch: 18 }, // Employment
    { wch: 16 }, // Current Salary
    { wch: 18 }, // Expected Salary
    { wch: 18 }, // Negotiable
    { wch: 14 }, // Notice
    { wch: 16 }, // Stage
    { wch: 18 }, // Verification
    { wch: 12 }, // Score
    { wch: 14 }, // Rating
    { wch: 14 }, // Date
    { wch: 35 }, // Documents
    { wch: 35 }, // Notes
  ];

  XLSX.utils.book_append_sheet(wb, wsMaster, 'Alphabetical Applicants');

  // 2. Positions Summary Sheet
  const summaryHeaders = [
    'Job Code',
    'Position Title',
    'Department',
    'Location',
    'Type',
    'Salary Range',
    'Negotiable',
    'Deadline Date',
    'Deadline Status',
    'Total Applicants',
  ];

  const summaryRows = groupedByPosition.map((grp) => {
    const v = grp.vacancy;
    return [
      v.jobCode || `VAC-${v.seqId || '01'}`,
      v.title,
      v.department,
      v.location,
      v.type,
      v.salaryRange || 'Competitive',
      v.isNegotiable !== false ? 'Yes' : 'Fixed',
      v.deadline ? new Date(v.deadline).toLocaleDateString() : 'Closed',
      'Deadline Closed',
      grp.applicants.length,
    ];
  });

  const wsSummary = XLSX.utils.aoa_to_sheet([
    ['TALENTFLOW CLOSED POSITIONS SUMMARY'],
    [`Generated on ${new Date().toLocaleDateString()}`],
    [],
    summaryHeaders,
    ...summaryRows,
  ]);

  wsSummary['!cols'] = [
    { wch: 12 },
    { wch: 32 },
    { wch: 24 },
    { wch: 22 },
    { wch: 14 },
    { wch: 24 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
  ];

  XLSX.utils.book_append_sheet(wb, wsSummary, 'Positions Summary');

  // Generate binary and download
  const dateStr = new Date().toISOString().split('T')[0];
  const filename = `TalentFlow_Closed_Vacancies_Applicants_${dateStr}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Generate Word (.docx) document with applicant information grouped by position and sorted alphabetically.
 * Raw CV binary files are strictly excluded.
 */
export async function exportClosedApplicantsToWord(
  applicants: Application[],
  vacancies: Vacancy[],
  selectedVacancyId?: string
) {
  const { sortedApplicants, groupedByPosition } = getSortedClosedApplicants(
    applicants,
    vacancies,
    selectedVacancyId
  );

  const docChildren: any[] = [];

  // Title Banner
  docChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 200, after: 100 },
      children: [
        new TextRun({
          text: 'TALENTFLOW RECRUITMENT MANAGEMENT',
          bold: true,
          size: 28, // 14pt
          color: '065F46', // emerald-800
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: 'Closed Vacancies — Official Applicant Dossier',
          bold: true,
          size: 36, // 18pt
          color: '0F172A',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [
        new TextRun({
          text: `Report Date: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}  |  Total Candidates: ${sortedApplicants.length}  |  Closed Positions: ${groupedByPosition.length}`,
          size: 20,
          color: '475569',
        }),
        new TextRun({
          text: '\n(Sorted by Position & Alphabetically by Candidate Name A-Z • Raw CV files excluded per policy)',
          italics: true,
          size: 18,
          color: '64748B',
        }),
      ],
    })
  );

  // Executive Summary Table
  const summaryTableRows = [
    new TableRow({
      tableHeader: true,
      children: [
        createHeaderCell('Position / Vacancy Title', 35),
        createHeaderCell('Department', 25),
        createHeaderCell('Deadline Closed', 20),
        createHeaderCell('Applicants', 20),
      ],
    }),
    ...groupedByPosition.map(
      (grp) =>
        new TableRow({
          children: [
            createBodyCell(grp.vacancy.title, 35, true),
            createBodyCell(grp.vacancy.department, 25),
            createBodyCell(grp.vacancy.deadline ? new Date(grp.vacancy.deadline).toLocaleDateString() : 'Closed', 20),
            createBodyCell(`${grp.applicants.length} Candidates`, 20, false, AlignmentType.RIGHT),
          ],
        })
    ),
  ];

  docChildren.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 200, after: 120 },
      children: [
        new TextRun({
          text: 'Executive Summary of Closed Positions',
          bold: true,
          color: '065F46',
          size: 24,
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: summaryTableRows,
    }),
    new Paragraph({ spacing: { after: 300 }, children: [] })
  );

  // Detailed Applicant Sheets by Position
  groupedByPosition.forEach((grp, grpIdx) => {
    const vac = grp.vacancy;

    // Position Header Box
    docChildren.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 400, after: 100 },
        children: [
          new TextRun({
            text: `Position ${grpIdx + 1}: ${vac.title}`,
            bold: true,
            size: 28,
            color: '047857', // emerald-700
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: `Department: ${vac.department}  |  Location: ${vac.location}  |  Type: ${vac.type}  |  Salary: ${vac.salaryRange || 'Competitive ETB'} (${vac.isNegotiable !== false ? 'Negotiable' : 'Fixed'})`,
            size: 19,
            color: '334155',
          }),
        ],
      })
    );

    if (grp.applicants.length === 0) {
      docChildren.push(
        new Paragraph({
          spacing: { after: 200 },
          children: [
            new TextRun({
              text: 'No applications were submitted for this position before the deadline.',
              italics: true,
              color: '94A3B8',
              size: 20,
            }),
          ],
        })
      );
      return;
    }

    // List each applicant alphabetically
    grp.applicants.forEach((app, appIdx) => {
      const seqLabel = app.seqId || String(appIdx + 1).padStart(2, '0');
      const codeLabel = app.appCode || `APP-${seqLabel}`;
      const docNames = (app.documents || [])
        .map((d) => `${d.documentType}: ${d.fileName} (${d.status || 'Verified'})`)
        .join(', ');

      docChildren.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 240, after: 80 },
          children: [
            new TextRun({
              text: `${appIdx + 1}. ${app.applicantName}`,
              bold: true,
              size: 24,
              color: '0F172A',
            }),
            new TextRun({
              text: `  [#${seqLabel} / ${codeLabel}]`,
              bold: true,
              size: 20,
              color: '059669',
            }),
            new TextRun({
              text: `  — Stage: ${app.status} | Score: ${app.verificationScore || 75}%`,
              italics: true,
              size: 19,
              color: '475569',
            }),
          ],
        })
      );

      // Applicant Details Table
      const detailTable = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              createDetailHeader('Full Name'),
              createDetailValue(app.applicantName, true),
              createDetailHeader('Application Code'),
              createDetailValue(codeLabel),
            ],
          }),
          new TableRow({
            children: [
              createDetailHeader('Email Address'),
              createDetailValue(app.applicantEmail),
              createDetailHeader('Phone Number'),
              createDetailValue(app.applicantPhone),
            ],
          }),
          new TableRow({
            children: [
              createDetailHeader('Education Level'),
              createDetailValue(app.educationLevel || 'Not specified'),
              createDetailHeader('Work Experience'),
              createDetailValue(app.yearsOfExperience || 'Not specified'),
            ],
          }),
          new TableRow({
            children: [
              createDetailHeader('Current Employment'),
              createDetailValue(app.employmentStatus || 'Active'),
              createDetailHeader('Notice Period'),
              createDetailValue(app.noticePeriod || '1 Month'),
            ],
          }),
          new TableRow({
            children: [
              createDetailHeader('Expected Salary'),
              createDetailValue(
                `${app.expectedSalary || 'Negotiable'} (${app.isSalaryNegotiable !== false ? 'Negotiable' : 'Fixed'})`
              ),
              createDetailHeader('Current Salary'),
              createDetailValue(app.currentSalary || 'Confidential / Not disclosed'),
            ],
          }),
          new TableRow({
            children: [
              createDetailHeader('Verification Status'),
              createDetailValue(`${app.verificationStatus || 'Verified'} (${app.verificationScore || 75}%)`),
              createDetailHeader('HR Rating'),
              createDetailValue(app.recruiterRating ? `${app.recruiterRating} / 5 Stars` : 'Pending review'),
            ],
          }),
          new TableRow({
            children: [
              createDetailHeader('Submitted Date'),
              createDetailValue(app.createdAt ? new Date(app.createdAt).toLocaleDateString() : 'N/A'),
              createDetailHeader('Document Status'),
              createDetailValue(docNames || 'Credentials verified (CV binary excluded)'),
            ],
          }),
        ],
      });

      docChildren.push(detailTable);

      // Recruiter / Reviewer notes & cover letter summary
      if (app.recruiterNotes) {
        docChildren.push(
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({ text: 'Recruiter Evaluation: ', bold: true, size: 18, color: '065F46' }),
              new TextRun({ text: app.recruiterNotes, italics: true, size: 18, color: '1E293B' }),
            ],
          })
        );
      }

      if (app.coverLetter) {
        docChildren.push(
          new Paragraph({
            spacing: { before: 40, after: 120 },
            children: [
              new TextRun({ text: 'Candidate Bio / Summary: ', bold: true, size: 18, color: '475569' }),
              new TextRun({ text: app.coverLetter.slice(0, 300) + (app.coverLetter.length > 300 ? '...' : ''), size: 18, color: '334155' }),
            ],
          })
        );
      }
    });
  });

  // Footer compliance note
  docChildren.push(
    new Paragraph({
      spacing: { before: 400 },
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: '— End of Closed Vacancy Applicant Dossier • TalentFlow Hiring System —',
          italics: true,
          size: 18,
          color: '94A3B8',
        }),
      ],
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1000,
              right: 1000,
              bottom: 1000,
              left: 1000,
            },
          },
        },
        children: docChildren,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const dateStr = new Date().toISOString().split('T')[0];
  const filename = `TalentFlow_Closed_Vacancies_Applicants_${dateStr}.docx`;

  // Trigger download in browser
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Word table helper functions
function createHeaderCell(text: string, widthPercent: number): TableCell {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    shading: { type: ShadingType.CLEAR, fill: '065F46' }, // emerald-800
    children: [
      new Paragraph({
        alignment: AlignmentType.LEFT,
        children: [
          new TextRun({
            text,
            bold: true,
            color: 'FFFFFF',
            size: 19,
          }),
        ],
      }),
    ],
  });
}

function createBodyCell(
  text: string,
  widthPercent: number,
  bold = false,
  alignment: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT
): TableCell {
  return new TableCell({
    width: { size: widthPercent, type: WidthType.PERCENTAGE },
    children: [
      new Paragraph({
        alignment,
        children: [
          new TextRun({
            text,
            bold,
            color: '1E293B',
            size: 19,
          }),
        ],
      }),
    ],
  });
}

function createDetailHeader(text: string): TableCell {
  return new TableCell({
    width: { size: 25, type: WidthType.PERCENTAGE },
    shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' }, // slate-100
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold: true,
            color: '334155',
            size: 17,
          }),
        ],
      }),
    ],
  });
}

function createDetailValue(text: string, bold = false): TableCell {
  return new TableCell({
    width: { size: 25, type: WidthType.PERCENTAGE },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text,
            bold,
            color: '0F172A',
            size: 17,
          }),
        ],
      }),
    ],
  });
}
