# Migração Loê Clinic — Vercel para Cloudflare

## Correção de origem oficial — 11/12/2026

A origem oficial passa a ser `https://www.loeclinic.com.br` em `SITE_URL`,
canonical, Open Graph e sitemap. Removido o redirecionamento 308 do proxy de
`www` para o domínio sem `www`; mantida a autenticação do briefing. O smoke
agora exige respostas diretas, preservação dos caminhos e acesso a URLs com
parâmetros. Esta correção é apenas de aplicação: não altera DNS, nameservers
ou e-mail. O levantamento abaixo é histórico e antecede esta correção.

Levantamento em 03/12/2026. Repositório correto: `VictorF17/loe-clinic`,
checkout `E:\ProjetoSite\clients\loe-clinic\site`. A raiz `ProjetoSite` é
outro projeto e não deve ser publicada como Loê.

## Mudança de escopo: retirada do Supabase

O usuário solicitou que a Loê deixe de usar Supabase. Destino: D1 exclusivo
`loe-clinic-db` (`4db094c9-01f0-488d-9ae8-b1cb910f7569`), binding `DB`, e
bucket R2 privado `loe-clinic-briefing-assets`, binding `BRIEFING_ASSETS`.

A cópia para D1 foi executada e conferida: 2 usuários, 0 briefings, 0 eventos,
0 anexos. IDs, hashes de senha e tokens de ativação foram preservados por
comparação criptográfica em memória. O projeto Supabase compartilhado não
foi alterado. Não há arquivos de clientes para transferir no inventário atual.

O SDK Supabase saiu do `package.json`/lockfile. O código em `src` não usa mais
Supabase; a autenticação continua própria, com as mesmas senhas scrypt e o
mesmo segredo JWT. A ativação agora consome o token em uma única atualização
condicional. Upload/download passam pelo Worker autenticado, com bucket
privado e downloads sem cache compartilhado.

**Versão D1/R2 publicada e validada em produção:**
`https://loe-clinic.victor-conceicao.workers.dev`.

O titular confirmou o OAuth do perfil separado `loe-r2-activation`, com
`billing:read`, `billing:write`, `account:read` e `user:read`. A ativação via
`cf` 1.0.0-rc.7/Node 22.23.0 concluiu na conta SamJoE: assinatura
`6e849b9f7636435a8b832fbb639e3df6`, plano `r2_paid` (R2 Paid), preço-base
retornado de US$ 0, com cobrança por uso excedente à franquia. O perfil padrão
foi preservado. O bucket `loe-clinic-briefing-assets` foi criado em **Standard**,
sem acesso público habilitado.

O deploy D1/R2 inicial foi `f139b4ba-da6b-4a47-b97f-9d636bbca2b9`. Após remover
os segredos Supabase, a versão final verificada é
`8f40dd8b-5278-4d70-9c02-3c19c2c43b96`, com 100% do tráfego, implantação
`5c3cb104-42c3-4f69-a32d-ca161556edfa`.

Os bindings ativos foram conferidos: `DB`, `BRIEFING_ASSETS`, `ASSETS`,
`SESSION_SECRET`, `SITE_URL`, `BRIEFING_PROJECT_SLUG` e `EMAIL_PROVIDER`.
`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` foram removidos do Worker.
As entradas Supabase e o OIDC Vercel obsoleto também saíram do `.env.local`
deste site; o segredo de sessão foi mantido.

Antes da virada, os acessos da origem foram novamente comparados com D1:
os mesmos 2 usuários, senhas e estado de ativação; 0 briefings e 0 eventos.
Após a publicação e após remover os segredos antigos, um usuário temporário
com credenciais aleatórias completou ativação, login, salvamento, download da
especificação, upload/download R2 e exclusão do anexo em produção. O usuário,
briefing, eventos e arquivo de teste foram removidos. Contagem final: 2 usuários,
0 briefings, 0 eventos e 0 anexos. O marco `cloudflare-d1-r2-live` está no D1.

Referência: [ativação por CLI anunciada em 25/11/2026](https://developers.cloudflare.com/changelog/post/2026-11-25-activate-pay-as-you-go-cli-mcp/).

Os 11 testes automatizados passaram e o esquema D1 remoto foi aplicado.
Build Cloudflare e TypeScript passaram na revisão D1/R2. No Worker local,
um usuário fictício completou ativação, login scrypt, sessão, salvamento D1,
download da especificação, upload/download R2 e exclusão pelo Server Action.
Sessões inválidas e uploads de origem diferente foram rejeitados. O smoke
local também passou para páginas, imagens, APIs protegidas e tokens em `www`.
Os 40 arquivos públicos foram verificados sem encontrar segredos de servidor.
Não foram usados usuários ou dados reais nesses testes autenticados.

## Estado atual do domínio

Zona criada na conta SamJoE no plano gratuito, ainda **pending**:
`394c336ab1daf14d9c16ef4093a5c8ef`.

Nameservers atribuídos pela Cloudflare:

- `alaric.ns.cloudflare.com`
- `megan.ns.cloudflare.com`

Os 12 registros conhecidos foram atualizados por consultas DNS públicas,
cadastrados na zona pendente e conferidos pela API, todos em DNS only. O
arquivo [cloudflare-dns-records.json](cloudflare-dns-records.json) contém esse
inventário: A/AAAA atuais da Hostinger, www, MX, SPF, DMARC, três DKIM e
autodiscover/autoconfig. Isso ainda **não é uma exportação completa** da zona
Hostinger; é necessário conferir se há outros registros no hPanel.
Consultas aos dois nameservers Cloudflare já retornaram `mx1.hostinger.com`
(prioridade 5) e `mx2.hostinger.com` (prioridade 10). O resolvedor público
continua mostrando `ns1.dns-parking.com` e `ns2.dns-parking.com` como NS atuais.

A mudança de nameservers na Hostinger ainda não foi feita. Depois da revisão
integral, trocar para os dois valores exatos acima, aguardar a zona ativa,
conectar raiz/www ao Worker, validar TLS e definir SITE_URL oficial. Ao criar
os Custom Domains do Worker, substituir os registros web antigos na Cloudflare;
não deixar o AAAA da hospedagem antiga concorrendo com o novo destino.
O serviço de e-mail permanece na Hostinger; seus registros DNS na Cloudflare
devem manter os mesmos destinos.

O Vercel legado foi mantido como implantação anterior e ainda não recebeu
redirecionamento. Depois da virada oficial, redirecionar ou retirar essa
publicação: o briefing Vercel antigo escreve no Supabase, enquanto a versão
Cloudflare escreve no D1. Usar o endereço Cloudflare para os novos acessos.

## Destino e arquitetura

- Domínio oficial: `loeclinic.com.br`; registrar mantido na Hostinger.
- Conta de destino autorizada: SamJoE, ID `62175234244aabb2fd04fc6f2edb13fa`.
- Worker dedicado: `loe-clinic`; não reutilizar Workers de outros clientes.
- Banco/usuários passam ao D1; anexos ao R2, conforme a atualização acima.
- Não exportar como site estático: login, Server Actions, cookies e downloads
  privados precisam de execução no servidor.
- Next.js original: 16.3.5, atualizado para 16.4.5 após a auditoria de segurança.
  Zod também recebeu a correção disponível. O OpenNext 1.20.19 consultado exige
  `>=15.5.29 <16 || >=16.4.5`; não era compatível com a versão original.
- Caminho em avaliação: vinext 1.4.7. Verificador: 16 itens suportados,
  1 parcial (`turbopack`), zero incompatibilidades críticas. Esse resultado
  é uma análise estática; a publicação depende também de build e testes HTTP.
- O site usa apenas `turbopack.root`, para o desenvolvimento Next no workspace;
  não há loaders Turbopack para portar.
- Inicialização vinext também atualizou React/React DOM e alinhou o pacote
  React Server DOM. Dependências transitivas `ws` e `fflate` foram fixadas
  nas correções 8.23.0 e 0.7.5 para evitar os avisos encontrados na auditoria.
- Imagens locais são servidas com `unoptimized: true`: arquivos já pequenos,
  sem dependência do otimizador Vercel ou assinatura adicional de imagens.
- Não usar cache compartilhado de HTML da área de briefing. O rate limit atual
  é em memória por instância e não constitui um limite global de tentativas.
- E-mail de primeiro acesso usa `noop` por padrão: entrega manual já existente.
  O funcionamento da caixa `contato@loeclinic.com.br` é independente do envio
  de links pela aplicação. Não alterar para Resend sem configurar o remetente.

## DNS público observado antes da mudança

Consulta ao resolvedor `1.1.1.1`. Estes dados não substituem uma exportação
completa da zona no painel Hostinger: registros adicionais podem existir.

| Tipo | Nome | Valor | Prioridade | Tratamento |
| --- | --- | --- | --- | --- |
| NS | @ | ns1.dns-parking.com | — | Servidor atual; anotar antes da troca |
| NS | @ | ns2.dns-parking.com | — | Servidor atual; anotar antes da troca |
| A | @ | 185.239.210.5 | — | Site atual; substituir só na virada |
| AAAA | @ | 2a02:4780:13:918:0:262f:1474:2 | — | Site atual; não deixar apontando à hospedagem antiga após a virada |
| CNAME | www | loeclinic.com.br | — | Conectar ao Worker / redirecionamento canônico |
| MX | @ | mx1.hostinger.com | 5 | Preservar |
| MX | @ | mx2.hostinger.com | 10 | Preservar |
| TXT | @ | v=spf1 include:_spf.mail.hostinger.com ~all | — | Preservar sem duplicar SPF |
| TXT | _dmarc | v=DMARC1; p=none | — | Preservar |
| CNAME | hostingermail-a._domainkey | hostingermail-a.dkim.mail.hostinger.com | — | Preservar; DNS only |
| CNAME | hostingermail-b._domainkey | hostingermail-b.dkim.mail.hostinger.com | — | Preservar; DNS only |
| CNAME | hostingermail-c._domainkey | hostingermail-c.dkim.mail.hostinger.com | — | Preservar; DNS only |
| CNAME | autodiscover | autodiscover.mail.hostinger.com | — | Preservar; DNS only |
| CNAME | autoconfig | autoconfig.mail.hostinger.com | — | Preservar; DNS only |

Não foi observado DS na consulta; confirmar DNSSEC no registrador antes da
troca. A consulta CAA não retornou resposta e não confirma ausência de CAA.
O e-mail da cliente informado é `contato@loeclinic.com.br`.

## Variáveis e segredos da revisão atual

| Nome | Configuração |
| --- | --- |
| DB | Binding do D1 exclusivo da Loê |
| BRIEFING_ASSETS | Binding do bucket R2 privado |
| SESSION_SECRET | Mesmo segredo atual; não recriar durante a migração |
| BRIEFING_PROJECT_SLUG | loe-clinic |
| SITE_URL | URL HTTPS efetiva do Worker nos testes; https://loeclinic.com.br na virada |
| EMAIL_PROVIDER | Manter o valor atual; padrão noop |
| RESEND_API_KEY / EMAIL_FROM | Somente se o envio Resend já estiver configurado |

Não copiar `VERCEL_OIDC_TOKEN` para a Cloudflare. Não versionar `.env.local`,
`.dev.vars`, credenciais OAuth nem arquivos de upload de segredos.
No novo domínio, os usuários terão de entrar novamente: cookies do domínio
Vercel não são enviados pelo navegador para `loeclinic.com.br`.

## Ordem de execução

1. Compilar e testar o Worker com o banco e os arquivos atuais.
2. Publicar em um endereço `workers.dev` na conta SamJoE; carregar os segredos
   por entrada padrão ou painel, sem exibi-los em terminal ou Git.
3. Validar página inicial, imagens, redirecionamento de `/briefing`, login,
   sessão, logout, salvamento e upload/download com usuário de teste autorizado.
4. Zona `loeclinic.com.br` já criada na conta SamJoE; 12 registros conhecidos
   preparados. O perfil `cf` padrão permitiu o cadastro e a edição de DNS.
5. Exportar a zona completa da Hostinger, importar e comparar os registros
   antes de trocar nameservers. Preservar também registros desconhecidos.
6. Obter os dois nameservers reais atribuídos pela Cloudflare para esta zona.
   Atualizar na Hostinger com esses valores exatos; não inventar nameservers.
7. Aguardar a zona ativa e conectar `loeclinic.com.br` ao Worker. Conectar
   `www.loeclinic.com.br` e definir o domínio raiz como canônico.
8. Definir `SITE_URL=https://loeclinic.com.br`, republicar se necessário,
   validar TLS, imagens, ações autenticadas e links de ativação. Atualizar
   também o `SITE_URL` local usado pelo CLI e o campo de referência
   `projects.site_url` do projeto `loe-clinic` no D1; não reescrever migrations históricas.
9. Conferir MX/SPF/DKIM/DMARC nos novos servidores autoritativos e testar
   envio e recebimento da caixa de e-mail com a cliente.
10. Manter a implantação Vercel disponível até a validação final.

## Retorno em caso de falha

Guardar a exportação integral da zona Hostinger e os registros atuais. Uma
volta dos nameservers não é imediata por causa de caches DNS. Manter Vercel
ativa fornece uma implantação de contingência, mas o domínio atualmente
aponta para Hostinger: Vercel não é automaticamente o destino anterior do
domínio. Planejar qualquer retorno do domínio com os registros reais e o
certificado correspondente. Depois da virada para D1, não restaurar uma versão
antiga que escreva no Supabase sem reconciliar os dados: as duas bases passam
a ser fontes diferentes. Preferir uma revisão compatível com D1 ou correção
da nova versão. A origem compartilhada foi preservada durante a importação.

## Referências

- [Migração Next.js da Vercel para Workers](https://developers.cloudflare.com/workers/static-assets/migration-guides/vercel-to-workers/nextjs/)
- [Next.js em Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)
- [Membros e permissões](https://developers.cloudflare.com/fundamentals/manage-members/)
- [Custom Domains de Workers](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

## Histórico da primeira publicação (antes de retirar Supabase)

- Conta SamJoE confirmada por `wrangler whoami`.
- DNS público e registros conhecidos de e-mail levantados.
- Verificação de compatibilidade vinext concluída sem erros críticos.
- Seis testes da configuração de URL aprovados.
- Next.js atualizado para 16.4.5; Zod para 4.6.7; React e React DOM alinhados
  com React Server DOM em 19.3.1.
- `npm install` com as correções retornou zero vulnerabilidades conhecidas.
- Build Cloudflare concluído. `npm run typecheck` aprovado; o comando agora
  gera os tipos de rota antes do TypeScript, evitando tipos antigos do Next.
- Três segredos cadastrados no Worker por stdin, sem exibir valores.
- Os 40 arquivos públicos foram comparados com os segredos locais; nenhum
  dos segredos de servidor foi encontrado nos arquivos públicos.
- Publicação inicial realizada em
  `https://loe-clinic.victor-conceicao.workers.dev`, preservando a Vercel.
- Versão final publicada, já com a correção de `www`:
  `64a4b303-8e89-4df3-9b9d-eec2ba0ff947`. A verificação HTTP pública passou
  novamente nessa versão, incluindo a Server Action de login fictício.
- Testes HTTP locais e públicos aprovados para página inicial, duas imagens,
  páginas de login/primeiro acesso, proteção de briefing/API e cookie inválido.
- Server Action de login testada com e-mail fictício `.example`: retornou a
  mensagem genérica esperada e não criou cookie de sessão.
- Redirecionamento `www` foi movido para `src/proxy.ts`: teste encontrou perda
  da query no redirecionamento por configuração do vinext. A versão corrigida
  preservou caminho, query e token de ativação no teste do Worker local.
- Prévia configurada com estado em `.wrangler/state`, fora de `dist`, para
  evitar bloqueios de arquivos do Windows ao recompilar.
- `SITE_URL` local atualizado para o endereço Workers, preservando os demais
  valores de `.env.local`. O CLI valida a URL antes de autorizar/resetar usuário.
- Não foram feitos testes com senha real, gravação de briefing ou upload e
  download autenticados. Esses fluxos ainda precisam de validação com a cliente.
- Cadastro de zona, exportação integral da zona Hostinger, nameservers,
  conexão do domínio e verificação final do e-mail continuam pendentes. O DNS
  público ainda aponta à Hostinger. A migração do domínio não está concluída.
- Alterações de código estão no checkout local; não foram commitadas ou
  enviadas ao GitHub. O deploy foi feito pela CLI usando o build local.
