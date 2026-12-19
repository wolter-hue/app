import { INDONESIAN_STOPWORDS } from '../data/defaultData';
import { CodeCategory, CodedSegment, Project, Transcript, WordStat } from '../types/qualitative';

export interface TextRun {
  start: number;
  end: number;
  text: string;
  segments: CodedSegment[];
}

/**
 * Splits transcript content into non-overlapping contiguous runs while preserving
 * overlapping or adjacent coded segments accurately.
 */
export function buildTextRuns(
  content: string,
  segments: CodedSegment[],
  validCodeIds: Set<string>
): TextRun[] {
  const len = content.length;
  if (len === 0) return [];

  const activeSegments = segments.filter(
    (s) =>
      validCodeIds.has(s.codeId) &&
      s.startOffset >= 0 &&
      s.endOffset > s.startOffset &&
      s.startOffset < len
  );

  if (activeSegments.length === 0) {
    return [{ start: 0, end: len, text: content, segments: [] }];
  }

  const boundaries = new Set<number>([0, len]);
  for (const seg of activeSegments) {
    boundaries.add(Math.max(0, Math.min(len, seg.startOffset)));
    boundaries.add(Math.max(0, Math.min(len, seg.endOffset)));
  }

  const sortedPoints = Array.from(boundaries).sort((a, b) => a - b);
  const runs: TextRun[] = [];

  for (let i = 0; i < sortedPoints.length - 1; i++) {
    const start = sortedPoints[i];
    const end = sortedPoints[i + 1];
    if (end <= start) continue;

    const covering = activeSegments.filter(
      (seg) => seg.startOffset <= start && seg.endOffset >= end
    );

    runs.push({
      start,
      end,
      text: content.slice(start, end),
      segments: covering,
    });
  }

  return runs;
}

/**
 * Maps a DOM Range inside the transcript prose container back to exact character offsets
 * in the underlying transcript.content string.
 */
export function getSelectionOffsetsInContainer(
  container: HTMLElement,
  range: Range
): { startOffset: number; endOffset: number } | null {
  if (
    !container.contains(range.startContainer) ||
    !container.contains(range.endContainer)
  ) {
    return null;
  }

  let charCount = 0;
  let startOffset: number | null = null;
  let endOffset: number | null = null;

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);
  let currentNode = walker.nextNode();

  while (currentNode) {
    const nodeLen = currentNode.textContent?.length ?? 0;

    if (currentNode === range.startContainer) {
      startOffset = charCount + range.startOffset;
    }
    if (currentNode === range.endContainer) {
      endOffset = charCount + range.endOffset;
    }

    if (startOffset !== null && endOffset !== null) {
      break;
    }

    charCount += nodeLen;
    currentNode = walker.nextNode();
  }

  // Handle edge cases when range boundary is an element node rather than text node
  if (startOffset === null || endOffset === null) {
    const preStart = document.createRange();
    preStart.selectNodeContents(container);
    preStart.setEnd(range.startContainer, range.startOffset);
    startOffset = preStart.toString().length;

    const preEnd = document.createRange();
    preEnd.selectNodeContents(container);
    preEnd.setEnd(range.endContainer, range.endOffset);
    endOffset = preEnd.toString().length;
  }

  if (startOffset === null || endOffset === null || endOffset <= startOffset) {
    return null;
  }

  return { startOffset, endOffset };
}

/**
 * Computes word frequency across transcripts, ignoring Indonesian stopwords and short tokens.
 */
export function computeWordFrequency(
  transcripts: Transcript[],
  customStopwords: string[] = [],
  limit = 10
): { topWords: WordStat[]; totalMeaningfulWords: number; uniqueWordsCount: number; totalRawWords: number } {
  const stopwordSet = new Set<string>([
    ...INDONESIAN_STOPWORDS,
    ...customStopwords.map((w) => w.trim().toLowerCase()).filter(Boolean),
  ]);

  const freqMap = new Map<string, number>();
  let totalRawWords = 0;
  let totalMeaningfulWords = 0;

  for (const t of transcripts) {
    const matches = t.content.toLowerCase().match(/[a-z\u00C0-\u024F]+/gi);
    if (!matches) continue;

    for (const rawWord of matches) {
      const word = rawWord.toLowerCase();
      totalRawWords += 1;
      if (word.length < 2) continue;
      if (stopwordSet.has(word)) continue;

      totalMeaningfulWords += 1;
      freqMap.set(word, (freqMap.get(word) ?? 0) + 1);
    }
  }

  const sorted = Array.from(freqMap.entries())
    .sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], 'id');
    });

  const topWords: WordStat[] = sorted.slice(0, limit).map(([word, count]) => ({
    word,
    count,
    percentage: totalMeaningfulWords > 0 ? (count / totalMeaningfulWords) * 100 : 0,
  }));

  return {
    topWords,
    totalMeaningfulWords,
    uniqueWordsCount: sorted.length,
    totalRawWords,
  };
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Exports grouped coded quotes to UTF-8 BOM CSV for seamless Microsoft Excel compatibility.
 */
export function exportRecapToCSV(
  project: Project,
  codes: CodeCategory[],
  segments: CodedSegment[],
  transcripts: Transcript[]
): void {
  const codeMap = new Map(codes.map((c) => [c.id, c]));
  const transcriptMap = new Map(transcripts.map((t) => [t.id, t]));

  const sortedSegments = [...segments].sort((a, b) => {
    const catA = codeMap.get(a.codeId)?.name ?? '';
    const catB = codeMap.get(b.codeId)?.name ?? '';
    const cmp = catA.localeCompare(catB, 'id');
    if (cmp !== 0) return cmp;
    return a.startOffset - b.startOffset;
  });

  const escapeCsv = (val: string) => {
    const cleaned = val.replace(/\r?\n/g, ' ').replace(/"/g, '""');
    return `"${cleaned}"`;
  };

  const headers = ['No', 'Kategori / Kode', 'Narasumber / Transkrip', 'Keterangan Transkrip', 'Kutipan Teks', 'Catatan / Memo', 'Tanggal Coding'];
  const rows = sortedSegments
    .filter((s) => codeMap.has(s.codeId) && transcriptMap.has(s.transcriptId))
    .map((seg, index) => {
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

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const safeName = project.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'proyek-kualitatif';

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `rekap-coding-${safeName}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
