import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Download, Filter, Printer, Search, Trash2 } from 'lucide-react';
import { getColorPalette } from '../data/defaultData';
import { CodeCategory, CodedSegment, Project, Transcript } from '../types/qualitative';
import { countWords } from '../utils/textAnalysis';

interface RecapViewProps {
  project: Project;
  onJumpToSegment: (transcriptId: string, segmentId: string) => void;
  onDeleteSegment: (segmentId: string) => void;
  onExportCSV: () => void;
  onPrintPDF: () => void;
}

export const RecapView: React.FC<RecapViewProps> = ({
  project,
  onJumpToSegment,
  onDeleteSegment,
  onExportCSV,
  onPrintPDF,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCodeId, setSelectedCodeId] = useState<string>('all');
  const [selectedTranscriptId, setSelectedTranscriptId] = useState<string>('all');

  const codeMap = useMemo(
    () => new Map<string, CodeCategory>(project.codes.map((c) => [c.id, c])),
    [project.codes]
  );
  const transcriptMap = useMemo(
    () => new Map<string, Transcript>(project.transcripts.map((t) => [t.id, t])),
    [project.transcripts]
  );

  const validSegments = useMemo(
    () =>
      project.segments.filter(
        (seg) => codeMap.has(seg.codeId) && transcriptMap.has(seg.transcriptId)
      ),
    [project.segments, codeMap, transcriptMap]
  );

  const filteredSegments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return validSegments.filter((seg) => {
      if (selectedCodeId !== 'all' && seg.codeId !== selectedCodeId) return false;
      if (selectedTranscriptId !== 'all' && seg.transcriptId !== selectedTranscriptId) return false;
      if (!q) return true;

      const tr = transcriptMap.get(seg.transcriptId);
      const code = codeMap.get(seg.codeId);
      return (
        seg.text.toLowerCase().includes(q) ||
        (seg.memo ?? '').toLowerCase().includes(q) ||
        (tr?.title ?? '').toLowerCase().includes(q) ||
        (code?.name ?? '').toLowerCase().includes(q)
      );
    });
  }, [validSegments, searchQuery, selectedCodeId, selectedTranscriptId, transcriptMap, codeMap]);

  const groupedByCategory = useMemo(() => {
    const groups: Array<{ code: CodeCategory; items: Array<{ segment: CodedSegment; transcript: Transcript }> }> = [];

    for (const code of project.codes) {
      if (selectedCodeId !== 'all' && code.id !== selectedCodeId) continue;

      const matchingItems = filteredSegments
        .filter((s) => s.codeId === code.id)
        .sort((a, b) => a.startOffset - b.startOffset)
        .map((segment) => ({
          segment,
          transcript: transcriptMap.get(segment.transcriptId)!,
        }));

      if (matchingItems.length > 0 || (searchQuery.trim() === '' && selectedTranscriptId === 'all' && selectedCodeId === code.id)) {
        groups.push({ code, items: matchingItems });
      }
    }

    return groups;
  }, [project.codes, filteredSegments, transcriptMap, selectedCodeId, searchQuery, selectedTranscriptId]);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Header & Quick Summary */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Rekap & Pengelompokan Tema
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Seluruh kutipan wawancara yang telah diberi kode dikelompokkan berdasarkan kategori tema dan narasumbernya.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onExportCSV}
              disabled={validSegments.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Rekap (.csv)
            </button>
            <button
              type="button"
              onClick={onPrintPDF}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / Simpan PDF
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-7 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kata kunci kutipan, catatan memo, atau nama narasumber..."
                className="w-full pl-10 pr-4 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
              />
            </div>

            <div className="md:col-span-5 flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400 shrink-0" />
              <select
                value={selectedTranscriptId}
                onChange={(e) => setSelectedTranscriptId(e.target.value)}
                aria-label="Filter berdasarkan narasumber"
                className="w-full px-3 py-2.5 text-sm text-slate-800 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
              >
                <option value="all">Semua Narasumber ({project.transcripts.length})</option>
                {project.transcripts.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Category Filter Segmented Controls */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setSelectedCodeId('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                selectedCodeId === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Semua Tema ({validSegments.length})
            </button>
            {project.codes.map((code) => {
              const palette = getColorPalette(code.colorId);
              const count = validSegments.filter((s) => s.codeId === code.id).length;
              const active = selectedCodeId === code.id;

              return (
                <button
                  key={code.id}
                  type="button"
                  onClick={() => setSelectedCodeId(active ? 'all' : code.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 border-blue-600 text-blue-900'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border"
                    style={{ backgroundColor: palette.bg, borderColor: palette.swatch }}
                  />
                  <span>{code.name}</span>
                  <span className="font-mono-tabular text-slate-500">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grouped Quotes List */}
        {validSegments.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Belum Ada Kutipan yang Dikodekan
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Kembali ke tab <strong>Ruang Coding</strong>, lalu blok kalimat atau paragraf pada teks transkrip untuk memberi kode kategori. Semua hasil pengelompokan akan muncul di halaman ini.
            </p>
          </div>
        ) : groupedByCategory.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm font-medium text-slate-800">
              Tidak ditemukan kutipan yang cocok dengan filter atau kata kunci Anda.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCodeId('all');
                setSelectedTranscriptId('all');
              }}
              className="mt-3 text-xs font-medium text-blue-700 hover:underline"
            >
              Reset semua filter pencarian
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByCategory.map(({ code, items }) => {
              const palette = getColorPalette(code.colorId);

              return (
                <section
                  key={code.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  {/* Category Group Header */}
                  <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span
                        className="w-4 h-4 rounded-sm shrink-0 border"
                        style={{ backgroundColor: palette.bg, borderColor: palette.swatch }}
                      />
                      <div>
                        <h2 className="font-display text-base font-semibold text-slate-900">
                          {code.name}
                        </h2>
                        {code.description && (
                          <p className="text-xs text-slate-500 mt-0.5">{code.description}</p>
                        )}
                      </div>
                    </div>

                    <div className="text-xs font-medium text-slate-600 font-mono-tabular">
                      {items.length} kutipan terkumpul
                    </div>
                  </div>

                  {/* Quotes Rows */}
                  {items.length === 0 ? (
                    <div className="px-6 py-6 text-xs text-slate-500">
                      Belum ada kutipan untuk kategori ini pada filter yang dipilih.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {items.map(({ segment, transcript }) => (
                        <div
                          key={segment.id}
                          className="px-6 py-5 hover:bg-slate-50/60 transition-colors"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="font-semibold text-slate-800">
                                {transcript.title}
                              </span>
                              {transcript.roleOrContext && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{transcript.roleOrContext}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                {countWords(segment.text)} kata
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onJumpToSegment(transcript.id, segment.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap"
                              >
                                Lihat di Transkrip
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSegment(segment.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                                title="Hapus kode kutipan ini"
                                aria-label="Hapus kode kutipan"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <blockquote className="text-[15px] leading-relaxed text-slate-900">
                            “{segment.text}”
                          </blockquote>

                          {segment.memo && (
                            <p className="mt-2.5 text-xs text-slate-600">
                              <span className="font-semibold text-slate-700">Catatan:</span>{' '}
                              {segment.memo}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
