# Devkit Produto

API em .NET 10, painel em React, PostgreSQL e login pelo Keycloak. Vem pronto: entrar e sair, senha nova por e-mail, código de 6 dígitos, tela de usuários, auditoria e envio de e-mail.

## O que precisa ter na máquina

- Docker, com o Docker Compose
- Node 24 ou mais novo, com o `corepack`
- .NET SDK 10.0.405 ou mais novo da linha 10.0.4xx, só para compilar e testar a API fora do Docker

Tudo gratuito.

## Rodar

```
node scripts/ambiente.mjs subir
```

Um comando sobe tudo e mostra os endereços. A primeira vez baixa as imagens e leva alguns minutos; as seguintes, bem menos. Entre com `developer@example.test` e a senha que está no arquivo `.env`, em `DEV_ADMIN_PASSWORD`.

| Comando | O que faz |
|---|---|
| `node scripts/ambiente.mjs subir --compilado` | troca o painel pelo compilado, igual ao que vai para produção |
| `node scripts/ambiente.mjs estado` | diz o que está no ar e os endereços |
| `node scripts/ambiente.mjs parar` | para tudo; os dados ficam |
| `node scripts/ambiente.mjs apagar --sim` | apaga o banco e os segredos locais |

Os e-mails do ambiente local não saem da máquina: aparecem na caixa de teste, no endereço "E-mails". Porta ocupada: troque no `.env` e suba de novo.

O ambiente local não pede o código de 6 dígitos no login. Para experimentar com ele: `node scripts/init-local.mjs --otp` antes da primeira vez que subir.

Só o painel, sem Docker e com dados de mentira: `corepack pnpm dev:mock` na pasta `admin`.

## Testar

| Onde | Comando |
|---|---|
| API | `dotnet test DevkitProduto.slnx`, em `back`, com o Docker aberto |
| Painel | `corepack pnpm verify`, em `admin` |
| Scripts | `node --test "scripts/tests/*.test.mjs"` |
| No navegador | com o ambiente no ar, em `e2e`: `corepack pnpm install`, `corepack pnpm exec playwright install chromium` (só na primeira vez) e `corepack pnpm test` |

## Criar código

Quem roda é a IA, seguindo os padrões. Cada um explica as opções com `--help`:

| Comando | O que cria |
|---|---|
| `node scripts/new-cadastro.mjs` | um cadastro inteiro: API, telas, testes e o item no menu |
| `node scripts/new-module.mjs` | um módulo na API |
| `node scripts/new-use-case.mjs` | uma ação dentro do módulo, já com o teste |
| `node scripts/api-sync.mjs` | a migração do banco e o contrato entre a API e o painel |

## Documentos

- `docs/regras`: o que o sistema faz. As regras do login e dos usuários vieram do modelo e esperam a validação de quem é dono do produto.
- `docs/constitution.md`: o que não se negocia.
- `docs/design/identidade.md`: a aparência.
- `docs/padroes`: como se escreve o código, como as telas se comportam e como o sistema se protege (as dez falhas da OWASP, edição 2025).

## O que ainda não vem pronto

Publicar em produção: servidor, domínio, certificado, cópia de segurança e monitoramento.
