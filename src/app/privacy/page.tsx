import Link from "next/link";
import { ArrowLeft, Music2 } from "lucide-react";

export const metadata = {
  title: "Política de Privacidade",
  description: "Como o ScoreFlow trata seus dados e os arquivos do seu Google Drive.",
};

const LAST_UPDATED = "22 de dezembro de 2026";
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  );
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-4">
      {children}
    </a>
  );
}

function Contact() {
  return CONTACT_EMAIL ? (
    <a href={`mailto:${CONTACT_EMAIL}`} className="text-foreground underline underline-offset-4">
      {CONTACT_EMAIL}
    </a>
  ) : (
    <>o e-mail de suporte exibido na tela de login do Google</>
  );
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 pb-safe pt-safe">
      <div className="py-8 sm:py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Voltar ao ScoreFlow
        </Link>

        <header className="mt-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Music2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Política de Privacidade</h1>
            <p className="text-sm text-muted-foreground">Última atualização: {LAST_UPDATED}</p>
          </div>
        </header>

        <div className="mt-8 space-y-8">
          <Section title="Resumo">
            <p>
              O ScoreFlow organiza e exibe partituras em PDF que <strong className="text-foreground">continuam
              no seu Google Drive</strong>. Guardamos apenas as informações necessárias para organizar sua
              biblioteca (como título, tom e setlists). Não vendemos seus dados, não os usamos para
              publicidade e não copiamos seus PDFs para os nossos servidores.
            </p>
          </Section>

          <Section title="Dados que coletamos">
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-foreground">Conta Google:</strong> nome, e-mail, foto de perfil e o
                identificador da conta, recebidos quando você entra com o Google.
              </li>
              <li>
                <strong className="text-foreground">Tokens de acesso do Google:</strong> usados para abrir os
                PDFs que você escolheu. Ficam no banco de dados criptografados (AES-256-GCM) e só o
                servidor do ScoreFlow consegue lê-los.
              </li>
              <li>
                <strong className="text-foreground">Sua biblioteca:</strong> o identificador de cada arquivo do
                Drive que você importou e os dados que você digitar (título, compositor, tom, BPM, tags),
                além das setlists e da ordem das músicas.
              </li>
              <li>
                <strong className="text-foreground">Dados técnicos:</strong> cookies de sessão necessários para
                manter você conectado e registros técnicos (como endereço IP) gerados automaticamente
                pelos nossos provedores de infraestrutura.
              </li>
            </ul>
          </Section>

          <Section title="Acesso ao seu Google Drive">
            <p>
              O ScoreFlow pede apenas a permissão <code className="rounded bg-muted px-1 py-0.5 text-foreground">drive.file</code>,
              que dá acesso <strong className="text-foreground">somente aos arquivos que você seleciona</strong> no
              seletor do Google. Não conseguimos ver, listar nem alterar os outros arquivos do seu Drive.
            </p>
            <p>
              Ao abrir uma partitura, o PDF é baixado diretamente do Google para o seu navegador. Ele não
              passa pelos nossos servidores nem fica armazenado neles. Se você usar o modo offline, uma
              cópia dos PDFs fica guardada apenas no armazenamento do navegador do seu aparelho, até
              você removê-la.
            </p>
            <p>
              O ScoreFlow só altera as permissões de um arquivo no Drive quando você ativa o
              compartilhamento de uma setlist (veja abaixo).
            </p>
          </Section>

          <Section title="Uso limitado dos dados do Google">
            <p>
              O uso e a transferência, para qualquer outro aplicativo, de informações recebidas das APIs
              do Google seguem a{" "}
              <ExternalLink href="https://developers.google.com/terms/api-services-user-data-policy">
                Política de Dados do Usuário dos Serviços de API do Google
              </ExternalLink>
              , incluindo os requisitos de Uso Limitado. Usamos esses dados apenas para oferecer as
              funções do ScoreFlow que você vê no app. Não os vendemos, não os usamos para publicidade e
              não os usamos para treinar modelos de inteligência artificial.
            </p>
          </Section>

          <Section title="Compartilhamento de setlists">
            <p>O compartilhamento é sempre opcional e iniciado por você. Ao ativá-lo para uma setlist:</p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                Quem tiver o link vê o nome e a descrição da setlist, os dados das músicas (título,
                compositor, tom, BPM, tags) e o seu nome. Seu e-mail nunca é exibido.
              </li>
              <li>
                Os PDFs da setlist passam a ter acesso <strong className="text-foreground">“qualquer pessoa com o
                link”</strong> no seu Google Drive. Qualquer pessoa com o link pode abrir e baixar esses
                arquivos.
              </li>
              <li>
                Ao parar de compartilhar, o link deixa de funcionar e removemos as permissões que o
                ScoreFlow criou. Não temos como apagar cópias que alguém já tenha baixado.
              </li>
            </ul>
          </Section>

          <Section title="Com quem os dados são compartilhados">
            <p>Não vendemos nem alugamos dados pessoais. Eles são tratados apenas pelos serviços que fazem o ScoreFlow funcionar:</p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-foreground">Supabase</strong>: banco de dados e autenticação.
              </li>
              <li>
                <strong className="text-foreground">Google</strong>: login e acesso aos arquivos do Drive que você
                escolheu.
              </li>
              <li>
                <strong className="text-foreground">Provedor de hospedagem</strong> do site, que executa o
                aplicativo.
              </li>
            </ul>
            <p>Também podemos divulgar dados quando exigido por lei ou ordem judicial.</p>
          </Section>

          <Section title="Segurança">
            <p>
              A comunicação usa HTTPS. No banco de dados, regras de acesso por linha garantem que cada
              conta só consiga ler os próprios dados, e os tokens do Google são guardados criptografados.
              Nenhum sistema é totalmente imune a falhas, mas revisamos essas proteções continuamente.
            </p>
          </Section>

          <Section title="Retenção e exclusão">
            <p>
              Mantemos seus dados enquanto sua conta existir. Você pode, a qualquer momento:
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                Remover partituras e setlists dentro do app. Isso apaga esses registros, mas não apaga
                os arquivos do seu Drive.
              </li>
              <li>
                Revogar o acesso do ScoreFlow à sua conta Google em{" "}
                <ExternalLink href="https://myaccount.google.com/connections">
                  myaccount.google.com/connections
                </ExternalLink>
                .
              </li>
              <li>
                Pedir a exclusão completa da sua conta escrevendo para <Contact />. Apagamos todos os seus
                dados (biblioteca, setlists e tokens) em até 30 dias.
              </li>
            </ul>
          </Section>

          <Section title="Seus direitos">
            <p>
              Nos termos da Lei Geral de Proteção de Dados (LGPD), você pode pedir confirmação de que
              tratamos seus dados, acesso, correção, portabilidade e exclusão, além de revogar seu
              consentimento. Para isso, entre em contato pelo e-mail abaixo.
            </p>
          </Section>

          <Section title="Crianças">
            <p>
              O ScoreFlow não é direcionado a menores de 13 anos e não coleta intencionalmente dados
              de crianças.
            </p>
          </Section>

          <Section title="Alterações nesta política">
            <p>
              Se esta política mudar, atualizaremos a data no topo desta página. Mudanças relevantes
              serão avisadas dentro do app.
            </p>
          </Section>

          <Section title="Contato">
            <p>
              Dúvidas ou pedidos sobre privacidade: <Contact />.
            </p>
          </Section>
        </div>
      </div>
    </main>
  );
}
