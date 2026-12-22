"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Loader2,
  Maximize,
  Minimize,
  SkipBack,
  SkipForward,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { SignOutButton } from "@/components/theme/sign-out-button";
import { toast } from "sonner";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import { usePlayerData, type PlayerSong } from "@/hooks/use-player-data";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { signInWithGoogle } from "@/lib/auth";
import { DriveFileError, fetchDrivePdf } from "@/lib/google/drive";
import { openPdfPicker } from "@/lib/google/picker";
import { ReauthRequiredError } from "@/lib/google/token-client";
import { getCachedPdf } from "@/lib/offline/db";
import { Document, Page } from "@/lib/pdf-setup";
import { cn } from "@/lib/utils";

export interface PlayerProps {
  scoreId: string;
  setlistId: string | null;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.25;
/** Fração da largura em cada borda que funciona como "virar página" (zonas invisíveis). */
const EDGE_ZONE = 0.28;
const PAGE_MARGIN = 8; // px ao redor da página quando "ajustada à tela"
const INVERT_KEY = "scoreflow:invert-colors";
/** Inverte o branco da folha sem alterar o PDF original. */
const INVERT_FILTER = "invert(0.92) hue-rotate(180deg)";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

type LoadError = { message: string; reauth: boolean; authorize?: boolean };

export function Player({ scoreId, setlistId }: PlayerProps) {
  const state = usePlayerData(scoreId, setlistId);

  if (state.status === "loading") {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background p-6">
        <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
          <h1 className="mb-2 text-lg font-semibold">Não foi possível abrir a partitura</h1>
          <p className="mb-5 text-sm text-muted-foreground">{state.message}</p>
          <Button asChild>
            <Link href={setlistId ? `/setlists/${setlistId}` : "/"}>Voltar</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Stage
      initialScoreId={scoreId}
      setlist={state.data.setlist}
      songs={state.data.songs}
    />
  );
}

function Stage({
  initialScoreId,
  setlist,
  songs,
}: {
  initialScoreId: string;
  setlist: { id: string; name: string } | null;
  songs: PlayerSong[];
}) {
  const router = useRouter();

  // ---------------------------------------------------------------- estado
  const [currentId, setCurrentId] = useState(initialScoreId);
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [error, setError] = useState<LoadError | null>(null);
  const [attempt, setAttempt] = useState(0);

  const [numPages, setNumPages] = useState(0);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [base, setBase] = useState<{ w: number; h: number } | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [uiVisible, setUiVisible] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsSupported, setFsSupported] = useState(false);
  const [invert, setInvert] = useState(() => {
    try {
      return localStorage.getItem(INVERT_KEY) === "1";
    } catch {
      return false;
    }
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const numPagesRef = useRef(0);
  const pageRef = useRef(1);
  const zoomRef = useRef(1);
  const anchorRef = useRef<{ cx: number; cy: number } | null>(null);
  numPagesRef.current = numPages;
  pageRef.current = page;
  zoomRef.current = zoom;

  // mantém a tela acesa (iPad/celular) enquanto o leitor está aberto
  useWakeLock(true);

  // ----------------------------------------------------------- fila/setlist
  const queueIndex = Math.max(
    songs.findIndex((s) => s.scoreId === currentId),
    0,
  );
  const current = songs[queueIndex];
  const prevSong = queueIndex > 0 ? songs[queueIndex - 1] : undefined;
  const nextSong = queueIndex < songs.length - 1 ? songs[queueIndex + 1] : undefined;
  const backHref = setlist ? `/setlists/${setlist.id}` : "/";

  const goToSong = useCallback(
    (song: PlayerSong | undefined) => {
      if (!song) return;
      setCurrentId(song.scoreId);
      // mantém a URL em dia (refresh/compartilhar) sem navegação de servidor:
      // trocar de música é instantâneo e funciona offline
      const qs = setlist ? `?setlistId=${setlist.id}` : "";
      window.history.replaceState(null, "", `/play/${song.scoreId}${qs}`);
    },
    [setlist],
  );

  // ----------------------------------------- download do PDF (IndexedDB > Drive)
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | null = null;
    setFileUrl(null);
    setError(null);
    setNumPages(0);
    setBase(null);
    setPage(1);
    setZoom(1);

    (async () => {
      const cached = await getCachedPdf(current.googleFileId);
      if (cached) return cached;
      if (!navigator.onLine) {
        throw new DriveFileError(
          0,
          "Sem conexão e esta música não foi salva para uso offline.",
        );
      }
      return fetchDrivePdf(current.googleFileId, controller.signal);
    })()
      .then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setFileUrl(objectUrl);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        if (err instanceof ReauthRequiredError) {
          setError({ message: err.message, reauth: true });
        } else if (err instanceof DriveFileError) {
          setError({
            message: err.message,
            reauth: err.status === 403,
            // 404/403: com drive.file o app talvez ainda não tenha acesso ao arquivo
            // (ex.: setlist compartilhada por um amigo) — o Picker concede esse acesso
            authorize: err.status === 403 || err.status === 404,
          });
        } else {
          console.error(err);
          setError({
            message: "Não foi possível baixar a partitura. Verifique sua conexão.",
            reauth: false,
          });
        }
      });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [current.googleFileId, attempt]);

  // --------------------------------------------- layout: tamanho do container
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // trava o scroll do body / overscroll enquanto o leitor está aberto
  useEffect(() => {
    const html = document.documentElement;
    const prevOverscroll = html.style.overscrollBehavior;
    const prevOverflow = document.body.style.overflow;
    html.style.overscrollBehavior = "none";
    document.body.style.overflow = "hidden";
    return () => {
      html.style.overscrollBehavior = prevOverscroll;
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const scale = useMemo(() => {
    if (!base || !size || size.w === 0 || size.h === 0) return 1;
    const fit = Math.min(
      (size.w - PAGE_MARGIN * 2) / base.w,
      (size.h - PAGE_MARGIN * 2) / base.h,
    );
    return Math.round(fit * zoom * 1000) / 1000;
  }, [base, size, zoom]);

  const dpr = useMemo(
    () => Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, 3),
    [],
  );

  // ------------------------------------------------------------- navegação
  /** Próxima página; na última página, pula para a 1ª página da próxima música. */
  const advance = useCallback(() => {
    if (numPagesRef.current === 0) return;
    if (pageRef.current < numPagesRef.current) setPage((p) => p + 1);
    else goToSong(nextSong);
  }, [goToSong, nextSong]);

  const retreat = useCallback(() => setPage((p) => Math.max(p - 1, 1)), []);

  // ao trocar de página volta ao topo (centralizado horizontalmente se houver zoom)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.scrollTo({ left: (el.scrollWidth - el.clientWidth) / 2, top: 0 });
  }, [page, currentId]);

  // --------------------------------------------------------------- zoom
  const applyZoom = useCallback((next: number) => {
    const el = containerRef.current;
    if (el && el.scrollWidth > 0 && el.scrollHeight > 0) {
      anchorRef.current = {
        cx: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
        cy: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight,
      };
    }
    setZoom(clamp(Math.round(next * 100) / 100, MIN_ZOOM, MAX_ZOOM));
  }, []);

  // mantém o ponto central da visão estável após mudar o zoom
  useLayoutEffect(() => {
    const el = containerRef.current;
    const anchor = anchorRef.current;
    if (!el || !anchor) return;
    el.scrollLeft = anchor.cx * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = anchor.cy * el.scrollHeight - el.clientHeight / 2;
    anchorRef.current = null;
  }, [zoom]);

  const zoomIn = useCallback(() => applyZoom(zoomRef.current * ZOOM_STEP), [applyZoom]);
  const zoomOut = useCallback(() => applyZoom(zoomRef.current / ZOOM_STEP), [applyZoom]);
  const zoomReset = useCallback(() => applyZoom(1), [applyZoom]);

  // ctrl + roda do mouse / pinch do trackpad
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      applyZoom(zoomRef.current * Math.exp(-e.deltaY * 0.01));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

  // ------------------------------------------------- inverter cores / tela cheia
  const toggleInvert = useCallback(() => {
    setInvert((v) => {
      const next = !v;
      try {
        localStorage.setItem(INVERT_KEY, next ? "1" : "0");
      } catch {
        /* modo privado: ignora */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    setFsSupported(!!document.fullscreenEnabled);
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      /* não suportado / bloqueado */
    }
  }, []);

  // ------------------------------------------------------------- teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;

      switch (e.key) {
        case "ArrowRight":
        case "PageDown":
          e.preventDefault();
          advance();
          break;
        case "ArrowDown":
          if (zoomRef.current > 1.02) return; // deixa rolar a folha ampliada
          e.preventDefault();
          advance();
          break;
        case " ":
          e.preventDefault();
          if (e.shiftKey) retreat();
          else advance();
          break;
        case "ArrowLeft":
        case "PageUp":
          e.preventDefault();
          retreat();
          break;
        case "ArrowUp":
          if (zoomRef.current > 1.02) return;
          e.preventDefault();
          retreat();
          break;
        case "Home":
          e.preventDefault();
          setPage(1);
          break;
        case "End":
          e.preventDefault();
          setPage(Math.max(numPagesRef.current, 1));
          break;
        case "+":
        case "=":
          e.preventDefault();
          zoomIn();
          break;
        case "-":
          e.preventDefault();
          zoomOut();
          break;
        case "0":
          e.preventDefault();
          zoomReset();
          break;
        case "]":
        case "n":
          goToSong(nextSong);
          break;
        case "[":
        case "p":
          goToSong(prevSong);
          break;
        case "i":
          toggleInvert();
          break;
        case "f":
          toggleFullscreen();
          break;
        case "h":
          setUiVisible((v) => !v);
          break;
        case "Escape":
          // em tela cheia o browser consome o Esc; fora dela, fecha o leitor
          if (!document.fullscreenElement) router.push(backHref);
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    advance, retreat, zoomIn, zoomOut, zoomReset, goToSong, nextSong, prevSong,
    toggleInvert, toggleFullscreen, router, backHref,
  ]);

  // ----------------------------------------- toque / mouse / pinch / swipe
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef({ x: 0, y: 0, t: 0, multi: false });
  const pinch = useRef<{ dist: number; zoom: number; factor: number } | null>(null);

  const pointerDistance = () => {
    const [a, b] = Array.from(pointers.current.values());
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const endPinch = (commit: boolean) => {
    const p = pinch.current;
    if (!p) return;
    pinch.current = null;
    if (wrapperRef.current) wrapperRef.current.style.transform = "";
    if (commit && Math.abs(p.factor - 1) > 0.02) applyZoom(p.zoom * p.factor);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      gesture.current = { x: e.clientX, y: e.clientY, t: Date.now(), multi: false };
    } else if (pointers.current.size === 2) {
      gesture.current.multi = true;
      pinch.current = { dist: pointerDistance() || 1, zoom: zoomRef.current, factor: 1 };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const p = pinch.current;
    if (p && pointers.current.size >= 2) {
      // durante o pinch só aplicamos transform CSS (barato); o re-render real é no fim
      const factor = clamp(pointerDistance() / p.dist, MIN_ZOOM / p.zoom, MAX_ZOOM / p.zoom);
      p.factor = factor;
      if (wrapperRef.current) wrapperRef.current.style.transform = `scale(${factor})`;
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;

    if (pinch.current && pointers.current.size < 2) endPinch(true);

    if (pointers.current.size === 0) {
      const g = gesture.current;
      const wasMulti = g.multi;
      g.multi = false;
      if (wasMulti) return;

      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      const dt = Date.now() - g.t;

      // swipe horizontal (apenas sem zoom, para não competir com o pan)
      if (
        zoomRef.current <= 1.02 &&
        Math.abs(dx) > 60 &&
        Math.abs(dx) > Math.abs(dy) * 1.5 &&
        dt < 900
      ) {
        if (dx < 0) advance();
        else retreat();
        return;
      }

      // toque: bordas (invisíveis) viram página, centro alterna topbar/rodapé
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && dt < 700) {
        const rect = e.currentTarget.getBoundingClientRect();
        const rel = (e.clientX - rect.left) / rect.width;
        if (rel < EDGE_ZONE) retreat();
        else if (rel > 1 - EDGE_ZONE) advance();
        else setUiVisible((v) => !v);
      }
    }
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    endPinch(false);
    if (pointers.current.size === 0) gesture.current.multi = false;
  };

  // ------------------------------------------------------------ callbacks pdf
  const onDocumentLoad = useCallback(async (pdf: PDFDocumentProxy) => {
    setNumPages(pdf.numPages);
    setPage(1);
    try {
      const first = await pdf.getPage(1);
      const vp = first.getViewport({ scale: 1 });
      setBase({ w: vp.width, h: vp.height });
    } catch (err) {
      console.error(err);
    }
  }, []);

  const onDocumentError = useCallback((err: Error) => {
    console.error(err);
    setError({ message: "Não foi possível abrir este PDF.", reauth: false });
  }, []);

  const isLastPage = numPages > 0 && page >= numPages;
  const progressPct = numPages > 0 ? Math.round((page / numPages) * 100) : 0;
  const authorizeCurrent = useCallback(async () => {
    try {
      const picked = await openPdfPicker({
        fileIds: [current.googleFileId],
        title: "Autorizar esta partitura",
      });
      if (picked.some((f) => f.id === current.googleFileId)) setAttempt((a) => a + 1);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "Não foi possível abrir o Google Drive.");
    }
  }, [current.googleFileId]);

  const reauthTarget = `/play/${current.scoreId}${setlist ? `?setlistId=${setlist.id}` : ""}`;

  // ------------------------------------------------------------------- UI
  return (
    <div className="fixed inset-0 select-none overflow-hidden bg-background text-foreground [-webkit-touch-callout:none]">
      {/* Área de leitura (zonas de toque invisíveis: esquerda = anterior, direita = próxima) */}
      <div
        ref={containerRef}
        className={cn(
          "absolute inset-0 flex overflow-auto overscroll-contain",
          invert ? "bg-zinc-950" : "bg-slate-200 dark:bg-zinc-900",
        )}
        style={{ touchAction: zoom > 1.02 ? "pan-x pan-y" : "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
      >
        {fileUrl && !error && (
          <div
            ref={wrapperRef}
            className="m-auto shrink-0 origin-center bg-white shadow-2xl"
            style={{ filter: invert ? INVERT_FILTER : undefined }}
          >
            <Document
              file={fileUrl}
              loading={null}
              error={null}
              noData={null}
              onLoadSuccess={onDocumentLoad}
              onLoadError={onDocumentError}
              onSourceError={onDocumentError}
            >
              {base && (
                <Page
                  pageNumber={page}
                  scale={scale}
                  devicePixelRatio={dpr}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                  loading={<div style={{ width: base.w * scale, height: base.h * scale }} />}
                  onLoadSuccess={(p) => {
                    const vp = p.getViewport({ scale: 1 });
                    setBase((prev) =>
                      prev && Math.abs(prev.w - vp.width) < 1 && Math.abs(prev.h - vp.height) < 1
                        ? prev
                        : { w: vp.width, h: vp.height },
                    );
                  }}
                />
              )}
            </Document>
          </div>
        )}
      </div>

      {/* Carregando */}
      {!error && (!fileUrl || !base) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-muted-foreground">
          <Loader2 className="h-8 w-8 animate-spin" />
          <p className="max-w-[80vw] truncate text-sm">Carregando “{current.title}”…</p>
        </div>
      )}

      {/* Erro */}
      {error && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-xl">
            <h2 className="mb-2 text-lg font-semibold">Não foi possível abrir a partitura</h2>
            <p className="mb-5 text-sm text-muted-foreground">{error.message}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button variant="secondary" onClick={() => setAttempt((a) => a + 1)}>
                Tentar novamente
              </Button>
              {error.authorize && (
                <Button onClick={authorizeCurrent}>Autorizar acesso ao arquivo</Button>
              )}
              {error.reauth && (
                <Button
                  variant={error.authorize ? "secondary" : "default"}
                  onClick={() => signInWithGoogle(reauthTarget)}
                >
                  Reconectar Google
                </Button>
              )}
              <Button asChild variant="ghost">
                <Link href={backHref}>Voltar</Link>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Topbar compacta (oculta com toque no centro) */}
      <header
        className={cn(
          "absolute inset-x-0 top-0 z-20 border-b bg-card/95 pt-[env(safe-area-inset-top)] shadow-sm backdrop-blur transition-transform duration-200",
          uiVisible ? "translate-y-0" : "pointer-events-none -translate-y-full",
        )}
      >
        <div className="flex h-12 items-center gap-1 pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))]">
          <Button asChild variant="ghost" size="icon" className="shrink-0">
            <Link href={backHref} aria-label="Voltar">
              <ArrowLeft />
            </Link>
          </Button>

          <div className="min-w-0 flex-1 px-1">
            <h1 className="truncate text-sm font-semibold leading-tight">{current.title}</h1>
            {setlist && (
              <p className="truncate text-xs leading-tight text-muted-foreground">
                Música {queueIndex + 1} de {songs.length}
              </p>
            )}
          </div>

          <Button
            variant="ghost"
            aria-pressed={invert}
            aria-label="Inverter cores da folha"
            title="Inverter cores da folha (I)"
            onClick={toggleInvert}
            className={cn(
              "shrink-0 gap-2 px-2.5 md:px-3",
              invert && "bg-primary/15 text-primary hover:bg-primary/20 hover:text-primary",
            )}
          >
            <Contrast />
            <span className="hidden md:inline">Inverter Cores</span>
          </Button>

          <div className="hidden items-center lg:flex">
            <Button variant="ghost" size="icon" aria-label="Diminuir zoom" onClick={zoomOut} disabled={zoom <= MIN_ZOOM}>
              <ZoomOut />
            </Button>
            <button
              onClick={zoomReset}
              className="h-10 min-w-[3.25rem] rounded-md px-1 text-sm tabular-nums text-muted-foreground hover:bg-accent"
              aria-label="Restaurar zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <Button variant="ghost" size="icon" aria-label="Aumentar zoom" onClick={zoomIn} disabled={zoom >= MAX_ZOOM}>
              <ZoomIn />
            </Button>
          </div>

          {fsSupported && (
            <Button
              variant="ghost"
              size="icon"
              className="hidden shrink-0 sm:inline-flex"
              aria-label={isFullscreen ? "Sair da tela cheia" : "Tela cheia"}
              title={isFullscreen ? "Sair da tela cheia (F)" : "Tela cheia (F)"}
              onClick={toggleFullscreen}
            >
              {isFullscreen ? <Minimize /> : <Maximize />}
            </Button>
          )}

          <ThemeToggle />
          <SignOutButton />
        </div>
      </header>

      {/* Rodapé: progresso da música + páginas + troca de música */}
      <footer
        className={cn(
          "absolute inset-x-0 bottom-0 z-20 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] shadow-sm backdrop-blur transition-transform duration-200",
          uiVisible ? "translate-y-0" : "pointer-events-none translate-y-full",
        )}
      >
        <div
          className="h-1 w-full bg-muted"
          role="progressbar"
          aria-label="Progresso da música"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPct}
        >
          <div
            className="h-full bg-primary transition-[width] duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="flex h-14 items-center justify-between gap-2 px-2">
          <div className="flex min-w-0 flex-1 justify-start">
            {setlist && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Música anterior"
                title="Música anterior ( [ )"
                disabled={!prevSong}
                onClick={() => goToSong(prevSong)}
              >
                <SkipBack />
              </Button>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Página anterior" disabled={page <= 1} onClick={retreat}>
              <ChevronLeft />
            </Button>
            <span
              className="min-w-[6.5rem] text-center text-sm tabular-nums text-muted-foreground"
              aria-live="polite"
            >
              {numPages > 0 ? `Página ${page} de ${numPages}` : "—"}
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Próxima página"
              disabled={numPages === 0 || (isLastPage && !nextSong)}
              onClick={advance}
            >
              <ChevronRight />
            </Button>
          </div>

          <div className="flex min-w-0 flex-1 justify-end">
            {setlist && (
              <Button
                variant={isLastPage && nextSong ? "default" : "ghost"}
                className="max-w-full gap-2 px-2.5 md:px-3"
                aria-label={nextSong ? `Próxima música: ${nextSong.title}` : "Próxima música"}
                title="Próxima música ( ] )"
                disabled={!nextSong}
                onClick={() => goToSong(nextSong)}
              >
                {nextSong && (
                  <span className="hidden min-w-0 truncate md:inline">
                    Próxima: {nextSong.title}
                  </span>
                )}
                <SkipForward />
              </Button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
