# Templates dos geradores

Usados pelo `node scripts/new-module.mjs` e pelo `node scripts/new-use-case.mjs`, da raiz. Não rode o `dotnet new` direto: são os scripts que registram o que foi criado. Como usar: [docs/padroes/back.md](../../docs/padroes/back.md#criar-um-módulo).

| Template | Nome curto | Tokens | Saída, dentro de `back/` |
|---|---|---|---|
| `module/` | `devkit-produto-module` | `ModuleName` (nome), `module-route` (`--route`), `--kind`, `screen-code` (`--screen`), `ScreenConstant` (`--screenConstant`) | `src/modules/Module.<Nome>/` e `tests/Tests.Unit/<Nome>/` |
| `use-case/` | `devkit-produto-use-case` | `UseCaseName` (nome), `ModuleName` (`--module`), `module-route` (`--route`), `use-case-route` (`--useCaseRoute`), `--write`, `--business`, `ScreenConstant` (`--screenConstant`) | `src/modules/Module.<Módulo>/UseCases/<Nome>/` e `tests/Tests.Unit/<Módulo>/<Nome>Tests.cs` |

As regras dos scripts ficam em `scripts/lib/api-templates.mjs`, com os testes em `scripts/tests/api-templates.test.mjs`.

## Ao mudar um template

- Os `.cs` daqui não compilam soltos: `#if (business)` e `#if (write)` são do `dotnet new`. Confira numa cópia do projeto: gere um módulo de cada tipo, com uma escrita e uma leitura, compile e rode `Tests.Unit` e `Tests.Architecture`.
- Exemplo em comentário de caso de uso não escreve a chamada que declara a ação nem a que grava o contexto: o `AuditActionDeclarationTests` lê também os comentários.

## Refazer a migração inicial

Necessário quando mudam as convenções de `Shared.Data` (`ModuleModelConventions`, Outbox, Inbox ou tenant). Numa cópia do projeto, em `back/`:

1. Gere o módulo com o próprio nome do template:

   ```bash
   dotnet new install ./templates/module --debug:custom-hive ./artifacts/templates-hive --force
   dotnet new devkit-produto-module -n ModuleName --kind Platform --route module-route --debug:custom-hive ./artifacts/templates-hive
   ```

2. Apague a pasta `Migrations/` do módulo gerado, referencie o módulo no `Host.Api` e gere de novo:

   ```bash
   dotnet tool restore
   dotnet ef migrations add Initial --project src/modules/Module.ModuleName --startup-project src/hosts/Host.Api --context ModuleNameDbContext --output-dir Migrations
   ```

3. Troque os três arquivos de `templates/module/src/modules/Module.ModuleName/Migrations/` pelos gerados, com fim de linha LF e o BOM que o EF grava.
