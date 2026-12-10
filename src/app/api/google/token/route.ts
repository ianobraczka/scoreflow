import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { GoogleReauthRequiredError, getValidGoogleAccessToken } from "@/lib/google/tokens"

const NO_STORE = { "Cache-Control": "no-store, max-age=0" }

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers: NO_STORE })
  }

  try {
    const token = await getValidGoogleAccessToken(user.id)
    return NextResponse.json(token, { headers: NO_STORE })
  } catch (error) {
    if (error instanceof GoogleReauthRequiredError) {
      return NextResponse.json(
        { error: "google_reauth_required", message: error.message },
        { status: 401, headers: NO_STORE }
      )
    }
    console.error("[api/google/token]", error)
    return NextResponse.json({ error: "token_refresh_failed" }, { status: 502, headers: NO_STORE })
  }
}
