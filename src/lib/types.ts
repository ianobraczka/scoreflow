import type { Tables } from "@/lib/database.types"

export type Score = Tables<"scores">
export type Setlist = Tables<"setlists">
export type SetlistItem = Tables<"setlist_items">

export type SetlistWithItems = Setlist & {
  items: SetlistItem[]
}

export type ScoreMetadataInput = {
  title: string
  composer: string | null
  musical_key: string | null
  bpm: number | null
  tags: string[]
}
