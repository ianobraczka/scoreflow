-- =============================================================================
-- ScoreFlow v1 — schema inicial
-- Execute no SQL Editor do Supabase (ou via `supabase db push`).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- scores: partituras indexadas (o PDF continua no Google Drive do usuário)
-- -----------------------------------------------------------------------------
create table public.scores (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  google_file_id text not null,
  title          text not null check (char_length(btrim(title)) between 1 and 300),
  composer       text check (composer is null or char_length(composer) <= 200),
  musical_key    text check (musical_key is null or char_length(musical_key) <= 12),
  bpm            integer check (bpm is null or bpm between 1 and 400),
  tags           text[] not null default '{}',
  created_at     timestamptz not null default now(),
  constraint scores_user_file_unique unique (user_id, google_file_id)
);

create index scores_user_created_idx on public.scores (user_id, created_at desc);
create index scores_tags_idx on public.scores using gin (tags);

-- -----------------------------------------------------------------------------
-- setlists: repertórios / pastas virtuais
-- -----------------------------------------------------------------------------
create table public.setlists (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  description text check (description is null or char_length(description) <= 1000),
  created_at  timestamptz not null default now()
);

create index setlists_user_created_idx on public.setlists (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- setlist_items: relação N:N ordenada
-- A unicidade de posição é DEFERRABLE para permitir reordenar em uma única
-- transação (troca de posições sem violar a constraint no meio do UPDATE).
-- -----------------------------------------------------------------------------
create table public.setlist_items (
  id         uuid primary key default gen_random_uuid(),
  setlist_id uuid not null references public.setlists (id) on delete cascade,
  score_id   uuid not null references public.scores (id) on delete cascade,
  position   integer not null check (position >= 0),
  constraint setlist_items_unique_score unique (setlist_id, score_id),
  constraint setlist_items_unique_position unique (setlist_id, position)
    deferrable initially deferred
);

create index setlist_items_score_idx on public.setlist_items (score_id);

-- -----------------------------------------------------------------------------
-- google_tokens: tokens OAuth do Google (criptografados pela aplicação).
-- RLS ativo SEM policies + sem grants para anon/authenticated:
-- somente o backend (service role / secret key) consegue ler e gravar.
-- -----------------------------------------------------------------------------
create table public.google_tokens (
  user_id                 uuid primary key references auth.users (id) on delete cascade,
  refresh_token           text not null,
  access_token            text,
  access_token_expires_at timestamptz,
  updated_at              timestamptz not null default now()
);

-- =============================================================================
-- Row Level Security
-- =============================================================================
alter table public.scores        enable row level security;
alter table public.setlists      enable row level security;
alter table public.setlist_items enable row level security;
alter table public.google_tokens enable row level security;

-- scores ---------------------------------------------------------------------
create policy "scores: select own" on public.scores
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "scores: insert own" on public.scores
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "scores: update own" on public.scores
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "scores: delete own" on public.scores
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- setlists -------------------------------------------------------------------
create policy "setlists: select own" on public.setlists
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "setlists: insert own" on public.setlists
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "setlists: update own" on public.setlists
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "setlists: delete own" on public.setlists
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- setlist_items: o dono é derivado do setlist (e a partitura também precisa
-- pertencer ao usuário, para impedir referenciar scores de terceiros) ---------
create policy "setlist_items: select own" on public.setlist_items
  for select to authenticated
  using (
    exists (
      select 1 from public.setlists s
      where s.id = setlist_id and s.user_id = (select auth.uid())
    )
  );

create policy "setlist_items: insert own" on public.setlist_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.setlists s
      where s.id = setlist_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.scores sc
      where sc.id = score_id and sc.user_id = (select auth.uid())
    )
  );

create policy "setlist_items: update own" on public.setlist_items
  for update to authenticated
  using (
    exists (
      select 1 from public.setlists s
      where s.id = setlist_id and s.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.setlists s
      where s.id = setlist_id and s.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.scores sc
      where sc.id = score_id and sc.user_id = (select auth.uid())
    )
  );

create policy "setlist_items: delete own" on public.setlist_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.setlists s
      where s.id = setlist_id and s.user_id = (select auth.uid())
    )
  );

-- =============================================================================
-- Grants
-- =============================================================================
revoke all on public.scores, public.setlists, public.setlist_items, public.google_tokens from anon;
revoke all on public.google_tokens from authenticated;
grant select, insert, update, delete on public.scores, public.setlists, public.setlist_items to authenticated;

-- =============================================================================
-- RPCs (SECURITY INVOKER: as policies RLS acima continuam valendo)
-- =============================================================================

-- Adiciona uma partitura ao final do setlist (idempotente).
create or replace function public.add_score_to_setlist(p_setlist_id uuid, p_score_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Trava o setlist para serializar o cálculo da próxima posição.
  -- Se o setlist não for do usuário, a RLS esconde a linha.
  perform 1 from public.setlists where id = p_setlist_id for update;
  if not found then
    raise exception 'Setlist não encontrado' using errcode = 'P0002';
  end if;

  insert into public.setlist_items (setlist_id, score_id, position)
  select p_setlist_id, p_score_id, coalesce(max(si.position) + 1, 0)
  from public.setlist_items si
  where si.setlist_id = p_setlist_id
  on conflict (setlist_id, score_id) do nothing;
end;
$$;

-- Reordena o setlist inteiro a partir da lista ordenada de setlist_items.id.
create or replace function public.reorder_setlist(p_setlist_id uuid, p_item_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_total   integer;
  v_updated integer;
begin
  perform 1 from public.setlists where id = p_setlist_id for update;
  if not found then
    raise exception 'Setlist não encontrado' using errcode = 'P0002';
  end if;

  select count(*) into v_total from public.setlist_items where setlist_id = p_setlist_id;
  if v_total <> coalesce(array_length(p_item_ids, 1), 0) then
    raise exception 'A lista de itens não corresponde ao setlist' using errcode = '22023';
  end if;

  update public.setlist_items si
  set position = o.ord - 1
  from unnest(p_item_ids) with ordinality as o (item_id, ord)
  where si.id = o.item_id and si.setlist_id = p_setlist_id;

  get diagnostics v_updated = row_count;
  if v_updated <> v_total then
    raise exception 'A lista de itens não corresponde ao setlist' using errcode = '22023';
  end if;
end;
$$;

revoke execute on function public.add_score_to_setlist(uuid, uuid) from public, anon;
revoke execute on function public.reorder_setlist(uuid, uuid[]) from public, anon;
grant execute on function public.add_score_to_setlist(uuid, uuid) to authenticated;
grant execute on function public.reorder_setlist(uuid, uuid[]) to authenticated;
