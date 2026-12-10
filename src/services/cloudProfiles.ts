import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { DEFAULT_PLAN_DATA } from '../defaultData';
import { getFirebaseDb } from '../firebase';
import { normalizeImportedJson } from '../simulation';
import { RetirementPlanData } from '../types';

export const CLOUD_PROFILE_SCHEMA_VERSION = 1;

export interface SavedCloudProfile {
  id: string;
  name: string;
  planData: RetirementPlanData;
  activePresetId: string | null;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface SaveCloudProfileInput {
  id?: string;
  name: string;
  planData: RetirementPlanData;
  activePresetId: string | null;
  createdAt?: string;
}

/**
 * Recursively strips `undefined` object properties so Firestore never fails with
 * "Unsupported field value: undefined", and guards against non-finite numbers.
 */
function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      cleaned[k] = stripUndefinedDeep(v);
    }
    return cleaned as T;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) {
    return 0 as unknown as T;
  }
  return value;
}

function timestampToIso(raw: unknown): string {
  if (raw instanceof Timestamp) {
    return raw.toDate().toISOString();
  }
  if (
    raw &&
    typeof raw === 'object' &&
    'toDate' in raw &&
    typeof (raw as { toDate: unknown }).toDate === 'function'
  ) {
    try {
      return ((raw as { toDate: () => Date }).toDate()).toISOString();
    } catch {
      // Fall through
    }
  }
  if (typeof raw === 'string' && !Number.isNaN(Date.parse(raw))) {
    return raw;
  }
  return new Date().toISOString();
}

function generatePlanId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `plan_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `plan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitizeProfileName(name: string): string {
  const trimmed = name.trim().slice(0, 100);
  return trimmed || 'My Retirement Plan';
}

export async function listCloudProfiles(uid: string): Promise<SavedCloudProfile[]> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  const plansCol = collection(db, 'users', uid, 'plans');
  const q = query(plansCol, orderBy('updatedAt', 'desc'));
  const snapshot = await getDocs(q);

  const results: SavedCloudProfile[] = [];
  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    try {
      const normalized = normalizeImportedJson(data.planData, DEFAULT_PLAN_DATA);
      results.push({
        id: docSnap.id,
        name:
          typeof data.name === 'string' && data.name.trim()
            ? data.name.trim()
            : 'Saved Plan',
        planData: normalized,
        activePresetId:
          typeof data.activePresetId === 'string' && data.activePresetId
            ? data.activePresetId
            : null,
        schemaVersion:
          typeof data.schemaVersion === 'number'
            ? data.schemaVersion
            : CLOUD_PROFILE_SCHEMA_VERSION,
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      });
    } catch {
      // Skip malformed documents rather than breaking the whole list
    }
  }
  return results;
}

export async function getActiveCloudProfileId(uid: string): Promise<string | null> {
  const db = getFirebaseDb();
  if (!db) return null;

  const userRef = doc(db, 'users', uid);
  const snap = await getDoc(userRef);
  if (!snap.exists()) return null;
  const activePlanId = snap.data()?.activePlanId;
  return typeof activePlanId === 'string' && activePlanId ? activePlanId : null;
}

export async function setActiveCloudProfileId(
  uid: string,
  planId: string | null
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) return;

  const userRef = doc(db, 'users', uid);
  await setDoc(
    userRef,
    {
      activePlanId: planId,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function saveCloudProfile(
  uid: string,
  input: SaveCloudProfileInput
): Promise<SavedCloudProfile> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  const planId = input.id?.trim() || generatePlanId();
  const cleanName = sanitizeProfileName(input.name);
  const cleanPlanData = stripUndefinedDeep(input.planData);
  const nowIso = new Date().toISOString();

  let createdAtValue: Timestamp | ReturnType<typeof serverTimestamp> =
    serverTimestamp();
  let createdAtIso = nowIso;
  if (input.createdAt && !Number.isNaN(Date.parse(input.createdAt))) {
    createdAtValue = Timestamp.fromDate(new Date(input.createdAt));
    createdAtIso = input.createdAt;
  }

  const planRef = doc(db, 'users', uid, 'plans', planId);
  await setDoc(planRef, {
    name: cleanName,
    planData: cleanPlanData,
    activePresetId: input.activePresetId ?? null,
    schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
    createdAt: createdAtValue,
    updatedAt: serverTimestamp(),
  });

  // Record the user's most recently saved active plan pointer (non-PII)
  await setActiveCloudProfileId(uid, planId);

  return {
    id: planId,
    name: cleanName,
    planData: normalizeImportedJson(cleanPlanData, DEFAULT_PLAN_DATA),
    activePresetId: input.activePresetId ?? null,
    schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
    createdAt: createdAtIso,
    updatedAt: nowIso,
  };
}

export async function deleteCloudProfile(
  uid: string,
  planId: string,
  wasActive: boolean
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  await deleteDoc(doc(db, 'users', uid, 'plans', planId));
  if (wasActive) {
    await setActiveCloudProfileId(uid, null);
  }
}

export function formatFirebaseError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Redirecting to Google Sign-In...';
    case 'auth/unauthorized-domain':
      return `This domain (${window.location.hostname}) is not authorized for Google Sign-In on whenFIRE-app. Add it under Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled yet on whenFIRE-app. Enable Google under Firebase Console → Authentication → Sign-in method.';
    case 'auth/invalid-api-key':
      return 'Invalid Firebase Web API key. Check VITE_FIREBASE_API_KEY in your environment config.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Google Sign-In. Check your internet connection and retry.';
    case 'permission-denied':
      return 'Cloud storage rejected this request. Make sure you are signed in and Firestore security rules are deployed.';
    case 'unavailable':
      return 'Cloud Firestore is temporarily unreachable. Your plan is still saved locally in this browser.';
    default:
      if (err instanceof Error && err.message) {
        return err.message;
      }
      return 'An unexpected error occurred while syncing with Google Cloud.';
  }
}
