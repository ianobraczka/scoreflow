"use client"

import dynamic from "next/dynamic"

// O leitor depende de APIs do navegador (localStorage, Fullscreen, pdf.js),
// então é renderizado apenas no cliente.
export const ScoreViewerLoader = dynamic(
  () => import("@/components/viewer/score-viewer").then((m) => m.ScoreViewer),
  { ssr: false, loading: () => <div className="fixed inset-0 bg-neutral-950" /> }
)
