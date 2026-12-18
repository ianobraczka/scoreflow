"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLibrary } from "@/hooks/use-library";
import { parseTags } from "@/lib/utils";
import type { Score } from "@/types";

const COMMON_KEYS = [
  "C", "Cm", "C#", "C#m", "Db", "D", "Dm", "Eb", "Ebm", "E", "Em", "F", "Fm",
  "F#", "F#m", "G", "Gm", "Ab", "A", "Am", "Bb", "Bbm", "B", "Bm",
];

export function EditScoreDialog({
  score,
  onOpenChange,
}: {
  score: Score | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { updateScore } = useLibrary();
  const [title, setTitle] = useState("");
  const [composer, setComposer] = useState("");
  const [key, setKey] = useState("");
  const [bpm, setBpm] = useState("");
  const [tags, setTags] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!score) return;
    setTitle(score.title);
    setComposer(score.composer ?? "");
    setKey(score.musical_key ?? "");
    setBpm(score.bpm?.toString() ?? "");
    setTags(score.tags.join(", "));
  }, [score]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!score) return;
    if (!title.trim()) {
      toast.error("O título não pode ficar vazio.");
      return;
    }
    const bpmNumber = bpm.trim() ? Number.parseInt(bpm, 10) : null;
    if (bpmNumber !== null && (!Number.isFinite(bpmNumber) || bpmNumber < 1 || bpmNumber > 400)) {
      toast.error("BPM deve estar entre 1 e 400.");
      return;
    }

    setSaving(true);
    try {
      await updateScore(score.id, {
        title: title.trim(),
        composer: composer.trim() || null,
        musical_key: key.trim() || null,
        bpm: bpmNumber,
        tags: parseTags(tags),
      });
      toast.success("Partitura atualizada.");
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      toast.error("Não foi possível salvar as alterações.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!score} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar partitura</DialogTitle>
          <DialogDescription>
            Essas informações ficam só no ScoreFlow — o PDF no Drive não é alterado.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="title">Título</Label>
            <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="composer">Compositor</Label>
            <Input id="composer" value={composer} onChange={(e) => setComposer(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="key">Tom</Label>
              <Input
                id="key"
                list="musical-keys"
                placeholder="Cm, G…"
                value={key}
                onChange={(e) => setKey(e.target.value)}
              />
              <datalist id="musical-keys">
                {COMMON_KEYS.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="bpm">BPM</Label>
              <Input
                id="bpm"
                type="number"
                inputMode="numeric"
                min={1}
                max={400}
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="tags">Tags</Label>
            <Input
              id="tags"
              placeholder="jazz, balada, ensaio (separe por vírgula)"
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />}
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
