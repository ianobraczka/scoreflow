import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { GoogleAuthError, getValidGoogleAccessToken } from "@/lib/google/server";
import {
  disableLinkAccess,
  enableLinkAccess,
  mapLimit,
} from "@/lib/share/drive-permissions";
import { generateShareToken } from "@/lib/share/shared-setlist";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: NO_STORE });

interface Ctx {
  params: { id: string };
}

/**
 * POST /api/setlists/:id/share
 * Ativa (ou sincroniza) o compartilhamento: libera os PDFs da setlist como
 * "qualquer pessoa com o link" no Drive do dono e gera o token público.
 * Idempotente — também é chamado depois de editar uma setlist já compartilhada,
 * para liberar as músicas novas.
 */
export async function POST(_req: Request, { params }: Ctx) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ error: "unauthenticated" }, 401);

  // a RLS garante que só enxergamos setlists do próprio usuário
  const { data: setlist, error: setlistError } = await supabase
    .from("setlists")
    .select("id, share_token")
    .eq("id", params.id)
    .maybeSingle();
  if (setlistError) return json({ error: "internal_error" }, 500);
  if (!setlist) return json({ error: "not_found" }, 404);

  const { data: items } = await supabase
    .from("setlist_items")
    .select("score_id")
    .eq("setlist_id", setlist.id);
  const scoreIds = (items ?? []).map((i) => i.score_id as string);

  const { data: scoreRows } = scoreIds.length
    ? await supabase
        .from("scores")
        .select("id, google_file_id, title")
        .in("id", scoreIds)
    : { data: [] };
  const scores = (scoreRows ?? []) as Array<{
    id: string;
    google_file_id: string;
    title: string;
  }>;

  let accessToken: string;
  try {
    accessToken = (await getValidGoogleAccessToken(user.id)).access_token;
  } catch (err) {
    if (err instanceof GoogleAuthError) {
      return json(
        { error: err.code, message: err.message },
        err.code === "reauth_required" ? 401 : 502,
      );
    }
    console.error("[share:POST] token", err);
    return json({ error: "internal_error" }, 500);
  }

  const results = await mapLimit(scores, 4, async (score) => ({
    score,
    result: await enableLinkAccess(accessToken, score.google_file_id),
  }));

  const failed = results.flatMap(({ score, result }) =>
    result.status === "failed"
      ? [{ scoreId: score.id, title: score.title, reason: result.reason }]
      : [],
  );

  // se NENHUM arquivo pôde ser liberado, o link seria inútil: não ativa
  if (scores.length > 0 && failed.length === scores.length && !setlist.share_token) {
    return json({ error: "drive_share_failed", failed }, 422);
  }

  // guarda quais permissões foram criadas por nós (só essas serão revertidas)
  const createdIds = results.flatMap(({ score, result }) =>
    result.status === "created" ? [score.id] : [],
  );
  if (createdIds.length > 0) {
    await supabase.from("scores").update({ drive_link_shared: true }).in("id", createdIds);
  }

  let token = setlist.share_token as string | null;
  if (!token) {
    token = generateShareToken();
    const { error } = await supabase
      .from("setlists")
      .update({ share_token: token, shared_at: new Date().toISOString() })
      .eq("id", setlist.id);
    if (error) {
      console.error("[share:POST] update", error);
      return json({ error: "internal_error" }, 500);
    }
  }

  return json({ token, failed });
}

/**
 * DELETE /api/setlists/:id/share
 * Revoga o link (imediato) e remove do Drive as permissões públicas criadas pelo
 * ScoreFlow que não são mais necessárias a nenhuma outra setlist compartilhada.
 */
export async function DELETE(_req: Request, { params }: Ctx) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ error: "unauthenticated" }, 401);

  const { data: setlist } = await supabase
    .from("setlists")
    .select("id")
    .eq("id", params.id)
    .maybeSingle();
  if (!setlist) return json({ error: "not_found" }, 404);

  // 1) derruba o link primeiro: a partir daqui ninguém abre mais a página
  const { error: offError } = await supabase
    .from("setlists")
    .update({ share_token: null, shared_at: null })
    .eq("id", setlist.id);
  if (offError) return json({ error: "internal_error" }, 500);

  // 2) quais PDFs liberados por nós ainda são usados por OUTRA setlist compartilhada?
  const { data: stillShared } = await supabase
    .from("setlists")
    .select("id")
    .not("share_token", "is", null);
  const stillSharedIds = (stillShared ?? []).map((s) => s.id as string);

  const keep = new Set<string>();
  if (stillSharedIds.length > 0) {
    const { data: keepItems } = await supabase
      .from("setlist_items")
      .select("score_id")
      .in("setlist_id", stillSharedIds);
    (keepItems ?? []).forEach((i) => keep.add(i.score_id as string));
  }

  const { data: flagged } = await supabase
    .from("scores")
    .select("id, google_file_id")
    .eq("drive_link_shared", true);
  const toRevoke = ((flagged ?? []) as Array<{ id: string; google_file_id: string }>).filter(
    (s) => !keep.has(s.id),
  );
  if (toRevoke.length === 0) return json({ ok: true, revoked: 0, failed: 0 });

  // 3) revoga no Drive (melhor esforço — o link já está desativado)
  let accessToken: string;
  try {
    accessToken = (await getValidGoogleAccessToken(user.id)).access_token;
  } catch {
    return json({ ok: true, revoked: 0, failed: toRevoke.length, reauth: true });
  }

  const outcomes = await mapLimit(toRevoke, 4, async (s) => ({
    id: s.id,
    ok: await disableLinkAccess(accessToken, s.google_file_id),
  }));
  const revokedIds = outcomes.filter((o) => o.ok).map((o) => o.id);
  if (revokedIds.length > 0) {
    await supabase.from("scores").update({ drive_link_shared: false }).in("id", revokedIds);
  }

  return json({
    ok: true,
    revoked: revokedIds.length,
    failed: outcomes.length - revokedIds.length,
  });
}
