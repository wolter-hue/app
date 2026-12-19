import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import {
  ChevronDown,
  Database,
  Download,
  Edit3,
  FolderPlus,
  LogOut,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { ArchiveView } from './components/ArchiveView';
import { AuthScreen } from './components/AuthScreen';
import { CodingWorkspace } from './components/CodingWorkspace';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrintReport } from './components/PrintReport';
import { ProfileView } from './components/ProfileView';
import { ProjectModal } from './components/ProjectModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RecapView } from './components/RecapView';
import { TagsView } from './components/TagsView';
import { TranscriptModal } from './components/TranscriptModal';
import { TrashView } from './components/TrashView';
import { WordFrequencyView } from './components/WordFrequencyView';
import { CODE_COLORS, createInitialDemoProject } from './data/defaultData';
import { auth } from './firebase/client';
import {
  createFullProjectBatch,
  createSegmentDoc,
  createTranscriptDoc,
  deleteSegmentDoc,
  ensureUserPrivateProfile,
  fetchAllTrashedTranscripts,
  fetchProjectContentsWithCleanup,
  fetchUserProjectsWithCleanup,
  moveProjectToTrashDoc,
  moveTranscriptToTrashDoc,
  permanentlyDeleteProjectDocs,
  permanentlyDeleteTranscriptDocs,
  restoreProjectFromTrashDoc,
  restoreTranscriptFromTrashDoc,
  setTranscriptArchiveDoc,
  updateProjectFields,
  updateSegmentDoc,
  updateTranscriptDoc,
  updateTranscriptTagsDoc,
} from './firebase/firestoreService';
import {
  CodeCategory,
  CodedSegment,
  Project,
  Transcript,
  TrashedTranscriptItem,
  WorkspaceTab,
} from './types/qualitative';
import { extractDocumentFromFile } from './utils/documentImport';
import { generateId, loadAppState } from './utils/storage';
import { exportRecapToCSV } from './utils/textAnalysis';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [projects, setProjects] = useState<Project[]>([]);
  const [trashedProjects, setTrashedProjects] = useState<Project[]>([]);
  const [trashedTranscripts, setTrashedTranscripts] = useState<TrashedTranscriptItem[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeTranscriptId, setActiveTranscriptId] = useState<string | null>(null);
  const [loadedProjectIds, setLoadedProjectIds] = useState<Set<string>>(new Set());

  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [loadingProjectContent, setLoadingProjectContent] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('coding');
  const [isReaderOpen, setIsReaderOpen] = useState(false);
  const [startInEditMode, setStartInEditMode] = useState(false);
  const [highlightSegmentId, setHighlightSegmentId] = useState<string | null>(null);

  // Dropdowns & Modals
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [confirmTrashProjectId, setConfirmTrashProjectId] = useState<string | null>(null);
  const projectMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const importJsonInputRef = useRef<HTMLInputElement>(null);

  const [projectModal, setProjectModal] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
  }>({ isOpen: false, mode: 'create' });

  const [transcriptModal, setTranscriptModal] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    transcript: Transcript | null;
  }>({ isOpen: false, mode: 'create', transcript: null });

  const [isImportingFiles, setIsImportingFiles] = useState(false);
  const [printScopeIds, setPrintScopeIds] = useState<string[] | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [displayNameOverride, setDisplayNameOverride] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (projectMenuRef.current && !projectMenuRef.current.contains(e.target as Node)) {
        setIsProjectMenuOpen(false);
        setConfirmTrashProjectId(null);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Load user's private Firestore projects once verified
  const loadWorkspaceData = useCallback(
    async (uid: string, currentUser: User) => {
      setLoadingWorkspace(true);
      try {
        await ensureUserPrivateProfile(currentUser);
        const {
          activeProjects,
          trashedProjects: trashedProjList,
          purgedCount,
        } = await fetchUserProjectsWithCleanup(uid);

        const trashedTrList = await fetchAllTrashedTranscripts(uid, activeProjects);

        setProjects(activeProjects);
        setTrashedProjects(trashedProjList);
        setTrashedTranscripts(trashedTrList);
        setLoadedProjectIds(new Set());

        const firstProj = activeProjects[0] ?? null;
        setActiveProjectId(firstProj?.id ?? null);
        setActiveTranscriptId(null);

        if (purgedCount > 0) {
          showToast(
            `${purgedCount} item di Tempat Sampah melewati batas 30 hari dan telah dihapus permanen.`
          );
        }
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (!authReady || !user) {
      setProjects([]);
      setTrashedProjects([]);
      setTrashedTranscripts([]);
      setActiveProjectId(null);
      setActiveTranscriptId(null);
      setLoadedProjectIds(new Set());
      return;
    }

    void loadWorkspaceData(user.uid, user);
  }, [authReady, user, loadWorkspaceData]);

  // Lazy-load transcripts and coded segments when switching active project
  useEffect(() => {
    if (!user || !activeProjectId) return;
    if (loadedProjectIds.has(activeProjectId)) return;

    let cancelled = false;
    const loadContents = async () => {
      setLoadingProjectContent(true);
      try {
        const {
          transcripts,
          segments,
          purgedCount,
        } = await fetchProjectContentsWithCleanup(user.uid, activeProjectId);
        if (cancelled) return;

        setProjects((prev) =>
          prev.map((p) =>
            p.id === activeProjectId ? { ...p, transcripts, segments } : p
          )
        );
        setLoadedProjectIds((prev) => {
          const next = new Set(prev);
          next.add(activeProjectId);
          return next;
        });
        setActiveTranscriptId((prevId) =>
          transcripts.some((t) => t.id === prevId) ? prevId : transcripts[0]?.id ?? null
        );

        if (purgedCount > 0) {
          showToast(`${purgedCount} transkrip kadaluarsa (>30 hari) dibersihkan otomatis.`);
        }
      } finally {
        if (!cancelled) setLoadingProjectContent(false);
      }
    };

    void loadContents();
    return () => {
      cancelled = true;
    };
  }, [user, activeProjectId, loadedProjectIds, showToast]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? projects[0] ?? null,
    [projects, activeProjectId]
  );

  // Seed starter demo project explicitly on user click
  const handleLoadDemoProject = async () => {
    if (!user) return;
    const demo = createInitialDemoProject();
    const freshId = generateId('proj');
    const trIdMap = new Map<string, string>();
    const codeIdMap = new Map<string, string>();

    const freshCodes = demo.codes.map((c) => {
      const nid = generateId('code');
      codeIdMap.set(c.id, nid);
      return { ...c, id: nid };
    });

    const freshTranscripts = demo.transcripts.map((t) => {
      const nid = generateId('tr');
      trIdMap.set(t.id, nid);
      return { ...t, id: nid };
    });

    const freshSegments = demo.segments.map((s) => ({
      ...s,
      id: generateId('seg'),
      transcriptId: trIdMap.get(s.transcriptId) ?? s.transcriptId,
      codeId: codeIdMap.get(s.codeId) ?? s.codeId,
    }));

    const freshProject: Project = {
      ...demo,
      id: freshId,
      codes: freshCodes,
      transcripts: freshTranscripts,
      segments: freshSegments,
      deletedAt: null,
    };

    await createFullProjectBatch(user.uid, freshProject);
    setProjects((prev) => [freshProject, ...prev]);
    setLoadedProjectIds((prev) => new Set(prev).add(freshProject.id));
    setActiveProjectId(freshProject.id);
    setActiveTranscriptId(freshProject.transcripts[0]?.id ?? null);
    setActiveTab('coding');
    showToast('Contoh proyek riset berhasil dimuat ke akun privat Anda.');
  };

  // Import localStorage projects from before sign-in
  const hasLocalDrafts = useMemo(() => {
    try {
      const raw = localStorage.getItem('nalarkual_workspace_v1');
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed?.projects) && parsed.projects.length > 0;
    } catch {
      return false;
    }
  }, []);

  const handleMigrateLocalProjects = async () => {
    if (!user) return;
    const localState = loadAppState();
    for (const lp of localState.projects) {
      const newProjId = generateId('proj');
      const trMap = new Map<string, string>();
      const codeMap = new Map<string, string>();
      const cloned: Project = {
        ...lp,
        id: newProjId,
        codes: lp.codes.map((c) => {
          const nid = generateId('code');
          codeMap.set(c.id, nid);
          return { ...c, id: nid };
        }),
        transcripts: lp.transcripts.map((t) => {
          const nid = generateId('tr');
          trMap.set(t.id, nid);
          return { ...t, id: nid, deletedAt: null };
        }),
        segments: lp.segments.map((s) => ({
          ...s,
          id: generateId('seg'),
          transcriptId: trMap.get(s.transcriptId) ?? s.transcriptId,
          codeId: codeMap.get(s.codeId) ?? s.codeId,
        })),
        deletedAt: null,
      };
      await createFullProjectBatch(user.uid, cloned);
      setProjects((prev) => [cloned, ...prev]);
      setLoadedProjectIds((prev) => new Set(prev).add(cloned.id));
      setActiveProjectId(cloned.id);
      setActiveTranscriptId(cloned.transcripts[0]?.id ?? null);
    }
    showToast('Data lokal sebelumnya berhasil dipindahkan ke akun privat Anda.');
  };

  // Import .json project file shared from colleague
  const handleImportJsonFile = (file: File | undefined) => {
    if (!file || !user) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const srcProj = parsed?.project ?? parsed;
        if (!srcProj || typeof srcProj.name !== 'string') {
          showToast('Format berkas proyek .json tidak dikenali.');
          return;
        }
        const now = new Date().toISOString();
        const newProjId = generateId('proj');
        const trMap = new Map<string, string>();
        const codeMap = new Map<string, string>();

        const imported: Project = {
          id: newProjId,
          name: srcProj.name,
          description: typeof srcProj.description === 'string' ? srcProj.description : '',
          codes: Array.isArray(srcProj.codes)
            ? srcProj.codes.map((c: CodeCategory) => {
                const nid = generateId('code');
                codeMap.set(c.id, nid);
                return { ...c, id: nid };
              })
            : [],
          customStopwords: Array.isArray(srcProj.customStopwords) ? srcProj.customStopwords : [],
          transcripts: Array.isArray(srcProj.transcripts)
            ? srcProj.transcripts.map((t: Transcript) => {
                const nid = generateId('tr');
                trMap.set(t.id, nid);
                return {
                  ...t,
                  id: nid,
                  deletedAt: null,
                  createdAt: t.createdAt || now,
                  updatedAt: now,
                };
              })
            : [],
          segments: Array.isArray(srcProj.segments)
            ? srcProj.segments.map((s: CodedSegment) => ({
                ...s,
                id: generateId('seg'),
                transcriptId: trMap.get(s.transcriptId) ?? s.transcriptId,
                codeId: codeMap.get(s.codeId) ?? s.codeId,
              }))
            : [],
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
        };

        await createFullProjectBatch(user.uid, imported);
        setProjects((prev) => [imported, ...prev]);
        setLoadedProjectIds((prev) => new Set(prev).add(imported.id));
        setActiveProjectId(imported.id);
        setActiveTranscriptId(imported.transcripts[0]?.id ?? null);
        setActiveTab('coding');
        showToast(`Proyek "${imported.name}" berhasil diimpor.`);
      } catch {
        showToast('Gagal membaca berkas .json proyek.');
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  // Project CRUD
  const handleSaveProject = async (
    name: string,
    description: string,
    includeStarterCodes?: boolean
  ) => {
    if (!user) return;
    const now = new Date().toISOString();

    if (projectModal.mode === 'create') {
      const starterCodes: CodeCategory[] = includeStarterCodes
        ? [
            {
              id: generateId('code'),
              name: 'Kendala',
              colorId: 'rose',
              description: 'Hambatan atau masalah yang dialami narasumber.',
              createdAt: now,
            },
            {
              id: generateId('code'),
              name: 'Solusi',
              colorId: 'emerald',
              description: 'Strategi atau penyelesaian masalah.',
              createdAt: now,
            },
            {
              id: generateId('code'),
              name: 'Harapan',
              colorId: 'sky',
              description: 'Saran dan aspirasi ke depan.',
              createdAt: now,
            },
          ]
        : [];

      const newProj: Project = {
        id: generateId('proj'),
        name,
        description,
        transcripts: [],
        codes: starterCodes,
        segments: [],
        customStopwords: [],
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      await createFullProjectBatch(user.uid, newProj);
      setProjects((prev) => [newProj, ...prev]);
      setLoadedProjectIds((prev) => new Set(prev).add(newProj.id));
      setActiveProjectId(newProj.id);
      setActiveTranscriptId(null);
      setActiveTab('coding');
      showToast(`Proyek "${name}" berhasil dibuat.`);
    } else if (activeProject) {
      await updateProjectFields(user.uid, activeProject.id, { name, description });
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id ? { ...p, name, description, updatedAt: now } : p
        )
      );
      showToast('Informasi proyek diperbarui.');
    }
  };

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    const target = projects.find((p) => p.id === projectId);
    setActiveTranscriptId(target?.transcripts[0]?.id ?? null);
    setIsReaderOpen(false);
    setIsProjectMenuOpen(false);
    setConfirmTrashProjectId(null);
    setHighlightSegmentId(null);
    if (activeTab === 'trash') setActiveTab('coding');
  };

  // Move project to 30-day Trash
  const handleMoveProjectToTrash = async (projectId: string) => {
    if (!user) return;
    const target = projects.find((p) => p.id === projectId);
    if (!target) return;

    await moveProjectToTrashDoc(user.uid, projectId);
    const nowIso = new Date().toISOString();
    const trashedCopy: Project = { ...target, deletedAt: nowIso };

    const remaining = projects.filter((p) => p.id !== projectId);
    setProjects(remaining);
    setTrashedProjects((prev) => [trashedCopy, ...prev]);
    setTrashedTranscripts((prev) => prev.filter((item) => item.projectId !== projectId));

    if (activeProjectId === projectId) {
      const next = remaining[0] ?? null;
      setActiveProjectId(next?.id ?? null);
      setActiveTranscriptId(next?.transcripts[0]?.id ?? null);
    }

    setConfirmTrashProjectId(null);
    setIsProjectMenuOpen(false);
    showToast('Proyek dipindahkan ke Tempat Sampah (tersimpan 30 hari).');
  };

  const handleUpdateTranscriptById = async (
    targetId: string,
    data: {
      title: string;
      roleOrContext: string;
      dateLabel: string;
      content: string;
    }
  ) => {
    if (!user || !activeProject) return;
    const now = new Date().toISOString();
    await updateTranscriptDoc(user.uid, activeProject.id, targetId, data);

    const segsForTranscript = activeProject.segments.filter(
      (s) => s.transcriptId === targetId
    );
    const updatedSegments: CodedSegment[] = [];

    for (const seg of activeProject.segments) {
      if (seg.transcriptId !== targetId) {
        updatedSegments.push(seg);
        continue;
      }
      if (data.content.slice(seg.startOffset, seg.endOffset) === seg.text) {
        updatedSegments.push(seg);
        continue;
      }
      const relocatedIdx = data.content.indexOf(seg.text);
      if (relocatedIdx !== -1) {
        const newStart = relocatedIdx;
        const newEnd = relocatedIdx + seg.text.length;
        await updateSegmentDoc(user.uid, activeProject.id, seg.id, {
          startOffset: newStart,
          endOffset: newEnd,
        });
        updatedSegments.push({ ...seg, startOffset: newStart, endOffset: newEnd });
      } else {
        await deleteSegmentDoc(user.uid, activeProject.id, seg.id);
      }
    }

    if (segsForTranscript.length > 0) {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                transcripts: p.transcripts.map((t) =>
                  t.id === targetId ? { ...t, ...data, updatedAt: now } : t
                ),
                segments: updatedSegments,
              }
            : p
        )
      );
    } else {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? {
                ...p,
                transcripts: p.transcripts.map((t) =>
                  t.id === targetId ? { ...t, ...data, updatedAt: now } : t
                ),
              }
            : p
        )
      );
    }
    showToast('Transkrip diperbarui.');
  };

  // Transcript CRUD
  const handleSaveTranscript = async (data: {
    title: string;
    roleOrContext: string;
    dateLabel: string;
    content: string;
  }) => {
    if (!user || !activeProject) return;
    const now = new Date().toISOString();

    if (transcriptModal.mode === 'create') {
      const newTr: Transcript = {
        id: generateId('tr'),
        title: data.title,
        roleOrContext: data.roleOrContext,
        dateLabel: data.dateLabel,
        content: data.content,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      await createTranscriptDoc(user.uid, activeProject.id, newTr);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProject.id
            ? { ...p, transcripts: [...p.transcripts, newTr], updatedAt: now }
            : p
        )
      );
      setActiveTranscriptId(newTr.id);
      showToast(`Transkrip "${data.title}" ditambahkan.`);
    } else if (transcriptModal.transcript) {
      await handleUpdateTranscriptById(transcriptModal.transcript.id, data);
    }
  };

  // Direct multi-file document import into active project
  const handleImportTranscriptFiles = async (files: FileList | File[]) => {
    if (!user || !activeProject) return;
    const fileList = Array.from(files);
    if (fileList.length === 0) return;

    setIsImportingFiles(true);
    const todayLabel = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    const importedDocs: Transcript[] = [];
    const errors: string[] = [];
    let truncatedCount = 0;

    try {
      for (const file of fileList) {
        try {
          const parsed = await extractDocumentFromFile(file);
          const now = new Date().toISOString();
          const newTr: Transcript = {
            id: generateId('tr'),
            title: parsed.title,
            roleOrContext: `Impor ${parsed.detectedFormat}`,
            dateLabel: todayLabel,
            content: parsed.content,
            deletedAt: null,
            createdAt: now,
            updatedAt: now,
          };
          await createTranscriptDoc(user.uid, activeProject.id, newTr);
          importedDocs.push(newTr);
          if (parsed.wasTruncated) truncatedCount += 1;
        } catch (err) {
          errors.push(
            err instanceof Error ? err.message : `Gagal mengimpor "${file.name}".`
          );
        }
      }

      if (importedDocs.length > 0) {
        const now = new Date().toISOString();
        setProjects((prev) =>
          prev.map((p) =>
            p.id === activeProject.id
              ? { ...p, transcripts: [...p.transcripts, ...importedDocs], updatedAt: now }
              : p
          )
        );
        setActiveTranscriptId(importedDocs[0].id);
        setHighlightSegmentId(null);
      }

      if (importedDocs.length > 0 && errors.length === 0) {
        const suffix =
          truncatedCount > 0 ? ` (${truncatedCount} dipotong di batas 900.000 karakter)` : '';
        showToast(
          importedDocs.length === 1
            ? `Dokumen "${importedDocs[0].title}" berhasil ditambahkan${suffix}.`
            : `${importedDocs.length} dokumen berhasil ditambahkan dari file${suffix}.`
        );
      } else if (importedDocs.length > 0 && errors.length > 0) {
        showToast(
          `${importedDocs.length} dokumen ditambahkan, ${errors.length} gagal dibaca.`
        );
      } else if (errors.length > 0) {
        showToast(errors[0]);
      }
    } finally {
      setIsImportingFiles(false);
    }
  };

  // Move transcript to 30-day Trash
  const handleMoveTranscriptToTrash = async (transcriptId: string) => {
    if (!user || !activeProject) return;
    const targetTr = activeProject.transcripts.find((t) => t.id === transcriptId);
    if (!targetTr) return;

    await moveTranscriptToTrashDoc(user.uid, activeProject.id, transcriptId);
    const nowIso = new Date().toISOString();
    const trashedTr: Transcript = { ...targetTr, deletedAt: nowIso };

    const remainingTranscripts = activeProject.transcripts.filter((t) => t.id !== transcriptId);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id ? { ...p, transcripts: remainingTranscripts } : p
      )
    );
    setTrashedTranscripts((prev) => [
      { projectId: activeProject.id, projectName: activeProject.name, transcript: trashedTr },
      ...prev,
    ]);

    if (activeTranscriptId === transcriptId) {
      setActiveTranscriptId(remainingTranscripts.find((t) => !t.archivedAt)?.id ?? remainingTranscripts[0]?.id ?? null);
      setIsReaderOpen(false);
    }
    showToast('Transkrip dipindahkan ke Tempat Sampah (tersimpan 30 hari).');
  };

  // Archive / Unarchive transcripts
  const handleArchiveTranscripts = async (transcriptIds: string[], archive: boolean) => {
    if (!user || !activeProject || transcriptIds.length === 0) return;
    const idSet = new Set(transcriptIds);
    const nowIso = archive ? new Date().toISOString() : null;

    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              transcripts: p.transcripts.map((t) =>
                idSet.has(t.id) ? { ...t, archivedAt: nowIso } : t
              ),
            }
          : p
      )
    );

    if (archive && activeTranscriptId && idSet.has(activeTranscriptId)) {
      const nextActive = activeProject.transcripts.find(
        (t) => !idSet.has(t.id) && !t.archivedAt
      );
      setActiveTranscriptId(nextActive?.id ?? null);
      setIsReaderOpen(false);
    }

    for (const tid of transcriptIds) {
      await setTranscriptArchiveDoc(user.uid, activeProject.id, tid, archive);
    }

    showToast(
      archive
        ? transcriptIds.length === 1
          ? 'Dokumen dipindahkan ke Arsip.'
          : `${transcriptIds.length} dokumen dipindahkan ke Arsip.`
        : transcriptIds.length === 1
          ? 'Dokumen dikeluarkan dari Arsip.'
          : `${transcriptIds.length} dokumen dikeluarkan dari Arsip.`
    );
  };

  // Assign or remove a tag/label on multiple transcripts
  const handleAssignTagToTranscripts = async (
    transcriptIds: string[],
    tagId: string,
    add: boolean
  ) => {
    if (!user || !activeProject || transcriptIds.length === 0) return;
    const idSet = new Set(transcriptIds);
    const updatedPairs: Array<{ id: string; tagIds: string[] }> = [];

    for (const tr of activeProject.transcripts) {
      if (!idSet.has(tr.id)) continue;
      const current = tr.tagIds ?? [];
      const next = add
        ? Array.from(new Set([...current, tagId])).slice(0, 30)
        : current.filter((id) => id !== tagId);
      updatedPairs.push({ id: tr.id, tagIds: next });
    }

    const pairMap = new Map(updatedPairs.map((p) => [p.id, p.tagIds]));
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              transcripts: p.transcripts.map((t) =>
                pairMap.has(t.id) ? { ...t, tagIds: pairMap.get(t.id)! } : t
              ),
            }
          : p
      )
    );

    for (const pair of updatedPairs) {
      await updateTranscriptTagsDoc(user.uid, activeProject.id, pair.id, pair.tagIds);
    }

    const tagName = activeProject.codes.find((c) => c.id === tagId)?.name ?? 'label';
    showToast(
      add
        ? `${updatedPairs.length} dokumen dimasukkan ke label "${tagName}".`
        : `${updatedPairs.length} dokumen dilepas dari label "${tagName}".`
    );
  };

  const handleToggleTranscriptTag = async (transcriptId: string, tagId: string) => {
    if (!activeProject) return;
    const target = activeProject.transcripts.find((t) => t.id === transcriptId);
    if (!target) return;
    const hasTag = (target.tagIds ?? []).includes(tagId);
    await handleAssignTagToTranscripts([transcriptId], tagId, !hasTag);
  };

  // Trash Actions (Restore / Permanent Delete / Empty Trash)
  const handleRestoreProject = async (projectId: string) => {
    if (!user) return;
    const target = trashedProjects.find((p) => p.id === projectId);
    if (!target) return;

    await restoreProjectFromTrashDoc(user.uid, projectId);
    const restored: Project = { ...target, deletedAt: null };
    setTrashedProjects((prev) => prev.filter((p) => p.id !== projectId));
    setProjects((prev) => [restored, ...prev]);
    setLoadedProjectIds((prev) => {
      const next = new Set(prev);
      next.delete(projectId);
      return next;
    });
    setActiveProjectId(restored.id);
    setActiveTab('coding');
    showToast(`Proyek "${restored.name}" dipulihkan.`);
  };

  const handlePermanentDeleteProject = async (projectId: string) => {
    if (!user) return;
    await permanentlyDeleteProjectDocs(user.uid, projectId);
    setTrashedProjects((prev) => prev.filter((p) => p.id !== projectId));
    showToast('Proyek dihapus permanen.');
  };

  const handleRestoreTranscript = async (projectId: string, transcriptId: string) => {
    if (!user) return;
    const item = trashedTranscripts.find(
      (i) => i.projectId === projectId && i.transcript.id === transcriptId
    );
    if (!item) return;

    await restoreTranscriptFromTrashDoc(user.uid, projectId, transcriptId);
    const restoredTr: Transcript = { ...item.transcript, deletedAt: null };

    setTrashedTranscripts((prev) =>
      prev.filter((i) => !(i.projectId === projectId && i.transcript.id === transcriptId))
    );
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, transcripts: [...p.transcripts, restoredTr] } : p
      )
    );
    showToast(`Transkrip "${restoredTr.title}" dipulihkan.`);
  };

  const handlePermanentDeleteTranscript = async (projectId: string, transcriptId: string) => {
    if (!user) return;
    await permanentlyDeleteTranscriptDocs(user.uid, projectId, transcriptId);
    setTrashedTranscripts((prev) =>
      prev.filter((i) => !(i.projectId === projectId && i.transcript.id === transcriptId))
    );
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId
          ? { ...p, segments: p.segments.filter((s) => s.transcriptId !== transcriptId) }
          : p
      )
    );
    showToast('Transkrip dihapus permanen.');
  };

  const handleEmptyTrash = async () => {
    if (!user) return;
    for (const proj of trashedProjects) {
      await permanentlyDeleteProjectDocs(user.uid, proj.id);
    }
    for (const item of trashedTranscripts) {
      await permanentlyDeleteTranscriptDocs(user.uid, item.projectId, item.transcript.id);
    }
    setTrashedProjects([]);
    setTrashedTranscripts([]);
    showToast('Semua item di Tempat Sampah telah dihapus permanen.');
  };

  // Codebook CRUD
  const handleAddCode = (name: string, colorId: string, description?: string): CodeCategory => {
    const newCode: CodeCategory = {
      id: generateId('code'),
      name,
      colorId: CODE_COLORS.some((c) => c.id === colorId) ? colorId : CODE_COLORS[0].id,
      description,
      createdAt: new Date().toISOString(),
    };
    if (user && activeProject) {
      const nextCodes = [...activeProject.codes, newCode];
      setProjects((prev) =>
        prev.map((p) => (p.id === activeProject.id ? { ...p, codes: nextCodes } : p))
      );
      void updateProjectFields(user.uid, activeProject.id, { codes: nextCodes });
    }
    return newCode;
  };

  const handleUpdateCode = (codeId: string, name: string, colorId: string) => {
    if (!user || !activeProject) return;
    const nextCodes = activeProject.codes.map((c) =>
      c.id === codeId ? { ...c, name, colorId } : c
    );
    setProjects((prev) =>
      prev.map((p) => (p.id === activeProject.id ? { ...p, codes: nextCodes } : p))
    );
    void updateProjectFields(user.uid, activeProject.id, { codes: nextCodes });
  };

  const handleDeleteCode = async (codeId: string) => {
    if (!user || !activeProject) return;
    const nextCodes = activeProject.codes.filter((c) => c.id !== codeId);
    const segsToDelete = activeProject.segments.filter((s) => s.codeId === codeId);
    const remainingSegs = activeProject.segments.filter((s) => s.codeId !== codeId);

    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, codes: nextCodes, segments: remainingSegs }
          : p
      )
    );

    await updateProjectFields(user.uid, activeProject.id, { codes: nextCodes });
    for (const s of segsToDelete) {
      await deleteSegmentDoc(user.uid, activeProject.id, s.id);
    }
  };

  // Coded Segment CRUD
  const handleCreateSegment = (
    transcriptId: string,
    codeId: string,
    startOffset: number,
    endOffset: number,
    text: string
  ) => {
    if (!user || !activeProject) return;
    const duplicate = activeProject.segments.find(
      (s) =>
        s.transcriptId === transcriptId &&
        s.codeId === codeId &&
        s.startOffset === startOffset &&
        s.endOffset === endOffset
    );
    if (duplicate) return;

    const newSeg: CodedSegment = {
      id: generateId('seg'),
      transcriptId,
      codeId,
      startOffset,
      endOffset,
      text,
      memo: '',
      createdAt: new Date().toISOString(),
    };
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id ? { ...p, segments: [...p.segments, newSeg] } : p
      )
    );
    void createSegmentDoc(user.uid, activeProject.id, newSeg);
  };

  const handleUpdateSegmentMemo = (segmentId: string, memo: string) => {
    if (!user || !activeProject) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? {
              ...p,
              segments: p.segments.map((s) => (s.id === segmentId ? { ...s, memo } : s)),
            }
          : p
      )
    );
    void updateSegmentDoc(user.uid, activeProject.id, segmentId, { memo });
    showToast('Catatan kutipan disimpan.');
  };

  const handleDeleteSegment = (segmentId: string) => {
    if (!user || !activeProject) return;
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...p, segments: p.segments.filter((s) => s.id !== segmentId) }
          : p
      )
    );
    void deleteSegmentDoc(user.uid, activeProject.id, segmentId);
  };

  // Stopwords
  const handleAddStopword = (word: string) => {
    if (!user || !activeProject || activeProject.customStopwords.includes(word)) return;
    const nextStopwords = [...activeProject.customStopwords, word];
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id ? { ...p, customStopwords: nextStopwords } : p
      )
    );
    void updateProjectFields(user.uid, activeProject.id, { customStopwords: nextStopwords });
  };

  const handleRemoveStopword = (word: string) => {
    if (!user || !activeProject) return;
    const nextStopwords = activeProject.customStopwords.filter((w) => w !== word);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id ? { ...p, customStopwords: nextStopwords } : p
      )
    );
    void updateProjectFields(user.uid, activeProject.id, { customStopwords: nextStopwords });
  };

  // Export handlers
  const handleExportCSV = () => {
    if (!activeProject) return;
    exportRecapToCSV(
      activeProject,
      activeProject.codes,
      activeProject.segments,
      activeProject.transcripts
    );
    showToast('Berkas rekap .csv berhasil diunduh.');
  };

  const handlePrintPDF = () => {
    setPrintScopeIds(null);
    window.setTimeout(() => window.print(), 40);
  };

  const handlePrintTranscripts = (transcriptIds: string[]) => {
    if (transcriptIds.length === 0) return;
    setPrintScopeIds(transcriptIds);
    window.setTimeout(() => window.print(), 60);
  };

  useEffect(() => {
    const resetPrintScope = () => setPrintScopeIds(null);
    window.addEventListener('afterprint', resetPrintScope);
    return () => window.removeEventListener('afterprint', resetPrintScope);
  }, []);

  const projectForPrint = useMemo(() => {
    if (!activeProject) return null;
    if (!printScopeIds || printScopeIds.length === 0) return activeProject;
    const idSet = new Set(printScopeIds);
    return {
      ...activeProject,
      transcripts: activeProject.transcripts.filter((t) => idSet.has(t.id)),
      segments: activeProject.segments.filter((s) => idSet.has(s.transcriptId)),
    };
  }, [activeProject, printScopeIds]);

  const handleJumpToSegment = (transcriptId: string, segmentId: string) => {
    setActiveTranscriptId(transcriptId);
    setHighlightSegmentId(segmentId);
    setIsReaderOpen(true);
    setActiveTab('coding');
  };

  // 1. Auth Loading Gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2.5 flex flex-col items-center">
          <img
            src="/icon-app.png"
            alt="Ikon NalarKual"
            className="w-12 h-12 rounded-xl object-cover shadow-sm"
          />
          <p className="font-display text-lg font-bold text-slate-900">NalarKual</p>
          <p className="text-sm text-slate-500">Memeriksa sesi akun privat...</p>
        </div>
      </div>
    );
  }

  // 2. Unauthenticated Gate
  if (!user) {
    return <AuthScreen />;
  }

  const validCodeIds = new Set((activeProject?.codes ?? []).map((c) => c.id));
  const totalQuotesCount = (activeProject?.segments ?? []).filter((s) =>
    validCodeIds.has(s.codeId)
  ).length;
  const trashTotalCount = trashedProjects.length + trashedTranscripts.length;
  const archivedCount = (activeProject?.transcripts ?? []).filter((t) =>
    Boolean(t.archivedAt)
  ).length;

  return (
    <>
      <div className="no-print h-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
        {/* TOP BAR: 3-Zone Contract */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
          {/* Zone 1: Brand + Active Project Selector */}
          <div className="flex items-center gap-3 min-w-0 shrink">
            <div className="flex items-center gap-2 shrink-0">
              <img
                src="/icon-app.png"
                alt="NalarKual"
                className="w-7 h-7 rounded-md object-cover shadow-xs shrink-0"
              />
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
                NalarKual
              </span>
            </div>
            <span className="text-slate-300 select-none hidden sm:inline shrink-0" aria-hidden="true">
              /
            </span>

            <div className="relative min-w-0" ref={projectMenuRef}>
              <button
                type="button"
                onClick={() => setIsProjectMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100 rounded-lg transition-colors max-w-[180px] sm:max-w-[220px] 2xl:max-w-[260px]"
              >
                <span className="truncate">
                  {activeProject ? activeProject.name : 'Pilih / Buat Proyek'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>

              {isProjectMenuOpen && (
                <div className="absolute left-0 mt-1.5 w-84 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50 gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Proyek Saya ({projects.length})
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => importJsonInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                        title="Impor paket proyek (.json)"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Impor
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsProjectMenuOpen(false);
                          setProjectModal({ isOpen: true, mode: 'create' });
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        Proyek Baru
                      </button>
                    </div>
                  </div>

                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {projects.length === 0 ? (
                      <p className="p-4 text-xs text-slate-500 text-center">
                        Belum ada proyek aktif.
                      </p>
                    ) : (
                      projects.map((proj) => {
                        const isCurrent = proj.id === activeProject?.id;
                        const isConfirming = confirmTrashProjectId === proj.id;

                        return (
                          <div
                            key={proj.id}
                            className={`px-3.5 py-2.5 ${
                              isCurrent ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => handleSelectProject(proj.id)}
                                className="flex-1 min-w-0 text-left"
                              >
                                <p
                                  className={`text-sm font-medium truncate ${
                                    isCurrent ? 'text-blue-900' : 'text-slate-900'
                                  }`}
                                >
                                  {proj.name}
                                </p>
                                <p className="text-xs text-slate-500 font-mono-tabular">
                                  {proj.codes.length} kategori kode
                                </p>
                              </button>

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSelectProject(proj.id);
                                    setProjectModal({ isOpen: true, mode: 'edit' });
                                  }}
                                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded"
                                  title="Ubah nama proyek"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmTrashProjectId(isConfirming ? null : proj.id)
                                  }
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded"
                                  title="Pindahkan ke Tempat Sampah"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {isConfirming && (
                              <div className="mt-2 p-2 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-2">
                                <span className="text-xs text-rose-900">
                                  Buang ke Tempat Sampah?
                                </span>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmTrashProjectId(null)}
                                    className="px-2 py-0.5 text-xs text-slate-700 hover:bg-white rounded"
                                  >
                                    Batal
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleMoveProjectToTrash(proj.id)}
                                    className="px-2 py-0.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded"
                                  >
                                    Buang
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              <input
                ref={importJsonInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  handleImportJsonFile(e.target.files?.[0]);
                  e.target.value = '';
                  setIsProjectMenuOpen(false);
                }}
              />
            </div>
          </div>

          {/* Zone 2: Primary Navigation Tabs (only inline on wide desktop so it never overlaps) */}
          <nav
            aria-label="Navigasi ruang kerja"
            className="hidden xl:flex items-center gap-1 bg-slate-100 p-1 rounded-lg shrink-0"
          >
            <button
              type="button"
              onClick={() => {
                setActiveTab('coding');
                setIsReaderOpen(false);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'coding'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dokumen
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('recap')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'recap'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rekap{' '}
              <span className="ml-1 font-mono-tabular text-slate-500">({totalQuotesCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('frequency')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'frequency'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Analisis Kata
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('tags')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'tags'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tag
              {activeProject && activeProject.codes.length > 0 && (
                <span className="ml-1 font-mono-tabular text-slate-500">
                  ({activeProject.codes.length})
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('archive')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'archive'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Arsip
              {archivedCount > 0 && (
                <span className="ml-1 font-mono-tabular text-slate-500">({archivedCount})</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('trash')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'trash'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sampah
              {trashTotalCount > 0 && (
                <span className="ml-1 font-mono-tabular text-slate-500">({trashTotalCount})</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'profile'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Profil
            </button>
          </nav>

          {/* Zone 3: Install + Print PDF + Account Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            {activeProject && (
              <>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  disabled={totalQuotesCount === 0}
                  className="hidden 2xl:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  title="Unduh rekap kutipan (.csv)"
                >
                  <Download className="w-3.5 h-3.5" />
                  Ekspor CSV
                </button>
                <button
                  type="button"
                  onClick={handlePrintPDF}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  title="Cetak atau simpan sebagai PDF"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak PDF
                </button>
              </>
            )}

            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors max-w-[140px]"
                title={user.email ?? 'Akun'}
              >
                <span className="truncate">
                  {displayNameOverride || user.displayName || user.email?.split('@')[0] || 'Akun'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>

              {isUserMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
                  <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {displayNameOverride || user.displayName || 'Peneliti'}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{user.email}</p>
                  </div>
                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        setActiveTab('profile');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      Lihat Profil &amp; Akun
                    </button>
                    <button
                      type="button"
                      onClick={() => void signOut(auth)}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Keluar dari Akun
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Secondary Tab Bar (mobile, tablet, and compact desktop widths) */}
        <div className="xl:hidden bg-white border-b border-slate-200 px-4 sm:px-6 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('coding');
              setIsReaderOpen(false);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'coding' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Dokumen
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recap')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              activeTab === 'recap' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Rekap ({totalQuotesCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('frequency')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              activeTab === 'frequency' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Analisis Kata
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tags')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              activeTab === 'tags' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Tag
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archive')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              activeTab === 'archive' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Arsip{archivedCount > 0 ? ` (${archivedCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('trash')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              activeTab === 'trash' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Sampah ({trashTotalCount})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              activeTab === 'profile' ? 'bg-slate-900 text-white' : 'text-slate-600'
            }`}
          >
            Profil
          </button>
        </div>

        {/* Main Workspace Body */}
        {loadingWorkspace ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <p className="text-sm text-slate-500">Memuat ruang kerja privat Anda...</p>
          </div>
        ) : activeTab === 'profile' ? (
          <ProfileView
            user={user}
            projects={projects}
            activeProject={activeProject}
            trashedCount={trashTotalCount}
            onSignOut={() => signOut(auth)}
            onProfileUpdated={(nextName) => setDisplayNameOverride(nextName)}
            onNotify={showToast}
          />
        ) : activeTab === 'trash' ? (
          <TrashView
            trashedProjects={trashedProjects}
            trashedTranscripts={trashedTranscripts}
            onRestoreProject={(id) => void handleRestoreProject(id)}
            onPermanentDeleteProject={(id) => void handlePermanentDeleteProject(id)}
            onRestoreTranscript={(pid, tid) => void handleRestoreTranscript(pid, tid)}
            onPermanentDeleteTranscript={(pid, tid) =>
              void handlePermanentDeleteTranscript(pid, tid)
            }
            onEmptyTrash={() => void handleEmptyTrash()}
          />
        ) : !activeProject ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-5">
              <Database className="w-10 h-10 text-blue-700 mx-auto" />
              <div className="space-y-2">
                <h1 className="font-display text-xl font-bold text-slate-900">
                  Selamat Datang di Ruang Kerja Privat Anda
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Belum ada proyek aktif di akun Anda. Mulai dengan membuat proyek baru, memuat contoh proyek wawancara, atau mengimpor berkas proyek.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setProjectModal({ isOpen: true, mode: 'create' })}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                >
                  <FolderPlus className="w-4 h-4" />
                  Buat Proyek Baru
                </button>
                <button
                  type="button"
                  onClick={() => void handleLoadDemoProject()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Muat Contoh Proyek Riset
                </button>
                {hasLocalDrafts && (
                  <button
                    type="button"
                    onClick={() => void handleMigrateLocalProjects()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                  >
                    Impor Data Browser Sebelumnya
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : loadingProjectContent && !loadedProjectIds.has(activeProject.id) ? (
          <div className="flex-1 flex items-center justify-center p-8">
            <p className="text-sm text-slate-500">Memuat dokumen transkrip...</p>
          </div>
        ) : (
          <>
            {activeTab === 'coding' && (
              <CodingWorkspace
                project={activeProject}
                activeTranscriptId={activeTranscriptId}
                isReaderOpen={isReaderOpen}
                startInEditMode={startInEditMode}
                onClearStartInEditMode={() => setStartInEditMode(false)}
                highlightSegmentId={highlightSegmentId}
                onSelectTranscript={(trId) => {
                  setHighlightSegmentId(null);
                  setStartInEditMode(false);
                  setActiveTranscriptId(trId);
                  setIsReaderOpen(true);
                }}
                onCloseReader={() => {
                  setHighlightSegmentId(null);
                  setStartInEditMode(false);
                  setIsReaderOpen(false);
                }}
                onOpenAddTranscript={() =>
                  setTranscriptModal({ isOpen: true, mode: 'create', transcript: null })
                }
                onOpenEditTranscript={(tr) => {
                  setHighlightSegmentId(null);
                  setActiveTranscriptId(tr.id);
                  setStartInEditMode(true);
                  setIsReaderOpen(true);
                }}
                onSaveTranscriptInline={handleUpdateTranscriptById}
                onDeleteTranscript={(trId) => void handleMoveTranscriptToTrash(trId)}
                onArchiveTranscripts={(ids, arch) => void handleArchiveTranscripts(ids, arch)}
                onAssignTagToTranscripts={(ids, tagId, add) =>
                  void handleAssignTagToTranscripts(ids, tagId, add)
                }
                onImportFiles={(files) => void handleImportTranscriptFiles(files)}
                isImportingFiles={isImportingFiles}
                onPrintTranscripts={handlePrintTranscripts}
                onNotify={showToast}
                onAddCode={handleAddCode}
                onCreateSegment={handleCreateSegment}
                onUpdateSegmentMemo={handleUpdateSegmentMemo}
                onDeleteSegment={handleDeleteSegment}
              />
            )}

            {activeTab === 'recap' && (
              <RecapView
                project={activeProject}
                onJumpToSegment={handleJumpToSegment}
                onDeleteSegment={handleDeleteSegment}
                onExportCSV={handleExportCSV}
                onPrintPDF={handlePrintPDF}
              />
            )}

            {activeTab === 'frequency' && (
              <WordFrequencyView
                project={activeProject}
                onAddStopword={handleAddStopword}
                onRemoveStopword={handleRemoveStopword}
              />
            )}

            {activeTab === 'tags' && (
              <TagsView
                project={activeProject}
                onAddTag={handleAddCode}
                onUpdateTag={handleUpdateCode}
                onDeleteTag={(tagId) => void handleDeleteCode(tagId)}
                onToggleTranscriptTag={(trId, tagId) =>
                  void handleToggleTranscriptTag(trId, tagId)
                }
                onOpenTranscript={(trId) => {
                  setHighlightSegmentId(null);
                  setActiveTranscriptId(trId);
                  setIsReaderOpen(true);
                  setActiveTab('coding');
                }}
                onJumpToSegment={handleJumpToSegment}
                onArchiveTranscript={(trId) => void handleArchiveTranscripts([trId], true)}
              />
            )}

            {activeTab === 'archive' && (
              <ArchiveView
                project={activeProject}
                onUnarchiveTranscript={(trId) => void handleArchiveTranscripts([trId], false)}
                onDeleteTranscript={(trId) => void handleMoveTranscriptToTrash(trId)}
                onPrintTranscript={(trId) => handlePrintTranscripts([trId])}
                onOpenTranscript={(trId) => {
                  setHighlightSegmentId(null);
                  setActiveTranscriptId(trId);
                  setIsReaderOpen(true);
                  setActiveTab('coding');
                }}
              />
            )}
          </>
        )}

        {/* Modals */}
        <ProjectModal
          isOpen={projectModal.isOpen}
          mode={projectModal.mode}
          initialProject={activeProject}
          onClose={() => setProjectModal((prev) => ({ ...prev, isOpen: false }))}
          onSave={(name, desc, starter) => void handleSaveProject(name, desc, starter)}
        />

        <TranscriptModal
          isOpen={transcriptModal.isOpen}
          mode={transcriptModal.mode}
          initialTranscript={transcriptModal.transcript}
          hasExistingSegments={
            transcriptModal.transcript && activeProject
              ? activeProject.segments.some(
                  (s) => s.transcriptId === transcriptModal.transcript!.id
                )
              : false
          }
          onClose={() =>
            setTranscriptModal({ isOpen: false, mode: 'create', transcript: null })
          }
          onSave={(data) => void handleSaveTranscript(data)}
        />

        {/* Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg"
          >
            {toastMessage}
          </div>
        )}

        <OfflineIndicator />
      </div>

      {/* Printable Report View (Only visible in PDF / Print) */}
      {projectForPrint && (
        <PrintReport
          project={projectForPrint}
          includeTranscriptText={Boolean(printScopeIds && printScopeIds.length > 0)}
        />
      )}
    </>
  );
}

export default App;
