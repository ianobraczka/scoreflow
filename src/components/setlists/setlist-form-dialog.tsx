"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useLibrary } from "@/components/library/library-provider"
import { notifyError } from "@/lib/errors"
import type { Setlist } from "@/lib/types"

type SetlistFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  setlist?: Setlist | null
  onCreated?: (setlist: Setlist) => void
}

export function SetlistFormDialog({ open, onOpenChange, setlist, onCreated }: SetlistFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{setlist ? "Editar setlist" : "Novo setlist"}</DialogTitle>
        </DialogHeader>
        {open && (
          <SetlistForm
            key={setlist?.id ?? "new"}
            setlist={setlist}
            onDone={() => onOpenChange(false)}
            onCreated={onCreated}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function SetlistForm({
  setlist,
  onDone,
  onCreated,
}: {
  setlist?: Setlist | null
  onDone: () => void
  onCreated?: (setlist: Setlist) => void
}) {
  const { createSetlist, updateSetlist } = useLibrary()
  const [name, setName] = useState(setlist?.name ?? "")
  const [description, setDescription] = useState(setlist?.description ?? "")
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    const input = { name: name.trim(), description: description.trim() || null }
    try {
      if (setlist) {
        await updateSetlist(setlist.id, input)
        toast.success("Setlist atualizado")
      } else {
        const created = await createSetlist(input)
        toast.success("Setlist criado")
        onCreated?.(created)
      }
      onDone()
    } catch (error) {
      notifyError(error, "Não foi possível salvar o setlist.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="setlist-name">Nome</Label>
        <Input
          id="setlist-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Show de sábado"
          maxLength={120}
          required
          autoFocus
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="setlist-description">Descrição</Label>
        <Textarea
          id="setlist-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Local, data, observações…"
          maxLength={1000}
          rows={3}
        />
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={saving}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!name.trim() || saving}>
          {saving && <Loader2 className="animate-spin" />}
          {setlist ? "Salvar" : "Criar setlist"}
        </Button>
      </DialogFooter>
    </form>
  )
}
