import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Project } from '../types/qualitative';

interface ProjectModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialProject?: Project | null;
  onClose: () => void;
  onSave: (name: string, description: string, includeStarterCodes?: boolean) => void;
}

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  mode,
  initialProject,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [includeStarterCodes, setIncludeStarterCodes] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      if (mode === 'edit' && initialProject) {
        setName(initialProject.name);
        setDescription(initialProject.description);
      } else {
        setName('');
        setDescription('');
        setIncludeStarterCodes(true);
      }
      setError('');
    }
  }, [isOpen, mode, initialProject]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Nama proyek wajib diisi.');
      return;
    }
    onSave(trimmed, description.trim(), mode === 'create' ? includeStarterCodes : undefined);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="project-modal-title" className="font-display text-lg font-semibold text-slate-900">
            {mode === 'create' ? 'Buat Proyek Penelitian Baru' : 'Ubah Informasi Proyek'}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="project-name-input" className="block text-sm font-medium text-slate-800 mb-1.5">
              Nama Proyek
            </label>
            <input
              id="project-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Misal: Studi Pengalaman Pengguna Layanan Publik"
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              autoFocus
            />
            {error && <p className="mt-1.5 text-xs text-rose-600">{error}</p>}
          </div>

          <div>
            <label htmlFor="project-desc-input" className="block text-sm font-medium text-slate-800 mb-1.5">
              Deskripsi Singkat <span className="text-slate-400 font-normal">(opsional)</span>
            </label>
            <textarea
              id="project-desc-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tujuan penelitian, fokus pertanyaan, atau lingkup narasumber..."
              className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-y"
            />
          </div>

          {mode === 'create' && (
            <label className="flex items-start gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
              <input
                type="checkbox"
                checked={includeStarterCodes}
                onChange={(e) => setIncludeStarterCodes(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span className="text-sm text-slate-700 leading-snug">
                Sertakan 3 kategori awal di Codebook (<span className="font-medium text-slate-900">Kendala</span>,{' '}
                <span className="font-medium text-slate-900">Solusi</span>,{' '}
                <span className="font-medium text-slate-900">Harapan</span>)
              </span>
            </label>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {mode === 'create' ? 'Buat Proyek' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
