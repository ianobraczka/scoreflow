"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowLeft, GripVertical, ListMusic, Pencil, Play, Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useLibrary } from "@/components/library/library-provider"
import { SetlistFormDialog } from "@/components/setlists/setlist-form-dialog"
import { AddScoresDialog } from "@/components/setlists/add-scores-dialog"
import { playSetlistHref } from "@/components/setlists/setlists-view"
import { notifyError } from "@/lib/errors"
import { cn } from "@/lib/utils"
import type { Score, SetlistItem } from "@/lib/types"

function SortableRow({
  item,
  index,
  score,
  playHref,
  onRemove,
}: {
  item: SetlistItem
  index: number
  score: Score | undefined
  playHref: string
  onRemove: () => void
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id })

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex items-center gap-2 rounded-xl border bg-card p-2 pr-3 sm:gap-3",
        isDragging && "relative z-10 shadow-lg ring-2 ring-primary/40"
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground hover:bg-muted active:cursor-grabbing"
        aria-label={`Reordenar ${score?.title ?? "música"}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-5" />
      </button>
      <span className="w-6 shrink-0 text-center text-sm font-semibold tabular-nums text-muted-foreground">
        {index + 1}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{score?.title ?? "Partitura indisponível"}</p>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {score?.composer && <span className="truncate">{score.composer}</span>}
          {score?.musical_key && <Badge variant="secondary">{score.musical_key}</Badge>}
          {score?.bpm && <span className="shrink-0">{score.bpm} BPM</span>}
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label="Tocar a partir desta música"
        nativeButton={false}
        render={<Link href={playHref} />}
      >
        <Play />
      </Button>
      <Button variant="ghost" size="icon-lg" aria-label="Remover do setlist" onClick={onRemove}>
        <X />
      </Button>
    </li>
  )
}

export function SetlistDetailView({ id }: { id: string }) {
  const router = useRouter()
  const { setlists, loading, getScore, reorderSetlist, removeSetlistItem, deleteSetlist } = useLibrary()
  const [editOpen, setEditOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const setlist = setlists.find((s) => s.id === id)

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6 sm:px-6 lg:py-10">
        <Skeleton className="h-10 w-2/3" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    )
  }

  if (!setlist) {
    return (
      <div className="flex flex-col items-center gap-4 px-6 py-24 text-center">
        <p className="text-muted-foreground">Setlist não encontrado.</p>
        <Button nativeButton={false} render={<Link href="/setlists" />} variant="outline">
          Voltar para setlists
        </Button>
      </div>
    )
  }

  const startHref = playSetlistHref(setlist)

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!setlist || !over || active.id === over.id) return
    const ids = setlist.items.map((i) => i.id)
    const reordered = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))
    try {
      await reorderSetlist(setlist.id, reordered)
    } catch (error) {
      notifyError(error, "Não foi possível salvar a nova ordem.")
    }
  }

  async function handleRemove(itemId: string) {
    if (!setlist) return
    try {
      await removeSetlistItem(setlist.id, itemId)
    } catch (error) {
      notifyError(error, "Não foi possível remover a música.")
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6 sm:px-6 lg:py-10">
      <div className="space-y-4">
        <Link
          href="/setlists"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Setlists
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-3xl">{setlist.name}</h1>
            {setlist.description && <p className="text-sm text-muted-foreground">{setlist.description}</p>}
            <p className="text-sm text-muted-foreground">
              {setlist.items.length} {setlist.items.length === 1 ? "música" : "músicas"}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              size="lg"
              className="flex-1 gap-2 sm:flex-none"
              disabled={!startHref}
              onClick={() => startHref && router.push(startHref)}
            >
              <Play /> Iniciar setlist
            </Button>
            <Button size="icon-lg" variant="outline" aria-label="Editar setlist" onClick={() => setEditOpen(true)}>
              <Pencil />
            </Button>
            <Button size="icon-lg" variant="outline" aria-label="Excluir setlist" onClick={() => setDeleteOpen(true)}>
              <Trash2 />
            </Button>
          </div>
        </div>
      </div>

      {setlist.items.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-14 text-center">
          <ListMusic className="size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Este setlist ainda não tem músicas.</p>
          <Button onClick={() => setAddOpen(true)} className="gap-2">
            <Plus /> Adicionar partituras
          </Button>
        </div>
      ) : (
        <>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(e) => void handleDragEnd(e)}>
            <SortableContext items={setlist.items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
              <ol className="grid gap-2">
                {setlist.items.map((item, index) => (
                  <SortableRow
                    key={item.id}
                    item={item}
                    index={index}
                    score={getScore(item.score_id)}
                    playHref={`/play/${item.score_id}?setlist=${setlist.id}`}
                    onRemove={() => void handleRemove(item.id)}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
          <Button variant="outline" className="w-full gap-2" size="lg" onClick={() => setAddOpen(true)}>
            <Plus /> Adicionar partituras
          </Button>
        </>
      )}

      <SetlistFormDialog open={editOpen} onOpenChange={setEditOpen} setlist={setlist} />
      <AddScoresDialog setlist={setlist} open={addOpen} onOpenChange={setAddOpen} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Excluir setlist?"
        description="As partituras continuam na biblioteca."
        onConfirm={async () => {
          try {
            await deleteSetlist(setlist.id)
            toast.success("Setlist excluído")
            router.replace("/setlists")
          } catch (error) {
            notifyError(error, "Não foi possível excluir o setlist.")
            throw error
          }
        }}
      />
    </div>
  )
}
