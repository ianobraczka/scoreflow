"use client"

import { useState } from "react"
import { Check, ListMusic, Loader2, Plus } from "lucide-react"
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
import { notifyError } from "@/lib/errors"
import { cn } from "@/lib/utils"
import type { Score } from "@/lib/types"

type AddToSetlistsDialogProps = {
  score: Score | null
  onOpenChange: (open: boolean) => void
}

export function AddToSetlistsDialog({ score, onOpenChange }: AddToSetlistsDialogProps) {
  const { setlists, addScoreToSetlist, removeSetlistItem, createSetlist } = useLibrary()
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [newName, setNewName] = useState("")
  const [creating, setCreating] = useState(false)

  async function toggle(setlistId: string) {
    if (!score) return
    const setlist = setlists.find((s) => s.id === setlistId)
    const item = setlist?.items.find((i) => i.score_id === score.id)
    setPendingId(setlistId)
    try {
      if (item) await removeSetlistItem(setlistId, item.id)
      else await addScoreToSetlist(setlistId, score.id)
    } catch (error) {
      notifyError(error, "Não foi possível atualizar o setlist.")
    } finally {
      setPendingId(null)
    }
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (!score || !newName.trim()) return
    setCreating(true)
    try {
      const setlist = await createSetlist({ name: newName.trim(), description: null })
      await addScoreToSetlist(setlist.id, score.id)
      setNewName("")
    } catch (error) {
      notifyError(error, "Não foi possível criar o setlist.")
    } finally {
      setCreating(false)
    }
  }

  return (
    <Dialog open={Boolean(score)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Adicionar a setlists</DialogTitle>
          <DialogDescription className="truncate">{score?.title}</DialogDescription>
        </DialogHeader>

        <div className="-mx-1 max-h-[50dvh] overflow-y-auto px-1">
          {setlists.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Você ainda não tem setlists.</p>
          ) : (
            <ul className="grid gap-1">
              {setlists.map((setlist) => {
                const included = Boolean(score && setlist.items.some((i) => i.score_id === score.id))
                const pending = pendingId === setlist.id
                return (
                  <li key={setlist.id}>
                    <button
                      type="button"
                      onClick={() => void toggle(setlist.id)}
                      disabled={pending}
                      aria-pressed={included}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm transition-colors hover:bg-muted",
                        included && "bg-muted/60"
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-md border",
                          included && "border-primary bg-primary text-primary-foreground"
                        )}
                      >
                        {pending ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : (
                          included && <Check className="size-3.5" />
                        )}
                      </span>
                      <ListMusic className="size-4 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate font-medium">{setlist.name}</span>
                      <span className="text-xs text-muted-foreground">{setlist.items.length}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <form onSubmit={handleCreate} className="flex gap-2">
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Novo setlist…"
            maxLength={120}
            aria-label="Nome do novo setlist"
          />
          <Button type="submit" variant="secondary" disabled={!newName.trim() || creating} className="shrink-0">
            {creating ? <Loader2 className="animate-spin" /> : <Plus />}
            Criar
          </Button>
        </form>

        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Concluir</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
