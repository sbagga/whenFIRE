import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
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
  isPublic: boolean;
  publicShareId: string | null;
  schemaVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface SaveCloudProfileInput {
  id?: string;
  name: string;
  planData: RetirementPlanData;
  activePresetId: string | null;
  isPublic?: boolean;
  publicShareId?: string | null;
  createdAt?: string;
}

/**
 * Strictly anonymous public profile record stored in Firestore `publicProfiles/{id}`.
 * Never contains user email, Google display name, photo URL, or account UID.
 */
export interface PublicSharedProfile {
  id: string;
  title: string;
  planData: RetirementPlanData;
  schemaVersion: number;
  publishedAt: string;
  updatedAt: string;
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

function generateShareId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pub_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `pub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function sanitizeProfileName(name: string): string {
  const trimmed = name.trim().slice(0, 100);
  return trimmed || 'My Retirement Plan';
}

export function buildPublicShareUrl(shareId: string): string {
  if (typeof window === 'undefined') {
    return `https://whenfire.fyi/?share=${encodeURIComponent(shareId)}`;
  }
  const basePath = window.location.pathname || '/';
  return `${window.location.origin}${basePath}?share=${encodeURIComponent(shareId)}`;
}

function sanitizePlanDataForStorage(planData: RetirementPlanData): RetirementPlanData {
  const normalized = normalizeImportedJson(planData, DEFAULT_PLAN_DATA);
  return stripUndefinedDeep({
    assumptions: {
      ...normalized.assumptions,
      country: (normalized.assumptions.country || '').trim().slice(0, 80),
      city: (normalized.assumptions.city || '').trim().slice(0, 80),
    },
    profiles: normalized.profiles,
    expenses: normalized.expenses,
    incomes: normalized.incomes,
    assets: normalized.assets,
  });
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
      const publicShareId =
        typeof data.publicShareId === 'string' && data.publicShareId.trim()
          ? data.publicShareId.trim()
          : null;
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
        isPublic: Boolean(data.isPublic && publicShareId),
        publicShareId,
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
  const cleanPlanData = sanitizePlanDataForStorage(input.planData);
  const nowIso = new Date().toISOString();
  const publicShareId =
    input.publicShareId && input.publicShareId.trim()
      ? input.publicShareId.trim()
      : null;
  const isPublic = Boolean(input.isPublic && publicShareId);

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
    isPublic,
    publicShareId,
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
    isPublic,
    publicShareId,
    schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
    createdAt: createdAtIso,
    updatedAt: nowIso,
  };
}

/**
 * Saves the user's private plan AND publishes an anonymous snapshot to `publicProfiles/{shareId}`.
 * Personal account data (Google display name, email, avatar, UID) is NEVER written to `publicProfiles`.
 */
export async function saveAndPublishCloudProfile(
  uid: string,
  input: SaveCloudProfileInput & { publicTitle: string }
): Promise<{ savedProfile: SavedCloudProfile; publicProfile: PublicSharedProfile }> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  const planId = input.id?.trim() || generatePlanId();
  const existingShareId =
    input.publicShareId && input.publicShareId.trim()
      ? input.publicShareId.trim()
      : null;
  const shareId = existingShareId || generateShareId();
  const isUpdatingExistingShare = Boolean(existingShareId);

  const cleanPrivateName = sanitizeProfileName(input.name);
  const cleanPublicTitle = sanitizeProfileName(input.publicTitle);
  const cleanPlanData = sanitizePlanDataForStorage(input.planData);
  const nowIso = new Date().toISOString();

  let createdAtValue: Timestamp | ReturnType<typeof serverTimestamp> =
    serverTimestamp();
  let createdAtIso = nowIso;
  if (input.createdAt && !Number.isNaN(Date.parse(input.createdAt))) {
    createdAtValue = Timestamp.fromDate(new Date(input.createdAt));
    createdAtIso = input.createdAt;
  }

  const batch = writeBatch(db);

  // 1. Private user plan document
  const planRef = doc(db, 'users', uid, 'plans', planId);
  batch.set(planRef, {
    name: cleanPrivateName,
    planData: cleanPlanData,
    activePresetId: input.activePresetId ?? null,
    isPublic: true,
    publicShareId: shareId,
    schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
    createdAt: createdAtValue,
    updatedAt: serverTimestamp(),
  });

  // 2. Active plan pointer on private user doc
  batch.set(
    doc(db, 'users', uid),
    {
      activePlanId: planId,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  // 3. Private ownership record (not publicly readable/listable; binds ownerUid -> shareId)
  const ownerRef = doc(db, 'publicProfileOwners', shareId);
  if (!isUpdatingExistingShare) {
    batch.set(ownerRef, {
      ownerUid: uid,
      planId,
      updatedAt: serverTimestamp(),
    });
  }

  // 4. Strictly anonymous public profile snapshot (ZERO PII fields allowed)
  const publicRef = doc(db, 'publicProfiles', shareId);
  batch.set(publicRef, {
    title: cleanPublicTitle,
    planData: cleanPlanData,
    schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
    publishedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  const normalizedPlan = normalizeImportedJson(cleanPlanData, DEFAULT_PLAN_DATA);

  return {
    savedProfile: {
      id: planId,
      name: cleanPrivateName,
      planData: normalizedPlan,
      activePresetId: input.activePresetId ?? null,
      isPublic: true,
      publicShareId: shareId,
      schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
      createdAt: createdAtIso,
      updatedAt: nowIso,
    },
    publicProfile: {
      id: shareId,
      title: cleanPublicTitle,
      planData: normalizedPlan,
      schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
      publishedAt: nowIso,
      updatedAt: nowIso,
    },
  };
}

/**
 * Unpublishes a shared profile by deleting the anonymous public snapshot and ownership mapping,
 * while preserving the user's private cloud copy.
 */
export async function unpublishCloudProfile(
  uid: string,
  profile: SavedCloudProfile
): Promise<SavedCloudProfile> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  const nowIso = new Date().toISOString();
  const cleanPlanData = sanitizePlanDataForStorage(profile.planData);
  const createdAtValue = !Number.isNaN(Date.parse(profile.createdAt))
    ? Timestamp.fromDate(new Date(profile.createdAt))
    : serverTimestamp();

  const batch = writeBatch(db);
  if (profile.publicShareId) {
    batch.delete(doc(db, 'publicProfiles', profile.publicShareId));
    batch.delete(doc(db, 'publicProfileOwners', profile.publicShareId));
  }

  batch.set(doc(db, 'users', uid, 'plans', profile.id), {
    name: sanitizeProfileName(profile.name),
    planData: cleanPlanData,
    activePresetId: profile.activePresetId ?? null,
    isPublic: false,
    publicShareId: null,
    schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
    createdAt: createdAtValue,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  return {
    ...profile,
    isPublic: false,
    publicShareId: null,
    updatedAt: nowIso,
  };
}

export async function deleteCloudProfile(
  uid: string,
  planId: string,
  wasActive: boolean,
  publicShareId?: string | null
): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  if (publicShareId) {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'publicProfiles', publicShareId));
    batch.delete(doc(db, 'publicProfileOwners', publicShareId));
    batch.delete(doc(db, 'users', uid, 'plans', planId));
    await batch.commit();
  } else {
    await deleteDoc(doc(db, 'users', uid, 'plans', planId));
  }

  if (wasActive) {
    await setActiveCloudProfileId(uid, null);
  }
}

export async function listPublicProfiles(
  maxCount = 24
): Promise<PublicSharedProfile[]> {
  const db = getFirebaseDb();
  if (!db) return [];

  const q = query(
    collection(db, 'publicProfiles'),
    orderBy('updatedAt', 'desc'),
    limit(maxCount)
  );
  const snapshot = await getDocs(q);
  const results: PublicSharedProfile[] = [];

  for (const docSnap of snapshot.docs) {
    const data = docSnap.data();
    try {
      const normalized = normalizeImportedJson(data.planData, DEFAULT_PLAN_DATA);
      results.push({
        id: docSnap.id,
        title:
          typeof data.title === 'string' && data.title.trim()
            ? data.title.trim()
            : 'Shared Retirement Plan',
        planData: normalized,
        schemaVersion:
          typeof data.schemaVersion === 'number'
            ? data.schemaVersion
            : CLOUD_PROFILE_SCHEMA_VERSION,
        publishedAt: timestampToIso(data.publishedAt),
        updatedAt: timestampToIso(data.updatedAt),
      });
    } catch {
      // Skip malformed public docs
    }
  }
  return results;
}

export async function getPublicProfileById(
  shareId: string
): Promise<PublicSharedProfile | null> {
  const db = getFirebaseDb();
  if (!db) return null;

  const cleanId = shareId.trim();
  if (!cleanId || cleanId.length > 64) return null;

  const snap = await getDoc(doc(db, 'publicProfiles', cleanId));
  if (!snap.exists()) return null;

  const data = snap.data();
  const normalized = normalizeImportedJson(data.planData, DEFAULT_PLAN_DATA);
  return {
    id: snap.id,
    title:
      typeof data.title === 'string' && data.title.trim()
        ? data.title.trim()
        : 'Shared Retirement Plan',
    planData: normalized,
    schemaVersion:
      typeof data.schemaVersion === 'number'
        ? data.schemaVersion
        : CLOUD_PROFILE_SCHEMA_VERSION,
    publishedAt: timestampToIso(data.publishedAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

/**
 * Updates any public profile in `publicProfiles/{shareId}` (enforced server-side by
 * Firestore Security Rules: only the profile owner or verified admin saaransh@gmail.com).
 * Zero PII is ever written to `publicProfiles`.
 */
export async function updatePublicProfileAsAdmin(input: {
  id: string;
  title: string;
  planData: RetirementPlanData;
  publishedAt?: string;
}): Promise<PublicSharedProfile> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  const shareId = input.id.trim();
  const cleanTitle = sanitizeProfileName(input.title);
  const cleanPlanData = sanitizePlanDataForStorage(input.planData);
  const nowIso = new Date().toISOString();

  let publishedAtValue: Timestamp | ReturnType<typeof serverTimestamp> =
    serverTimestamp();
  let publishedAtIso = nowIso;
  if (input.publishedAt && !Number.isNaN(Date.parse(input.publishedAt))) {
    publishedAtValue = Timestamp.fromDate(new Date(input.publishedAt));
    publishedAtIso = input.publishedAt;
  }

  await setDoc(doc(db, 'publicProfiles', shareId), {
    title: cleanTitle,
    planData: cleanPlanData,
    schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
    publishedAt: publishedAtValue,
    updatedAt: serverTimestamp(),
  });

  return {
    id: shareId,
    title: cleanTitle,
    planData: normalizeImportedJson(cleanPlanData, DEFAULT_PLAN_DATA),
    schemaVersion: CLOUD_PROFILE_SCHEMA_VERSION,
    publishedAt: publishedAtIso,
    updatedAt: nowIso,
  };
}

/**
 * Removes any public profile and its private ownership mapping (enforced server-side by
 * Firestore Security Rules: only the profile owner or verified admin saaransh@gmail.com).
 */
export async function deletePublicProfileAsAdmin(shareId: string): Promise<void> {
  const db = getFirebaseDb();
  if (!db) {
    throw new Error('Firebase is not configured.');
  }

  const cleanId = shareId.trim();
  const batch = writeBatch(db);
  batch.delete(doc(db, 'publicProfiles', cleanId));
  batch.delete(doc(db, 'publicProfileOwners', cleanId));
  await batch.commit();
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
