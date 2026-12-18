"use client";

/**
 * Cache offline em IndexedDB (sem dependências).
 *
 * - `pdfs`: bytes de cada PDF, indexados pelo `google_file_id` (compartilhados entre setlists).
 * - `setlists`: setlists marcadas como "disponíveis offline", com a lista de músicas
 *   (o leitor usa isso quando não consegue falar com o Supabase).
 *
 * Os PDFs são guardados como ArrayBuffer (mais confiável que Blob no Safari/iOS).
 */

export interface OfflineSong {
  scoreId: string;
  googleFileId: string;
  title: string;
}

export interface OfflineSetlistRecord {
  setlistId: string;
  name: string;
  items: OfflineSong[];
  cachedAt: number;
}

interface PdfRecord {
  googleFileId: string;
  data: ArrayBuffer;
  size: number;
  cachedAt: number;
}

const DB_NAME = "scoreflow-offline";
const DB_VERSION = 1;
const PDFS = "pdfs";
const SETLISTS = "setlists";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB indisponível neste navegador."));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PDFS)) {
          db.createObjectStore(PDFS, { keyPath: "googleFileId" });
        }
        if (!db.objectStoreNames.contains(SETLISTS)) {
          db.createObjectStore(SETLISTS, { keyPath: "setlistId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        reject(req.error ?? new Error("Falha ao abrir o IndexedDB."));
      };
    });
  }
  return dbPromise;
}

async function run<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    let result: T;
    req.onsuccess = () => {
      result = req.result;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? req.error);
    tx.onabort = () => reject(tx.error ?? new Error("Transação IndexedDB abortada."));
  });
}

/** Executa sem lançar: se o IndexedDB falhar, devolve `fallback`. */
async function safe<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch {
    return fallback;
  }
}

// ----------------------------------------------------------------- PDFs
export async function getCachedPdf(googleFileId: string): Promise<Blob | null> {
  const rec = await safe(
    run<PdfRecord | undefined>(PDFS, "readonly", (s) => s.get(googleFileId)),
    undefined,
  );
  return rec ? new Blob([rec.data], { type: "application/pdf" }) : null;
}

export async function putCachedPdf(googleFileId: string, data: ArrayBuffer) {
  const rec: PdfRecord = { googleFileId, data, size: data.byteLength, cachedAt: Date.now() };
  await run(PDFS, "readwrite", (s) => s.put(rec));
}

export async function deleteCachedPdf(googleFileId: string) {
  await safe(run(PDFS, "readwrite", (s) => s.delete(googleFileId)), undefined);
}

export async function listCachedPdfIds(): Promise<string[]> {
  const keys = await safe(
    run<IDBValidKey[]>(PDFS, "readonly", (s) => s.getAllKeys()),
    [] as IDBValidKey[],
  );
  return keys.map(String);
}

// ------------------------------------------------------------- setlists
export async function getOfflineSetlist(
  setlistId: string,
): Promise<OfflineSetlistRecord | null> {
  const rec = await safe(
    run<OfflineSetlistRecord | undefined>(SETLISTS, "readonly", (s) => s.get(setlistId)),
    undefined,
  );
  return rec ?? null;
}

export async function listOfflineSetlists(): Promise<OfflineSetlistRecord[]> {
  return safe(
    run<OfflineSetlistRecord[]>(SETLISTS, "readonly", (s) => s.getAll()),
    [] as OfflineSetlistRecord[],
  );
}

export async function putOfflineSetlist(rec: OfflineSetlistRecord) {
  await run(SETLISTS, "readwrite", (s) => s.put(rec));
}

export async function deleteOfflineSetlist(setlistId: string) {
  await safe(run(SETLISTS, "readwrite", (s) => s.delete(setlistId)), undefined);
}

/** Procura, entre as setlists offline, a que contém a partitura (leitor sem setlist). */
export async function findOfflineSongByScoreId(
  scoreId: string,
): Promise<OfflineSong | null> {
  const all = await listOfflineSetlists();
  for (const sl of all) {
    const hit = sl.items.find((i) => i.scoreId === scoreId);
    if (hit) return hit;
  }
  return null;
}
