# ScoreFlow

Web app responsivo (celular, iPad e desktop) para organizar e ler partituras em PDF que **continuam no Google Drive do usuário**.

- **Stack:** Next.js 16 (App Router, Turbopack, Cache Components) · TypeScript · Tailwind CSS v4 · shadcn/ui (Base UI) · Lucide
- **Backend:** Supabase (Postgres + RLS + Auth com Google)
- **Google:** Picker API + Drive API v3 (escopo `drive.file`)
- **PDF:** `react-pdf` / `pdfjs-dist`

## Como funciona

1. O login é feito só com Google, via Supabase, pedindo `email profile drive.file` com `access_type=offline` e `prompt=consent`.
2. Em `/auth/callback`, o `provider_refresh_token`, que o Supabase **não persiste**, é criptografado com AES-256-GCM e salvo na tabela `google_tokens`. Essa tabela não tem policies nem grants, então só o servidor consegue lê-la.
3. `GET /api/google/token` valida a sessão do Supabase e devolve um `access_token` do Google válido, renovando pelo refresh token quando necessário.
4. O Google Picker usa esse token. Os PDFs escolhidos ficam autorizados para o app (`drive.file`), e só os metadados são salvos em `scores`.
5. O leitor baixa o PDF direto de `googleapis.com/drive/v3/files/{id}?alt=media` com o Bearer token e o renderiza no navegador. O arquivo nunca passa pelo nosso servidor.

## Estrutura

```
supabase/migrations/20261210000000_init.sql   # tabelas, RLS, grants e RPCs
src/
  proxy.ts                                    # (antigo middleware) sessão + proteção de rotas
  app/
    login/page.tsx                            # tela de login
    auth/callback/route.ts                    # troca o code pela sessão e salva os tokens Google
    api/google/token/route.ts                 # access_token válido para o front
    (app)/layout.tsx                          # shell autenticado (sidebar / tab bar)
    (app)/library/page.tsx                    # biblioteca
    (app)/setlists/page.tsx                   # lista de setlists
    (app)/setlists/[id]/page.tsx              # setlist (reordenação por arrastar)
    play/[scoreId]/page.tsx                   # leitor em tela cheia (?setlist=<id>)
  components/
    app-shell.tsx, providers.tsx, confirm-dialog.tsx
    auth/        login-panel, google-sign-in-button
    library/     library-provider (estado + mutações), library-view, score-card,
                 edit-score-dialog, add-to-setlists-dialog, import-drive-button
    setlists/    setlists-view, setlist-detail-view, setlist-form-dialog, add-scores-dialog
    viewer/      score-viewer (gestos, teclado, barra), pdf-stage (react-pdf), use-stage-device
    ui/          componentes shadcn
  lib/
    supabase/    client, server, admin (secret key), proxy
    google/      sign-in, access-token, picker, drive, tokens (server), token-crypto (server)
    database.types.ts, types.ts, music.ts, errors.ts
```

## Configuração

### 1. Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, cole e rode `supabase/migrations/20261210000000_init.sql`.
3. Em **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` (depois, o domínio de produção)
   - **Redirect URLs:** `http://localhost:3000/auth/callback` e `https://SEU-DOMINIO/auth/callback`
4. Em **Authentication → Sign In / Providers → Google**, ative o provider e cole o Client ID e o Client Secret (passo 2). Desative os outros métodos de login, como e-mail.

### 2. Google Cloud Console

1. Crie (ou escolha) um projeto e ative a **Google Drive API** e a **Google Picker API** em *APIs & Services → Library*.
2. **OAuth consent screen / Google Auth Platform:**
   - Escopos: `.../auth/userinfo.email`, `.../auth/userinfo.profile`, `.../auth/drive.file`
   - Enquanto o app estiver em modo **Testing**, adicione seu e-mail como *test user*. Nesse modo, o Google **expira refresh tokens em 7 dias**. Publique o app para que isso não aconteça.
3. **Credentials → Create credentials → OAuth client ID → Web application:**
   - *Authorized JavaScript origins:* `http://localhost:3000`, `https://SEU-DOMINIO`
   - *Authorized redirect URIs:* `https://<project-ref>.supabase.co/auth/v1/callback`
   - Use esse Client ID e esse Secret no Supabase **e** no `.env.local`.
4. **Credentials → Create credentials → API key:** restrinja à *Google Picker API* e a *HTTP referrers* `http://localhost:3000/*` e `https://SEU-DOMINIO/*`.
5. Pegue o **Project number** (só dígitos) no *Dashboard / Project settings*. Ele vai em `NEXT_PUBLIC_GOOGLE_APP_ID`. Sem ele, o `drive.file` não libera os arquivos escolhidos no Picker.

### 3. Variáveis de ambiente

```bash
cp .env.example .env.local
```

| Variável | Onde encontrar |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API (Project URL) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → API Keys → Publishable key (ou a `anon` legada) |
| `SUPABASE_SECRET_KEY` | Supabase → API Keys → Secret key (ou a `service_role` legada). **Só no servidor.** |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | OAuth Client do passo 2.3 (o mesmo configurado no Supabase) |
| `NEXT_PUBLIC_GOOGLE_API_KEY` | API key do passo 2.4 |
| `NEXT_PUBLIC_GOOGLE_APP_ID` | Project number do passo 2.5 |
| `GOOGLE_TOKEN_ENCRYPTION_KEY` | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |

### 4. Rodar

```bash
npm install
npm run dev      # http://localhost:3000
```

## Modo palco (leitor)

| Ação | Toque | Teclado / pedal |
| --- | --- | --- |
| Próxima página | Tocar no terço direito ou deslizar para a esquerda | `→`, `PageDown`, `↓`, `Espaço`, `Enter` |
| Página anterior | Tocar no terço esquerdo ou deslizar para a direita | `←`, `PageUp`, `↑`, `Shift+Espaço` |
| Mostrar/ocultar barra | Tocar no centro | — |
| Zoom | Pinça; botões na barra | `+` `-` `0`, `Ctrl + roda` |
| Próxima / anterior música (setlist) | Botões na barra, ou avançar duas vezes na última página | `N` / `P` |
| Tela cheia / sair | Botões na barra | `F` / `Esc` |

- `↓`, `PageDown` e `Espaço` primeiro **rolam** a página ampliada e só viram a página quando chegam ao fim. Isso funciona bem com pedais Bluetooth.
- A página anterior e a seguinte ficam pré-renderizadas, e em setlists o PDF da próxima música é baixado antes, para trocas instantâneas.
- A tela fica acesa enquanto o leitor está aberto (Wake Lock), e o **modo noturno** inverte as cores da partitura.
- No iPad, use *Compartilhar → Adicionar à Tela de Início* para abrir em tela cheia (`display: standalone`).

## Limitações conhecidas da v1

- Com `drive.file`, **escolher uma pasta** no Picker não dá acesso aos PDFs dentro dela. Por isso, o Picker navega pelas pastas, mas seleciona apenas PDFs (com seleção múltipla).
- O Google Picker tem suporte limitado em navegadores de celular. Se ele falhar no telefone, importe pelo desktop ou pelo iPad e leia em qualquer dispositivo.
- Os PDFs ficam em cache só na memória da aba. Modo offline (Service Worker) é um bom próximo passo.
