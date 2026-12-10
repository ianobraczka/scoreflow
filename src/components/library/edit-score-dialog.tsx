"use client"

import { useMemo, useState } from "react"
import { Loader2, Plus } from "lucide-react"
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
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { useLibrary } from "@/components/library/library-provider"
import { MUSICAL_KEYS, parseTags } from "@/lib/music"
import { notifyError } from "@/lib/errors"
import type { Score } from "@/lib/types"

type EditScoreDialogProps = {
  score: Score | null
  onOpenChange: (open: boolean) => void
}

export function EditScoreDialog({ score, onOpenChange }: EditScoreDialogProps) {
  return (
    <Dialog open={Boolean(score)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar partitura</DialogTitle>
          <DialogDescription>Os dados ficam no ScoreFlow; o PDF no Drive não é alterado.</DialogDescription>
        </DialogHeader>
        {score && <EditScoreForm key={score.id} score={score} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function EditScoreForm({ score, onDone }: { score: Score; onDone: () => void }) {
  const { scores, updateScore } = useLibrary()
  const [title, setTitle] = useState(score.title)
  const [composer, setComposer] = useState(score.composer ?? "")
  const [musicalKey, setMusicalKey] = useState(score.musical_key ?? "")
  const [bpm, setBpm] = useState(score.bpm?.toString() ?? "")
  const [tags, setTags] = useState(score.tags.join(", "))
  const [saving, setSaving] = useState(false)

  const currentTags = useMemo(() => parseTags(tags), [tags])
  const suggestedTags = useMemo(() => {
    const lower = new Set(currentTags.map((t) => t.toLowerCase()))
    const all = new Set(scores.flatMap((s) => s.tags))
    return [...all].filter((t) => !lower.has(t.toLowerCase())).sort().slice(0, 12)
  }, [scores, currentTags])

  const bpmNumber = bpm.trim() === "" ? null : Number(bpm)
  const bpmInvalid = bpmNumber !== null && (!Number.isInteger(bpmNumber) || bpmNumber < 1 || bpmNumber > 400)
  const canSave = title.trim().length > 0 && !bpmInvalid && !saving

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!canSave) return
    setSaving(true)
    try {
      await updateScore(score.id, {
        title: title.trim(),
        composer: composer.trim() || null,
        musical_key: musicalKey.trim() || null,
        bpm: bpmNumber,
        tags: currentTags,
      })
      toast.success("Partitura atualizada")
      onDone()
    } catch (error) {
      notifyError(error, "Não foi possível salvar.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="score-title">Título</Label>
        <Input id="score-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={300} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="score-composer">Compositor</Label>
        <Input
          id="score-composer"
          value={composer}
          onChange={(e) => setComposer(e.target.value)}
          placeholder="Ex.: Tom Jobim"
          maxLength={200}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="score-key">Tom</Label>
          <Input
            id="score-key"
            list="musical-keys"
            value={musicalKey}
            onChange={(e) => setMusicalKey(e.target.value)}
            placeholder="Ex.: Cm, G"
            maxLength={12}
            autoCapitalize="off"
          />
          <datalist id="musical-keys">
            {MUSICAL_KEYS.map((k) => (
              <option key={k} value={k} />
            ))}
          </datalist>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="score-bpm">BPM</Label>
          <Input
            id="score-bpm"
            type="number"
            inputMode="numeric"
            min={1}
            max={400}
            value={bpm}
            onChange={(e) => setBpm(e.target.value)}
            placeholder="Ex.: 120"
            aria-invalid={bpmInvalid || undefined}
          />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="score-tags">Tags</Label>
        <Input
          id="score-tags"
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="Separe por vírgula: bossa nova, ensaio, abertura"
        />
        {suggestedTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {suggestedTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setTags([...currentTags, tag].join(", "))}
                className="rounded-full"
              >
                <Badge variant="outline" className="cursor-pointer gap-1 hover:bg-muted">
                  <Plus /> {tag}
                </Badge>
              </button>
            ))}
          </div>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!canSave}>
          {saving && <Loader2 className="animate-spin" />}
          Salvar
        </Button>
      </DialogFooter>
    </form>
  )
}
