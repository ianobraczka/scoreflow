"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { fetchDrivePdf } from "@/lib/google/drive";
import {
  deleteCachedPdf,
  deleteOfflineSetlist,
  getOfflineSetlist,
  listCachedPdfIds,
  listOfflineSetlists,
  putCachedPdf,
  putOfflineSetlist,
  type OfflineSong,
} from "@/lib/offline/db";
import { useLibrary } from "./use-library";

export interface OfflineProgress {
  done: number;
  total: number;
}

interface OfflineContextValue {
  ready: boolean;
  /** a setlist está salva para uso offline? */
  isOffline: (setlistId: string) => boolean;
  /** o PDF já está no IndexedDB? */
  isFileCached: (googleFileId: string) => boolean;
  /** downloads em andamento, por setlist */
  progress: Record<string, OfflineProgress>;
  /** baixa os PDFs da setlist para o IndexedDB (pula os que já estão lá) */
  makeOffline: (setlistId: string) => Promise<void>;
  /** remove a setlist do offline e limpa PDFs que nenhuma outra setlist offline usa */
  removeOffline: (setlistId: string) => Promise<void>;
}

const OfflineContext = createContext<OfflineContextValue | null>(null);

export function useOffline() {
  const ctx = useContext(OfflineContext);
  if (!ctx) throw new Error("useOffline precisa estar dentro de <OfflineProvider>");
  return ctx;
}

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const { setlists, itemsOf, scoreById } = useLibrary();
  const [ready, setReady] = useState(false);
  const [offlineIds, setOfflineIds] = useState<Set<string>>(new Set());
  const [cachedFiles, setCachedFiles] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<Record<string, OfflineProgress>>({});

  const cachedRef = useRef<Set<string>>(new Set());
  const busyRef = useRef<Set<string>>(new Set());

  // estado inicial vem do IndexedDB
  useEffect(() => {
    let active = true;
    (async () => {
      const [records, files] = await Promise.all([listOfflineSetlists(), listCachedPdfIds()]);
      if (!active) return;
      cachedRef.current = new Set(files);
      setCachedFiles(new Set(files));
      setOfflineIds(new Set(records.map((r) => r.setlistId)));
      setReady(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  /** Apaga PDFs candidatos que nenhuma setlist offline restante referencia. */
  const prune = useCallback(async (candidates: string[]) => {
    if (candidates.length === 0) return;
    const records = await listOfflineSetlists();
    const keep = new Set(records.flatMap((r) => r.items.map((i) => i.googleFileId)));
    for (const id of candidates) {
      if (!keep.has(id)) {
        await deleteCachedPdf(id);
        cachedRef.current.delete(id);
      }
    }
    setCachedFiles(new Set(cachedRef.current));
  }, []);

  const makeOffline = useCallback<OfflineContextValue["makeOffline"]>(
    async (setlistId) => {
      if (busyRef.current.has(setlistId)) return;

      const setlist = setlists.find((s) => s.id === setlistId);
      if (!setlist) throw new Error("Setlist não encontrada.");

      const songs: OfflineSong[] = [];
      for (const item of itemsOf(setlistId)) {
        const s = scoreById.get(item.score_id);
        if (s) songs.push({ scoreId: s.id, googleFileId: s.google_file_id, title: s.title });
      }
      if (songs.length === 0) {
        throw new Error("Adicione músicas à setlist antes de deixá-la offline.");
      }

      busyRef.current.add(setlistId);
      setProgress((p) => ({ ...p, [setlistId]: { done: 0, total: songs.length } }));

      try {
        // pede armazenamento persistente (evita o iOS/Chrome limparem o cache sozinhos)
        navigator.storage?.persist?.().catch(() => {});

        let done = 0;
        for (const song of songs) {
          if (!cachedRef.current.has(song.googleFileId)) {
            const blob = await fetchDrivePdf(song.googleFileId);
            await putCachedPdf(song.googleFileId, await blob.arrayBuffer());
            cachedRef.current.add(song.googleFileId);
            setCachedFiles(new Set(cachedRef.current));
          }
          done += 1;
          setProgress((p) => ({ ...p, [setlistId]: { done, total: songs.length } }));
        }

        const previous = await getOfflineSetlist(setlistId);
        await putOfflineSetlist({
          setlistId,
          name: setlist.name,
          items: songs,
          cachedAt: Date.now(),
        });
        setOfflineIds((prev) => new Set(prev).add(setlistId));

        // músicas que saíram da setlist deixam de ocupar espaço
        if (previous) {
          const still = new Set(songs.map((s) => s.googleFileId));
          await prune(previous.items.map((i) => i.googleFileId).filter((id) => !still.has(id)));
        }
      } finally {
        busyRef.current.delete(setlistId);
        setProgress((p) => {
          const { [setlistId]: _omit, ...rest } = p;
          return rest;
        });
      }
    },
    [setlists, itemsOf, scoreById, prune],
  );

  const removeOffline = useCallback<OfflineContextValue["removeOffline"]>(
    async (setlistId) => {
      const record = await getOfflineSetlist(setlistId);
      await deleteOfflineSetlist(setlistId);
      setOfflineIds((prev) => {
        const next = new Set(prev);
        next.delete(setlistId);
        return next;
      });
      if (record) await prune(record.items.map((i) => i.googleFileId));
    },
    [prune],
  );

  const value = useMemo<OfflineContextValue>(
    () => ({
      ready,
      isOffline: (id) => offlineIds.has(id),
      isFileCached: (id) => cachedFiles.has(id),
      progress,
      makeOffline,
      removeOffline,
    }),
    [ready, offlineIds, cachedFiles, progress, makeOffline, removeOffline],
  );

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>;
}
