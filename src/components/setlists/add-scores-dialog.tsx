"use client"

import { useMemo, useState } from "react"
import { Check, Loader2, Search } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useLibrary } from "@/components/library/library-provider"
import { normalizeSearch } from "@/lib/music"
import { notifyError } from "@/lib/errors"
import { cn } from "@/lib/utils"
import type { SetlistWithItems } from "@/lib/types"

type AddScoresDialogProps = {
  setlist: SetlistWithItems
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function AddScoresDialog({ setlist, open, onOpenChange }: AddScoresDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar partituras</DialogTitle>
          <DialogDescription>Selecione na ordem em que devem entrar no setlist.</DialogDescription>
        </DialogHeader>
        {open && <AddScoresForm setlist={setlist} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function AddScoresForm({ setlist, onDone }: { setlist: SetlistWithItems; onDone: () => void }) {
  const { scores, addScoreToSetlist } = useLibrary()
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const available = useMemo(() => {
    const inSetlist = new Set(setlist.items.map((i) => i.score_id))
    const q = normalizeSearch(query)
    return scores.filter(
      (s) =>
        !inSetlist.has(s.id) &&
        (!q || normalizeSearch([s.title, s.composer, ...s.tags].filter(Boolean).join(" ")).includes(q))
    )
  }, [scores, setlist.items, query])

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  async function handleAdd() {
    setSaving(true)
    try {
      for (const scoreId of selected) {
        await addScoreToSetlist(setlist.id, scoreId)
      }
      toast.success(selected.length === 1 ? "1 música adicionada" : `${selected.length} músicas adicionadas`)
      onDone()
    } catch (error) {
      notifyError(error, "Não foi possível adicionar todas as partituras.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar na biblioteca…"
          className="h-10 pl-9"
          aria-label="Buscar na biblioteca"
        />
      </div>

      <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        {available.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {scores.length === 0 ? "Importe partituras na Biblioteca primeiro." : "Nenhuma partitura disponível."}
          </p>
        ) : (
          <ul className="grid gap-1">
            {available.map((score) => {
              const order = selected.indexOf(score.id)
              const isSelected = order >= 0
              return (
                <li key={score.id}>
                  <button
                    type="button"
                    onClick={() => toggle(score.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted",
                      isSelected && "bg-muted/60"
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-md border text-xs font-semibold",
                        isSelected && "border-primary bg-primary text-primary-foreground"
                      )}
                    >
                      {isSelected ? order + 1 : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{score.title}</span>
                      {score.composer && (
                        <span className="block truncate text-xs text-muted-foreground">{score.composer}</span>
                      )}
                    </span>
                    {score.musical_key && <span className="text-xs text-muted-foreground">{score.musical_key}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onDone} disabled={saving}>
          Cancelar
        </Button>
        <Button onClick={() => void handleAdd()} disabled={selected.length === 0 || saving}>
          {saving ? <Loader2 className="animate-spin" /> : <Check />}
          Adicionar{selected.length > 0 ? ` (${selected.length})` : ""}
        </Button>
      </DialogFooter>
    </>
  )
}
