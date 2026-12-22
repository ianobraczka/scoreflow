"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ListMusic, Loader2, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { useLibrary } from "@/hooks/use-library";
import { useOffline } from "@/hooks/use-offline";
import { signInWithGoogle } from "@/lib/auth";
import { ReauthRequiredError } from "@/lib/google/token-client";
import { normalize } from "@/lib/utils";
import type { Setlist } from "@/types";
import { SetlistCard } from "./setlist-card";

export function HomeView() {
  const router = useRouter();
  const { setlists, items, loading, error, refresh, deleteSetlist } = useLibrary();
  const offline = useOffline();
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState<Setlist | null>(null);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    items.forEach((i) => map.set(i.setlist_id, (map.get(i.setlist_id) ?? 0) + 1));
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return setlists;
    return setlists.filter((s) =>
      q.split(/\s+/).every((t) => normalize(`${s.name} ${s.description ?? ""}`).includes(t)),
    );
  }, [setlists, query]);

  async function handleToggleOffline(setlist: Setlist) {
    try {
      if (offline.isOffline(setlist.id)) {
        await offline.removeOffline(setlist.id);
        toast.success(`"${setlist.name}" removida do offline.`);
      } else {
        await offline.makeOffline(setlist.id);
        toast.success(`"${setlist.name}" disponível offline.`);
      }
    } catch (err) {
      if (err instanceof ReauthRequiredError) {
        toast.error("Sua conexão com o Google expirou.", {
          action: { label: "Reconectar", onClick: () => signInWithGoogle("/") },
        });
      } else {
        console.error(err);
        toast.error(
          err instanceof Error ? err.message : "Não foi possível salvar para uso offline.",
        );
      }
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight">Minhas Setlists</h1>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Buscar setlists…"
              aria-label="Buscar setlists"
              className="h-10 bg-card pl-9 pr-9"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Limpar busca"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button asChild>
            <Link href="/setlists/new">
              <Plus /> Nova Setlist
            </Link>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <p className="mb-1 font-medium text-destructive">Erro ao carregar suas setlists</p>
          <p className="mb-4 text-sm text-muted-foreground">{error}</p>
          <Button variant="outline" onClick={() => refresh()}>
            Tentar novamente
          </Button>
        </div>
      ) : setlists.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed px-6 py-16 text-center">
          <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <ListMusic className="h-8 w-8" />
          </span>
          <h2 className="text-lg font-semibold">Nenhuma setlist ainda</h2>
          <p className="mb-6 mt-1 max-w-sm text-sm text-muted-foreground">
            Crie uma setlist e adicione PDFs do seu Google Drive na ordem em que serão tocados.
          </p>
          <Button asChild size="lg">
            <Link href="/setlists/new">
              <Plus /> Nova Setlist
            </Link>
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-16 text-center text-muted-foreground">
          Nenhuma setlist encontrada para “{query}”.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((sl) => (
            <SetlistCard
              key={sl.id}
              setlist={sl}
              songCount={counts.get(sl.id) ?? 0}
              isOffline={offline.isOffline(sl.id)}
              progress={offline.progress[sl.id]}
              onToggleOffline={handleToggleOffline}
              onDuplicate={(s) => router.push(`/setlists/new?from=${s.id}`)}
              onDelete={setDeleting}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Excluir setlist?"
        description={`"${deleting?.name}" será excluída. As partituras continuam no seu Google Drive.`}
        confirmLabel="Excluir"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deleteSetlist(deleting.id);
            await offline.removeOffline(deleting.id);
            toast.success("Setlist excluída.");
          } catch (err) {
            console.error(err);
            toast.error("Não foi possível excluir a setlist.");
          }
        }}
      />
    </div>
  );
}
