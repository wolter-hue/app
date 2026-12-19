import React, { useEffect, useRef, useState } from 'react';
import { FileText, Loader2, Upload, X } from 'lucide-react';
import { Transcript } from '../types/qualitative';
import {
  SUPPORTED_DOCUMENT_ACCEPT,
  extractDocumentFromFile,
} from '../utils/documentImport';
import { countWords } from '../utils/textAnalysis';

interface TranscriptModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialTranscript?: Transcript | null;
  hasExistingSegments?: boolean;
  onClose: () => void;
  onSave: (data: { title: string; roleOrContext: string; dateLabel: string; content: string }) => void;
}

export const TranscriptModal: React.FC<TranscriptModalProps> = ({
  isOpen,
  mode,
  initialTranscript,
  hasExistingSegments = false,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [roleOrContext, setRoleOrContext] = useState('');
  const [dateLabel, setDateLabel] = useState('');
  const [content, setContent] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && initialTranscript) {
        setTitle(initialTranscript.title);
        setRoleOrContext(initialTranscript.roleOrContext ?? '');
        setDateLabel(initialTranscript.dateLabel ?? '');
        setContent(initialTranscript.content);
      } else {
        const today = new Date().toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
        setTitle('');
        setRoleOrContext('');
        setDateLabel(today);
        setContent('');
      }
      setUploadedFileName('');
      setIsReadingFile(false);
      setIsDraggingFile(false);
      setNotice('');
      setError('');
    }
  }, [isOpen, mode, initialTranscript]);

  if (!isOpen) return null;

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setIsReadingFile(true);
    setError('');
    setNotice('');

    try {
      const parsed = await extractDocumentFromFile(file);
      setContent(parsed.content);
      setUploadedFileName(`${parsed.fileName} (${parsed.detectedFormat})`);
      if (!title.trim()) {
        setTitle(parsed.title);
      }
      if (parsed.wasTruncated) {
        setNotice(
          'Dokumen sangat panjang sehingga dipotong otomatis pada batas 900.000 karakter per transkrip.'
        );
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Gagal membaca dokumen. Pastikan berkas tidak rusak.';
      setError(message);
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleFileChange(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Judul dokumen atau nama narasumber wajib diisi.');
      return;
    }
    if (!content.trim()) {
      setError('Isi teks transkrip wawancara tidak boleh kosong.');
      return;
    }

    onSave({
      title: title.trim(),
      roleOrContext: roleOrContext.trim(),
      dateLabel: dateLabel.trim(),
      content: content.replace(/\r\n/g, '\n'),
    });
    onClose();
  };

  const wordTotal = countWords(content);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transcript-modal-title"
    >
      <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <h2 id="transcript-modal-title" className="font-display text-lg font-semibold text-slate-900">
            {mode === 'create' ? 'Tambah Transkrip / Dokumen' : 'Ubah Transkrip / Dokumen'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tr-title" className="block text-sm font-medium text-slate-800 mb-1.5">
                Nama Narasumber / Judul Dokumen
              </label>
              <input
                id="tr-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Misal: Ibu Ratna — Kepala Puskesmas"
                className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tr-role" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Keterangan / Lokasi
                </label>
                <input
                  id="tr-role"
                  type="text"
                  value={roleOrContext}
                  onChange={(e) => setRoleOrContext(e.target.value)}
                  placeholder="Misal: FGD Sesi 1"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label htmlFor="tr-date" className="block text-sm font-medium text-slate-800 mb-1.5">
                  Tanggal
                </label>
                <input
                  id="tr-date"
                  type="text"
                  value={dateLabel}
                  onChange={(e) => setDateLabel(e.target.value)}
                  placeholder="15 Nov 2026"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="tr-content" className="text-sm font-medium text-slate-800">
                Isi Teks Dokumen / Wawancara
              </label>
              <div className="flex items-center gap-2">
                {uploadedFileName && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 max-w-[210px] truncate">
                    <FileText className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                    <span className="truncate">{uploadedFileName}</span>
                  </span>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={SUPPORTED_DOCUMENT_ACCEPT}
                  className="hidden"
                  onChange={(e) => {
                    void handleFileChange(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={isReadingFile}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  {isReadingFile ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {isReadingFile ? 'Membaca...' : 'Unggah Dokumen'}
                </button>
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDrop}
              className={`rounded-lg transition-colors ${
                isDraggingFile ? 'ring-2 ring-blue-600 bg-blue-50/40' : ''
              }`}
            >
              <textarea
                id="tr-content"
                rows={11}
                value={content}
                onChange={(e) => {
                  setContent(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Tempelkan teks di sini, tarik & lepas berkas, atau klik Unggah Dokumen (.docx, .pdf, .txt, .md, .rtf, .csv, .xlsx, .html)..."
                className="w-full px-3.5 py-3 text-sm leading-relaxed text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 font-sans"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-xs text-slate-500">
              <span>Mendukung .docx, .pdf, .txt, .md, .rtf, .csv, .xlsx, .html, .json</span>
              <span className="font-mono-tabular">{wordTotal.toLocaleString('id-ID')} kata</span>
            </div>
          </div>

          {notice && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 leading-relaxed">
              {notice}
            </div>
          )}

          {mode === 'edit' && hasExistingSegments && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 leading-relaxed">
              Catatan: Jika Anda mengubah teks transkrip yang sudah memiliki highlight, posisi kode yang teksnya berubah akan disesuaikan ulang secara otomatis jika masih ditemukan, atau dihapus jika kutipan aslinya sudah tidak ada.
            </div>
          )}

          {error && <p className="text-xs text-rose-600 font-medium">{error}</p>}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isReadingFile}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap"
            >
              {mode === 'create' ? 'Simpan Dokumen' : 'Perbarui Dokumen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
