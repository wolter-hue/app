import React, { useState } from 'react';
import { FileText, Folder, RotateCcw, Trash2 } from 'lucide-react';
import { TRASH_RETENTION_DAYS, getRemainingTrashDays } from '../firebase/firestoreService';
import { Project, TrashedTranscriptItem } from '../types/qualitative';

interface TrashViewProps {
  trashedProjects: Project[];
  trashedTranscripts: TrashedTranscriptItem[];
  onRestoreProject: (projectId: string) => void;
  onPermanentDeleteProject: (projectId: string) => void;
  onRestoreTranscript: (projectId: string, transcriptId: string) => void;
  onPermanentDeleteTranscript: (projectId: string, transcriptId: string) => void;
  onEmptyTrash: () => void;
}

export const TrashView: React.FC<TrashViewProps> = ({
  trashedProjects,
  trashedTranscripts,
  onRestoreProject,
  onPermanentDeleteProject,
  onRestoreTranscript,
  onPermanentDeleteTranscript,
  onEmptyTrash,
}) => {
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [confirmEmptyAll, setConfirmEmptyAll] = useState(false);

  const totalItems = trashedProjects.length + trashedTranscripts.length;

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Tempat Sampah
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Proyek dan transkrip yang dihapus disimpan selama{' '}
              <strong className="font-semibold text-slate-800">{TRASH_RETENTION_DAYS} hari</strong>{' '}
              agar masih dapat dipulihkan, lalu akan terhapus permanen secara otomatis.
            </p>
          </div>

          {totalItems > 0 && (
            <div className="shrink-0">
              {confirmEmptyAll ? (
                <div className="inline-flex items-center gap-2 bg-rose-50 border border-rose-200 px-3 py-1.5 rounded-lg">
                  <span className="text-xs text-rose-900 font-medium">
                    Hapus permanen semua ({totalItems})?
                  </span>
                  <button
                    type="button"
                    onClick={() => setConfirmEmptyAll(false)}
                    className="px-2 py-1 text-xs text-slate-700 hover:bg-white rounded"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onEmptyTrash();
                      setConfirmEmptyAll(false);
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded"
                  >
                    Kosongkan
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmEmptyAll(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Kosongkan Sampah
                </button>
              )}
            </div>
          )}
        </div>

        {totalItems === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <Trash2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Tempat Sampah Kosong
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
              Belum ada proyek atau transkrip yang dihapus. Item yang Anda hapus akan berada di sini selama 30 hari sebelum hilang permanen otomatis.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Trashed Projects */}
            {trashedProjects.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Proyek Penelitian ({trashedProjects.length})
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {trashedProjects.map((proj) => {
                    const daysLeft = getRemainingTrashDays(proj.deletedAt);
                    const deletedDate = proj.deletedAt
                      ? new Date(proj.deletedAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '—';
                    const key = `proj-${proj.id}`;
                    const isConfirming = confirmKey === key;

                    return (
                      <div
                        key={proj.id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <Folder className="w-4 h-4 text-slate-400 shrink-0" />
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {proj.name}
                            </p>
                          </div>
                          <div className="mt-1 pl-6.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>Dihapus {deletedDate}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-amber-700 font-medium">
                              Hilang otomatis dalam {daysLeft} hari
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onRestoreProject(proj.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Pulihkan
                          </button>

                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg">
                              <button
                                type="button"
                                onClick={() => setConfirmKey(null)}
                                className="px-2 py-0.5 text-xs text-slate-700 hover:bg-white rounded"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onPermanentDeleteProject(proj.id);
                                  setConfirmKey(null);
                                }}
                                className="px-2 py-0.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded"
                              >
                                Ya, Hapus
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmKey(key)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus Permanen
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Trashed Transcripts */}
            {trashedTranscripts.length > 0 && (
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-slate-900">
                    Dokumen Transkrip ({trashedTranscripts.length})
                  </h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {trashedTranscripts.map((item) => {
                    const daysLeft = getRemainingTrashDays(item.transcript.deletedAt);
                    const deletedDate = item.transcript.deletedAt
                      ? new Date(item.transcript.deletedAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '—';
                    const key = `tr-${item.transcript.id}`;
                    const isConfirming = confirmKey === key;

                    return (
                      <div
                        key={item.transcript.id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2.5">
                            <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {item.transcript.title}
                            </p>
                          </div>
                          <div className="mt-1 pl-6.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>Proyek: {item.projectName}</span>
                            <span aria-hidden="true">·</span>
                            <span>Dihapus {deletedDate}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-amber-700 font-medium">
                              Hilang otomatis dalam {daysLeft} hari
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onRestoreTranscript(item.projectId, item.transcript.id)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Pulihkan
                          </button>

                          {isConfirming ? (
                            <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg">
                              <button
                                type="button"
                                onClick={() => setConfirmKey(null)}
                                className="px-2 py-0.5 text-xs text-slate-700 hover:bg-white rounded"
                              >
                                Batal
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onPermanentDeleteTranscript(
                                    item.projectId,
                                    item.transcript.id
                                  );
                                  setConfirmKey(null);
                                }}
                                className="px-2 py-0.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded"
                              >
                                Ya, Hapus
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmKey(key)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus Permanen
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
