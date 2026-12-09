import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

export interface PlayerProfileRecord {
  uid: string;
  callsign: string;
  accentColor: string;
  cash: number;
  missionsCompleted: number;
  takedowns: number;
  highestWanted: number;
  isPublic: boolean;
}

const CALLSIGN_REGEX = /^[a-zA-Z0-9 _-]+$/;
const HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

export function sanitizeCallsignInput(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 24);
  if (cleaned.length < 2 || !CALLSIGN_REGEX.test(cleaned)) {
    return 'KarachiDriver';
  }
  return cleaned;
}

export function sanitizeAccentColor(raw: string): string {
  return HEX_REGEX.test(raw) ? raw : '#10b981';
}

function clampStat(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(max, Math.round(value)));
}

export async function loadMyProfile(uid: string): Promise<PlayerProfileRecord | null> {
  const path = `publicProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid ?? uid),
      callsign: sanitizeCallsignInput(String(data.callsign ?? 'KarachiDriver')),
      accentColor: sanitizeAccentColor(String(data.accentColor ?? '#10b981')),
      cash: clampStat(Number(data.cash ?? 25000), 999999999),
      missionsCompleted: clampStat(Number(data.missionsCompleted ?? 0), 100000),
      takedowns: clampStat(Number(data.takedowns ?? 0), 100000),
      highestWanted: clampStat(Number(data.highestWanted ?? 0), 5),
      isPublic: Boolean(data.isPublic ?? true),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveMyProfile(profile: Omit<PlayerProfileRecord, 'uid'>): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const uid = user.uid;
  const ref = doc(db, 'publicProfiles', uid);
  const path = `publicProfiles/${uid}`;

  const cleanCallsign = sanitizeCallsignInput(profile.callsign);
  const cleanColor = sanitizeAccentColor(profile.accentColor);
  const cleanCash = clampStat(profile.cash, 999999999);
  const cleanMissions = clampStat(profile.missionsCompleted, 100000);
  const cleanTakedowns = clampStat(profile.takedowns, 100000);
  const cleanWanted = clampStat(profile.highestWanted, 5);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid,
        callsign: cleanCallsign,
        accentColor: cleanColor,
        cash: Math.min(cleanCash, 50000),
        missionsCompleted: Math.min(cleanMissions, 1),
        takedowns: cleanTakedowns,
        highestWanted: cleanWanted,
        isPublic: Boolean(profile.isPublic),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const prev = existing.data();
      const prevCash = clampStat(Number(prev.cash ?? 0), 999999999);
      const prevMissions = clampStat(Number(prev.missionsCompleted ?? 0), 100000);
      const cappedCash = Math.min(cleanCash, prevCash + 50000);
      const cappedMissions = Math.max(prevMissions, Math.min(cleanMissions, prevMissions + 1));

      await updateDoc(ref, {
        callsign: cleanCallsign,
        accentColor: cleanColor,
        cash: cappedCash,
        missionsCompleted: cappedMissions,
        takedowns: cleanTakedowns,
        highestWanted: cleanWanted,
        isPublic: Boolean(profile.isPublic),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboard(): Promise<PlayerProfileRecord[]> {
  if (!auth.currentUser) return [];
  const path = 'publicProfiles';
  try {
    const q = query(
      collection(db, 'publicProfiles'),
      where('isPublic', '==', true),
      limit(30),
    );
    const snap = await getDocs(q);
    const entries: PlayerProfileRecord[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      entries.push({
        uid: String(d.uid ?? docSnap.id),
        callsign: sanitizeCallsignInput(String(d.callsign ?? 'Driver')),
        accentColor: sanitizeAccentColor(String(d.accentColor ?? '#10b981')),
        cash: clampStat(Number(d.cash ?? 0), 999999999),
        missionsCompleted: clampStat(Number(d.missionsCompleted ?? 0), 100000),
        takedowns: clampStat(Number(d.takedowns ?? 0), 100000),
        highestWanted: clampStat(Number(d.highestWanted ?? 0), 5),
        isPublic: true,
      });
    });
    entries.sort((a, b) => b.cash - a.cash);
    return entries.slice(0, 15);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
