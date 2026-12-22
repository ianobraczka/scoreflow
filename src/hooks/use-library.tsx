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
import { createClient } from "@/lib/supabase/client";
import { ReauthRequiredError } from "@/lib/google/token-client";
import { stripPdfExtension } from "@/lib/utils";
import type {
  PickedFile,
  Score,
  ScoreMetadata,
  Setlist,
  SetlistItem,
} from "@/types";

export interface ShareFailure {
  scoreId: string;
  title: string;
  reason: string;
}

interface LibraryContextValue {
  userId: string;
  loading: boolean;
  error: string | null;
  scores: Score[];
  setlists: Setlist[];
  items: SetlistItem[];
  scoreById: Map<string, Score>;
  /** itens de um setlist, ordenados por posição */
  itemsOf: (setlistId: string) => SetlistItem[];
  refresh: () => Promise<void>;

  /**
   * Garante que existe uma partitura (`scores`) para cada arquivo do Drive e a devolve,
   * indexada por `google_file_id`. Só metadados — o PDF permanece no Drive.
   */
  ensureScores: (files: PickedFile[]) => Promise<Map<string, Score>>;
  updateScore: (id: string, meta: ScoreMetadata) => Promise<void>;

  createSetlist: (name: string, description?: string | null) => Promise<Setlist>;
  updateSetlist: (
    id: string,
    patch: { name: string; description: string | null },
  ) => Promise<void>;
  deleteSetlist: (id: string) => Promise<void>;
  /** Faz o setlist conter exatamente `orderedScoreIds`, nessa ordem. */
  syncSetlistItems: (setlistId: string, orderedScoreIds: string[]) => Promise<void>;

  /**
   * Ativa (ou sincroniza) o compartilhamento por link/QR: libera os PDFs no Drive e
   * gera o token. `failed` lista as músicas que o Drive não deixou liberar.
   */
  shareSetlist: (setlistId: string) => Promise<{ token: string; failed: ShareFailure[] }>;
  /** Revoga o link e remove do Drive as permissões públicas criadas pelo app. */
  unshareSetlist: (setlistId: string) => Promise<{ failed: number }>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function useLibrary() {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error("useLibrary precisa estar dentro de <LibraryProvider>");
  return ctx;
}

export function LibraryProvider({
  userId,
  children,
}: {
  userId: string;
  children: React.ReactNode;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scores, setScores] = useState<Score[]>([]);
  const [setlists, setSetlists] = useState<Setlist[]>([]);
  const [items, setItems] = useState<SetlistItem[]>([]);

  // refs para ler o estado mais recente dentro de callbacks estáveis
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const scoresRef = useRef(scores);
  scoresRef.current = scores;
  const setlistsRef = useRef(setlists);
  setlistsRef.current = setlists;

  const refresh = useCallback(async () => {
    const [s, l, i] = await Promise.all([
      supabase.from("scores").select("*").order("created_at", { ascending: false }),
      supabase.from("setlists").select("*").order("created_at", { ascending: true }),
      supabase
        .from("setlist_items")
        .select("*")
        .order("position", { ascending: true }),
    ]);
    const err = s.error ?? l.error ?? i.error;
    if (err) {
      setError(err.message);
      return;
    }
    setError(null);
    setScores((s.data ?? []) as Score[]);
    setSetlists((l.data ?? []) as Setlist[]);
    setItems((i.data ?? []) as SetlistItem[]);
  }, [supabase]);

  useEffect(() => {
    let active = true;
    refresh().finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [refresh]);

  const scoreById = useMemo(
    () => new Map(scores.map((s) => [s.id, s])),
    [scores],
  );

  const itemsOf = useCallback(
    (setlistId: string) =>
      items
        .filter((i) => i.setlist_id === setlistId)
        .sort((a, b) => a.position - b.position),
    [items],
  );

  // ---------------------------------------------------------------- scores
  const ensureScores = useCallback<LibraryContextValue["ensureScores"]>(
    async (files) => {
      const byFile = new Map(scoresRef.current.map((s) => [s.google_file_id, s]));
      const missing = new Map<string, PickedFile>();
      for (const f of files) {
        if (!byFile.has(f.id) && !missing.has(f.id)) missing.set(f.id, f);
      }

      if (missing.size > 0) {
        const { data, error } = await supabase
          .from("scores")
          .insert(
            Array.from(missing.values()).map((f) => ({
              user_id: userId,
              google_file_id: f.id,
              title: stripPdfExtension(f.name),
            })),
          )
          .select("*");
        if (error) throw error;
        const created = (data ?? []) as Score[];
        setScores((prev) => [...created, ...prev]);
        created.forEach((s) => byFile.set(s.google_file_id, s));
      }

      return byFile;
    },
    [supabase, userId],
  );

  const updateScore = useCallback<LibraryContextValue["updateScore"]>(
    async (id, meta) => {
      const { data, error } = await supabase
        .from("scores")
        .update(meta)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      setScores((prev) => prev.map((s) => (s.id === id ? (data as Score) : s)));
    },
    [supabase],
  );

  // -------------------------------------------------------------- setlists
  const createSetlist = useCallback<LibraryContextValue["createSetlist"]>(
    async (name, description = null) => {
      const { data, error } = await supabase
        .from("setlists")
        .insert({ user_id: userId, name: name.trim(), description })
        .select("*")
        .single();
      if (error) throw error;
      setSetlists((prev) => [...prev, data as Setlist]);
      return data as Setlist;
    },
    [supabase, userId],
  );

  const updateSetlist = useCallback<LibraryContextValue["updateSetlist"]>(
    async (id, patch) => {
      const { data, error } = await supabase
        .from("setlists")
        .update({ name: patch.name.trim(), description: patch.description })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      setSetlists((prev) => prev.map((s) => (s.id === id ? (data as Setlist) : s)));
    },
    [supabase],
  );

  const deleteSetlist = useCallback<LibraryContextValue["deleteSetlist"]>(
    async (id) => {
      // setlist compartilhada: derruba o link e fecha os PDFs no Drive antes de apagar
      if (setlistsRef.current.find((s) => s.id === id)?.share_token) {
        await fetch(`/api/setlists/${id}/share`, { method: "DELETE" }).catch(() => {});
      }
      const { error } = await supabase.from("setlists").delete().eq("id", id);
      if (error) throw error;
      setSetlists((prev) => prev.filter((s) => s.id !== id));
      setItems((prev) => prev.filter((i) => i.setlist_id !== id));
    },
    [supabase],
  );

  const syncSetlistItems = useCallback<LibraryContextValue["syncSetlistItems"]>(
    async (setlistId, orderedScoreIds) => {
      const wanted = Array.from(new Set(orderedScoreIds));
      const wantedSet = new Set(wanted);
      const current = itemsRef.current.filter((i) => i.setlist_id === setlistId);

      // 1) remove o que saiu da lista
      const toRemove = current.filter((i) => !wantedSet.has(i.score_id));
      if (toRemove.length > 0) {
        const { error } = await supabase
          .from("setlist_items")
          .delete()
          .in("id", toRemove.map((i) => i.id));
        if (error) throw error;
      }
      const kept = current.filter((i) => wantedSet.has(i.score_id));

      // 2) insere o que entrou (posição provisória: depois do último)
      const have = new Set(kept.map((i) => i.score_id));
      const toAdd = wanted.filter((id) => !have.has(id));
      let inserted: SetlistItem[] = [];
      if (toAdd.length > 0) {
        let next = current.reduce((max, i) => Math.max(max, i.position), -1) + 1;
        const { data, error } = await supabase
          .from("setlist_items")
          .insert(toAdd.map((score_id) => ({ setlist_id: setlistId, score_id, position: next++ })))
          .select("*");
        if (error) throw error;
        inserted = (data ?? []) as SetlistItem[];
      }

      // 3) grava a ordem final (RPC com RLS) e reflete no estado local
      const byScore = new Map([...kept, ...inserted].map((i) => [i.score_id, i]));
      const ordered = wanted
        .map((id) => byScore.get(id))
        .filter((i): i is SetlistItem => !!i);

      if (ordered.length > 0) {
        const { error } = await supabase.rpc("reorder_setlist_items", {
          p_setlist_id: setlistId,
          p_item_ids: ordered.map((i) => i.id),
        });
        if (error) throw error;
      }

      setItems((prev) => [
        ...prev.filter((i) => i.setlist_id !== setlistId),
        ...ordered.map((i, idx) => ({ ...i, position: idx })),
      ]);
    },
    [supabase],
  );

  // ----------------------------------------------------------- compartilhar
  const shareSetlist = useCallback<LibraryContextValue["shareSetlist"]>(
    async (setlistId) => {
      const res = await fetch(`/api/setlists/${setlistId}/share`, { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as {
        token?: string;
        failed?: ShareFailure[];
        error?: string;
        message?: string;
      };
      if (res.status === 401) throw new ReauthRequiredError();
      if (res.status === 422 && body.error === "drive_share_failed") {
        const names = (body.failed ?? []).map((f) => f.title).join(", ");
        throw new Error(
          `O Google Drive não permitiu liberar os PDFs para compartilhamento (${names}). ` +
            "Se você usa Google Workspace, o administrador pode ter bloqueado links públicos.",
        );
      }
      if (!res.ok || !body.token) {
        throw new Error(body.message ?? "Não foi possível ativar o compartilhamento.");
      }
      await refresh();
      return { token: body.token, failed: body.failed ?? [] };
    },
    [refresh],
  );

  const unshareSetlist = useCallback<LibraryContextValue["unshareSetlist"]>(
    async (setlistId) => {
      const res = await fetch(`/api/setlists/${setlistId}/share`, { method: "DELETE" });
      if (!res.ok) throw new Error("Não foi possível parar o compartilhamento.");
      const body = (await res.json().catch(() => ({}))) as { failed?: number };
      await refresh();
      return { failed: body.failed ?? 0 };
    },
    [refresh],
  );

  const value = useMemo<LibraryContextValue>(
    () => ({
      userId,
      loading,
      error,
      scores,
      setlists,
      items,
      scoreById,
      itemsOf,
      refresh,
      ensureScores,
      updateScore,
      createSetlist,
      updateSetlist,
      deleteSetlist,
      syncSetlistItems,
      shareSetlist,
      unshareSetlist,
    }),
    [
      userId, loading, error, scores, setlists, items, scoreById, itemsOf, refresh,
      ensureScores, updateScore, createSetlist, updateSetlist, deleteSetlist,
      syncSetlistItems, shareSetlist, unshareSetlist,
    ],
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}
