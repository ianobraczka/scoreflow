# ScoreFlow

Web app responsivo (mobile / iPad / desktop) para organizar e ler partituras em PDF
**que continuam no Google Drive do usuário**.

Stack: Next.js 14 (App Router) · TypeScript · Tailwind · shadcn/ui (Radix) · Supabase (Postgres + Auth Google) ·
Google Picker + Drive API v3 (`drive.file`) · `react-pdf`.

## Como funciona

```
Login Google (Supabase) ──► /auth/callback ──► guarda provider_refresh_token (tabela google_tokens, só service_role)
                                   │
Browser ── GET /api/google/token ──┴─► valida sessão Supabase → devolve access_token do Google (renova se expirou)
   │
   ├─ Google Picker (access_token) ─► usuário escolhe PDFs ─► salva só metadados em `scores`
   └─ Viewer: fetch https://www.googleapis.com/drive/v3/files/{id}?alt=media (Bearer) ─► react-pdf
```

Nenhum PDF passa pelo nosso servidor.

## 1. Pré-requisitos

- Node 18.18+ (o repositório tem `.nvmrc` = 20)
- Conta no [Supabase](https://supabase.com) e no [Google Cloud Console](https://console.cloud.google.com)

```bash
nvm use            # Node 20
npm install        # também copia o worker do pdf.js para public/
cp .env.example .env.local
```

## 2. Supabase

1. Crie um projeto.
2. **SQL Editor** → cole e execute `supabase/schema.sql` (tabelas, RLS, função de reordenação).
   Projeto criado antes do recurso de compartilhamento? Execute só `supabase/share-migration.sql`.
3. **Project Settings → API**: copie `Project URL`, `anon public` e `service_role` para o `.env.local`.
4. **Authentication → Providers → Google**: habilite e informe o *Client ID* e *Client Secret* do passo 3.
5. **Authentication → URL Configuration**
   - Site URL: `http://localhost:3000`
   - Redirect URLs: `http://localhost:3000/auth/callback` (adicione também a URL de produção depois)

## 3. Google Cloud Console

1. Crie/seleciona um projeto. Anote o **Project number** (Dashboard → Project info) → `NEXT_PUBLIC_GOOGLE_APP_ID`.
2. **APIs & Services → Library**: habilite **Google Drive API** e **Google Picker API**.
3. **OAuth consent screen**
   - Tipo *External*; adicione seu e-mail em *Test users* enquanto estiver em modo *Testing*.
   - **Scopes**: `.../auth/userinfo.email`, `.../auth/userinfo.profile` e `https://www.googleapis.com/auth/drive.file`.
4. **Credentials → Create credentials → OAuth client ID → Web application**
   - *Authorized JavaScript origins*: `http://localhost:3000`
   - *Authorized redirect URIs*: `https://<SEU-PROJECT-REF>.supabase.co/auth/v1/callback`
   - Copie *Client ID* e *Client secret* → `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
     (e também no provider Google do Supabase).
5. **Credentials → Create credentials → API key** → `NEXT_PUBLIC_GOOGLE_API_KEY`.
   Restrinja: *Application restrictions* = HTTP referrers (`http://localhost:3000/*` e seu domínio) e
   *API restrictions* = Google Picker API.

## 4. Variáveis de ambiente (`.env.local`)

| Variável | Onde obter | Exposta ao browser? |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | URL do app (`http://localhost:3000`) | sim |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API → Project URL | sim |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Settings → API → anon public | sim |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → service_role | **não** (só servidor) |
| `GOOGLE_CLIENT_ID` | Google Cloud → Credentials → OAuth client | não |
| `GOOGLE_CLIENT_SECRET` | Google Cloud → Credentials → OAuth client | **não** |
| `NEXT_PUBLIC_GOOGLE_API_KEY` | Google Cloud → Credentials → API key | sim (restrinja por referrer) |
| `NEXT_PUBLIC_GOOGLE_APP_ID` | Google Cloud → Project number | sim |
| `GOOGLE_TOKEN_ENCRYPTION_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` (não troque em produção) | **não** |
| `NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL` | E-mail de contato exibido em `/privacy` | sim |

## 5. Rodar

```bash
npm run dev     # http://localhost:3000
```

## Rotas

| Rota | Tela |
| --- | --- |
| `/login` | Login com Google (sem topbar) |
| `/` | Minhas Setlists (busca, cards, menu offline / duplicar / excluir) |
| `/setlists/new` | Nova setlist (`?from=<id>` duplica uma existente) |
| `/setlists/[id]` | Detalhe: lista numerada e botão Modo Palco |
| `/setlists/[id]/edit` | Editar setlist |
| `/s/[token]` | Setlist recebida por link/QR: prévia + "Salvar cópia no meu dashboard" |
| `/play/[scoreId]?setlistId=...` | Leitor / Modo Palco |

Rotas privadas redirecionam para `/login` e voltam à rota original após o login (cookie `sf_next`).
A tela de Biblioteca separada foi removida: PDFs entram direto na setlist pelo Google Picker. Tom, compositor, BPM e
tags de cada música são editados pelo lápis na lista do detalhe da setlist.

## Compartilhar setlist (link / QR code)

No detalhe da setlist, **Compartilhar** gera um link `/s/<token>` e um QR code.

- **Dono**: ao ativar, o ScoreFlow define os PDFs da setlist como *"qualquer pessoa com o link" (leitura)* no
  Drive — com `drive.file`, é isso que permite ao app do amigo autorizá-los no Picker. Só as permissões criadas pelo
  próprio app são revertidas (coluna `scores.drive_link_shared`); arquivos que já eram públicos nunca são alterados.
  **Parar de compartilhar** invalida o link na hora e remove essas permissões (a menos que outra setlist compartilhada
  ainda use o PDF). Excluir uma setlist compartilhada faz o mesmo. Reativar gera um token novo.
- **Amigo**: abre o link (faz login com Google se precisar), vê a prévia e clica em *Salvar cópia*. O Google Picker abre
  já filtrado nos arquivos da setlist para ele autorizá-los; depois é criada uma setlist **independente** no dashboard
  dele (com tom/compositor/BPM/tags). Se ele pular algum arquivo, o leitor oferece "Autorizar acesso ao arquivo".
- **Segurança**: token aleatório de 144 bits; a página lê a setlist no servidor (service_role) só pelo token e expõe
  apenas título/compositor/tom/BPM/tags e o id do arquivo no Drive — nunca e-mail nem ids internos. A RLS continua
  "somente o dono". A página usa `noindex` e `<meta name="referrer" content="no-referrer">`.
- Limitação: arquivos dos quais você não é dono (ou que o Workspace proíbe compartilhar publicamente) não podem ser
  liberados; o app avisa quais foram.

## Tema

Claro/escuro via `next-themes` (classe `dark`, padrão = sistema). Tokens em `src/app/globals.css`;
accent sky-500 (claro) / sky-400 (escuro).

## Atalhos do leitor

| Ação | Teclado | Toque |
| --- | --- | --- |
| Próxima / anterior página | `→` `PageDown` `Espaço` / `←` `PageUp` `Shift+Espaço` | tocar 28% direito / esquerdo, ou deslizar |
| Na última página, avançar | pula para a 1ª página da próxima música | idem |
| Mostrar/ocultar topbar e rodapé | `H` | tocar no centro |
| Inverter cores da folha | `I` | botão "Inverter Cores" |
| Zoom | `+` `-` `0`, `Ctrl`+roda | pinça |
| Próxima / anterior música (setlist) | `]` `[` | botões do rodapé |
| Tela cheia | `F` | botão na barra |
| Voltar | `Esc` | seta de voltar |

## Offline

"Deixar disponível offline" (menu do card) baixa os PDFs da setlist para o IndexedDB (`scoreflow-offline`) e salva
a lista de músicas. O leitor usa o IndexedDB antes do Drive e, sem rede, monta a fila a partir do cache.
Limite atual: não há service worker; a página precisa já estar carregada (ou ser aberta com rede) para o app
iniciar. Para abrir o app 100% sem rede, o próximo passo é transformá-lo em PWA.

## Notas e limitações da v1

- **Escopo `drive.file`**: o app só enxerga arquivos escolhidos no Picker por este mesmo projeto OAuth.
  Se um PDF for movido para a lixeira / tiver o acesso revogado, o leitor mostra uma mensagem e permite reimportar.
- **Pastas**: no Picker é possível *navegar* por pastas, mas com `drive.file` selecionar uma pasta não concede acesso aos
  arquivos dentro dela — por isso a seleção é por arquivo (multi-seleção habilitada).
- `google_tokens` guarda o refresh token com RLS ligado e **sem policies** (inacessível pela anon key); só as rotas de
  servidor com `service_role` leem/gravam. Considere criptografar essas colunas (ex.: Supabase Vault) em produção.
- O app em modo *Testing* no Google emite refresh tokens que expiram em 7 dias; publique o consent screen
  (ou verifique o app) para uso real. Quando o refresh falha, a UI oferece **Reconectar Google**.
- O worker do pdf.js é copiado para `public/pdf.worker.min.mjs` (script `scripts/copy-pdf-worker.mjs`); não versionado.
- Possíveis próximos passos: PWA com service worker (abrir o app sem rede), anotações, pré-carregamento da próxima música, importar via pasta
  com `drive.readonly`, busca full-text no Postgres.
