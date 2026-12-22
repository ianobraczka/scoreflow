"use client";

/** Lançado quando é preciso refazer o login/consentimento com o Google. */
export class ReauthRequiredError extends Error {
  constructor(message = "Reconecte sua conta do Google para continuar.") {
    super(message);
    this.name = "ReauthRequiredError";
  }
}

interface CachedToken {
  token: string;
  expiresAt: number;
}

const SKEW_MS = 60_000;
let cache: CachedToken | null = null;
let inflight: Promise<string> | null = null;

/**
 * Obtém um access_token do Google via /api/google/token (com cache em memória
 * até ~1 min antes de expirar). `force` ignora o cache (ex.: após um 401 do Drive).
 */
export async function getGoogleAccessToken(force = false): Promise<string> {
  if (!force && cache && cache.expiresAt - Date.now() > SKEW_MS) {
    return cache.token;
  }
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const res = await fetch("/api/google/token", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (res.status === 401) {
        cache = null;
        throw new ReauthRequiredError();
      }
      if (!res.ok) {
        throw new Error("Não foi possível obter o token do Google.");
      }
      const json = (await res.json()) as {
        access_token: string;
        expires_at: number;
      };
      cache = { token: json.access_token, expiresAt: json.expires_at };
      return json.access_token;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export function clearGoogleTokenCache() {
  cache = null;
}
