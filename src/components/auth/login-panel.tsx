"use client"

import { useSearchParams } from "next/navigation"
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button"

const ERROR_MESSAGES: Record<string, string> = {
  google_token_storage_failed:
    "Login feito, mas não conseguimos salvar a conexão com o Google Drive. Tente novamente.",
  missing_code: "O login foi cancelado ou não foi concluído.",
}

export function LoginPanel() {
  const searchParams = useSearchParams()
  const error = searchParams.get("error")
  const next = searchParams.get("next") ?? undefined

  return (
    <>
      {error && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {ERROR_MESSAGES[error] ?? error}
        </p>
      )}
      <GoogleSignInButton next={next} />
    </>
  )
}
