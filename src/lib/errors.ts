import { toast } from "sonner"
import { GoogleReauthError } from "@/lib/google/access-token"
import { signInWithGoogle } from "@/lib/google/sign-in"

export function errorMessage(error: unknown, fallback = "Algo deu errado.") {
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message
  }
  return fallback
}

export function notifyError(error: unknown, title: string) {
  if (error instanceof GoogleReauthError) {
    toast.error("Reconecte o Google Drive", {
      description: error.message,
      action: {
        label: "Reconectar",
        onClick: () => {
          void signInWithGoogle(window.location.pathname + window.location.search)
        },
      },
      duration: 10_000,
    })
    return
  }
  console.error(title, error)
  toast.error(title, { description: errorMessage(error) })
}
