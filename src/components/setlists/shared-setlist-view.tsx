"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLibrary } from "@/hooks/use-library";
import { signInWithGoogle } from "@/lib/auth";
import { openPdfPicker } from "@/lib/google/picker";
import { ReauthRequiredError } from "@/lib/google/token-client";
import type { SharedSong } from "@/lib/share/shared-setlist";

/**
 * Prévia de uma setlist recebida por link/QR code, com a ação de salvar uma
 * cópia independente no dashboard de quem recebeu.
 */
export function SharedSetlistView({
  owner,
  isOwner,
  ownSetlistId,
  name,
  description,
  songs,
}: {
  owner: string | null;
  isOwner: boolean;
  ownSetlistId: string;
  name: string;
  description: string | null;
  songs: SharedSong[];
}) {
  const router = useRouter();
  const { loading, scores, ensureScores, updateScore, createSetlist, syncSetlistItems, deleteSetlist } =
    useLibrary();
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      // 1) com `drive.file` o app só lê PDFs que o usuário passou pelo Picker:
      //    abrimos o Picker já filtrado nos arquivos desta setlist
      const wanted = new Set(songs.map((s) => s.googleFileId));
      const picked = await openPdfPicker({
        fileIds: Array.from(wanted),
        title: "Autorizar as partituras desta setlist",
      });
      const authorized = new Set(picked.filter((f) => wanted.has(f.id)).map((f) => f.id));
      if (authorized.size === 0) {
        toast.info(
          picked.length === 0
            ? "Nada foi autorizado, então a cópia não foi salva."
            : "Os arquivos escolhidos não fazem parte desta setlist.",
        );
        return;
      }

      // 2) cria as partituras que o usuário ainda não tem, já com tom/compositor/BPM/tags
      const already = new Set(scores.map((s) => s.google_file_id));
      const byFile = await ensureScores(
        songs.map((s) => ({ id: s.googleFileId, name: s.title })),
      );
      await Promise.all(
        songs
          .filter((s) => !already.has(s.googleFileId))
          .map((s) =>
            updateScore(byFile.get(s.googleFileId)!.id, {
              title: s.title,
              composer: s.composer,
              musical_key: s.musicalKey,
              bpm: s.bpm,
              tags: s.tags,
            }),
          ),
      );

      // 3) cria a setlist (independente da original) com a mesma ordem
      const created = await createSetlist(name, description);
      try {
        await syncSetlistItems(
          created.id,
          songs.map((s) => byFile.get(s.googleFileId)!.id),
        );
      } catch (err) {
        await deleteSetlist(created.id).catch(() => {}); // não deixa setlist pela metade
        throw err;
      }

      const missing = songs.length - authorized.size;
      if (missing > 0) {
        toast.warning(
          `Cópia salva, mas ${missing} música(s) não foram autorizadas. Ao abri-las você poderá autorizar de novo.`,
        );
      } else {
        toast.success("Setlist salva no seu dashboard.");
      }
      router.push(`/setlists/${created.id}`);
    } catch (err) {
      if (err instanceof ReauthRequiredError) {
        toast.error("Sua conexão com o Google expirou.", {
          action: {
            label: "Reconectar",
            onClick: () => signInWithGoogle(window.location.pathname),
          },
        });
      } else {
        console.error(err);
        toast.error(err instanceof Error ? err.message : "Não foi possível salvar a cópia.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <p className="mb-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        <Share2 className="h-4 w-4" />
        {isOwner ? "Prévia da sua setlist compartilhada" : `Compartilhada por ${owner ?? "um amigo"}`}
      </p>

      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight">{name}</h1>
          {description && <p className="mt-1 text-muted-foreground">{description}</p>}
          <p className="mt-1 text-sm text-muted-foreground">
            {songs.length} {songs.length === 1 ? "música" : "músicas"}
          </p>
        </div>

        {isOwner ? (
          <Button asChild variant="outline" className="shrink-0">
            <Link href={`/setlists/${ownSetlistId}`}>Abrir minha setlist</Link>
          </Button>
        ) : (
          <Button
            className="shrink-0"
            onClick={handleSave}
            disabled={saving || loading || songs.length === 0}
          >
            {saving ? <Loader2 className="animate-spin" /> : <Download />}
            Salvar cópia no meu dashboard
          </Button>
        )}
      </div>

      {!isOwner && (
        <div className="mb-4 rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">
          Ao salvar, o Google vai pedir que você autorize os PDFs desta setlist — selecione todos.
          A cópia é sua: mudanças que você ou {owner ?? "seu amigo"} fizerem depois não afetam a
          outra.
        </div>
      )}

      {songs.length === 0 ? (
        <div className="rounded-xl border border-dashed px-6 py-14 text-center text-muted-foreground">
          Esta setlist ainda não tem músicas.
        </div>
      ) : (
        <ol className="grid gap-2">
          {songs.map((song, index) => (
            <li
              key={song.googleFileId}
              className="flex items-center gap-4 rounded-xl border bg-card px-4 py-3.5 shadow-sm"
            >
              <span className="w-7 shrink-0 text-base font-semibold tabular-nums text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{song.title}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {song.composer || "Compositor não informado"}
                </span>
              </span>
              {song.musicalKey && <Badge variant="tone">{song.musicalKey}</Badge>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
