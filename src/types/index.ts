export interface Score {
  id: string;
  user_id: string;
  google_file_id: string;
  title: string;
  composer: string | null;
  musical_key: string | null;
  bpm: number | null;
  tags: string[];
  created_at: string;
}

export type ScoreMetadata = Pick<
  Score,
  "title" | "composer" | "musical_key" | "bpm" | "tags"
>;

export interface Setlist {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  created_at: string;
}

export interface SetlistItem {
  id: string;
  setlist_id: string;
  score_id: string;
  position: number;
}

export interface PickedFile {
  id: string;
  name: string;
}

/** Item da fila de reprodução do visualizador (setlist). */
export interface QueueItem {
  scoreId: string;
  title: string;
}
