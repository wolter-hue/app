import { createInitialDemoProject } from '../data/defaultData';
import { AppState } from '../types/qualitative';

const STORAGE_KEY = 'nalarkual_workspace_v1';

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (parsed && Array.isArray(parsed.projects) && parsed.projects.length > 0) {
        const activeProject =
          parsed.projects.find((p) => p.id === parsed.activeProjectId) ?? parsed.projects[0];
        const activeTranscriptId =
          activeProject.transcripts.find((t) => t.id === parsed.activeTranscriptId)?.id ??
          activeProject.transcripts[0]?.id ??
          null;

        return {
          projects: parsed.projects.map((p) => ({
            ...p,
            customStopwords: Array.isArray(p.customStopwords) ? p.customStopwords : [],
            codes: Array.isArray(p.codes) ? p.codes : [],
            transcripts: Array.isArray(p.transcripts) ? p.transcripts : [],
            segments: Array.isArray(p.segments) ? p.segments : [],
          })),
          activeProjectId: activeProject.id,
          activeTranscriptId,
        };
      }
    }
  } catch {
    // Fallback to initial demo state if localStorage is unavailable or corrupted
  }

  const demo = createInitialDemoProject();
  return {
    projects: [demo],
    activeProjectId: demo.id,
    activeTranscriptId: demo.transcripts[0]?.id ?? null,
  };
}

export function saveAppState(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
