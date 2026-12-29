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

function getUserId(): string | null {
  return auth.currentUser?.uid || null;
}

function getItemsCollection() {
  const userId = getUserId();
  if (!userId) return null;
  return collection(firestore, 'users', userId, 'items');
}

export async function syncItemToCloud(item: Item): Promise<void> {
  try {
    const itemsCollection = getItemsCollection();
    if (!itemsCollection) {
      return;
    }

    const itemDoc = doc(itemsCollection, item.id);
    const itemData = {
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

    await setDoc(itemDoc, itemData);
  } catch (error) {
    console.error('Error syncing item to cloud:', error);
  }
}

export async function deleteItemFromCloud(itemId: string): Promise<void> {
  try {
    const itemsCollection = getItemsCollection();
    if (!itemsCollection) {
      return;
    }

    const itemDoc = doc(itemsCollection, itemId);
    await deleteDoc(itemDoc);
  } catch (error) {
    console.error('Error deleting item from cloud:', error);
  }
}

export function listenToCloudChanges(
  callback: (snapshot: QuerySnapshot<DocumentData> | null) => void
): Unsubscribe | null {
  const itemsCollection = getItemsCollection();

  if (!itemsCollection) {
    callback(null);
    return null;
  }

  const itemsQuery = query(itemsCollection);

  const unsubscribe = onSnapshot(
    itemsQuery,
    (snapshot) => {
      callback(snapshot);
    },
    (error) => {
      console.error('Error listening to cloud changes:', error);
    }
  );

  return unsubscribe;
}

export async function syncAllItemsToCloud(items: Item[]): Promise<void> {
  for (const item of items) {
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
