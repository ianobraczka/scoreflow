"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CloudCheck, Loader2, Pencil, Play, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLibrary } from "@/hooks/use-library";
import { useOffline } from "@/hooks/use-offline";
import type { Score } from "@/types";
import { EditScoreDialog } from "./edit-score-dialog";
import { ShareDialog } from "./share-dialog";

export function SetlistDetail({ setlistId }: { setlistId: string }) {
  const { setlists, scoreById, itemsOf, loading } = useLibrary();
  const offline = useOffline();
  const [editing, setEditing] = useState<Score | null>(null);
  const [sharing, setSharing] = useState(false);

  const setlist = setlists.find((s) => s.id === setlistId);
  const songs = useMemo(
    () =>
      itemsOf(setlistId).flatMap((item) => {
        const score = scoreById.get(item.score_id);
        return score ? [score] : [];
      }),
    [itemsOf, setlistId, scoreById],
  );

  if (loading) {
    return (
      <div className="flex justify-center py-20 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!setlist) {
    return (
      <div className="py-20 text-center">
        <p className="mb-4 text-muted-foreground">Setlist não encontrada.</p>
        <Button asChild variant="outline">
          <Link href="/">Voltar às setlists</Link>
        </Button>
      </div>
    );
  }

  const playHref = (scoreId: string) => `/play/${scoreId}?setlistId=${setlistId}`;
  const isOffline = offline.isOffline(setlistId);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <Link
        href="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Minhas Setlists
      </Link>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{setlist.name}</h1>
            {isOffline && <Badge variant="success">Offline</Badge>}
            {setlist.share_token && <Badge variant="tone">Compartilhada</Badge>}
          </div>
          {setlist.description && (
            <p className="mt-1 text-muted-foreground">{setlist.description}</p>
          )}
          <p className="mt-1 text-sm text-muted-foreground">
            {songs.length} {songs.length === 1 ? "música" : "músicas"}
          </p>
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => setSharing(true)}>
            <Share2 /> Compartilhar
          </Button>
          <Button asChild variant="outline">
            <Link href={`/setlists/${setlistId}/edit`}>
              <Pencil /> Editar Setlist
            </Link>
          </Button>
          {songs.length > 0 ? (
            <Button asChild>
              <Link href={playHref(songs[0].id)}>
                <Play /> Modo Palco
              </Link>
            </Button>
          ) : (
            <Button disabled>
              <Play /> Modo Palco
            </Button>
          )}
        </div>
      </div>

      {songs.length === 0 ? (
        <div className="rounded-xl border border-dashed px-6 py-14 text-center">
          <p className="font-medium">Setlist vazia</p>
          <p className="mb-5 mt-1 text-sm text-muted-foreground">
            Edite a setlist para adicionar PDFs do seu Google Drive.
          </p>
          <Button asChild variant="outline">
            <Link href={`/setlists/${setlistId}/edit`}>
              <Pencil /> Editar Setlist
            </Link>
          </Button>
        </div>
      ) : (
        <ol className="grid gap-2">
          {songs.map((score, index) => (
            <li
              key={score.id}
              className="flex items-stretch overflow-hidden rounded-xl border bg-card shadow-sm transition-colors hover:border-primary/60"
            >
              <Link
                href={playHref(score.id)}
                className="flex min-w-0 flex-1 items-center gap-4 px-4 py-3.5 outline-none focus-visible:bg-accent"
              >
                <span className="w-7 shrink-0 text-base font-semibold tabular-nums text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{score.title}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {score.composer || "Compositor não informado"}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {offline.isFileCached(score.google_file_id) && (
                    <span
                      className="flex items-center text-emerald-600 dark:text-emerald-400"
                      title="Disponível offline"
                    >
                      <CloudCheck className="h-5 w-5" />
                      <span className="sr-only">Disponível offline</span>
                    </span>
                  )}
                  {score.musical_key && <Badge variant="tone">{score.musical_key}</Badge>}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setEditing(score)}
                className="flex w-12 shrink-0 items-center justify-center border-l text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:bg-accent"
                aria-label={`Editar informações de ${score.title}`}
                title="Editar tom, compositor, BPM e tags"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ol>
      )}

      <EditScoreDialog score={editing} onOpenChange={(o) => !o && setEditing(null)} />
      <ShareDialog setlist={setlist} open={sharing} onOpenChange={setSharing} />
    </div>
  );
}
