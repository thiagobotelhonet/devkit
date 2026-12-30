# Devkit Produto

API em .NET 10 (`back`), painel em React (`admin`), PostgreSQL e login pelo Keycloak. Antes de mexer numa pasta, leia o padrão dela:

| Pasta | O que é | Padrão |
|---|---|---|
| `back` | a API, em módulos | `docs/padroes/back.md` |
| `admin` | o painel; as páginas do login ficam em `admin/keycloak-theme` | `docs/padroes/admin.md` |
| `e2e` | testes no navegador, contra o ambiente local | `e2e/telas/login.spec.ts` é o exemplo |
| `infra`, `compose.yaml` | o ambiente local e a configuração do Keycloak | |
| `scripts` | ambiente local e geradores de código | `README.md` |

Código de padrão citado num comentário (`DB-WEB-02`, `NET-30`): o significado está em `docs/padroes/indice.md`.

Conferir, na pasta de cada um. Rode ao mesmo tempo o que não depende um do outro:

- `back`: `dotnet test DevkitProduto.slnx` (precisa do Docker, para o banco dos testes)
- `admin`: `corepack pnpm verify`
- `scripts`: `node --test "scripts/tests/*.test.mjs"`, da raiz
- `e2e`: `node scripts/ambiente.mjs subir`, da raiz, e depois `corepack pnpm test` na pasta `e2e`

Mudou a rota ou a resposta da API: gere o contrato de novo (`docs/padroes/admin.md`). Segredo local fica no `.env`, que não vai para o git nem para a conversa.
