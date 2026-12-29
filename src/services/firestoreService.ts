import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  query,
  Unsubscribe,
  QuerySnapshot,
  DocumentData,
} from 'firebase/firestore';
import { auth, db as firestore } from '../config/firebase.config';
import { Item } from '../types/item.types';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'unavailable';

const SYNC_TIMEOUT_MS = 6000;
const MAX_FIRESTORE_BYTES = 900_000;

let currentSyncStatus: CloudSyncStatus = 'local';
let cloudDisabledReason: string | null = null;
const statusListeners = new Set<(status: CloudSyncStatus, reason: string | null) => void>();

function setSyncStatus(status: CloudSyncStatus, reason: string | null = null) {
  currentSyncStatus = status;
  cloudDisabledReason = reason;
  statusListeners.forEach((listener) => listener(status, reason));
}

export function getSyncStatus(): { status: CloudSyncStatus; reason: string | null } {
  return { status: currentSyncStatus, reason: cloudDisabledReason };
}

export function onSyncStatusChange(
  listener: (status: CloudSyncStatus, reason: string | null) => void
): () => void {
  statusListeners.add(listener);
  listener(currentSyncStatus, cloudDisabledReason);
  return () => {
    statusListeners.delete(listener);
  };
}

export function resetCloudSyncState(): void {
  cloudDisabledReason = null;
  setSyncStatus(auth.currentUser ? 'syncing' : 'local', null);
}

function getUserId(): string | null {
  return auth.currentUser?.uid || null;
}

function getItemsCollection() {
  const userId = getUserId();
  if (!userId) return null;
  return collection(firestore, 'users', userId, 'items');
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

function handleCloudError(error: any): void {
  const code = error?.code || '';
  const message = String(error?.message || '');

  if (
    code === 'permission-denied' ||
    code === 'failed-precondition' ||
    code === 'unavailable' ||
    message.includes('has not been used') ||
    message.includes('disabled') ||
    message.includes('timed out')
  ) {
    setSyncStatus(
      'unavailable',
      'Changes are saved locally on this device. Enable Cloud Firestore in Firebase Console to sync across devices.'
    );
  }
}

function buildFirestorePayload(item: Item) {
  const basePayload = {
    id: item.id,
    name: item.name,
    description: item.description || null,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt ?? Date.now(),
    imageUrl: item.imageUrl || null,
    labels: item.labels || [],
    audioUrl: item.audioUrl || null,
    audioTranscription: item.audioTranscription || null,
    latitude: item.latitude !== undefined ? item.latitude : null,
    longitude: item.longitude !== undefined ? item.longitude : null,
    locationName: item.locationName || null,
    isPinned: Boolean(item.isPinned),
    category: item.category || null,
  };

  // Guard against Firestore's 1 MiB document limit by omitting oversized inline media from cloud doc
  const estimatedSize = JSON.stringify(basePayload).length;
  if (estimatedSize > MAX_FIRESTORE_BYTES) {
    return {
      ...basePayload,
      audioUrl: basePayload.audioUrl && basePayload.audioUrl.length > 300_000 ? null : basePayload.audioUrl,
      imageUrl: basePayload.imageUrl && basePayload.imageUrl.length > 500_000 ? null : basePayload.imageUrl,
    };
  }

  return basePayload;
}

/**
 * Sync a single item to Firestore in the background.
 * Never throws or hangs the UI — local IndexedDB is always the source of truth.
 */
export async function syncItemToCloud(item: Item): Promise<void> {
  const itemsCollection = getItemsCollection();
  if (!itemsCollection) {
    setSyncStatus('local', null);
    return;
  }

  if (currentSyncStatus === 'unavailable') {
    return;
  }

  setSyncStatus('syncing', null);
  try {
    const itemDoc = doc(itemsCollection, item.id);
    const itemData = buildFirestorePayload(item);
    await withTimeout(setDoc(itemDoc, itemData), SYNC_TIMEOUT_MS, 'Firestore write');
    setSyncStatus('synced', null);
  } catch (error) {
    console.warn('Cloud sync unavailable; item safely saved locally:', error);
    handleCloudError(error);
  }
}

export async function deleteItemFromCloud(itemId: string): Promise<void> {
  const itemsCollection = getItemsCollection();
  if (!itemsCollection) {
    setSyncStatus('local', null);
    return;
  }

  if (currentSyncStatus === 'unavailable') {
    return;
  }

  try {
    const itemDoc = doc(itemsCollection, itemId);
    await withTimeout(deleteDoc(itemDoc), SYNC_TIMEOUT_MS, 'Firestore delete');
    setSyncStatus('synced', null);
  } catch (error) {
    console.warn('Cloud delete unavailable; item safely deleted locally:', error);
    handleCloudError(error);
  }
}

export function listenToCloudChanges(
  callback: (snapshot: QuerySnapshot<DocumentData> | null) => void
): Unsubscribe | null {
  const itemsCollection = getItemsCollection();

  if (!itemsCollection) {
    setSyncStatus('local', null);
    callback(null);
    return null;
  }

  setSyncStatus('syncing', null);
  const itemsQuery = query(itemsCollection);

  // If Firestore never delivers an initial snapshot within timeout, mark cloud unavailable cleanly
  const initialConnectTimer = window.setTimeout(() => {
    if (currentSyncStatus === 'syncing') {
      setSyncStatus(
        'unavailable',
        'Changes are saved locally on this device. Cloud Firestore is not reachable or not enabled yet.'
      );
    }
  }, SYNC_TIMEOUT_MS);

  const unsubscribe = onSnapshot(
    itemsQuery,
    (snapshot) => {
      window.clearTimeout(initialConnectTimer);
      setSyncStatus('synced', null);
      callback(snapshot);
    },
    (error) => {
      window.clearTimeout(initialConnectTimer);
      console.warn('Cloud listener unavailable; continuing in local-first mode:', error);
      handleCloudError(error);
    }
  );

  return () => {
    window.clearTimeout(initialConnectTimer);
    unsubscribe();
  };
}

export async function syncAllItemsToCloud(items: Item[]): Promise<void> {
  for (const item of items) {
    if (currentSyncStatus === 'unavailable') break;
    await syncItemToCloud(item);
  }
}

export function documentToItem(data: DocumentData): Item | null {
  try {
    if (!data.id || !data.name) return null;
    return {
      id: data.id,
      name: data.name,
      description: data.description || undefined,
      createdAt: data.createdAt || Date.now(),
      updatedAt: data.updatedAt || data.createdAt || Date.now(),
      imageUrl: data.imageUrl || undefined,
      labels: Array.isArray(data.labels) ? data.labels : [],
      audioUrl: data.audioUrl || undefined,
      audioTranscription: data.audioTranscription || undefined,
      latitude: data.latitude !== null && data.latitude !== undefined ? data.latitude : undefined,
      longitude: data.longitude !== null && data.longitude !== undefined ? data.longitude : undefined,
      locationName: data.locationName || undefined,
      isPinned: Boolean(data.isPinned),
      category: data.category || undefined,
    };
  } catch (error) {
    console.error('Error converting document to item:', error);
    return null;
  }
}

export function isUserLoggedIn(): boolean {
  return auth.currentUser !== null;
}

export function getUserEmail(): string | null {
  return auth.currentUser?.email || null;
}
