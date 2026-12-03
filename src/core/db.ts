import { splitDocumentWithMeta, type ReaderChunkMeta } from './reader';

export interface ReaderDocument {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly chunks: readonly string[];
  readonly chunkMeta?: readonly ReaderChunkMeta[];
  readonly totalPages?: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ReaderProgress {
  readonly docId: string;
  readonly chunkIndex: number;
  readonly offsetSec: number;
  readonly page?: number;
  readonly chapter?: string;
  readonly provider: string;
  readonly voiceId: string;
  readonly updatedAt: string;
}

export interface ReaderBookmark {
  readonly id: string;
  readonly docId: string;
  readonly chunkIndex: number;
  readonly offsetSec: number;
  readonly label: string;
  readonly createdAt: string;
}

export interface CachedAudioChunk {
  readonly key: string;
  readonly wavBuffer: ArrayBuffer;
  readonly sampleRate: number;
  readonly durationMs: number;
  readonly lastAccessMs: number;
}

const DB_NAME = 'voxstudio-reader-v1';
const DB_VERSION = 1;
const MAX_AUDIO_CACHE_ITEMS = 80;
const PROGRESS_LS_PREFIX = 'voxstudio.reader.progress.';

let dbPromise: Promise<IDBDatabase> | null = null;

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('IndexedDB não disponível neste ambiente.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('documents')) {
        db.createObjectStore('documents', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('progress')) {
        db.createObjectStore('progress', { keyPath: 'docId' });
      }
      if (!db.objectStoreNames.contains('audioCache')) {
        const store = db.createObjectStore('audioCache', { keyPath: 'key' });
        store.createIndex('lastAccessMs', 'lastAccessMs', { unique: false });
      }
      if (!db.objectStoreNames.contains('bookmarks')) {
        const store = db.createObjectStore('bookmarks', { keyPath: 'id' });
        store.createIndex('docId', 'docId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha ao abrir IndexedDB do Leitor.'));
  });

  return dbPromise;
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Erro IndexedDB'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Transação IndexedDB falhou'));
    tx.onabort = () => reject(tx.error ?? new Error('Transação IndexedDB abortada'));
  });
}

export function createReaderDocument(title: string, text: string, existingId?: string): ReaderDocument {
  const cleanTitle = title.trim() || 'Documento sem título';
  const now = new Date().toISOString();
  const parsed = splitDocumentWithMeta(text);
  return {
    id: existingId ?? `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: cleanTitle,
    text,
    chunks: parsed.chunks,
    chunkMeta: parsed.chunkMeta,
    totalPages: parsed.totalPages,
    createdAt: now,
    updatedAt: now,
  };
}

export async function saveReaderDocument(doc: ReaderDocument): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('documents', 'readwrite');
  tx.objectStore('documents').put(doc);
  await txDone(tx);
}

export async function listReaderDocuments(): Promise<ReaderDocument[]> {
  try {
    const db = await openDb();
    const tx = db.transaction('documents', 'readonly');
    const items = (await requestToPromise(tx.objectStore('documents').getAll())) as ReaderDocument[];
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function deleteReaderDocument(docId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(['documents', 'progress', 'bookmarks'], 'readwrite');
  tx.objectStore('documents').delete(docId);
  tx.objectStore('progress').delete(docId);
  const bmIndex = tx.objectStore('bookmarks').index('docId');
  const bmItems = (await requestToPromise(bmIndex.getAll(docId))) as ReaderBookmark[];
  for (const bm of bmItems) {
    tx.objectStore('bookmarks').delete(bm.id);
  }
  await txDone(tx);
  try {
    window.localStorage.removeItem(`${PROGRESS_LS_PREFIX}${docId}`);
  } catch {
    // Ignore storage error
  }
}

export async function saveReaderProgress(progress: ReaderProgress): Promise<void> {
  try {
    window.localStorage.setItem(`${PROGRESS_LS_PREFIX}${progress.docId}`, JSON.stringify(progress));
  } catch {
    // Ignore localStorage quota error
  }
  try {
    const db = await openDb();
    const tx = db.transaction('progress', 'readwrite');
    tx.objectStore('progress').put(progress);
    await txDone(tx);
  } catch {
    // localStorage fallback already written
  }
}

export async function getReaderProgress(docId: string): Promise<ReaderProgress | null> {
  try {
    const db = await openDb();
    const tx = db.transaction('progress', 'readonly');
    const rec = (await requestToPromise(tx.objectStore('progress').get(docId))) as ReaderProgress | undefined;
    if (rec) return rec;
  } catch {
    // Fallback below
  }

  try {
    const raw = window.localStorage.getItem(`${PROGRESS_LS_PREFIX}${docId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ReaderProgress;
  } catch {
    return null;
  }
}

export async function listAllReaderProgress(): Promise<Map<string, ReaderProgress>> {
  const map = new Map<string, ReaderProgress>();
  try {
    const db = await openDb();
    const tx = db.transaction('progress', 'readonly');
    const items = (await requestToPromise(tx.objectStore('progress').getAll())) as ReaderProgress[];
    for (const item of items) {
      map.set(item.docId, item);
    }
  } catch {
    // Ignore IDB failure and use localStorage entries below
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (!key || !key.startsWith(PROGRESS_LS_PREFIX)) continue;
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw) as ReaderProgress;
        if (!parsed || typeof parsed.docId !== 'string') continue;
        const existing = map.get(parsed.docId);
        if (!existing || String(parsed.updatedAt ?? '') > String(existing.updatedAt ?? '')) {
          map.set(parsed.docId, parsed);
        }
      }
    }
  } catch {
    // Ignore localStorage read errors
  }

  return map;
}

export async function addReaderBookmark(bookmark: ReaderBookmark): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('bookmarks', 'readwrite');
  tx.objectStore('bookmarks').put(bookmark);
  await txDone(tx);
}

export async function listReaderBookmarks(docId: string): Promise<ReaderBookmark[]> {
  try {
    const db = await openDb();
    const tx = db.transaction('bookmarks', 'readonly');
    const idx = tx.objectStore('bookmarks').index('docId');
    const items = (await requestToPromise(idx.getAll(docId))) as ReaderBookmark[];
    return items.sort((a, b) => a.chunkIndex - b.chunkIndex || a.offsetSec - b.offsetSec);
  } catch {
    return [];
  }
}

export async function deleteReaderBookmark(bookmarkId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction('bookmarks', 'readwrite');
  tx.objectStore('bookmarks').delete(bookmarkId);
  await txDone(tx);
}

export async function getCachedAudioChunk(key: string): Promise<CachedAudioChunk | null> {
  try {
    const db = await openDb();
    const tx = db.transaction('audioCache', 'readwrite');
    const store = tx.objectStore('audioCache');
    const entry = (await requestToPromise(store.get(key))) as CachedAudioChunk | undefined;
    if (!entry) return null;
    store.put({ ...entry, lastAccessMs: Date.now() });
    await txDone(tx);
    return entry;
  } catch {
    return null;
  }
}

export async function putCachedAudioChunk(
  entry: Omit<CachedAudioChunk, 'lastAccessMs'>
): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction('audioCache', 'readwrite');
    const store = tx.objectStore('audioCache');
    store.put({ ...entry, lastAccessMs: Date.now() });

    const all = (await requestToPromise(store.getAll())) as CachedAudioChunk[];
    if (all.length > MAX_AUDIO_CACHE_ITEMS) {
      all.sort((a, b) => a.lastAccessMs - b.lastAccessMs);
      const excess = all.length - MAX_AUDIO_CACHE_ITEMS;
      for (let i = 0; i < excess; i += 1) {
        const victim = all[i];
        if (victim) store.delete(victim.key);
      }
    }
    await txDone(tx);
  } catch {
    // Ignore cache write errors
  }
}
