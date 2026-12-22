import Link from "next/link";
import { Music2 } from "lucide-react";
import { SignOutButton } from "@/components/theme/sign-out-button";
import { ThemeToggle } from "@/components/theme/theme-toggle";

/**
 * Topbar autenticada (Home, Detalhe/Criar/Editar/Duplicar setlist).
 * Esquerda: logo + "ScoreFlow" (volta à Home). Direita: tema + Sair.
 */
export function Topbar() {
  return (
    <header className="sticky top-0 z-30 border-b bg-card/90 pt-safe backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 md:px-6">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Music2 className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold tracking-tight">ScoreFlow</span>
        </Link>

        <div className="flex items-center gap-1">
          <ThemeToggle />
          <SignOutButton />
        </div>
      </div>
    </header>
  );
}
