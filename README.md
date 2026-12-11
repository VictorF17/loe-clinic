# Loê Clinic

Site independente da Loê, com página institucional e área privada de briefing.
O código usa D1 para usuários/briefings e R2 privado para anexos, por bindings
Cloudflare. O Supabase foi retirado do runtime e das dependências. Consulte o
estado da virada em [migração](docs/migracao-cloudflare.md): R2 já foi ativado,
o bucket foi criado e esta versão está publicada e validada em produção.
Validado com Node.js 22.20.0 e npm 10.9.3.

## Continuar em outro computador

Clone `https://github.com/VictorF17/loe-clinic.git` e use a branch `main`.
Execute `npm ci`, copie `.env.example` para `.env.local` e configure um
`SESSION_SECRET` próprio para desenvolvimento. Depois siga os comandos locais
abaixo. Segredos, estado local D1/R2 e credenciais Cloudflare não são versionados.
Para publicar, autentique o Wrangler na conta SamJoE (`npx wrangler login`).

A proposta visual da cliente está em [previews/loe-clinic-previa.html](previews/loe-clinic-previa.html).
Abra o arquivo diretamente no navegador. É uma prévia independente, com botão
de contato contextual e espaços para selecionar fotos e vídeo; não integra o
site publicado. A fonte dos títulos ainda é provisória, até recebermos a Logam.

## Desenvolvimento

```powershell
npm ci
npm run db:migrate
npm run db:seed:local
npm run dev
```

`npm run dev` e `dev:vinext` executam no ambiente Cloudflare. As variáveis locais estão
em `.env.local`, que não deve ser versionado. Copie os nomes de `.env.example`.
D1/R2 locais são emulados em `.wrangler/state`; não usam o banco de produção.

## Verificar e publicar na Cloudflare

Execute nesta pasta, nunca na raiz do boilerplate:

```powershell
npm test
npm run typecheck
npm run build:vinext
npm run start:vinext -- --ip 127.0.0.1 --port 38879
```

Em outro terminal:

```powershell
npm run smoke -- http://127.0.0.1:38879
```

Para testar ativação, senha scrypt, sessão, salvamento, especificação e anexos
com um usuário fictício, prepare o banco **local** antes de iniciar a prévia:

```powershell
npm run db:seed:local -- --test-user
node scripts/test-local-briefing.mjs http://127.0.0.1:38879
```

Esse teste aceita somente loopback e não opera no banco de produção.

Com a conta SamJoE autenticada, R2 ativo, o bucket
`loe-clinic-briefing-assets` criado e os testes aprovados:

```powershell
npm run cf:secrets
npm run db:migrate:remote
npm run deploy:vinext -- --skip-build --dry-run
npm run deploy:vinext -- --skip-build
npm run smoke -- https://loe-clinic.victor-conceicao.workers.dev
```

`cf:secrets` lê o `SESSION_SECRET` e segredos opcionais de e-mail do ambiente/`.env.local` e
envia por stdin ao Wrangler. Não transfere `VERCEL_OIDC_TOKEN`. Antes de ativar
Resend, configure também o provedor em `wrangler.jsonc`; o padrão é `noop`, com
entrega manual de links de primeiro acesso.

O endereço em `SITE_URL` no `wrangler.jsonc` deve representar a instalação
publicada. Depois de conectar o domínio, altere-o para
`https://loeclinic.com.br`, compile e publique novamente. O script
`user:authorize` usa `SITE_URL` do ambiente/`.env.local`; atualize-o também
quando gerar links para o domínio oficial.

`npm run build` compila o Worker; `npm run start` inicia sua prévia local.
Não remover o projeto Vercel até concluir a validação da migração.

`npm run user:authorize` agora lista e gerencia os usuários no D1 remoto pela
autenticação Wrangler/API Cloudflare. `--link`, `--reset` e `--remove` mantêm
as operações existentes. O script `migrate-from-supabase.mjs` é uma ferramenta
de importação única: não é importado pelo site e bloqueia a reimportação após
uma cópia concluída, para não sobrescrever dados novos no D1.

## Domínio e e-mail

Consulte [o inventário DNS e o plano de migração](docs/migracao-cloudflare.md).
O e-mail `contato@loeclinic.com.br` permanece na Hostinger. Não trocar os
nameservers sem comparar a zona completa e preservar os registros de e-mail.

O smoke test valida acesso público, imagens, bloqueio de rotas privadas e
sessão inválida. Também envia uma tentativa de login com endereço fictício
reservado, sem criar usuários nem alterar dados, e confere localmente que o
redirecionamento `www` preserva os tokens de ativação.
O teste autenticado separado usa exclusivamente o usuário de desenvolvimento
criado no D1 local. O smoke público (`npm run smoke`) não cria usuários nem altera dados.

Para verificar também o fluxo autenticado em produção, com a sessão Wrangler
válida, execute `node scripts/test-production-briefing.mjs`. Esse comando cria
uma conta temporária aleatória apenas no D1 da Loê, testa o Worker publicado e
remove a conta e seus dados ao final. Não usa senhas de clientes.

Para mudar a titularidade futuramente, será necessário publicar em outra
conta, configurar os segredos lá e planejar a transferência da zona/domínios.
O Worker não muda automaticamente de conta junto com o domínio.
