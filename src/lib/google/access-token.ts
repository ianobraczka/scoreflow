const EXPIRY_MARGIN_MS = 60_000

export class GoogleReauthError extends Error {
  constructor(message = "Sua conexão com o Google Drive expirou. Entre novamente.") {
    super(message)
    this.name = "GoogleReauthError"
  }
}

let cached: { accessToken: string; expiresAt: number } | null = null
let inflight: Promise<string> | null = null

export function clearGoogleAccessToken() {
  cached = null
}

export async function getGoogleAccessToken(): Promise<string> {
  if (cached && cached.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
    return cached.accessToken
  }

  inflight ??= (async () => {
    try {
      const response = await fetch("/api/google/token", { cache: "no-store" })
      const body = await response.json().catch(() => ({}))

      if (response.status === 401) {
        throw new GoogleReauthError()
      }
      if (!response.ok || !body.accessToken) {
        throw new Error("Não foi possível obter acesso ao Google Drive.")
      }

      cached = { accessToken: body.accessToken, expiresAt: body.expiresAt }
      return cached.accessToken
    } finally {
      inflight = null
    }
  })()

  return inflight
}
