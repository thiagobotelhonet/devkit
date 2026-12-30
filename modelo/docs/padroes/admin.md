# Padrões do admin

Para quem escreve código em `admin/`: React com TanStack Start. Como a tela se organiza e se comporta está em [telas.md](telas.md). Os códigos entre parênteses estão no [índice](indice.md). As regras de negócio ficam em `docs/regras/`. Os comandos daqui rodam em `admin/`.

## Mapa

| Pasta | O que tem |
|---|---|
| `src/routes/` | as rotas. Tela com login fica em `src/routes/_app/` |
| `src/features/<assunto>/` | um módulo por assunto. Prontos: `auth` e `users` |
| `src/shared/` | o que mais de um módulo usa: `components/`, `api/`, `hooks/`, `lib/`, `testing/` |
| `src/shared/components/ui/` | componentes do shadcn |
| `src/config/` | nome do produto (`app.ts`) e menu (`navigation.ts`) |
| `src/server/` | o servidor do front: login, sessão e proxy da API. Arquivos `.server.ts` |
| `src/mocks/` | a API simulada, usada no modo simulado e nos testes |
| `src/styles.css` | todas as cores e medidas |
| `keycloak-theme/` | as páginas do login |

Dentro do módulo:

| Arquivo | O que tem |
|---|---|
| `api/<assunto>.services.ts` | as chamadas à API |
| `api/<assunto>.queries.ts` | as chaves e as consultas |
| `api/<assunto>.mutations.ts` | as gravações |
| `types/<assunto>.schemas.ts` | os esquemas Zod da API, do formulário e do endereço. Campo vazio da API vem `null`: `.nullable()` |
| `components/<assunto>-*.tsx` | as peças da tela |
| `tests/` | os testes |

Crie só o arquivo que o módulo usa. Nome de arquivo e de código em inglês (IDI-02). Texto e endereço da tela em português (IDI-04).

## Fronteira entre módulos

- Dentro do módulo, caminho relativo. Fora dele, `@/` (NOM-03).
- De outro módulo, importe só de `api/`, `types/` ou `components/`, direto do arquivo. Não há `index.ts` (DB-WEB-08).
- `src/shared` não importa de `src/features` (CMP-04).
- `src/mocks` só é importado em teste e pelo `src/client.tsx`, que o liga no modo simulado.

O `pnpm check` cobra essas regras.

## Cadastro novo

Clientes, produtos, categorias: não escreva à mão. O gerador cria a API, as telas, os testes dos dois lados, a simulação e o item do menu. Da raiz:

```bash
node scripts/new-cadastro.mjs Customer --singular cliente --plural clientes --icone UsersIcon
```

Nasce com nome e situação. Os outros campos entram nesta ordem, cada um com o teste da regra dele:

1. **API:** entidade, `<Nome>Fields.cs` (validação), `<Nome>Response.cs`, `Configuration` e os pedidos de criar e editar.
2. **Painel:** `types/<assunto>.schemas.ts`, formulário, detalhes e, se couber, a tabela.
3. **Simulação:** `src/mocks/<assunto>.ts`.
4. **Contrato e banco,** uma vez, com os campos prontos: `node scripts/api-sync.mjs --migration Customers AddCustomers`.

`--help` mostra as opções: palavra feminina, plural irregular, módulo, grupo do menu. Para sistema de várias empresas (módulo `business`), o gerador ainda não serve: ele avisa e para.

## Tela nova

Tela que não é cadastro. O exemplo de janela em cima da lista é `users`: `src/routes/_app/usuarios.tsx` e `src/features/users/`.

1. Crie a rota em `src/routes/_app/`, com `staticData: { title }`. Tela dentro de outra leva também o `crumb`, o último passo do caminho no topo. O `pnpm routes` atualiza o `src/routeTree.gen.ts`; com o `pnpm dev` no ar, ele se atualiza sozinho.
2. Página, filtro e aba ficam no endereço, com `validateSearch`. Valor estranho volta ao padrão, e o padrão sai do endereço com `stripSearchParams`.
3. O `loader` só dispara a consulta, sem esperar (API-09):

   ```ts
   loader: ({ context, deps }) => {
     void context.queryClient.query(usersQueryOptions(deps)).catch(() => {})
   },
   ```

4. Se a tela é de um perfil, o `beforeLoad` manda os outros para `/sem-acesso`. Isso é conforto: quem protege é a API.
5. Ponha o item num grupo de `src/config/navigation.ts`, com `requiredRole` quando houver (ROT-11). O primeiro item que a pessoa vê é a página inicial dela.
6. Tela que abre um registro lê o id com `guidParam` e começa com `AppPageBar`, com o `useGoBack` no Voltar.

## Consulta

- A chamada usa `requestJson(esquema, "orders", { searchParams, signal })`, sem barra no início (API-01). Id no caminho passa por `encodeURIComponent`.
- As chaves ficam num objeto só: `ordersKeys.all`, `lists()` e `list(filtro)`.
- Lista com páginas usa `placeholderData: keepPreviousData` (TAB-03).
- Dado da API vive no cache da consulta, não em `useState`.
- Falha passageira de leitura repete uma vez, sozinha. O dado vale 30 segundos.

## Gravação

- Fica em `useMutation`, no arquivo `.mutations.ts`.
- Nunca repete sozinha.
- Atualiza a lista no sucesso e também na falha: a API pode ter gravado antes de a resposta se perder.
- No sucesso, avisa com `toast` do `sonner` (CMP-08).
- O aviso e o cache ficam na gravação, não na tela: valem mesmo para quem já saiu dela (API-14).

## Formulário

Copie a forma de `src/features/users/components/users-link-form.tsx`:

- `useForm` com `validationLogic: revalidateLogic()` e o esquema Zod em `validators.onDynamic`: valida ao enviar e, depois, enquanto a pessoa corrige (FRM-11).
- `noValidate` no `<form>` (FRM-19) e `onSubmitInvalid: focusFirstInvalidField` (FRM-09).
- Cada campo tem `Field`, `AppFieldLabel`, o controle e `FieldError`, com `aria-invalid` e `aria-describedby` (FRM-10). Obrigatório leva `required` no rótulo e no controle (FRM-08).
- As mensagens ficam no esquema, em português (FRM-04).
- Enquanto grava, os campos ficam só para leitura e um segundo envio não passa.
- O formulário recebe `onSave` e `error`. Não chama a API (FRM-26).
- Em página, use `AppFormLayout`, `AppSection` e `AppLeaveGuard`, que pergunta antes de perder o que foi digitado (FRM-23).

**Erro da API no campo:** `markApiFieldErrors(form, error)` põe cada mensagem embaixo do campo dela, inclusive a da regra que aponta um campo, como o nome repetido. O que não é de um campo (`hasApiFieldErrors` diz) aparece no `ActionRequestError`, acima dos botões.

Campo de escolha:

| Caso | Componente |
|---|---|
| poucas opções, uma só | `AppSegmentedControl` (FRM-21) |
| poucas opções, várias | `AppCheckboxCard` (FRM-20) |
| sim ou não | `AppCheckboxField` (FRM-22) |
| lista que cresce, buscada na API | `AppInfiniteCombobox` (FRM-24) |
| data | `AppDatePicker` |
| dinheiro | `AppMoneyInput`, com o valor em número. O esquema recusa negativo quando não pode |

## Tabela

`src/features/users/components/users-table.tsx` é o exemplo.

- Monte com `useAppTable` e `createAppColumnHelper`, desenhe com `AppTable` e ligue ao endereço com `bindAppTableToUrl`.
- Toda coluna diz o tipo em `meta: { type }`. Dele saem o alinhamento e a largura (TAB-04, TAB-05). A principal leva `main: true`. Dinheiro é `money`, e data com hora é `datetime`, com o `formatDateTime`.
- Texto que pode ser longo usa `AppTableTruncatedText` (TAB-06).
- Busca, filtro e ordenação só existem se a API faz. Os filtros vão num `AppFilterPanel`, na opção `filters`.
- Coluna que pode faltar no celular leva `wideOnly: true`.
- A lista vazia diz por quê e dá a saída (TAB-12).
- Ação de linha é botão de ícone, com balão e o nome do item para o leitor de tela: `AppRowAction`, ou `AppRowLink` quando muda de página.

## Janela

- Use `Dialog`, com o gatilho em `render`: `<DialogTrigger render={<Button />}>`. Não existe `asChild` (CMP-03).
- A descrição tem uma frase (MOD-02).
- Fechar descarta o que foi digitado, sem perguntar. Durante a gravação, não fecha (MOD-05).
- Ação com efeito fora da tela pede confirmação com `AppConfirmDialog` (MOD-01). O botão diz a ação: "Desativar", não "Sim".

## Componentes prontos

| Componente | Para quê |
|---|---|
| `AppButton` | botão com as variantes da marca (`brand` e `link`) |
| `AppSection`, `AppSectionSkeleton` | cartão com título e o carregamento dele |
| `AppPageBar`, `useGoBack` | Voltar e as ações, no começo da tela de um registro |
| `AppDetailList`, `AppActiveBadge` | campos para ler e a etiqueta de situação |
| `AppRecordGone` | registro que não existe mais |
| `AppConfirmDialog`, `AppDeleteDialog` | confirmação e exclusão |
| `AppFilterPanel` | filtros da lista, com a contagem e o Limpar |
| `AppTable` e a família | tabela com páginas, vazio e carregamento |
| `RequestError` | erro de consulta (`kind="read"`) e de gravação (`kind="action"`), com nova tentativa |
| `ActionRequestError` | erro de gravação nas janelas, inclusive de quem perdeu o acesso no meio |
| `AppRowAction` | botão de ação da linha, que diz o motivo quando está desligado |
| `AppFieldGroup`, `AppHelpTip` | grupo de campos e ajuda em balão |
| `AppChoiceLoadFailure` | opções que não carregaram |

Ficam em `src/shared/components/` e `src/shared/components/form/`. Procure ali antes de criar. **Todo componente visual vem do shadcn/ui**, direto ou montado com as peças dele, sem outra biblioteca de tela (CMP-02): `pnpm exec shadcn add <componente>`. Não aceite sobrescrever arquivo que já existe: alguns de `ui/` têm textos em português e medidas do projeto. Fora isso, não edite `ui/` (CMP-01).

Número, moeda e data passam por `src/shared/lib/format.ts`.

## Cores e medidas

A função de cada cor está em `docs/design/identidade.md`.

- Cor só por token de `src/styles.css`: `bg-primary`, `text-muted-foreground`, `text-success`. Nunca `#hex`, `oklch()` ou `bg-blue-500` na peça (COR-01).
- Token novo entra em `:root`, em `.dark` e em `@theme inline` (COR-03).
- Medida fora da escala vira token, sem valor entre colchetes (COR-06, COR-07).
- A cor da marca é da ação principal. Item escolhido usa a primária (COR-10).
- Cor nunca é o único sinal: ponha ícone ou texto junto (CMP-07).
- Há tema claro, escuro e do sistema. O `pnpm check:contrast` mede o contraste nos dois (DB-WEB-18).

## Vazio, carregando e erro

Toda tela com dado da API trata os três:

| Estado | O que aparece |
|---|---|
| carregando | esqueleto no formato da tela (CMP-09): `AppTableSkeleton`, `AppSectionSkeleton` |
| vazio | uma frase e a saída: `emptyMessage` da `AppTable` |
| erro, sem dado | `RequestError` com nova tentativa |
| erro ao atualizar | o dado que já estava continua na tela (TAB-08) |

O texto do erro sai de `errorMessage`, em `src/shared/api/client.ts` (API-07). Sem internet, a tela mostra o dado que já tem, e a gravação falha na hora (DB-WEB-15).

## Login

As regras estão em `docs/regras/autenticacao.md`. O código do servidor fica em `src/server/auth/`.

- `/auth/login` leva ao Keycloak. `/auth/callback` recebe a volta e abre a sessão. `/auth/logout` encerra.
- O navegador só tem um cookie que o JavaScript não lê. Os tokens ficam no servidor do front (SEG-01, DB-WEB-02).
- A tela chama `/api/*`. O servidor do front repassa à API com o token.
- 401 com `x-login-required` é sessão encerrada: vai para o login. Outro 401 é conta sem acesso: vai para `/sem-acesso` (API-16).
- As sessões ficam na memória do servidor. Reiniciar o front desconecta todo mundo, e mais de uma cópia do servidor exige trocar o armazenamento em `auth-session-store-composition.server.ts`.
- As variáveis estão em `admin/.env`. Só o que começa com `VITE_` chega ao navegador: nunca ponha segredo ali.

**Páginas do login.** São um tema do Keycloak, em `keycloak-theme/src/login/`: páginas em `pages/`, textos em `login.i18n.ts`. Usam os componentes e as cores do front e são sempre escuras.

- `pnpm dev:login` mostra as páginas sem Keycloak. A tela e a situação vão no endereço, como em `/?situacao=bloqueio`. A lista está em `login-dev-context.ts`.
- `node scripts/build-login-theme.mjs`, da raiz, gera o tema. O `node scripts/ambiente.mjs subir` faz isso sozinho quando o tema muda.

## Modo simulado

`pnpm dev:mock` abre o front sem API e sem Keycloak, com usuários fictícios. As respostas ficam em `src/mocks/` e não entram no build (AMB-03). Os testes usam as mesmas. Mudou o contrato, mude a simulação junto.

## Contrato da API

Os tipos em `src/shared/api/api-contract.gen.ts` são gerados. Quando a API muda:

1. Da raiz, com o Docker aberto: `node scripts/api-sync.mjs`. Ele exporta o documento da API e gera os tipos. Com `--migration <Módulo> <Nome>`, faz antes a migração do banco.
2. Ajuste o esquema Zod. O teste de esquema compara os dois (API-11): veja `src/features/users/tests/users.schemas.test.ts`.

## Testes

Vitest, com a rede trocada pelo MSW (TST-06). O teste de módulo fica em `tests/`. O de `src/shared` fica ao lado do arquivo.

O nome começa pelo código da regra:

```tsx
it("RN-PED-01 recusa depois do prazo", async () => {
```

- Teste a página pela rota de verdade: `renderAppRoute("/usuarios")` (TST-09).
- Ache o elemento pelo papel e pelo nome, como a pessoa acha: `getByRole("button", { name: "Salvar" })`.
- Entre com outro perfil com `signInMockUser`. Troque uma resposta com `server.use(...)`.
- Janela que grava e depois muda de página: teste sair da tela com a gravação no meio. A pessoa não pode ser puxada de volta.
- A limpeza entre testes é automática (TST-04).
- Teste de servidor fica em `src/server/` e roda em Node.
- Teste no navegador fica em `e2e/`, na raiz, e usa o ambiente local no ar: `cd e2e && corepack pnpm test`. Com `@celular` no nome, roda também na tela de celular.

## Acessibilidade e celular

- Tudo funciona pelo teclado, com o foco visível. Ao fechar uma janela, o foco volta para onde estava.
- Botão só de ícone tem nome para o leitor de tela.
- Balão não abre no toque: o que ele diz precisa estar em outro lugar também. A exceção é o `AppRowAction`, o botão de ação da linha: desligado, ele mostra o motivo no toque. No teste do navegador, toque de verdade e confira, um segundo depois, se o motivo ainda está visível.
- A tela funciona no celular (390 px), sem rolagem lateral da página. Tabela rola por dentro.
- A área de conteúdo responde ao espaço dela: use `@xl/main:`, não `xl:` (COR-09).

## Comandos

```bash
pnpm dev              # http://localhost:<FRONT_PORT>, com a API local
pnpm dev:mock         # sem API
pnpm check            # estilo e fronteiras
pnpm format           # corrige o estilo
pnpm typecheck
pnpm test
pnpm verify           # check, contraste, tipos, testes e build
```

Sem o `pnpm` na máquina, use `corepack pnpm`. Para subir tudo de uma vez, da raiz: `node scripts/ambiente.mjs subir`. Com `--compilado`, o painel sobe como vai para produção, com os cabeçalhos de segurança.

## Não faça

- Editar arquivo gerado: `routeTree.gen.ts`, `api-contract.gen.ts` e `kc.gen.tsx`.
- Guardar token, perfil ou dado de pessoa no navegador.
- `useEffect` para buscar dado da API.
- Botão, campo ou tabela em HTML puro, ou de outra biblioteca de componentes.
- Confiar no perfil da tela para proteger dado (SEG-03).
- Mostrar código técnico ou mensagem em inglês para a pessoa.
- Biblioteca nova para o que o projeto já resolve.
