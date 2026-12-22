import "server-only";
import { randomBytes } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/** Formato do token gerado por `generateShareToken` (valida antes de consultar o banco). */
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** 18 bytes aleatórios => 24 caracteres URL-safe (144 bits de entropia). */
export function generateShareToken() {
  return randomBytes(18).toString("base64url");
}

export interface SharedSong {
  googleFileId: string;
  title: string;
  composer: string | null;
  musicalKey: string | null;
  bpm: number | null;
  tags: string[];
}

export interface SharedSetlist {
  ownerId: string;
  ownerName: string | null;
  /** id da setlist original (só usado para o dono ser levado de volta a ela) */
  setlistId: string;
  name: string;
  description: string | null;
  songs: SharedSong[];
}

/**
 * Busca uma setlist pelo token público. Roda com service_role (o visitante não é
 * dono, então a RLS não o deixaria ler) e devolve SOMENTE o que a tela de
 * compartilhamento precisa — nada de ids internos de partituras do dono.
 */
export async function getSharedSetlist(token: string): Promise<SharedSetlist | null> {
  if (!TOKEN_RE.test(token)) return null;
  const admin = createAdminClient();

  const { data: setlist, error } = await admin
    .from("setlists")
    .select("id, user_id, name, description")
    .eq("share_token", token)
    .maybeSingle();
  if (error) throw error;
  if (!setlist) return null;

  const { data: items, error: itemsError } = await admin
    .from("setlist_items")
    .select("score_id, position")
    .eq("setlist_id", setlist.id)
    .order("position", { ascending: true });
  if (itemsError) throw itemsError;

  const scoreIds = (items ?? []).map((i) => i.score_id as string);
  const byId = new Map<string, SharedSong>();
  if (scoreIds.length > 0) {
    const { data: scores, error: scoresError } = await admin
      .from("scores")
      .select("id, google_file_id, title, composer, musical_key, bpm, tags")
      .in("id", scoreIds);
    if (scoresError) throw scoresError;
    for (const s of scores ?? []) {
      byId.set(s.id as string, {
        googleFileId: s.google_file_id as string,
        title: s.title as string,
        composer: (s.composer as string | null) ?? null,
        musicalKey: (s.musical_key as string | null) ?? null,
        bpm: (s.bpm as number | null) ?? null,
        tags: (s.tags as string[] | null) ?? [],
      });
    }
  }

  // nome de exibição do dono (apenas o nome — nunca o e-mail)
  let ownerName: string | null = null;
  try {
    const { data } = await admin.auth.admin.getUserById(setlist.user_id as string);
    const meta = data.user?.user_metadata as Record<string, unknown> | undefined;
    const raw = (meta?.full_name ?? meta?.name) as unknown;
    if (typeof raw === "string" && raw.trim()) ownerName = raw.trim();
  } catch {
    /* sem nome: a tela mostra "Um amigo" */
  }

  return {
    ownerId: setlist.user_id as string,
    ownerName,
    setlistId: setlist.id as string,
    name: setlist.name as string,
    description: (setlist.description as string | null) ?? null,
    songs: scoreIds.flatMap((id) => {
      const song = byId.get(id);
      return song ? [song] : [];
    }),
  };
}
