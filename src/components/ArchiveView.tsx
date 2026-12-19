import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  FileText,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { getColorPalette } from '../data/defaultData';
import { Project, Transcript } from '../types/qualitative';
import { countWords } from '../utils/textAnalysis';

interface ArchiveViewProps {
  project: Project;
  onUnarchiveTranscript: (transcriptId: string) => void;
  onDeleteTranscript: (transcriptId: string) => void;
  onPrintTranscript: (transcriptId: string) => void;
  onOpenTranscript: (transcriptId: string) => void;
}

export const ArchiveView: React.FC<ArchiveViewProps> = ({
  project,
  onUnarchiveTranscript,
  onDeleteTranscript,
  onPrintTranscript,
  onOpenTranscript,
}) => {
  const [query, setQuery] = useState('');
  const [confirmTrashId, setConfirmTrashId] = useState<string | null>(null);

  const codeMap = useMemo(
    () => new Map(project.codes.map((c) => [c.id, c])),
    [project.codes]
  );

  const quoteCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const seg of project.segments) {
      if (codeMap.has(seg.codeId)) {
        map.set(seg.transcriptId, (map.get(seg.transcriptId) ?? 0) + 1);
      }
    }
    return map;
  }, [project.segments, codeMap]);

  const archivedTranscripts: Transcript[] = useMemo(() => {
    const base = project.transcripts
      .filter((t) => Boolean(t.archivedAt))
      .sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.roleOrContext ?? '').toLowerCase().includes(q) ||
        t.content.toLowerCase().includes(q)
    );
  }, [project.transcripts, query]);

  const totalArchived = project.transcripts.filter((t) => Boolean(t.archivedAt)).length;

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Arsip Dokumen
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Dokumen transkrip yang disimpan rapi di luar daftar utama tanpa menghapus isinya.
            </p>
          </div>
          <p className="text-xs text-slate-500 font-mono-tabular">
            {totalArchived} dokumen diarsipkan
          </p>
        </div>

        {totalArchived > 0 && (
          <div className="relative max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari di arsip..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
            />
          </div>
        )}

        {archivedTranscripts.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <Archive className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              {totalArchived === 0 ? 'Arsip Masih Kosong' : 'Tidak Ada Hasil Pencarian'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
              {totalArchived === 0
                ? 'Tekan-tahan dokumen transkrip di Ruang Coding lalu pilih ikon Arsip untuk menyimpannya di sini.'
                : 'Coba kata kunci lain untuk menemukan dokumen yang diarsipkan.'}
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
            {archivedTranscripts.map((tr) => {
              const tags = (tr.tagIds ?? [])
                .map((id) => codeMap.get(id))
                .filter((c): c is NonNullable<typeof c> => Boolean(c));
              const archiveDate = tr.archivedAt
                ? new Date(tr.archivedAt).toLocaleDateString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })
                : '';
              const isConfirming = confirmTrashId === tr.id;

              return (
                <div key={tr.id} className="p-5 hover:bg-slate-50/70 transition-colors space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                        <button
                          type="button"
                          onClick={() => onOpenTranscript(tr.id)}
                          className="text-sm font-semibold text-slate-900 hover:text-blue-700 truncate text-left"
                        >
                          {tr.title}
                        </button>
                      </div>
                      <p className="pl-6 text-xs text-slate-500 font-mono-tabular">
                        {[
                          tr.roleOrContext || 'Transkrip',
                          `${countWords(tr.content).toLocaleString('id-ID')} kata`,
                          `${quoteCounts.get(tr.id) ?? 0} kutipan`,
                          archiveDate ? `Diarsipkan ${archiveDate}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      {tags.length > 0 && (
                        <div className="pl-6 flex flex-wrap items-center gap-2 pt-1">
                          {tags.map((t) => {
                            const p = getColorPalette(t.colorId);
                            return (
                              <span
                                key={t.id}
                                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700"
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-sm border shrink-0"
                                  style={{ backgroundColor: p.bg, borderColor: p.swatch }}
                                />
                                {t.name}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUnarchiveTranscript(tr.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        Keluarkan
                      </button>
                      <button
                        type="button"
                        onClick={() => onPrintTranscript(tr.id)}
                        className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors"
                        title="Cetak transkrip ini"
                        aria-label={`Cetak ${tr.title}`}
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmTrashId(isConfirming ? null : tr.id)}
                        className="p-2 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                        title="Buang ke Sampah"
                        aria-label={`Buang ${tr.title} ke Sampah`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isConfirming && (
                    <div className="ml-6 p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-2 max-w-md">
                      <span className="text-xs text-rose-900">
                        Pindahkan dokumen ini ke Tempat Sampah?
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmTrashId(null)}
                          className="px-2 py-1 text-xs text-slate-700 hover:bg-white rounded"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTranscript(tr.id);
                            setConfirmTrashId(null);
                          }}
                          className="px-2 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded"
                        >
                          Buang
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
