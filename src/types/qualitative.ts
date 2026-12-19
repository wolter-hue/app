export interface CodeColorPalette {
  id: string;
  name: string;
  bg: string;
  bgHover: string;
  swatch: string;
  border: string;
  text: string;
}

export interface CodeCategory {
  id: string;
  name: string;
  colorId: string;
  description?: string;
  createdAt: string;
}

export interface Transcript {
  id: string;
  title: string;
  roleOrContext?: string;
  dateLabel?: string;
  content: string;
  deletedAt?: string | null;
  archivedAt?: string | null;
  tagIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CodedSegment {
  id: string;
  transcriptId: string;
  codeId: string;
  startOffset: number;
  endOffset: number;
  text: string;
  memo?: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  transcripts: Transcript[];
  codes: CodeCategory[];
  segments: CodedSegment[];
  customStopwords: string[];
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  projects: Project[];
  activeProjectId: string;
  activeTranscriptId: string | null;
}

export type WorkspaceTab = 'coding' | 'recap' | 'frequency' | 'tags' | 'archive' | 'trash' | 'profile';

export interface WordStat {
  word: string;
  count: number;
  percentage: number;
}

export interface TrashedTranscriptItem {
  projectId: string;
  projectName: string;
  transcript: Transcript;
}
