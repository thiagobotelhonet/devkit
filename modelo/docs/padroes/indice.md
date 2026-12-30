# Índice dos códigos

O que significa cada código citado nos comentários do código. Regra de negócio (`RN-...`) está em `docs/regras/`. Como fazer está em [back.md](back.md) e [admin.md](admin.md), e como a tela se comporta, em [telas.md](telas.md). Segurança está em [seguranca.md](seguranca.md).

Código novo no código ganha uma linha aqui. Código que ninguém mais cita sai.

## Decisões do back

`ADR` diz como o projeto aplica a decisão. Os itens da ADR-016 estão em [back.md](back.md#tenant).

| Código | O que decide |
|---|---|
| ADR-003 | falha passageira refaz o comando inteiro; commit sem confirmação vira 503, conferido pelo recibo |
| ADR-004 | cada comando tem uma chave de consistência, travada no PostgreSQL antes de ler |
| ADR-008 | todo caso de uso tem policy de acesso; sem ela, a API não sobe |
| ADR-016 | clientes no mesmo schema, separados por `TenantId`, filtro do EF e RLS |
| ADR-018 | e-mail por SMTP, só de handler de evento, com textos do ambiente e registro do envio |
| ADR-020 | o caso de uso declara a ação de negócio na trilha; acesso negado também é registrado |
| ADR-021 | módulo de negócio autoriza por tela, declarada no caso de uso com `[Screen]` |
| DB-API-04 | chave de consistência por comando, travada no banco antes da leitura |
| DB-API-08 | autorização por caso de uso; `Domain` não depende de infraestrutura |
| DB-API-09 | sem chave declarada, a trava é o nome do módulo; pode ser por recurso |
| DB-API-16 | dado de cliente separado por tenant, com RLS como segunda barreira |
| DB-API-20 | ação de negócio declarada na trilha antes de gravar |
| DB-API-21 | acesso por tela em módulo de negócio, com leitura e escrita separadas |
| DB-API-22 | nenhum nome de empresa ou produto em `back/src`; vem da configuração |

## Decisões do front

| Código | O que decide |
|---|---|
| DB-WEB-02 | o login passa pelo servidor do front; os tokens nunca chegam ao navegador |
| DB-WEB-08 | módulo só importa de outro `api/`, `types/` e `components/`, sem `index.ts` |
| DB-WEB-15 | sem rede, a tela mostra o dado guardado; sem dado, e na gravação, falha na hora |
| DB-WEB-18 | cores por token, temas claro, escuro e do sistema, com contraste medido |

## ARQ · Arquitetura do back

| Código | O que decide |
|---|---|
| ARQ-12 | o nome do caso de uso diz a intenção, não a tabela |
| ARQ-14 | a chave do `[Command]` sai das regras que a escrita protege |
| ARQ-29 | cada módulo tem o seu schema e um só `DbContext` |
| ARQ-31 | todo módulo entra na mesma rota de telemetria, com o nome do schema |

## NET · Código do back

| Código | O que decide |
|---|---|
| NET-03 | cada validação tem mensagem própria, em português, sem o nome da propriedade |
| NET-21 | os erros do módulo ficam em `Domain/<Nome>Errors.cs` |
| NET-22 | o caso de uso pode rodar de novo: sem e-mail nem chamada externa dentro dele |
| NET-23 | escrita usa `[Command]`, que abre a transação e a trava |
| NET-30 | formato falha no validator, regra falha em `Result`, defeito é exceção |
| NET-31 | texto livre gravado passa por `TextCleaning.IsStorable` |
| NET-33 | código de erro estável, no formato `Modulo.Motivo` |
| NET-35 | o `ErrorType` é escolhido pelo significado, e dele sai o status HTTP |
| NET-37 | o endpoint só adapta HTTP, um por caso de uso |
| NET-39 | o request só tem o que o cliente altera; entidade do EF não sai na resposta |
| NET-40 | filtrar e projetar no banco, antes de materializar |
| NET-41 | toda consulta leva `TagWith` com o texto fixo `Modulo.CasoDeUso` |
| NET-42 | leitura usa `AsNoTracking` |
| NET-52 | migração sai do `dotnet ef`, é revisada e aplicada pelo comando `migrate` |
| NET-65 | regra de segurança dos analisadores é erro em `back/src`, sem `NoWarn` |

## EXT · Módulo e caso de uso novos

| Código | O que decide |
|---|---|
| EXT-01 | módulo novo nasce completo e registrado na solução, no host e nos testes |
| EXT-02 | o módulo declara se é de negócio ou de plataforma, sem valor padrão |
| EXT-03 | a policy nasce negando tudo |
| EXT-04 | o caso de uso tem seis peças: request, response, validator, caso de uso, endpoint e policy |
| EXT-05 | caso de uso de negócio declara a tela, e a policy usa `ScreenAccessRule` |
| EXT-06 | dado de tenant leva `ITenantEntity`, `IsTenantData`, RLS na migração e `RequireTenant` no endpoint |
| EXT-07 | a ação da trilha é declarada antes de gravar; endpoint administrativo usa `WithActionName` |
| EXT-10 | limite de requisições próprio é uma política com nome, aplicada no endpoint |

## A01 a A10 · Segurança

| Código | O que decide |
|---|---|
| A01 a A10 | as dez falhas da OWASP, edição 2025; cada uma tem a sua seção em [seguranca.md](seguranca.md) |

## SAP e TAP · Acesso no back

| Código | O que decide |
|---|---|
| SAP-14 | quem confere o registro e o dono dele é a policy, no servidor |
| SAP-16 | regra de acesso repetida vira um serviço pequeno do módulo |
| TAP-06 | toda policy tem teste do que permite e do que nega |

## AMB e API · Dados no front

| Código | O que decide |
|---|---|
| AMB-03 | a simulação nunca entra no build |
| API-01 | o caminho da chamada não começa com barra |
| API-06 | o `loader` busca com `queryClient.query`, sem as outras formas de pré-carga |
| API-07 | o erro da chamada vira texto num lugar só: `errorMessage` |
| API-09 | o `loader` dispara a consulta e não espera a API |
| API-11 | o esquema Zod é comparado com o contrato gerado da API |
| API-12 | sem rede, leitura com dado guardado não dá erro, e gravação não espera |
| API-14 | o aviso e o cache ficam na gravação, e valem para quem já saiu da tela |
| API-16 | 401 do servidor do front é sessão encerrada; 401 da API é conta sem acesso |

## CMP e COR · Componentes e cores

| Código | O que decide |
|---|---|
| CMP-01 | não editar à mão os componentes do shadcn, em `ui/` |
| CMP-02 | peça visual vem do shadcn/ui, não de HTML puro nem de outra biblioteca |
| CMP-03 | compor com `render`, nunca com `asChild` |
| CMP-04 | peça usada por mais de um módulo vira `app-*` em `shared`, que não importa módulo |
| CMP-07 | a cor nunca é o único sinal |
| CMP-08 | aviso pelo `sonner`, com um `Toaster` só, na rota raiz |
| CMP-09 | o carregamento mostra um esqueleto no formato da tela |
| CMP-12 | campo de escolha com opções da API separa lista vazia de falha |
| COR-01 | a peça usa token, nunca cor escrita direto |
| COR-03 | token novo entra em `:root`, em `.dark` e em `@theme inline` |
| COR-06 | sem medida entre colchetes na classe |
| COR-07 | medida fora da escala vira token |
| COR-09 | o conteúdo responde à largura da área dele, não à da janela |
| COR-10 | a cor da marca é da ação principal; seleção usa a primária |

## EST e FRM · Estado e formulário

| Código | O que decide |
|---|---|
| EST-03 | sem estado guardado à parte quando ele já existe em outro lugar |
| FRM-04 | toda mensagem de validação aparece em português |
| FRM-08 | obrigatório leva asterisco no rótulo e `required` no campo |
| FRM-09 | salvar com erro leva ao primeiro campo errado |
| FRM-10 | campo com erro fica vermelho na borda, no rótulo e na mensagem |
| FRM-11 | o erro some quando o valor fica certo |
| FRM-13 | formulário de página tem largura máxima |
| FRM-14 | cada seção é um cartão com título, sem número |
| FRM-15 | informação de apoio fica num painel ao lado |
| FRM-19 | `noValidate` no formulário: quem valida é o esquema |
| FRM-20 | várias escolhas entre poucas opções usam cartões |
| FRM-21 | uma escolha entre poucas opções usa controle segmentado |
| FRM-22 | sim ou não que vale ao salvar é caixa de marcar |
| FRM-23 | sair com mudança não salva pede confirmação |
| FRM-24 | lista que cresce é buscada na API, por página |
| FRM-25 | ajuda longa fica num ícone com balão |
| FRM-26 | o formulário não chama a API: recebe `onSave` e `error` |

## IDI, NOM e MOD · Textos, nomes e janelas

| Código | O que decide |
|---|---|
| IDI-02 | nomes no código em inglês |
| IDI-04 | endereço da tela em português, API em inglês; o serviço traduz |
| IDI-06 | a mensagem fala a língua da tela, sem nome técnico de campo |
| NOM-03 | `@/` fora do módulo, caminho relativo dentro |
| MOD-01 | ação com efeito fora da tela pede confirmação |
| MOD-02 | a descrição da janela tem uma frase |
| MOD-05 | fechar a janela descarta sem perguntar, menos durante a gravação |

## ROT e SEG · Rotas e sessão

| Código | O que decide |
|---|---|
| ROT-01 | a rota raiz não busca dado da pessoa |
| ROT-11 | o menu sai de uma lista só, em `src/config/navigation.ts` |
| SEG-01 | o navegador não guarda token nem dado da sessão |
| SEG-03 | o perfil orienta a tela, mas não protege nada |
| SEG-05 | sair encerra a sessão no Keycloak antes da sessão do sistema |
| SEG-06 | sair numa aba tira as outras |

## DET, TAB e TST · Detalhes, tabelas e testes do front

| Código | O que decide |
|---|---|
| DET-01 | os detalhes têm os campos do formulário, na mesma ordem e nos mesmos blocos |
| TAB-03 | a página anterior fica na tela enquanto a nova carrega |
| TAB-04 | o tipo do dado decide o alinhamento da coluna |
| TAB-05 | a largura segue o conteúdo, e a coluna principal ocupa o resto |
| TAB-06 | texto longo é cortado numa linha, com o inteiro no balão |
| TAB-08 | a tabela trata vazio, carregando e erro; falha ao atualizar mantém o dado |
| TAB-09 | linhas por página ficam no endereço, com limites |
| TAB-12 | lista vazia diz por que está vazia e dá a saída |
| TST-04 | sem limpeza manual entre testes |
| TST-06 | o teste troca a rede, não a função que chama a API |
| TST-09 | página é testada pela rota de verdade |
| TST-11 | o prazo dos testes é definido num lugar só |
