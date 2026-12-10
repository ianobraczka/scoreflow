"use client"

import Link from "next/link"
import { ExternalLink, FileMusic, ListPlus, MoreVertical, Pencil, Trash2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { driveFileUrl } from "@/lib/google/drive"
import type { Score } from "@/lib/types"

type ScoreCardProps = {
  score: Score
  onEdit: (score: Score) => void
  onAddToSetlist: (score: Score) => void
  onDelete: (score: Score) => void
}

export function ScoreCard({ score, onEdit, onAddToSetlist, onDelete }: ScoreCardProps) {
  return (
    <article className="group relative flex gap-3 rounded-xl border bg-card p-4 transition-shadow hover:shadow-md focus-within:ring-3 focus-within:ring-ring/40">
      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <FileMusic className="size-6" />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <h3 className="line-clamp-2 pr-8 font-medium leading-snug">
          <Link href={`/play/${score.id}`} className="outline-none after:absolute after:inset-0 after:rounded-xl">
            {score.title}
          </Link>
        </h3>
        {score.composer && <p className="truncate text-sm text-muted-foreground">{score.composer}</p>}
        {(score.musical_key || score.bpm || score.tags.length > 0) && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {score.musical_key && <Badge>{score.musical_key}</Badge>}
            {score.bpm && <Badge variant="secondary">{score.bpm} BPM</Badge>}
            {score.tags.slice(0, 3).map((tag) => (
              <Badge key={tag} variant="outline">
                {tag}
              </Badge>
            ))}
            {score.tags.length > 3 && <Badge variant="outline">+{score.tags.length - 3}</Badge>}
          </div>
        )}
      </div>

      <div className="absolute top-2 right-2 z-10">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon" aria-label={`Ações para ${score.title}`} />}
          >
            <MoreVertical />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={() => onEdit(score)}>
              <Pencil /> Editar informações
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onAddToSetlist(score)}>
              <ListPlus /> Adicionar a setlist
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => window.open(driveFileUrl(score.google_file_id), "_blank", "noopener")}>
              <ExternalLink /> Abrir no Google Drive
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => onDelete(score)}>
              <Trash2 /> Remover da biblioteca
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  )
}
