"use client"

import { useState } from "react"
import { CloudDownload, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useLibrary } from "@/components/library/library-provider"
import { openDrivePdfPicker } from "@/lib/google/picker"
import { notifyError } from "@/lib/errors"
import { cn } from "@/lib/utils"

export function ImportDriveButton({ className, size = "lg" }: { className?: string; size?: "default" | "lg" }) {
  const { importDriveFiles } = useLibrary()
  const [busy, setBusy] = useState(false)

  async function handleImport() {
    setBusy(true)
    try {
      const files = await openDrivePdfPicker()
      if (files.length === 0) return
      const { added, skipped } = await importDriveFiles(files)
      if (added > 0) {
        toast.success(added === 1 ? "1 partitura importada" : `${added} partituras importadas`, {
          description: skipped > 0 ? `${skipped} já estava(m) na biblioteca.` : undefined,
        })
      } else {
        toast.info("Essas partituras já estão na sua biblioteca.")
      }
    } catch (error) {
      notifyError(error, "Não foi possível importar do Google Drive.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Button size={size} className={cn("gap-2", className)} onClick={() => void handleImport()} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <CloudDownload />}
      Importar do Google Drive
    </Button>
  )
}
