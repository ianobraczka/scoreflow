"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Expand,
  Loader2,
  Minimize,
  Minus,
  MoonStar,
  MoveHorizontal,
  Plus,
  RectangleVertical,
  RefreshCw,
  SkipBack,
  SkipForward,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { fetchDrivePdf, prefetchDrivePdf, driveFileUrl } from "@/lib/google/drive"
import { GoogleReauthError } from "@/lib/google/access-token"
import { signInWithGoogle } from "@/lib/google/sign-in"
import { errorMessage } from "@/lib/errors"
import { cn } from "@/lib/utils"
import type { Score } from "@/lib/types"
import type { FitMode } from "@/components/viewer/pdf-stage"
import { useFullscreen, useWakeLock } from "@/components/viewer/use-stage-device"

const PdfStage = dynamic(() => import("@/components/viewer/pdf-stage"), { ssr: false })

export type QueueEntry = Pick<Score, "id" | "title" | "composer" | "google_file_id">

type ScoreViewerProps = {
  score: Score
  setlist: { id: string; name: string; queue: QueueEntry[] } | null
}

const MIN_ZOOM = 1
const MAX_ZOOM = 4
const ZOOM_STEP = 0.25
const CHROME_AUTO_HIDE_MS = 2500
const EDGE_ZONE = 0.3
const SWIPE_MIN_PX = 60
const SCROLL_STEP = 0.85
const PREFS_KEY = "scoreflow:viewer-prefs"

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100))

type LoadState =
  | { status: "loading" }
  | { status: "ready"; url: string }
  | { status: "error"; message: string; reauth: boolean }

function readPrefs(): { fitMode: FitMode; nightMode: boolean } {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        fitMode: parsed.fitMode === "width" ? "width" : "page",
        nightMode: Boolean(parsed.nightMode),
      }
    }
  } catch {}
  return { fitMode: "page", nightMode: false }
}

function ToolbarButton({
  label,
  onClick,
  children,
  active,
  className,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
  active?: boolean
  className?: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            aria-label={label}
            aria-pressed={active}
            onClick={onClick}
            className={cn(
              "size-11 text-white hover:bg-white/15 hover:text-white",
              active && "bg-white/20",
              className
            )}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

export function ScoreViewer({ score, setlist }: ScoreViewerProps) {
  const router = useRouter()
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const [load, setLoad] = useState<LoadState>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)
  const [numPages, setNumPages] = useState(0)
  const [page, setPage] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [pinchScale, setPinchScale] = useState(1)
  const [fitMode, setFitMode] = useState<FitMode>(() => readPrefs().fitMode)
  const [nightMode, setNightMode] = useState(() => readPrefs().nightMode)
  const [chromeVisible, setChromeVisible] = useState(true)
  const [armedSong, setArmedSong] = useState<"next" | "prev" | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  const fullscreen = useFullscreen(rootRef)
  useWakeLock()

  const queueIndex = setlist ? setlist.queue.findIndex((e) => e.id === score.id) : -1
  const prevSong = setlist && queueIndex > 0 ? setlist.queue[queueIndex - 1] : null
  const nextSong = setlist && queueIndex >= 0 ? (setlist.queue[queueIndex + 1] ?? null) : null
  const exitHref = setlist ? `/setlists/${setlist.id}` : "/library"
  const songHref = useCallback(
    (entry: QueueEntry) => `/play/${entry.id}${setlist ? `?setlist=${setlist.id}` : ""}`,
    [setlist]
  )

  useEffect(() => {
    try {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify({ fitMode, nightMode }))
    } catch {}
  }, [fitMode, nightMode])

  // ---- Barra superior com auto-ocultar ---------------------------------------
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showChrome = useCallback((autoHide = true) => {
    setChromeVisible(true)
    if (hideTimer.current) clearTimeout(hideTimer.current)
    if (autoHide) hideTimer.current = setTimeout(() => setChromeVisible(false), CHROME_AUTO_HIDE_MS)
  }, [])

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current)
    },
    []
  )

  const toggleChrome = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current)
    setChromeVisible((v) => !v)
  }, [])

  // ---- Download do PDF direto do Google Drive -------------------------------
  useEffect(() => {
    let cancelled = false
    let objectUrl: string | null = null

    fetchDrivePdf(score.google_file_id)
      .then((buffer) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(new Blob([buffer], { type: "application/pdf" }))
        setLoad({ status: "ready", url: objectUrl })
        showChrome()
      })
      .catch((error) => {
        if (cancelled) return
        setLoad({
          status: "error",
          message: errorMessage(error, "Não foi possível abrir a partitura."),
          reauth: error instanceof GoogleReauthError,
        })
      })

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [score.google_file_id, attempt, showChrome])

  // Pré-carrega a próxima música do setlist assim que a atual estiver pronta.
  useEffect(() => {
    if (load.status !== "ready" || !nextSong) return
    prefetchDrivePdf(nextSong.google_file_id)
    router.prefetch(songHref(nextSong))
  }, [load.status, nextSong, router, songHref])

  // ---- Medição da área útil -----------------------------------------------
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width: Math.floor(width), height: Math.floor(height) })
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // ---- Navegação ----------------------------------------------------------
  const goToPage = useCallback(
    (target: number) => {
      if (numPages === 0) return
      const next = Math.min(numPages, Math.max(1, target))
      setArmedSong(null)
      setPage(next)
    },
    [numPages]
  )

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, left: 0 })
  }, [page])

  const goToSong = useCallback(
    (entry: QueueEntry | null) => {
      if (entry) router.replace(songHref(entry))
    },
    [router, songHref]
  )

  /**
   * Avança/volta respeitando a rolagem: se a página estiver ampliada e ainda
   * houver conteúdo abaixo/acima, rola primeiro (ideal para pedais Bluetooth).
   * No fim da partitura, o primeiro toque "arma" a troca de música e o segundo
   * troca, evitando pular de música por acidente no palco.
   */
  const advance = useCallback(
    (direction: 1 | -1, { allowScroll = true } = {}) => {
      const el = scrollRef.current
      if (allowScroll && el) {
        const maxScroll = el.scrollHeight - el.clientHeight
        if (direction === 1 && el.scrollTop < maxScroll - 4) {
          el.scrollBy({ top: el.clientHeight * SCROLL_STEP, behavior: "smooth" })
          return
        }
        if (direction === -1 && el.scrollTop > 4) {
          el.scrollBy({ top: -el.clientHeight * SCROLL_STEP, behavior: "smooth" })
          return
        }
      }

      if (direction === 1) {
        if (page < numPages) return goToPage(page + 1)
        if (nextSong) {
          if (armedSong === "next") goToSong(nextSong)
          else setArmedSong("next")
        }
      } else {
        if (page > 1) return goToPage(page - 1)
        if (prevSong) {
          if (armedSong === "prev") goToSong(prevSong)
          else setArmedSong("prev")
        }
      }
    },
    [page, numPages, nextSong, prevSong, armedSong, goToPage, goToSong]
  )

  const changeZoom = useCallback((next: number) => setZoom(clampZoom(next)), [])

  // ---- Teclado (inclui pedais de virar página) ------------------------------
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.metaKey || event.altKey) return
      const onControl = event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement
      if (onControl && (event.key === "Enter" || event.key === " ")) return

      if (event.ctrlKey) {
        if (event.key === "=" || event.key === "+") {
          event.preventDefault()
          changeZoom(zoom + ZOOM_STEP)
        } else if (event.key === "-") {
          event.preventDefault()
          changeZoom(zoom - ZOOM_STEP)
        } else if (event.key === "0") {
          event.preventDefault()
          changeZoom(1)
        }
        return
      }

      switch (event.key) {
        case "ArrowRight":
          event.preventDefault()
          advance(1, { allowScroll: false })
          break
        case "ArrowLeft":
          event.preventDefault()
          advance(-1, { allowScroll: false })
          break
        case "ArrowDown":
        case "PageDown":
        case " ":
        case "Enter":
          event.preventDefault()
          advance(event.shiftKey ? -1 : 1)
          break
        case "ArrowUp":
        case "PageUp":
          event.preventDefault()
          advance(-1)
          break
        case "Home":
          goToPage(1)
          break
        case "End":
          goToPage(numPages)
          break
        case "+":
        case "=":
          changeZoom(zoom + ZOOM_STEP)
          break
        case "-":
          changeZoom(zoom - ZOOM_STEP)
          break
        case "0":
          changeZoom(1)
          break
        case "f":
        case "F":
          void fullscreen.toggle()
          break
        case "n":
        case "N":
          goToSong(nextSong)
          break
        case "p":
        case "P":
          goToSong(prevSong)
          break
        case "Escape":
          if (!fullscreen.active) router.push(exitHref)
          break
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [advance, changeZoom, zoom, goToPage, numPages, fullscreen, goToSong, nextSong, prevSong, router, exitHref])

  // ---- Ctrl + roda / pinça no trackpad ------------------------------------
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    function onWheel(event: WheelEvent) {
      if (!event.ctrlKey) return
      event.preventDefault()
      setZoom((z) => clampZoom(z * Math.exp(-event.deltaY / 200)))
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [])

  // ---- Toque: zonas laterais, swipe e pinça -----------------------------------
  const touch = useRef<{
    startX: number
    startY: number
    pinchDistance: number | null
    swallowClick: boolean
  }>({ startX: 0, startY: 0, pinchDistance: null, swallowClick: false })

  const distance = (t: React.TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)

  function onTouchStart(event: React.TouchEvent) {
    if (event.touches.length === 2) {
      touch.current.pinchDistance = distance(event.touches)
    } else if (event.touches.length === 1) {
      touch.current.startX = event.touches[0].clientX
      touch.current.startY = event.touches[0].clientY
      touch.current.swallowClick = false
    }
  }

  function onTouchMove(event: React.TouchEvent) {
    const start = touch.current.pinchDistance
    if (event.touches.length === 2 && start) {
      const scale = distance(event.touches) / start
      setPinchScale(clampZoom(zoom * scale) / zoom)
    }
  }

  function onTouchEnd(event: React.TouchEvent) {
    if (touch.current.pinchDistance) {
      if (event.touches.length < 2) {
        changeZoom(zoom * pinchScale)
        setPinchScale(1)
        touch.current.pinchDistance = null
        touch.current.swallowClick = true
      }
      return
    }

    const el = scrollRef.current
    const end = event.changedTouches[0]
    if (!el || !end) return
    const dx = end.clientX - touch.current.startX
    const dy = end.clientY - touch.current.startY
    const canPanHorizontally = el.scrollWidth > el.clientWidth + 1
    if (!canPanHorizontally && Math.abs(dx) > SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
      touch.current.swallowClick = true
      advance(dx < 0 ? 1 : -1, { allowScroll: false })
    }
  }

  function onStageClick(event: React.MouseEvent) {
    if (touch.current.swallowClick) {
      touch.current.swallowClick = false
      return
    }
    const el = scrollRef.current
    if (!el || load.status !== "ready") return
    const rect = el.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    if (x < EDGE_ZONE) advance(-1)
    else if (x > 1 - EDGE_ZONE) advance(1)
    else toggleChrome()
  }

  const onPdfLoad = useCallback((pages: number) => {
    setNumPages(pages)
    setPage((p) => Math.min(p, pages))
  }, [])

  const onPdfError = useCallback((error: Error) => {
    setLoad({ status: "error", message: `PDF inválido ou corrompido: ${error.message}`, reauth: false })
  }, [])

  const subtitle = [score.composer, score.musical_key, score.bpm ? `${score.bpm} BPM` : null]
    .filter(Boolean)
    .join(" · ")
  const atLastPage = numPages > 0 && page === numPages

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 overflow-hidden bg-neutral-950 text-white select-none"
      onMouseMove={(e) => {
        if (e.clientY < 72 && !chromeVisible) showChrome()
      }}
    >
      {/* Área de leitura */}
      <div
        ref={scrollRef}
        className="absolute inset-0 overflow-auto overscroll-contain [touch-action:pan-x_pan-y] [-webkit-tap-highlight-color:transparent]"
        onClick={onStageClick}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <div className="flex min-h-full w-max min-w-full">
          <div
            className="relative m-auto"
            style={pinchScale !== 1 ? { transform: `scale(${pinchScale})`, transformOrigin: "center" } : undefined}
          >
            {load.status === "ready" && (
              <PdfStage
                url={load.url}
                pageNumber={page}
                numPages={numPages}
                containerWidth={size.width}
                containerHeight={size.height}
                fitMode={fitMode}
                zoom={zoom}
                nightMode={nightMode}
                onLoadSuccess={onPdfLoad}
                onLoadError={onPdfError}
              />
            )}
          </div>
        </div>
      </div>

      {/* Carregando / erro */}
      {(load.status === "loading" || (load.status === "ready" && numPages === 0)) && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/70">
          <Loader2 className="size-8 animate-spin" />
          <p className="max-w-[80vw] truncate text-sm">{score.title}</p>
        </div>
      )}
      {load.status === "error" && (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-md space-y-4 rounded-2xl bg-neutral-900 p-6 text-center ring-1 ring-white/10">
            <h2 className="text-lg font-medium">Não foi possível abrir “{score.title}”</h2>
            <p className="text-sm text-white/70">{load.message}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {load.reauth ? (
                <Button onClick={() => void signInWithGoogle(window.location.pathname + window.location.search)}>
                  <RefreshCw /> Reconectar Google
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    setLoad({ status: "loading" })
                    setAttempt((a) => a + 1)
                  }}
                >
                  <RefreshCw /> Tentar novamente
                </Button>
              )}
              <Button
                variant="outline"
                className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
                onClick={() => window.open(driveFileUrl(score.google_file_id), "_blank", "noopener")}
              >
                <ExternalLink /> Abrir no Drive
              </Button>
              <Button
                variant="ghost"
                className="text-white hover:bg-white/10 hover:text-white"
                nativeButton={false}
                render={<Link href={exitHref} />}
              >
                Voltar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Dicas visuais das zonas de toque */}
      {load.status === "ready" && numPages > 0 && (
        <>
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-y-0 left-0 flex w-[30%] items-center justify-start pl-3 transition-opacity duration-300",
              chromeVisible && page > 1 ? "opacity-100" : "opacity-0"
            )}
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-black/40 backdrop-blur">
              <ChevronLeft className="size-7" />
            </span>
          </div>
          <div
            aria-hidden
            className={cn(
              "pointer-events-none absolute inset-y-0 right-0 flex w-[30%] items-center justify-end pr-3 transition-opacity duration-300",
              chromeVisible && page < numPages ? "opacity-100" : "opacity-0"
            )}
          >
            <span className="flex size-12 items-center justify-center rounded-full bg-black/40 backdrop-blur">
              <ChevronRight className="size-7" />
            </span>
          </div>
        </>
      )}

      {/* Barra superior (auto-oculta) */}
      <header
        className={cn(
          "absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/85 via-black/70 to-transparent pt-[env(safe-area-inset-top)] pb-6 transition-all duration-300",
          chromeVisible ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-full opacity-0"
        )}
        onPointerDown={() => showChrome(false)}
        onPointerLeave={(e) => e.pointerType === "mouse" && showChrome()}
      >
        <div className="flex items-center gap-1 px-2 pt-2 sm:gap-2 sm:px-4">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label="Fechar leitor"
                  className="size-11 text-white hover:bg-white/15 hover:text-white"
                  nativeButton={false}
                  render={<Link href={exitHref} />}
                />
              }
            >
              <X />
            </TooltipTrigger>
            <TooltipContent>Fechar (Esc)</TooltipContent>
          </Tooltip>

          <div className="min-w-0 flex-1 px-1">
            <p className="truncate text-sm font-semibold sm:text-base">{score.title}</p>
            <p className="truncate text-xs text-white/60">
              {setlist ? `${setlist.name} · ${queueIndex + 1}/${setlist.queue.length}` : subtitle}
              {setlist && subtitle ? ` · ${subtitle}` : ""}
            </p>
          </div>

          {numPages > 0 && (
            <span className="hidden shrink-0 px-2 text-sm tabular-nums text-white/80 sm:inline">
              {page} / {numPages}
            </span>
          )}

          <div className="hidden items-center sm:flex">
            <ToolbarButton label="Diminuir zoom (−)" onClick={() => changeZoom(zoom - ZOOM_STEP)}>
              <Minus />
            </ToolbarButton>
            <button
              type="button"
              onClick={() => changeZoom(1)}
              className="w-12 text-center text-xs tabular-nums text-white/80 hover:text-white"
              aria-label="Redefinir zoom"
            >
              {Math.round(zoom * 100)}%
            </button>
            <ToolbarButton label="Aumentar zoom (+)" onClick={() => changeZoom(zoom + ZOOM_STEP)}>
              <Plus />
            </ToolbarButton>
          </div>

          <ToolbarButton
            label={fitMode === "page" ? "Ajustar à largura" : "Ajustar à página"}
            onClick={() => setFitMode((m) => (m === "page" ? "width" : "page"))}
          >
            {fitMode === "page" ? <MoveHorizontal /> : <RectangleVertical />}
          </ToolbarButton>
          <ToolbarButton label="Modo noturno" active={nightMode} onClick={() => setNightMode((v) => !v)}>
            <MoonStar />
          </ToolbarButton>
          {fullscreen.supported && (
            <ToolbarButton
              label={fullscreen.active ? "Sair da tela cheia (F)" : "Tela cheia (F)"}
              onClick={() => void fullscreen.toggle()}
            >
              {fullscreen.active ? <Minimize /> : <Expand />}
            </ToolbarButton>
          )}
        </div>

        {setlist && (
          <div className="flex items-center gap-2 px-3 pt-2 sm:px-5">
            <Button
              variant="ghost"
              disabled={!prevSong}
              onClick={() => goToSong(prevSong)}
              className="h-10 min-w-0 gap-1.5 text-white hover:bg-white/15 hover:text-white disabled:opacity-30"
            >
              <SkipBack />
              <span className="hidden truncate sm:inline">{prevSong ? prevSong.title : "Anterior"}</span>
            </Button>
            <div className="flex-1" />
            <Button
              disabled={!nextSong}
              onClick={() => goToSong(nextSong)}
              className="h-10 min-w-0 max-w-[70%] gap-1.5 bg-white text-neutral-950 hover:bg-white/90"
            >
              <span className="truncate">{nextSong ? `Próxima: ${nextSong.title}` : "Fim do setlist"}</span>
              <SkipForward />
            </Button>
          </div>
        )}
      </header>

      {/* Indicador discreto de página (visível no modo leitura limpa) */}
      {numPages > 0 && !chromeVisible && (
        <div className="pointer-events-none absolute right-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] rounded-full bg-black/50 px-2.5 py-1 text-xs tabular-nums text-white/70">
          {page}/{numPages}
        </div>
      )}

      {/* Botão rápido de próxima música no fim da partitura */}
      {nextSong && atLastPage && (
        <button
          type="button"
          onClick={() => goToSong(nextSong)}
          className={cn(
            "absolute bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-10 flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-medium text-neutral-950 shadow-2xl transition-transform active:scale-95",
            armedSong === "next" && "animate-pulse ring-4 ring-white/40"
          )}
        >
          <span className="truncate">
            {armedSong === "next" ? "Avance de novo para" : "Próxima:"} {nextSong.title}
          </span>
          <SkipForward className="size-4 shrink-0" />
        </button>
      )}
      {prevSong && armedSong === "prev" && page === 1 && (
        <button
          type="button"
          onClick={() => goToSong(prevSong)}
          className="absolute bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 z-10 flex max-w-[90vw] -translate-x-1/2 animate-pulse items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-medium text-neutral-950 shadow-2xl ring-4 ring-white/40"
        >
          <SkipBack className="size-4 shrink-0" />
          <span className="truncate">Volte de novo para {prevSong.title}</span>
        </button>
      )}
    </div>
  )
}
