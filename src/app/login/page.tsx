import Link from "next/link";
import { Music2 } from "lucide-react";
import { LoginButton } from "@/components/login/login-button";

export const metadata = { title: "Entrar" };

const ERRORS: Record<string, string> = {
  auth_failed: "Não foi possível concluir o login. Tente novamente.",
  missing_code: "Resposta de login inválida. Tente novamente.",
  token_storage:
    "Login feito, mas não conseguimos guardar a conexão com o Google. Verifique a SUPABASE_SERVICE_ROLE_KEY e a GOOGLE_TOKEN_ENCRYPTION_KEY.",
  drive_scope:
    "Para abrir seus PDFs, o ScoreFlow precisa de acesso aos arquivos que você selecionar no Google Drive. Marque essa permissão na tela de consentimento e tente de novo.",
};

// Tela limpa: sem topbar e sem alternador de tema (segue o tema do sistema).
export default function LoginPage({
  searchParams,
}: {
  searchParams: { error?: string; next?: string };
}) {
  const error = searchParams.error ? ERRORS[searchParams.error] : null;

  return (
    <main className="flex min-h-dvh items-center justify-center p-4 pb-safe pt-safe">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-8 text-card-foreground shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Music2 className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">ScoreFlow</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Suas partituras ficam seguras no seu Google Drive. O ScoreFlow só
            acessa os PDFs que você escolher e nunca os copia para nossos servidores.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        <LoginButton next={searchParams.next} />

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Ao entrar, você concorda com a nossa{" "}
          <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
            Política de Privacidade
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
