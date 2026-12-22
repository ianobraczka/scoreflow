import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Client com service_role: ignora RLS. USAR APENAS NO SERVIDOR, e só para:
 *  - a tabela `google_tokens` (inacessível ao usuário);
 *  - ler uma setlist compartilhada pelo token público (`lib/share/shared-setlist`).
 * Nunca importar de um Client Component.
 */
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
