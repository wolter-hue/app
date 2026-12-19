import React, { useEffect, useState } from 'react';
import { User, updateProfile } from 'firebase/auth';
import {
  Archive,
  Check,
  FileText,
  FolderOpen,
  Highlighter,
  Loader2,
  LogOut,
  Mail,
  ShieldCheck,
  Tag,
  Trash2,
} from 'lucide-react';
import { updateUserPrivateDisplayName } from '../firebase/firestoreService';
import { Project } from '../types/qualitative';

interface ProfileViewProps {
  user: User;
  projects: Project[];
  activeProject: Project | null;
  trashedCount: number;
  onSignOut: () => Promise<void>;
  onProfileUpdated: (displayName: string) => void;
  onNotify: (message: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  projects,
  activeProject,
  trashedCount,
  onSignOut,
  onProfileUpdated,
  onNotify,
}) => {
  const [displayName, setDisplayName] = useState(
    user.displayName || user.email?.split('@')[0] || ''
  );
  const [isSaving, setIsSaving] = useState(false);
  const [savedJustNow, setSavedJustNow] = useState(false);

  useEffect(() => {
    setDisplayName(user.displayName || user.email?.split('@')[0] || '');
  }, [user.displayName, user.email]);

  const initialName = user.displayName || user.email?.split('@')[0] || '';
  const isDirty = displayName.trim() !== '' && displayName.trim() !== initialName;

  const initials = (user.displayName || user.email || 'U')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const providerLabel = user.providerData.some((p) => p.providerId === 'google.com')
    ? 'Akun Google'
    : 'Email & Kata Sandi';

  const joinedLabel = user.metadata.creationTime
    ? new Date(user.metadata.creationTime).toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  const activeDocsCount = (activeProject?.transcripts ?? []).filter((t) => !t.archivedAt).length;
  const archivedDocsCount = (activeProject?.transcripts ?? []).filter((t) =>
    Boolean(t.archivedAt)
  ).length;
  const tagsCount = activeProject?.codes.length ?? 0;
  const validCodeIds = new Set((activeProject?.codes ?? []).map((c) => c.id));
  const quotesCount = (activeProject?.segments ?? []).filter((s) =>
    validCodeIds.has(s.codeId)
  ).length;

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayName.trim().slice(0, 120);
    if (!trimmed || isSaving) return;

    setIsSaving(true);
    try {
      await updateProfile(user, { displayName: trimmed });
      await updateUserPrivateDisplayName(user.uid, trimmed);
      onProfileUpdated(trimmed);
      setSavedJustNow(true);
      onNotify('Nama profil berhasil diperbarui.');
      window.setTimeout(() => setSavedJustNow(false), 2200);
    } catch {
      onNotify('Gagal menyimpan nama profil. Silakan coba lagi.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-6 py-6 sm:py-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Account Header Card */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="flex items-center gap-4 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={initialName || 'Avatar profil'}
                  className="w-16 h-16 rounded-full object-cover border border-slate-200 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-slate-900 text-white font-display text-xl font-bold flex items-center justify-center shrink-0">
                  {initials || 'P'}
                </div>
              )}

              <div className="min-w-0">
                <h1 className="font-display text-xl font-bold text-slate-900 truncate">
                  {initialName || 'Peneliti'}
                </h1>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-600 truncate">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    {providerLabel}
                  </span>
                  {joinedLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Bergabung {joinedLabel}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar dari Akun
            </button>
          </div>
        </section>

        {/* Edit Profile Form */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Informasi Akun
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nama tampilan digunakan di navigasi atas dan laporan proyek Anda.
            </p>
          </div>

          <form onSubmit={(e) => void handleSaveName(e)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Nama Tampilan
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={120}
                  placeholder="Nama Anda..."
                  className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-email"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Email Akun
                </label>
                <input
                  id="profile-email"
                  type="email"
                  value={user.email ?? ''}
                  disabled
                  className="w-full px-3 py-2 text-sm text-slate-500 bg-slate-50 border border-slate-200 rounded-lg cursor-not-allowed"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="submit"
                disabled={isSaving || !isDirty}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-lg transition-colors whitespace-nowrap"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : savedJustNow ? (
                  <Check className="w-3.5 h-3.5" />
                ) : null}
                <span>
                  {isSaving ? 'Menyimpan...' : savedJustNow ? 'Tersimpan' : 'Simpan Nama'}
                </span>
              </button>
            </div>
          </form>
        </section>

        {/* Workspace Summary */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 shadow-xs space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Ringkasan Ruang Kerja
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {activeProject
                ? `Statistik untuk proyek aktif "${activeProject.name}".`
                : 'Belum ada proyek aktif yang dipilih.'}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
                <span>Total Proyek</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-xl font-bold text-slate-900">
                {projects.length}
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                <span>Dokumen Aktif</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-xl font-bold text-slate-900">
                {activeDocsCount}
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Highlighter className="w-3.5 h-3.5 text-amber-600" />
                <span>Kutipan Ditandai</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-xl font-bold text-slate-900">
                {quotesCount}
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Tag className="w-3.5 h-3.5 text-emerald-600" />
                <span>Tag / Label</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-xl font-bold text-slate-900">
                {tagsCount}
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Archive className="w-3.5 h-3.5 text-slate-500" />
                <span>Di Arsip</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-xl font-bold text-slate-900">
                {archivedDocsCount}
              </p>
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                <span>Di Sampah</span>
              </div>
              <p className="mt-1.5 font-mono-tabular text-xl font-bold text-slate-900">
                {trashedCount}
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
