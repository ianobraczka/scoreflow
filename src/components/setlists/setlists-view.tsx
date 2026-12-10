"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ListMusic, MoreVertical, Pencil, Play, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { useLibrary } from "@/components/library/library-provider"
import { SetlistFormDialog } from "@/components/setlists/setlist-form-dialog"
import { notifyError } from "@/lib/errors"
import type { Setlist, SetlistWithItems } from "@/lib/types"

export function playSetlistHref(setlist: SetlistWithItems, index = 0) {
  const item = setlist.items[index]
  return item ? `/play/${item.score_id}?setlist=${setlist.id}` : null
}

export function SetlistsView() {
  const router = useRouter()
  const { setlists, loading, deleteSetlist } = useLibrary()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Setlist | null>(null)
  const [deleting, setDeleting] = useState<Setlist | null>(null)

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Setlists</h1>
          <p className="text-sm text-muted-foreground">Repertórios ordenados para ensaio e palco.</p>
        </div>
        <Button
          size="lg"
          className="w-full gap-2 sm:w-auto"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          <Plus /> Novo setlist
        </Button>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : setlists.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed px-6 py-16 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted">
            <ListMusic className="size-7 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-medium">Nenhum setlist ainda</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Crie um repertório e adicione partituras da sua biblioteca na ordem do show.
            </p>
          </div>
          <Button onClick={() => setFormOpen(true)} className="gap-2">
            <Plus /> Criar setlist
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {setlists.map((setlist) => {
            const playHref = playSetlistHref(setlist)
            return (
              <article
                key={setlist.id}
                className="relative flex flex-col gap-3 rounded-xl border bg-card p-4 transition-shadow hover:shadow-md focus-within:ring-3 focus-within:ring-ring/40"
              >
                <div className="flex items-start gap-3 pr-8">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <ListMusic className="size-5 text-muted-foreground" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-medium">
                      <Link
                        href={`/setlists/${setlist.id}`}
                        className="outline-none after:absolute after:inset-0 after:rounded-xl"
                      >
                        {setlist.name}
                      </Link>
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {setlist.items.length} {setlist.items.length === 1 ? "música" : "músicas"}
                    </p>
                  </div>
                </div>
                {setlist.description && (
                  <p className="line-clamp-2 text-sm text-muted-foreground">{setlist.description}</p>
                )}
                <div className="relative z-10 mt-auto">
                  <Button
                    variant="secondary"
                    className="gap-2"
                    disabled={!playHref}
                    onClick={() => playHref && router.push(playHref)}
                  >
                    <Play /> Iniciar
                  </Button>
                </div>

                <div className="absolute top-2 right-2 z-10">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={<Button variant="ghost" size="icon" aria-label={`Ações para ${setlist.name}`} />}
                    >
                      <MoreVertical />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem
                        onClick={() => {
                          setEditing(setlist)
                          setFormOpen(true)
                        }}
                      >
                        <Pencil /> Renomear
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setDeleting(setlist)}>
                        <Trash2 /> Excluir
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <SetlistFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        setlist={editing}
        onCreated={(created) => router.push(`/setlists/${created.id}`)}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Excluir setlist?"
        description={
          <>
            O setlist <strong>{deleting?.name}</strong> será excluído. As partituras continuam na biblioteca.
          </>
        }
        onConfirm={async () => {
          if (!deleting) return
          try {
            await deleteSetlist(deleting.id)
            toast.success("Setlist excluído")
          } catch (error) {
            notifyError(error, "Não foi possível excluir o setlist.")
            throw error
          }
        }}
      />
    </div>
  )
}
