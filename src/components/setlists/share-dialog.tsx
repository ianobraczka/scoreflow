"use client";

import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertTriangle,
  Check,
  Copy,
  Link2Off,
  Loader2,
  Share2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLibrary, type ShareFailure } from "@/hooks/use-library";
import { signInWithGoogle } from "@/lib/auth";
import { ReauthRequiredError } from "@/lib/google/token-client";
import type { Setlist } from "@/types";

export function ShareDialog({
  setlist,
  open,
  onOpenChange,
}: {
  setlist: Setlist;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { shareSetlist, unshareSetlist } = useLibrary();
  const [busy, setBusy] = useState<"share" | "unshare" | null>(null);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState<ShareFailure[]>([]);
  const [confirmingStop, setConfirmingStop] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const token = setlist.share_token;
  const url = token && typeof window !== "undefined" ? `${window.location.origin}/s/${token}` : "";
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  function handleError(err: unknown) {
    if (err instanceof ReauthRequiredError) {
      toast.error("Sua conexão com o Google expirou.", {
        action: {
          label: "Reconectar",
          onClick: () => signInWithGoogle(window.location.pathname),
        },
      });
      return;
    }
    console.error(err);
    toast.error(err instanceof Error ? err.message : "Algo deu errado. Tente de novo.");
  }

  async function enable() {
    setBusy("share");
    try {
      const { failed: notShared } = await shareSetlist(setlist.id);
      setFailed(notShared);
      toast.success("Link de compartilhamento ativado.");
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  }

  async function disable() {
    setBusy("unshare");
    try {
      const { failed: leftOpen } = await unshareSetlist(setlist.id);
      setFailed([]);
      setConfirmingStop(false);
      if (leftOpen > 0) {
        toast.warning(
          `Link desativado, mas ${leftOpen} PDF(s) continuam com acesso por link no Drive. Remova manualmente em "Compartilhar" no Google Drive.`,
        );
      } else {
        toast.success("Compartilhamento desativado.");
      }
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      inputRef.current?.select();
      document.execCommand("copy");
    }
    setCopied(true);
    toast.success("Link copiado.");
    setTimeout(() => setCopied(false), 2000);
  }

  async function nativeShare() {
    try {
      await navigator.share({
        title: setlist.name,
        text: `Setlist “${setlist.name}” no ScoreFlow`,
        url,
      });
    } catch {
      /* usuário cancelou */
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setConfirmingStop(false);
          setAcknowledged(false);
        }
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compartilhar “{setlist.name}”</DialogTitle>
          <DialogDescription>
            {token
              ? "Quem tiver o link ou o QR code pode ver a setlist e salvar uma cópia no próprio ScoreFlow."
              : "Gere um link (ou QR code) para um amigo salvar uma cópia desta setlist."}
          </DialogDescription>
        </DialogHeader>

        {!token ? (
          <div className="grid gap-4">
            <div className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="grid gap-2">
                <p className="font-medium">Os PDFs desta setlist ficarão públicos para quem tiver o link</p>
                <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                  <li>
                    No seu Google Drive, cada PDF passa a ter acesso{" "}
                    <strong className="text-foreground">“qualquer pessoa com o link”</strong>.
                    Qualquer pessoa que receber o link (não só o seu amigo) pode ver e baixar os
                    arquivos, mesmo sem conta no ScoreFlow.
                  </li>
                  <li>O link pode ser repassado adiante, e você não tem como saber quem abriu.</li>
                  <li>
                    Só compartilhe partituras que você tem direito de distribuir. Evite material
                    com direitos autorais ou arquivos pessoais.
                  </li>
                  <li>
                    Ao parar de compartilhar, o ScoreFlow remove a permissão que criou. Arquivos que
                    já eram públicos antes continuam como estavam, e cópias que alguém já baixou
                    não podem ser apagadas.
                  </li>
                </ul>
              </div>
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              Entendi que os PDFs ficarão acessíveis para qualquer pessoa com o link.
            </label>
            <Button onClick={enable} disabled={busy !== null || !acknowledged}>
              {busy === "share" ? <Loader2 className="animate-spin" /> : <Share2 />}
              Ativar compartilhamento
            </Button>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="mx-auto rounded-xl border bg-white p-3 shadow-sm">
              {/* fundo branco fixo: QR code precisa de contraste também no tema escuro */}
              <QRCodeSVG value={url} size={176} level="M" bgColor="#ffffff" fgColor="#000000" />
            </div>

            <div className="flex gap-2">
              <Input
                ref={inputRef}
                readOnly
                value={url}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Link de compartilhamento"
              />
              <Button variant="outline" size="icon" onClick={copy} aria-label="Copiar link">
                {copied ? <Check /> : <Copy />}
              </Button>
            </div>

            {canNativeShare && (
              <Button variant="secondary" onClick={nativeShare}>
                <Share2 /> Enviar para…
              </Button>
            )}

            {failed.length > 0 && (
              <div className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="font-medium">
                    {failed.length} {failed.length === 1 ? "música não pôde" : "músicas não puderam"}{" "}
                    ser liberada{failed.length === 1 ? "" : "s"} no Drive
                  </p>
                  <p className="text-muted-foreground">
                    {failed.map((f) => f.title).join(", ")}. Seu amigo verá a setlist, mas não
                    conseguirá abrir {failed.length === 1 ? "essa" : "essas"}. Isso acontece quando
                    você não é o dono do arquivo ou quando o Workspace bloqueia links públicos.
                  </p>
                </div>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Enquanto o link estiver ativo, os PDFs desta setlist podem ser abertos e baixados por
              qualquer pessoa que tiver o link. Músicas adicionadas depois também ficam públicas
              quando você salvar a edição da setlist.
            </p>

            {confirmingStop ? (
              <div className="grid gap-2 rounded-lg border border-destructive/40 p-3">
                <p className="text-sm">
                  O link e o QR code deixam de funcionar e o ScoreFlow remove o acesso público aos
                  PDFs no seu Drive. Setlists já salvas por amigos continuam existindo, mas eles
                  perdem o acesso aos PDFs. Quem já baixou um arquivo mantém essa cópia.
                </p>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setConfirmingStop(false)}
                    disabled={busy !== null}
                  >
                    Cancelar
                  </Button>
                  <Button variant="destructive" onClick={disable} disabled={busy !== null}>
                    {busy === "unshare" && <Loader2 className="animate-spin" />}
                    Parar de compartilhar
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmingStop(true)}
              >
                <Link2Off /> Parar de compartilhar
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
