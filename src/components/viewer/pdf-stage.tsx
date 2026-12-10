"use client"

import { useCallback, useState } from "react"
import { Document, Page, pdfjs } from "react-pdf"
import type { PDFDocumentProxy } from "pdfjs-dist"
import { cn } from "@/lib/utils"

// Precisa ficar no mesmo módulo que usa <Document>/<Page> (ver README do react-pdf).
pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()

// Limite seguro de pixels por canvas (o iOS/iPadOS recusa canvas muito grandes).
const MAX_CANVAS_PIXELS = 16_000_000

export type FitMode = "page" | "width"

export type PdfStageProps = {
  url: string
  pageNumber: number
  numPages: number
  containerWidth: number
  containerHeight: number
  fitMode: FitMode
  zoom: number
  nightMode: boolean
  onLoadSuccess: (numPages: number) => void
  onLoadError: (error: Error) => void
}

export default function PdfStage({
  url,
  pageNumber,
  numPages,
  containerWidth,
  containerHeight,
  fitMode,
  zoom,
  nightMode,
  onLoadSuccess,
  onLoadError,
}: PdfStageProps) {
  // Proporção (largura / altura) de cada página, conforme vão carregando.
  const [aspects, setAspects] = useState<Record<number, number>>({})

  const handleDocumentLoad = useCallback(
    async (pdf: PDFDocumentProxy) => {
      onLoadSuccess(pdf.numPages)
      const first = await pdf.getPage(1)
      const { width, height } = first.getViewport({ scale: 1 })
      setAspects((prev) => ({ 1: width / height, ...prev }))
    },
    [onLoadSuccess]
  )

  const sizeFor = (page: number) => {
    const aspect = aspects[page] ?? aspects[1] ?? 1 / Math.SQRT2
    const fitWidth =
      fitMode === "width" ? containerWidth : Math.min(containerWidth, containerHeight * aspect)
    const width = Math.max(1, Math.floor(fitWidth * zoom))
    return { width, height: Math.floor(width / aspect) }
  }

  const dprFor = (page: number) => {
    const { width, height } = sizeFor(page)
    const device = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1
    return Math.max(1, Math.min(device, 3, Math.sqrt(MAX_CANVAS_PIXELS / (width * height))))
  }

  // Renderiza a página atual e as vizinhas; as vizinhas ficam ocultas
  // para que a virada de página seja instantânea.
  const pages =
    numPages > 0
      ? [pageNumber - 1, pageNumber, pageNumber + 1].filter((p) => p >= 1 && p <= numPages)
      : []

  if (containerWidth === 0 || containerHeight === 0) return null

  return (
    <Document
      file={url}
      onLoadSuccess={(pdf) => void handleDocumentLoad(pdf)}
      onLoadError={onLoadError}
      loading={null}
      error={null}
      className="contents"
    >
      {pages.map((p) => {
        const { width, height } = sizeFor(p)
        return (
          <div
            key={p}
            className={cn(
              "bg-white shadow-2xl",
              p !== pageNumber && "pointer-events-none invisible absolute top-0 left-0",
              nightMode && "invert hue-rotate-180"
            )}
            style={{ width, minHeight: height }}
            aria-hidden={p !== pageNumber}
          >
            <Page
              pageNumber={p}
              width={width}
              devicePixelRatio={dprFor(p)}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              loading={null}
              onLoadSuccess={(page) =>
                setAspects((prev) =>
                  prev[p] ? prev : { ...prev, [p]: page.originalWidth / page.originalHeight }
                )
              }
            />
          </div>
        )
      })}
    </Document>
  )
}
