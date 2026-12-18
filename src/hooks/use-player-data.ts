"use client";

import { useEffect, useState } from "react";
import {
  findOfflineSongByScoreId,
  getOfflineSetlist,
  type OfflineSong,
} from "@/lib/offline/db";
import { createClient } from "@/lib/supabase/client";

export type PlayerSong = OfflineSong;

export interface PlayerData {
  setlist: { id: string; name: string } | null;
  songs: PlayerSong[];
  /** dados vieram do cache offline (sem Supabase) */
  fromOfflineCache: boolean;
}

export type PlayerDataState =
  | { status: "loading" }
  | { status: "ready"; data: PlayerData }
  | { status: "error"; message: string };

interface ScoreRow {
  id: string;
  title: string;
  google_file_id: string;
}

const toSong = (s: ScoreRow): PlayerSong => ({
  scoreId: s.id,
  googleFileId: s.google_file_id,
  title: s.title,
});

/**
 * Carrega a fila do leitor: a setlist inteira (se houver) ou só a partitura.
 * Sem conexão / se o Supabase falhar, usa o que foi salvo para uso offline.
 */
export function usePlayerData(scoreId: string, setlistId: string | null): PlayerDataState {
  const [state, setState] = useState<PlayerDataState>({ status: "loading" });

  useEffect(() => {
    let active = true;

    async function fromNetwork(): Promise<PlayerDataState | null> {
      const supabase = createClient();

      if (setlistId) {
        const [sl, rows] = await Promise.all([
          supabase.from("setlists").select("id, name").eq("id", setlistId).maybeSingle(),
          supabase
            .from("setlist_items")
            .select("position, score:scores(id, title, google_file_id)")
            .eq("setlist_id", setlistId)
            .order("position", { ascending: true }),
        ]);
        if (sl.error || rows.error) throw sl.error ?? rows.error;

        if (sl.data) {
          const songs: PlayerSong[] = [];
          for (const row of rows.data ?? []) {
            const s = (Array.isArray(row.score) ? row.score[0] : row.score) as ScoreRow | null;
            if (s) songs.push(toSong(s));
          }
          if (songs.some((s) => s.scoreId === scoreId)) {
            return {
              status: "ready",
              data: { setlist: sl.data, songs, fromOfflineCache: false },
            };
          }
        }
        // setlist inexistente ou música fora dela: abre a música avulsa
      }

      const { data, error } = await supabase
        .from("scores")
        .select("id, title, google_file_id")
        .eq("id", scoreId)
        .maybeSingle();
      if (error) throw error;
      if (!data) return { status: "error", message: "Partitura não encontrada." };
      return {
        status: "ready",
        data: { setlist: null, songs: [toSong(data as ScoreRow)], fromOfflineCache: false },
      };
    }

    async function fromOffline(): Promise<PlayerDataState> {
      if (setlistId) {
        const rec = await getOfflineSetlist(setlistId);
        if (rec && rec.items.some((i) => i.scoreId === scoreId)) {
          return {
            status: "ready",
            data: {
              setlist: { id: rec.setlistId, name: rec.name },
              songs: rec.items,
              fromOfflineCache: true,
            },
          };
        }
      }
      const song = await findOfflineSongByScoreId(scoreId);
      if (song) {
        return {
          status: "ready",
          data: { setlist: null, songs: [song], fromOfflineCache: true },
        };
      }
      return {
        status: "error",
        message: "Sem conexão e esta música não está disponível offline.",
      };
    }

    (async () => {
      let result: PlayerDataState | null = null;
      if (navigator.onLine) {
        try {
          result = await fromNetwork();
        } catch (err) {
          console.warn("[player] falha ao consultar o Supabase, tentando offline", err);
        }
      }
      if (!result) result = await fromOffline();
      if (active) setState(result);
    })();

    return () => {
      active = false;
    };
  }, [scoreId, setlistId]);

  return state;
}
