"use client";

import { useEffect } from "react";

/** Mantém a tela acesa enquanto o componente está montado (útil no palco). */
export function useWakeLock(enabled = true) {
  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const request = async () => {
      try {
        const s = await navigator.wakeLock.request("screen");
        if (cancelled) s.release().catch(() => {});
        else sentinel = s;
      } catch {
        /* sem permissão / bateria baixa: ignorar */
      }
    };

    // o lock é liberado quando a aba fica oculta; pedimos de novo ao voltar
    const onVisibility = () => {
      if (document.visibilityState === "visible") request();
    };

    request();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      sentinel?.release().catch(() => {});
    };
  }, [enabled]);
}
