"use client"

import { useDeferredValue, useMemo, useState } from "react"
import { ChevronDown, FileMusic, Search, SearchX, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useLibrary } from "@/components/library/library-provider"
import { ImportDriveButton } from "@/components/library/import-drive-button"
import { ScoreCard } from "@/components/library/score-card"
import { EditScoreDialog } from "@/components/library/edit-score-dialog"
import { AddToSetlistsDialog } from "@/components/library/add-to-setlists-dialog"
import { normalizeSearch } from "@/lib/music"
import { notifyError } from "@/lib/errors"
import { cn } from "@/lib/utils"
import type { Score } from "@/lib/types"

const ALL_KEYS = "__all__"

export function LibraryView() {
  const { scores, loading, deleteScore } = useLibrary()
  const [query, setQuery] = useState("")
  const [keyFilter, setKeyFilter] = useState<string>(ALL_KEYS)
  const [activeTags, setActiveTags] = useState<string[]>([])
  const [editing, setEditing] = useState<Score | null>(null)
  const [addingToSetlist, setAddingToSetlist] = useState<Score | null>(null)
  const [deleting, setDeleting] = useState<Score | null>(null)
  const deferredQuery = useDeferredValue(query)

  const { keys, tags } = useMemo(() => {
    const keySet = new Set<string>()
    const tagSet = new Set<string>()
    for (const s of scores) {
      if (s.musical_key) keySet.add(s.musical_key)
      s.tags.forEach((t) => tagSet.add(t))
    }
    return {
      keys: [...keySet].sort(),
      tags: [...tagSet].sort((a, b) => a.localeCompare(b, "pt-BR")),
    }
  }, [scores])

  const filtered = useMemo(() => {
    const q = normalizeSearch(deferredQuery)
    return scores.filter((s) => {
      if (keyFilter !== ALL_KEYS && s.musical_key !== keyFilter) return false
      if (activeTags.length > 0 && !activeTags.every((t) => s.tags.includes(t))) return false
      if (!q) return true
      const haystack = normalizeSearch(
        [s.title, s.composer, s.musical_key, s.bpm?.toString(), ...s.tags].filter(Boolean).join(" ")
      )
      return q.split(/\s+/).every((term) => haystack.includes(term))
    })
  }, [scores, deferredQuery, keyFilter, activeTags])

  const hasFilters = query !== "" || keyFilter !== ALL_KEYS || activeTags.length > 0

  function clearFilters() {
    setQuery("")
    setKeyFilter(ALL_KEYS)
    setActiveTags([])
  }

  function toggleTag(tag: string) {
    setActiveTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Biblioteca</h1>
          <p className="text-sm text-muted-foreground">
            {loading ? "Carregando…" : `${scores.length} ${scores.length === 1 ? "partitura" : "partituras"}`}
          </p>
        </div>
        <ImportDriveButton className="w-full sm:w-auto" />
      </div>

      {scores.length > 0 && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por título, compositor, tom, tag…"
                className="h-10 pl-9"
                aria-label="Buscar partituras"
              />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="outline" className="h-10 shrink-0 gap-1.5" />}>
                {keyFilter === ALL_KEYS ? "Tom" : `Tom: ${keyFilter}`}
                <ChevronDown />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-80 w-40">
                <DropdownMenuRadioGroup value={keyFilter} onValueChange={(v) => setKeyFilter(String(v))}>
                  <DropdownMenuRadioItem value={ALL_KEYS}>Todos</DropdownMenuRadioItem>
                  {keys.map((k) => (
                    <DropdownMenuRadioItem key={k} value={k}>
                      {k}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {tags.length > 0 && (
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
              {tags.map((tag) => {
                const active = activeTags.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    aria-pressed={active}
                    className={cn(
                      "shrink-0 rounded-full border px-3 py-1 text-sm transition-colors",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {tag}
                  </button>
                )
              })}
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="flex shrink-0 items-center gap-1 px-2 text-sm text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" /> Limpar
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : scores.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-16 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted">
            <FileMusic className="size-7 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-medium">Sua biblioteca está vazia</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Escolha PDFs de partituras no seu Google Drive. Os arquivos continuam lá — guardamos só as
              informações para organizar.
            </p>
          </div>
          <ImportDriveButton />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
          <SearchX className="size-8" />
          <p>Nenhuma partitura encontrada.</p>
          <Button variant="outline" onClick={clearFilters}>
            Limpar filtros
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((score) => (
            <ScoreCard
              key={score.id}
              score={score}
              onEdit={setEditing}
              onAddToSetlist={setAddingToSetlist}
              onDelete={setDeleting}
            />
          ))}
        </div>
      )}

      <EditScoreDialog score={editing} onOpenChange={(open) => !open && setEditing(null)} />
      <AddToSetlistsDialog score={addingToSetlist} onOpenChange={(open) => !open && setAddingToSetlist(null)} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Remover da biblioteca?"
        description={
          <>
            <strong>{deleting?.title}</strong> será removida da biblioteca e de todos os setlists. O arquivo no
            Google Drive não será apagado.
          </>
        }
        confirmLabel="Remover"
        onConfirm={async () => {
          if (!deleting) return
          try {
            await deleteScore(deleting.id)
            toast.success("Partitura removida")
          } catch (error) {
            notifyError(error, "Não foi possível remover.")
            throw error
          }
        }}
      />
    </div>
  )
}
