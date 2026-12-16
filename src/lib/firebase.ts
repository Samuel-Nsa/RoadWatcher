import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { SavedResearchRecord, SavedTriageRecord, TriageEvaluationResult } from '../types/ai';
import type { Incident, IncidentStatus } from '../types/incident';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export function subscribeToAuthState(
  cb: (user: User | null) => void,
): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  await ensureUserProfile(credential.user);
  return credential.user;
}

export async function signOutOperator(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || 'Field Operator').trim().slice(0, 80) || 'Field Operator';
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        role: 'operator',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

function sanitizeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 120) || `doc-${Date.now()}`;
}

export async function saveIncidentToFirestore(
  uid: string,
  incident: Incident,
): Promise<void> {
  const safeId = sanitizeDocId(incident.id);
  const path = `incidents/${safeId}`;
  try {
    await setDoc(doc(db, 'incidents', safeId), {
      incidentId: safeId.slice(0, 64),
      ownerId: uid,
      title: incident.title.trim().slice(0, 160),
      type: incident.type,
      severity: incident.severity,
      status: incident.status,
      corridor: incident.corridor.trim().slice(0, 64),
      locationName: incident.locationName.trim().slice(0, 120),
      lng: Number(incident.coordinates[0]),
      lat: Number(incident.coordinates[1]),
      lanesAffected: Math.max(0, Math.min(12, Math.trunc(incident.lanesAffected))),
      totalLanes: Math.max(1, Math.min(12, Math.trunc(incident.totalLanes || 4))),
      description: (incident.description || '').trim().slice(0, 600),
      verifiedReports: Math.max(1, Math.min(10000, Math.trunc(incident.verifiedReports || 1))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateIncidentStatusInFirestore(
  incidentId: string,
  status: IncidentStatus,
): Promise<void> {
  const safeId = sanitizeDocId(incidentId);
  const path = `incidents/${safeId}`;
  try {
    const snap = await getDoc(doc(db, 'incidents', safeId));
    if (!snap.exists()) return;
    await updateDoc(doc(db, 'incidents', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchMySavedIncidents(uid: string): Promise<
  Array<{
    id: string;
    incidentId: string;
    title: string;
    severity: string;
    status: string;
    corridor: string;
    locationName: string;
  }>
> {
  const path = 'incidents';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        incidentId: String(data.incidentId ?? d.id),
        title: String(data.title ?? ''),
        severity: String(data.severity ?? 'minor'),
        status: String(data.status ?? 'active'),
        corridor: String(data.corridor ?? ''),
        locationName: String(data.locationName ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTriageDecisionToFirestore(
  uid: string,
  evaluation: TriageEvaluationResult,
): Promise<string> {
  const path = 'triage_decisions';
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      summary: evaluation.summary.trim().slice(0, 400) || 'Traffic Triage Report',
      inputMode: evaluation.inputMode,
      isTrafficHazard: Boolean(evaluation.isTrafficHazard),
      hazardProbability: Number(Math.min(1, Math.max(0, evaluation.hazardProbability))),
      incidentCategory: evaluation.incidentCategory,
      categoryConfidence: Number(Math.min(1, Math.max(0, evaluation.categoryConfidence))),
      dispatchPriority: evaluation.dispatchPriority,
      severity: evaluation.severity,
      severityScore: Number(Math.min(3, Math.max(0, evaluation.severityScore))),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyTriageDecisions(uid: string): Promise<SavedTriageRecord[]> {
  const path = 'triage_decisions';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt?.toDate?.();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        summary: String(data.summary ?? ''),
        inputMode: data.inputMode ?? 'text',
        isTrafficHazard: Boolean(data.isTrafficHazard),
        hazardProbability: Number(data.hazardProbability ?? 0),
        incidentCategory: data.incidentCategory ?? 'hazard',
        categoryConfidence: Number(data.categoryConfidence ?? 0),
        dispatchPriority: data.dispatchPriority ?? 'highway_patrol',
        severity: data.severity ?? 'minor',
        severityScore: Number(data.severityScore ?? 0),
        createdAt: ts instanceof Date ? ts.toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveResearchReportToFirestore(
  uid: string,
  payload: {
    interactionId: string;
    prompt: string;
    corridor: string;
    reportMarkdown: string;
    stepCount: number;
  },
): Promise<string> {
  const path = 'research_reports';
  try {
    const ref = await addDoc(collection(db, path), {
      ownerId: uid,
      interactionId: sanitizeDocId(payload.interactionId).slice(0, 160),
      prompt: payload.prompt.trim().slice(0, 500),
      corridor: payload.corridor.trim().slice(0, 80) || 'Global Network',
      reportMarkdown: payload.reportMarkdown.slice(0, 30000),
      stepCount: Math.max(0, Math.min(500, Math.trunc(payload.stepCount))),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyResearchReports(uid: string): Promise<SavedResearchRecord[]> {
  const path = 'research_reports';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(15),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt?.toDate?.();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? uid),
        interactionId: String(data.interactionId ?? ''),
        prompt: String(data.prompt ?? ''),
        corridor: String(data.corridor ?? ''),
        reportMarkdown: String(data.reportMarkdown ?? ''),
        stepCount: Number(data.stepCount ?? 0),
        createdAt: ts instanceof Date ? ts.toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
