import React from 'react';
import { getColorPalette } from '../data/defaultData';
import { Project } from '../types/qualitative';
import { computeWordFrequency } from '../utils/textAnalysis';

interface PrintReportProps {
  project: Project;
  includeTranscriptText?: boolean;
}

export const PrintReport: React.FC<PrintReportProps> = ({
  project,
  includeTranscriptText = false,
}) => {
  const codeMap = new Map(project.codes.map((c) => [c.id, c]));
  const transcriptMap = new Map(project.transcripts.map((t) => [t.id, t]));
  const validSegments = project.segments.filter(
    (s) => codeMap.has(s.codeId) && transcriptMap.has(s.transcriptId)
  );
  const wordStats = computeWordFrequency(project.transcripts, project.customStopwords, 10);
  const printDate = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="print-only text-slate-900 bg-white">
      {/* Header Laporan */}
      <header className="pb-4 border-b-2 border-slate-900 mb-6">
        <p className="text-xs font-semibold text-slate-500">
          {includeTranscriptText && project.transcripts.length === 1
            ? `Cetak Transkrip · ${project.name} · NalarKual`
            : 'Laporan Analisis Data Kualitatif · NalarKual'}
        </p>
        <h1 className="font-display text-2xl font-bold text-slate-900 mt-1">
          {includeTranscriptText && project.transcripts.length === 1
            ? project.transcripts[0].title
            : project.name}
        </h1>
        {includeTranscriptText && project.transcripts.length === 1 ? (
          <p className="text-sm text-slate-700 mt-1">
            {[project.transcripts[0].roleOrContext, project.transcripts[0].dateLabel]
              .filter(Boolean)
              .join(' · ')}
          </p>
        ) : (
          project.description && (
            <p className="text-sm text-slate-700 mt-1">{project.description}</p>
          )
        )}
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
          <span>Tanggal Cetak: {printDate}</span>
          <span>·</span>
          <span>Total Transkrip: {project.transcripts.length}</span>
          <span>·</span>
          <span>Total Kategori: {project.codes.length}</span>
          <span>·</span>
          <span>Total Kutipan Terkode: {validSegments.length}</span>
        </div>
      </header>

      {/* Ringkasan Codebook */}
      <section className="mb-8 print-break-inside-avoid">
        <h2 className="font-display text-base font-bold text-slate-900 mb-3">
          1. Ringkasan Codebook Kategori
        </h2>
        <table className="w-full text-left border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="py-2 px-3 border border-slate-300">Kategori</th>
              <th className="py-2 px-3 border border-slate-300">Keterangan</th>
              <th className="py-2 px-3 border border-slate-300 text-right w-28">Jumlah Kutipan</th>
            </tr>
          </thead>
          <tbody>
            {project.codes.map((code) => {
              const count = validSegments.filter((s) => s.codeId === code.id).length;
              const palette = getColorPalette(code.colorId);
              return (
                <tr key={code.id}>
                  <td className="py-2 px-3 border border-slate-300 font-semibold">
                    <span
                      className="inline-block w-2.5 h-2.5 mr-2 align-middle border"
                      style={{ backgroundColor: palette.bg, borderColor: palette.swatch }}
                    />
                    {code.name}
                  </td>
                  <td className="py-2 px-3 border border-slate-300 text-slate-600">
                    {code.description || '—'}
                  </td>
                  <td className="py-2 px-3 border border-slate-300 text-right font-mono-tabular">
                    {count}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Rekap Kutipan per Tema */}
      <section className="mb-8">
        <h2 className="font-display text-base font-bold text-slate-900 mb-4">
          2. Rekap Kutipan Berdasarkan Tema
        </h2>
        {validSegments.length === 0 ? (
          <p className="text-xs text-slate-500 italic">
            Belum ada kutipan yang dikode pada dokumen ini.
          </p>
        ) : (
          project.codes.map((code) => {
            const items = validSegments.filter((s) => s.codeId === code.id);
            if (items.length === 0) return null;

            return (
              <div key={code.id} className="mb-6">
                <h3 className="text-sm font-bold text-slate-900 pb-1.5 border-b border-slate-300 mb-3">
                  {code.name} ({items.length} kutipan)
                </h3>
                <div className="space-y-3">
                  {items.map((seg) => {
                    const tr = transcriptMap.get(seg.transcriptId);
                    return (
                      <div
                        key={seg.id}
                        className="p-3 border border-slate-200 rounded print-break-inside-avoid"
                      >
                        <p className="text-xs font-semibold text-slate-700 mb-1">
                          Narasumber: {tr?.title}
                          {tr?.roleOrContext ? ` (${tr.roleOrContext})` : ''}
                        </p>
                        <p className="text-xs leading-relaxed text-slate-900">“{seg.text}”</p>
                        {seg.memo && (
                          <p className="mt-1.5 text-[11px] text-slate-600">
                            Catatan: {seg.memo}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Top 10 Frekuensi Kata */}
      <section className="mb-8 print-break-inside-avoid">
        <h2 className="font-display text-base font-bold text-slate-900 mb-3">
          3. 10 Kata Paling Sering Muncul
        </h2>
        <table className="w-full text-left border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="py-2 px-3 border border-slate-300 w-16">No</th>
              <th className="py-2 px-3 border border-slate-300">Kata</th>
              <th className="py-2 px-3 border border-slate-300 text-right w-28">Frekuensi</th>
              <th className="py-2 px-3 border border-slate-300 text-right w-28">Persentase</th>
            </tr>
          </thead>
          <tbody>
            {wordStats.topWords.map((item, idx) => (
              <tr key={item.word}>
                <td className="py-1.5 px-3 border border-slate-300 font-mono-tabular">
                  {idx + 1}
                </td>
                <td className="py-1.5 px-3 border border-slate-300 font-medium capitalize">
                  {item.word}
                </td>
                <td className="py-1.5 px-3 border border-slate-300 text-right font-mono-tabular">
                  {item.count}
                </td>
                <td className="py-1.5 px-3 border border-slate-300 text-right font-mono-tabular">
                  {item.percentage.toFixed(1)}%
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Naskah Transkrip (ketika mencetak transkrip tertentu) */}
      {includeTranscriptText && project.transcripts.length > 0 && (
        <section>
          <h2 className="font-display text-base font-bold text-slate-900 mb-4">
            4. Naskah Transkrip
          </h2>
          <div className="space-y-6">
            {project.transcripts.map((tr) => (
              <div key={tr.id} className="space-y-2">
                {project.transcripts.length > 1 && (
                  <h3 className="text-sm font-bold text-slate-900 pb-1 border-b border-slate-300">
                    {tr.title}
                    {tr.roleOrContext ? ` — ${tr.roleOrContext}` : ''}
                  </h3>
                )}
                <div className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
                  {tr.content}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
