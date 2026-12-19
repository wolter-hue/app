import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import * as XLSX from 'xlsx';
import { countWords } from './textAnalysis';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export const MAX_TRANSCRIPT_CHARS = 900000;

export const SUPPORTED_DOCUMENT_EXTENSIONS = [
  '.docx',
  '.pdf',
  '.txt',
  '.md',
  '.markdown',
  '.rtf',
  '.csv',
  '.tsv',
  '.xlsx',
  '.xls',
  '.html',
  '.htm',
  '.json',
];

export const SUPPORTED_DOCUMENT_ACCEPT = [
  '.docx',
  '.pdf',
  '.txt',
  '.md',
  '.markdown',
  '.rtf',
  '.csv',
  '.tsv',
  '.xlsx',
  '.xls',
  '.html',
  '.htm',
  '.json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'text/html',
  'application/rtf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/json',
].join(',');

export interface ImportedDocumentResult {
  title: string;
  content: string;
  fileName: string;
  detectedFormat: string;
  wordCount: number;
  wasTruncated: boolean;
}

function getFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

function cleanTitleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

function extractTextFromRtf(rtf: string): string {
  let out = rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\line/g, '\n')
    .replace(/\\tab/g, ' ')
    .replace(/\\'[0-9a-fA-F]{2}/g, (match) => {
      const code = parseInt(match.slice(2), 16);
      return Number.isNaN(code) ? '' : String.fromCharCode(code);
    })
    .replace(/\{\s*\\(fonttbl|colortbl|stylesheet|info|pict|header|footer|metadata)[^}]*\}/gi, '')
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '');

  return normalizeText(out);
}

async function extractTextFromPdf(arrayBuffer: ArrayBuffer): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const pageTexts: string[] = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const item of content.items) {
      if (!('str' in item)) continue;
      const str = item.str;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      const hasEol = 'hasEOL' in item && Boolean(item.hasEOL);

      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = str;
      } else {
        if (currentLine && str && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
          currentLine += ' ';
        }
        currentLine += str;
      }

      if (hasEol) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
        lastY = null;
      } else {
        lastY = y;
      }
    }

    if (currentLine.trim()) {
      lines.push(currentLine.trim());
    }

    if (lines.length > 0) {
      pageTexts.push(lines.join('\n'));
    }
  }

  return normalizeText(pageTexts.join('\n\n'));
}

async function extractTextFromDocx(arrayBuffer: ArrayBuffer): Promise<string> {
  const result = await mammoth.extractRawText({ arrayBuffer });
  return normalizeText(result.value || '');
}

function extractTextFromSpreadsheet(arrayBuffer: ArrayBuffer): string {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetSections: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(sheet, {
      header: 1,
      defval: '',
    });
    const nonEmptyRows = rows
      .map((row) => row.map((cell) => String(cell ?? '').trim()))
      .filter((row) => row.some((cell) => cell.length > 0));

    if (nonEmptyRows.length === 0) continue;

    const header = workbook.SheetNames.length > 1 ? `[Sheet: ${sheetName}]\n` : '';
    const lines = nonEmptyRows.map((row) => row.filter(Boolean).join(' | '));
    sheetSections.push(`${header}${lines.join('\n')}`);
  }

  return normalizeText(sheetSections.join('\n\n'));
}

function extractTextFromHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  doc.querySelectorAll('script, style, noscript').forEach((el) => el.remove());
  return normalizeText(doc.body.innerText || doc.body.textContent || '');
}

function extractTextFromJson(rawJson: string): string {
  try {
    const parsed = JSON.parse(rawJson);
    if (typeof parsed === 'string') return normalizeText(parsed);
    if (typeof parsed?.content === 'string') return normalizeText(parsed.content);
    if (Array.isArray(parsed?.transcripts)) {
      return normalizeText(
        parsed.transcripts
          .map((t: { title?: string; content?: string }) =>
            `${t.title ? `${t.title}\n` : ''}${t.content ?? ''}`
          )
          .join('\n\n')
      );
    }
    if (Array.isArray(parsed?.project?.transcripts)) {
      return normalizeText(
        parsed.project.transcripts
          .map((t: { title?: string; content?: string }) =>
            `${t.title ? `${t.title}\n` : ''}${t.content ?? ''}`
          )
          .join('\n\n')
      );
    }
    return normalizeText(JSON.stringify(parsed, null, 2));
  } catch {
    return normalizeText(rawJson);
  }
}

export async function extractDocumentFromFile(file: File): Promise<ImportedDocumentResult> {
  const ext = getFileExtension(file.name);
  let rawText = '';
  let detectedFormat = ext.replace('.', '').toUpperCase() || 'TEKS';

  if (ext === '.docx') {
    detectedFormat = 'DOCX';
    const buffer = await file.arrayBuffer();
    rawText = await extractTextFromDocx(buffer);
  } else if (ext === '.pdf' || file.type === 'application/pdf') {
    detectedFormat = 'PDF';
    const buffer = await file.arrayBuffer();
    rawText = await extractTextFromPdf(buffer);
  } else if (ext === '.xlsx' || ext === '.xls' || ext === '.csv' || ext === '.tsv') {
    detectedFormat = ext.replace('.', '').toUpperCase();
    const buffer = await file.arrayBuffer();
    rawText = extractTextFromSpreadsheet(buffer);
  } else if (ext === '.rtf' || file.type === 'application/rtf') {
    detectedFormat = 'RTF';
    const text = await file.text();
    rawText = extractTextFromRtf(text);
  } else if (ext === '.html' || ext === '.htm' || file.type === 'text/html') {
    detectedFormat = 'HTML';
    const text = await file.text();
    rawText = extractTextFromHtml(text);
  } else if (ext === '.json' || file.type === 'application/json') {
    detectedFormat = 'JSON';
    const text = await file.text();
    rawText = extractTextFromJson(text);
  } else if (
    ext === '.txt' ||
    ext === '.md' ||
    ext === '.markdown' ||
    ext === '.log' ||
    file.type.startsWith('text/')
  ) {
    detectedFormat = ext ? ext.replace('.', '').toUpperCase() : 'TXT';
    rawText = normalizeText(await file.text());
  } else if (ext === '.doc') {
    throw new Error(
      'Format Word lama (.doc) belum didukung langsung. Simpan ulang sebagai .docx atau .pdf terlebih dahulu.'
    );
  } else {
    throw new Error(
      `Format berkas "${ext || file.name}" belum didukung. Gunakan .docx, .pdf, .txt, .md, .rtf, .csv, .xlsx, .html, atau .json.`
    );
  }

  if (!rawText) {
    throw new Error(
      ext === '.pdf'
        ? `Tidak ada teks yang dapat dibaca dari "${file.name}". Pastikan PDF bukan hasil scan gambar.`
        : `Berkas "${file.name}" kosong atau tidak memiliki teks yang bisa diekstrak.`
    );
  }

  const wasTruncated = rawText.length > MAX_TRANSCRIPT_CHARS;
  const content = wasTruncated ? rawText.slice(0, MAX_TRANSCRIPT_CHARS) : rawText;

  return {
    title: cleanTitleFromFileName(file.name) || 'Dokumen Impor',
    content,
    fileName: file.name,
    detectedFormat,
    wordCount: countWords(content),
    wasTruncated,
  };
}
