import { openDB, IDBPDatabase } from 'idb';

const DB_NAME = 'talmizni-offline-db';
const DB_VERSION = 1;

export interface PendingMutation {
  id: string;
  type: 'reading_progress' | 'post' | 'message' | 'journal' | 'takeaway';
  payload: Record<string, unknown>;
  createdAt: string;
}

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('kv')) {
          db.createObjectStore('kv');
        }
        if (!db.objectStoreNames.contains('mutations')) {
          db.createObjectStore('mutations', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveOfflineBundle(bundle: Record<string, unknown>) {
  const db = await getDb();
  await db.put('kv', bundle, 'bundle');
}

export async function getOfflineBundle(): Promise<Record<string, unknown> | undefined> {
  const db = await getDb();
  return db.get('kv', 'bundle');
}

export async function saveCacheItem(key: string, value: unknown) {
  const db = await getDb();
  await db.put('kv', value, `cache:${key}`);
}

export async function getCacheItem<T = unknown>(key: string): Promise<T | undefined> {
  const db = await getDb();
  return db.get('kv', `cache:${key}`) as Promise<T | undefined>;
}

export async function enqueueMutation(mutation: PendingMutation) {
  const db = await getDb();
  await db.put('mutations', mutation);
}

export async function getPendingMutations(): Promise<PendingMutation[]> {
  const db = await getDb();
  return db.getAll('mutations');
}

export async function removeMutation(id: string) {
  const db = await getDb();
  await db.delete('mutations', id);
}

export async function clearAllOfflineData() {
  const db = await getDb();
  await db.clear('kv');
  await db.clear('mutations');
}
