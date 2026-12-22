import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptToken, encryptToken } from "@/lib/google/token-crypto";

export const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

/** Margem para considerar o token "quase expirado" e renová-lo antes. */
const EXPIRY_SKEW_MS = 60_000;

export type GoogleAuthErrorCode = "reauth_required" | "refresh_failed";

export class GoogleAuthError extends Error {
  constructor(
    public code: GoogleAuthErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "GoogleAuthError";
  }
}

interface TokenRow {
  access_token: string | null;
  refresh_token: string | null;
  expires_at: string | null;
}

export interface GoogleAccessToken {
  access_token: string;
  /** epoch em ms */
  expires_at: number;
}

/**
 * Persiste os tokens recebidos no callback do login.
 * O `refresh_token` só é gravado se vier preenchido (o Google só o envia
 * quando há consentimento) — nunca sobrescrevemos um existente com null.
 */
export async function saveGoogleTokens(
  userId: string,
  tokens: {
    accessToken?: string | null;
    refreshToken?: string | null;
    expiresInSeconds?: number;
  },
) {
  const admin = createAdminClient();
  const row: Record<string, unknown> = {
    user_id: userId,
    updated_at: new Date().toISOString(),
  };
  if (tokens.accessToken) {
    row.access_token = encryptToken(tokens.accessToken);
    row.expires_at = new Date(
      Date.now() + (tokens.expiresInSeconds ?? 3500) * 1000,
    ).toISOString();
  }
  if (tokens.refreshToken) row.refresh_token = encryptToken(tokens.refreshToken);

  const { error } = await admin
    .from("google_tokens")
    .upsert(row, { onConflict: "user_id" });
  if (error) throw error;
}

/** Retorna um access_token do Google válido, renovando via refresh token se preciso. */
export async function getValidGoogleAccessToken(
  userId: string,
): Promise<GoogleAccessToken> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("google_tokens")
    .select("access_token, refresh_token, expires_at")
    .eq("user_id", userId)
    .maybeSingle<TokenRow>();

  if (error) throw error;
  if (!data) {
    throw new GoogleAuthError(
      "reauth_required",
      "Nenhum token do Google encontrado. Faça login novamente.",
    );
  }

  const storedAccess = data.access_token ? decryptToken(data.access_token) : null;
  const storedRefresh = data.refresh_token ? decryptToken(data.refresh_token) : null;

  // Linhas gravadas antes da criptografia: regrava cifradas na primeira leitura.
  if (storedAccess?.legacy || storedRefresh?.legacy) {
    const { error: migrateError } = await admin
      .from("google_tokens")
      .update({
        ...(storedAccess?.legacy ? { access_token: encryptToken(storedAccess.value) } : {}),
        ...(storedRefresh?.legacy ? { refresh_token: encryptToken(storedRefresh.value) } : {}),
      })
      .eq("user_id", userId);
    if (migrateError) throw migrateError;
  }

  const expiresAt = data.expires_at ? new Date(data.expires_at).getTime() : 0;
  if (storedAccess && expiresAt - Date.now() > EXPIRY_SKEW_MS) {
    return { access_token: storedAccess.value, expires_at: expiresAt };
  }

  if (!storedRefresh) {
    throw new GoogleAuthError(
      "reauth_required",
      "Sem refresh token do Google. Faça login novamente.",
    );
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: storedRefresh.value,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });

  const json = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !json.access_token) {
    if (json.error === "invalid_grant") {
      // Usuário revogou o acesso (ou o token expirou): força novo consentimento.
      await admin
        .from("google_tokens")
        .update({ access_token: null, refresh_token: null, expires_at: null })
        .eq("user_id", userId);
      throw new GoogleAuthError(
        "reauth_required",
        "O acesso ao Google foi revogado ou expirou. Reconecte sua conta.",
      );
    }
    throw new GoogleAuthError(
      "refresh_failed",
      json.error_description ?? json.error ?? "Falha ao renovar o token do Google.",
    );
  }

  const newExpiresAt = Date.now() + (json.expires_in ?? 3600) * 1000;
  const { error: updateError } = await admin
    .from("google_tokens")
    .update({
      access_token: encryptToken(json.access_token),
      expires_at: new Date(newExpiresAt).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
  if (updateError) throw updateError;

  return { access_token: json.access_token, expires_at: newExpiresAt };
}

/** Confere se o usuário realmente concedeu o escopo drive.file (consentimento granular). */
export async function hasDriveScope(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
      { cache: "no-store" },
    );
    if (!res.ok) return true; // não bloqueia o login por falha de verificação
    const info = (await res.json()) as { scope?: string };
    return (info.scope ?? "").split(" ").includes(DRIVE_FILE_SCOPE);
  } catch {
    return true;
  }
}
