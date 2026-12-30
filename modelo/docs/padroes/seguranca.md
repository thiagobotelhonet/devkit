# Padrões de segurança

As dez falhas mais comuns em sistemas web, segundo a OWASP (edição 2025), e o que fazer com cada uma neste projeto. O código `A01` a `A10` é o da própria lista: cite-o no plano e na revisão. O como fazer do dia a dia está em [back.md](back.md) e [admin.md](admin.md); os outros códigos, no [índice](indice.md).

Leia só o que a mudança toca:

| Mexeu em | Leia |
|---|---|
| rota, caso de uso, policy, tela com perfil | [A01](#a01--controle-de-acesso), [A06](#a06--desenho-inseguro) |
| login, sessão, senha, Keycloak | [A07](#a07--login-e-sessão), [A04](#a04--criptografia-e-dado-sensível) |
| campo de texto, busca, filtro, SQL, HTML, e-mail | [A05](#a05--injeção) |
| dado de pessoa, documento, valor em dinheiro | [A04](#a04--criptografia-e-dado-sensível), [A09](#a09--registro-e-alerta) |
| pacote novo, versão, imagem do Docker | [A03](#a03--dependências) |
| `appsettings`, `.env`, `compose.yaml`, `infra/`, cabeçalho HTTP | [A02](#a02--configuração) |
| webhook, arquivo recebido, evento, dado de outro sistema | [A08](#a08--integridade), [A05](#a05--injeção) |
| chamada para fora, endereço que a pessoa informa | [A01](#a01--controle-de-acesso), [A10](#a10--situações-inesperadas) |
| trilha, log, métrica | [A09](#a09--registro-e-alerta) |
| erro, prazo, nova tentativa, limite | [A10](#a10--situações-inesperadas) |
| publicação | [Antes de publicar](#antes-de-publicar) |

## A01 · Controle de acesso

**Risco:** a pessoa vê ou muda o que não é dela, trocando um id, um endereço ou o verbo da chamada.

**Já vem pronto**

- Toda rota de módulo exige login (`MapModuleGroup`) e todo caso de uso exige uma policy, que nasce negando. Sem policy, a API não sobe.
- Rota que não declara nada exige login, e `AnonymousRoutesTests` guarda a lista fechada das que atendem sem ele.
- Conta desativada ou perfil retirado deixa de valer na chamada seguinte ou no próximo token, de até 5 minutos.
- O servidor do front recusa gravação vinda de outro site e só repassa chamada para `/api/`.
- Limite de chamadas por pessoa e por endereço (`RateLimits`).

**Ao criar**

- Confira na policy o perfil **e** o dono do registro (SAP-14). O id que chega na rota não prova nada.
- Registro de outra pessoa responde como se não existisse: 404, sem dizer que existe.
- Lista, contagem, busca e exportação passam pelo mesmo filtro do detalhe.
- Rota sem login só com o motivo no plano, outra proteção no lugar, como a assinatura do webhook, e a linha dela em `AnonymousRoutesTests`.
- A API só chama endereço que está na configuração. Se a regra pedir endereço informado pela pessoa, o plano diz a lista de destinos aceitos.

**Nunca:** esconder o botão e parar aí (SEG-03); receber tenant, dono ou perfil no corpo da chamada.

**Prova:** toda policy tem teste do que permite e do que nega (TAP-06), e teste de integração com o id de outra pessoa. Exemplos: `PlatformAccessTests`, `AnonymousRoutesTests`, `TenantIsolationTests`.

## A02 · Configuração

**Risco:** o sistema está certo, mas ligado do jeito errado: porta aberta, senha padrão, detalhe de erro na tela.

**Já vem pronto**

- Fora de desenvolvimento, a API não sobe com login sem HTTPS, origem de CORS aberta, erro detalhado do banco ou usuário de banco que ignora a RLS.
- A documentação da API só existe em desenvolvimento. A API manda `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` e, fora de desenvolvimento, HSTS.
- O painel compilado manda os mesmos e uma `Content-Security-Policy` fechada (`admin/src/server/security/`): nenhum site o abre dentro de outra página, e ele só fala com o próprio endereço. O de desenvolvimento não manda, por causa do Vite.
- O commit é barrado quando leva `.env`, chave ou algo com cara de senha.
- As senhas do ambiente local são sorteadas na primeira subida, e as portas só abrem em `127.0.0.1`.
- As imagens da API e do painel rodam sem administrador. No ambiente local, o disco da API é só de leitura.

**Ao criar**

- Configuração nova é validada na subida, com `ValidateOnStart`. Valor perigoso derruba a API com a mensagem do que corrigir, sem mostrar o valor.
- O padrão no `appsettings.json` é o seguro. O que afrouxa fica no `appsettings.Development.json`.
- Segredo vem de arquivo montado ou do `.env`, nunca do repositório. O que já foi para fora da máquina não se apaga: troca-se.
- Imagem, fonte ou chamada para outro endereço no painel: o navegador barra. O plano diz o motivo, e o endereço entra em `contentSecurityPolicy`, um por um.

**Nunca:** `Cors` com `*`; `AllowedHosts` com `*`; porta de banco publicada para fora; segredo em variável `VITE_`.

**Prova:** teste de que a configuração errada não sobe, e os testes do `e2e` com `node scripts/ambiente.mjs subir --compilado` quando mudar cabeçalho, script ou endereço de fora. Exemplos: `OidcConfigurationTests`, `ConnectionStringGuardTests`, `DatabaseRoleCheckTests`, `Production_does_not_publish_documentation_or_allow_arbitrary_cors`.

## A03 · Dependências

**Risco:** a falha entra por um pacote de terceiros, antigo ou adulterado.

**Já vem pronto**

- Versão fixa e arquivo de trava dos dois lados: `packages.lock.json` e `pnpm-lock.yaml`.
- Pacote .NET com falha conhecida quebra a compilação (`NU1901` a `NU1904`), inclusive o que veio de carona.
- O pnpm espera um dia antes de aceitar versão recém-publicada e só roda script de instalação dos pacotes listados em `pnpm-workspace.yaml`.

**Ao criar**

- Antes de pôr um pacote, veja se o projeto já resolve. Se não, o plano diz o motivo, a licença, quem mantém e a data da última versão.
- Mudou pacote do front: rode `pnpm audit` em `admin/`. Mudou pacote do back: `dotnet restore` já acusa.
- Falha sem versão corrigida: exceção pontual, com o motivo ao lado e quando ela sai.
- SDK, imagem do .NET e pacotes `Microsoft.*` sobem juntos.

**Nunca:** desligar a auditoria para o build passar; script ou fonte carregada de outro site; imagem com a etiqueta `latest`.

**Prova:** `dotnet build` e `pnpm audit` sem achado novo, e a suíte inteira depois de atualizar.

## A04 · Criptografia e dado sensível

**Risco:** dado que devia ser secreto viaja, fica guardado ou aparece aberto.

**Já vem pronto**

- Senha só existe no Keycloak. O sistema nunca a vê.
- Os tokens ficam no servidor do front. O cookie é `HttpOnly`, `SameSite=Strict` e, em HTTPS, `Secure` com `__Host-`.
- Resposta da API não fica guardada no navegador (`no-store`).
- E-mail com usuário e senha exige TLS.
- Algoritmo fraco e número previsível são erro de compilação em `back/src` (NET-65).

**Ao criar**

- Campo novo com dado de pessoa: a regra diz por que ele existe, quem vê e por quanto tempo fica. Sem motivo, não entra.
- Na tela e na trilha, documento e dado de saúde ou de pagamento aparecem mascarados: `AuditMasked(n)` ou `Sensitive()`.
- Número que protege algo (código, link, chave) sai de `RandomNumberGenerator`. Segredo se compara com `CryptographicOperations.FixedTimeEquals`.
- Dado que precisa ser cifrado no banco é decisão do plano: qual campo, onde fica a chave e como ela troca.

**Nunca:** criptografia inventada; MD5 ou SHA-1; `Random` ou `Math.random` para segredo; número de cartão no banco; dado de pessoa no endereço da página.

**Prova:** o valor sensível não aparece na trilha nem no log. Exemplos: `AuditPrivacyTests`, `PrivacyLoggingTests`.

## A05 · Injeção

**Risco:** o que a pessoa digita vira comando no banco, no navegador ou no servidor.

**Já vem pronto**

- O EF manda valor como parâmetro. SQL montado com texto é erro de compilação em `back/src` (NET-65).
- O React escreve texto como texto, e HTML cru reprova no `pnpm check`. Script que não é do painel não roda: cada visita tem um código, e só o script com ele vale.
- O HTML do e-mail sai escapado, e quebra de linha não passa para o assunto.
- `TextCleaning.IsStorable` recusa caractere de controle.

**Ao criar**

- Precisa de SQL: `SqlQuery($"...")` ou `ExecuteSqlAsync($"...")`, que transformam cada valor em parâmetro.
- Nome de coluna ou de ordenação vem de uma lista fechada no validator, nunca do que chegou.
- Todo campo tem tipo, tamanho máximo e lista de valores aceitos no servidor. O Zod é para a pessoa; quem protege é o validator.
- Link com endereço digitado pela pessoa só aceita `https:`.
- Texto que vai para planilha não pode começar com `=`, `+`, `-` ou `@` sem escape.
- Texto de fora entregue a uma IA é dado, não ordem: a resposta dela passa pela mesma validação e permissão de uma pessoa.

**Nunca:** `FromSqlRaw` ou `ExecuteSqlRaw` com valor recebido; `dangerouslySetInnerHTML`; `eval`; comando do sistema montado com texto.

**Prova:** teste do validator com o valor malicioso, e busca com `'`, `%` e `<script>`. Exemplo: `EmailTemplateRendererTests`.

## A06 · Desenho inseguro

**Risco:** o código faz o combinado, mas o combinado deixa abusar. Código perfeito não conserta regra que faltou.

**Já vem pronto:** a regra é escrita e aprovada antes do código, escritas que protegem a mesma regra esperam a vez (`[Command]`) e toda lista tem no máximo 100 itens por página.

**Ao criar,** responda no plano, em Riscos:

- Quem ganharia algo burlando isto, e como? Pense em repetir, pular etapa, mudar valor, fazer duas vezes ao mesmo tempo.
- O que não pode acontecer nunca? Essa é a regra que mora no `Domain`, não na tela.
- Qual é o limite: quantidade, valor, tentativas, tamanho, prazo?
- Preço, total, desconto, situação e data são calculados no servidor. O que a tela mandar serve só para comparar.

Função que envia e-mail, gera arquivo ou custa caro tem limite próprio (EXT-10).

**Prova:** um teste para cada jeito de burlar que o plano listou, com o código da regra no nome.

## A07 · Login e sessão

**Risco:** alguém entra como outra pessoa ou continua dentro depois de sair.

**Já vem pronto:** o login é do Keycloak, configurado em `infra/keycloak/realm.json`, com as regras em `docs/regras/autenticacao.md`: código de 6 dígitos em todo login, bloqueio por tentativas, mensagem que não revela se a conta existe, sessão de 30 minutos parada e 8 horas no total, saída que encerra dos dois lados. A API confere emissor, destino, assinatura, tipo e prazo do token.

**Ao criar**

- Precisa saber quem é a pessoa: `ICurrentUser`. Não leia o token.
- Mudou login, senha ou sessão: mude a regra primeiro, depois o `realm.json` e o contrato em `scripts/lib/keycloak-realm.mjs`.
- Integração entre sistemas usa credencial própria, com o mínimo de acesso, e nunca a de uma pessoa.

**Nunca:** tela de senha própria; conta padrão ou de teste em produção; token no endereço ou no armazenamento do navegador; mensagem diferente para "não existe" e "senha errada".

**Prova:** `scripts/tests/keycloak-realm.test.mjs`, `OidcSecurityTests` e `admin/src/server/auth/tests/`.

## A08 · Integridade

**Risco:** o sistema confia em código ou dado que alguém trocou no caminho.

**Já vem pronto**

- O aviso do serviço de e-mail só vale com assinatura, horário recente e tamanho limitado (`StandardWebhookSignature`), e o repetido não conta duas vezes.
- A API não consegue alterar nem apagar a trilha: o usuário de banco dela só lê e acrescenta.
- Leitura de JSON é sempre num tipo conhecido. Os leitores inseguros do .NET são erro de compilação.

**Ao criar**

- Dado de outro sistema: confira a assinatura **antes** de ler o conteúdo, recuse o antigo e o repetido.
- Arquivo recebido: confira tamanho, tipo pelo conteúdo e não pelo nome, guarde com nome sorteado e fora da pasta pública.
- Edição leva a versão que a pessoa leu. Se outra pessoa gravou antes, recuse.

**Nunca:** aceitar aviso externo sem assinatura; escolher classe pelo que veio no dado; baixar e executar script no build.

**Prova:** assinatura errada, antiga e repetida são recusadas. Exemplos: `StandardWebhookSignatureTests`, `DeliveryEventsEndpointTests`, `DatabasePrivilegesTests`.

## A09 · Registro e alerta

**Risco:** alguém ataca ou erra feio, e ninguém fica sabendo.

**Já vem pronto**

- A trilha grava quem, quando e o quê, e também o acesso negado à administração.
- Log estruturado com o código do erro e o `traceId`. Endereço, IP, cookie e token são retirados, e da exceção vai só o tipo (`PrivacyLogSink`).
- O Keycloak guarda as entradas e as falhas de login por 7 dias.

**Ao criar**

- Toda escrita declara a ação da trilha (DB-API-20). Consulta a dado sensível também, quando a regra pedir.
- Log usa campos nomeados: `logger.LogWarning("... {OrderId}", id)`. Nunca texto montado, que deixa forjar linha.
- Evento que merece aviso (muitas recusas, fila parada, exportação grande) ganha métrica no módulo e uma linha no plano: quem é avisado e o que faz.

**Nunca:** dado de pessoa, senha ou token em log, métrica ou trace; `catch` vazio.

**Prova:** `WaitForAuditAsync` no teste da escrita. Exemplos: `AccessDenialTests`, `AuditTrailImmutabilityTests`.

## A10 · Situações inesperadas

**Risco:** no erro, o sistema libera, grava pela metade ou conta demais para quem ataca.

**Já vem pronto**

- Uma exceção não prevista vira resposta padrão com `traceId`, sem detalhe técnico (`GlobalExceptionHandler`).
- Dados, eventos e recibo entram juntos ou não entram. Gravação sem confirmação avisa a pessoa para conferir, em vez de repetir.
- Corpo de até 1 MB, na API e no servidor do painel, prazo no banco, na trava e na chamada à API, e nova tentativa com limite.

**Ao criar**

- Na dúvida, negue. Falhou a consulta que decide o acesso, a resposta é não.
- Trate o erro só onde dá para fazer algo. Senão, deixe subir.
- Chamada externa tem prazo, número máximo de tentativas e sai de handler, não do caso de uso (NET-22).
- Escreva na regra o que acontece com vazio, zero, negativo, repetido, muito grande e fora de ordem.

**Nunca:** `catch` que devolve sucesso; mensagem da exceção na tela; repetição sem fim; valor padrão que libera.

**Prova:** teste da falha, e não só do caminho feliz: serviço fora do ar, duas gravações juntas, valor no limite. Exemplos: `TransactionTests`, `GlobalExceptionHandlerTests`, `MalformedRequestBodyTests`.

## Antes de publicar

O projeto nasce pronto para a máquina de quem desenvolve. Isto se resolve na primeira publicação, no plano dela:

- HTTPS na frente do painel, da API e do Keycloak, com `ReverseProxy:KnownProxies` e `TRUSTED_PROXY_IP` preenchidos.
- `APP_ORIGIN` com `https://`: é o que liga o HSTS e o cookie `Secure` no painel.
- Os testes do `e2e` no painel compilado: `node scripts/ambiente.mjs subir --compilado`.
- Keycloak em modo de produção, sem a conta `bootstrap-admin`. O `compose.yaml` é só para desenvolvimento.
- Conexão com o banco cifrada (`SSL Mode=VerifyFull`) quando ele fica em outra máquina.
- Para onde vão os logs, por quanto tempo, quem recebe o alerta e o que faz. Hoje **não** há alerta nenhum.
- `pnpm audit` e testes a cada PR, num lugar que não dependa de lembrar. Hoje **não** há isso no projeto.
- Cópia de segurança do banco, com a volta testada.

---

Baseado no [OWASP Top 10:2025](https://top10.owasp.org/2025/0x00_2025-Introduction/), da OWASP, sob [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Os nomes das categorias foram traduzidos, e o texto foi escrito para este projeto.
