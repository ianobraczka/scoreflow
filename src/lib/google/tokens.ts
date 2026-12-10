import "server-only"
import { createAdminClient } from "@/lib/supabase/admin"
import { decryptToken, encryptToken } from "@/lib/google/token-crypto"

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
// O Supabase não repassa o expires_in do Google; tokens do Google duram 1h.
const DEFAULT_TTL_SECONDS = 3600
const EXPIRY_MARGIN_MS = 60_000

export class GoogleReauthRequiredError extends Error {
  constructor(message = "Reconecte sua conta Google") {
    super(message)
    this.name = "GoogleReauthRequiredError"
  }
}

export type GoogleAccessToken = {
  accessToken: string
  expiresAt: number
}

export async function saveGoogleTokens(params: {
  userId: string
  accessToken: string | null | undefined
  refreshToken: string | null | undefined
}) {
  const admin = createAdminClient()
  const expiresAt = new Date(Date.now() + DEFAULT_TTL_SECONDS * 1000).toISOString()

  if (params.refreshToken) {
    const { error } = await admin.from("google_tokens").upsert({
      user_id: params.userId,
      refresh_token: encryptToken(params.refreshToken),
      access_token: params.accessToken ? encryptToken(params.accessToken) : null,
      access_token_expires_at: params.accessToken ? expiresAt : null,
      updated_at: new Date().toISOString(),
    })
    if (error) throw error
    return
  }

  // Sem refresh token novo (o Google só o envia quando há consentimento):
  // preserva o existente e atualiza apenas o access token.
  if (params.accessToken) {
    const { error } = await admin
      .from("google_tokens")
      .update({
        access_token: encryptToken(params.accessToken),
        access_token_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", params.userId)
    if (error) throw error
  }
}

export async function getValidGoogleAccessToken(userId: string): Promise<GoogleAccessToken> {
  const admin = createAdminClient()
  const { data: row, error } = await admin
    .from("google_tokens")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle()

  if (error) throw error
  if (!row) throw new GoogleReauthRequiredError()

  if (row.access_token && row.access_token_expires_at) {
    const expiresAt = new Date(row.access_token_expires_at).getTime()
    if (expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
      return { accessToken: decryptToken(row.access_token), expiresAt }
    }
  }

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: decryptToken(row.refresh_token),
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  })

  const body = (await response.json().catch(() => ({}))) as {
    access_token?: string
    expires_in?: number
    refresh_token?: string
    error?: string
    error_description?: string
  }

  if (!response.ok || !body.access_token) {
    if (body.error === "invalid_grant") {
      // Refresh token revogado/expirado: força novo login com consentimento.
      await admin.from("google_tokens").delete().eq("user_id", userId)
      throw new GoogleReauthRequiredError()
    }
    throw new Error(
      `Falha ao renovar token do Google: ${body.error ?? response.status} ${body.error_description ?? ""}`.trim()
    )
  }

  const expiresAt = Date.now() + (body.expires_in ?? DEFAULT_TTL_SECONDS) * 1000

  const { error: updateError } = await admin
    .from("google_tokens")
    .update({
      access_token: encryptToken(body.access_token),
      access_token_expires_at: new Date(expiresAt).toISOString(),
      ...(body.refresh_token ? { refresh_token: encryptToken(body.refresh_token) } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId)
  if (updateError) throw updateError

  return { accessToken: body.access_token, expiresAt }
}
