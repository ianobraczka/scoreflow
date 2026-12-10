import { createClient } from "@/lib/supabase/client"

export const GOOGLE_SCOPES = [
  "email",
  "profile",
  "https://www.googleapis.com/auth/drive.file",
].join(" ")

export async function signInWithGoogle(nextPath = "/library") {
  const supabase = createClient()
  const redirectTo = new URL("/auth/callback", window.location.origin)
  redirectTo.searchParams.set("next", nextPath)

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectTo.toString(),
      scopes: GOOGLE_SCOPES,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  })
  if (error) throw error
}
