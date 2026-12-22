"use client";

import { createClient } from "@/lib/supabase/client";

export const GOOGLE_SCOPES = [
  "email",
  "profile",
  "https://www.googleapis.com/auth/drive.file",
].join(" ");

/** Cookie curto que guarda a rota original durante o redirecionamento OAuth. */
export const NEXT_COOKIE = "sf_next";

export function safeNextPath(next: string | null | undefined, fallback = "/") {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return fallback;
  if (next.startsWith("/login") || next.startsWith("/auth")) return fallback;
  return next;
}

/**
 * Login (ou reconexão) com Google. `access_type=offline` + `prompt=consent`
 * forçam o Google a devolver o refresh token em todo consentimento.
 *
 * A rota de retorno vai num cookie (não na query do redirectTo), assim a URL de
 * callback continua idêntica à cadastrada na allow-list do Supabase.
 */
export async function signInWithGoogle(next = "/") {
  const supabase = createClient();
  const base = window.location.origin;

  document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(
    safeNextPath(next),
  )}; path=/; max-age=600; SameSite=Lax`;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${base}/auth/callback`,
      scopes: GOOGLE_SCOPES,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });
  if (error) throw error;
}
