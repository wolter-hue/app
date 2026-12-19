/**
 * Dirty Dozen Security Test Specification for NalarKual Firestore Rules.
 * Run against Firebase Local Emulator Suite when testing rules locally.
 */
export interface DirtyDozenCase {
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    name: '1. Unauthenticated Project Read',
    path: '/users/u1/projects/proj-1',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified Email Create Project',
    path: '/users/u1/projects/proj-1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: false },
    payload: { id: 'proj-1', ownerId: 'u1', name: 'Test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-User Read Attempt',
    path: '/users/u1/projects/proj-1',
    operation: 'get',
    auth: { uid: 'u2', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. OwnerId Spoofing on Create',
    path: '/users/u1/projects/proj-1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'proj-1', ownerId: 'u2', name: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow Ghost Field Injection',
    path: '/users/u1/projects/proj-1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'proj-1', ownerId: 'u1', name: 'Shadow', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Document ID Poisoning',
    path: '/users/u1/projects/invalid$id..hack',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'invalid$id..hack', ownerId: 'u1', name: 'Poison' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Forged Client Timestamp',
    path: '/users/u1/projects/proj-1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'proj-1', ownerId: 'u1', name: 'Past', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Immutable CreatedAt Mutation',
    path: '/users/u1/projects/proj-1',
    operation: 'update',
    auth: { uid: 'u1', email_verified: true },
    payload: { createdAt: '2026-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Orphaned Transcript Without Parent Project',
    path: '/users/u1/projects/missing-proj/transcripts/tr-1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'tr-1', ownerId: 'u1', projectId: 'missing-proj', title: 'Orphan', content: 'abc' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Orphaned CodedSegment Without Transcript',
    path: '/users/u1/projects/proj-1/segments/seg-1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'seg-1', ownerId: 'u1', projectId: 'proj-1', transcriptId: 'missing-tr' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized Array Resource Exhaustion',
    path: '/users/u1/projects/proj-1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'proj-1', ownerId: 'u1', name: 'Big', codes: new Array(100).fill({}) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Invalid CodedSegment Offset Range',
    path: '/users/u1/projects/proj-1/segments/seg-1',
    operation: 'create',
    auth: { uid: 'u1', email_verified: true },
    payload: { id: 'seg-1', ownerId: 'u1', projectId: 'proj-1', startOffset: 20, endOffset: 10 },
    expected: 'PERMISSION_DENIED',
  },
];
