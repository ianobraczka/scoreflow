"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { titleFromFileName, type PickedDriveFile } from "@/lib/google/picker"
import { notifyError } from "@/lib/errors"
import type { Score, ScoreMetadataInput, Setlist, SetlistItem, SetlistWithItems } from "@/lib/types"

type SetlistInput = { name: string; description: string | null }

type LibraryContextValue = {
  scores: Score[]
  setlists: SetlistWithItems[]
  loading: boolean
  refresh: () => Promise<void>
  getScore: (id: string) => Score | undefined
  importDriveFiles: (files: PickedDriveFile[]) => Promise<{ added: number; skipped: number }>
  updateScore: (id: string, input: ScoreMetadataInput) => Promise<void>
  deleteScore: (id: string) => Promise<void>
  createSetlist: (input: SetlistInput) => Promise<Setlist>
  updateSetlist: (id: string, input: SetlistInput) => Promise<void>
  deleteSetlist: (id: string) => Promise<void>
  addScoreToSetlist: (setlistId: string, scoreId: string) => Promise<void>
  removeSetlistItem: (setlistId: string, itemId: string) => Promise<void>
  reorderSetlist: (setlistId: string, orderedItemIds: string[]) => Promise<void>
}

const LibraryContext = createContext<LibraryContextValue | null>(null)

type Client = ReturnType<typeof createClient>

const sortItems = (items: SetlistItem[]) => [...items].sort((a, b) => a.position - b.position)

async function loadScores(supabase: Client) {
  const { data, error } = await supabase.from("scores").select("*").order("title", { ascending: true })
  if (error) throw error
  return data
}

async function loadSetlists(supabase: Client): Promise<SetlistWithItems[]> {
  const { data, error } = await supabase
    .from("setlists")
    .select("*, items:setlist_items(*)")
    .order("created_at", { ascending: false })
  if (error) throw error
  return data.map((s) => ({ ...s, items: sortItems(s.items) }))
}

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const supabase = createClient()
  const [scores, setScores] = useState<Score[]>([])
  const [setlists, setSetlists] = useState<SetlistWithItems[]>([])
  const [loading, setLoading] = useState(true)

  const fetchScores = useCallback(async () => setScores(await loadScores(supabase)), [supabase])
  const fetchSetlists = useCallback(async () => setSetlists(await loadSetlists(supabase)), [supabase])

  const refresh = useCallback(async () => {
    try {
      await Promise.all([fetchScores(), fetchSetlists()])
    } catch (error) {
      notifyError(error, "Não foi possível carregar sua biblioteca.")
    }
  }, [fetchScores, fetchSetlists])

  useEffect(() => {
    let cancelled = false
    Promise.all([loadScores(supabase), loadSetlists(supabase)])
      .then(([loadedScores, loadedSetlists]) => {
        if (cancelled) return
        setScores(loadedScores)
        setSetlists(loadedSetlists)
      })
      .catch((error) => notifyError(error, "Não foi possível carregar sua biblioteca."))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [supabase])

  const getScore = useCallback((id: string) => scores.find((s) => s.id === id), [scores])

  const importDriveFiles = useCallback<LibraryContextValue["importDriveFiles"]>(
    async (files) => {
      if (files.length === 0) return { added: 0, skipped: 0 }
      const { data, error } = await supabase
        .from("scores")
        .upsert(
          files.map((f) => ({ google_file_id: f.id, title: titleFromFileName(f.name) })),
          { onConflict: "user_id,google_file_id", ignoreDuplicates: true }
        )
        .select()
      if (error) throw error
      await fetchScores()
      return { added: data.length, skipped: files.length - data.length }
    },
    [supabase, fetchScores]
  )

  const updateScore = useCallback<LibraryContextValue["updateScore"]>(
    async (id, input) => {
      const { data, error } = await supabase.from("scores").update(input).eq("id", id).select().single()
      if (error) throw error
      setScores((prev) =>
        prev.map((s) => (s.id === id ? data : s)).sort((a, b) => a.title.localeCompare(b.title, "pt-BR"))
      )
    },
    [supabase]
  )

  const deleteScore = useCallback<LibraryContextValue["deleteScore"]>(
    async (id) => {
      const { error } = await supabase.from("scores").delete().eq("id", id)
      if (error) throw error
      setScores((prev) => prev.filter((s) => s.id !== id))
      setSetlists((prev) => prev.map((sl) => ({ ...sl, items: sl.items.filter((i) => i.score_id !== id) })))
    },
    [supabase]
  )

  const createSetlist = useCallback<LibraryContextValue["createSetlist"]>(
    async (input) => {
      const { data, error } = await supabase.from("setlists").insert(input).select().single()
      if (error) throw error
      setSetlists((prev) => [{ ...data, items: [] }, ...prev])
      return data
    },
    [supabase]
  )

  const updateSetlist = useCallback<LibraryContextValue["updateSetlist"]>(
    async (id, input) => {
      const { data, error } = await supabase.from("setlists").update(input).eq("id", id).select().single()
      if (error) throw error
      setSetlists((prev) => prev.map((s) => (s.id === id ? { ...s, ...data } : s)))
    },
    [supabase]
  )

  const deleteSetlist = useCallback<LibraryContextValue["deleteSetlist"]>(
    async (id) => {
      const { error } = await supabase.from("setlists").delete().eq("id", id)
      if (error) throw error
      setSetlists((prev) => prev.filter((s) => s.id !== id))
    },
    [supabase]
  )

  const addScoreToSetlist = useCallback<LibraryContextValue["addScoreToSetlist"]>(
    async (setlistId, scoreId) => {
      const { error } = await supabase.rpc("add_score_to_setlist", {
        p_setlist_id: setlistId,
        p_score_id: scoreId,
      })
      if (error) throw error
      await fetchSetlists()
    },
    [supabase, fetchSetlists]
  )

  const removeSetlistItem = useCallback<LibraryContextValue["removeSetlistItem"]>(
    async (setlistId, itemId) => {
      const { error } = await supabase.from("setlist_items").delete().eq("id", itemId)
      if (error) throw error
      setSetlists((prev) =>
        prev.map((s) => (s.id === setlistId ? { ...s, items: s.items.filter((i) => i.id !== itemId) } : s))
      )
    },
    [supabase]
  )

  const reorderSetlist = useCallback<LibraryContextValue["reorderSetlist"]>(
    async (setlistId, orderedItemIds) => {
      const previous = setlists.find((s) => s.id === setlistId)?.items
      setSetlists((prev) =>
        prev.map((s) => {
          if (s.id !== setlistId) return s
          const byId = new Map(s.items.map((i) => [i.id, i]))
          const items = orderedItemIds
            .map((id, position) => {
              const item = byId.get(id)
              return item ? { ...item, position } : undefined
            })
            .filter((i): i is SetlistItem => Boolean(i))
          return { ...s, items }
        })
      )

      const { error } = await supabase.rpc("reorder_setlist", {
        p_setlist_id: setlistId,
        p_item_ids: orderedItemIds,
      })
      if (error) {
        if (previous) {
          setSetlists((prev) => prev.map((s) => (s.id === setlistId ? { ...s, items: previous } : s)))
        }
        throw error
      }
    },
    [supabase, setlists]
  )

  const value = useMemo<LibraryContextValue>(
    () => ({
      scores,
      setlists,
      loading,
      refresh,
      getScore,
      importDriveFiles,
      updateScore,
      deleteScore,
      createSetlist,
      updateSetlist,
      deleteSetlist,
      addScoreToSetlist,
      removeSetlistItem,
      reorderSetlist,
    }),
    [
      scores,
      setlists,
      loading,
      refresh,
      getScore,
      importDriveFiles,
      updateScore,
      deleteScore,
      createSetlist,
      updateSetlist,
      deleteSetlist,
      addScoreToSetlist,
      removeSetlistItem,
      reorderSetlist,
    ]
  )

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export function useLibrary() {
  const ctx = useContext(LibraryContext)
  if (!ctx) throw new Error("useLibrary precisa estar dentro de <LibraryProvider>")
  return ctx
}
