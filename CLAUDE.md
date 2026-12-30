# devkit

Este repositório **é a ferramenta**, não um sistema. Dele saem projetos com API em .NET, painel em React e PostgreSQL, já com o processo instalado.

- **A pessoa quer um projeto novo, ou pôr o devkit num que existe:** use a `/devkit-novo`. Ela só conversa; quem roda comando é você.
- **A pessoa quer mudar o devkit:** siga o que vem abaixo.

| Pasta | O que é |
|---|---|
| `core` | o processo que vai para cada projeto: skills, revisores, travas e scripts |
| `modelo` | o projeto inicial. Tem o próprio `CLAUDE.md` e os padrões em `modelo/docs/padroes` |
| `src`, `bin` | o que cria e instala |
| `tests`, `provas` | testes do devkit e as provas de ponta a ponta. Não vão para os projetos |

- Tudo aqui vira código dos projetos: nada com nome, marca ou regra de um cliente, e só ferramenta gratuita.
- Texto de skill e de padrão é lido a cada uso: curto, sem repetir o que está em outro lugar.
- Conferir: `npm test`. Mexeu no `modelo`: os testes de cada parte (`modelo/CLAUDE.md`) e `node provas/projeto/rodar.mjs`, que cria um projeto do zero e usa no navegador.
