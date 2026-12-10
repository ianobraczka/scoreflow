import { redirect } from "next/navigation"
import { AppShell, type ShellUser } from "@/components/app-shell"
import { LibraryProvider } from "@/components/library/library-provider"
import { createClient } from "@/lib/supabase/server"

async function getShellUser(): Promise<ShellUser> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect("/login")

  const meta = user.user_metadata ?? {}
  return {
    name: (meta.full_name as string | undefined) ?? (meta.name as string | undefined) ?? user.email ?? "Usuário",
    email: user.email ?? "",
    avatarUrl: (meta.avatar_url as string | undefined) ?? (meta.picture as string | undefined) ?? null,
  }
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  // Não aguardamos aqui: o shell é estático e o usuário chega via streaming
  // (Cache Components). O proxy já bloqueia quem não está autenticado.
  const userPromise = getShellUser()

  return (
    <LibraryProvider>
      <AppShell userPromise={userPromise}>{children}</AppShell>
    </LibraryProvider>
  )
}
