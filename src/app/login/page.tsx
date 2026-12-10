import { Suspense } from "react"
import type { Metadata } from "next"
import { FolderLock, Music4, Smartphone } from "lucide-react"
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button"
import { LoginPanel } from "@/components/auth/login-panel"

export const metadata: Metadata = { title: "Entrar" }

const FEATURES = [
  { icon: FolderLock, text: "Seus PDFs continuam no seu Google Drive" },
  { icon: Music4, text: "Biblioteca com tom, BPM, compositor e tags" },
  { icon: Smartphone, text: "Modo palco para iPad, celular e desktop" },
]

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh flex-1 items-center justify-center bg-gradient-to-b from-background to-muted/60 px-6 py-12">
      <div className="w-full max-w-sm space-y-8">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg">
            <Music4 className="size-7" />
          </div>
          <h1 className="text-3xl font-semibold tracking-tight">ScoreFlow</h1>
          <p className="text-muted-foreground">Suas partituras organizadas e prontas para o palco.</p>
        </div>

        <div className="space-y-4 rounded-2xl border bg-card p-6 shadow-sm">
          <Suspense fallback={<GoogleSignInButton />}>
            <LoginPanel />
          </Suspense>
          <p className="text-center text-xs text-muted-foreground">
            Pedimos acesso apenas aos arquivos que você escolher no Google Drive.
          </p>
        </div>

        <ul className="space-y-3 text-sm text-muted-foreground">
          {FEATURES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3">
              <Icon className="size-4 shrink-0 text-foreground" />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
