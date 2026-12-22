-- =====================================================================
-- ScoreFlow — migração: compartilhamento de setlists por link / QR code
-- Execute no Supabase: Dashboard > SQL Editor > New query > Run
-- Seguro para rodar mais de uma vez.
-- =====================================================================

-- Token público (aleatório, 144 bits) que identifica a setlist compartilhada.
-- NULL = não compartilhada. Revogar o link = voltar para NULL; ativar de novo
-- gera um token novo (o link antigo nunca volta a funcionar).
alter table public.setlists
  add column if not exists share_token text,
  add column if not exists shared_at   timestamptz;

create unique index if not exists setlists_share_token_key
  on public.setlists (share_token)
  where share_token is not null;

-- Marca os PDFs cuja permissão "qualquer pessoa com o link" foi criada PELO
-- ScoreFlow. Só esses são revertidos ao parar de compartilhar: se o arquivo já
-- era público antes, nunca mexemos nele.
alter table public.scores
  add column if not exists drive_link_shared boolean not null default false;

-- Obs.: o visitante NÃO lê estas tabelas diretamente. A página /s/[token] busca
-- a setlist no servidor (service_role) pelo token, então as policies de RLS
-- continuam "somente o dono".
