import "server-only";

const FILES_API = "https://www.googleapis.com/drive/v3/files";

export type LinkAccessResult =
  /** o ScoreFlow criou a permissão agora */
  | { status: "created" }
  /** o arquivo já era "qualquer pessoa com o link" — não mexemos nele */
  | { status: "exists" }
  | { status: "failed"; httpStatus: number; reason: string };

async function readReason(res: Response) {
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    return json.error?.message ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

/**
 * Garante que o PDF pode ser lido por "qualquer pessoa com o link" (somente leitura,
 * sem aparecer em buscas). Necessário porque, com o escopo `drive.file`, o app do amigo
 * só consegue autorizar o arquivo no Picker se ele já tiver permissão de leitura.
 *
 * Funciona porque o dono selecionou o arquivo no Picker (o app tem acesso a ele).
 */
export async function enableLinkAccess(
  accessToken: string,
  fileId: string,
): Promise<LinkAccessResult> {
  const headers = { Authorization: `Bearer ${accessToken}` };
  const base = `${FILES_API}/${encodeURIComponent(fileId)}/permissions`;

  const list = await fetch(
    `${base}?fields=permissions(id,type,role)&supportsAllDrives=true`,
    { headers, cache: "no-store" },
  );
  if (list.status === 404) {
    return { status: "failed", httpStatus: 404, reason: "Arquivo não encontrado ou sem acesso." };
  }
  if (list.ok) {
    const json = (await list.json()) as { permissions?: Array<{ type: string }> };
    if ((json.permissions ?? []).some((p) => p.type === "anyone")) {
      return { status: "exists" };
    }
  }

  const create = await fetch(`${base}?supportsAllDrives=true`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "anyone", role: "reader", allowFileDiscovery: false }),
    cache: "no-store",
  });
  if (create.ok) return { status: "created" };
  return { status: "failed", httpStatus: create.status, reason: await readReason(create) };
}

/** Remove a permissão "qualquer pessoa com o link". Devolve true se não sobrou permissão. */
export async function disableLinkAccess(
  accessToken: string,
  fileId: string,
): Promise<boolean> {
  const res = await fetch(
    `${FILES_API}/${encodeURIComponent(fileId)}/permissions/anyoneWithLink?supportsAllDrives=true`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    },
  );
  return res.ok || res.status === 404; // 404 = já não existia
}

/** Executa `fn` sobre os itens com no máximo `limit` chamadas simultâneas. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
