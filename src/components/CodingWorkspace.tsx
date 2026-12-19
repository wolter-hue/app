import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  Highlighter,
  Loader2,
  Mail,
  Plus,
  Printer,
  Save,
  Search,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CODE_COLORS, getColorPalette } from '../data/defaultData';
import { CodeCategory, CodedSegment, Project, Transcript } from '../types/qualitative';
import { SUPPORTED_DOCUMENT_ACCEPT } from '../utils/documentImport';
import {
  ExportFormat,
  buildCsvContent,
  buildDocxBytes,
  buildMarkdownContent,
  buildPdfBytes,
  buildProjectJson,
  buildSummaryReportText,
  buildTranscriptsText,
  buildXlsxBytes,
  slugifyFilename,
  triggerBlobDownload,
} from '../utils/exportBundle';
import { buildTextRuns, countWords, getSelectionOffsetsInContainer } from '../utils/textAnalysis';

interface CodingWorkspaceProps {
  project: Project;
  activeTranscriptId: string | null;
  isReaderOpen: boolean;
  startInEditMode?: boolean;
  onClearStartInEditMode?: () => void;
  highlightSegmentId: string | null;
  onSelectTranscript: (transcriptId: string) => void;
  onCloseReader: () => void;
  onOpenAddTranscript: () => void;
  onOpenEditTranscript: (transcript: Transcript) => void;
  onSaveTranscriptInline?: (
    transcriptId: string,
    data: { title: string; roleOrContext: string; dateLabel: string; content: string }
  ) => Promise<void> | void;
  onDeleteTranscript: (transcriptId: string) => void;
  onArchiveTranscripts?: (transcriptIds: string[], archive: boolean) => void;
  onAssignTagToTranscripts?: (transcriptIds: string[], tagId: string, add: boolean) => void;
  onImportFiles?: (files: FileList | File[]) => void;
  isImportingFiles?: boolean;
  onPrintTranscripts?: (transcriptIds: string[]) => void;
  onNotify?: (message: string) => void;
  onAddCode: (name: string, colorId: string, description?: string) => CodeCategory;
  onCreateSegment: (transcriptId: string, codeId: string, startOffset: number, endOffset: number, text: string) => void;
  onUpdateSegmentMemo: (segmentId: string, memo: string) => void;
  onDeleteSegment: (segmentId: string) => void;
}

interface SelectionPopoverState {
  startOffset: number;
  endOffset: number;
  text: string;
  x: number;
  y: number;
  placement: 'above' | 'below';
}

interface SegmentInspectorState {
  segmentIds: string[];
  x: number;
  y: number;
  placement: 'above' | 'below';
}

export const CodingWorkspace: React.FC<CodingWorkspaceProps> = ({
  project,
  activeTranscriptId,
  isReaderOpen,
  startInEditMode = false,
  onClearStartInEditMode,
  highlightSegmentId,
  onSelectTranscript,
  onCloseReader,
  onOpenAddTranscript,
  onOpenEditTranscript,
  onSaveTranscriptInline,
  onDeleteTranscript,
  onArchiveTranscripts,
  onAssignTagToTranscripts,
  onImportFiles,
  isImportingFiles = false,
  onPrintTranscripts,
  onNotify,
  onAddCode,
  onCreateSegment,
  onUpdateSegmentMemo,
  onDeleteSegment,
}) => {
  const nonArchivedTranscripts = useMemo(
    () => project.transcripts.filter((t) => !t.archivedAt),
    [project.transcripts]
  );

  const activeTranscript =
    project.transcripts.find((t) => t.id === activeTranscriptId) ??
    nonArchivedTranscripts[0] ??
    null;

  const proseRef = useRef<HTMLDivElement>(null);
  const readerScrollRef = useRef<HTMLDivElement>(null);

  // Floating coding popover state when selecting text
  const [selectionPopover, setSelectionPopover] = useState<SelectionPopoverState | null>(null);
  const [quickCodeName, setQuickCodeName] = useState('');
  const [quickCodeColorId, setQuickCodeColorId] = useState(CODE_COLORS[4].id);

  // Inspector popover state when clicking an existing highlight
  const [inspector, setInspector] = useState<SegmentInspectorState | null>(null);
  const [memoDrafts, setMemoDrafts] = useState<Record<string, string>>({});

  // Left sidebar search, Gmail-style long-press selection, import & delete confirmation
  const [transcriptQuery, setTranscriptQuery] = useState('');
  const [confirmDeleteTranscriptId, setConfirmDeleteTranscriptId] = useState<string | null>(null);
  const [selectedTranscriptIds, setSelectedTranscriptIds] = useState<string[]>([]);
  const [isDownloadFormatMenuOpen, setIsDownloadFormatMenuOpen] = useState(false);
  const [isLabelMenuOpen, setIsLabelMenuOpen] = useState(false);
  const [newBulkLabelName, setNewBulkLabelName] = useState('');
  const [newBulkLabelColorId, setNewBulkLabelColorId] = useState(CODE_COLORS[0].id);
  const [rowDownloadMenuTrId, setRowDownloadMenuTrId] = useState<string | null>(null);
  const [confirmBulkTrash, setConfirmBulkTrash] = useState(false);
  const [isSidebarDragging, setIsSidebarDragging] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Opened reader mode: Baca (plain reading, no popup), Tandai (highlight/coding), Edit (inline text editor)
  const [readerMode, setReaderMode] = useState<'read' | 'highlight' | 'edit'>('read');
  const isEditingInline = readerMode === 'edit';
  const [editTitle, setEditTitle] = useState('');
  const [editRole, setEditRole] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editContent, setEditContent] = useState('');
  const [isSavingInline, setIsSavingInline] = useState(false);

  const holdTimerRef = useRef<number | null>(null);
  const holdStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);
  const downloadFormatMenuRef = useRef<HTMLDivElement>(null);
  const labelMenuRef = useRef<HTMLDivElement>(null);
  const sidebarFileInputRef = useRef<HTMLInputElement>(null);

  const [focusedCodeFilterId, setFocusedCodeFilterId] = useState<string | null>(null);

  const codeMap = useMemo(() => new Map(project.codes.map((c) => [c.id, c])), [project.codes]);
  const validCodeIds = useMemo(() => new Set(project.codes.map((c) => c.id)), [project.codes]);

  const activeTranscriptSegments = useMemo(() => {
    if (!activeTranscript) return [];
    return project.segments.filter((s) => s.transcriptId === activeTranscript.id);
  }, [project.segments, activeTranscript]);

  const textRuns = useMemo(() => {
    if (!activeTranscript) return [];
    return buildTextRuns(activeTranscript.content, activeTranscriptSegments, validCodeIds);
  }, [activeTranscript, activeTranscriptSegments, validCodeIds]);

  const quoteCountsByCode = useMemo(() => {
    const counts = new Map<string, number>();
    for (const seg of project.segments) {
      counts.set(seg.codeId, (counts.get(seg.codeId) ?? 0) + 1);
    }
    return counts;
  }, [project.segments]);

  const quoteCountsByTranscript = useMemo(() => {
    const counts = new Map<string, number>();
    for (const seg of project.segments) {
      if (validCodeIds.has(seg.codeId)) {
        counts.set(seg.transcriptId, (counts.get(seg.transcriptId) ?? 0) + 1);
      }
    }
    return counts;
  }, [project.segments, validCodeIds]);

  const filteredTranscripts = useMemo(() => {
    const q = transcriptQuery.trim().toLowerCase();
    if (!q) return nonArchivedTranscripts;
    return nonArchivedTranscripts.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.roleOrContext ?? '').toLowerCase().includes(q)
    );
  }, [nonArchivedTranscripts, transcriptQuery]);

  const loadInlineDraft = (tr: Transcript) => {
    setEditTitle(tr.title);
    setEditRole(tr.roleOrContext ?? '');
    setEditDate(tr.dateLabel ?? '');
    setEditContent(tr.content);
  };

  const enterInlineEdit = () => {
    if (!activeTranscript) return;
    setSelectionPopover(null);
    setInspector(null);
    loadInlineDraft(activeTranscript);
    setReaderMode('edit');
  };

  const cancelInlineEdit = () => {
    setReaderMode('read');
    if (activeTranscript) loadInlineDraft(activeTranscript);
  };

  const isInlineDirty =
    Boolean(activeTranscript) &&
    isEditingInline &&
    (editTitle !== activeTranscript!.title ||
      editRole !== (activeTranscript!.roleOrContext ?? '') ||
      editDate !== (activeTranscript!.dateLabel ?? '') ||
      editContent !== activeTranscript!.content);

  const handleSaveInline = async () => {
    if (!activeTranscript || !onSaveTranscriptInline || isSavingInline) return;
    const trimmedTitle = editTitle.trim();
    const trimmedContent = editContent.trim();
    if (!trimmedTitle || !trimmedContent) {
      onNotify?.('Judul dan isi transkrip tidak boleh kosong.');
      return;
    }
    setIsSavingInline(true);
    try {
      await onSaveTranscriptInline(activeTranscript.id, {
        title: trimmedTitle,
        roleOrContext: editRole.trim(),
        dateLabel: editDate.trim(),
        content: trimmedContent,
      });
      setReaderMode('read');
    } finally {
      setIsSavingInline(false);
    }
  };

  // Clear popovers and reset reader mode on transcript switch or close
  useEffect(() => {
    setSelectionPopover(null);
    setInspector(null);
    setReaderMode('read');
    if (activeTranscript) {
      loadInlineDraft(activeTranscript);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTranscript?.id, isReaderOpen]);

  // Open directly in inline edit mode when requested from list pencil icon
  useEffect(() => {
    if (isReaderOpen && startInEditMode && activeTranscript) {
      setSelectionPopover(null);
      setInspector(null);
      loadInlineDraft(activeTranscript);
      setReaderMode('edit');
      onClearStartInEditMode?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReaderOpen, startInEditMode, activeTranscript?.id]);

  // Keyboard shortcut Ctrl/Cmd + S to save inline edit
  useEffect(() => {
    if (!isReaderOpen || !isEditingInline) return;
    const handleSaveKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSaveInline();
      }
    };
    window.addEventListener('keydown', handleSaveKey);
    return () => window.removeEventListener('keydown', handleSaveKey);
  });

  // Scroll to highlighted segment if navigated from Recap/Tag view
  useEffect(() => {
    if (!isReaderOpen || isEditingInline || !highlightSegmentId || !proseRef.current) return;
    const el = proseRef.current.querySelector(`[data-primary-seg="${highlightSegmentId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isReaderOpen, isEditingInline, highlightSegmentId, activeTranscript?.id]);

  // Close popovers and selection menus on Escape or outside click
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectionPopover(null);
        setInspector(null);
        setIsDownloadFormatMenuOpen(false);
        setIsLabelMenuOpen(false);
        setRowDownloadMenuTrId(null);
        setConfirmBulkTrash(false);
        setSelectedTranscriptIds([]);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        downloadFormatMenuRef.current &&
        !downloadFormatMenuRef.current.contains(target)
      ) {
        setIsDownloadFormatMenuOpen(false);
      }
      if (labelMenuRef.current && !labelMenuRef.current.contains(target)) {
        setIsLabelMenuOpen(false);
      }
      if (!(e.target as HTMLElement)?.closest?.('[data-row-download-menu]')) {
        setRowDownloadMenuTrId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Keep selectedTranscriptIds pruned if transcripts are deleted
  useEffect(() => {
    const validIds = new Set(project.transcripts.map((t) => t.id));
    setSelectedTranscriptIds((prev) => prev.filter((id) => validIds.has(id)));
  }, [project.transcripts]);

  const cancelHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdStartPosRef.current = null;
  };

  const handleRowPointerDown = (e: React.PointerEvent, trId: string) => {
    if (e.button !== 0) return;
    cancelHoldTimer();
    holdStartPosRef.current = { x: e.clientX, y: e.clientY };
    holdTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = true;
      setSelectedTranscriptIds((prev) =>
        prev.includes(trId) ? prev : [...prev, trId]
      );
      holdTimerRef.current = null;
      holdStartPosRef.current = null;
    }, 420);
  };

  const handleRowPointerMove = (e: React.PointerEvent) => {
    if (!holdStartPosRef.current) return;
    const dx = Math.abs(e.clientX - holdStartPosRef.current.x);
    const dy = Math.abs(e.clientY - holdStartPosRef.current.y);
    if (dx > 8 || dy > 8) {
      cancelHoldTimer();
    }
  };

  const handleRowClick = (trId: string) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (selectedTranscriptIds.length > 0) {
      setSelectedTranscriptIds((prev) =>
        prev.includes(trId) ? prev.filter((id) => id !== trId) : [...prev, trId]
      );
      return;
    }
    onSelectTranscript(trId);
  };

  const buildScopedProjectForIds = (targetIds: string[]): Project => {
    const idSet = new Set(targetIds);
    return {
      ...project,
      transcripts: project.transcripts.filter((t) => idSet.has(t.id)),
      segments: project.segments.filter((s) => idSet.has(s.transcriptId)),
    };
  };

  const closeAllDownloadMenus = () => {
    setIsDownloadFormatMenuOpen(false);
    setRowDownloadMenuTrId(null);
  };

  const handleDownloadForIds = async (targetIds: string[], format: ExportFormat) => {
    if (isExporting) return;
    setIsExporting(true);
    closeAllDownloadMenus();

    try {
      const scopedProject = buildScopedProjectForIds(targetIds);
      const baseName =
        targetIds.length === 1 && scopedProject.transcripts[0]
          ? slugifyFilename(scopedProject.transcripts[0].title)
          : slugifyFilename(project.name);

      if (format === 'docx') {
        const bytes = await buildDocxBytes(scopedProject);
        triggerBlobDownload(
          new Blob([bytes.buffer as ArrayBuffer], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          }),
          `dokumen-${baseName}.docx`
        );
        onNotify?.('Dokumen Word (.docx) berhasil diunduh.');
      } else if (format === 'pdf') {
        const bytes = buildPdfBytes(scopedProject);
        triggerBlobDownload(
          new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
          `laporan-${baseName}.pdf`
        );
        onNotify?.('Dokumen PDF (.pdf) berhasil diunduh.');
      } else if (format === 'xlsx') {
        const bytes = buildXlsxBytes(scopedProject);
        triggerBlobDownload(
          new Blob([bytes.buffer as ArrayBuffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
          `rekap-analisis-${baseName}.xlsx`
        );
        onNotify?.('Spreadsheet Excel (.xlsx) berhasil diunduh.');
      } else if (format === 'csv') {
        triggerBlobDownload(
          new Blob([buildCsvContent(scopedProject)], { type: 'text/csv;charset=utf-8;' }),
          `rekap-tema-${baseName}.csv`
        );
        onNotify?.('Rekap CSV (.csv) berhasil diunduh.');
      } else if (format === 'transcripts') {
        triggerBlobDownload(
          new Blob([buildTranscriptsText(scopedProject)], { type: 'text/plain;charset=utf-8;' }),
          `transkrip-${baseName}.txt`
        );
        onNotify?.('Naskah transkrip (.txt) berhasil diunduh.');
      } else if (format === 'summary') {
        triggerBlobDownload(
          new Blob([buildSummaryReportText(scopedProject)], { type: 'text/plain;charset=utf-8;' }),
          `laporan-ringkas-${baseName}.txt`
        );
        onNotify?.('Laporan ringkas (.txt) berhasil diunduh.');
      } else if (format === 'md') {
        triggerBlobDownload(
          new Blob([buildMarkdownContent(scopedProject)], { type: 'text/markdown;charset=utf-8;' }),
          `laporan-${baseName}.md`
        );
        onNotify?.('Dokumen Markdown (.md) berhasil diunduh.');
      } else if (format === 'json') {
        triggerBlobDownload(
          new Blob([buildProjectJson(scopedProject)], { type: 'application/json;charset=utf-8;' }),
          `paket-proyek-${baseName}.json`
        );
        onNotify?.('Paket proyek (.json) berhasil diunduh.');
      }
    } catch {
      onNotify?.('Gagal menyiapkan berkas unduhan. Silakan coba lagi.');
    } finally {
      setIsExporting(false);
    }
  };

  const getGmailComposeUrl = (targetIds: string[]) => {
    const scopedProject = buildScopedProjectForIds(targetIds);
    const summaryText = buildSummaryReportText(scopedProject);
    const subject =
      targetIds.length === 1 && scopedProject.transcripts[0]
        ? `Laporan Kualitatif: ${scopedProject.transcripts[0].title}`
        : `Laporan Kualitatif: ${project.name}`;
    const bodySnippet = summaryText.slice(0, 1750);
    return `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(bodySnippet)}`;
  };

  const handleCopySummaryForIds = async (targetIds: string[]) => {
    const scopedProject = buildScopedProjectForIds(targetIds);
    const summaryText = buildSummaryReportText(scopedProject);
    try {
      await navigator.clipboard.writeText(summaryText);
      onNotify?.('Ringkasan berhasil disalin ke papan klip.');
    } catch {
      onNotify?.('Gagal menyalin ringkasan.');
    }
    closeAllDownloadMenus();
  };

  const formatMenuOptions: Array<{ format: ExportFormat; label: string }> = [
    { format: 'docx', label: 'Dokumen Word (.docx)' },
    { format: 'pdf', label: 'Dokumen PDF (.pdf)' },
    { format: 'xlsx', label: 'Spreadsheet Excel (.xlsx)' },
    { format: 'csv', label: 'Rekap Tema CSV (.csv)' },
    { format: 'transcripts', label: 'Naskah Transkrip (.txt)' },
    { format: 'summary', label: 'Laporan Ringkas & Kata (.txt)' },
    { format: 'md', label: 'Dokumen Markdown (.md)' },
    { format: 'json', label: 'Paket Proyek (.json)' },
  ];

  const renderFormatMenuItems = (targetIds: string[]) => (
    <>
      <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50">
        <p className="text-xs font-semibold text-slate-700">Unduh sebagai format:</p>
      </div>
      <div className="p-1.5 space-y-0.5 text-left max-h-80 overflow-y-auto">
        {formatMenuOptions.map((opt) => (
          <button
            key={opt.format}
            type="button"
            disabled={isExporting}
            onClick={() => void handleDownloadForIds(targetIds, opt.format)}
            className="w-full px-3 py-1.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 rounded-lg disabled:opacity-50"
          >
            {opt.label}
          </button>
        ))}
        <div className="border-t border-slate-100 mt-1 pt-1 space-y-0.5">
          <a
            href={getGmailComposeUrl(targetIds)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={closeAllDownloadMenus}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-lg"
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            Kirim via Gmail Web
          </a>
          <button
            type="button"
            onClick={() => void handleCopySummaryForIds(targetIds)}
            className="w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" />
            Salin Ringkasan
          </button>
        </div>
      </div>
    </>
  );

  const computePopoverCoords = (rect: DOMRect) => {
    const popoverWidth = 288;
    const margin = 12;
    const centerX = rect.left + rect.width / 2;
    const clampedX = Math.max(
      margin + popoverWidth / 2,
      Math.min(window.innerWidth - margin - popoverWidth / 2, centerX)
    );
    const showAbove = rect.top > 240;
    const y = showAbove ? rect.top - 10 : rect.bottom + 10;
    return { x: clampedX, y, placement: (showAbove ? 'above' : 'below') as 'above' | 'below' };
  };

  const handleTextMouseUp = () => {
    if (readerMode !== 'highlight' || !proseRef.current || !activeTranscript) return;

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setSelectionPopover(null);
      return;
    }

    const range = sel.getRangeAt(0);
    if (
      !proseRef.current.contains(range.startContainer) ||
      !proseRef.current.contains(range.endContainer)
    ) {
      return;
    }

    const offsets = getSelectionOffsetsInContainer(proseRef.current, range);
    if (!offsets) {
      setSelectionPopover(null);
      return;
    }

    // Trim leading/trailing whitespace from selection offsets cleanly
    let { startOffset, endOffset } = offsets;
    const rawSlice = activeTranscript.content.slice(startOffset, endOffset);
    const leadingWs = rawSlice.match(/^\s+/)?.[0].length ?? 0;
    const trailingWs = rawSlice.match(/\s+$/)?.[0].length ?? 0;
    startOffset += leadingWs;
    endOffset -= trailingWs;

    if (endOffset <= startOffset) {
      setSelectionPopover(null);
      return;
    }

    const selectedText = activeTranscript.content.slice(startOffset, endOffset);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const coords = computePopoverCoords(rect);
    setInspector(null);
    setQuickCodeName('');
    setSelectionPopover({
      startOffset,
      endOffset,
      text: selectedText,
      ...coords,
    });
  };

  const handleApplyCode = (codeId: string) => {
    if (!selectionPopover || !activeTranscript) return;
    onCreateSegment(
      activeTranscript.id,
      codeId,
      selectionPopover.startOffset,
      selectionPopover.endOffset,
      selectionPopover.text
    );
    window.getSelection()?.removeAllRanges();
    setSelectionPopover(null);
  };

  const handleBulkCreateLabelAndApply = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newBulkLabelName.trim();
    if (!trimmed || selectedTranscriptIds.length === 0) return;
    const created = onAddCode(trimmed, newBulkLabelColorId);
    onAssignTagToTranscripts?.(selectedTranscriptIds, created.id, true);
    setNewBulkLabelName('');
    const idx = CODE_COLORS.findIndex((c) => c.id === newBulkLabelColorId);
    setNewBulkLabelColorId(CODE_COLORS[(idx + 1) % CODE_COLORS.length].id);
  };

  const handleQuickCreateAndApply = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickCodeName.trim();
    if (!trimmed || !selectionPopover || !activeTranscript) return;
    const created = onAddCode(trimmed, quickCodeColorId);
    onCreateSegment(
      activeTranscript.id,
      created.id,
      selectionPopover.startOffset,
      selectionPopover.endOffset,
      selectionPopover.text
    );
    setQuickCodeName('');
    window.getSelection()?.removeAllRanges();
    setSelectionPopover(null);
  };

  const handleHighlightClick = (e: React.MouseEvent<HTMLElement>, segIds: string[]) => {
    // If user actually dragged to select text, let mouseUp handle selection popover instead
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      return;
    }

    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const coords = computePopoverCoords(rect);

    const initialDrafts: Record<string, string> = {};
    for (const sid of segIds) {
      const seg = project.segments.find((s) => s.id === sid);
      if (seg) initialDrafts[sid] = seg.memo ?? '';
    }
    setMemoDrafts(initialDrafts);
    setSelectionPopover(null);
    setInspector({
      segmentIds: segIds,
      ...coords,
    });
  };

  const inspectedSegments: CodedSegment[] = useMemo(() => {
    if (!inspector) return [];
    return inspector.segmentIds
      .map((id) => project.segments.find((s) => s.id === id))
      .filter((s): s is CodedSegment => Boolean(s));
  }, [inspector, project.segments]);

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-slate-50">
      {!isReaderOpen || !activeTranscript ? (
        /* LIST VIEW: Hanya daftar Dokumen Transkrip */
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden sm:px-6 sm:py-5">
          <section
            onDragOver={(e) => {
              if (!onImportFiles) return;
              e.preventDefault();
              setIsSidebarDragging(true);
            }}
            onDragLeave={() => setIsSidebarDragging(false)}
            onDrop={(e) => {
              if (!onImportFiles) return;
              e.preventDefault();
              setIsSidebarDragging(false);
              if (e.dataTransfer.files?.length) {
                onImportFiles(e.dataTransfer.files);
              }
            }}
            className={`max-w-5xl w-full mx-auto flex-1 flex flex-col min-h-0 bg-white sm:rounded-xl sm:border sm:shadow-xs overflow-hidden transition-colors ${
              isSidebarDragging ? 'border-blue-500 bg-blue-50/40' : 'sm:border-slate-200'
            }`}
          >
        <input
          ref={sidebarFileInputRef}
          type="file"
          multiple
          accept={SUPPORTED_DOCUMENT_ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length && onImportFiles) {
              onImportFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        {selectedTranscriptIds.length > 0 ? (
          /* Gmail-style Selection Action Header */
          <div className="px-3 py-2.5 border-b border-blue-200 bg-blue-50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTranscriptIds([]);
                    setIsDownloadFormatMenuOpen(false);
                    setIsLabelMenuOpen(false);
                    setConfirmBulkTrash(false);
                  }}
                  className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors"
                  title="Batal pilih"
                  aria-label="Batalkan pilihan"
                >
                  <X className="w-4 h-4" />
                </button>
                <span className="text-xs font-semibold text-blue-950 font-mono-tabular whitespace-nowrap">
                  {selectedTranscriptIds.length} dipilih
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (selectedTranscriptIds.length === nonArchivedTranscripts.length) {
                    setSelectedTranscriptIds([]);
                  } else {
                    setSelectedTranscriptIds(nonArchivedTranscripts.map((t) => t.id));
                  }
                }}
                className="px-1.5 py-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                {selectedTranscriptIds.length === nonArchivedTranscripts.length ? 'Lepas' : 'Pilih semua'}
              </button>
            </div>

            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                {/* Download Format Menu Trigger */}
                <div className="relative" ref={downloadFormatMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLabelMenuOpen(false);
                      setIsDownloadFormatMenuOpen((prev) => !prev);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh</span>
                    <ChevronDown className="w-3 h-3" />
                  </button>

                  {isDownloadFormatMenuOpen && (
                    <div className="absolute left-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
                      {renderFormatMenuItems(selectedTranscriptIds)}
                    </div>
                  )}
                </div>

                {/* Label / Tag Assignment Menu Trigger */}
                {onAssignTagToTranscripts && (
                  <div className="relative" ref={labelMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsDownloadFormatMenuOpen(false);
                        setIsLabelMenuOpen((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-white border border-blue-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                      title="Masukkan ke label baru atau yang sudah dibuat"
                    >
                      <Tag className="w-3.5 h-3.5 text-blue-700" />
                      <span>Label</span>
                    </button>

                    {isLabelMenuOpen && (
                      <div className="absolute left-0 mt-1.5 w-64 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
                        <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50">
                          <p className="text-xs font-semibold text-slate-700">Masukkan ke label:</p>
                        </div>
                        <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                          {project.codes.length === 0 ? (
                            <p className="px-2.5 py-2 text-xs text-slate-500">
                              Belum ada label. Buat label baru di bawah.
                            </p>
                          ) : (
                            project.codes.map((tag) => {
                              const palette = getColorPalette(tag.colorId);
                              const selectedDocs = project.transcripts.filter((t) =>
                                selectedTranscriptIds.includes(t.id)
                              );
                              const appliedCount = selectedDocs.filter((t) =>
                                (t.tagIds ?? []).includes(tag.id)
                              ).length;
                              const allApplied =
                                selectedDocs.length > 0 && appliedCount === selectedDocs.length;
                              const someApplied = appliedCount > 0 && !allApplied;

                              return (
                                <button
                                  key={tag.id}
                                  type="button"
                                  onClick={() =>
                                    onAssignTagToTranscripts(
                                      selectedTranscriptIds,
                                      tag.id,
                                      !allApplied
                                    )
                                  }
                                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs font-medium text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className="w-3 h-3 rounded-sm shrink-0 border"
                                      style={{
                                        backgroundColor: palette.bg,
                                        borderColor: palette.swatch,
                                      }}
                                    />
                                    <span className="truncate">{tag.name}</span>
                                  </span>
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                                      allApplied
                                        ? 'bg-blue-700 border-blue-700 text-white'
                                        : someApplied
                                          ? 'bg-blue-100 border-blue-400 text-blue-800'
                                          : 'border-slate-300'
                                    }`}
                                  >
                                    {allApplied && <Check className="w-3 h-3 stroke-[3]" />}
                                    {someApplied && <span className="w-2 h-0.5 bg-blue-700 rounded" />}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                        <form
                          onSubmit={handleBulkCreateLabelAndApply}
                          className="p-2.5 border-t border-slate-100 bg-slate-50 space-y-2"
                        >
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={newBulkLabelName}
                              onChange={(e) => setNewBulkLabelName(e.target.value)}
                              placeholder="+ Label baru..."
                              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
                            />
                            <button
                              type="submit"
                              disabled={!newBulkLabelName.trim()}
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
                            >
                              Buat
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {CODE_COLORS.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => setNewBulkLabelColorId(c.id)}
                                style={{ backgroundColor: c.swatch }}
                                className={`w-4 h-4 rounded ${
                                  c.id === newBulkLabelColorId
                                    ? 'ring-2 ring-offset-1 ring-slate-900'
                                    : ''
                                }`}
                                title={c.name}
                              />
                            ))}
                          </div>
                        </form>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                {onArchiveTranscripts && (
                  <button
                    type="button"
                    onClick={() => {
                      onArchiveTranscripts(selectedTranscriptIds, true);
                      setSelectedTranscriptIds([]);
                    }}
                    className="p-1.5 text-slate-700 hover:text-slate-900 hover:bg-white rounded-lg transition-colors"
                    title="Arsipkan transkrip terpilih"
                    aria-label="Arsipkan terpilih"
                  >
                    <Archive className="w-3.5 h-3.5" />
                  </button>
                )}

                {onPrintTranscripts && (
                  <button
                    type="button"
                    onClick={() => onPrintTranscripts(selectedTranscriptIds)}
                    className="p-1.5 text-slate-700 hover:text-slate-900 hover:bg-white rounded-lg transition-colors"
                    title="Cetak transkrip terpilih"
                    aria-label="Cetak transkrip terpilih"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setConfirmBulkTrash((prev) => !prev)}
                  className="p-1.5 text-rose-700 hover:bg-rose-100 rounded-lg transition-colors"
                  title="Buang transkrip terpilih ke Sampah"
                  aria-label="Buang terpilih ke Sampah"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {confirmBulkTrash && (
              <div className="p-2 bg-white border border-rose-200 rounded-lg flex items-center justify-between gap-2">
                <span className="text-xs text-rose-900">
                  Buang {selectedTranscriptIds.length} transkrip ke Sampah?
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmBulkTrash(false)}
                    className="px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100 rounded"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      selectedTranscriptIds.forEach((id) => onDeleteTranscript(id));
                      setSelectedTranscriptIds([]);
                      setConfirmBulkTrash(false);
                    }}
                    className="px-2 py-0.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded"
                  >
                    Buang
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-slate-900">Dokumen Transkrip</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {nonArchivedTranscripts.length} dokumen aktif
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onImportFiles && (
                <button
                  type="button"
                  disabled={isImportingFiles}
                  onClick={() => sidebarFileInputRef.current?.click()}
                  className="inline-flex items-center justify-center p-2 text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 border border-slate-200 rounded-lg transition-colors"
                  title="Tambah dokumen dari file (.docx, .pdf, .txt, .md, .xlsx, .csv, .rtf, .html)"
                  aria-label="Tambah dokumen dari file"
                >
                  {isImportingFiles ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddTranscript}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Tambah
              </button>
            </div>
          </div>
        )}

        <div className="px-3 py-2.5 border-b border-slate-100">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={transcriptQuery}
              onChange={(e) => setTranscriptQuery(e.target.value)}
              placeholder="Cari narasumber..."
              className="w-full pl-8 pr-3 py-1.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-blue-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {filteredTranscripts.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-500 leading-relaxed mb-4">
                {nonArchivedTranscripts.length === 0
                  ? project.transcripts.length === 0
                    ? 'Belum ada transkrip wawancara di proyek ini.'
                    : 'Semua dokumen sedang berada di Arsip.'
                  : 'Tidak ada narasumber yang cocok dengan pencarian.'}
              </p>
              {nonArchivedTranscripts.length === 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenAddTranscript}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah Transkrip
                  </button>
                  {onImportFiles && (
                    <button
                      type="button"
                      disabled={isImportingFiles}
                      onClick={() => sidebarFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Impor dari File
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            filteredTranscripts.map((tr) => {
              const segCount = quoteCountsByTranscript.get(tr.id) ?? 0;
              const isConfirmingDelete = confirmDeleteTranscriptId === tr.id;
              const isSelected = selectedTranscriptIds.includes(tr.id);

              return (
                <div
                  key={tr.id}
                  className={`group px-4 py-3.5 transition-colors select-none ${
                    isSelected
                      ? 'bg-blue-100/75'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onPointerDown={(e) => handleRowPointerDown(e, tr.id)}
                      onPointerMove={handleRowPointerMove}
                      onPointerUp={cancelHoldTimer}
                      onPointerCancel={cancelHoldTimer}
                      onPointerLeave={cancelHoldTimer}
                      onClick={() => handleRowClick(tr.id)}
                      className="flex-1 text-left min-w-0 focus:outline-none cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        {isSelected ? (
                          <span className="w-4 h-4 rounded bg-blue-700 text-white flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        ) : (
                          <FileText className="w-4 h-4 shrink-0 text-blue-600" />
                        )}
                        <span
                          className={`text-sm font-medium truncate ${
                            isSelected ? 'text-blue-900' : 'text-slate-900'
                          }`}
                        >
                          {tr.title}
                        </span>
                      </div>
                      <div className="mt-1 pl-6.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                        <span className="truncate">{tr.roleOrContext || 'Transkrip'}</span>
                        {tr.dateLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="shrink-0">{tr.dateLabel}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular shrink-0">
                          {countWords(tr.content).toLocaleString('id-ID')} kata
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular shrink-0">{segCount} kode</span>
                      </div>
                      {(tr.tagIds ?? []).length > 0 && (
                        <div className="mt-1.5 pl-6.5 flex flex-wrap items-center gap-1.5">
                          {(tr.tagIds ?? []).map((tid) => {
                            const tag = codeMap.get(tid);
                            if (!tag) return null;
                            const pal = getColorPalette(tag.colorId);
                            return (
                              <span
                                key={tid}
                                className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-600"
                              >
                                <span
                                  className="w-2 h-2 rounded-xs shrink-0 border"
                                  style={{ backgroundColor: pal.bg, borderColor: pal.swatch }}
                                />
                                {tag.name}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <div className="relative" data-row-download-menu>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRowDownloadMenuTrId((prev) => (prev === tr.id ? null : tr.id));
                          }}
                          className="p-1.5 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors"
                          title="Unduh transkrip ini"
                          aria-label={`Unduh ${tr.title}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {rowDownloadMenuTrId === tr.id && (
                          <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
                            {renderFormatMenuItems([tr.id])}
                          </div>
                        )}
                      </div>
                      {onPrintTranscripts && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPrintTranscripts([tr.id]);
                          }}
                          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded transition-colors"
                          title="Cetak transkrip ini"
                          aria-label={`Cetak ${tr.title}`}
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenEditTranscript(tr)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded transition-colors"
                        title="Ubah transkrip"
                        aria-label={`Ubah ${tr.title}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteTranscriptId(isConfirmingDelete ? null : tr.id)
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                        title="Buang ke Sampah"
                        aria-label={`Hapus ${tr.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isConfirmingDelete && (
                    <div className="mt-2.5 p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-2">
                      <span className="text-xs text-rose-900">Buang ke Tempat Sampah?</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTranscriptId(null)}
                          className="px-2 py-1 text-xs text-slate-700 hover:bg-white rounded"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTranscript(tr.id);
                            setConfirmDeleteTranscriptId(null);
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
            })
          )}
        </div>

        {nonArchivedTranscripts.length > 0 && selectedTranscriptIds.length === 0 && (
          <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/70 text-[11px] text-slate-500 shrink-0">
            Klik transkrip untuk membuka &amp; memberi kode. Tekan &amp; tahan untuk memilih beberapa sekaligus.
          </div>
        )}
          </section>
        </div>
      ) : (
        /* OPENED READER UI: Area Baca & Highlight Interaktif */
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-slate-50">
            {/* Transcript Reader Header */}
            <div className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onCloseReader}
                  className="mt-0.5 inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  title="Kembali ke daftar transkrip"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Kembali</span>
                </button>
                <div className="min-w-0">
                  <h1 className="font-display text-lg font-semibold text-slate-900 truncate">
                    {activeTranscript.title}
                  </h1>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    {activeTranscript.roleOrContext && (
                      <>
                        <span>{activeTranscript.roleOrContext}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    {activeTranscript.dateLabel && (
                      <>
                        <span>{activeTranscript.dateLabel}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="font-mono-tabular">
                      {countWords(activeTranscript.content).toLocaleString('id-ID')} kata
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">
                      {activeTranscriptSegments.filter((s) => validCodeIds.has(s.codeId)).length} kutipan terkode
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {/* Inline Mode Toggle: Baca & Kode vs Edit Teks */}
                {onSaveTranscriptInline ? (
                  isEditingInline ? (
                    <>
                      {isInlineDirty && (
                        <span className="text-[11px] font-medium text-amber-700 hidden sm:inline">
                          Belum disimpan
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={cancelInlineEdit}
                        disabled={isSavingInline}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveInline()}
                        disabled={isSavingInline || !editTitle.trim() || !editContent.trim()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {isSavingInline ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>{isSavingInline ? 'Menyimpan...' : 'Simpan'}</span>
                      </button>
                    </>
                  ) : (
                    <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200/80">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectionPopover(null);
                          setReaderMode('read');
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          readerMode === 'read'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Baca dokumen dengan nyaman tanpa popup"
                      >
                        <BookOpen
                          className={`w-3.5 h-3.5 ${
                            readerMode === 'read' ? 'text-blue-700' : ''
                          }`}
                        />
                        <span>Baca</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInspector(null);
                          setReaderMode('highlight');
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          readerMode === 'highlight'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                        title="Blok kalimat untuk memberi highlight & label"
                      >
                        <Highlighter
                          className={`w-3.5 h-3.5 ${
                            readerMode === 'highlight' ? 'text-amber-600' : ''
                          }`}
                        />
                        <span>Tandai</span>
                      </button>
                      <button
                        type="button"
                        onClick={enterInlineEdit}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-md transition-colors whitespace-nowrap"
                        title="Edit langsung isi transkrip di sini"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    </div>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenEditTranscript(activeTranscript)}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Ubah Transkrip
                  </button>
                )}
                {!isEditingInline && onArchiveTranscripts && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextArchive = !activeTranscript.archivedAt;
                      onArchiveTranscripts([activeTranscript.id], nextArchive);
                      if (nextArchive) onCloseReader();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    title={
                      activeTranscript.archivedAt
                        ? 'Keluarkan dokumen ini dari arsip'
                        : 'Arsipkan dokumen ini'
                    }
                  >
                    {activeTranscript.archivedAt ? (
                      <>
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>Keluarkan</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5" />
                        <span>Arsipkan</span>
                      </>
                    )}
                  </button>
                )}
                {!isEditingInline && onPrintTranscripts && (
                  <button
                    type="button"
                    onClick={() => onPrintTranscripts([activeTranscript.id])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    title="Cetak transkrip ini"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Cetak</span>
                  </button>
                )}
              </div>
            </div>

            {/* Subtle Hint Banner when Tandai (Highlight) mode is active */}
            {readerMode === 'highlight' && (
              <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs text-amber-900 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Highlighter className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>
                    <strong className="font-semibold">Mode Tandai aktif:</strong> blok kalimat atau paragraf di bawah untuk memberi warna highlight &amp; label.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectionPopover(null);
                    setReaderMode('read');
                  }}
                  className="text-amber-800 hover:underline font-medium whitespace-nowrap shrink-0"
                >
                  Selesai
                </button>
              </div>
            )}

            {/* Active Code Filter Banner (if user clicked a code to emphasize it) */}
            {focusedCodeFilterId && codeMap.has(focusedCodeFilterId) && (() => {
              const focusedCode = codeMap.get(focusedCodeFilterId)!;
              const matchesInActive = activeTranscriptSegments.filter(
                (s) => s.codeId === focusedCodeFilterId
              ).length;
              const otherTranscriptMatch =
                matchesInActive === 0
                  ? project.segments.find(
                      (s) =>
                        s.codeId === focusedCodeFilterId &&
                        s.transcriptId !== activeTranscript.id &&
                        project.transcripts.some((t) => t.id === s.transcriptId)
                    )
                  : undefined;

              return (
                <div className="bg-blue-50 border-b border-blue-200 px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-blue-900">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{
                        backgroundColor: getColorPalette(focusedCode.colorId).swatch,
                      }}
                    />
                    {matchesInActive > 0 ? (
                      <span>
                        Menyorot khusus kategori{' '}
                        <strong className="font-semibold">{focusedCode.name}</strong>{' '}
                        ({matchesInActive} kutipan di transkrip ini).
                      </span>
                    ) : (
                      <span>
                        Belum ada kutipan{' '}
                        <strong className="font-semibold">{focusedCode.name}</strong> di transkrip
                        ini — blok kalimat di bawah lalu klik{' '}
                        <strong className="font-semibold">{focusedCode.name}</strong> untuk
                        menandainya.
                      </span>
                    )}
                    {otherTranscriptMatch && (
                      <button
                        type="button"
                        onClick={() => onSelectTranscript(otherTranscriptMatch.transcriptId)}
                        className="font-semibold text-blue-700 underline underline-offset-2 whitespace-nowrap"
                      >
                        Lihat di transkrip lain
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setFocusedCodeFilterId(null)}
                    className="text-blue-700 hover:underline font-medium whitespace-nowrap"
                  >
                    Tampilkan semua warna
                  </button>
                </div>
              );
            })()}

            {/* Transcript Body (Inline Editor or Highlightable Reader) */}
            <div
              ref={readerScrollRef}
              onClick={() => setInspector(null)}
              onScroll={() => {
                if (selectionPopover) setSelectionPopover(null);
                if (inspector) setInspector(null);
              }}
              className="flex-1 overflow-y-auto px-4 sm:px-8 py-6"
            >
              {isEditingInline ? (
                <div className="max-w-[74ch] mx-auto bg-white border border-blue-200 rounded-xl px-6 sm:px-10 py-8 shadow-xs space-y-5">
                  {activeTranscriptSegments.length > 0 && (
                    <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                      Dokumen ini memiliki{' '}
                      <strong className="font-semibold">
                        {activeTranscriptSegments.length} kutipan terkode
                      </strong>
                      . Saat Anda menyimpan perubahan, sistem akan otomatis menyesuaikan posisi highlight yang kalimatnya masih utuh.
                    </div>
                  )}

                  <div className="space-y-3 border-b border-slate-200 pb-4">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="Judul transkrip / nama narasumber..."
                      className="w-full font-display text-xl sm:text-2xl font-semibold text-slate-900 bg-transparent focus:outline-none placeholder:text-slate-300"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value)}
                        placeholder="Peran / konteks (mis. Wawancara Mendalam · SMAN 4)"
                        className="w-full px-3 py-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                      />
                      <input
                        type="text"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        placeholder="Tanggal (mis. 12 Nov 2026)"
                        className="w-full px-3 py-1.5 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <textarea
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      placeholder="Tulis atau ubah isi transkrip di sini..."
                      className="w-full min-h-[58vh] resize-y text-[15.5px] leading-[1.8] text-slate-800 bg-transparent focus:outline-none placeholder:text-slate-300"
                    />
                    <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="font-mono-tabular">
                        {countWords(editContent).toLocaleString('id-ID')} kata ·{' '}
                        {editContent.length.toLocaleString('id-ID')} karakter
                      </span>
                      <span>Tekan Ctrl+S untuk menyimpan cepat</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="max-w-[74ch] mx-auto bg-white border border-slate-200 rounded-xl px-6 sm:px-10 py-8 shadow-xs">
                  <div
                    ref={proseRef}
                    onMouseUp={handleTextMouseUp}
                    onKeyUp={handleTextMouseUp}
                    className="transcript-prose whitespace-pre-wrap text-[15.5px] leading-[1.8] text-slate-800 select-text"
                  >
                  {textRuns.map((run) => {
                    if (run.segments.length === 0) {
                      return <React.Fragment key={run.start}>{run.text}</React.Fragment>;
                    }

                    // Determine primary visual code (if filter active, prioritize filtered code)
                    const matchingFiltered = focusedCodeFilterId
                      ? run.segments.find((s) => s.codeId === focusedCodeFilterId)
                      : undefined;
                    const primarySeg = matchingFiltered ?? run.segments[run.segments.length - 1];
                    const primaryCode = codeMap.get(primarySeg.codeId);
                    const palette = getColorPalette(primaryCode?.colorId ?? 'amber');

                    const isDimmed =
                      Boolean(focusedCodeFilterId) &&
                      !run.segments.some((s) => s.codeId === focusedCodeFilterId);

                    const isTargetHighlight =
                      Boolean(highlightSegmentId) &&
                      run.segments.some((s) => s.id === highlightSegmentId);

                    const hasMultiple = run.segments.length > 1;

                    return (
                      <mark
                        key={`${run.start}-${run.end}`}
                        data-primary-seg={primarySeg.id}
                        data-seg-ids={run.segments.map((s) => s.id).join(' ')}
                        onClick={(e) =>
                          handleHighlightClick(
                            e,
                            run.segments.map((s) => s.id)
                          )
                        }
                        title={run.segments
                          .map((s) => codeMap.get(s.codeId)?.name)
                          .filter(Boolean)
                          .join(' + ')}
                        style={{
                          backgroundColor: isDimmed ? 'transparent' : palette.bg,
                          color: '#0f172a',
                          borderBottom: isDimmed
                            ? 'none'
                            : hasMultiple
                              ? `2px solid ${palette.swatch}`
                              : `1.5px solid ${palette.border}`,
                          outline: isTargetHighlight ? `2px solid ${palette.swatch}` : 'none',
                          outlineOffset: '1px',
                        }}
                        className="rounded-[3px] px-0.5 py-[1px] cursor-pointer transition-colors duration-150"
                      >
                        {run.text}
                      </mark>
                    );
                  })}
                  </div>
                </div>
              )}
            </div>
        </main>
      )}

      {/* FLOATING POPOVER: Muncul saat teks diblok (select) */}
      {selectionPopover && (
        <div
          style={{
            left: `${selectionPopover.x}px`,
            top: `${selectionPopover.y}px`,
            transform:
              selectionPopover.placement === 'above'
                ? 'translate(-50%, -100%)'
                : 'translate(-50%, 0)',
          }}
          className="fixed z-50 w-72 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
              <Tag className="w-3.5 h-3.5 text-blue-700" />
              <span>Beri Kode Kutipan</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectionPopover(null);
                window.getSelection()?.removeAllRanges();
              }}
              className="p-1 text-slate-400 hover:text-slate-700 rounded"
              aria-label="Tutup menu coding"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="px-3.5 py-2 border-b border-slate-100 bg-white">
            <p className="text-xs text-slate-500 italic line-clamp-2">
              “{selectionPopover.text}”
            </p>
          </div>

          <div className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
            {project.codes.length === 0 ? (
              <p className="px-2 py-2 text-xs text-slate-500">
                Belum ada kategori. Buat kategori cepat di bawah:
              </p>
            ) : (
              project.codes.map((code) => {
                const palette = getColorPalette(code.colorId);
                return (
                  <button
                    key={code.id}
                    type="button"
                    onClick={() => handleApplyCode(code.id)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left text-sm text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-sm shrink-0 border"
                        style={{
                          backgroundColor: palette.bg,
                          borderColor: palette.swatch,
                        }}
                      />
                      <span className="truncate font-medium">{code.name}</span>
                    </span>
                    <span className="text-xs text-slate-400 font-mono-tabular">
                      {quoteCountsByCode.get(code.id) ?? 0}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Quick Add Code right inside the popover */}
          <form
            onSubmit={handleQuickCreateAndApply}
            className="p-2.5 border-t border-slate-100 bg-slate-50 space-y-2"
          >
            <div className="flex gap-1.5">
              <input
                type="text"
                value={quickCodeName}
                onChange={(e) => setQuickCodeName(e.target.value)}
                placeholder="+ Kategori baru cepat..."
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={!quickCodeName.trim()}
                className="px-2.5 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:bg-slate-300 rounded-md whitespace-nowrap"
              >
                Terapkan
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {CODE_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setQuickCodeColorId(c.id)}
                  style={{ backgroundColor: c.swatch }}
                  className={`w-4 h-4 rounded ${
                    c.id === quickCodeColorId ? 'ring-2 ring-offset-1 ring-slate-900' : ''
                  }`}
                  title={c.name}
                />
              ))}
            </div>
          </form>
        </div>
      )}

      {/* INSPECTOR POPOVER: Muncul saat mengklik kutipan yang sudah di-highlight */}
      {inspector && inspectedSegments.length > 0 && (
        <div
          style={{
            left: `${inspector.x}px`,
            top: `${inspector.y}px`,
            transform:
              inspector.placement === 'above'
                ? 'translate(-50%, -100%)'
                : 'translate(-50%, 0)',
          }}
          className="fixed z-50 w-80 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
            <span className="text-xs font-semibold text-slate-800">
              Detail Kutipan Terkode
            </span>
            <button
              type="button"
              onClick={() => setInspector(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded"
              aria-label="Tutup detail kutipan"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 space-y-3 max-h-72 overflow-y-auto">
            {inspectedSegments.map((seg) => {
              const code = codeMap.get(seg.codeId);
              if (!code) return null;
              const palette = getColorPalette(code.colorId);

              return (
                <div
                  key={seg.id}
                  className="space-y-2 pb-3 border-b border-slate-100 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border"
                        style={{ backgroundColor: palette.bg, borderColor: palette.swatch }}
                      />
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {code.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSegment(seg.id);
                        const remaining = inspector.segmentIds.filter((id) => id !== seg.id);
                        if (remaining.length === 0) {
                          setInspector(null);
                        } else {
                          setInspector({ ...inspector, segmentIds: remaining });
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded transition-colors whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      Hapus Kode
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      Memo / Catatan Analisis
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={memoDrafts[seg.id] ?? ''}
                        onChange={(e) =>
                          setMemoDrafts((prev) => ({ ...prev, [seg.id]: e.target.value }))
                        }
                        placeholder="Tambahkan catatan peneliti..."
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => onUpdateSegmentMemo(seg.id, memoDrafts[seg.id] ?? '')}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                      >
                        Simpan
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
