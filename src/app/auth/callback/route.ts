import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { saveGoogleTokens } from "@/lib/google/tokens"

function safeNextPath(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/library"
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get("code")
  const next = safeNextPath(searchParams.get("next"))

  if (!code) {
    const reason = searchParams.get("error_description") ?? "missing_code"
    return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`)
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)

  if (error || !data.session) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(error?.message ?? "session_error")}`
    )
  }

  // provider_token / provider_refresh_token só existem nesta resposta:
  // o Supabase não os persiste, então guardamos (criptografados) agora.
  try {
    await saveGoogleTokens({
      userId: data.session.user.id,
      accessToken: data.session.provider_token,
      refreshToken: data.session.provider_refresh_token,
    })
  } catch (saveError) {
    console.error("[auth/callback] falha ao salvar tokens do Google", saveError)
    return NextResponse.redirect(`${origin}/login?error=google_token_storage_failed`)
  }

  return NextResponse.redirect(`${origin}${next}`)
}
