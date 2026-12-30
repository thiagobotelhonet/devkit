# Devkit Produto

API em .NET 10 (`back`), painel em React (`admin`), PostgreSQL e login pelo Keycloak. Antes de mexer numa pasta, leia o padrão dela:

| Pasta | O que é | Padrão |
|---|---|---|
| `back` | a API, em módulos | `docs/padroes/back.md` |
| `admin` | o painel; as páginas do login ficam em `admin/keycloak-theme` | `docs/padroes/admin.md`; a tela em si, `docs/padroes/telas.md` |
| `e2e` | testes no navegador, contra o ambiente local | `e2e/telas/login.spec.ts` é o exemplo |
| `infra`, `compose.yaml` | o ambiente local e a configuração do Keycloak | |
| `scripts` | ambiente local e geradores de código | `README.md` |

**Mexeu em acesso, login, dado de pessoa, campo de texto, pacote, configuração ou integração:** leia em `docs/padroes/seguranca.md` só a parte que a tabela do topo indicar.

**Cadastro novo** (clientes, produtos) sai do `node scripts/new-cadastro.mjs`, com API, telas e testes. Não escreva à mão.

Todo comando daqui quem roda é você, não a pessoa. Ela pede "põe no ar", "para tudo" ou "abre a tela", e você roda o `node scripts/ambiente.mjs` (`subir`, `estado`, `parar`) e abre o endereço no navegador. `apagar` só com o sim dela: some com o banco local.

Código de padrão citado num comentário (`DB-WEB-02`, `NET-30`): o significado está em `docs/padroes/indice.md`.

Conferir, na pasta de cada um. Rode ao mesmo tempo o que não depende um do outro:

- `back`: `dotnet test DevkitProduto.slnx` (precisa do Docker, para o banco dos testes)
- `admin`: `corepack pnpm verify`
- `scripts`: `node --test "scripts/tests/*.test.mjs"`, da raiz
- `e2e`: `node scripts/ambiente.mjs subir`, da raiz, e depois `corepack pnpm test` na pasta `e2e`. Este espera o `back` acabar: os contêineres dos testes da API derrubam as conexões do navegador (`ERR_NETWORK_CHANGED`)

Mudou a rota, a resposta ou a entidade da API: `node scripts/api-sync.mjs`, com `--migration <Módulo> <Nome>` se mudou o banco. Segredo local fica no `.env`, que não vai para o git nem para a conversa.
