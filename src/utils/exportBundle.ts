import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { Project } from '../types/qualitative';
import { computeWordFrequency, countWords } from './textAnalysis';

export type ExportFormat =
  | 'docx'
  | 'pdf'
  | 'xlsx'
  | 'csv'
  | 'transcripts'
  | 'summary'
  | 'md'
  | 'json';

export function slugifyFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'proyek-nalarkual'
  );
}

function getSortedValidSegments(project: Project) {
  const codeMap = new Map(project.codes.map((c) => [c.id, c]));
  const transcriptMap = new Map(project.transcripts.map((t) => [t.id, t]));

  const sortedSegments = [...project.segments]
    .filter((s) => codeMap.has(s.codeId) && transcriptMap.has(s.transcriptId))
    .sort((a, b) => {
      const catA = codeMap.get(a.codeId)?.name ?? '';
      const catB = codeMap.get(b.codeId)?.name ?? '';
      const cmp = catA.localeCompare(catB, 'id');
      if (cmp !== 0) return cmp;
      return a.startOffset - b.startOffset;
    });

  return { codeMap, transcriptMap, sortedSegments };
}

function sanitizeForPdf(text: string): string {
  return text
    .replace(/\u2014|\u2013/g, '-')
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/\u00A0/g, ' ')
    .replace(/\t/g, '    ')
    .replace(/[^\x0A\x0D\x20-\xFF]/g, '');
}

export function buildCsvContent(project: Project): string {
  const { codeMap, transcriptMap, sortedSegments } = getSortedValidSegments(project);

  const escapeCsv = (val: string) => {
    const cleaned = val.replace(/\r?\n/g, ' ').replace(/"/g, '""');
    return `"${cleaned}"`;
  };

  const headers = [
    'No',
    'Kategori / Kode',
    'Narasumber / Transkrip',
    'Keterangan Transkrip',
    'Kutipan Teks',
    'Catatan / Memo',
    'Tanggal Coding',
  ];

  const rows = sortedSegments.map((seg, index) => {
    const code = codeMap.get(seg.codeId)!;
    const tr = transcriptMap.get(seg.transcriptId)!;
    const dateFormatted = new Date(seg.createdAt).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return [
      String(index + 1),
      escapeCsv(code.name),
      escapeCsv(tr.title),
      escapeCsv(tr.roleOrContext ?? ''),
      escapeCsv(seg.text),
      escapeCsv(seg.memo ?? ''),
      escapeCsv(dateFormatted),
    ].join(',');
  });

  return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
}

export function buildSummaryReportText(project: Project): string {
  const { codeMap, transcriptMap, sortedSegments } = getSortedValidSegments(project);
  const wordStats = computeWordFrequency(project.transcripts, project.customStopwords, 10);

  const lines: string[] = [
    `LAPORAN ANALISIS KUALITATIF — ${project.name.toUpperCase()}`,
    project.description ? `Deskripsi: ${project.description}` : '',
    `Ringkasan: ${project.transcripts.length} Transkrip | ${project.codes.length} Kategori | ${sortedSegments.length} Kutipan Terkode`,
    '',
    '=== PENGELOMPOKAN KUTIPAN PER TEMA ===',
  ];

  for (const code of project.codes) {
    const items = sortedSegments.filter((s) => s.codeId === code.id);
    if (items.length === 0) continue;
    lines.push(`\n[${code.name}] (${items.length} kutipan)`);
    items.forEach((seg, idx) => {
      const tr = transcriptMap.get(seg.transcriptId);
      lines.push(`${idx + 1}. (${tr?.title ?? 'Narasumber'}) "${seg.text}"`);
      if (seg.memo) lines.push(`   Catatan: ${seg.memo}`);
    });
  }

  if (codeMap.size > 0 && sortedSegments.length === 0) {
    lines.push('Belum ada kutipan yang dikode pada dokumen ini.');
  }

  if (wordStats.topWords.length > 0) {
    lines.push('', '=== 10 KATA PALING SERING MUNCUL ===');
    wordStats.topWords.forEach((w, idx) => {
      lines.push(`${idx + 1}. ${w.word} — ${w.count}x (${w.percentage.toFixed(1)}%)`);
    });
  }

  return lines.filter((l) => l !== undefined).join('\n');
}

export function buildTranscriptsText(project: Project): string {
  if (project.transcripts.length === 0) {
    return `Proyek: ${project.name}\nBelum ada dokumen transkrip wawancara.`;
  }

  return project.transcripts
    .map((tr, idx) => {
      const header = [
        `============================================================`,
        `${idx + 1}. ${tr.title}`,
        tr.roleOrContext ? `Keterangan: ${tr.roleOrContext}` : '',
        tr.dateLabel ? `Tanggal: ${tr.dateLabel}` : '',
        `============================================================`,
      ]
        .filter(Boolean)
        .join('\n');
      return `${header}\n\n${tr.content}\n`;
    })
    .join('\n\n');
}

export function buildMarkdownContent(project: Project): string {
  const { transcriptMap, sortedSegments } = getSortedValidSegments(project);
  const wordStats = computeWordFrequency(project.transcripts, project.customStopwords, 10);

  const lines: string[] = [
    `# ${project.name}`,
    '',
    project.description ? `> ${project.description}\n` : '',
    `- **Dokumen transkrip:** ${project.transcripts.length}`,
    `- **Kategori kode:** ${project.codes.length}`,
    `- **Kutipan terkode:** ${sortedSegments.length}`,
    '',
    '## Pengelompokan Kutipan per Tema',
    '',
  ];

  let hasGrouped = false;
  for (const code of project.codes) {
    const items = sortedSegments.filter((s) => s.codeId === code.id);
    if (items.length === 0) continue;
    hasGrouped = true;
    lines.push(`### ${code.name} (${items.length} kutipan)`, '');
    items.forEach((seg) => {
      const tr = transcriptMap.get(seg.transcriptId);
      lines.push(`- **"${seg.text}"** — *${tr?.title ?? 'Narasumber'}*`);
      if (seg.memo) {
        lines.push(`  - Catatan: ${seg.memo}`);
      }
    });
    lines.push('');
  }

  if (!hasGrouped) {
    lines.push('_Belum ada kutipan yang dikode pada pilihan dokumen ini._', '');
  }

  if (wordStats.topWords.length > 0) {
    lines.push('## 10 Kata Paling Sering Muncul', '');
    lines.push('| No | Kata | Jumlah | Persentase |', '| --- | --- | ---: | ---: |');
    wordStats.topWords.forEach((w, idx) => {
      lines.push(`| ${idx + 1} | ${w.word} | ${w.count} | ${w.percentage.toFixed(1)}% |`);
    });
    lines.push('');
  }

  if (project.transcripts.length > 0) {
    lines.push('## Naskah Transkrip', '');
    project.transcripts.forEach((tr, idx) => {
      lines.push(`### ${idx + 1}. ${tr.title}`);
      const meta = [tr.roleOrContext, tr.dateLabel, `${countWords(tr.content).toLocaleString('id-ID')} kata`]
        .filter(Boolean)
        .join(' · ');
      if (meta) lines.push(`*${meta}*`);
      lines.push('', tr.content, '');
    });
  }

  return lines.join('\n');
}

export function buildProjectJson(project: Project): string {
  const payload = {
    exportedAt: new Date().toISOString(),
    source: 'NalarKual',
    project: {
      name: project.name,
      description: project.description,
      codes: project.codes,
      customStopwords: project.customStopwords,
      transcripts: project.transcripts,
      segments: project.segments,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export async function buildDocxBytes(project: Project): Promise<Uint8Array> {
  const { transcriptMap, sortedSegments } = getSortedValidSegments(project);
  const wordStats = computeWordFrequency(project.transcripts, project.customStopwords, 10);

  const children: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.TITLE,
      children: [new TextRun({ text: project.name, bold: true })],
    }),
  ];

  if (project.description) {
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun({ text: project.description, italics: true, color: '475569' })],
      })
    );
  }

  children.push(
    new Paragraph({
      spacing: { after: 240 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1', space: 8 },
      },
      children: [
        new TextRun({
          text: `Ringkasan: ${project.transcripts.length} Transkrip  |  ${project.codes.length} Kategori Kode  |  ${sortedSegments.length} Kutipan Terkode`,
          size: 20,
          color: '334155',
        }),
      ],
    })
  );

  // Section 1: Pengelompokan Kutipan per Tema
  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 200, after: 120 },
      children: [new TextRun({ text: 'Pengelompokan Kutipan per Tema', bold: true })],
    })
  );

  let anyQuotes = false;
  for (const code of project.codes) {
    const items = sortedSegments.filter((s) => s.codeId === code.id);
    if (items.length === 0) continue;
    anyQuotes = true;

    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 160, after: 80 },
        children: [new TextRun({ text: `${code.name} (${items.length} kutipan)`, bold: true })],
      })
    );

    items.forEach((seg, idx) => {
      const tr = transcriptMap.get(seg.transcriptId);
      children.push(
        new Paragraph({
          spacing: { after: seg.memo ? 40 : 100 },
          children: [
            new TextRun({ text: `${idx + 1}. (${tr?.title ?? 'Narasumber'}) `, bold: true, size: 21 }),
            new TextRun({ text: `"${seg.text}"`, size: 21 }),
          ],
        })
      );
      if (seg.memo) {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 100 },
            children: [
              new TextRun({ text: `Catatan: ${seg.memo}`, italics: true, color: '475569', size: 20 }),
            ],
          })
        );
      }
    });
  }

  if (!anyQuotes) {
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: 'Belum ada kutipan yang dikode pada pilihan dokumen ini.',
            italics: true,
            color: '64748B',
          }),
        ],
      })
    );
  }

  // Section 2: Frekuensi Kata
  if (wordStats.topWords.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 240, after: 120 },
        children: [new TextRun({ text: '10 Kata Paling Sering Muncul', bold: true })],
      })
    );

    wordStats.topWords.forEach((w, idx) => {
      children.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [
            new TextRun({
              text: `${idx + 1}. ${w.word} — ${w.count}x (${w.percentage.toFixed(1)}%)`,
              size: 21,
            }),
          ],
        })
      );
    });
  }

  // Section 3: Naskah Transkrip
  if (project.transcripts.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        pageBreakBefore: true,
        spacing: { after: 120 },
        children: [new TextRun({ text: 'Naskah Transkrip Wawancara', bold: true })],
      })
    );

    project.transcripts.forEach((tr, idx) => {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 180, after: 60 },
          children: [new TextRun({ text: `${idx + 1}. ${tr.title}`, bold: true })],
        })
      );
      const meta = [tr.roleOrContext, tr.dateLabel, `${countWords(tr.content).toLocaleString('id-ID')} kata`]
        .filter(Boolean)
        .join(' · ');
      if (meta) {
        children.push(
          new Paragraph({
            spacing: { after: 100 },
            children: [new TextRun({ text: meta, italics: true, color: '64748B', size: 20 })],
          })
        );
      }

      const paragraphs = tr.content.replace(/\r\n/g, '\n').split('\n');
      paragraphs.forEach((line) => {
        children.push(
          new Paragraph({
            spacing: { after: line.trim() ? 80 : 40 },
            children: [new TextRun({ text: line, size: 21 })],
          })
        );
      });
    });
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  const blob = await Packer.toBlob(doc);
  const buffer = await blob.arrayBuffer();
  return new Uint8Array(buffer);
}

export function buildXlsxBytes(project: Project): Uint8Array {
  const { codeMap, transcriptMap, sortedSegments } = getSortedValidSegments(project);
  const wordStats = computeWordFrequency(project.transcripts, project.customStopwords, 50);

  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekap Tema
  const recapRows = sortedSegments.map((seg, idx) => {
    const code = codeMap.get(seg.codeId)!;
    const tr = transcriptMap.get(seg.transcriptId)!;
    return {
      No: idx + 1,
      'Kategori / Kode': code.name,
      'Narasumber / Transkrip': tr.title,
      'Keterangan Transkrip': tr.roleOrContext ?? '',
      'Kutipan Teks': seg.text.slice(0, 32000),
      'Catatan / Memo': seg.memo ?? '',
      'Tanggal Coding': new Date(seg.createdAt).toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };
  });

  const wsRecap = XLSX.utils.json_to_sheet(
    recapRows.length > 0
      ? recapRows
      : [{ Info: 'Belum ada kutipan yang dikode pada pilihan dokumen ini.' }]
  );
  wsRecap['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 26 },
    { wch: 20 },
    { wch: 60 },
    { wch: 30 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsRecap, 'Rekap Tema');

  // Sheet 2: Frekuensi Kata
  const freqRows = wordStats.topWords.map((w, idx) => ({
    Peringkat: idx + 1,
    Kata: w.word,
    Jumlah: w.count,
    'Persentase (%)': Number(w.percentage.toFixed(2)),
  }));
  const wsFreq = XLSX.utils.json_to_sheet(
    freqRows.length > 0 ? freqRows : [{ Info: 'Belum ada data kata yang dapat dihitung.' }]
  );
  wsFreq['!cols'] = [{ wch: 10 }, { wch: 24 }, { wch: 12 }, { wch: 16 }];
  XLSX.utils.book_append_sheet(wb, wsFreq, 'Frekuensi Kata');

  // Sheet 3: Transkrip (split long text safely inside Excel's 32,767 char cell limit)
  const MAX_CELL = 30000;
  const trRows: Array<Record<string, string | number>> = [];
  project.transcripts.forEach((tr) => {
    if (tr.content.length <= MAX_CELL) {
      trRows.push({
        Judul: tr.title,
        Keterangan: tr.roleOrContext ?? '',
        Tanggal: tr.dateLabel ?? '',
        'Jumlah Kata': countWords(tr.content),
        Bagian: '1/1',
        'Isi Transkrip': tr.content,
      });
    } else {
      const totalParts = Math.ceil(tr.content.length / MAX_CELL);
      for (let i = 0; i < totalParts; i++) {
        trRows.push({
          Judul: tr.title,
          Keterangan: tr.roleOrContext ?? '',
          Tanggal: tr.dateLabel ?? '',
          'Jumlah Kata': countWords(tr.content),
          Bagian: `${i + 1}/${totalParts}`,
          'Isi Transkrip': tr.content.slice(i * MAX_CELL, (i + 1) * MAX_CELL),
        });
      }
    }
  });
  const wsTr = XLSX.utils.json_to_sheet(
    trRows.length > 0 ? trRows : [{ Info: 'Belum ada dokumen transkrip.' }]
  );
  wsTr['!cols'] = [
    { wch: 28 },
    { wch: 20 },
    { wch: 16 },
    { wch: 12 },
    { wch: 10 },
    { wch: 80 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTr, 'Transkrip');

  const arrayBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Uint8Array(arrayBuffer);
}

export function buildPdfBytes(project: Project): Uint8Array {
  const { transcriptMap, sortedSegments } = getSortedValidSegments(project);
  const wordStats = computeWordFrequency(project.transcripts, project.customStopwords, 10);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 16;
  const maxWidth = pageWidth - margin * 2;
  let y = 18;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const writeWrapped = (
    rawText: string,
    opts?: { size?: number; bold?: boolean; italic?: boolean; color?: [number, number, number]; lineHeight?: number; indent?: number; after?: number }
  ) => {
    const size = opts?.size ?? 10;
    const lineHeight = opts?.lineHeight ?? size * 0.48;
    const indent = opts?.indent ?? 0;
    const style = opts?.bold && opts?.italic ? 'bolditalic' : opts?.bold ? 'bold' : opts?.italic ? 'italic' : 'normal';
    const [r, g, b] = opts?.color ?? [30, 41, 59];

    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    doc.setTextColor(r, g, b);

    const paragraphs = sanitizeForPdf(rawText).split(/\r?\n/);
    for (const para of paragraphs) {
      if (!para.trim()) {
        y += lineHeight * 0.65;
        ensureSpace(lineHeight);
        continue;
      }
      const lines = doc.splitTextToSize(para, maxWidth - indent) as string[];
      for (const line of lines) {
        ensureSpace(lineHeight);
        doc.text(line, margin + indent, y);
        y += lineHeight;
      }
    }
    y += opts?.after ?? 2;
  };

  // Header
  writeWrapped(project.name, { size: 17, bold: true, color: [15, 23, 42], after: 2 });
  if (project.description) {
    writeWrapped(project.description, { size: 10, italic: true, color: [71, 85, 105], after: 2 });
  }
  writeWrapped(
    `${project.transcripts.length} Transkrip  |  ${project.codes.length} Kategori Kode  |  ${sortedSegments.length} Kutipan Terkode`,
    { size: 9, color: [100, 116, 139], after: 4 }
  );

  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  // Section 1: Pengelompokan Kutipan per Tema
  writeWrapped('Pengelompokan Kutipan per Tema', { size: 13, bold: true, color: [29, 78, 216], after: 3 });

  let hasQuotes = false;
  for (const code of project.codes) {
    const items = sortedSegments.filter((s) => s.codeId === code.id);
    if (items.length === 0) continue;
    hasQuotes = true;
    ensureSpace(12);
    writeWrapped(`${code.name} (${items.length} kutipan)`, { size: 11, bold: true, color: [15, 23, 42], after: 1.5 });
    items.forEach((seg, idx) => {
      const tr = transcriptMap.get(seg.transcriptId);
      writeWrapped(`${idx + 1}. (${tr?.title ?? 'Narasumber'}) "${seg.text}"`, {
        size: 9.5,
        indent: 3,
        after: seg.memo ? 0.5 : 2,
      });
      if (seg.memo) {
        writeWrapped(`Catatan: ${seg.memo}`, {
          size: 8.8,
          italic: true,
          color: [71, 85, 105],
          indent: 6,
          after: 2,
        });
      }
    });
    y += 1.5;
  }

  if (!hasQuotes) {
    writeWrapped('Belum ada kutipan yang dikode pada pilihan dokumen ini.', {
      size: 9.5,
      italic: true,
      color: [100, 116, 139],
      after: 3,
    });
  }

  // Section 2: Top Words
  if (wordStats.topWords.length > 0) {
    y += 3;
    ensureSpace(16);
    writeWrapped('10 Kata Paling Sering Muncul', { size: 13, bold: true, color: [29, 78, 216], after: 2.5 });
    wordStats.topWords.forEach((w, idx) => {
      writeWrapped(`${idx + 1}. ${w.word} - ${w.count}x (${w.percentage.toFixed(1)}%)`, {
        size: 9.5,
        indent: 3,
        after: 0.8,
      });
    });
  }

  // Section 3: Transcripts
  if (project.transcripts.length > 0) {
    doc.addPage();
    y = 18;
    writeWrapped('Naskah Transkrip Wawancara', { size: 13, bold: true, color: [29, 78, 216], after: 3 });

    project.transcripts.forEach((tr, idx) => {
      ensureSpace(14);
      writeWrapped(`${idx + 1}. ${tr.title}`, { size: 11.5, bold: true, color: [15, 23, 42], after: 1 });
      const meta = [tr.roleOrContext, tr.dateLabel, `${countWords(tr.content).toLocaleString('id-ID')} kata`]
        .filter(Boolean)
        .join(' - ');
      if (meta) {
        writeWrapped(meta, { size: 8.8, italic: true, color: [100, 116, 139], after: 2 });
      }
      writeWrapped(tr.content, { size: 9.2, color: [51, 65, 85], after: 5 });
    });
  }

  // Page Numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `NalarKual  -  Halaman ${i} dari ${totalPages}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  return new Uint8Array(doc.output('arraybuffer'));
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
