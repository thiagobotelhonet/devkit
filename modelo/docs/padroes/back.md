# Padrões do back

Para quem escreve código em `back/`. Os códigos entre parênteses estão no [índice](indice.md). As regras de negócio ficam em `docs/regras/`.

## Mapa

| Pasta | O que tem |
|---|---|
| `back/src/hosts/Host.Api` | sobe a API e os comandos `migrate`, `bootstrap-identity` e `healthcheck` |
| `back/src/modules/Module.<Nome>` | um módulo por assunto. Prontos: `Identity`, `Audit` e `Email` |
| `back/src/shared/Shared.*` | base técnica: resultado, dados, HTTP, mensagens, telemetria. Sem regra de negócio |
| `back/src/shared/Shared.Contracts.Modules` | o que um módulo mostra aos outros: eventos e categorias da trilha |
| `back/templates` | modelos dos geradores |
| `back/tests` | os quatro projetos de teste e os módulos de prova (`Module.*Probe`) |

Dentro do módulo:

| Pasta | O que tem |
|---|---|
| `Domain/` | entidades, `<Nome>Errors.cs`, `<Nome>AuditActions.cs`. Sem EF, HTTP nem outra infraestrutura |
| `UseCases/<Caso>/` | os seis arquivos do caso de uso |
| `Shared/` | `<Nome>Module`, `<Nome>DbContext`, `<Nome>Telemetry`, `Configurations/`, `Handlers/` |
| `Migrations/` | geradas pelo EF |

Um módulo não referencia outro. Eles conversam por evento ou contrato em `Shared.Contracts.Modules`. Cada módulo tem um schema e um `DbContext` (ARQ-29).

## O caminho de uma escrita

1. A API confere o token, o limite de requisições, a policy do endpoint e o tenant.
2. `WithValidation<T>()` roda o validator. Erro de formato volta como 400.
3. `[Command]` abre a transação e pega a trava no PostgreSQL antes de qualquer leitura (DB-API-04, NET-23).
4. A `AccessPolicy` do caso de uso decide, já sob a trava.
5. O caso de uso declara a ação da trilha, lê, aplica a regra e grava.
6. Dados, eventos (Outbox) e recibo do comando entram no mesmo commit.
7. Os eventos são entregues depois, fora da requisição.

Falha passageira do banco refaz o caso de uso inteiro, até 3 vezes. Por isso ele não manda e-mail nem chama serviço externo (NET-22). Commit sem confirmação vira 503 `CommitOutcomeUnknown` (ADR-003).

A chave do `[Command]` diz quem espera quem (ARQ-14):

| Forma | Faz fila |
|---|---|
| `[Command]` | todas as escritas do módulo |
| `[Command("orders:{TenantId}")]` | as escritas do mesmo tenant |
| `[Command("orders:{OrderId}")]` | as escritas do mesmo pedido |

Escritas que protegem a mesma regra usam a mesma chave.

## O caminho de uma leitura

Sem `[Command]`: valida, passa pela policy e consulta, sem transação nem trava. A consulta:

- filtra e projeta para o response antes de materializar (NET-40);
- usa `AsNoTracking()` (NET-42) e `TagWith("Modulo.CasoDeUso")` (NET-41);
- quando é lista, tem ordem fixa e termina em `ToPagedResultAsync(new PagedRequest(page, pageSize), ct)`, com no máximo 100 itens por página;
- não devolve entidade do EF (NET-39).

## Criar um módulo

Da raiz do repositório:

```bash
node scripts/new-module.mjs Catalog --kind platform
node scripts/new-module.mjs Orders --kind business --screen orders.list
```

- O nome é em inglês, em PascalCase. A rota vira `api/v1/orders`.
- `platform`: o sistema é de uma empresa só, ou a tela é de quem administra o produto. **Na dúvida, é este.** Sem tenant e sem tela no catálogo.
- `business`: o mesmo sistema atende várias empresas, e cada uma só vê os seus dados. Tem tenant e tela (EXT-02).
- `--screen` é a primeira tela, em inglês, no formato `<módulo>.<tela>`. Só vale em `business`.

O script cria o módulo com a migração inicial e o teste, registra tudo na solução e roda o `dotnet restore`.

À mão: a `Description` do módulo, em português, e pelo menos um caso de uso com tela no módulo de negócio. Até lá, `ScreenDeclarationCompositionTests` reprova.

**Antes do primeiro módulo `business`**, o projeto precisa de um módulo de plataforma dono dos tenants, dos vínculos e das telas. Ele implementa `ITenantMembershipResolver` e `IScreenAccessResolver`. Sem os dois, a API não sobe com o primeiro caso de uso `business`. Servir a várias empresas é decisão da pessoa: pergunte na `/devkit-plano` antes de escolher. `back/tests/Module.TenancyProbe` e `back/tests/Module.AuthorizationProbe` mostram como.

## Criar um cadastro

Listar, ver, criar, editar e excluir o mesmo registro: use o `new-cadastro.mjs`, que faz a API e o painel. O passo a passo está em [admin.md](admin.md#cadastro-novo). O que ele traz e vale manter ao acrescentar campos:

- **Nome repetido:** `SearchName` guarda o nome sem acento e em minúsculas. A lista busca e ordena por ele, e o índice único conta só os não excluídos.
- **Duas pessoas editando:** `Version` vai na leitura e volta na gravação. Diferente, a resposta é 409 `<Nome>Changed` e nada muda.
- **Uma regra por campo:** a validação fica em `<Nome>Fields.cs`, igual para criar e editar.
- **Uma resposta só:** `<Nome>Response.Projection` serve à lista, ao detalhe e ao que foi gravado.
- **Quem acessa:** `<Nome>Access.cs`. Nasce só para o administrador; a regra de acesso do projeto muda ali.
- **Trilha:** o valor de cada campo só aparece com `AuditValue()`. Dado pessoal não recebe.
- **Campo que a recusa aponta:** `Error.Conflict(...) with { Field = "document" }` põe a mensagem embaixo do campo na tela.

## Criar um caso de uso

```bash
node scripts/new-use-case.mjs Orders CancelOrder --write
node scripts/new-use-case.mjs Orders GetOrder --read --screen orders.list
```

- O nome diz a intenção (ARQ-12) e é único na API.
- `--write` cria um `POST` com `[Command]` e ação na trilha. `--read` cria um `GET` por id.
- Sem `--screen`, vale a única tela do módulo. Tela nova entra em `<Módulo>Screens`.

Saem `Request`, `Response`, `Validator`, `UseCase`, `Endpoint`, `AccessPolicy` e o teste em `back/tests/Tests.Unit/<Módulo>/`. O caso de uso nasce com `NotImplementedException`.

À mão, nesta ordem:

1. O teste da regra, com o código dela no nome.
2. Os campos do request e do response. No request, só o que o cliente pode mudar, nunca o tenant (NET-39).
3. O validator: formato, tamanho e obrigatório.
4. A entidade, a `Configuration` e a migração.
5. A regra na entidade ou no caso de uso, com os erros em `<Nome>Errors.cs` (NET-21).
6. A policy. Em módulo de plataforma ela nasce negando tudo (EXT-03).
7. O verbo, a rota, o resumo e a descrição do endpoint, em português. Eles aparecem na documentação da API.
8. O nome da ação e o da categoria na trilha.

`ListUsers` e `UpdateUserAccess`, em `back/src/modules/Module.Identity/UseCases/`, são exemplos completos.

## Entidade e banco

- Entidade herda de `BaseEntity`, tem setter privado e muda por método com nome de negócio.
- O padrão das colunas está em `ModuleModelConventions`: texto de 200, `decimal(18,2)` e enum como texto.
- Exclusão é lógica. Data é `DateTimeOffset`, lida do `TimeProvider`.
- Unicidade fica em índice único. No caso de uso, trate com `IsUniqueViolation("<índice>")`.
- Texto livre passa por `TextCleaning.IsStorable` no validator (NET-31), e o limite é `MaximumCharacters`, não `MaximumLength`: um emoji vale 1, como no banco e no painel.

## Migrações EF

Da raiz, `node scripts/api-sync.mjs --migration Orders AddOrders` gera a migração e atualiza o contrato do painel. Só a migração:

```bash
cd back
dotnet tool restore
dotnet ef migrations add AddOrders --project src/modules/Module.Orders --startup-project src/hosts/Host.Api --context OrdersDbContext --output-dir Migrations
```

Revise o arquivo gerado (NET-52). Quem aplica é o comando `migrate`, que o `node scripts/ambiente.mjs subir` roda. Não use `dotnet ef database update`.

Para ver o SQL e as operações perigosas, da raiz:

```bash
CHANGED_FILES="$(git diff --name-only origin/main...)" node back/scripts/check-migrations.mjs --sql
```

Apagar ou renomear coluna se faz em duas entregas: primeiro o código para de usar, depois a coluna sai.

## Acesso

Todo caso de uso tem uma `AccessPolicy`. Sem ela, a API não sobe (ADR-008).

- **Plataforma:** o endpoint usa `RequireAuthorization(Policies.Administration)` e `WithActionName("Listar usuários")`, o nome que aparece na trilha quando o acesso é negado (EXT-07). A policy confere o perfil com `ICurrentUser`.
- **Negócio:** o caso de uso declara `[Screen(OrdersScreens.List)]` e a policy chama `ScreenAccessRule<TRequest>.CanUseAsync(ct)`. Com `[Command]` exige escrita na tela; sem ele, leitura (EXT-05).
- **Dono do registro:** é conferido na policy, no servidor (SAP-14). Regra repetida vira serviço pequeno no `Shared/` do módulo (SAP-16).
- Por padrão, só entra quem tem o perfil `Administrator`. Quem muda isso é `Oidc:RequireAdministratorRole`.

## Tenant

O tenant vem do cabeçalho `X-Tenant-Id`, conferido contra o vínculo da pessoa. Nunca vem do corpo. Em entidade de cliente (EXT-06):

1. A entidade implementa `ITenantEntity`.
2. A `Configuration` chama `builder.IsTenantData()`. Dado comum a todos chama `IsGlobalData()`. Toda tabela declara um dos dois.
3. Índice único inclui `TenantId`.
4. A migração chama `migrationBuilder.EnableTenantRowLevelSecurity("Orders", "Orders")`, com schema e tabela, e desfaz no `Down`.
5. O endpoint chama `.RequireTenant()`.

São duas barreiras: o filtro do EF e a RLS do PostgreSQL. Rotina fora de requisição abre o contexto com `TenantContext.Use(tenantId, TenantOrigin.System)`.

O código cita os itens da ADR-016:

| Item | Assunto |
|---|---|
| 1 | toda tabela é de tenant ou global, e o tenant só vem do contexto |
| 2 | cabeçalho e vínculo, conferido de novo sob a trava |
| 3 | rota de administração leva o tenant no endereço, sem cabeçalho |
| 4 | o tenant vai para a conexão do PostgreSQL |
| 5 | RLS, com usuário de banco que não a contorna |
| 6 | índice único com `TenantId` |
| 7 | `{TenantId}` na chave do `[Command]` |
| 8 | evento e trilha levam o tenant de origem |
| 9 | tenant em log e trace, nunca em rótulo de métrica |
| 10 | administrador da plataforma não tem exceção |

## Auditoria

A trilha grava sozinha o que mudou. O caso de uso diz por quê, na primeira instrução (DB-API-20):

```csharp
using var auditAction = auditActions.Declare(new AuditAction(OrdersAuditActions.CancelOrder));
```

- Ação nova: constante e descrição em `<Nome>AuditActions.cs`. O gerador já faz.
- O valor da constante fica gravado na trilha. Não mude depois de publicado.
- O valor das colunas não aparece na trilha até a `Configuration` liberar: `AuditValue()` mostra, `AuditMasked(n)` mostra só o final, `Sensitive()` nunca mostra.
- Detalhe da ação não leva dado de pessoa.

## Eventos e e-mail

- O evento é um `record` que herda de `IntegrationEvent`, em `Shared.Contracts.Modules/<Nome>/`, com `[EventContract("orders.order-cancelled.v1")]`. Se ninguém o recebe ainda, acrescente `requiresConsumer: false`.
- A entidade publica com `RecordEvent(...)`. O evento só sai se a gravação valer.
- Quem recebe fica em `Shared/Handlers/` e é registrado com `AddIntegrationEventHandler<TEvent, THandler>()`.
- A entrega é pelo menos uma vez, sem ordem garantida. A Inbox evita repetir a gravação no banco. Efeito externo precisa de chave própria.
- Depois de 10 falhas, o evento para e espera alguém reprocessar em `api/v1/operations/outbox`.
- E-mail só sai de handler, com `IEmailSender` (ADR-018). Declare a categoria com `AddEmailCategory("orders.cancelled", "orderNumber")`, só quando `Host:Command` está vazio, e crie os textos em `infra/email/templates/`: `<categoria>.subject.txt`, `<categoria>.txt` e `<categoria>.html`. Confira em `EnvironmentEmailTemplatesTests`.

No ambiente local, os e-mails caem no Mailpit.

## Erros e mensagens

Cada falha tem o seu lugar (NET-30): formato no validator, regra em `Result`, defeito em exceção.

```csharp
public static readonly Error AlreadyShipped = Error.BusinessRule("Orders.AlreadyShipped", "O pedido já foi enviado.");
```

| Tipo | Status | Quando |
|---|---|---|
| `Validation` | 400 | entrada inválida |
| `Unauthorized` | 401 | sem identidade válida |
| `Forbidden` | 403 | sem permissão |
| `NotFound` | 404 | não existe ou não é visível |
| `Conflict` | 409 | conflita com o estado atual |
| `BusinessRule` | 422 | a regra não deixa |

- O código `Modulo.Motivo` é estável: a tela depende dele (NET-33).
- A mensagem é em português, diz o que fazer e aparece para a pessoa. Use a frase da regra.
- Mensagem de campo não cita o nome dele. As comuns estão em `ValidationMessages` (NET-03).
- Para apontar o campo num erro de regra: `error with { Field = "items[0].quantity" }`.

## Testes

| Projeto | O que prova | Docker |
|---|---|---|
| `Tests.Unit` | regra na entidade, validator e policy | não |
| `Tests.Architecture` | fronteiras, convenções, tenant, tela e trilha | não |
| `Tests.Integration` | API com PostgreSQL de verdade: gravação, trava, tenant, evento | sim |
| `Tests.Functional` | cenários em português (`Features/*.feature`) | sim |

Onde vai o teste de uma regra:

- decide só com os dados em mãos: `back/tests/Tests.Unit/<Módulo>/`;
- depende do banco, de acesso, de concorrência ou de evento: `back/tests/Tests.Integration/<Módulo>/`;
- é um caminho que a pessoa reconhece de ponta a ponta: `back/tests/Tests.Functional/Features/`.

O nome do método começa pelo código da regra:

```csharp
[Fact]
public void RN_PED_01_recusa_depois_do_prazo()
```

No `.feature`, o código vai no nome do cenário: `Cenário: RN-PED-01 recusa depois do prazo`.

Na integração, use `ApiFactory` e `AuthenticatedClient()`. Espere evento com `WaitForOutboxAsync` e trilha com `WaitForAuditAsync`, nunca com pausa fixa. Toda policy tem teste do que permite e do que nega (TAP-06).

## Comandos

```bash
node scripts/ambiente.mjs subir          # da raiz: banco, Keycloak, e-mail, API e front

cd back                                  # o global.json daqui escolhe a versão do .NET
dotnet build DevkitProduto.slnx
dotnet test tests/Tests.Unit
dotnet test tests/Tests.Architecture
dotnet test DevkitProduto.slnx           # todos; precisa do Docker
node scripts/check-security-analyzers.mjs

# contrato para o front; depois, em admin/: pnpm api:types
mkdir -p artifacts
OPENAPI_EXPORT_PATH="$PWD/artifacts/openapi.json" dotnet test tests/Tests.Integration --filter "FullyQualifiedName~OpenApiDocumentExportTests"
```

A documentação da API fica em `/scalar`, na porta `API_PORT` do `.env`.

## Não faça

- Módulo que referencia módulo, chamada HTTP entre módulos ou chave estrangeira entre schemas.
- Repositório por cima do EF, MediatR ou AutoMapper.
- `ExecuteUpdate` e `ExecuteDelete` em módulo: passam por fora da trilha.
- Exceção para regra de negócio.
- E-mail ou chamada externa dentro do caso de uso.
- Dado de pessoa, token ou senha em log, métrica, trace ou trilha.
- Nome do produto em `back/src`: ele vem da configuração (DB-API-22).
- `NoWarn` para regra de segurança (NET-65).
- Migração escrita à mão ou editada depois de publicada.
- Módulo copiado de outro: use o gerador.
