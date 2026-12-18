import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { GoogleAuthError, getValidGoogleAccessToken } from "@/lib/google/server";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

/**
 * GET /api/google/token
 * Valida a sessão do Supabase e devolve um access_token do Google válido
 * (renovado via refresh token quando necessário).
 */
export async function GET() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "unauthenticated" },
      { status: 401, headers: NO_STORE },
    );
  }

  try {
    const token = await getValidGoogleAccessToken(user.id);
    return NextResponse.json(token, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof GoogleAuthError) {
      return NextResponse.json(
        { error: err.code, message: err.message },
        { status: err.code === "reauth_required" ? 401 : 502, headers: NO_STORE },
      );
    }
    console.error("[api/google/token]", err);
    return NextResponse.json(
      { error: "internal_error" },
      { status: 500, headers: NO_STORE },
    );
  }
}
