"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Loader2,
  Music,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLibrary } from "@/hooks/use-library";
import { useOffline } from "@/hooks/use-offline";
import { signInWithGoogle } from "@/lib/auth";
import { openPdfPicker } from "@/lib/google/picker";
import { ReauthRequiredError } from "@/lib/google/token-client";
import { stripPdfExtension } from "@/lib/utils";

export type SetlistFormMode = "new" | "edit" | "duplicate";

interface DraftItem {
  /** google_file_id (único dentro da lista) */
  googleFileId: string;
  title: string;
  /** presente quando a partitura já existe no ScoreFlow (preserva metadados) */
  scoreId?: string;
}

const COPY = {
  new: { title: "Nova Setlist", save: "Salvar Setlist" },
  edit: { title: "Editar Setlist", save: "Salvar Setlist" },
  duplicate: { title: "Duplicar Setlist", save: "Salvar Setlist" },
} as const;

/**
 * Formulário único para criar, editar e duplicar setlists.
 * `setlistId`: id da setlist sendo editada (edit) ou da original (duplicate).
 */
export function SetlistForm({
  mode,
  setlistId,
}: {
  mode: SetlistFormMode;
  setlistId?: string;
}) {
  const router = useRouter();
  const {
    loading,
    setlists,
    scores,
    scoreById,
    itemsOf,
    ensureScores,
    createSetlist,
    updateSetlist,
    deleteSetlist,
    syncSetlistItems,
    shareSetlist,
  } = useLibrary();
  const offline = useOffline();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const initialized = useRef(false);

  const source = setlistId ? setlists.find((s) => s.id === setlistId) : undefined;
  const missingSource = mode !== "new" && !loading && !source;

  // Preenche o formulário assim que a biblioteca carrega (uma única vez)
  useEffect(() => {
    if (initialized.current || loading) return;
    if (mode === "new") {
      initialized.current = true;
      return;
    }
    if (!source) return;

    initialized.current = true;
    setName(mode === "duplicate" ? `Cópia de ${source.name}` : source.name);
    setDescription(source.description ?? "");
    setDrafts(
      itemsOf(source.id).flatMap((item) => {
        const s = scoreById.get(item.score_id);
        return s ? [{ googleFileId: s.google_file_id, title: s.title, scoreId: s.id }] : [];
      }),
    );
  }, [loading, mode, source, itemsOf, scoreById]);

  const backHref = mode === "edit" && setlistId ? `/setlists/${setlistId}` : "/";

  function currentPath() {
    return window.location.pathname + window.location.search;
  }

  async function handleAddFromDrive() {
    setPicking(true);
    try {
      const files = await openPdfPicker();
      if (files.length === 0) return;

      const byFile = new Map(scores.map((s) => [s.google_file_id, s]));
      const have = new Set(drafts.map((d) => d.googleFileId));
      const added: DraftItem[] = [];
      for (const f of files) {
        if (have.has(f.id)) continue;
        have.add(f.id);
        const existing = byFile.get(f.id);
        added.push(
          existing
            ? { googleFileId: f.id, title: existing.title, scoreId: existing.id }
            : { googleFileId: f.id, title: stripPdfExtension(f.name) },
        );
      }

      if (added.length === 0) {
        toast.info("Esses arquivos já estão na lista.");
        return;
      }
      setDrafts((prev) => [...prev, ...added]);
    } catch (err) {
      if (err instanceof ReauthRequiredError) {
        toast.error("Sua conexão com o Google expirou.", {
          action: { label: "Reconectar", onClick: () => signInWithGoogle(currentPath()) },
        });
      } else {
        console.error(err);
        toast.error(
          err instanceof Error ? err.message : "Não foi possível abrir o Google Drive.",
        );
      }
    } finally {
      setPicking(false);
    }
  }

  function move(index: number, delta: -1 | 1) {
    setDrafts((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function remove(index: number) {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Dê um nome para a setlist.");
      return;
    }

    setSaving(true);
    try {
      // 1) garante a partitura (metadados) de cada PDF escolhido no Drive
      const byFile = await ensureScores(
        drafts
          .filter((d) => !d.scoreId)
          .map((d) => ({ id: d.googleFileId, name: d.title })),
      );
      const scoreIds = drafts.map((d) => d.scoreId ?? byFile.get(d.googleFileId)!.id);
      const desc = description.trim() || null;

      if (mode === "edit" && setlistId) {
        await updateSetlist(setlistId, { name, description: desc });
        await syncSetlistItems(setlistId, scoreIds);

        // setlist compartilhada: libera no Drive as músicas que acabaram de entrar
        if (source?.share_token) {
          shareSetlist(setlistId)
            .then(({ failed }) => {
              if (failed.length > 0) {
                toast.warning(
                  `${failed.length} música(s) nova(s) não puderam ser liberadas para o link compartilhado.`,
                );
              }
            })
            .catch((err) => {
              console.error(err);
              toast.error("Setlist salva, mas não foi possível liberar as músicas novas no link compartilhado.");
            });
        }

        // se estava offline, baixa as músicas novas em segundo plano
        if (offline.isOffline(setlistId)) {
          offline.makeOffline(setlistId).catch((err) => {
            console.error(err);
            toast.error("Setlist salva, mas não foi possível atualizar o cache offline.");
          });
        }
        toast.success("Setlist atualizada.");
        router.replace(`/setlists/${setlistId}`);
      } else {
        const created = await createSetlist(name, desc);
        try {
          await syncSetlistItems(created.id, scoreIds);
        } catch (err) {
          await deleteSetlist(created.id).catch(() => {}); // não deixa setlist pela metade
          throw err;
        }
        toast.success(mode === "duplicate" ? "Setlist duplicada." : "Setlist criada.");
        router.replace(`/setlists/${created.id}`);
      }
    } catch (err) {
      console.error(err);
      toast.error("Não foi possível salvar a setlist.");
      setSaving(false);
    }
  }

  const copy = COPY[mode];
  const rows = useMemo(
    () => drafts.map((d) => ({ draft: d, score: d.scoreId ? scoreById.get(d.scoreId) : undefined })),
    [drafts, scoreById],
  );

  if (loading) {
    return (
      <div className="flex justify-center py-20 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (missingSource) {
    return (
      <div className="py-20 text-center">
        <p className="mb-4 text-muted-foreground">Setlist não encontrada.</p>
        <Button asChild variant="outline">
          <Link href="/">Voltar às setlists</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      <Link
        href={backHref}
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Voltar
      </Link>

      <h1 className="mb-6 text-2xl font-bold tracking-tight">{copy.title}</h1>

      <form onSubmit={handleSave} className="grid gap-6">
        <section className="grid gap-4 rounded-xl border bg-card p-5 shadow-sm">
          <div className="grid gap-2">
            <Label htmlFor="sl-name">Nome da Setlist</Label>
            <Input
              id="sl-name"
              placeholder="Ex.: Show de sábado"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus={mode === "new"}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="sl-desc">
              Descrição <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Textarea
              id="sl-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </section>

        <section className="rounded-xl border bg-card p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-semibold">
              Músicas <span className="font-normal text-muted-foreground">({drafts.length})</span>
            </h2>
            <Button type="button" variant="outline" onClick={handleAddFromDrive} disabled={picking}>
              {picking ? <Loader2 className="animate-spin" /> : <CloudDownload />}
              Adicionar do Google Drive
            </Button>
          </div>

          {rows.length === 0 ? (
            <div className="flex flex-col items-center rounded-lg border border-dashed px-4 py-10 text-center">
              <Music className="mb-2 h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Nenhuma música ainda. Adicione PDFs do seu Google Drive.
              </p>
            </div>
          ) : (
            <ol className="grid gap-2">
              {rows.map(({ draft, score }, index) => (
                <li
                  key={draft.googleFileId}
                  className="flex items-center gap-1 rounded-lg border bg-background py-1.5 pl-3 pr-1.5"
                >
                  <span className="w-7 shrink-0 text-sm tabular-nums text-muted-foreground">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="min-w-0 flex-1 px-1">
                    <span className="block truncate text-sm font-medium">{draft.title}</span>
                    {(score?.composer || score?.musical_key) && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {[score.composer, score.musical_key && `Tom ${score.musical_key}`]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Subir ${draft.title}`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ChevronUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Descer ${draft.title}`}
                    disabled={index === rows.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ChevronDown />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive"
                    aria-label={`Remover ${draft.title}`}
                    onClick={() => remove(index)}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button asChild variant="outline" size="lg">
            <Link href={backHref}>Cancelar</Link>
          </Button>
          <Button type="submit" size="lg" disabled={saving || !name.trim()}>
            {saving && <Loader2 className="animate-spin" />}
            {copy.save}
          </Button>
        </div>
      </form>
    </div>
  );
}
