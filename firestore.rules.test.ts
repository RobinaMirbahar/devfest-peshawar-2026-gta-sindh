/**
 * Security Rules Verification Spec for Vice Bay Online (/publicProfiles/{uid})
 * Covers all 12 adversarial payloads defined in security_spec.md.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated create blocked',
    operation: 'create',
    path: '/publicProfiles/userA',
    auth: null,
    payload: { uid: 'userA', callsign: 'SindhRider', accentColor: '#10b981', cash: 0, missionsCompleted: 0, takedowns: 0, highestWanted: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email write blocked',
    operation: 'create',
    path: '/publicProfiles/userA',
    auth: { uid: 'userA', email_verified: false },
    payload: { uid: 'userA', callsign: 'SindhRider', accentColor: '#10b981', cash: 0, missionsCompleted: 0, takedowns: 0, highestWanted: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Path identity spoofing blocked',
    operation: 'create',
    path: '/publicProfiles/userB',
    auth: { uid: 'userA', email_verified: true },
    payload: { uid: 'userA', callsign: 'Spoofer', accentColor: '#10b981', cash: 0, missionsCompleted: 0, takedowns: 0, highestWanted: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Payload UID spoofing blocked',
    operation: 'create',
    path: '/publicProfiles/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { uid: 'userB', callsign: 'Spoofer', accentColor: '#10b981', cash: 0, missionsCompleted: 0, takedowns: 0, highestWanted: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow / ghost field injection blocked',
    operation: 'create',
    path: '/publicProfiles/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { uid: 'userA', callsign: 'Ghost', accentColor: '#10b981', cash: 0, missionsCompleted: 0, takedowns: 0, highestWanted: 0, isPublic: true, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID poisoning (>128 chars or invalid chars) blocked',
    operation: 'create',
    path: `/publicProfiles/${'a'.repeat(140)}`,
    auth: { uid: 'a'.repeat(140), email_verified: true },
    payload: { uid: 'a'.repeat(140), callsign: 'LongId', accentColor: '#10b981', cash: 0, missionsCompleted: 0, takedowns: 0, highestWanted: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'XSS callsign pattern rejected',
    operation: 'create',
    path: '/publicProfiles/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { uid: 'userA', callsign: '<script>alert(1)</script>', accentColor: '#10b981', cash: 0, missionsCompleted: 0, takedowns: 0, highestWanted: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid hex accentColor rejected',
    operation: 'create',
    path: '/publicProfiles/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { uid: 'userA', callsign: 'KarachiAce', accentColor: 'javascript:x', cash: 0, missionsCompleted: 0, takedowns: 0, highestWanted: 0, isPublic: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Negative cash or out-of-range wanted level rejected',
    operation: 'update',
    path: '/publicProfiles/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { cash: -500, highestWanted: 99 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable createdAt mutation rejected',
    operation: 'update',
    path: '/publicProfiles/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Client-forged updatedAt timestamp rejected',
    operation: 'update',
    path: '/publicProfiles/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: { cash: 5000, updatedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Private profile read by non-owner rejected',
    operation: 'get',
    path: '/publicProfiles/privateUserB',
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
