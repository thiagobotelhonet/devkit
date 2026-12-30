<p align="center">
  <img src="docs/imagens/capa.svg" alt="devkit: da regra de negócio à PR, um processo para o Claude Code. O código só começa com o seu ok, cada regra é ligada às outras, com .NET, React e PostgreSQL." width="100%">
</p>

<p align="center">
  <a href="#como-funciona">Como funciona</a> ·
  <a href="#começar">Começar</a> ·
  <a href="#o-que-já-vem-pronto">O que já vem pronto</a> ·
  <a href="#segurança">Segurança</a> ·
  <a href="#o-cérebro">O cérebro</a> ·
  <a href="#as-travas">As travas</a> ·
  <a href="#mexer-no-devkit">Mexer no devkit</a>
</p>

O devkit leva cada funcionalidade da regra de negócio à PR, dentro do Claude Code, com qualidade e agilidade. Ele cria o projeto, escreve as regras com você, desenha a tela, constrói com teste e confere o que construiu.

- **Você decide, ele constrói.** O código só começa depois do seu ok nas regras, no plano e nas tarefas.
- **Sem revisão sem fim.** Cada revisor roda uma vez e, se algo foi corrigido, olha de novo só o que mudou. O que sobrar vai para você.
- **Nada solto.** A regra, o plano, a tarefa e o teste são ligados pelo mesmo código.
- **Seguro desde o começo.** Todo projeto nasce com as prevenções da lista da OWASP de 2025.
- **Só ferramenta gratuita** nos projetos que ele cria.

## Como funciona

<p align="center">
  <img src="docs/imagens/fluxo.svg" alt="O caminho: regras, plano, tarefas, código, conferência, revisão com QA e PR. O seu ok é pedido nas regras, no plano, nas tarefas e na PR." width="100%">
</p>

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

## Começar

Você só conversa. Quem roda os comandos é a IA.

**1. Crie o projeto.** Abra o Claude Code na pasta do devkit e peça:

```text
cria um projeto novo chamado Gestão de Pedidos
```

Ele cria a pasta, põe o sistema no ar e abre no navegador.

**2. Peça a primeira tela.** Abra o Claude Code na pasta do projeto novo e diga o que precisa:

```text
quero um cadastro de clientes com telefone e CPF
```

Ele pergunta o que falta decidir, uma coisa por vez, sempre com uma recomendação. Dali em diante, ele diz qual é o próximo passo.

> [!NOTE]
> Precisa do Node 24 com `corepack`, do git, do Docker e do Claude Code. Para compilar a API fora do Docker, do SDK do .NET 10.0.405 ou mais novo da linha 10.0.4xx.

<details>
<summary><b>Os comandos por trás, e as opções</b></summary>

```bash
node bin/devkit.mjs novo ../gestao-de-pedidos --produto "Gestão de Pedidos" --artigo a
cd ../gestao-de-pedidos && node scripts/ambiente.mjs subir
```

- `--artigo a` é para nome feminino ("a Gestão de Pedidos"); sem ele, os textos dizem "o".
- A pasta pode ser nova ou o clone de um repositório que acabou de nascer no GitHub.
- Cada projeto ganha 100 portas próprias, tiradas do nome; se baterem com as de outro, `--portas 24000` escolhe.

</details>

<details>
<summary><b>Instalar num projeto que já existe</b></summary>

O projeto precisa ser um repositório do git. Peça "põe o devkit no projeto X", ou rode:

```bash
node bin/devkit.mjs instalar <pasta do projeto> --produto "Nome"
```

O mesmo comando atualiza. O que é do kit (`.devkit/`, `.claude/skills/devkit-*`, `.claude/agents/devkit-*`) é regravado; o que é do projeto fica.

</details>

## O que já vem pronto

O projeto nasce em poucos segundos e já roda.

| Parte | O que tem |
|---|---|
| Cadastro | clientes, produtos ou o que for: lista com busca e filtros, novo, detalhes, editar e excluir, com testes, num comando que a IA roda |
| API | .NET 10 com PostgreSQL e auditoria |
| Painel | React com shadcn/ui, menu em grupos e a tela de usuários, no computador e no celular |
| Login | Keycloak com a cara do projeto e senha nova por e-mail |
| Testes | da API, do painel e no navegador |
| Padrões | como se escreve a API, o painel e as telas, e como o sistema se protege, em `docs/padroes` |
| Processo | o devkit instalado, com as travas ligadas. O motor dele não vai junto |

<table>
  <tr>
    <td width="50%"><img src="docs/imagens/cadastro-lista.png" alt="Lista de clientes com busca, filtros, situação e os botões de editar e excluir em cada linha"></td>
    <td width="50%"><img src="docs/imagens/cadastro-detalhes.png" alt="Página de detalhes de um cliente, com voltar, editar e excluir"></td>
  </tr>
  <tr>
    <td align="center">Um cadastro, do jeito que sai do comando</td>
    <td align="center">Os detalhes, com editar e excluir</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/imagens/login.png" alt="Página de login de um projeto criado pelo devkit"></td>
    <td width="50%"><img src="docs/imagens/pedidos.png" alt="Tela de pedidos com a janela de cancelar aberta, pedindo o motivo"></td>
  </tr>
  <tr>
    <td align="center">O login, que já nasce com o projeto</td>
    <td align="center">Uma tela feita pelo processo, num projeto de ensaio</td>
  </tr>
</table>

## Segurança

O projeto nasce com um documento que trata as dez falhas mais comuns da web, segundo a [OWASP Top 10 de 2025](https://top10.owasp.org/2025/0x00_2025-Introduction/). O plano, a construção e a revisão de cada entrega leem dele a parte que a mudança toca. E boa parte já vem no código:

- Toda rota da API exige login, mesmo a que alguém esquecer de proteger. Um teste guarda a lista das exceções.
- Nenhum outro site abre o painel dentro de uma página dele, e script de fora não roda.
- Senha, chave e token são barrados no commit.
- A senha das pessoas fica só no Keycloak, e o navegador nunca recebe o token de acesso.
- Quem fez o quê fica na auditoria, que a API não consegue apagar.

Falta para a etapa de publicação: conferência automática a cada PR e alertas.

## O cérebro

Toda regra nova é conferida contra as outras, atrás de **conflito**, **lacuna** e **impedimento**. E cada uma fica ligada às outras regras, ao plano, às tarefas e aos testes que nasceram dela.

`node .devkit/scripts/mapa.mjs pagina` gera o mapa para abrir no navegador. Clique numa regra e veja tudo o que depende dela:

<p align="center">
  <img src="docs/imagens/mapa.png" alt="Mapa das regras, com a regra do prazo de 24 horas selecionada e as ligações dela em destaque" width="100%">
</p>

## As travas

1. O código não começa sem o plano e as tarefas aprovados.
2. A PR não abre sem o seu ok.
3. Senha, chave e token não entram no git.

Se o que você aprovou mudar, o ok cai sozinho.

> [!IMPORTANT]
> As travas seguram o engano e o atalho, não quem quer burlar: quem tem o terminal na mão consegue desligar qualquer uma. O ok fica no `docs/aprovacoes.jsonl`, que vai para o git, e a mudança nele aparece na PR.

## Quanto tempo leva

Medido em dois ensaios com o mesmo pedido (registrar, listar e cancelar pedidos), só o tempo da máquina, sem contar o das aprovações:

| | 1º ensaio | 2º ensaio |
|---|---|---|
| Das regras à aprovação da PR | 92 min | **72 min** |
| Só a construção | 45 min | **23 min** |

Um cadastro padrão, só com nome e situação, fica pronto em menos de 2 minutos, com a migração do banco e os testes.

Nos ensaios, a diferença veio principalmente de construir a API e a tela ao mesmo tempo. A meta é ficar abaixo de 1 hora.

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

- **Mudou uma skill ou um revisor:** rode a prova dele e compare com o `gabarito.md`.
- **Mudou o `modelo`:** rode a prova do projeto. O modelo compila e roda ali mesmo, sem o `novo`: `cd modelo/back && dotnet test DevkitProduto.slnx` e `cd modelo/admin && corepack pnpm verify`.
- **Saiu correção de segurança do .NET:** suba juntos `modelo/back/Directory.Packages.props`, `global.json`, `.config/dotnet-tools.json` e o `Dockerfile` da API.

<p align="center"><img src="docs/imagens/logo.svg" alt="Logo do devkit" width="72"></p>
