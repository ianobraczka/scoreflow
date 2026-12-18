import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { hasDriveScope, saveGoogleTokens } from "@/lib/google/server";

export const dynamic = "force-dynamic";

const NEXT_COOKIE = "sf_next";

function resolveOrigin(request: NextRequest) {
  const { origin } = new URL(request.url);
  if (process.env.NODE_ENV === "development") return origin;
  const forwardedHost = request.headers.get("x-forwarded-host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  return forwardedHost ? `${proto}://${forwardedHost}` : origin;
}

/** Só aceita caminhos internos (evita open redirect). */
function safeNext(value: string | null | undefined) {
  if (!value) return "/";
  let path = value;
  try {
    path = decodeURIComponent(value);
  } catch {
    return "/";
  }
  if (!path.startsWith("/") || path.startsWith("//")) return "/";
  if (path.startsWith("/login") || path.startsWith("/auth")) return "/";
  return path;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = resolveOrigin(request);
  const code = url.searchParams.get("code");

  // rota original: cookie (definido antes do OAuth) ou ?next= como alternativa
  const next = safeNext(
    request.cookies.get(NEXT_COOKIE)?.value ?? url.searchParams.get("next"),
  );

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const supabase = createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.session) {
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  const { session } = data;

  // O Supabase NÃO persiste os tokens do provedor: capturamos agora ou perdemos.
  if (session.provider_token || session.provider_refresh_token) {
    try {
      await saveGoogleTokens(session.user.id, {
        accessToken: session.provider_token,
        refreshToken: session.provider_refresh_token,
      });
    } catch (e) {
      console.error("[auth/callback] falha ao salvar tokens do Google", e);
      await supabase.auth.signOut();
      return NextResponse.redirect(`${origin}/login?error=token_storage`);
    }

    if (session.provider_token && !(await hasDriveScope(session.provider_token))) {
      await supabase.auth.signOut();
      return NextResponse.redirect(`${origin}/login?error=drive_scope`);
    }
  }

  const response = NextResponse.redirect(`${origin}${next}`);
  response.cookies.set(NEXT_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
