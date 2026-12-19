import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CodeCategory,
  CodedSegment,
  Project,
  Transcript,
  TrashedTranscriptItem,
} from '../types/qualitative';
import { OperationType, db, handleFirestoreError } from './client';

export const TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

function toIsoString(value: unknown, fallback?: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return fallback ?? new Date().toISOString();
}

function toNullableIsoString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return null;
}

export function isExpiredInTrash(deletedAt: string | null | undefined): boolean {
  if (!deletedAt) return false;
  const deletedMs = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedMs)) return false;
  return Date.now() - deletedMs >= TRASH_RETENTION_MS;
}

export function getRemainingTrashDays(deletedAt: string | null | undefined): number {
  if (!deletedAt) return TRASH_RETENTION_DAYS;
  const deletedMs = new Date(deletedAt).getTime();
  if (Number.isNaN(deletedMs)) return TRASH_RETENTION_DAYS;
  const remainingMs = deletedMs + TRASH_RETENTION_MS - Date.now();
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export async function ensureUserPrivateProfile(user: User): Promise<void> {
  const path = `users/${user.uid}/private/info`;
  const ref = doc(db, 'users', user.uid, 'private', 'info');
  try {
    const snap = await getDoc(ref);
    const email = user.email ?? `${user.uid}@user.local`;
    const displayName = (user.displayName || email.split('@')[0] || 'Peneliti').slice(0, 120);

    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: email.slice(0, 254),
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPrivateDisplayName(
  uid: string,
  displayName: string
): Promise<void> {
  const path = `users/${uid}/private/info`;
  const ref = doc(db, 'users', uid, 'private', 'info');
  try {
    const cleanName = displayName.trim().slice(0, 120);
    if (!cleanName) return;
    await updateDoc(ref, {
      displayName: cleanName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserProjectsWithCleanup(uid: string): Promise<{
  activeProjects: Project[];
  trashedProjects: Project[];
  purgedCount: number;
}> {
  const projectsPath = `users/${uid}/projects`;
  try {
    const q = query(
      collection(db, 'users', uid, 'projects'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);

    const activeProjects: Project[] = [];
    const trashedProjects: Project[] = [];
    let purgedCount = 0;

    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      const deletedAt = toNullableIsoString(data.deletedAt);

      if (deletedAt && isExpiredInTrash(deletedAt)) {
        await permanentlyDeleteProjectDocs(uid, docSnap.id);
        purgedCount += 1;
        continue;
      }

      const proj: Project = {
        id: String(data.id || docSnap.id),
        name: String(data.name || 'Proyek Tanpa Nama'),
        description: String(data.description || ''),
        codes: Array.isArray(data.codes) ? (data.codes as CodeCategory[]) : [],
        customStopwords: Array.isArray(data.customStopwords)
          ? (data.customStopwords as string[])
          : [],
        transcripts: [],
        segments: [],
        deletedAt,
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };

      if (deletedAt) {
        trashedProjects.push(proj);
      } else {
        activeProjects.push(proj);
      }
    }

    activeProjects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    trashedProjects.sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));

    return { activeProjects, trashedProjects, purgedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, projectsPath);
  }
}

export async function fetchProjectContentsWithCleanup(
  uid: string,
  projectId: string
): Promise<{
  transcripts: Transcript[];
  trashedTranscripts: Transcript[];
  segments: CodedSegment[];
  purgedCount: number;
}> {
  const transcriptsPath = `users/${uid}/projects/${projectId}/transcripts`;
  const segmentsPath = `users/${uid}/projects/${projectId}/segments`;

  let transcriptsSnap;
  try {
    const tq = query(
      collection(db, 'users', uid, 'projects', projectId, 'transcripts'),
      where('ownerId', '==', uid),
      limit(100)
    );
    transcriptsSnap = await getDocs(tq);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, transcriptsPath);
  }

  let segmentsSnap;
  try {
    const sq = query(
      collection(db, 'users', uid, 'projects', projectId, 'segments'),
      where('ownerId', '==', uid),
      limit(500)
    );
    segmentsSnap = await getDocs(sq);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, segmentsPath);
  }

  const transcripts: Transcript[] = [];
  const trashedTranscripts: Transcript[] = [];
  const expiredTranscriptIds = new Set<string>();
  let purgedCount = 0;

  for (const docSnap of transcriptsSnap.docs) {
    const data = docSnap.data();
    const deletedAt = toNullableIsoString(data.deletedAt);

    if (deletedAt && isExpiredInTrash(deletedAt)) {
      expiredTranscriptIds.add(docSnap.id);
      purgedCount += 1;
      continue;
    }

    const tr: Transcript = {
      id: String(data.id || docSnap.id),
      title: String(data.title || 'Transkrip'),
      roleOrContext: String(data.roleOrContext || ''),
      dateLabel: String(data.dateLabel || ''),
      content: String(data.content || ''),
      deletedAt,
      archivedAt: toNullableIsoString(data.archivedAt),
      tagIds: Array.isArray(data.tagIds) ? (data.tagIds as string[]) : [],
      createdAt: toIsoString(data.createdAt),
      updatedAt: toIsoString(data.updatedAt),
    };

    if (deletedAt) {
      trashedTranscripts.push(tr);
    } else {
      transcripts.push(tr);
    }
  }

  const segments: CodedSegment[] = [];
  const expiredSegmentIds: string[] = [];

  for (const docSnap of segmentsSnap.docs) {
    const data = docSnap.data();
    const segTranscriptId = String(data.transcriptId || '');
    if (expiredTranscriptIds.has(segTranscriptId)) {
      expiredSegmentIds.push(docSnap.id);
      continue;
    }

    segments.push({
      id: String(data.id || docSnap.id),
      transcriptId: segTranscriptId,
      codeId: String(data.codeId || ''),
      startOffset: Number(data.startOffset ?? 0),
      endOffset: Number(data.endOffset ?? 0),
      text: String(data.text || ''),
      memo: String(data.memo || ''),
      createdAt: toIsoString(data.createdAt),
    });
  }

  // Purge expired trashed transcripts & their segments cleanly
  if (expiredTranscriptIds.size > 0) {
    try {
      const batch = writeBatch(db);
      for (const tid of expiredTranscriptIds) {
        batch.delete(doc(db, 'users', uid, 'projects', projectId, 'transcripts', tid));
      }
      for (const sid of expiredSegmentIds) {
        batch.delete(doc(db, 'users', uid, 'projects', projectId, 'segments', sid));
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, transcriptsPath);
    }
  }

  transcripts.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  trashedTranscripts.sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));

  return { transcripts, trashedTranscripts, segments, purgedCount };
}

export async function fetchAllTrashedTranscripts(
  uid: string,
  activeProjects: Project[]
): Promise<TrashedTranscriptItem[]> {
  const items: TrashedTranscriptItem[] = [];
  for (const proj of activeProjects) {
    const path = `users/${uid}/projects/${proj.id}/transcripts`;
    try {
      const q = query(
        collection(db, 'users', uid, 'projects', proj.id, 'transcripts'),
        where('ownerId', '==', uid),
        where('deletedAt', '!=', null),
        limit(50)
      );
      const snap = await getDocs(q);
      for (const docSnap of snap.docs) {
        const data = docSnap.data();
        const deletedAt = toNullableIsoString(data.deletedAt);
        if (!deletedAt) continue;
        if (isExpiredInTrash(deletedAt)) {
          await permanentlyDeleteTranscriptDocs(uid, proj.id, docSnap.id);
          continue;
        }
        items.push({
          projectId: proj.id,
          projectName: proj.name,
          transcript: {
            id: String(data.id || docSnap.id),
            title: String(data.title || 'Transkrip'),
            roleOrContext: String(data.roleOrContext || ''),
            dateLabel: String(data.dateLabel || ''),
            content: String(data.content || ''),
            deletedAt,
            archivedAt: toNullableIsoString(data.archivedAt),
            tagIds: Array.isArray(data.tagIds) ? (data.tagIds as string[]) : [],
            createdAt: toIsoString(data.createdAt),
            updatedAt: toIsoString(data.updatedAt),
          },
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }
  return items;
}

export async function createFullProjectBatch(uid: string, project: Project): Promise<void> {
  const path = `users/${uid}/projects/${project.id}`;
  try {
    const batch = writeBatch(db);
    const projRef = doc(db, 'users', uid, 'projects', project.id);

    batch.set(projRef, {
      id: project.id,
      ownerId: uid,
      name: project.name.slice(0, 160),
      description: (project.description ?? '').slice(0, 1000),
      codes: project.codes.slice(0, 60),
      customStopwords: (project.customStopwords ?? []).slice(0, 200),
      deletedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const tr of project.transcripts) {
      const trRef = doc(db, 'users', uid, 'projects', project.id, 'transcripts', tr.id);
      batch.set(trRef, {
        id: tr.id,
        ownerId: uid,
        projectId: project.id,
        title: tr.title.slice(0, 200),
        roleOrContext: (tr.roleOrContext ?? '').slice(0, 200),
        dateLabel: (tr.dateLabel ?? '').slice(0, 60),
        content: tr.content.slice(0, 900000),
        deletedAt: null,
        archivedAt: tr.archivedAt ? serverTimestamp() : null,
        tagIds: (tr.tagIds ?? []).slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const seg of project.segments) {
      const segRef = doc(db, 'users', uid, 'projects', project.id, 'segments', seg.id);
      batch.set(segRef, {
        id: seg.id,
        ownerId: uid,
        projectId: project.id,
        transcriptId: seg.transcriptId,
        codeId: seg.codeId,
        startOffset: Math.max(0, Math.floor(seg.startOffset)),
        endOffset: Math.max(Math.floor(seg.startOffset) + 1, Math.floor(seg.endOffset)),
        text: seg.text.slice(0, 25000),
        memo: (seg.memo ?? '').slice(0, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateProjectFields(
  uid: string,
  projectId: string,
  fields: Partial<Pick<Project, 'name' | 'description' | 'codes' | 'customStopwords'>>
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (fields.name !== undefined) payload.name = fields.name.slice(0, 160);
    if (fields.description !== undefined) payload.description = fields.description.slice(0, 1000);
    if (fields.codes !== undefined) payload.codes = fields.codes.slice(0, 60);
    if (fields.customStopwords !== undefined)
      payload.customStopwords = fields.customStopwords.slice(0, 200);

    await updateDoc(doc(db, 'users', uid, 'projects', projectId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moveProjectToTrashDoc(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId), {
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreProjectFromTrashDoc(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId), {
      deletedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function permanentlyDeleteProjectDocs(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    const tSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'projects', projectId, 'transcripts'),
        where('ownerId', '==', uid),
        limit(200)
      )
    );
    const sSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'projects', projectId, 'segments'),
        where('ownerId', '==', uid),
        limit(500)
      )
    );

    const refs = [
      ...sSnap.docs.map((d) => d.ref),
      ...tSnap.docs.map((d) => d.ref),
      doc(db, 'users', uid, 'projects', projectId),
    ];

    // Commit in chunks of 400 to respect Firestore 500-op batch cap
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createTranscriptDoc(
  uid: string,
  projectId: string,
  tr: Transcript
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/transcripts/${tr.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'projects', projectId, 'transcripts', tr.id), {
      id: tr.id,
      ownerId: uid,
      projectId,
      title: tr.title.slice(0, 200),
      roleOrContext: (tr.roleOrContext ?? '').slice(0, 200),
      dateLabel: (tr.dateLabel ?? '').slice(0, 60),
      content: tr.content.slice(0, 900000),
      deletedAt: null,
      archivedAt: tr.archivedAt ? serverTimestamp() : null,
      tagIds: (tr.tagIds ?? []).slice(0, 30),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTranscriptDoc(
  uid: string,
  projectId: string,
  transcriptId: string,
  fields: Pick<Transcript, 'title' | 'roleOrContext' | 'dateLabel' | 'content'>
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/transcripts/${transcriptId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId, 'transcripts', transcriptId), {
      title: fields.title.slice(0, 200),
      roleOrContext: (fields.roleOrContext ?? '').slice(0, 200),
      dateLabel: (fields.dateLabel ?? '').slice(0, 60),
      content: fields.content.slice(0, 900000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moveTranscriptToTrashDoc(
  uid: string,
  projectId: string,
  transcriptId: string
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/transcripts/${transcriptId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId, 'transcripts', transcriptId), {
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function restoreTranscriptFromTrashDoc(
  uid: string,
  projectId: string,
  transcriptId: string
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/transcripts/${transcriptId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId, 'transcripts', transcriptId), {
      deletedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setTranscriptArchiveDoc(
  uid: string,
  projectId: string,
  transcriptId: string,
  archive: boolean
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/transcripts/${transcriptId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId, 'transcripts', transcriptId), {
      archivedAt: archive ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTranscriptTagsDoc(
  uid: string,
  projectId: string,
  transcriptId: string,
  tagIds: string[]
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/transcripts/${transcriptId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId, 'transcripts', transcriptId), {
      tagIds: Array.from(new Set(tagIds)).slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function permanentlyDeleteTranscriptDocs(
  uid: string,
  projectId: string,
  transcriptId: string
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/transcripts/${transcriptId}`;
  try {
    const sSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'projects', projectId, 'segments'),
        where('ownerId', '==', uid),
        where('transcriptId', '==', transcriptId),
        limit(500)
      )
    );
    const batch = writeBatch(db);
    for (const d of sSnap.docs) {
      batch.delete(d.ref);
    }
    batch.delete(doc(db, 'users', uid, 'projects', projectId, 'transcripts', transcriptId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createSegmentDoc(
  uid: string,
  projectId: string,
  seg: CodedSegment
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/segments/${seg.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'projects', projectId, 'segments', seg.id), {
      id: seg.id,
      ownerId: uid,
      projectId,
      transcriptId: seg.transcriptId,
      codeId: seg.codeId,
      startOffset: Math.max(0, Math.floor(seg.startOffset)),
      endOffset: Math.max(Math.floor(seg.startOffset) + 1, Math.floor(seg.endOffset)),
      text: seg.text.slice(0, 25000),
      memo: (seg.memo ?? '').slice(0, 2000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSegmentDoc(
  uid: string,
  projectId: string,
  segmentId: string,
  fields: Partial<Pick<CodedSegment, 'memo' | 'startOffset' | 'endOffset'>>
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/segments/${segmentId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (fields.memo !== undefined) payload.memo = fields.memo.slice(0, 2000);
    if (fields.startOffset !== undefined)
      payload.startOffset = Math.max(0, Math.floor(fields.startOffset));
    if (fields.endOffset !== undefined) payload.endOffset = Math.floor(fields.endOffset);

    await updateDoc(doc(db, 'users', uid, 'projects', projectId, 'segments', segmentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSegmentDoc(
  uid: string,
  projectId: string,
  segmentId: string
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}/segments/${segmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId, 'segments', segmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
