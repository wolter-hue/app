import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  Check,
  Edit3,
  FileText,
  Plus,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { CODE_COLORS, getColorPalette } from '../data/defaultData';
import { CodeCategory, Project } from '../types/qualitative';
import { countWords } from '../utils/textAnalysis';

interface TagsViewProps {
  project: Project;
  onAddTag: (name: string, colorId: string, description?: string) => CodeCategory;
  onUpdateTag: (tagId: string, name: string, colorId: string) => void;
  onDeleteTag: (tagId: string) => void;
  onToggleTranscriptTag: (transcriptId: string, tagId: string) => void;
  onOpenTranscript: (transcriptId: string) => void;
  onJumpToSegment: (transcriptId: string, segmentId: string) => void;
  onArchiveTranscript: (transcriptId: string) => void;
}

export const TagsView: React.FC<TagsViewProps> = ({
  project,
  onAddTag,
  onUpdateTag,
  onDeleteTag,
  onToggleTranscriptTag,
  onOpenTranscript,
  onJumpToSegment,
  onArchiveTranscript,
}) => {
  const [selectedTagId, setSelectedTagId] = useState<string | null>(
    project.codes[0]?.id ?? null
  );
  const [newTagName, setNewTagName] = useState('');
  const [newTagColorId, setNewTagColorId] = useState(CODE_COLORS[0].id);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editTagName, setEditTagName] = useState('');
  const [editTagColorId, setEditTagColorId] = useState(CODE_COLORS[0].id);
  const [confirmDeleteTagId, setConfirmDeleteTagId] = useState<string | null>(null);

  const activeSelectedId =
    selectedTagId && project.codes.some((c) => c.id === selectedTagId)
      ? selectedTagId
      : project.codes[0]?.id ?? null;

  const activeTag = project.codes.find((c) => c.id === activeSelectedId) ?? null;

  const docCountByTag = useMemo(() => {
    const map = new Map<string, number>();
    for (const tr of project.transcripts) {
      for (const tid of tr.tagIds ?? []) {
        map.set(tid, (map.get(tid) ?? 0) + 1);
      }
    }
    return map;
  }, [project.transcripts]);

  const quoteCountByTag = useMemo(() => {
    const map = new Map<string, number>();
    const trIds = new Set(project.transcripts.map((t) => t.id));
    for (const seg of project.segments) {
      if (!trIds.has(seg.transcriptId)) continue;
      map.set(seg.codeId, (map.get(seg.codeId) ?? 0) + 1);
    }
    return map;
  }, [project.segments, project.transcripts]);

  const taggedTranscripts = useMemo(() => {
    if (!activeTag) return [];
    return project.transcripts.filter((tr) => (tr.tagIds ?? []).includes(activeTag.id));
  }, [project.transcripts, activeTag]);

  const taggedSegments = useMemo(() => {
    if (!activeTag) return [];
    const trMap = new Map(project.transcripts.map((t) => [t.id, t]));
    return project.segments
      .filter((s) => s.codeId === activeTag.id && trMap.has(s.transcriptId))
      .map((seg) => ({
        seg,
        transcript: trMap.get(seg.transcriptId)!,
      }));
  }, [project.segments, project.transcripts, activeTag]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    const created = onAddTag(trimmed, newTagColorId);
    setSelectedTagId(created.id);
    setNewTagName('');
    const idx = CODE_COLORS.findIndex((c) => c.id === newTagColorId);
    setNewTagColorId(CODE_COLORS[(idx + 1) % CODE_COLORS.length].id);
  };

  const startEdit = (tag: CodeCategory) => {
    setEditingTagId(tag.id);
    setEditTagName(tag.name);
    setEditTagColorId(tag.colorId);
    setConfirmDeleteTagId(null);
  };

  const saveEdit = (tagId: string) => {
    const trimmed = editTagName.trim();
    if (trimmed) {
      onUpdateTag(tagId, trimmed, editTagColorId);
    }
    setEditingTagId(null);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Tag & Label
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Kelola label untuk mengelompokkan dokumen transkrip maupun warna highlight kutipan.
            </p>
          </div>
          <p className="text-xs text-slate-500 font-mono-tabular">
            {project.codes.length} tag · {project.transcripts.length} dokumen
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Create & List Tags */}
          <div className="lg:col-span-4 space-y-4">
            <form
              onSubmit={handleCreateSubmit}
              className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
            >
              <label
                htmlFor="tags-view-new-input"
                className="block text-xs font-semibold text-slate-800"
              >
                Buat Tag / Label Baru
              </label>
              <div className="flex gap-2">
                <input
                  id="tags-view-new-input"
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Misal: Penting, Selesai, Biaya..."
                  className="flex-1 min-w-0 px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={!newTagName.trim()}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">Pilih warna:</span>
                <div className="flex items-center gap-1.5">
                  {CODE_COLORS.map((c) => {
                    const selected = c.id === newTagColorId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setNewTagColorId(c.id)}
                        style={{ backgroundColor: c.swatch }}
                        title={c.name}
                        aria-label={`Pilih warna ${c.name}`}
                        className={`w-5 h-5 rounded-md flex items-center justify-center transition-transform ${
                          selected
                            ? 'ring-2 ring-offset-2 ring-slate-900 scale-110'
                            : 'hover:scale-105'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </form>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
                <h2 className="text-xs font-semibold text-slate-700">Daftar Tag</h2>
              </div>

              {project.codes.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 leading-relaxed">
                  Belum ada tag. Buat label pertama di atas untuk menandai dokumen atau kalimat.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {project.codes.map((tag) => {
                    const palette = getColorPalette(tag.colorId);
                    const isSelected = activeSelectedId === tag.id;
                    const docCount = docCountByTag.get(tag.id) ?? 0;
                    const qCount = quoteCountByTag.get(tag.id) ?? 0;
                    const isEditing = editingTagId === tag.id;
                    const isConfirming = confirmDeleteTagId === tag.id;

                    return (
                      <div
                        key={tag.id}
                        className={`px-4 py-3 transition-colors ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        {isEditing ? (
                          <div className="space-y-2.5">
                            <input
                              type="text"
                              value={editTagName}
                              onChange={(e) => setEditTagName(e.target.value)}
                              autoFocus
                              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                            />
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1">
                                {CODE_COLORS.map((c) => (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => setEditTagColorId(c.id)}
                                    style={{ backgroundColor: c.swatch }}
                                    className={`w-4 h-4 rounded ${
                                      c.id === editTagColorId
                                        ? 'ring-2 ring-offset-1 ring-slate-900'
                                        : ''
                                    }`}
                                    title={c.name}
                                  />
                                ))}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingTagId(null)}
                                  className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 rounded"
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveEdit(tag.id)}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded"
                                >
                                  Simpan
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedTagId(tag.id)}
                                className="flex-1 min-w-0 text-left flex items-center gap-2.5 focus:outline-none"
                              >
                                <span
                                  className="w-3.5 h-3.5 rounded-sm shrink-0 border"
                                  style={{
                                    backgroundColor: palette.bg,
                                    borderColor: palette.swatch,
                                  }}
                                />
                                <div className="min-w-0">
                                  <p
                                    className={`text-sm font-medium truncate ${
                                      isSelected ? 'text-blue-950' : 'text-slate-900'
                                    }`}
                                  >
                                    {tag.name}
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-mono-tabular">
                                    {docCount} dokumen · {qCount} kutipan
                                  </p>
                                </div>
                              </button>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startEdit(tag)}
                                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded transition-colors"
                                  aria-label={`Ubah tag ${tag.name}`}
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteTagId(isConfirming ? null : tag.id)
                                  }
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                                  aria-label={`Hapus tag ${tag.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {isConfirming && (
                              <div className="mt-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-2">
                                <span className="text-xs text-rose-900">
                                  Hapus tag{qCount > 0 ? ` & ${qCount} kutipan` : ''}?
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteTagId(null)}
                                    className="px-2 py-1 text-xs text-slate-700 hover:bg-white rounded"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteTag(tag.id);
                                      setConfirmDeleteTagId(null);
                                    }}
                                    className="px-2 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded"
                                  >
                                    Hapus
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Assigned Documents & Coded Quotes for Selected Tag */}
          <div className="lg:col-span-8 space-y-5">
            {!activeTag ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                <Tag className="w-9 h-9 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-900">Pilih atau buat tag terlebih dahulu</p>
                <p className="mt-1 text-xs text-slate-500">
                  Tag bisa dipakai untuk mengelompokkan dokumen transkrip sekaligus menandai kalimat penting di dalamnya.
                </p>
              </div>
            ) : (
              <>
                <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-5 h-5 rounded-md shrink-0 border"
                      style={{
                        backgroundColor: getColorPalette(activeTag.colorId).bg,
                        borderColor: getColorPalette(activeTag.colorId).swatch,
                      }}
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                        {activeTag.name}
                      </h2>
                      <p className="text-xs text-slate-500 font-mono-tabular">
                        {taggedTranscripts.length} dokumen terlabel · {taggedSegments.length} kutipan terkode
                      </p>
                    </div>
                  </div>
                </div>

                {/* Documents with this tag */}
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Dokumen dengan Tag “{activeTag.name}”
                    </h3>
                  </div>
                  {taggedTranscripts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 leading-relaxed">
                      Belum ada dokumen yang dimasukkan ke label ini. Di <strong>Ruang Coding</strong>, tekan-tahan dokumen transkrip lalu klik tombol <strong>Label</strong>.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {taggedTranscripts.map((tr) => (
                        <div
                          key={tr.id}
                          className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                              <button
                                type="button"
                                onClick={() => onOpenTranscript(tr.id)}
                                className="text-sm font-medium text-slate-900 hover:text-blue-700 truncate text-left"
                              >
                                {tr.title}
                              </button>
                            </div>
                            <p className="mt-0.5 pl-6 text-xs text-slate-500 font-mono-tabular">
                              {[tr.roleOrContext, `${countWords(tr.content).toLocaleString('id-ID')} kata`]
                                .filter(Boolean)
                                .join(' · ')}
                              {tr.archivedAt ? ' · Diarsipkan' : ''}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenTranscript(tr.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                            >
                              Buka
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                            {!tr.archivedAt && (
                              <button
                                type="button"
                                onClick={() => onArchiveTranscript(tr.id)}
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg transition-colors"
                                title="Arsipkan dokumen"
                                aria-label={`Arsipkan ${tr.title}`}
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onToggleTranscriptTag(tr.id, activeTag.id)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                              title="Lepas dari tag ini"
                            >
                              <X className="w-3.5 h-3.5" />
                              Lepas
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Highlighted Quotes with this tag */}
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50/70">
                    <h3 className="text-xs font-semibold text-slate-700">
                      Kutipan Highlight “{activeTag.name}”
                    </h3>
                  </div>
                  {taggedSegments.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 leading-relaxed">
                      Belum ada kalimat yang di-highlight dengan warna tag ini. Blok kalimat di dalam transkrip untuk menandainya.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {taggedSegments.map(({ seg, transcript }) => (
                        <div key={seg.id} className="p-5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-slate-600 truncate">
                              {transcript.title}
                              {transcript.roleOrContext ? ` · ${transcript.roleOrContext}` : ''}
                            </p>
                            <button
                              type="button"
                              onClick={() => onJumpToSegment(transcript.id, seg.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                            >
                              Lihat di Teks
                              <ArrowUpRight className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-sm text-slate-900 leading-relaxed">“{seg.text}”</p>
                          {seg.memo && (
                            <p className="text-xs text-slate-500 italic">Catatan: {seg.memo}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
