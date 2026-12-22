"use client";

import Link from "next/link";
import {
  CloudDownload,
  CloudOff,
  Copy,
  Loader2,
  Music,
  MoreVertical,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { OfflineProgress } from "@/hooks/use-offline";
import type { Setlist } from "@/types";

interface SetlistCardProps {
  setlist: Setlist;
  songCount: number;
  isOffline: boolean;
  progress?: OfflineProgress;
  onToggleOffline: (setlist: Setlist) => void;
  onDuplicate: (setlist: Setlist) => void;
  onDelete: (setlist: Setlist) => void;
}

export function SetlistCard({
  setlist,
  songCount,
  isOffline,
  progress,
  onToggleOffline,
  onDuplicate,
  onDelete,
}: SetlistCardProps) {
  const downloading = !!progress;
  const percent = progress ? Math.round((progress.done / Math.max(progress.total, 1)) * 100) : 0;

  return (
    <div className="group relative flex min-h-[9.5rem] flex-col rounded-xl border bg-card p-5 text-card-foreground shadow-sm transition-colors hover:border-primary/60">
      {/* O card inteiro é um link; o conteúdo não captura cliques (pointer-events-none) */}
      <Link
        href={`/setlists/${setlist.id}`}
        aria-label={`Abrir setlist ${setlist.name}`}
        className="absolute inset-0 z-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      />

      <div className="pointer-events-none relative z-10 flex flex-1 flex-col pr-9">
        <h3 className="truncate text-base font-semibold">{setlist.name}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
          {setlist.description || "Sem descrição"}
        </p>

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
          <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
            <Music className="h-4 w-4" />
            {songCount} {songCount === 1 ? "música" : "músicas"}
          </span>
          {isOffline && <Badge variant="success">Offline</Badge>}
          {setlist.share_token && <Badge variant="tone">Compartilhada</Badge>}
        </div>
      </div>

      {downloading && (
        <div className="pointer-events-none relative z-10 mt-3" aria-live="polite">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Baixando {progress.done}/{progress.total}…
          </p>
        </div>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            className="absolute right-2 top-2 z-20 flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`Opções de ${setlist.name}`}
          >
            <MoreVertical className="h-5 w-5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem
            disabled={downloading}
            onSelect={() => onToggleOffline(setlist)}
          >
            {downloading ? (
              <>
                <Loader2 className="animate-spin" /> Baixando…
              </>
            ) : isOffline ? (
              <>
                <CloudOff /> Remover do offline
              </>
            ) : (
              <>
                <CloudDownload /> Deixar disponível offline
              </>
            )}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onDuplicate(setlist)}>
            <Copy /> Duplicar
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => onDelete(setlist)}>
            <Trash2 /> Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
