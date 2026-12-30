# devkit

Processo de desenvolvimento para o Claude Code: da regra de negócio à PR, com qualidade e agilidade. Gera sistemas com back em .NET, front em React (`admin`) e PostgreSQL.

## Como funciona

| Etapa | Skill | O que sai | Quem decide |
|---|---|---|---|
| Regra | `/devkit-regras` | `docs/regras/`, com conflito, lacuna e impedimento conferidos | você valida |
| Plano | `/devkit-plano` | uma página, com os testes previstos | você aprova, junto com o esboço |
| Tela | `/devkit-design` | identidade visual do projeto e o esboço de cada tela nova | |
| Tarefas | `/devkit-tarefas` | lista em ordem, ligada às regras, e uma issue | você aprova |
| Análise | `/devkit-analise` | regra, plano e tarefas batem entre si | |
| Código | `/devkit-implementar` | teste primeiro, um commit por tarefa | |
| Conferência | `/devkit-conferencia` | o construído é o pedido | |
| Entrega | `/devkit-entrega` | revisão, segurança e QA ao mesmo tempo, uma correção, a PR | você autoriza |
| QA | `/devkit-qa` | uso de verdade no navegador, só no que mudou | |

Para aprovar, digite só `aprovado`. Texto, layout ou erro que não muda regra vai direto para a `/devkit-implementar`.

**Duas travas:** o código não começa sem o plano e as tarefas aprovados, e a PR não abre sem o seu ok. Se o que você aprovou mudar, o ok cai sozinho.

**O cérebro:** cada regra é ligada às outras, ao plano, às tarefas e aos testes que nasceram dela. `node .devkit/scripts/mapa.mjs pagina` gera o mapa para abrir no navegador.

## Criar um projeto do zero

```
node bin/devkit.mjs novo <pasta> --produto "Gestão de Pedidos" --artigo a
```

`--artigo a` é para nome feminino ("a Gestão de Pedidos"); sem ele, os textos dizem "o".

Em poucos segundos sai um projeto que já roda: API em .NET 10, painel em React, PostgreSQL, login pelo Keycloak com senha nova por e-mail, tela de usuários, auditoria, testes, e o devkit instalado. Na pasta dele, `node scripts/ambiente.mjs subir` põe tudo no ar.

Precisa do Node 24 com `corepack`, do git, do Docker e do Claude Code. Para compilar a API fora do Docker, do SDK do .NET 10.0.405 ou mais novo da linha 10.0.4xx.

A pasta pode ser nova ou o clone de um repositório que acabou de nascer no GitHub. Cada projeto ganha 100 portas próprias, tiradas do nome; se baterem com as de outro, `--portas 24000` escolhe.

## Instalar num projeto que já existe

O projeto precisa ser um repositório do git.

```
node bin/devkit.mjs instalar <pasta do projeto> --produto "Nome"
```

O mesmo comando atualiza. O que é do kit (`.devkit/`, `.claude/skills/devkit-*`, `.claude/agents/devkit-*`) é regravado; o que é do projeto fica.

## Mexer no devkit

| Pasta | O que tem |
|---|---|
| `core/skills`, `core/agents` | as nove skills e os três revisores, que só leem |
| `core/hooks`, `core/git-hooks` | as travas e o registro do ok |
| `core/scripts` | as conferências exatas |
| `core/projeto` | o que nasce em cada projeto: constitution, identidade visual, `CLAUDE.md` |
| `modelo` | o projeto que o `novo` copia, com o nome de exemplo "Devkit Produto" |
| `src`, `bin` | o `novo` e o `instalar` |
| `tests` | `npm test`, sem dependência nenhuma |
| `provas` | defeitos plantados para experimentar os revisores de verdade (`node provas/cerebro/rodar.mjs` e `node provas/entrega/rodar.mjs`) e o projeto inicial de ponta a ponta (`node provas/projeto/rodar.mjs`) |

Mudou uma skill ou um revisor: rode a prova dele e compare com o `gabarito.md`.

Mudou o `modelo`: rode a prova do projeto. O modelo compila e roda ali mesmo, sem o `novo`: `cd modelo/back && dotnet test DevkitProduto.slnx` e `cd modelo/admin && corepack pnpm verify`. Saiu correção de segurança do .NET: suba juntos `modelo/back/Directory.Packages.props`, `global.json`, `.config/dotnet-tools.json` e o `Dockerfile` da API.

## Limite das travas

Elas seguram o engano e o atalho, não quem quer burlar: quem tem o terminal na mão consegue desligar qualquer uma. O ok fica no `docs/aprovacoes.jsonl`, que vai para o git, e a mudança nele aparece na PR.
