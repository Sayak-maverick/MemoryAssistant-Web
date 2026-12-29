import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { Item } from '../types/item.types';
import { syncItemToCloud, deleteItemFromCloud } from '../services/firestoreService';

interface MemoryAssistantDB extends DBSchema {
  items: {
    key: string;
    value: Item;
    indexes: {
      'by-createdAt': number;
      'by-name': string;
    };
  };
}

const DB_NAME = 'memory-assistant-db';
const DB_VERSION = 1;

export async function initDB(): Promise<IDBPDatabase<MemoryAssistantDB>> {
  return openDB<MemoryAssistantDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('items')) {
        const itemStore = db.createObjectStore('items', {
          keyPath: 'id',
        });
        itemStore.createIndex('by-createdAt', 'createdAt');
        itemStore.createIndex('by-name', 'name');
      }
    },
  });
}

let dbInstance: IDBPDatabase<MemoryAssistantDB> | null = null;

export async function getDB(): Promise<IDBPDatabase<MemoryAssistantDB>> {
  if (!dbInstance) {
    dbInstance = await initDB();
  }
  return dbInstance;
}

export async function getAllItems(): Promise<Item[]> {
  const db = await getDB();
  const items = await db.getAllFromIndex('items', 'by-createdAt');
  return items.reverse();
}

export async function getItemById(id: string): Promise<Item | undefined> {
  const db = await getDB();
  return db.get('items', id);
}

export async function addItem(item: Item): Promise<void> {
  const db = await getDB();
  const enriched: Item = {
    ...item,
    updatedAt: item.updatedAt ?? Date.now(),
  };
  await db.put('items', enriched);
  await syncItemToCloud(enriched);
}

export async function addItems(items: Item[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('items', 'readwrite');
  await Promise.all(items.map((item) => tx.store.put(item)));
  await tx.done;
}

/**
 * Persist items pulled from Firestore without re-triggering cloud uploads.
 */
export async function upsertItemsFromCloud(items: Item[]): Promise<void> {
  if (items.length === 0) return;
  await addItems(items);
}

export async function updateItem(item: Item): Promise<void> {
  const db = await getDB();
  const enriched: Item = {
    ...item,
    updatedAt: Date.now(),
  };
  await db.put('items', enriched);
  await syncItemToCloud(enriched);
}

export async function togglePinItem(id: string): Promise<Item | undefined> {
  const existing = await getItemById(id);
  if (!existing) return undefined;
  const updated: Item = {
    ...existing,
    isPinned: !existing.isPinned,
    updatedAt: Date.now(),
  };
  await updateItem(updated);
  return updated;
}

export async function deleteItem(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('items', id);
  await deleteItemFromCloud(id);
}

export async function deleteAllItems(): Promise<void> {
  const db = await getDB();
  await db.clear('items');
}

export async function searchItems(query: string): Promise<Item[]> {
  const allItems = await getAllItems();
  const lowerQuery = query.toLowerCase();
  return allItems.filter(
    (item) =>
      item.name.toLowerCase().includes(lowerQuery) ||
      (item.description && item.description.toLowerCase().includes(lowerQuery)) ||
      (item.locationName && item.locationName.toLowerCase().includes(lowerQuery)) ||
      (item.audioTranscription && item.audioTranscription.toLowerCase().includes(lowerQuery)) ||
      item.labels.some((l) => l.toLowerCase().includes(lowerQuery))
  );
}

export async function getItemsByLabel(label: string): Promise<Item[]> {
  const allItems = await getAllItems();
  return allItems.filter((item) => item.labels.includes(label));
}

export async function insertDummyData(): Promise<void> {
  const now = Date.now();

  const dummyItems: Item[] = [
    {
      id: crypto.randomUUID(),
      name: 'Car Keys',
      description: 'Toyota key fob with the red leather keychain and small flashlight.',
      locationName: 'Entryway bowl near front door',
      createdAt: now - 3_600_000,
      updatedAt: now - 1_800_000,
      labels: ['important', 'daily'],
      isPinned: true,
      category: 'keys',
    },
    {
      id: crypto.randomUUID(),
      name: 'Everyday Wallet',
      description: 'Brown leather bifold with driver license and primary credit cards.',
      locationName: 'Bedroom nightstand — top tray',
      createdAt: now - 7_200_000,
      updatedAt: now - 5_400_000,
      labels: ['important', 'daily'],
      isPinned: true,
      category: 'wallet',
    },
    {
      id: crypto.randomUUID(),
      name: 'Reading Glasses',
      description: 'Matte black tortoiseshell frames inside the soft gray case.',
      locationName: 'Living room side table next to lamp',
      createdAt: now - 86_400_000,
      updatedAt: now - 43_200_000,
      labels: ['daily', 'home'],
      category: 'glasses',
    },
    {
      id: crypto.randomUUID(),
      name: 'Passport & Travel Folder',
      description: 'Blue zippered pouch with passport, Global Entry card, and boarding copies.',
      locationName: 'Home office desk — locked bottom drawer',
      createdAt: now - 172_800_000,
      updatedAt: now - 172_800_000,
      labels: ['important', 'travel'],
      isPinned: true,
      category: 'documents',
    },
    {
      id: crypto.randomUUID(),
      name: 'Sony Wireless Headphones',
      description: 'Black over-ear noise cancelling headphones with USB-C cable in case.',
      locationName: 'Backpack — front padded sleeve',
      createdAt: now - 259_200_000,
      updatedAt: now - 200_000_000,
      labels: ['electronics', 'work'],
      category: 'electronics',
    },
    {
      id: crypto.randomUUID(),
      name: 'Spare House Keys',
      description: 'Duplicate front & back door keys with a bright blue silicone tag.',
      locationName: 'Kitchen junk drawer — back right divider',
      createdAt: now - 604_800_000,
      updatedAt: now - 604_800_000,
      labels: ['important', 'backup', 'home'],
      category: 'keys',
    },
    {
      id: crypto.randomUUID(),
      name: 'Office Access Badge',
      description: 'Building security badge on dark navy lanyard.',
      locationName: 'Hallway coat hook — inside jacket pocket',
      createdAt: now - 1_209_600_000,
      updatedAt: now - 864_000_000,
      labels: ['work', 'important'],
      category: 'wallet',
    },
    {
      id: crypto.randomUUID(),
      name: 'Daily Vitamins & Organizer',
      description: 'Weekly morning pill organizer and vitamin D bottle.',
      locationName: 'Kitchen counter beside coffee maker',
      createdAt: now - 1_500_000_000,
      updatedAt: now - 900_000_000,
      labels: ['health', 'daily'],
      category: 'health',
    },
  ];

  await addItems(dummyItems);
}
