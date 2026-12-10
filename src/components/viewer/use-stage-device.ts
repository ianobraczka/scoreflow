"use client"

import { useCallback, useEffect, useState } from "react"

type WakeLockSentinelLike = { release: () => Promise<void> }

/** Mantém a tela acesa enquanto o leitor estiver aberto (quando suportado). */
export function useWakeLock() {
  useEffect(() => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockSentinelLike> }
    }
    if (!nav.wakeLock) return

    let sentinel: WakeLockSentinelLike | null = null
    let disposed = false

    const acquire = async () => {
      try {
        const lock = await nav.wakeLock!.request("screen")
        if (disposed) void lock.release()
        else sentinel = lock
      } catch {
        // Bateria fraca ou permissão negada: segue sem wake lock.
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire()
    }

    void acquire()
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      disposed = true
      document.removeEventListener("visibilitychange", onVisibility)
      void sentinel?.release()
    }
  }, [])
}

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitFullscreenEnabled?: boolean
  webkitExitFullscreen?: () => Promise<void>
}
type FullscreenElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }

export function useFullscreen(target: React.RefObject<HTMLElement | null>) {
  const [supported] = useState(() => {
    if (typeof document === "undefined") return false
    const doc = document as FullscreenDocument
    return Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled)
  })
  const [active, setActive] = useState(false)

  useEffect(() => {
    const doc = document as FullscreenDocument
    const onChange = () => setActive(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement))
    document.addEventListener("fullscreenchange", onChange)
    document.addEventListener("webkitfullscreenchange", onChange)
    return () => {
      document.removeEventListener("fullscreenchange", onChange)
      document.removeEventListener("webkitfullscreenchange", onChange)
    }
  }, [])

  const toggle = useCallback(async () => {
    const doc = document as FullscreenDocument
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        await (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())
      } else {
        const el = (target.current ?? document.documentElement) as FullscreenElement
        await (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.())
      }
    } catch {
      // Alguns navegadores (ex.: iPhone) não permitem tela cheia em elementos.
    }
  }, [target])

  return { supported, active, toggle }
}
