-- =====================================================================
-- ScoreFlow — schema v1
-- Execute no Supabase: Dashboard > SQL Editor > New query > Run
-- Idempotente o bastante para rodar em um projeto novo.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. scores — partituras indexadas (apenas metadados; o PDF fica no Drive)
-- ---------------------------------------------------------------------
create table public.scores (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid()
                   references auth.users (id) on delete cascade,
  google_file_id text not null,
  title          text not null,
  composer       text,
  musical_key    text,                       -- ex.: "Cm", "G"
  bpm            integer check (bpm is null or (bpm > 0 and bpm <= 400)),
  tags           text[] not null default '{}',
  -- true quando o ScoreFlow criou a permissão "qualquer pessoa com o link" no Drive
  drive_link_shared boolean not null default false,
  created_at     timestamptz not null default now(),
  -- evita importar o mesmo arquivo do Drive duas vezes
  constraint scores_user_file_unique unique (user_id, google_file_id)
);

create index scores_user_created_idx on public.scores (user_id, created_at desc);
create index scores_tags_gin_idx     on public.scores using gin (tags);

-- ---------------------------------------------------------------------
-- 2. setlists — repertórios (pastas virtuais)
-- ---------------------------------------------------------------------
create table public.setlists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
                references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) > 0),
  description text,
  -- compartilhamento por link/QR: token aleatório, NULL = não compartilhada
  share_token text,
  shared_at   timestamptz,
  created_at  timestamptz not null default now()
);

create index setlists_user_idx on public.setlists (user_id, created_at);
create unique index setlists_share_token_key
  on public.setlists (share_token) where share_token is not null;

-- ---------------------------------------------------------------------
-- 3. setlist_items — relação N:N ordenada
-- ---------------------------------------------------------------------
create table public.setlist_items (
  id         uuid primary key default gen_random_uuid(),
  setlist_id uuid not null references public.setlists (id) on delete cascade,
  score_id   uuid not null references public.scores (id)   on delete cascade,
  position   integer not null,
  -- a mesma música não aparece duas vezes no mesmo repertório
  constraint setlist_items_unique unique (setlist_id, score_id)
);

-- (sem UNIQUE em position de propósito: facilita reordenação em lote)
create index setlist_items_setlist_pos_idx on public.setlist_items (setlist_id, position);
create index setlist_items_score_idx       on public.setlist_items (score_id);

-- ---------------------------------------------------------------------
-- 4. google_tokens — armazena o refresh token do Google (SOMENTE servidor)
--    O Supabase só entrega `provider_refresh_token` uma vez, no callback
--    do login. Guardamos aqui para renovar o access_token depois.
--    RLS ligado SEM nenhuma policy + REVOKE => inacessível via anon key /
--    sessão do usuário. Só a service_role (rotas de API) enxerga.
-- ---------------------------------------------------------------------
create table public.google_tokens (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  access_token  text,
  refresh_token text,
  expires_at    timestamptz,
  updated_at    timestamptz not null default now()
);

alter table public.google_tokens enable row level security;
revoke all on public.google_tokens from anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Row Level Security
-- ---------------------------------------------------------------------
alter table public.scores        enable row level security;
alter table public.setlists      enable row level security;
alter table public.setlist_items enable row level security;

-- scores ---------------------------------------------------------------
create policy "scores_select_own" on public.scores
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "scores_insert_own" on public.scores
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "scores_update_own" on public.scores
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "scores_delete_own" on public.scores
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- setlists -------------------------------------------------------------
create policy "setlists_select_own" on public.setlists
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "setlists_insert_own" on public.setlists
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "setlists_update_own" on public.setlists
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "setlists_delete_own" on public.setlists
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- setlist_items (não tem user_id: herda a posse do setlist) ------------
create policy "setlist_items_select_own" on public.setlist_items
  for select to authenticated
  using (exists (
    select 1 from public.setlists s
    where s.id = setlist_items.setlist_id
      and s.user_id = (select auth.uid())
  ));

create policy "setlist_items_insert_own" on public.setlist_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.setlists s
      where s.id = setlist_items.setlist_id
        and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.scores sc
      where sc.id = setlist_items.score_id
        and sc.user_id = (select auth.uid())
    )
  );

create policy "setlist_items_update_own" on public.setlist_items
  for update to authenticated
  using (exists (
    select 1 from public.setlists s
    where s.id = setlist_items.setlist_id
      and s.user_id = (select auth.uid())
  ))
  with check (
    exists (
      select 1 from public.setlists s
      where s.id = setlist_items.setlist_id
        and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.scores sc
      where sc.id = setlist_items.score_id
        and sc.user_id = (select auth.uid())
    )
  );

create policy "setlist_items_delete_own" on public.setlist_items
  for delete to authenticated
  using (exists (
    select 1 from public.setlists s
    where s.id = setlist_items.setlist_id
      and s.user_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------
-- 6. Reordenação em lote (SECURITY INVOKER => respeita RLS)
--    Recebe os ids dos itens na nova ordem e regrava `position` (0..n-1).
-- ---------------------------------------------------------------------
create or replace function public.reorder_setlist_items(
  p_setlist_id uuid,
  p_item_ids   uuid[]
)
returns void
language sql
security invoker
set search_path = public
as $$
  update public.setlist_items si
     set position = t.ord - 1
    from unnest(p_item_ids) with ordinality as t(id, ord)
   where si.id = t.id
     and si.setlist_id = p_setlist_id;
$$;

grant execute on function public.reorder_setlist_items(uuid, uuid[]) to authenticated;
