import { clearGoogleAccessToken, getGoogleAccessToken } from "@/lib/google/access-token"

export class DriveFileError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
    this.name = "DriveFileError"
  }
}

// Mantém os últimos PDFs em memória para trocas instantâneas no modo palco.
const MAX_CACHED_FILES = 4
const cache = new Map<string, Promise<ArrayBuffer>>()

async function download(fileId: string, retry = true): Promise<ArrayBuffer> {
  const token = await getGoogleAccessToken()
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } }
  )

  if (response.status === 401 && retry) {
    clearGoogleAccessToken()
    return download(fileId, false)
  }
  if (response.status === 404 || response.status === 403) {
    throw new DriveFileError(
      "Este arquivo não está acessível. Ele pode ter sido excluído do Drive ou o acesso foi revogado — importe-o novamente.",
      response.status
    )
  }
  if (!response.ok) {
    throw new DriveFileError(`Erro ao baixar do Google Drive (${response.status}).`, response.status)
  }
  return response.arrayBuffer()
}

export function fetchDrivePdf(fileId: string): Promise<ArrayBuffer> {
  const existing = cache.get(fileId)
  if (existing) {
    cache.delete(fileId)
    cache.set(fileId, existing)
    return existing
  }

  const promise = download(fileId)
  cache.set(fileId, promise)
  promise.catch(() => cache.delete(fileId))

  while (cache.size > MAX_CACHED_FILES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
  return promise
}

export function prefetchDrivePdf(fileId: string) {
  fetchDrivePdf(fileId).catch(() => {})
}

export function driveFileUrl(fileId: string) {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/view`
}
