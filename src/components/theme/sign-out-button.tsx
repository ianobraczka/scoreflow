import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Botão "Sair" (POST /auth/signout). Funciona sem JS e em Server Components. */
export function SignOutButton({ className }: { className?: string }) {
  return (
    <form action="/auth/signout" method="post" className="shrink-0">
      <Button
        type="submit"
        variant="ghost"
        className={cn("gap-2 px-2.5 sm:px-3", className)}
        aria-label="Sair"
      >
        <LogOut />
        <span className="hidden sm:inline">Sair</span>
      </Button>
    </form>
  );
}
