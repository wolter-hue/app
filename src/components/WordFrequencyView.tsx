import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import { INDONESIAN_STOPWORDS } from '../data/defaultData';
import { Project } from '../types/qualitative';
import { computeWordFrequency } from '../utils/textAnalysis';

interface WordFrequencyViewProps {
  project: Project;
  onAddStopword: (word: string) => void;
  onRemoveStopword: (word: string) => void;
}

export const WordFrequencyView: React.FC<WordFrequencyViewProps> = ({
  project,
  onAddStopword,
  onRemoveStopword,
}) => {
  const [scopeTranscriptId, setScopeTranscriptId] = useState<string>('all');
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [showStopwordsPanel, setShowStopwordsPanel] = useState(false);
  const [customStopwordInput, setCustomStopwordInput] = useState('');

  const scopedTranscripts = useMemo(() => {
    if (scopeTranscriptId === 'all') return project.transcripts;
    return project.transcripts.filter((t) => t.id === scopeTranscriptId);
  }, [project.transcripts, scopeTranscriptId]);

  const stats = useMemo(
    () => computeWordFrequency(scopedTranscripts, project.customStopwords, 10),
    [scopedTranscripts, project.customStopwords]
  );

  const maxCount = stats.topWords[0]?.count ?? 1;

  // Find short contextual snippets containing the clicked word
  const wordSnippets = useMemo(() => {
    if (!selectedWord) return [];
    const results: Array<{ transcriptTitle: string; snippet: string }> = [];
    const regex = new RegExp(`\\b${selectedWord.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');

    for (const tr of scopedTranscripts) {
      const sentences = tr.content.split(/(?<=[.!?])\s+|\n+/);
      for (const s of sentences) {
        const trimmed = s.trim();
        if (trimmed && regex.test(trimmed)) {
          results.push({ transcriptTitle: tr.title, snippet: trimmed });
          if (results.length >= 12) return results;
        }
      }
    }
    return results;
  }, [selectedWord, scopedTranscripts]);

  const handleAddStopwordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customStopwordInput.trim().toLowerCase().replace(/[^a-z\u00C0-\u024F]/g, '');
    if (!cleaned) return;
    onAddStopword(cleaned);
    setCustomStopwordInput('');
    if (selectedWord === cleaned) {
      setSelectedWord(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Analisis Frekuensi Kata
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Menampilkan 10 kata bermakna yang paling sering muncul dengan mengabaikan kata sambung dan kata umum Bahasa Indonesia.
            </p>
          </div>

          <div className="shrink-0">
            <select
              value={scopeTranscriptId}
              onChange={(e) => {
                setScopeTranscriptId(e.target.value);
                setSelectedWord(null);
              }}
              aria-label="Cakupan dokumen analisis kata"
              className="px-3.5 py-2 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            >
              <option value="all">Seluruh Transkrip ({project.transcripts.length})</option>
              {project.transcripts.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Summary Metrics Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
            <p className="text-xs font-medium text-slate-500">Total Kata Terbaca</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {stats.totalRawWords.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
            <p className="text-xs font-medium text-slate-500">Kosakata Unik Bermakna</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {stats.uniqueWordsCount.toLocaleString('id-ID')}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl px-5 py-4">
            <p className="text-xs font-medium text-slate-500">Kata Paling Dominan</p>
            <p className="mt-1 font-display text-2xl font-bold text-blue-700 truncate">
              {stats.topWords[0] ? (
                <>
                  {stats.topWords[0].word}{' '}
                  <span className="text-sm font-normal text-slate-500 font-mono-tabular">
                    ({stats.topWords[0].count}×)
                  </span>
                </>
              ) : (
                '—'
              )}
            </p>
          </div>
        </div>

        {/* Top 10 Table & Visual Bar Distribution */}
        {stats.topWords.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <p className="text-sm text-slate-600">
              Belum ada teks transkrip yang dapat dianalisis. Tambahkan transkrip wawancara terlebih dahulu.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                10 Kata Paling Sering Muncul
              </h2>
              <span className="text-xs text-slate-500">
                Klik baris kata untuk melihat konteks kalimat
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="py-3 pl-6 pr-3 w-14">Peringkat</th>
                    <th className="py-3 px-3 w-44">Kata</th>
                    <th className="py-3 px-3">Proporsi Kemunculan</th>
                    <th className="py-3 px-3 text-right w-28">Frekuensi</th>
                    <th className="py-3 pl-3 pr-6 text-right w-24">Persentase</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {stats.topWords.map((item, idx) => {
                    const widthPct = Math.max(6, Math.round((item.count / maxCount) * 100));
                    const isSelected = selectedWord === item.word;

                    return (
                      <tr
                        key={item.word}
                        onClick={() => setSelectedWord(isSelected ? null : item.word)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3.5 pl-6 pr-3 font-mono-tabular text-xs text-slate-500">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-slate-900 capitalize">
                          {item.word}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="w-full max-w-md h-2.5 bg-slate-100 rounded-sm overflow-hidden">
                            <div
                              className="h-full bg-blue-700 rounded-sm transition-all duration-300"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono-tabular font-medium text-slate-900">
                          {item.count.toLocaleString('id-ID')}
                        </td>
                        <td className="py-3.5 pl-3 pr-6 text-right font-mono-tabular text-slate-600">
                          {item.percentage.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Contextual Concordance Drawer */}
        {selectedWord && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Konteks Kemunculan Kata “<span className="text-blue-700">{selectedWord}</span>”
              </h3>
              <button
                type="button"
                onClick={() => setSelectedWord(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
                aria-label="Tutup konteks kata"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {wordSnippets.length === 0 ? (
                <p className="p-6 text-xs text-slate-500">Tidak ditemukan cuplikan kalimat.</p>
              ) : (
                wordSnippets.map((item, i) => (
                  <div key={i} className="px-6 py-3.5 space-y-1">
                    <p className="text-xs font-medium text-slate-500">{item.transcriptTitle}</p>
                    <p className="text-sm text-slate-800 leading-relaxed">{item.snippet}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Stopwords Management Panel */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowStopwordsPanel((prev) => !prev)}
            className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition-colors"
          >
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Daftar Kata Diabaikan (Stopwords Bahasa Indonesia)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {INDONESIAN_STOPWORDS.length} kata sambung bawaan + {project.customStopwords.length} kata tambahan proyek
              </p>
            </div>
            {showStopwordsPanel ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {showStopwordsPanel && (
            <div className="px-6 py-5 border-t border-slate-200 space-y-4">
              <form onSubmit={handleAddStopwordSubmit} className="flex gap-2 max-w-md">
                <input
                  type="text"
                  value={customStopwordInput}
                  onChange={(e) => setCustomStopwordInput(e.target.value)}
                  placeholder="Tambah kata yang ingin diabaikan..."
                  className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={!customStopwordInput.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Abaikan Kata
                </button>
              </form>

              {project.customStopwords.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-slate-700 mb-2">Kata Tambahan Proyek:</p>
                  <div className="flex flex-wrap gap-2">
                    {project.customStopwords.map((w) => (
                      <span
                        key={w}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs text-slate-800 bg-slate-100 border border-slate-200 rounded-md"
                      >
                        {w}
                        <button
                          type="button"
                          onClick={() => onRemoveStopword(w)}
                          className="text-slate-400 hover:text-rose-600"
                          aria-label={`Hapus ${w} dari daftar kata diabaikan`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-slate-700 mb-1.5">
                  Kata Sambung & Umum Bawaan yang Diabaikan:
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {INDONESIAN_STOPWORDS.join(', ')}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
